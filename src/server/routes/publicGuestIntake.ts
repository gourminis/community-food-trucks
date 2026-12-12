import { Router, Request, Response, NextFunction } from 'express';
import crypto from 'crypto';
import {
  collection,
  doc,
  getDoc,
  getDocs,
  setDoc,
  addDoc,
  serverTimestamp,
} from 'firebase/firestore/lite';
import { fetchFirestoreDocAsAdmin } from '../authMiddleware';

const SAFE_ID_RE = /^[a-zA-Z0-9_-]{1,128}$/;
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

interface RateBucket {
  timestamps: number[];
}

export function getClientIp(req: Request): string {
  // Rely on Express req.ip (respects configured `trust proxy` hops safely instead of blindly trusting spoofable X-Forwarded-For headers)
  return String(req.ip || req.socket?.remoteAddress || 'unknown').trim().slice(0, 64);
}

/**
 * In-memory sliding-window IP rate limiter with bounded cardinality.
 */
export function createRateLimiter(options: {
  windowMs: number;
  maxRequests: number;
  keyPrefix: string;
  message?: string;
}) {
  const buckets = new Map<string, RateBucket>();
  const MAX_BUCKETS = 10000;

  return (req: Request, res: Response, next: NextFunction) => {
    const now = Date.now();
    const cutoff = now - options.windowMs;
    const ip = getClientIp(req);
    const key = `${options.keyPrefix}:${ip}`;

    // Periodic pruning to prevent unbounded memory growth
    if (buckets.size > MAX_BUCKETS) {
      for (const [k, b] of buckets.entries()) {
        const active = b.timestamps.filter((t) => t > cutoff);
        if (active.length === 0) {
          buckets.delete(k);
        } else {
          b.timestamps = active;
        }
      }
      if (buckets.size > MAX_BUCKETS) {
        const oldestKey = buckets.keys().next().value;
        if (oldestKey) buckets.delete(oldestKey);
      }
    }

    const bucket = buckets.get(key) || { timestamps: [] };
    bucket.timestamps = bucket.timestamps.filter((t) => t > cutoff);

    if (bucket.timestamps.length >= options.maxRequests) {
      const oldestTs = bucket.timestamps[0] || now;
      const retryAfterSeconds = Math.max(1, Math.ceil((oldestTs + options.windowMs - now) / 1000));
      res.setHeader('Retry-After', String(retryAfterSeconds));
      return res.status(429).json({
        error: options.message || 'Too many submissions from your network. Please wait a few minutes and try again.',
        retryAfterSeconds,
      });
    }

    bucket.timestamps.push(now);
    buckets.set(key, bucket);
    return next();
  };
}

function clampString(val: unknown, maxLen: number): string {
  if (typeof val !== 'string') return '';
  return val.trim().slice(0, maxLen);
}

function clampNumber(val: unknown, min: number, max: number, fallback: number): number {
  const parsed = typeof val === 'number' ? val : Number(val);
  if (!Number.isFinite(parsed)) return fallback;
  return Math.min(max, Math.max(min, parsed));
}

function sanitizeStringArray(val: unknown, maxItems: number, maxItemLen: number): string[] {
  if (!Array.isArray(val)) return [];
  const out: string[] = [];
  for (const item of val) {
    if (typeof item === 'string') {
      const trimmed = item.trim().slice(0, maxItemLen);
      if (trimmed) out.push(trimmed);
    }
    if (out.length >= maxItems) break;
  }
  return out;
}

function isPastCalendarDate(dateStr: string): boolean {
  if (!DATE_RE.test(dateStr)) return true;
  const now = new Date();
  const todayLocal = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
  // Allow 1-day timezone buffer so international / late-night travelers are not falsely rejected
  const yesterday = new Date(now.getTime() - 24 * 60 * 60 * 1000);
  const minAllowed = `${yesterday.getFullYear()}-${String(yesterday.getMonth() + 1).padStart(2, '0')}-${String(yesterday.getDate()).padStart(2, '0')}`;
  return dateStr < minAllowed && dateStr < todayLocal;
}

export interface PublicGuestIntakeOptions {
  onCateringRfpCreated?: (info: { requestId: string; clientAccessToken: string }) => Promise<void>;
}

export function createPublicGuestIntakeRouter(
  firestoreDb: any,
  options?: PublicGuestIntakeOptions
): Router {
  const router = Router();

  const rfpRateLimiter = createRateLimiter({
    windowMs: 15 * 60 * 1000,
    maxRequests: 6,
    keyPrefix: 'guest_rfp',
    message: 'Too many catering inquiries submitted recently. Please wait a few minutes before submitting another request.',
  });

  const directLeadRateLimiter = createRateLimiter({
    windowMs: 15 * 60 * 1000,
    maxRequests: 8,
    keyPrefix: 'guest_direct_lead',
    message: 'Too many direct catering inquiries submitted recently. Please wait a few minutes and try again.',
  });

  const qrReviewRateLimiter = createRateLimiter({
    windowMs: 15 * 60 * 1000,
    maxRequests: 10,
    keyPrefix: 'guest_qr_review',
    message: 'Too many reviews submitted recently. Please try again shortly.',
  });

  /**
   * POST /api/catering/guest-rfp
   * Validated, rate-limited endpoint allowing unauthenticated guests to submit
   * a catering RFP without creating an account first.
   */
  router.post('/catering/guest-rfp', rfpRateLimiter, async (req: Request, res: Response) => {
    try {
      if (!firestoreDb) {
        return res.status(503).json({ error: 'Database service is currently unavailable.' });
      }

      const body = req.body && typeof req.body === 'object' ? req.body : {};

      // Basic honeypot trap for automated spam bots
      if (typeof body._hp === 'string' && body._hp.trim().length > 0) {
        return res.status(400).json({ error: 'Invalid submission.' });
      }

      const clientName = clampString(body.clientName, 150);
      const clientEmail = clampString(body.clientEmail, 255).toLowerCase();
      const clientPhone = clampString(body.clientPhone, 40);
      const eventAddress = clampString(body.eventAddress, 400);
      const venueStreet = clampString(body.venueStreet, 200);
      const venueSuite = clampString(body.venueSuite, 80);
      const venueCity = clampString(body.venueCity, 100) || 'Bellevue';
      const venueState = clampString(body.venueState, 32) || 'WA';
      const venueZip = clampString(body.venueZip, 20) || '98004';
      const targetDate = clampString(body.serviceDate || body.targetDate, 32);
      const serviceStartTime = clampString(body.serviceStartTime, 20) || '11:30';
      const serviceEndTime = clampString(body.serviceEndTime, 20) || '14:00';
      const eventTypeCategory = body.eventTypeCategory === 'PUBLIC_EVENT' ? 'PUBLIC_EVENT' : 'PRIVATE_CATERING';
      const eventTitle = clampString(body.eventTitle || body.eventType, 120) || (
        eventTypeCategory === 'PUBLIC_EVENT' ? 'Public Community Event' : 'Private Catering Request'
      );
      const organizationName = clampString(body.organizationName, 150);
      const parkingDetails = clampString(body.parkingDetails, 500);
      const loadInInstructions = clampString(body.loadInInstructions, 500);
      const specialRequests = clampString(body.specialRequests, 3000);
      const customEventDescription = clampString(body.customEventDescription, 3000);
      const budgetType = body.budgetType === 'PER_PERSON' ? 'PER_PERSON' : 'TOTAL';
      const speedOfService = body.speedOfService === 'accelerated' ? 'accelerated' : 'standard';
      const drinksNeeded = Boolean(body.drinksNeeded);
      const dietaryPreferences = sanitizeStringArray(body.dietaryPreferences, 30, 80);

      if (!clientName) {
        return res.status(400).json({ error: 'Please provide your full name.' });
      }
      if (!EMAIL_RE.test(clientEmail)) {
        return res.status(400).json({ error: 'Please provide a valid email address.' });
      }
      if (!eventAddress) {
        return res.status(400).json({ error: 'Please provide an event address or city.' });
      }
      if (!DATE_RE.test(targetDate) || isPastCalendarDate(targetDate)) {
        return res.status(400).json({ error: 'Please choose today or a future event date.' });
      }

      const headcount = Math.round(clampNumber(body.headcount, 1, 500000, 50));
      const budgetAmount = clampNumber(body.budgetAmount, 0, 10000000, 0);
      const taxRatePct = body.taxRatePct !== undefined ? clampNumber(body.taxRatePct, 0, 25, 0) : undefined;
      const stateTaxRatePct = body.stateTaxRatePct !== undefined ? clampNumber(body.stateTaxRatePct, 0, 25, 6.5) : undefined;
      const localTaxRatePct = body.localTaxRatePct !== undefined ? clampNumber(body.localTaxRatePct, 0, 25, 0) : undefined;
      const taxJurisdictionName = clampString(body.taxJurisdictionName, 150);
      const taxJurisdictionCode = clampString(body.taxJurisdictionCode, 32);
      const calculatedTotalBudget = clampNumber(
        body.calculatedTotalBudget ?? (budgetType === 'PER_PERSON' ? headcount * budgetAmount : budgetAmount),
        0,
        10000000,
        0
      );
      const calculatedPerPersonRate = clampNumber(
        body.calculatedPerPersonRate ?? (headcount > 0 ? Math.round((calculatedTotalBudget / headcount) * 100) / 100 : 0),
        0,
        100000,
        0
      );
      const minTrucks = Math.max(1, Math.min(50, Math.ceil(headcount / 100)));

      // Generate collision-resistant IDs and access token
      const randomHex = crypto.randomBytes(6).toString('hex');
      const requestId = `rfp_${Date.now()}_${randomHex}`;
      const bookingRequestId = `breq_${Date.now()}_${crypto.randomBytes(5).toString('hex')}`;
      const clientAccessToken = `tk_${Date.now()}_${crypto.randomBytes(9).toString('hex')}`;
      const nowIso = new Date().toISOString();
      const expiresAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString();

      // Determine auto-dispatch setting if configured
      let initialStatus: 'PENDING' | 'BIDDING_OPEN' = 'PENDING';
      let dispatchedTruckIds: string[] = [];
      let dispatchedTruckNames: string[] = [];
      let isBroadcastAll = false;

      try {
        let autoDispatch = false;
        const dispatchSettingSnap = await getDoc(doc(firestoreDb, 'platform_settings', 'catering_dispatch')).catch(() => null);
        if (dispatchSettingSnap && dispatchSettingSnap.exists()) {
          autoDispatch = dispatchSettingSnap.data()?.autoDispatchEnabled === true;
        } else {
          const fallbackCfg = await fetchFirestoreDocAsAdmin('platform_settings', 'catering_dispatch_config');
          if (fallbackCfg) {
            autoDispatch = fallbackCfg.autoDispatchEnabled === true;
          }
        }
        if (autoDispatch) {
          const trucksSnap = await getDocs(collection(firestoreDb, 'trucks'));
          const eligible = trucksSnap.docs
            .map((d) => ({ id: d.id, ...(d.data() as Record<string, any>) }))
            .filter((t: any) => !t.isDeleted && !t.isGhostTruck && !t.isGhost && t.claimStatus !== 'unclaimed_ghost');
          if (eligible.length > 0) {
            initialStatus = 'BIDDING_OPEN';
            dispatchedTruckIds = eligible.slice(0, 100).map((t: any) => t.id);
            dispatchedTruckNames = eligible.slice(0, 100).map((t: any) => String(t.name || 'Food Truck').slice(0, 120));
            isBroadcastAll = true;
          }
        }
      } catch {
        // Default safely to PENDING triage queue
      }

      const fullStartTime = `${targetDate}T${serviceStartTime}`;
      const fullEndTime = `${targetDate}T${serviceEndTime}`;

      const cateringPayload: Record<string, any> = {
        id: requestId,
        clientName,
        clientEmail,
        clientPhone,
        eventAddress,
        venueStreet,
        venueSuite,
        venueCity,
        venueState,
        venueZip,
        ...(taxRatePct !== undefined ? { taxRatePct } : {}),
        ...(stateTaxRatePct !== undefined ? { stateTaxRatePct } : {}),
        ...(localTaxRatePct !== undefined ? { localTaxRatePct } : {}),
        ...(taxJurisdictionName ? { taxJurisdictionName } : {}),
        ...(taxJurisdictionCode ? { taxJurisdictionCode } : {}),
        eventDate: targetDate,
        eventType: eventTypeCategory === 'PUBLIC_EVENT' ? 'public_street_food' : 'private_catering',
        eventTypeCategory,
        eventTitle,
        organizationName,
        target_budget: calculatedTotalBudget,
        min_trucks_required: minTrucks,
        headcount,
        budgetType,
        budgetAmount,
        serviceDate: targetDate,
        serviceStartTime: fullStartTime,
        serviceEndTime: fullEndTime,
        drinksNeeded,
        dietaryPreferences,
        parkingDetails,
        loadInInstructions,
        speedOfService,
        acceleratedThroughput: speedOfService === 'accelerated',
        specialRequests,
        customEventDescription,
        status: initialStatus,
        bidding_expires_at: expiresAt,
        clientAccessToken,
        targetTruckCount: dispatchedTruckIds.length > 0 ? dispatchedTruckIds.length : minTrucks,
        bidsCount: 0,
        dispatchedTruckIds,
        dispatchedTruckNames,
        isBroadcastAll,
        submittedVia: 'guest_api',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      };

      // Write primary & alias catering request records
      await setDoc(doc(firestoreDb, 'catering_requests', requestId), cateringPayload);
      await setDoc(doc(firestoreDb, 'cateringRequests', requestId), cateringPayload).catch((err) => {
        console.warn('[Guest RFP API] Alias cateringRequests write warning:', err);
      });

      // Write queue-based pending booking_requests entry
      const bookingPayload: Record<string, any> = {
        id: bookingRequestId,
        truckId: 'multi_truck_network',
        truckName: 'Bellevue Food Truck Bidding Network',
        locationId: 'client_specified_venue',
        targetDate,
        targetTimeSlot: `${serviceStartTime}-${serviceEndTime}`,
        status: 'pending',
        parkingLocationNumber: null,
        notes: specialRequests || `RFP: ${eventTitle} (${eventTypeCategory}) for ${headcount} guests.`,
        requestType: 'rfp_catering_inquiry',
        eventDesignation: eventTypeCategory,
        eventType: eventTitle,
        serviceStartTime,
        serviceEndTime,
        eventAddress,
        venueStreet,
        venueSuite,
        venueCity,
        venueState,
        venueZip,
        ...(taxRatePct !== undefined ? { taxRatePct } : {}),
        ...(stateTaxRatePct !== undefined ? { stateTaxRatePct } : {}),
        ...(localTaxRatePct !== undefined ? { localTaxRatePct } : {}),
        ...(taxJurisdictionName ? { taxJurisdictionName } : {}),
        ...(taxJurisdictionCode ? { taxJurisdictionCode } : {}),
        eventDate: targetDate,
        headcount,
        budgetType,
        budgetAmount,
        calculatedTotalBudget,
        calculatedPerPersonRate,
        dietaryPreferences,
        parkingDetails,
        loadInInstructions,
        speedOfService,
        acceleratedThroughput: speedOfService === 'accelerated',
        specialRequests,
        customEventDescription,
        organizerName: clientName,
        organizerEmail: clientEmail,
        organizerPhone: clientPhone,
        organizationName,
        clientAccessToken,
        cateringRequestId: requestId,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      };

      await setDoc(doc(firestoreDb, 'booking_requests', bookingRequestId), bookingPayload).catch((err) => {
        console.warn('[Guest RFP API] Non-critical booking_requests queue write warning:', err);
      });

      // Dispatch records & in-app owner notifications if auto-dispatch is active
      if (dispatchedTruckIds.length > 0) {
        await Promise.all(
          dispatchedTruckIds.slice(0, 50).map(async (tId, idx) => {
            const tName = dispatchedTruckNames[idx] || 'Food Truck';
            const dispId = `disp-${requestId.slice(-6)}-${tId}`;
            await setDoc(doc(firestoreDb, 'cateringDispatches', dispId), {
              id: dispId,
              requestId,
              truckId: tId,
              truckName: tName,
              targetTruckIds: [tId],
              isBroadcastAll,
              status: 'ACTIVE',
              dispatchedAt: serverTimestamp(),
              createdAt: serverTimestamp(),
            }).catch(() => {});

            const ownerNotifId = `notif-${Date.now().toString(36)}-${tId.slice(0, 6)}`;
            await setDoc(doc(firestoreDb, 'ownerNotifications', ownerNotifId), {
              id: ownerNotifId,
              truckId: tId,
              truckName: tName,
              type: 'NEW_DISPATCH',
              title: eventTypeCategory === 'PUBLIC_EVENT'
                ? '🎪 New Public Event Opportunity Dispatched'
                : '🎯 New Catering RFP Dispatched',
              message: `New ${eventTypeCategory === 'PUBLIC_EVENT' ? 'public event' : 'catering'} request: ${eventTitle} (${headcount} guests on ${targetDate}). Submit your proposal!`,
              requestId,
              isRead: false,
              eventDetails: {
                eventType: eventTitle,
                eventDate: targetDate,
                clientName,
                headcount,
                amount: calculatedTotalBudget,
              },
              createdAt: serverTimestamp(),
            }).catch(() => {});
          })
        );
      }

      if (options?.onCateringRfpCreated) {
        options.onCateringRfpCreated({ requestId, clientAccessToken }).catch((err) => {
          console.warn('[Guest RFP API] Email notification warning:', err);
        });
      }

      // Notify Super Admin & activity log (best-effort)
      const adminNotifId = `notif_${Date.now()}_${crypto.randomBytes(4).toString('hex')}`;
      await setDoc(doc(firestoreDb, 'adminNotifications', adminNotifId), {
        id: adminNotifId,
        type: 'NEW_CATERING_REQUEST',
        title: `New Catering Request: ${eventTitle}`.slice(0, 200),
        message: `${clientName} submitted a catering RFP for ${headcount} guests on ${targetDate} (Budget: $${calculatedTotalBudget.toLocaleString()}).`.slice(0, 1500),
        requestId,
        isRead: false,
        createdAt: nowIso,
      }).catch(() => {});

      await addDoc(collection(firestoreDb, 'site_activity_logs'), {
        type: 'catering_inquiry',
        title: `New Catering RFP: ${organizationName || clientName}`.slice(0, 200),
        description: `Catering request for ${headcount} guests on ${targetDate} at ${eventAddress}.`.slice(0, 1500),
        actorEmail: clientEmail,
        targetId: requestId,
        targetModule: 'catering',
        createdAt: serverTimestamp(),
      }).catch(() => {});

      return res.status(201).json({
        success: true,
        id: requestId,
        bookingRequestId,
        clientAccessToken,
        status: initialStatus,
      });
    } catch (err: any) {
      console.error('[Guest RFP API] Error creating guest catering RFP:', err);
      return res.status(500).json({ error: 'Unable to submit catering inquiry right now. Please try again.' });
    }
  });

  /**
   * POST /api/catering/guest-direct-lead
   * Validated, rate-limited endpoint for Exclusive Truck QR Catering inquiries
   * (no login required).
   */
  router.post('/catering/guest-direct-lead', directLeadRateLimiter, async (req: Request, res: Response) => {
    try {
      if (!firestoreDb) {
        return res.status(503).json({ error: 'Database service is currently unavailable.' });
      }

      const body = req.body && typeof req.body === 'object' ? req.body : {};
      if (typeof body._hp === 'string' && body._hp.trim().length > 0) {
        return res.status(400).json({ error: 'Invalid submission.' });
      }

      const truckId = clampString(body.truckId, 128);
      if (!SAFE_ID_RE.test(truckId)) {
        return res.status(400).json({ error: 'Valid truckId is required.' });
      }

      // Verify target truck actually exists before persisting a lead
      const truckSnap = await getDoc(doc(firestoreDb, 'trucks', truckId));
      if (!truckSnap.exists()) {
        return res.status(404).json({ error: 'Food truck not found.' });
      }
      const truckData = truckSnap.data() || {};
      const truckName = clampString(truckData.name || body.truckName, 120) || 'Food Truck';

      const clientName = clampString(body.clientName, 150);
      const clientEmail = clampString(body.clientEmail, 255).toLowerCase();
      const clientPhone = clampString(body.clientPhone, 40);
      const eventDate = clampString(body.eventDate, 32);
      const eventLocation = clampString(body.eventLocation, 400);
      const eventType = clampString(body.eventType, 120) || 'Private Catering';
      const internalNotes = clampString(body.internalNotes, 3000);
      const dietaryNotes = clampString(body.dietaryNotes, 500);
      const serviceTimeWindow = clampString(body.serviceTimeWindow, 120);
      const posterId = clampString(body.posterId, 128);
      const posterTitle = clampString(body.posterTitle, 200);
      const guestCount = Math.round(clampNumber(body.guestCount, 1, 500000, 50));
      const budgetEstimate =
        body.budgetEstimate !== undefined && body.budgetEstimate !== null && body.budgetEstimate !== ''
          ? clampNumber(body.budgetEstimate, 0, 10000000, 0)
          : undefined;

      if (!clientName || !EMAIL_RE.test(clientEmail) || !eventLocation) {
        return res.status(400).json({ error: 'Please provide your name, a valid email, and event location.' });
      }
      if (!DATE_RE.test(eventDate) || isPastCalendarDate(eventDate)) {
        return res.status(400).json({ error: 'Please select today or a future event date.' });
      }

      const leadId = `lead-${Date.now()}-${crypto.randomBytes(4).toString('hex')}`;
      const nowIso = new Date().toISOString();

      const leadPayload: Record<string, any> = {
        id: leadId,
        truckId,
        clientName,
        clientEmail,
        ...(clientPhone ? { clientPhone } : {}),
        eventDate,
        eventLocation,
        guestCount,
        eventType,
        internalNotes,
        status: 'NEW_LEAD',
        leadSource: 'qr_scan',
        ...(posterId && SAFE_ID_RE.test(posterId) ? { posterId } : {}),
        ...(posterTitle ? { posterTitle } : {}),
        ...(dietaryNotes ? { dietaryNotes } : {}),
        ...(serviceTimeWindow ? { serviceTimeWindow } : {}),
        ...(budgetEstimate !== undefined ? { budgetEstimate } : {}),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      };

      await setDoc(doc(firestoreDb, 'manualLeads', leadId), leadPayload);

      // Notify truck owner (best-effort)
      const ownerNotifId = `onotif_${Date.now()}_${crypto.randomBytes(4).toString('hex')}`;
      await setDoc(doc(firestoreDb, 'ownerNotifications', ownerNotifId), {
        id: ownerNotifId,
        truckId,
        truckName,
        type: 'NEW_DISPATCH',
        title: `New Private QR Catering Lead: ${clientName}`.slice(0, 200),
        message: `${clientName} scanned your Book Catering QR code for a ${guestCount}-guest ${eventType} on ${eventDate}.`.slice(0, 1500),
        requestId: leadId,
        isRead: false,
        createdAt: nowIso,
      }).catch(() => {});

      return res.status(201).json({
        success: true,
        id: leadId,
        lead: {
          ...leadPayload,
          createdAt: nowIso,
          updatedAt: nowIso,
        },
      });
    } catch (err: any) {
      console.error('[Guest Direct Lead API] Error creating direct QR catering lead:', err);
      return res.status(500).json({ error: 'Could not send inquiry right now. Please try again.' });
    }
  });

  /**
   * POST /api/qr/guest-review
   * Validated, rate-limited endpoint for unauthenticated QR review submissions
   * (always queued as pending_approval for truck owner moderation).
   */
  router.post('/qr/guest-review', qrReviewRateLimiter, async (req: Request, res: Response) => {
    try {
      if (!firestoreDb) {
        return res.status(503).json({ error: 'Database service is currently unavailable.' });
      }

      const body = req.body && typeof req.body === 'object' ? req.body : {};
      if (typeof body._hp === 'string' && body._hp.trim().length > 0) {
        return res.status(400).json({ error: 'Invalid submission.' });
      }

      const truckId = clampString(body.truckId, 128);
      if (!SAFE_ID_RE.test(truckId)) {
        return res.status(400).json({ error: 'Valid truckId is required.' });
      }

      const truckSnap = await getDoc(doc(firestoreDb, 'trucks', truckId));
      if (!truckSnap.exists()) {
        return res.status(404).json({ error: 'Food truck not found.' });
      }
      const truckData = truckSnap.data() || {};
      const truckName = clampString(truckData.name || body.truckName, 120) || 'Food Truck';

      const rating = Math.round(clampNumber(body.rating, 1, 5, 0));
      if (rating < 1 || rating > 5) {
        return res.status(400).json({ error: 'Please select a star rating from 1 to 5.' });
      }

      const userName = clampString(body.userName, 120) || 'Verified QR Guest';
      const comment = clampString(body.comment, 2000);
      if (!comment) {
        return res.status(400).json({ error: 'Please share a quick review note.' });
      }

      const favoriteDish = clampString(body.favoriteDish, 150);
      const reviewerEmailRaw = clampString(body.reviewerEmail, 255).toLowerCase();
      const reviewerEmail = reviewerEmailRaw && EMAIL_RE.test(reviewerEmailRaw) ? reviewerEmailRaw : '';
      const posterId = clampString(body.posterId, 128);
      const posterTitle = clampString(body.posterTitle, 200);
      const quickTags = sanitizeStringArray(body.quickTags, 10, 60);

      const reviewId = `qrev_${Date.now()}_${crypto.randomBytes(4).toString('hex')}`;
      const guestUserId = `qr_guest_${Date.now()}_${crypto.randomBytes(4).toString('hex')}`;
      const nowIso = new Date().toISOString();

      const reviewPayload: Record<string, any> = {
        id: reviewId,
        truckId,
        userId: guestUserId,
        userName,
        userPhoto: '',
        rating,
        comment,
        source: 'qr_scan',
        moderationStatus: 'pending_approval',
        ...(favoriteDish ? { favoriteDish } : {}),
        ...(quickTags.length > 0 ? { quickTags } : {}),
        ...(reviewerEmail ? { reviewerEmail } : {}),
        ...(posterId && SAFE_ID_RE.test(posterId) ? { posterId } : {}),
        ...(posterTitle ? { posterTitle } : {}),
        isVerified: true,
        createdAt: serverTimestamp(),
      };

      await setDoc(doc(firestoreDb, 'reviews', reviewId), reviewPayload);

      const ownerNotifId = `onotif_${Date.now()}_${crypto.randomBytes(4).toString('hex')}`;
      await setDoc(doc(firestoreDb, 'ownerNotifications', ownerNotifId), {
        id: ownerNotifId,
        truckId,
        truckName,
        type: 'SYSTEM_ALERT',
        title: `New ${rating}-Star QR Review Pending Approval`.slice(0, 200),
        message: `${userName} scanned your Leave Review QR code and submitted a ${rating}-star review: "${comment.slice(0, 110)}"`.slice(0, 1500),
        requestId: reviewId,
        isRead: false,
        createdAt: nowIso,
      }).catch(() => {});

      return res.status(201).json({
        success: true,
        id: reviewId,
      });
    } catch (err: any) {
      console.error('[Guest QR Review API] Error creating QR review:', err);
      return res.status(500).json({ error: 'Could not submit your review right now. Please try again.' });
    }
  });

  return router;
}
