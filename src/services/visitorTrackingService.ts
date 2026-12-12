import { 
  collection, 
  doc, 
  setDoc, 
  updateDoc, 
  getDocs, 
  getDoc,
  query, 
  where, 
  orderBy, 
  limit, 
  serverTimestamp, 
  deleteDoc,
  writeBatch
} from 'firebase/firestore';
import { db } from '../firebase';
import { VisitorSession, MapsApiUsageEvent, VisitorDeviceInfo, VisitorLocationInfo } from '../types';
import { isQuotaError, markQuotaExhausted, isQuotaExhausted } from './quotaFallbackService';

const SESSIONS_COLLECTION = 'visitor_sessions';
const MAPS_EVENTS_COLLECTION = 'maps_api_events';

// Bot Detection Heuristics
function detectBotHeuristics(): { isBot: boolean; botScore: number; botFlags: string[]; botReason?: string } {
  const flags: string[] = [];
  let score = 0;
  const ua = (typeof navigator !== 'undefined' ? navigator.userAgent : '').toLowerCase();

  // 1. Webdriver automated controller flag
  if (typeof navigator !== 'undefined' && (navigator as any).webdriver) {
    flags.push('navigator.webdriver=true (Automated testing/browser)');
    score += 85;
  }

  // 2. Known crawler / scraper User Agents
  const botUaPatterns = [
    { pattern: 'googlebot', name: 'Googlebot' },
    { pattern: 'bingbot', name: 'Bingbot' },
    { pattern: 'yandexbot', name: 'YandexBot' },
    { pattern: 'duckduckbot', name: 'DuckDuckBot' },
    { pattern: 'baiduspider', name: 'Baiduspider' },
    { pattern: 'bytespider', name: 'ByteSpider' },
    { pattern: 'petalbot', name: 'PetalBot' },
    { pattern: 'headlesschrome', name: 'Headless Chrome' },
    { pattern: 'phantomjs', name: 'PhantomJS' },
    { pattern: 'selenium', name: 'Selenium' },
    { pattern: 'puppeteer', name: 'Puppeteer' },
    { pattern: 'playwright', name: 'Playwright' },
    { pattern: 'ahrefsbot', name: 'AhrefsBot' },
    { pattern: 'semrushbot', name: 'SemrushBot' },
    { pattern: 'mj12bot', name: 'MJ12bot' },
    { pattern: 'facebookexternalhit', name: 'Facebook Crawler' },
    { pattern: 'twitterbot', name: 'Twitterbot' },
    { pattern: 'slackbot', name: 'Slackbot' },
    { pattern: 'telegrambot', name: 'TelegramBot' },
    { pattern: 'discordbot', name: 'DiscordBot' },
    { pattern: 'python-requests', name: 'Python Requests' },
    { pattern: 'axios', name: 'Axios HTTP Client' },
    { pattern: 'curl/', name: 'cURL CLI' },
    { pattern: 'wget/', name: 'Wget CLI' },
    { pattern: 'postmanruntime', name: 'Postman Client' }
  ];

  for (const bot of botUaPatterns) {
    if (ua.includes(bot.pattern)) {
      flags.push(`User-Agent Match: ${bot.name}`);
      score += 90;
      break;
    }
  }

  // 3. Phantom / Selenium global object leaks
  if (typeof window !== 'undefined') {
    if ((window as any).callPhantom || (window as any)._phantom) {
      flags.push('PhantomJS global leaks detected');
      score += 95;
    }
    if ((window as any).__nightmare || (window as any).__selenium_unwrapped) {
      flags.push('Selenium global variables found');
      score += 95;
    }
  }

  // 4. Inconsistent screen geometry
  if (typeof window !== 'undefined' && window.screen) {
    if (window.screen.width === 0 || window.screen.height === 0) {
      flags.push('Zero screen geometry (Headless indicator)');
      score += 70;
    }
    if (window.screen.colorDepth === 0) {
      flags.push('Zero screen color depth');
      score += 60;
    }
  }

  // 5. Inconsistent language definition
  if (typeof navigator !== 'undefined' && (!navigator.languages || navigator.languages.length === 0)) {
    flags.push('Missing navigator.languages array');
    score += 40;
  }

  const isBot = score >= 50;
  return {
    isBot,
    botScore: Math.min(100, score),
    botFlags: flags,
    botReason: flags.length > 0 ? flags.join(', ') : undefined
  };
}

// Extract Device Information
function extractDeviceInfo(): VisitorDeviceInfo {
  if (typeof window === 'undefined' || typeof navigator === 'undefined') {
    return {
      deviceType: 'desktop',
      browser: 'Unknown',
      os: 'Unknown',
      userAgent: '',
      screenResolution: '0x0',
      language: 'en',
      timezone: 'UTC',
      isTouchDevice: false,
      isBot: false
    };
  }

  const ua = navigator.userAgent || '';
  const botHeuristics = detectBotHeuristics();

  // Device Type
  let deviceType: 'mobile' | 'tablet' | 'desktop' | 'bot' = 'desktop';
  if (botHeuristics.isBot) {
    deviceType = 'bot';
  } else if (/ipad|tablet|(android(?!.*mobile))/i.test(ua)) {
    deviceType = 'tablet';
  } else if (/mobile|iphone|ipod|android|blackberry|opera mini|iemobile/i.test(ua)) {
    deviceType = 'mobile';
  }

  // Browser Detection
  let browser = 'Other';
  if (ua.includes('Firefox/')) browser = 'Firefox';
  else if (ua.includes('Edg/')) browser = 'Microsoft Edge';
  else if (ua.includes('Chrome/') && !ua.includes('Edg/')) browser = 'Chrome';
  else if (ua.includes('Safari/') && !ua.includes('Chrome/')) browser = 'Safari';
  else if (ua.includes('OPR/') || ua.includes('Opera/')) browser = 'Opera';

  // OS Detection
  let os = 'Unknown OS';
  if (ua.includes('Win')) os = 'Windows';
  else if (ua.includes('Macintosh') || ua.includes('Mac OS')) os = 'macOS';
  else if (ua.includes('iPhone') || ua.includes('iPad') || ua.includes('iOS')) os = 'iOS';
  else if (ua.includes('Android')) os = 'Android';
  else if (ua.includes('Linux')) os = 'Linux';
  else if (ua.includes('CrOS')) os = 'Chrome OS';

  const screenRes = window.screen ? `${window.screen.width}x${window.screen.height}` : 'Unknown';
  const tz = Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC';
  const isTouch = ('ontouchstart' in window) || (navigator.maxTouchPoints > 0);

  return {
    deviceType,
    browser,
    os,
    userAgent: ua,
    screenResolution: screenRes,
    language: navigator.language || 'en-US',
    timezone: tz,
    isTouchDevice: isTouch,
    isBot: botHeuristics.isBot,
    botReason: botHeuristics.botReason
  };
}

// In-Memory Active Session Cache
let currentSessionState: VisitorSession | null = null;
let saveSessionTimeout: any = null;
let cachedLocationInfo: VisitorLocationInfo | null = null;
let locationFetchAttempted = false;

// Async Geo / IP Lookup (Local timezone fallback; avoids CORS-blocked third-party IP lookups on every page)
async function fetchClientGeoLocation(): Promise<VisitorLocationInfo> {
  if (cachedLocationInfo) return cachedLocationInfo;
  if (locationFetchAttempted) return {};
  locationFetchAttempted = true;
  cachedLocationInfo = {};
  return cachedLocationInfo;
}

export const visitorTrackingService = {
  /**
   * Initialize or retrieve the active session for the current visitor
   */
  async initOrUpdateSession(pathname: string, userMeta?: { uid?: string; email?: string; role?: string }): Promise<VisitorSession> {
    if (typeof window === 'undefined') {
      return {} as any;
    }

    const now = Date.now();

    // 1. Persistent visitor token (across multiple visits)
    let visitorToken = '';
    let isFirstVisit = false;
    try {
      visitorToken = localStorage.getItem('bft_visitor_token') || '';
      if (!visitorToken) {
        visitorToken = `vt_${Math.random().toString(36).substring(2, 12)}_${Date.now()}`;
        localStorage.setItem('bft_visitor_token', visitorToken);
        isFirstVisit = true;
      }
    } catch (e) {
      visitorToken = `vt_mem_${Date.now()}`;
    }

    // 2. Session ID (single browser tab / visit session)
    let sessionId = '';
    try {
      sessionId = sessionStorage.getItem('bft_session_id') || '';
      if (!sessionId) {
        sessionId = `sess_${Math.random().toString(36).substring(2, 12)}_${Date.now()}`;
        sessionStorage.setItem('bft_session_id', sessionId);
      }
    } catch (e) {
      sessionId = `sess_mem_${Date.now()}`;
    }

    // Referrer
    let referrer = '';
    let referrerDomain = '';
    try {
      referrer = document.referrer || '';
      if (referrer) {
        try {
          referrerDomain = new URL(referrer).hostname;
        } catch (e) {}
      }
    } catch (e) {}

    const botCheck = detectBotHeuristics();
    const deviceInfo = extractDeviceInfo();

    // If session already in-memory, update route and dwell time
    if (currentSessionState && currentSessionState.sessionId === sessionId) {
      const existing = currentSessionState;
      const pages = existing.pageViews.includes(pathname) 
        ? existing.pageViews 
        : [...existing.pageViews, pathname];

      const durationSec = Math.round((now - existing.firstSeenAt) / 1000);

      currentSessionState = {
        ...existing,
        currentPage: pathname,
        pageViews: pages,
        pageViewCount: pages.length,
        totalDwellTimeSeconds: Math.max(existing.totalDwellTimeSeconds, durationSec),
        lastActiveAt: now,
        userUid: userMeta?.uid || existing.userUid,
        userEmail: userMeta?.email || existing.userEmail,
        userRole: (userMeta?.role as any) || existing.userRole
      };

      this.scheduleSessionSave();
      return currentSessionState;
    }

    // New Session state
    const newSession: VisitorSession = {
      id: sessionId,
      sessionId,
      visitorToken,
      isFirstVisit,
      landingPage: pathname,
      currentPage: pathname,
      pageViews: [pathname],
      pageViewCount: 1,
      referrer,
      referrerDomain: referrerDomain || (referrer ? 'external' : 'direct'),
      device: deviceInfo,
      location: cachedLocationInfo || {},
      mapsApiCallCount: 0,
      mapsServicesUsed: [],
      totalDwellTimeSeconds: 0,
      isBot: botCheck.isBot,
      botScore: botCheck.botScore,
      botFlags: botCheck.botFlags,
      userRole: (userMeta?.role as any) || 'guest',
      userEmail: userMeta?.email,
      userUid: userMeta?.uid,
      firstSeenAt: now,
      lastActiveAt: now,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp()
    };

    currentSessionState = newSession;

    // Fetch geo in background if not already cached
    if (!cachedLocationInfo) {
      fetchClientGeoLocation().then(geo => {
        if (currentSessionState && geo && Object.keys(geo).length > 0) {
          currentSessionState.location = geo;
          this.scheduleSessionSave(true);
        }
      });
    }

    this.scheduleSessionSave(true);
    return newSession;
  },

  /**
   * Track a Google Maps API call or geocoding invocation
   */
  trackMapsApiUsage(
    service: 'maps_js_sdk' | 'geocoding' | 'places_autocomplete' | 'directions' | 'static_map',
    sourcePage: string,
    action: string,
    details?: string
  ): void {
    if (typeof window === 'undefined') return;

    const now = Date.now();
    const sessionId = currentSessionState?.sessionId || (typeof sessionStorage !== 'undefined' ? sessionStorage.getItem('bft_session_id') || 'unknown' : 'unknown');

    // Update in-memory session counter
    if (currentSessionState) {
      currentSessionState.mapsApiCallCount = (currentSessionState.mapsApiCallCount || 0) + 1;
      if (!currentSessionState.mapsServicesUsed.includes(service)) {
        currentSessionState.mapsServicesUsed.push(service);
      }
      currentSessionState.lastActiveAt = now;
      this.scheduleSessionSave();
    }

    // Broadcast local event for live admin telemetry pulse
    try {
      const event = new CustomEvent('bft_maps_api_called', {
        detail: { service, sourcePage, action, details, timestamp: now, sessionId }
      });
      window.dispatchEvent(event);
    } catch (e) {}

    // Async record detailed Maps API event to Firestore
    if (!isQuotaExhausted()) {
      const eventId = `maps_evt_${Math.random().toString(36).substring(2, 10)}_${now}`;
      const eventDocRef = doc(db, MAPS_EVENTS_COLLECTION, eventId);
      
      const eventPayload: MapsApiUsageEvent = {
        id: eventId,
        sessionId,
        service,
        sourcePage: sourcePage || window.location.pathname,
        action,
        details: details || '',
        timestamp: now,
        createdAt: serverTimestamp()
      };

      setDoc(eventDocRef, eventPayload).catch(err => {
        if (isQuotaError(err)) markQuotaExhausted();
      });
    }
  },

  /**
   * Debounced Firestore session sync (1000ms debounce buffer)
   */
  scheduleSessionSave(immediate = false): void {
    if (!currentSessionState) return;

    if (saveSessionTimeout) {
      clearTimeout(saveSessionTimeout);
      saveSessionTimeout = null;
    }

    const performSave = async () => {
      if (!currentSessionState || isQuotaExhausted()) return;

      try {
        const docRef = doc(db, SESSIONS_COLLECTION, currentSessionState.sessionId);
        const payload = {
          ...currentSessionState,
          updatedAt: serverTimestamp()
        };

        await setDoc(docRef, payload, { merge: true });
      } catch (err) {
        if (isQuotaError(err)) {
          markQuotaExhausted();
        } else {
          console.warn('[visitorTrackingService] Session save error:', err);
        }
      }
    };

    if (immediate) {
      performSave();
    } else {
      saveSessionTimeout = setTimeout(performSave, 1200);
    }
  },

  /**
   * Get active session ID from sessionStorage
   */
  getCurrentSessionId(): string | null {
    if (typeof window === 'undefined') return null;
    return currentSessionState?.sessionId || (typeof sessionStorage !== 'undefined' ? sessionStorage.getItem('bft_session_id') : null);
  },

  /**
   * Get currently active in-memory session
   */
  getCurrentSession(): VisitorSession | null {
    return currentSessionState;
  },

  /**
   * Flush session on window unload or tab hidden
   */
  async flushCurrentSession(): Promise<void> {
    if (saveSessionTimeout) {
      clearTimeout(saveSessionTimeout);
      saveSessionTimeout = null;
    }
    if (currentSessionState && !isQuotaExhausted()) {
      try {
        const docRef = doc(db, SESSIONS_COLLECTION, currentSessionState.sessionId);
        await setDoc(docRef, { ...currentSessionState, updatedAt: serverTimestamp() }, { merge: true });
      } catch (e) {}
    }
  },

  /**
   * Super Admin: Fetch all recent visitor sessions
   */
  async getAllSessions(maxCount = 250): Promise<VisitorSession[]> {
    // Flush current session first to ensure current user visit is stored in Firestore
    await this.flushCurrentSession();

    if (isQuotaExhausted()) {
      return currentSessionState ? [currentSessionState] : [];
    }

    try {
      const q = query(
        collection(db, SESSIONS_COLLECTION),
        orderBy('lastActiveAt', 'desc'),
        limit(maxCount)
      );

      const snap = await getDocs(q);
      const results: VisitorSession[] = [];
      snap.forEach(d => {
        results.push({ id: d.id, ...d.data() } as VisitorSession);
      });

      // If active session is in memory and not found in snapshot yet, prepend it
      if (currentSessionState && !results.some(s => s.sessionId === currentSessionState?.sessionId)) {
        results.unshift(currentSessionState);
      }

      return results;
    } catch (err) {
      if (isQuotaError(err)) {
        markQuotaExhausted();
      } else {
        console.error('[visitorTrackingService:getAllSessions] Error:', err);
      }
      return currentSessionState ? [currentSessionState] : [];
    }
  },

  /**
   * Super Admin: Fetch historical sessions matching a specific time range preset
   */
  async getHistoricalSessions(
    timeRange: '24h' | '7d' | '30d' | '90d' | '6m' | '1y' | 'all' = '30d',
    maxCount = 500
  ): Promise<VisitorSession[]> {
    await this.flushCurrentSession();

    const now = Date.now();
    let cutoffMs = 0;

    switch (timeRange) {
      case '24h':
        cutoffMs = now - (24 * 60 * 60 * 1000);
        break;
      case '7d':
        cutoffMs = now - (7 * 24 * 60 * 60 * 1000);
        break;
      case '30d':
        cutoffMs = now - (30 * 24 * 60 * 60 * 1000);
        break;
      case '90d':
        cutoffMs = now - (90 * 24 * 60 * 60 * 1000);
        break;
      case '6m':
        cutoffMs = now - (182 * 24 * 60 * 60 * 1000);
        break;
      case '1y':
        cutoffMs = now - (365 * 24 * 60 * 60 * 1000);
        break;
      case 'all':
      default:
        cutoffMs = 0;
        break;
    }

    if (isQuotaExhausted()) {
      return currentSessionState ? [currentSessionState] : [];
    }

    try {
      let q;
      if (cutoffMs > 0) {
        q = query(
          collection(db, SESSIONS_COLLECTION),
          where('lastActiveAt', '>=', cutoffMs),
          orderBy('lastActiveAt', 'desc'),
          limit(maxCount)
        );
      } else {
        q = query(
          collection(db, SESSIONS_COLLECTION),
          orderBy('lastActiveAt', 'desc'),
          limit(maxCount)
        );
      }

      const snap = await getDocs(q);
      const results: VisitorSession[] = [];
      snap.forEach(d => {
        results.push({ id: d.id, ...d.data() } as VisitorSession);
      });

      if (currentSessionState && !results.some(s => s.sessionId === currentSessionState?.sessionId)) {
        if (cutoffMs === 0 || currentSessionState.lastActiveAt >= cutoffMs) {
          results.unshift(currentSessionState);
        }
      }

      return results;
    } catch (err) {
      if (isQuotaError(err)) {
        markQuotaExhausted();
      } else {
        console.error('[visitorTrackingService:getHistoricalSessions] Error:', err);
      }
      return currentSessionState ? [currentSessionState] : [];
    }
  },

  /**
   * Super Admin: Fetch recent Maps API invocation events
   */
  async getMapsApiEvents(maxCount = 200): Promise<MapsApiUsageEvent[]> {
    if (isQuotaExhausted()) return [];

    try {
      const q = query(
        collection(db, MAPS_EVENTS_COLLECTION),
        orderBy('timestamp', 'desc'),
        limit(maxCount)
      );

      const snap = await getDocs(q);
      const results: MapsApiUsageEvent[] = [];
      snap.forEach(d => {
        results.push({ id: d.id, ...d.data() } as MapsApiUsageEvent);
      });
      return results;
    } catch (err) {
      if (isQuotaError(err)) {
        markQuotaExhausted();
      } else {
        console.error('[visitorTrackingService:getMapsApiEvents] Error:', err);
      }
      return [];
    }
  },

  /**
   * Super Admin: Delete session logs older than X days
   */
  async purgeOldSessions(olderThanDays = 30): Promise<{ deletedSessions: number; deletedEvents: number }> {
    if (isQuotaExhausted()) return { deletedSessions: 0, deletedEvents: 0 };

    const cutoffTimestamp = Date.now() - (olderThanDays * 24 * 60 * 60 * 1000);
    let deletedSessions = 0;
    let deletedEvents = 0;

    try {
      // 1. Purge old sessions
      const sessQ = query(
        collection(db, SESSIONS_COLLECTION),
        where('lastActiveAt', '<', cutoffTimestamp),
        limit(200)
      );
      const sessSnap = await getDocs(sessQ);
      const batch = writeBatch(db);
      sessSnap.forEach(d => {
        batch.delete(d.ref);
        deletedSessions++;
      });

      // 2. Purge old maps events
      const eventsQ = query(
        collection(db, MAPS_EVENTS_COLLECTION),
        where('timestamp', '<', cutoffTimestamp),
        limit(200)
      );
      const eventsSnap = await getDocs(eventsQ);
      eventsSnap.forEach(d => {
        batch.delete(d.ref);
        deletedEvents++;
      });

      if (deletedSessions > 0 || deletedEvents > 0) {
        await batch.commit();
      }
    } catch (err) {
      console.error('[visitorTrackingService:purgeOldSessions] Error:', err);
    }

    return { deletedSessions, deletedEvents };
  }
};

// Global Listener for tab close/visibility changes
if (typeof window !== 'undefined') {
  window.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden') {
      visitorTrackingService.flushCurrentSession();
    }
  });
  window.addEventListener('beforeunload', () => {
    visitorTrackingService.flushCurrentSession();
  });
}
