import { 
  collection, 
  doc, 
  setDoc, 
  getDoc,
  deleteDoc,
  writeBatch,
  onSnapshot, 
  query, 
  orderBy, 
  limit, 
  getDocs,
  serverTimestamp,
  arrayUnion
} from 'firebase/firestore';
import { db } from '../firebase';

export type ActivityEventType = 
  | 'user_registration' 
  | 'catering_inquiry' 
  | 'template_change' 
  | 'truck_added' 
  | 'location_added' 
  | 'gateway_config' 
  | 'system';

export interface SiteActivityEvent {
  id: string;
  type: ActivityEventType;
  title: string;
  description: string;
  actorEmail?: string;
  actorUid?: string;
  targetId?: string;
  targetModule?: string;
  timestamp: string;
  sourceCollection?: string;
  metadata?: Record<string, any>;
}

const ACTIVITY_COLLECTION = 'site_activity_logs';
const DISMISSED_DOC_PATH = 'dismissed_activity_logs';

// Legacy test data signatures to purge and block from ever displaying
const LEGACY_TEST_SIGNATURES = new Set([
  'sarah.jenkins@techcorp.com',
  'events@techcorp.com',
  'owner@artisanaltacos.com',
  'New Foodie Member Registered',
  'Corporate catering request for 175 guests at Bellevue Hub ($3,450.00).',
  'Template "Catering Bid Proposal V3" updated with new magic link placeholders.',
  '"Artisanal Tacos & Slider Co." added to Seattle Downtown Hub.',
  'Twilio SMS & Nodemailer proxy credentials re-verified.'
]);

function isLegacyTestEvent(data: Record<string, any>): boolean {
  if (!data) return false;
  if (data.actorEmail && LEGACY_TEST_SIGNATURES.has(String(data.actorEmail).trim())) {
    return true;
  }
  if (data.description && LEGACY_TEST_SIGNATURES.has(String(data.description).trim())) {
    return true;
  }
  if (
    data.title === 'New Foodie Member Registered' &&
    String(data.description || '').includes('Sarah Jenkins')
  ) {
    return true;
  }
  return false;
}

function normalizeTimestamp(raw: any, fallbackIso?: string): string {
  if (!raw) return fallbackIso || new Date(0).toISOString();
  if (typeof raw === 'string') {
    const parsed = Date.parse(raw);
    return !isNaN(parsed) ? new Date(parsed).toISOString() : (fallbackIso || new Date(0).toISOString());
  }
  if (typeof raw?.toDate === 'function') {
    try {
      return raw.toDate().toISOString();
    } catch {
      return fallbackIso || new Date(0).toISOString();
    }
  }
  if (typeof raw?.seconds === 'number') {
    return new Date(raw.seconds * 1000).toISOString();
  }
  if (typeof raw === 'number') {
    return new Date(raw).toISOString();
  }
  if (raw instanceof Date) {
    return raw.toISOString();
  }
  return fallbackIso || new Date(0).toISOString();
}

export const siteActivityService = {
  /**
   * Purges any previously seeded test activity documents from Firestore site_activity_logs
   */
  async purgeLegacyTestLogs(): Promise<void> {
    try {
      const snap = await getDocs(collection(db, ACTIVITY_COLLECTION));
      if (snap.empty) return;

      const batch = writeBatch(db);
      let hasDeletions = false;

      snap.docs.forEach((docSnap) => {
        const data = docSnap.data();
        if (isLegacyTestEvent(data)) {
          batch.delete(docSnap.ref);
          hasDeletions = true;
        }
      });

      if (hasDeletions) {
        await batch.commit();
      }
    } catch (e) {
      console.warn('Could not purge legacy test activity logs:', e);
    }
  },

  /**
   * Log a new real activity event to Firestore
   */
  async logActivityEvent(event: Omit<SiteActivityEvent, 'id' | 'timestamp'>): Promise<SiteActivityEvent> {
    try {
      const newDocRef = doc(collection(db, ACTIVITY_COLLECTION));
      const nowIso = new Date().toISOString();
      const activityData: SiteActivityEvent = {
        ...event,
        id: newDocRef.id,
        timestamp: nowIso,
        sourceCollection: ACTIVITY_COLLECTION
      };

      await setDoc(newDocRef, {
        ...activityData,
        createdAt: serverTimestamp()
      });

      return activityData;
    } catch (e) {
      console.error('Failed to write site activity log to Firestore:', e);
      throw e;
    }
  },

  /**
   * Delete a single activity log entry from Firestore (and mark synthesized IDs as dismissed)
   */
  async deleteActivityEvent(id: string): Promise<void> {
    try {
      await setDoc(
        doc(db, 'system_settings', DISMISSED_DOC_PATH),
        {
          ids: arrayUnion(id),
          updatedAt: new Date().toISOString()
        },
        { merge: true }
      );

      await deleteDoc(doc(db, ACTIVITY_COLLECTION, id)).catch(() => {});
    } catch (e) {
      console.error('Failed to delete activity event from Firestore:', e);
      throw e;
    }
  },

  /**
   * Batch delete multiple activity log entries from Firestore
   */
  async deleteMultipleActivityEvents(ids: string[]): Promise<void> {
    if (!ids || ids.length === 0) return;
    try {
      await setDoc(
        doc(db, 'system_settings', DISMISSED_DOC_PATH),
        {
          ids: arrayUnion(...ids),
          updatedAt: new Date().toISOString()
        },
        { merge: true }
      );

      const batch = writeBatch(db);
      ids.forEach((id) => {
        batch.delete(doc(db, ACTIVITY_COLLECTION, id));
      });
      await batch.commit().catch(() => {});
    } catch (e) {
      console.error('Failed to batch delete activity events from Firestore:', e);
      throw e;
    }
  },

  /**
   * Subscribe in real-time to live Firestore activity across site_activity_logs and core platform collections.
   */
  subscribeRecentActivity(
    limitCount: number = 100,
    callback: (events: SiteActivityEvent[]) => void,
    onError?: (errorMessage: string) => void
  ): () => void {
    const bucketMap: Record<string, SiteActivityEvent[]> = {
      explicitLogs: [],
      logins: [],
      users: [],
      bookings: [],
      catering: [],
      trucks: [],
      locations: [],
      campaigns: [],
      audits: []
    };
    let dismissedIds = new Set<string>();
    const unsubscribes: Array<() => void> = [];

    const emitCombined = () => {
      const mergedMap = new Map<string, SiteActivityEvent>();

      Object.values(bucketMap).forEach((list) => {
        list.forEach((item) => {
          if (!dismissedIds.has(item.id) && !isLegacyTestEvent(item)) {
            mergedMap.set(item.id, item);
          }
        });
      });

      const sorted = Array.from(mergedMap.values())
        .filter((ev) => {
          const ms = Date.parse(ev.timestamp);
          return !isNaN(ms) && ms > 0;
        })
        .sort((a, b) => Date.parse(b.timestamp) - Date.parse(a.timestamp))
        .slice(0, limitCount);

      callback(sorted);
    };

    try {
      // 0. Listen to dismissed activity IDs
      unsubscribes.push(
        onSnapshot(
          doc(db, 'system_settings', DISMISSED_DOC_PATH),
          (snap) => {
            if (snap.exists()) {
              const data = snap.data();
              if (Array.isArray(data.ids)) {
                dismissedIds = new Set(data.ids);
              }
            }
            emitCombined();
          },
          () => {}
        )
      );

      // 1. Explicit site_activity_logs
      unsubscribes.push(
        onSnapshot(
          query(collection(db, ACTIVITY_COLLECTION), orderBy('timestamp', 'desc'), limit(limitCount)),
          (snapshot) => {
            const events: SiteActivityEvent[] = [];
            snapshot.docs.forEach((docSnap) => {
              const data = docSnap.data();
              if (isLegacyTestEvent(data)) return;
              events.push({
                id: docSnap.id,
                type: (data.type as ActivityEventType) || 'system',
                title: data.title || 'Platform Activity',
                description: data.description || '',
                actorEmail: data.actorEmail,
                actorUid: data.actorUid,
                targetId: data.targetId,
                targetModule: data.targetModule || 'system',
                timestamp: normalizeTimestamp(data.timestamp || data.createdAt, new Date().toISOString()),
                sourceCollection: ACTIVITY_COLLECTION,
                metadata: data.metadata
              });
            });
            bucketMap.explicitLogs = events;
            emitCombined();
          },
          (err) => {
            console.warn('site_activity_logs listener error:', err);
            if (onError) onError('Error syncing explicit activity logs: ' + err.message);
          }
        )
      );

      // 2. Real User Accounts (owners collection)
      unsubscribes.push(
        onSnapshot(
          collection(db, 'owners'),
          (snapshot) => {
            const events: SiteActivityEvent[] = [];
            snapshot.docs.forEach((docSnap) => {
              const d = docSnap.data();
              if (!d.email && !d.name) return;
              const ts = normalizeTimestamp(d.createdAt || d.updatedAt);
              if (ts === new Date(0).toISOString()) return;
              const roleLabel = String(d.role || 'foodie').replace(/_/g, ' ').toUpperCase();
              events.push({
                id: `owner_${docSnap.id}`,
                type: 'user_registration',
                title: `User Account Active (${roleLabel})`,
                description: `${d.name || d.email || 'Member'} (${d.email || docSnap.id}) registered with role ${roleLabel}.`,
                actorEmail: d.email || undefined,
                actorUid: docSnap.id,
                targetModule: 'users',
                timestamp: ts,
                sourceCollection: 'owners'
              });
            });
            bucketMap.users = events;
            emitCombined();
          },
          () => {}
        )
      );

      // 3. Real Login History (login_history collection)
      unsubscribes.push(
        onSnapshot(
          query(collection(db, 'login_history'), orderBy('timestamp', 'desc'), limit(40)),
          (snapshot) => {
            const events: SiteActivityEvent[] = [];
            snapshot.docs.forEach((docSnap) => {
              const d = docSnap.data();
              const ts = normalizeTimestamp(d.timestamp);
              if (ts === new Date(0).toISOString()) return;
              events.push({
                id: `login_${docSnap.id}`,
                type: 'user_registration',
                title: `User Sign-In (${d.authMethod || 'Auth'})`,
                description: `${d.name || d.email || 'User'} authenticated via ${d.browser || 'Browser'} on ${d.os || 'Device'}.`,
                actorEmail: d.email || undefined,
                actorUid: d.uid || undefined,
                targetModule: 'login-history',
                timestamp: ts,
                sourceCollection: 'login_history'
              });
            });
            bucketMap.logins = events;
            emitCombined();
          },
          () => {}
        )
      );

      // 4. Real Booking Requests & RFP Catering Inquiries (booking_requests collection)
      unsubscribes.push(
        onSnapshot(
          collection(db, 'booking_requests'),
          (snapshot) => {
            const events: SiteActivityEvent[] = [];
            snapshot.docs.forEach((docSnap) => {
              const d = docSnap.data();
              const ts = normalizeTimestamp(d.createdAt || d.updatedAt);
              if (ts === new Date(0).toISOString()) return;
              const isRfp = d.requestType === 'rfp_catering_inquiry' || Boolean(d.organizerEmail);
              if (isRfp) {
                events.push({
                  id: `booking_rfp_${docSnap.id}`,
                  type: 'catering_inquiry',
                  title: `Catering RFP: ${d.organizationName || d.organizerName || d.eventType || 'Event Inquiry'}`,
                  description: `${d.headcount ? `${d.headcount} guests` : 'Catering inquiry'} on ${d.targetDate || 'upcoming date'} at ${d.eventAddress || d.venueCity || 'Bellevue'}${d.calculatedTotalBudget ? ` ($${Number(d.calculatedTotalBudget).toLocaleString()})` : ''}.`,
                  actorEmail: d.organizerEmail || undefined,
                  targetModule: 'catering',
                  timestamp: ts,
                  sourceCollection: 'booking_requests'
                });
              } else {
                events.push({
                  id: `booking_spot_${docSnap.id}`,
                  type: 'truck_added',
                  title: `Spot Booking Request (${String(d.status || 'pending').toUpperCase()})`,
                  description: `${d.truckName || 'Food Truck'} requested shift on ${d.targetDate || 'scheduled date'} (${d.targetTimeSlot || 'Shift'}).`,
                  actorUid: d.ownerId || undefined,
                  targetModule: 'locations',
                  timestamp: ts,
                  sourceCollection: 'booking_requests'
                });
              }
            });
            bucketMap.bookings = events;
            emitCombined();
          },
          () => {}
        )
      );

      // 5. Real Catering Requests (cateringRequests collection)
      unsubscribes.push(
        onSnapshot(
          collection(db, 'cateringRequests'),
          (snapshot) => {
            const events: SiteActivityEvent[] = [];
            snapshot.docs.forEach((docSnap) => {
              const d = docSnap.data();
              const ts = normalizeTimestamp(d.createdAt || d.updatedAt);
              if (ts === new Date(0).toISOString()) return;
              events.push({
                id: `catreq_${docSnap.id}`,
                type: 'catering_inquiry',
                title: `Catering Inquiry: ${d.eventTitle || d.clientName || 'Event Request'}`,
                description: `${d.clientName || 'Client'} requested catering for ${d.headcount || 'multiple'} guests at ${d.eventLocation || 'venue'} (${d.status || 'OPEN'}).`,
                actorEmail: d.clientEmail || undefined,
                targetModule: 'catering',
                timestamp: ts,
                sourceCollection: 'cateringRequests'
              });
            });
            bucketMap.catering = events;
            emitCombined();
          },
          () => {}
        )
      );

      // 6. Real Food Trucks (trucks collection)
      unsubscribes.push(
        onSnapshot(
          collection(db, 'trucks'),
          (snapshot) => {
            const events: SiteActivityEvent[] = [];
            snapshot.docs.forEach((docSnap) => {
              const d = docSnap.data();
              if (!d.name) return;
              const ts = normalizeTimestamp(d.updatedAt || d.createdAt);
              if (ts === new Date(0).toISOString()) return;
              events.push({
                id: `truck_${docSnap.id}`,
                type: 'truck_added',
                title: `Food Truck Profile: ${d.name}`,
                description: `${d.name} (${d.cuisine || 'Mobile Kitchen'}) active in fleet directory.`,
                actorEmail: d.email || d.contactEmail || undefined,
                actorUid: d.ownerId || undefined,
                targetModule: 'trucks',
                timestamp: ts,
                sourceCollection: 'trucks'
              });
            });
            bucketMap.trucks = events;
            emitCombined();
          },
          () => {}
        )
      );

      // 7. Real Locations / Hubs (locations collection)
      unsubscribes.push(
        onSnapshot(
          collection(db, 'locations'),
          (snapshot) => {
            const events: SiteActivityEvent[] = [];
            snapshot.docs.forEach((docSnap) => {
              const d = docSnap.data();
              if (!d.name) return;
              const ts = normalizeTimestamp(d.updatedAt || d.createdAt);
              if (ts === new Date(0).toISOString()) return;
              events.push({
                id: `loc_${docSnap.id}`,
                type: 'location_added',
                title: `Hub Location: ${d.name}`,
                description: `${d.name} (${d.address || d.city || 'Bellevue'}) — status: ${String(d.status || 'active').toUpperCase()}.`,
                actorEmail: d.contactEmail || d.managerEmail || undefined,
                targetModule: 'locations',
                timestamp: ts,
                sourceCollection: 'locations'
              });
            });
            bucketMap.locations = events;
            emitCombined();
          },
          () => {}
        )
      );

      // 8. Marketing Campaigns (marketing_campaigns collection)
      unsubscribes.push(
        onSnapshot(
          collection(db, 'marketing_campaigns'),
          (snapshot) => {
            const events: SiteActivityEvent[] = [];
            snapshot.docs.forEach((docSnap) => {
              const d = docSnap.data();
              const ts = normalizeTimestamp(d.dispatchedAt || d.createdAt);
              if (ts === new Date(0).toISOString()) return;
              events.push({
                id: `camp_${docSnap.id}`,
                type: 'template_change',
                title: `CRM Campaign Dispatched: ${d.title || 'Broadcast'}`,
                description: `Sent to ${d.recipientCount || 0} recipients (${d.emailSentCount || 0} emails, ${d.smsSentCount || 0} SMS).`,
                targetModule: 'crm-marketing',
                timestamp: ts,
                sourceCollection: 'marketing_campaigns'
              });
            });
            bucketMap.campaigns = events;
            emitCombined();
          },
          () => {}
        )
      );

      // 9. Master Audit Logs (master_audit_logs collection)
      unsubscribes.push(
        onSnapshot(
          collection(db, 'master_audit_logs'),
          (snapshot) => {
            const events: SiteActivityEvent[] = [];
            snapshot.docs.forEach((docSnap) => {
              const d = docSnap.data();
              const ts = normalizeTimestamp(d.timestamp || d.createdAt);
              if (ts === new Date(0).toISOString()) return;
              events.push({
                id: `audit_${docSnap.id}`,
                type: 'system',
                title: d.action || d.title || 'Admin Override / Audit Log',
                description: d.details || d.description || `Target: ${d.targetId || 'System'}`,
                actorEmail: d.adminEmail || d.actorEmail || undefined,
                targetModule: 'overrides',
                timestamp: ts,
                sourceCollection: 'master_audit_logs'
              });
            });
            bucketMap.audits = events;
            emitCombined();
          },
          () => {}
        )
      );

      return () => {
        unsubscribes.forEach((unsub) => {
          try {
            unsub();
          } catch {}
        });
      };
    } catch (e: any) {
      console.error('Could not setup activity listener:', e);
      if (onError) onError(e?.message || 'Failed to connect to Firestore activity stream.');
      callback([]);
      return () => {};
    }
  }
};
