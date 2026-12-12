import { 
  collection, 
  doc, 
  setDoc, 
  getDocs, 
  deleteDoc,
  writeBatch,
  query, 
  orderBy, 
  limit, 
  serverTimestamp, 
  Timestamp,
  onSnapshot
} from 'firebase/firestore';
import { db } from '../firebase';
import { LoginHistoryEntry, UserRole } from '../types';
import { isQuotaError, isQuotaExhausted } from './quotaFallbackService';

const LOGIN_HISTORY_COLLECTION = 'login_history';

/**
 * Parses userAgent string into human-readable browser and operating system tags
 */
export function parseClientEnvironment(ua: string = typeof navigator !== 'undefined' ? navigator.userAgent : ''): { browser: string; os: string } {
  let browser = 'Unknown Browser';
  let os = 'Unknown OS';

  if (!ua) return { browser, os };

  // Detect Operating System
  if (ua.includes('Win')) os = 'Windows';
  else if (ua.includes('Mac')) os = 'macOS';
  else if (ua.includes('Linux')) os = 'Linux';
  else if (ua.includes('Android')) os = 'Android';
  else if (ua.includes('iPhone') || ua.includes('iPad')) os = 'iOS';

  // Detect Browser
  if (ua.includes('Edg/')) browser = 'Edge';
  else if (ua.includes('Chrome/')) browser = 'Chrome';
  else if (ua.includes('Safari/') && !ua.includes('Chrome/')) browser = 'Safari';
  else if (ua.includes('Firefox/')) browser = 'Firefox';
  else if (ua.includes('Opera/') || ua.includes('OPR/')) browser = 'Opera';

  return { browser, os };
}

export const loginHistoryService = {
  /**
   * Records a user authentication event in Firestore login_history
   */
  async recordLoginEvent(params: {
    uid: string;
    email: string;
    name?: string;
    role: UserRole;
    authMethod: 'google' | 'email_password' | 'apple' | 'session_refresh' | 'anonymous';
    status?: 'success' | 'failed' | 'stale_purged' | 'incognito_purged';
    isIncognito?: boolean;
    metadata?: Record<string, any>;
  }): Promise<void> {
    if (isQuotaExhausted()) return;

    try {
      const { browser, os } = parseClientEnvironment();
      const eventId = `log_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`;
      const docRef = doc(db, LOGIN_HISTORY_COLLECTION, eventId);

      const entry: Partial<LoginHistoryEntry> = {
        id: eventId,
        uid: params.uid,
        email: params.email,
        name: params.name || params.email.split('@')[0],
        role: params.role,
        authMethod: params.authMethod,
        status: params.status || 'success',
        browser,
        os,
        userAgent: typeof navigator !== 'undefined' ? navigator.userAgent : '',
        isIncognito: params.isIncognito ?? false,
        timestamp: serverTimestamp(),
        metadata: params.metadata || {}
      };

      await setDoc(docRef, entry);
    } catch (err) {
      if (!isQuotaError(err)) {
        console.warn('[loginHistoryService:recordLoginEvent] Failed to record login history:', err);
      }
    }
  },

  /**
   * Fetches recent login records ordered by most recent first
   */
  async getRecentLogins(maxLimit: number = 100): Promise<LoginHistoryEntry[]> {
    try {
      const q = query(
        collection(db, LOGIN_HISTORY_COLLECTION),
        orderBy('timestamp', 'desc'),
        limit(maxLimit)
      );

      const snap = await getDocs(q);
      if (snap.empty) {
        return [];
      }

      return snap.docs.map(d => {
        const data = d.data();
        return {
          id: d.id,
          uid: data.uid || '',
          email: data.email || '',
          name: data.name || '',
          role: data.role || 'foodie',
          authMethod: data.authMethod || 'email_password',
          status: data.status || 'success',
          ip: data.ip || 'Local / HTTPS',
          userAgent: data.userAgent || '',
          browser: data.browser || 'Chrome',
          os: data.os || 'Desktop',
          isIncognito: data.isIncognito === true,
          timestamp: data.timestamp || Timestamp.now(),
          metadata: data.metadata || {}
        } as LoginHistoryEntry;
      });
    } catch (err) {
      console.warn('[loginHistoryService:getRecentLogins] Firestore query failed:', err);
      return [];
    }
  },

  /**
   * Subscribe in real-time to the login history audit stream
   */
  subscribeToRecentLogins(
    callback: (logins: LoginHistoryEntry[]) => void,
    maxLimit: number = 75
  ): () => void {
    try {
      const q = query(
        collection(db, LOGIN_HISTORY_COLLECTION),
        orderBy('timestamp', 'desc'),
        limit(maxLimit)
      );

      return onSnapshot(
        q,
        (snap) => {
          if (snap.empty) {
            callback([]);
            return;
          }
          const results = snap.docs.map(d => {
            const data = d.data();
            return {
              id: d.id,
              uid: data.uid || '',
              email: data.email || '',
              name: data.name || '',
              role: data.role || 'foodie',
              authMethod: data.authMethod || 'email_password',
              status: data.status || 'success',
              ip: data.ip || 'Local / HTTPS',
              userAgent: data.userAgent || '',
              browser: data.browser || 'Chrome',
              os: data.os || 'Desktop',
              isIncognito: data.isIncognito === true,
              timestamp: data.timestamp || Timestamp.now(),
              metadata: data.metadata || {}
            } as LoginHistoryEntry;
          });
          callback(results);
        },
        (err) => {
          console.warn('[loginHistoryService] Subscription error:', err);
          callback([]);
        }
      );
    } catch {
      callback([]);
      return () => {};
    }
  },

  /**
   * Purges all login history records from the Firestore database
   */
  async purgeAllLoginHistory(): Promise<number> {
    try {
      const snap = await getDocs(collection(db, LOGIN_HISTORY_COLLECTION));
      if (snap.empty) return 0;

      const batch = writeBatch(db);
      let count = 0;
      snap.docs.forEach(docSnap => {
        batch.delete(docSnap.ref);
        count++;
      });
      await batch.commit();
      return count;
    } catch (err) {
      console.error('[loginHistoryService:purgeAllLoginHistory] Failed to purge login history:', err);
      throw err;
    }
  }
};
