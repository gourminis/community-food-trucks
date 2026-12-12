import { getApps, initializeApp } from 'firebase/app';
import {
  getAuth,
  GoogleAuthProvider,
  onAuthStateChanged,
  signInWithPopup,
  signOut as firebaseSignOut,
  User,
} from 'firebase/auth';
import { doc, getDoc, setDoc } from 'firebase/firestore';
import { auth, db } from '../firebase';
import googleCalendarOAuthConfig from '../config/googleCalendarOAuthConfig.json';
import { cateringService } from './cateringService';
import { scheduleService } from './scheduleService';
import { locationService } from './locationService';
import { isQuotaError, isQuotaExhausted, markQuotaExhausted } from './quotaFallbackService';
import { fastShiftPresetService } from './fastShiftPresetService';
import {
  parseLocalDateTime,
  formatTime12h,
  buildZonedDateTimeIso,
  getBrowserTimeZone,
  getTodayIsoInTimeZone,
  isValidTimeZone,
} from '../utils/timeUtils';
import { Truck, Location, Schedule, CateringRequest, CateringBid, ManualLead, ManualQuote } from '../types';

export const GOOGLE_CALENDAR_SCOPES = [
  'https://www.googleapis.com/auth/calendar.events',
  'https://www.googleapis.com/auth/calendar.calendarlist.readonly',
];

const CALENDAR_API_BASE = 'https://www.googleapis.com/calendar/v3';
const CALENDAR_OAUTH_APP_NAME = 'google-calendar-oauth';
const CONFIG_COLLECTION = 'user_dashboard_arrangements';
const LOCAL_CONFIG_PREFIX = 'bft_gcal_sync_config_';

/**
 * Dedicated secondary Firebase Auth instance exclusively for Google Calendar OAuth popups.
 * Keeping this isolated from the primary Firebase app guarantees that:
 * 1. The primary Firestore database & user login stay bound to project-ff78bf16-87d2-4f22-b3a.
 * 2. Connecting a Google Calendar account never overwrites or signs out the owner's primary session.
 */
function getCalendarOAuthAuth() {
  const existing = getApps().find((a) => a.name === CALENDAR_OAUTH_APP_NAME);
  const resolvedConfig = {
    ...googleCalendarOAuthConfig,
    apiKey: import.meta.env.VITE_GCAL_OAUTH_API_KEY || googleCalendarOAuthConfig.apiKey || '',
  };
  const calendarApp = existing || initializeApp(resolvedConfig, CALENDAR_OAUTH_APP_NAME);
  return getAuth(calendarApp);
}

export interface GoogleCalendarInfo {
  id: string;
  summary: string;
  description?: string;
  primary?: boolean;
  accessRole?: string;
  backgroundColor?: string;
  timeZone?: string;
}

export interface SyncedCalendarEventRecord {
  sourceKey: string;
  sourceType: 'catering' | 'parking_spot';
  googleEventId: string;
  calendarId: string;
  fingerprint: string;
  title: string;
  date: string;
  htmlLink?: string;
  syncedAt: string;
}

export interface GoogleCalendarSyncConfig {
  calendarId: string;
  calendarSummary: string;
  autoExportEnabled: boolean;
  includeCateringEvents: boolean;
  includeParkingSpots: boolean;
  includePastEvents: boolean;
  connectedEmail?: string;
  lastSyncedAt?: string;
  syncedEvents: Record<string, SyncedCalendarEventRecord>;
}

export interface ExportableOwnerEvent {
  sourceKey: string;
  sourceType: 'catering' | 'parking_spot';
  subTypeLabel: string;
  title: string;
  date: string; // YYYY-MM-DD
  startTimeLabel: string;
  endTimeLabel: string;
  startDateTimeIso: string; // RFC3339
  endDateTimeIso: string;   // RFC3339
  timeZone: string;
  location: string;
  description: string;
  truckId: string;
  truckName: string;
  clientEmail?: string;
  statusLabel: string;
  fingerprint: string;
}

export interface CalendarExportBatchResult {
  created: number;
  updated: number;
  skipped: number;
  failed: number;
  errors: string[];
  updatedSyncedEvents: Record<string, SyncedCalendarEventRecord>;
}

export class GoogleCalendarAuthExpiredError extends Error {
  constructor(message = 'Your Google Calendar session has expired. Please sign in with Google again.') {
    super(message);
    this.name = 'GoogleCalendarAuthExpiredError';
  }
}

export const DEFAULT_GOOGLE_CALENDAR_CONFIG: GoogleCalendarSyncConfig = {
  calendarId: 'primary',
  calendarSummary: 'Primary Calendar',
  autoExportEnabled: true,
  includeCateringEvents: true,
  includeParkingSpots: true,
  includePastEvents: false,
  syncedEvents: {},
};

// Strictly in-memory OAuth access token cache (never written to localStorage or sessionStorage)
let cachedAccessToken: string | null = null;
let cachedGoogleEmail: string | null = null;
let cachedCalendarUser: User | null = null;
let isSigningIn = false;
const tokenListeners = new Set<(token: string | null, email: string | null) => void>();

function notifyTokenListeners() {
  tokenListeners.forEach((listener) => {
    try {
      listener(cachedAccessToken, cachedGoogleEmail);
    } catch {
      // ignore subscriber callback error
    }
  });
}

// Clear in-memory Google Calendar access token automatically whenever primary Firebase Auth user signs out
onAuthStateChanged(auth, (user: User | null) => {
  if (!user && !isSigningIn) {
    cachedAccessToken = null;
    cachedGoogleEmail = null;
    cachedCalendarUser = null;
    firebaseSignOut(getCalendarOAuthAuth()).catch(() => {});
    notifyTokenListeners();
  }
});

/**
 * Subscribe to in-memory Google Calendar auth state changes
 */
export function initGoogleCalendarAuth(
  onAuthSuccess?: (user: User, token: string) => void,
  onAuthFailure?: () => void
): () => void {
  const unsubscribeFirebase = onAuthStateChanged(auth, (user: User | null) => {
    if (user) {
      if (cachedAccessToken) {
        onAuthSuccess?.(cachedCalendarUser || user, cachedAccessToken);
      } else if (!isSigningIn) {
        cachedAccessToken = null;
        onAuthFailure?.();
      }
    } else {
      cachedAccessToken = null;
      cachedGoogleEmail = null;
      cachedCalendarUser = null;
      onAuthFailure?.();
    }
  });

  const tokenListener = (token: string | null) => {
    const activeUser = cachedCalendarUser || auth.currentUser;
    if (token && activeUser) {
      onAuthSuccess?.(activeUser, token);
    } else if (!token && !isSigningIn) {
      onAuthFailure?.();
    }
  };

  tokenListeners.add(tokenListener);

  return () => {
    unsubscribeFirebase();
    tokenListeners.delete(tokenListener);
  };
}

/**
 * Authenticate with Google via the dedicated Calendar OAuth Firebase Auth popup
 * and obtain a Calendar API access token without touching the primary app session.
 */
export async function connectGoogleCalendar(loginHint?: string): Promise<{
  user: User;
  accessToken: string;
  email: string | null;
}> {
  const provider = new GoogleAuthProvider();
  GOOGLE_CALENDAR_SCOPES.forEach((scope) => provider.addScope(scope));

  const customParams: Record<string, string> = {
    prompt: 'consent',
  };
  if (loginHint) {
    customParams.login_hint = loginHint;
  }
  provider.setCustomParameters(customParams);

  try {
    isSigningIn = true;
    const calendarAuth = getCalendarOAuthAuth();
    const result = await signInWithPopup(calendarAuth, provider);
    const credential = GoogleAuthProvider.credentialFromResult(result);
    if (!credential?.accessToken) {
      throw new Error('Could not obtain a Google Calendar access token. Please try signing in again.');
    }

    cachedAccessToken = credential.accessToken;
    cachedCalendarUser = result.user;
    cachedGoogleEmail = result.user.email || loginHint || null;
    notifyTokenListeners();

    return {
      user: result.user,
      accessToken: cachedAccessToken,
      email: cachedGoogleEmail,
    };
  } finally {
    isSigningIn = false;
  }
}

export function getGoogleCalendarAccessToken(): string | null {
  return cachedAccessToken;
}

export function getConnectedGoogleEmail(): string | null {
  return cachedGoogleEmail;
}

export function clearGoogleCalendarAccessToken(): void {
  cachedAccessToken = null;
  cachedGoogleEmail = null;
  cachedCalendarUser = null;
  firebaseSignOut(getCalendarOAuthAuth()).catch(() => {});
  notifyTokenListeners();
}

function getLocalIsoDate(d: Date = new Date()): string {
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

function resolveUserTimeZone(): string {
  const configured = fastShiftPresetService.getDefaultTimeZone();
  if (isValidTimeZone(configured)) return configured;
  return getBrowserTimeZone();
}

function extractIsoDate(value?: string | null): string | null {
  if (!value) return null;
  const trimmed = String(value).trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) return trimmed;
  if (/^\d{4}-\d{2}-\d{2}T/.test(trimmed)) return trimmed.slice(0, 10);
  const parsed = new Date(trimmed);
  if (!isNaN(parsed.getTime())) {
    return getLocalIsoDate(parsed);
  }
  return null;
}

function extractTimePortion(value?: string | null): string | undefined {
  if (!value) return undefined;
  const trimmed = String(value).trim();
  if (!trimmed) return undefined;
  if (trimmed.includes('T')) {
    const parsed = new Date(trimmed);
    if (!isNaN(parsed.getTime())) {
      const h = String(parsed.getHours()).padStart(2, '0');
      const m = String(parsed.getMinutes()).padStart(2, '0');
      return `${h}:${m}`;
    }
    const afterT = trimmed.split('T')[1];
    if (afterT && afterT.length >= 5) {
      return afterT.slice(0, 5);
    }
  }
  return trimmed;
}

function buildEventDates(
  isoDate: string,
  startRaw?: string,
  endRaw?: string,
  defaultStartHour = 11,
  defaultDurationHours = 3,
  timeZone?: string
): { startIso: string; endIso: string; startLabel: string; endLabel: string } {
  const startTimeStr = extractTimePortion(startRaw);
  const endTimeStr = extractTimePortion(endRaw);

  const startDate = parseLocalDateTime(isoDate, startTimeStr, defaultStartHour);
  let endDate = endTimeStr
    ? parseLocalDateTime(isoDate, endTimeStr, defaultStartHour + defaultDurationHours)
    : new Date(startDate.getTime() + defaultDurationHours * 60 * 60 * 1000);

  if (endDate <= startDate) {
    endDate = new Date(startDate.getTime() + Math.max(1, defaultDurationHours) * 60 * 60 * 1000);
  }

  const startHHMM = `${String(startDate.getHours()).padStart(2, '0')}:${String(startDate.getMinutes()).padStart(2, '0')}`;
  const endHHMM = `${String(endDate.getHours()).padStart(2, '0')}:${String(endDate.getMinutes()).padStart(2, '0')}`;

  const resolvedTz = isValidTimeZone(timeZone) ? timeZone! : resolveUserTimeZone();
  const startIso = buildZonedDateTimeIso(isoDate, startHHMM, resolvedTz, defaultStartHour);
  const endIso = buildZonedDateTimeIso(isoDate, endHHMM, resolvedTz, defaultStartHour + defaultDurationHours);

  return {
    startIso,
    endIso,
    startLabel: formatTime12h(startHHMM),
    endLabel: formatTime12h(endHHMM),
  };
}

function computeFingerprint(parts: (string | number | undefined)[]): string {
  return parts
    .map((p) => String(p ?? '').trim())
    .join('|');
}

function buildGoogleCalendarRequestBody(event: ExportableOwnerEvent) {
  const isCatering = event.sourceType === 'catering';
  return {
    summary: event.title,
    location: event.location,
    description: event.description,
    start: {
      dateTime: event.startDateTimeIso,
      timeZone: event.timeZone,
    },
    end: {
      dateTime: event.endDateTimeIso,
      timeZone: event.timeZone,
    },
    colorId: isCatering ? '5' : '9', // Banana (Amber) for catering, Blueberry (Indigo) for parking spots
    reminders: {
      useDefault: false,
      overrides: isCatering
        ? [
            { method: 'email', minutes: 24 * 60 },
            { method: 'popup', minutes: 120 },
          ]
        : [{ method: 'popup', minutes: 60 }],
    },
    extendedProperties: {
      private: {
        bftSourceKey: event.sourceKey,
        bftSourceType: event.sourceType,
        bftTruckId: event.truckId,
      },
    },
  };
}

async function googleCalendarFetch(url: string, options: RequestInit = {}): Promise<Response> {
  const token = cachedAccessToken;
  if (!token) {
    throw new GoogleCalendarAuthExpiredError();
  }

  const headers = new Headers(options.headers || {});
  headers.set('Authorization', `Bearer ${token}`);
  if (options.body && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }

  const res = await fetch(url, { ...options, headers });

  if (res.status === 401) {
    clearGoogleCalendarAccessToken();
    throw new GoogleCalendarAuthExpiredError();
  }

  return res;
}

export const googleCalendarService = {
  /**
   * Fetch all calendars the signed-in Google user can write events to
   */
  async listWritableCalendars(): Promise<GoogleCalendarInfo[]> {
    const res = await googleCalendarFetch(
      `${CALENDAR_API_BASE}/users/me/calendarList?minAccessRole=writer&showDeleted=false&showHidden=false`
    );

    if (!res.ok) {
      const errBody = await res.json().catch(() => ({}));
      const msg = errBody?.error?.message || `Google Calendar API returned HTTP ${res.status}`;
      throw new Error(msg);
    }

    const data = await res.json();
    const items: GoogleCalendarInfo[] = Array.isArray(data.items)
      ? data.items.map((item: any) => ({
          id: item.id,
          summary: item.primary ? `${item.summary || 'Primary Calendar'} (Primary)` : (item.summary || item.id),
          description: item.description,
          primary: Boolean(item.primary),
          accessRole: item.accessRole,
          backgroundColor: item.backgroundColor,
          timeZone: item.timeZone,
        }))
      : [];

    // Put primary calendar first
    items.sort((a, b) => (a.primary ? -1 : b.primary ? 1 : a.summary.localeCompare(b.summary)));
    return items;
  },

  /**
   * Load persisted Google Calendar sync configuration & synced event mappings for an owner
   */
  async getSyncConfig(userId: string): Promise<GoogleCalendarSyncConfig> {
    let localConfig: GoogleCalendarSyncConfig = { ...DEFAULT_GOOGLE_CALENDAR_CONFIG, syncedEvents: {} };

    if (userId && typeof localStorage !== 'undefined') {
      try {
        const raw = localStorage.getItem(`${LOCAL_CONFIG_PREFIX}${userId}`);
        if (raw) {
          const parsed = JSON.parse(raw);
          if (parsed && typeof parsed === 'object') {
            localConfig = {
              ...DEFAULT_GOOGLE_CALENDAR_CONFIG,
              ...parsed,
              syncedEvents: parsed.syncedEvents && typeof parsed.syncedEvents === 'object' ? parsed.syncedEvents : {},
            };
          }
        }
      } catch {
        // ignore invalid cache
      }
    }

    if (!userId || isQuotaExhausted()) {
      return localConfig;
    }

    try {
      const docRef = doc(db, CONFIG_COLLECTION, userId);
      const snap = await getDoc(docRef);
      if (snap.exists() && snap.data()?.googleCalendarSync && typeof snap.data().googleCalendarSync === 'object') {
        const remote = snap.data().googleCalendarSync;
        const merged: GoogleCalendarSyncConfig = {
          ...DEFAULT_GOOGLE_CALENDAR_CONFIG,
          ...remote,
          syncedEvents: remote.syncedEvents && typeof remote.syncedEvents === 'object' ? remote.syncedEvents : {},
        };

        if (typeof localStorage !== 'undefined') {
          try {
            localStorage.setItem(`${LOCAL_CONFIG_PREFIX}${userId}`, JSON.stringify(merged));
          } catch {
            // ignore
          }
        }
        return merged;
      }
      return localConfig;
    } catch (e) {
      if (isQuotaError(e)) {
        markQuotaExhausted();
      } else {
        console.warn('Could not load Google Calendar sync config from Firestore:', e);
      }
      return localConfig;
    }
  },

  /**
   * Save Google Calendar sync configuration & synced event mappings (never stores access tokens)
   */
  async saveSyncConfig(userId: string, config: GoogleCalendarSyncConfig): Promise<void> {
    if (!userId) return;

    // Trim syncedEvents to at most 400 most recent records to stay well within Firestore 1MB doc limit
    const entries = Object.entries(config.syncedEvents || {});
    const trimmedEntries = entries.length > 400
      ? entries
          .sort((a, b) => (b[1].syncedAt || '').localeCompare(a[1].syncedAt || ''))
          .slice(0, 400)
      : entries;

    const sanitizedConfig: GoogleCalendarSyncConfig = {
      calendarId: config.calendarId || 'primary',
      calendarSummary: config.calendarSummary || 'Primary Calendar',
      autoExportEnabled: Boolean(config.autoExportEnabled),
      includeCateringEvents: config.includeCateringEvents !== false,
      includeParkingSpots: config.includeParkingSpots !== false,
      includePastEvents: Boolean(config.includePastEvents),
      ...(config.connectedEmail ? { connectedEmail: config.connectedEmail } : {}),
      ...(config.lastSyncedAt ? { lastSyncedAt: config.lastSyncedAt } : {}),
      syncedEvents: Object.fromEntries(trimmedEntries),
    };

    if (typeof localStorage !== 'undefined') {
      try {
        localStorage.setItem(`${LOCAL_CONFIG_PREFIX}${userId}`, JSON.stringify(sanitizedConfig));
      } catch {
        // ignore storage quota errors
      }
    }

    if (isQuotaExhausted()) return;

    try {
      const docRef = doc(db, CONFIG_COLLECTION, userId);
      await setDoc(
        docRef,
        {
          userId,
          googleCalendarSync: sanitizedConfig,
          updatedAt: new Date().toISOString(),
        },
        { merge: true }
      );
    } catch (e) {
      if (isQuotaError(e)) {
        markQuotaExhausted();
        return;
      }
      console.warn('Could not save Google Calendar sync config to Firestore:', e);
      throw e;
    }
  },

  /**
   * Collect all booked catering events and booked parking spots for the owner's truck(s)
   */
  async collectExportableOwnerEvents(params: {
    trucks: Truck[];
    activeTruckId?: string;
    includeAllTrucks?: boolean;
    includePastEvents?: boolean;
  }): Promise<ExportableOwnerEvent[]> {
    const { trucks, activeTruckId, includeAllTrucks = true, includePastEvents = false } = params;
    const targetTrucks = includeAllTrucks
      ? trucks
      : trucks.filter((t) => t.id === activeTruckId);

    if (targetTrucks.length === 0) return [];

    const timeZone = resolveUserTimeZone();
    const todayIso = getTodayIsoInTimeZone(timeZone);

    const locations = await locationService.getAllLocations().catch(() => [] as Location[]);
    const locationsById: Record<string, Location> = {};
    locations.forEach((loc) => {
      locationsById[loc.id] = loc;
    });

    const events: ExportableOwnerEvent[] = [];
    const seenKeys = new Set<string>();

    await Promise.all(
      targetTrucks.map(async (truck) => {
        const [dispatchedItems, manualLeads, manualQuotes, schedules] = await Promise.all([
          cateringService.getDispatchedRequestsForTruck(truck.id).catch(() => []),
          cateringService.getManualLeadsForTruck(truck.id).catch(() => [] as ManualLead[]),
          cateringService.getManualQuotesForTruck(truck.id).catch(() => [] as ManualQuote[]),
          scheduleService.getSchedulesByTruck(truck.id).catch(() => [] as Schedule[]),
        ]);

        // 1. Booked Marketplace Catering RFPs (AWARDED / SELECTED)
        dispatchedItems.forEach((item: { request: CateringRequest; existingBid?: CateringBid; computedState: string }) => {
          const req = item.request;
          const bid = item.existingBid;
          const isAwarded =
            item.computedState === 'AWARDED' ||
            bid?.status === 'SELECTED' ||
            (req.awardedBidId && bid?.id && req.awardedBidId === bid.id);

          if (!isAwarded) return;
          if (req.status === 'cancelled' || (req as any).status === 'CANCELLED') return;

          const isoDate = extractIsoDate(req.serviceStartTime || req.serviceEndTime || (req as any).eventDate);
          if (!isoDate) return;
          if (!includePastEvents && isoDate < todayIso) return;

          const sourceKey = `catering_rfp_${truck.id}_${req.id}`;
          if (seenKeys.has(sourceKey)) return;
          seenKeys.add(sourceKey);

          const { startIso, endIso, startLabel, endLabel } = buildEventDates(
            isoDate,
            req.serviceStartTime,
            req.serviceEndTime,
            11,
            3,
            timeZone
          );

          const eventName =
            req.eventTitle ||
            (req.eventType === 'private_catering' ? 'Private Catering' : req.eventType || 'Catering Event');
          const title = `🍽️ ${truck.name} Catering: ${eventName}`;
          const location = req.eventAddress || 'Event Venue (See Catering Vault)';
          const amount = Number(bid?.totalBidAmount) || Number(req.budgetAmount) || 0;

          const descriptionLines = [
            `Booked Catering Event via Food Truck Owner Dashboard`,
            `Food Truck: ${truck.name}`,
            `Client: ${req.clientName || 'Event Host'}`,
            req.clientEmail ? `Client Email: ${req.clientEmail}` : '',
            req.clientPhone ? `Client Phone: ${req.clientPhone}` : '',
            req.headcount ? `Guest Count: ${req.headcount} guests` : '',
            amount > 0 ? `Contract Total: $${amount.toLocaleString()}` : '',
            bid?.selectedPackageTierName ? `Package: ${bid.selectedPackageTierName}` : '',
            req.dietaryPreferences?.length ? `Dietary Notes: ${req.dietaryPreferences.join(', ')}` : '',
            req.specialRequests ? `Special Requests: ${req.specialRequests}` : '',
            `Reference ID: ${req.id}`,
          ].filter(Boolean);

          const description = descriptionLines.join('\n');

          events.push({
            sourceKey,
            sourceType: 'catering',
            subTypeLabel: 'Booked Catering RFP',
            title,
            date: isoDate,
            startTimeLabel: startLabel,
            endTimeLabel: endLabel,
            startDateTimeIso: startIso,
            endDateTimeIso: endIso,
            timeZone,
            location,
            description,
            truckId: truck.id,
            truckName: truck.name,
            clientEmail: req.clientEmail,
            statusLabel: 'Confirmed Catering',
            fingerprint: computeFingerprint([title, startIso, endIso, location, description]),
          });
        });

        // 2. Won / Accepted Manual CRM & Private QR Catering Events
        const quotesByLeadId: Record<string, ManualQuote> = {};
        manualQuotes.forEach((q) => {
          if (q.leadId) {
            const existing = quotesByLeadId[q.leadId];
            if (!existing || q.status === 'ACCEPTED') {
              quotesByLeadId[q.leadId] = q;
            }
          }
        });

        manualLeads.forEach((lead) => {
          const quote = quotesByLeadId[lead.id];
          const isWon = lead.status === 'WON' || quote?.status === 'ACCEPTED';
          if (!isWon) return;

          const isoDate = extractIsoDate(lead.eventDate || quote?.eventDate);
          if (!isoDate) return;
          if (!includePastEvents && isoDate < todayIso) return;

          const sourceKey = `catering_manual_${truck.id}_${lead.id}`;
          if (seenKeys.has(sourceKey)) return;
          seenKeys.add(sourceKey);

          const { startIso, endIso, startLabel, endLabel } = buildEventDates(
            isoDate,
            (lead as any).startTime || (lead as any).serviceStartTime,
            (lead as any).endTime || (lead as any).serviceEndTime,
            11,
            3,
            timeZone
          );

          const title = `🍽️ ${truck.name} Catering: ${lead.eventType || lead.clientName || 'Private Event'}`;
          const location = lead.eventLocation || quote?.eventLocation || 'Private Catering Venue';
          const total = Number(quote?.totalAmount) || 0;

          const descriptionLines = [
            `Booked Catering Event (Direct / QR Lead)`,
            `Food Truck: ${truck.name}`,
            `Client: ${lead.clientName || 'Client'}`,
            lead.clientEmail ? `Client Email: ${lead.clientEmail}` : '',
            lead.clientPhone ? `Client Phone: ${lead.clientPhone}` : '',
            lead.guestCount ? `Guest Count: ${lead.guestCount} guests` : '',
            total > 0 ? `Accepted Quote Total: $${total.toLocaleString()}` : '',
            quote?.packageNameSnapshot ? `Package: ${quote.packageNameSnapshot}` : '',
            lead.internalNotes ? `Notes: ${lead.internalNotes}` : '',
          ].filter(Boolean);

          const description = descriptionLines.join('\n');

          events.push({
            sourceKey,
            sourceType: 'catering',
            subTypeLabel: (lead as any).leadSource === 'QR_EXCLUSIVE' ? 'Booked QR Catering' : 'Booked Manual Catering',
            title,
            date: isoDate,
            startTimeLabel: startLabel,
            endTimeLabel: endLabel,
            startDateTimeIso: startIso,
            endDateTimeIso: endIso,
            timeZone,
            location,
            description,
            truckId: truck.id,
            truckName: truck.name,
            clientEmail: lead.clientEmail,
            statusLabel: 'Won & Booked',
            fingerprint: computeFingerprint([title, startIso, endIso, location, description]),
          });
        });

        // 3. Booked Parking Spots / Street Shifts
        schedules.forEach((sched) => {
          const status = String(sched.status || 'confirmed').toLowerCase();
          if (status === 'cancelled' || status === 'rejected') return;

          const isoDate = extractIsoDate(sched.date);
          if (!isoDate) return;
          if (!includePastEvents && isoDate < todayIso) return;

          const sourceKey = `parking_spot_${truck.id}_${sched.id}`;
          if (seenKeys.has(sourceKey)) return;
          seenKeys.add(sourceKey);

          const loc = sched.locationId ? locationsById[sched.locationId] : undefined;
          const locName = loc?.name || sched.eventName || 'Booked Parking Spot';
          const spotSuffix = sched.spotNumber ? ` (Spot #${sched.spotNumber})` : '';
          const title = `🚚 ${truck.name} @ ${locName}${spotSuffix}`;
          const location = loc?.address || locName;

          const eventTimeZone = isValidTimeZone(sched.timeZone)
            ? sched.timeZone!
            : isValidTimeZone(loc?.timeZone)
              ? loc!.timeZone!
              : timeZone;

          const { startIso, endIso, startLabel, endLabel } = buildEventDates(
            isoDate,
            sched.startTime,
            sched.endTime,
            11,
            3,
            eventTimeZone
          );

          const descriptionLines = [
            `Booked Food Truck Parking Spot`,
            `Food Truck: ${truck.name}`,
            `Venue / Hub: ${locName}`,
            sched.spotNumber ? `Assigned Stall: Spot #${sched.spotNumber}` : '',
            `Status: ${status === 'pending' ? 'Pending Approval' : 'Confirmed'}`,
            loc?.contactName ? `Site Contact: ${loc.contactName}${loc.contactPhone ? ` (${loc.contactPhone})` : ''}` : '',
            loc?.gateAccessCode ? `Gate Access Code: ${loc.gateAccessCode}` : '',
            loc?.parkingInstructions ? `Parking Instructions: ${loc.parkingInstructions}` : '',
            sched.notes ? `Shift Notes: ${sched.notes}` : '',
          ].filter(Boolean);

          const description = descriptionLines.join('\n');

          events.push({
            sourceKey,
            sourceType: 'parking_spot',
            subTypeLabel: sched.spotNumber ? `Parking Spot #${sched.spotNumber}` : 'Booked Parking Spot',
            title,
            date: isoDate,
            startTimeLabel: startLabel,
            endTimeLabel: endLabel,
            startDateTimeIso: startIso,
            endDateTimeIso: endIso,
            timeZone: eventTimeZone,
            location,
            description,
            truckId: truck.id,
            truckName: truck.name,
            statusLabel: status === 'pending' ? 'Pending Spot' : 'Confirmed Spot',
            fingerprint: computeFingerprint([title, startIso, endIso, location, description]),
          });
        });
      })
    );

    events.sort((a, b) => a.startDateTimeIso.localeCompare(b.startDateTimeIso));
    return events;
  },

  /**
   * Export (create or update) confirmed bookings into the selected Google Calendar.
   * Must ONLY be invoked after explicit user confirmation in the UI.
   */
  async exportEventsToGoogleCalendar(
    calendarId: string,
    events: ExportableOwnerEvent[],
    existingSyncedEvents: Record<string, SyncedCalendarEventRecord>
  ): Promise<CalendarExportBatchResult> {
    const encodedCalId = encodeURIComponent(calendarId || 'primary');
    const updatedSyncedEvents: Record<string, SyncedCalendarEventRecord> = { ...existingSyncedEvents };

    let created = 0;
    let updated = 0;
    let skipped = 0;
    let failed = 0;
    const errors: string[] = [];

    for (const evt of events) {
      const existing = updatedSyncedEvents[evt.sourceKey];

      // Already synced to this calendar with identical details
      if (existing && existing.calendarId === calendarId && existing.fingerprint === evt.fingerprint) {
        skipped++;
        continue;
      }

      const body = JSON.stringify(buildGoogleCalendarRequestBody(evt));

      try {
        let savedGoogleEvent: any = null;
        let wasUpdated = false;

        if (existing && existing.calendarId === calendarId && existing.googleEventId) {
          const patchRes = await googleCalendarFetch(
            `${CALENDAR_API_BASE}/calendars/${encodedCalId}/events/${encodeURIComponent(existing.googleEventId)}`,
            {
              method: 'PATCH',
              body,
            }
          );

          if (patchRes.ok) {
            savedGoogleEvent = await patchRes.json();
            wasUpdated = true;
          } else if (patchRes.status !== 404 && patchRes.status !== 410) {
            const errJson = await patchRes.json().catch(() => ({}));
            throw new Error(errJson?.error?.message || `HTTP ${patchRes.status}`);
          }
        }

        if (!savedGoogleEvent) {
          const postRes = await googleCalendarFetch(
            `${CALENDAR_API_BASE}/calendars/${encodedCalId}/events`,
            {
              method: 'POST',
              body,
            }
          );

          if (!postRes.ok) {
            const errJson = await postRes.json().catch(() => ({}));
            throw new Error(errJson?.error?.message || `HTTP ${postRes.status}`);
          }

          savedGoogleEvent = await postRes.json();
        }

        updatedSyncedEvents[evt.sourceKey] = {
          sourceKey: evt.sourceKey,
          sourceType: evt.sourceType,
          googleEventId: savedGoogleEvent.id,
          calendarId,
          fingerprint: evt.fingerprint,
          title: evt.title,
          date: evt.date,
          htmlLink: savedGoogleEvent.htmlLink,
          syncedAt: new Date().toISOString(),
        };

        if (wasUpdated) {
          updated++;
        } else {
          created++;
        }
      } catch (err: any) {
        if (err instanceof GoogleCalendarAuthExpiredError) {
          throw err;
        }
        failed++;
        errors.push(`${evt.title} (${evt.date}): ${err?.message || 'Failed to sync'}`);
      }
    }

    return {
      created,
      updated,
      skipped,
      failed,
      errors,
      updatedSyncedEvents,
    };
  },

  /**
   * Remove a previously exported event from Google Calendar.
   * Must ONLY be invoked after explicit user confirmation in the UI.
   */
  async removeSyncedEventFromGoogleCalendar(
    record: SyncedCalendarEventRecord
  ): Promise<void> {
    const encodedCalId = encodeURIComponent(record.calendarId || 'primary');
    const encodedEventId = encodeURIComponent(record.googleEventId);

    const res = await googleCalendarFetch(
      `${CALENDAR_API_BASE}/calendars/${encodedCalId}/events/${encodedEventId}`,
      { method: 'DELETE' }
    );

    // 204 No Content = deleted; 404/410 = already removed on Google Calendar
    if (!res.ok && res.status !== 404 && res.status !== 410) {
      const errJson = await res.json().catch(() => ({}));
      throw new Error(errJson?.error?.message || `Failed to delete event (HTTP ${res.status})`);
    }
  },
};
