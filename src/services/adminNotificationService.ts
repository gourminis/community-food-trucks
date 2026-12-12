import {
  collection,
  doc,
  getDocs,
  setDoc,
  updateDoc,
  deleteDoc,
  onSnapshot,
  serverTimestamp
} from 'firebase/firestore';
import { db } from '../firebase';
import { AdminNotification, AdminNotificationType } from '../types';

const ADMIN_NOTIFICATIONS_COLLECTION = 'adminNotifications';
const LOCAL_ADMIN_NOTIFICATIONS_KEY = 'bellevue_admin_notifications_cache';
const LOCAL_ADMIN_DISMISSED_IDS_KEY = 'bellevue_admin_notifications_dismissed';

const LEGACY_GHOST_SEED_IDS = new Set([
  'admin-notif-seed-01',
  'admin-notif-seed-02'
]);

// Track notifications triggered in this session that failed or haven't echoed from Firestore yet
const pendingLocalNotifications = new Map<string, AdminNotification>();

function isGhostSeedNotification(n: Partial<AdminNotification> | null | undefined): boolean {
  if (!n) return false;
  if (n.id && LEGACY_GHOST_SEED_IDS.has(n.id)) return true;
  if (n.requestId === 'cat-req-msft-01') return true;
  if (
    n.userId === 'user-elena-01' &&
    n.eventDetails?.userEmail === 'elena.rostova@bellevueparks.org'
  ) {
    return true;
  }
  return false;
}

function getDismissedIds(): Set<string> {
  try {
    const raw = localStorage.getItem(LOCAL_ADMIN_DISMISSED_IDS_KEY);
    if (!raw) return new Set();
    return new Set(JSON.parse(raw));
  } catch {
    return new Set();
  }
}

function addDismissedIds(ids: string[]) {
  if (!ids.length) return;
  try {
    const set = getDismissedIds();
    ids.forEach(id => {
      if (id) set.add(id);
    });
    localStorage.setItem(LOCAL_ADMIN_DISMISSED_IDS_KEY, JSON.stringify(Array.from(set)));
  } catch {
    // ignore
  }
}

function getStoredAdminNotifications(): AdminNotification[] {
  const dismissed = getDismissedIds();
  try {
    const raw = localStorage.getItem(LOCAL_ADMIN_NOTIFICATIONS_KEY);
    if (!raw) {
      return [];
    }
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) {
      localStorage.setItem(LOCAL_ADMIN_NOTIFICATIONS_KEY, JSON.stringify([]));
      return [];
    }
    const cleaned = parsed.filter(
      (n: AdminNotification) => n && !dismissed.has(n.id) && !isGhostSeedNotification(n)
    );
    if (cleaned.length !== parsed.length) {
      localStorage.setItem(LOCAL_ADMIN_NOTIFICATIONS_KEY, JSON.stringify(cleaned));
    }
    return cleaned;
  } catch {
    return [];
  }
}

function saveStoredAdminNotifications(data: AdminNotification[]) {
  try {
    const cleaned = data.filter(n => n && !isGhostSeedNotification(n));
    localStorage.setItem(LOCAL_ADMIN_NOTIFICATIONS_KEY, JSON.stringify(cleaned));
  } catch (err) {
    console.warn('Failed to save admin notifications to local storage:', err);
  }
}

function stripUndefinedDeep<T>(value: T): T {
  if (value === null || value === undefined || typeof value !== 'object') {
    return value;
  }
  if (Array.isArray(value)) {
    return value.filter(v => v !== undefined).map(v => stripUndefinedDeep(v)) as unknown as T;
  }
  const result: Record<string, any> = {};
  for (const [k, v] of Object.entries(value as Record<string, any>)) {
    if (v !== undefined) {
      result[k] = typeof v === 'object' && v !== null && Object.getPrototypeOf(v) === Object.prototype
        ? stripUndefinedDeep(v)
        : v;
    }
  }
  return result as T;
}

export const adminNotificationService = {
  /**
   * Create and broadcast a notification for the Super Admin portal & top nav bar
   */
  async triggerNotification(payload: {
    id?: string;
    type: AdminNotificationType;
    title: string;
    message: string;
    requestId?: string;
    userId?: string;
    eventDetails?: AdminNotification['eventDetails'];
  }): Promise<AdminNotification> {
    const id = payload.id || `admin-notif-${Date.now().toString(36)}-${Math.random().toString(36).substring(2, 6)}`;
    const nowIso = new Date().toISOString();

    const current = getStoredAdminNotifications();
    // Deduplicate if an identical requestId + type notification already exists recently
    if (payload.requestId) {
      const existingIdx = current.findIndex(
        n => n.requestId === payload.requestId && n.type === payload.type
      );
      if (existingIdx !== -1) {
        const updatedNotif: AdminNotification = {
          ...current[existingIdx],
          title: payload.title,
          message: payload.message,
          isRead: false,
          createdAt: nowIso,
          eventDetails: {
            ...current[existingIdx].eventDetails,
            ...payload.eventDetails
          }
        };
        const nextList = [
          updatedNotif,
          ...current.filter((_, idx) => idx !== existingIdx)
        ];
        pendingLocalNotifications.set(updatedNotif.id, updatedNotif);
        saveStoredAdminNotifications(nextList);

        try {
          const docRef = doc(db, ADMIN_NOTIFICATIONS_COLLECTION, updatedNotif.id);
          await setDoc(docRef, stripUndefinedDeep({
            ...updatedNotif,
            createdAt: serverTimestamp()
          }), { merge: true });
        } catch (err) {
          console.warn('Firestore update for admin notification failed, cached locally:', err);
        }

        if (typeof window !== 'undefined') {
          window.dispatchEvent(new CustomEvent('admin_notification_received', { detail: updatedNotif }));
        }
        return updatedNotif;
      }
    }

    const notif: AdminNotification = {
      id,
      type: payload.type,
      title: payload.title,
      message: payload.message,
      requestId: payload.requestId,
      userId: payload.userId,
      isRead: false,
      createdAt: nowIso,
      eventDetails: payload.eventDetails
    };

    pendingLocalNotifications.set(notif.id, notif);
    const updated = [notif, ...current];
    saveStoredAdminNotifications(updated);

    try {
      const docRef = doc(db, ADMIN_NOTIFICATIONS_COLLECTION, id);
      await setDoc(docRef, stripUndefinedDeep({
        ...notif,
        createdAt: serverTimestamp()
      }));
    } catch (err) {
      console.warn('Firestore write for admin notification failed, cached locally:', err);
    }

    if (typeof window !== 'undefined') {
      try {
        window.dispatchEvent(new CustomEvent('admin_notification_received', { detail: notif }));
        if (notif.type === 'CANCELLATION_REQUESTED') {
          window.dispatchEvent(new CustomEvent('admin_cancellation_received', { detail: notif }));
        }
      } catch {
        // non-blocking
      }
    }

    return notif;
  },

  /**
   * Get all Super Admin notifications
   */
  async getAllNotifications(): Promise<AdminNotification[]> {
    const local = getStoredAdminNotifications();
    const localReadMap = new Map<string, boolean>(local.map(n => [n.id, Boolean(n.isRead)]));
    const dismissed = getDismissedIds();

    try {
      const snap = await getDocs(collection(db, ADMIN_NOTIFICATIONS_COLLECTION));
      const remoteList: AdminNotification[] = [];
      for (const d of snap.docs) {
        const data = d.data();
        const item = {
          ...data,
          id: d.id,
          createdAt: data.createdAt?.toDate ? data.createdAt.toDate().toISOString() : data.createdAt || new Date().toISOString()
        } as AdminNotification;

        if (isGhostSeedNotification(item)) {
          deleteDoc(doc(db, ADMIN_NOTIFICATIONS_COLLECTION, d.id)).catch(() => {});
          continue;
        }
        if (!dismissed.has(item.id)) {
          remoteList.push({
            ...item,
            isRead: Boolean(item.isRead || localReadMap.get(item.id))
          });
        }
      }

      const map = new Map<string, AdminNotification>();
      remoteList.forEach(n => map.set(n.id, n));
      pendingLocalNotifications.forEach((n, pendingId) => {
        if (!dismissed.has(pendingId) && !isGhostSeedNotification(n) && !map.has(pendingId)) {
          map.set(pendingId, n);
        }
      });

      const merged = Array.from(map.values()).sort(
        (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
      );
      saveStoredAdminNotifications(merged);
      return merged;
    } catch (err) {
      console.warn('Firestore query adminNotifications failed:', err);
    }

    return local.sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
  },

  /**
   * Mark a single notification as read
   */
  async markAsRead(notificationId: string): Promise<void> {
    const local = getStoredAdminNotifications();
    const updated = local.map(n => (n.id === notificationId ? { ...n, isRead: true } : n));
    const pending = pendingLocalNotifications.get(notificationId);
    if (pending) {
      pendingLocalNotifications.set(notificationId, { ...pending, isRead: true });
    }
    saveStoredAdminNotifications(updated);

    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('admin_notification_received'));
    }

    try {
      const docRef = doc(db, ADMIN_NOTIFICATIONS_COLLECTION, notificationId);
      await updateDoc(docRef, { isRead: true }).catch(() => {});
    } catch {
      // ignore
    }
  },

  /**
   * Mark all Super Admin notifications as read
   */
  async markAllAsRead(): Promise<void> {
    const local = getStoredAdminNotifications();
    const updated = local.map(n => ({ ...n, isRead: true }));
    pendingLocalNotifications.forEach((val, key) => {
      pendingLocalNotifications.set(key, { ...val, isRead: true });
    });
    saveStoredAdminNotifications(updated);

    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('admin_notification_received'));
    }

    try {
      const unreadList = local.filter(n => !n.isRead);
      for (const notif of unreadList) {
        const docRef = doc(db, ADMIN_NOTIFICATIONS_COLLECTION, notif.id);
        await updateDoc(docRef, { isRead: true }).catch(() => {});
      }
    } catch {
      // ignore
    }
  },

  /**
   * Delete a notification and permanently suppress any synthesized cancellation duplicate
   */
  async deleteNotification(notificationId: string): Promise<void> {
    const local = getStoredAdminNotifications();
    const target = local.find(n => n.id === notificationId) || pendingLocalNotifications.get(notificationId);
    const idsToDismiss = [notificationId];

    if (notificationId.startsWith('admin-cancel-')) {
      const reqId = notificationId.replace('admin-cancel-', '');
      idsToDismiss.push(`cancel-req-${reqId}`);
      local
        .filter(n => n.requestId === reqId && n.type === 'CANCELLATION_REQUESTED')
        .forEach(n => idsToDismiss.push(n.id));
    } else if (target?.requestId && target.type === 'CANCELLATION_REQUESTED') {
      idsToDismiss.push(`admin-cancel-${target.requestId}`);
      idsToDismiss.push(`cancel-req-${target.requestId}`);
    }

    addDismissedIds(idsToDismiss);
    const dismissSet = new Set(idsToDismiss);
    idsToDismiss.forEach(id => pendingLocalNotifications.delete(id));
    const updated = local.filter(n => !dismissSet.has(n.id));
    saveStoredAdminNotifications(updated);

    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('admin_notification_received', { detail: { deletedIds: idsToDismiss } }));
    }

    try {
      for (const idToDel of idsToDismiss) {
        if (!idToDel.startsWith('cancel-req-')) {
          const docRef = doc(db, ADMIN_NOTIFICATIONS_COLLECTION, idToDel);
          await deleteDoc(docRef).catch(err => {
            console.warn(`Firestore delete admin notification ${idToDel} failed:`, err);
          });
        }
      }
    } catch (err) {
      console.warn('Firestore deleteNotification error:', err);
    }
  },

  /**
   * Clear / delete all Super Admin notifications
   */
  async clearAllNotifications(): Promise<void> {
    const local = getStoredAdminNotifications();
    const idsToDismiss: string[] = Array.from(LEGACY_GHOST_SEED_IDS);
    local.forEach(n => {
      idsToDismiss.push(n.id);
      if (n.requestId && n.type === 'CANCELLATION_REQUESTED') {
        idsToDismiss.push(`admin-cancel-${n.requestId}`);
        idsToDismiss.push(`cancel-req-${n.requestId}`);
      }
    });
    pendingLocalNotifications.forEach(n => idsToDismiss.push(n.id));
    pendingLocalNotifications.clear();

    try {
      const snap = await getDocs(collection(db, ADMIN_NOTIFICATIONS_COLLECTION));
      snap.docs.forEach(d => {
        idsToDismiss.push(d.id);
        const data = d.data();
        if (data?.requestId && data?.type === 'CANCELLATION_REQUESTED') {
          idsToDismiss.push(`admin-cancel-${data.requestId}`);
          idsToDismiss.push(`cancel-req-${data.requestId}`);
        }
      });
      addDismissedIds(idsToDismiss);
      saveStoredAdminNotifications([]);
      if (typeof window !== 'undefined') {
        window.dispatchEvent(new CustomEvent('admin_notification_received', { detail: { clearedAll: true } }));
      }
      for (const d of snap.docs) {
        await deleteDoc(doc(db, ADMIN_NOTIFICATIONS_COLLECTION, d.id)).catch(err => {
          console.warn(`Firestore clear admin notification ${d.id} failed:`, err);
        });
      }
    } catch (err) {
      console.warn('Firestore clearAllNotifications error:', err);
      addDismissedIds(idsToDismiss);
      saveStoredAdminNotifications([]);
      if (typeof window !== 'undefined') {
        window.dispatchEvent(new CustomEvent('admin_notification_received', { detail: { clearedAll: true } }));
      }
    }
  },

  /**
   * Subscribe in real-time to Super Admin notifications (including live sync with catering_requests for cancellations & new RFPs)
   */
  subscribeToNotifications(callback: (notifications: AdminNotification[]) => void): () => void {
    let hasRemoteAdminSnapshot = false;
    let latestRemoteNotifs: AdminNotification[] | undefined;
    let latestRemoteReqs: any[] | undefined;

    const mergeAndEmit = (remoteAdminNotifs?: AdminNotification[], remoteCateringReqs?: any[]) => {
      const dismissed = getDismissedIds();
      const currentLocal = getStoredAdminNotifications();
      const localReadMap = new Map<string, boolean>(currentLocal.map(n => [n.id, Boolean(n.isRead)]));
      const map = new Map<string, AdminNotification>();

      if (hasRemoteAdminSnapshot && remoteAdminNotifs !== undefined) {
        // Firestore is authoritative once snapshot is received; never resurrect deleted items from stale localStorage
        remoteAdminNotifs.forEach(n => {
          if (isGhostSeedNotification(n) || dismissed.has(n.id)) return;
          if (n.type === 'CANCELLATION_REQUESTED' && n.requestId && dismissed.has(`cancel-req-${n.requestId}`)) {
            return;
          }
          map.set(n.id, {
            ...n,
            isRead: Boolean(n.isRead || localReadMap.get(n.id))
          });
        });

        // Include any in-flight local notifications triggered during this session that haven't echoed yet
        pendingLocalNotifications.forEach((n, pendingId) => {
          if (isGhostSeedNotification(n) || dismissed.has(pendingId)) return;
          if (n.type === 'CANCELLATION_REQUESTED' && n.requestId && dismissed.has(`cancel-req-${n.requestId}`)) {
            return;
          }
          if (!map.has(pendingId)) {
            map.set(pendingId, n);
          }
        });
      } else {
        // Before first Firestore snapshot arrives (or if offline), emit cleaned local cache
        currentLocal.forEach(n => {
          if (isGhostSeedNotification(n) || dismissed.has(n.id)) return;
          if (n.type === 'CANCELLATION_REQUESTED' && n.requestId && dismissed.has(`cancel-req-${n.requestId}`)) {
            return;
          }
          map.set(n.id, n);
        });
      }

      // Also synthesize notifications for any live catering_requests that have status === 'cancellation_pending'
      // unless the admin has already dismissed the cancellation notification for that request
      if (remoteCateringReqs && remoteCateringReqs.length > 0) {
        remoteCateringReqs.forEach(req => {
          if (req.status === 'cancellation_pending') {
            const synthId = `admin-cancel-${req.id}`;
            if (!dismissed.has(synthId) && !dismissed.has(`cancel-req-${req.id}`)) {
              const hasExplicitCancelNotif = Array.from(map.values()).some(
                n => n.requestId === req.id && n.type === 'CANCELLATION_REQUESTED'
              );
              if (!hasExplicitCancelNotif) {
                const isDispatched = Boolean(
                  (Array.isArray(req.dispatchedTruckIds) && req.dispatchedTruckIds.length > 0) ||
                  req.awardedBidId
                );
                const existingSynth = map.get(synthId);
                map.set(synthId, {
                  id: synthId,
                  type: 'CANCELLATION_REQUESTED',
                  title: isDispatched
                    ? `⚠️ Host Cancellation Request: ${req.eventTitle || req.eventType || 'Catering Event'}`
                    : `🚨 Undispatched RFP Cancellation: ${req.eventTitle || req.eventType || 'Catering Event'}`,
                  message: isDispatched
                    ? `${req.clientName || 'Event Host'} requested to cancel "${req.eventTitle || req.eventType}". Reason: "${req.cancellationReason || 'Schedule change'}".`
                    : `${req.clientName || 'Event Host'} requested to cancel "${req.eventTitle || req.eventType}" before it was dispatched to food trucks. Reason: "${req.cancellationReason || 'Schedule change'}".`,
                  requestId: req.id,
                  isRead: existingSynth ? existingSynth.isRead : Boolean(localReadMap.get(synthId)),
                  createdAt: req.cancellationRequestedAt || req.updatedAt || new Date().toISOString(),
                  eventDetails: {
                    eventType: req.eventTitle || req.eventType,
                    eventDate: (req.serviceStartTime || req.eventDate || '').split('T')[0],
                    clientName: req.clientName,
                    clientEmail: req.clientEmail,
                    headcount: req.headcount,
                    amount: req.budgetAmount || req.target_budget,
                    cancellationReason: req.cancellationReason || 'Host requested cancellation',
                    isDispatched
                  }
                });
              }
            }
          }
        });
      }

      const merged = Array.from(map.values()).sort(
        (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
      );
      saveStoredAdminNotifications(merged);
      callback(merged);
    };

    // Initial emit
    mergeAndEmit();

    const handleLocalEvent = () => {
      const dismissed = getDismissedIds();
      if (latestRemoteNotifs) {
        latestRemoteNotifs = latestRemoteNotifs.filter(
          n => !dismissed.has(n.id) && !isGhostSeedNotification(n)
        );
      }
      mergeAndEmit(latestRemoteNotifs, latestRemoteReqs);
    };

    if (typeof window !== 'undefined') {
      window.addEventListener('admin_notification_received', handleLocalEvent);
      window.addEventListener('storage', handleLocalEvent);
    }

    let unsubAdminNotifs: (() => void) | null = null;
    let unsubCateringReqs: (() => void) | null = null;

    try {
      unsubAdminNotifs = onSnapshot(
        collection(db, ADMIN_NOTIFICATIONS_COLLECTION),
        snapshot => {
          hasRemoteAdminSnapshot = true;
          const dismissed = getDismissedIds();
          const remoteDocs: AdminNotification[] = [];

          snapshot.docs.forEach(d => {
            const data = d.data();
            const item = {
              ...data,
              id: d.id,
              createdAt: data.createdAt?.toDate
                ? data.createdAt.toDate().toISOString()
                : data.createdAt || new Date().toISOString()
            } as AdminNotification;

            if (isGhostSeedNotification(item)) {
              // Permanently purge legacy mock seed records if present in Firestore
              deleteDoc(doc(db, ADMIN_NOTIFICATIONS_COLLECTION, d.id)).catch(() => {});
              return;
            }

            // Once echoed by Firestore, remove from pending local queue
            pendingLocalNotifications.delete(item.id);

            if (!dismissed.has(item.id)) {
              remoteDocs.push(item);
            }
          });

          latestRemoteNotifs = remoteDocs;
          mergeAndEmit(latestRemoteNotifs, latestRemoteReqs);
        },
        err => {
          console.warn('Firestore onSnapshot error for adminNotifications:', err);
        }
      );
    } catch {
      // ignore
    }

    try {
      unsubCateringReqs = onSnapshot(
        collection(db, 'catering_requests'),
        snapshot => {
          latestRemoteReqs = snapshot.docs.map(d => ({
            ...d.data(),
            id: d.id
          }));
          mergeAndEmit(latestRemoteNotifs, latestRemoteReqs);
        },
        () => {}
      );
    } catch {
      // ignore
    }

    return () => {
      if (typeof window !== 'undefined') {
        window.removeEventListener('admin_notification_received', handleLocalEvent);
        window.removeEventListener('storage', handleLocalEvent);
      }
      if (unsubAdminNotifs) unsubAdminNotifs();
      if (unsubCateringReqs) unsubCateringReqs();
    };
  },

  subscribeToAdminNotifications(callback: (notifications: AdminNotification[]) => void): () => void {
    return this.subscribeToNotifications(callback);
  }
};
