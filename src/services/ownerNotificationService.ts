import { 
  collection, 
  doc, 
  getDocs, 
  setDoc, 
  updateDoc, 
  deleteDoc, 
  query, 
  where, 
  orderBy,
  onSnapshot,
  serverTimestamp 
} from 'firebase/firestore';
import { db } from '../firebase';
import { OwnerNotification, OwnerNotificationType } from '../types';
import { emailNotificationService } from './emailNotificationService';

const NOTIFICATIONS_COLLECTION = 'ownerNotifications';
const LOCAL_NOTIFICATIONS_KEY = 'bellevue_owner_notifications_cache';
const LOCAL_OWNER_DISMISSED_IDS_KEY = 'bellevue_owner_notifications_dismissed';
const LOCAL_OWNER_READ_IDS_KEY = 'bellevue_owner_notifications_read';

const LEGACY_GHOST_OWNER_SEED_IDS = new Set(['notif-01', 'notif-02', 'notif-03']);
const LEGACY_GHOST_OWNER_REQUEST_IDS = new Set(['cat-req-msft-01', 'cat-req-gala-03']);

function isGhostSeedOwnerNotification(n: Partial<OwnerNotification> | null | undefined): boolean {
  if (!n) return false;
  if (n.id && LEGACY_GHOST_OWNER_SEED_IDS.has(n.id)) return true;
  if (n.requestId && LEGACY_GHOST_OWNER_REQUEST_IDS.has(n.requestId)) return true;
  return false;
}

function getDismissedIds(): Set<string> {
  try {
    const raw = localStorage.getItem(LOCAL_OWNER_DISMISSED_IDS_KEY);
    if (!raw) return new Set();
    return new Set(JSON.parse(raw));
  } catch {
    return new Set();
  }
}

function addDismissedId(id: string) {
  try {
    const set = getDismissedIds();
    set.add(id);
    localStorage.setItem(LOCAL_OWNER_DISMISSED_IDS_KEY, JSON.stringify(Array.from(set)));
  } catch {
    // ignore
  }
}

function getReadIds(): Set<string> {
  try {
    const raw = localStorage.getItem(LOCAL_OWNER_READ_IDS_KEY);
    if (!raw) return new Set();
    return new Set(JSON.parse(raw));
  } catch {
    return new Set();
  }
}

function addReadIds(ids: string[]) {
  if (!ids.length) return;
  try {
    const set = getReadIds();
    ids.forEach(id => set.add(id));
    localStorage.setItem(LOCAL_OWNER_READ_IDS_KEY, JSON.stringify(Array.from(set)));
  } catch {
    // ignore
  }
}

function getStoredNotifications(): OwnerNotification[] {
  const dismissed = getDismissedIds();
  const readIds = getReadIds();
  try {
    const raw = localStorage.getItem(LOCAL_NOTIFICATIONS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) {
      localStorage.setItem(LOCAL_NOTIFICATIONS_KEY, JSON.stringify([]));
      return [];
    }
    const cleaned = parsed.filter(
      (n: OwnerNotification) => n && !dismissed.has(n.id) && !isGhostSeedOwnerNotification(n)
    );
    if (cleaned.length !== parsed.length) {
      localStorage.setItem(LOCAL_NOTIFICATIONS_KEY, JSON.stringify(cleaned));
    }
    return cleaned.map(n => (readIds.has(n.id) && !n.isRead ? { ...n, isRead: true } : n));
  } catch {
    return [];
  }
}

function saveStoredNotifications(data: OwnerNotification[]) {
  try {
    const cleaned = data.filter(n => n && !isGhostSeedOwnerNotification(n));
    localStorage.setItem(LOCAL_NOTIFICATIONS_KEY, JSON.stringify(cleaned));
  } catch (err) {
    console.warn('Failed to save owner notifications to local storage:', err);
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

function isRequestUndispatchedInCache(requestId?: string): boolean {
  if (!requestId) return false;
  try {
    const raw = localStorage.getItem('bellevue_catering_requests_v3');
    if (!raw) return false;
    const reqs = JSON.parse(raw);
    if (!Array.isArray(reqs)) return false;
    const match = reqs.find((r: any) => r.id === requestId);
    if (!match) return false;
    if (match.status === 'PENDING') return true;
    if (match.isDispatchedBeforeCancellation === false) return true;
    const statusUpper = String(match.status || '').toUpperCase();
    if (['DISPATCHED', 'BIDDING_OPEN', 'AWARDED', 'CONFIRMED', 'SELECTED', 'CANCELLATION_PENDING', 'CANCELLATION_REQUESTED'].includes(statusUpper)) {
      return false;
    }
    const hasDispatchedTrucks =
      (Array.isArray(match.dispatchedTruckIds) && match.dispatchedTruckIds.length > 0) ||
      (Array.isArray(match.assigned_vendor_ids) && match.assigned_vendor_ids.length > 0) ||
      (Array.isArray(match.assignedTruckIds) && match.assignedTruckIds.length > 0);
    const hasExclusiveTruck = Boolean(match.exclusiveTruckId || match.targetTruckId || match.winningTruckId || match.awardedTruckId);
    const hasAwardedBid = Boolean(match.awardedBidId);
    if (!hasDispatchedTrucks && !hasExclusiveTruck && !hasAwardedBid && (match.bidsCount || 0) === 0) {
      return true;
    }
    return false;
  } catch {
    return false;
  }
}

function isMatchingTruckId(notifTruckId: string | undefined, targetTruckId: string | undefined): boolean {
  if (!targetTruckId || !notifTruckId) return false;
  return notifTruckId === targetTruckId;
}

function filterValidOwnerNotifications(list: OwnerNotification[], truckId?: string): OwnerNotification[] {
  const dismissed = getDismissedIds();
  const readIds = getReadIds();
  return list
    .filter(n => {
      if (!n || isGhostSeedOwnerNotification(n)) return false;
      if (dismissed.has(n.id)) return false;
      if (truckId && !isMatchingTruckId(n.truckId, truckId)) return false;
      if (n.type === 'CANCELLATION_REQUESTED' && isRequestUndispatchedInCache(n.requestId)) {
        return false;
      }
      return true;
    })
    .map(n => (readIds.has(n.id) && !n.isRead ? { ...n, isRead: true } : n));
}

export const ownerNotificationService = {
  /**
   * Create and trigger a new notification for a truck owner
   */
  async triggerNotification(payload: {
    truckId: string;
    truckName?: string;
    type: OwnerNotificationType;
    title: string;
    message: string;
    requestId: string;
    bidId?: string;
    eventDetails?: {
      eventType?: string;
      eventDate?: string;
      clientName?: string;
      headcount?: number;
      amount?: number;
      invoiceNumber?: string;
      cancellationReason?: string;
      penaltyAmount?: number;
    };
  }): Promise<OwnerNotification> {
    const id = `notif-${Date.now().toString(36)}-${Math.random().toString(36).substring(2, 6)}`;
    const nowIso = new Date().toISOString();

    const notif: OwnerNotification = {
      id,
      truckId: payload.truckId,
      truckName: payload.truckName,
      type: payload.type,
      title: payload.title,
      message: payload.message,
      requestId: payload.requestId,
      bidId: payload.bidId,
      isRead: false,
      createdAt: nowIso,
      eventDetails: payload.eventDetails
    };

    // Save locally
    const current = getStoredNotifications();
    const updated = [notif, ...current];
    saveStoredNotifications(updated);

    // Save to Firestore (strip undefined fields so Firestore setDoc never rejects optional props)
    try {
      const docRef = doc(db, NOTIFICATIONS_COLLECTION, id);
      const cleanPayload = stripUndefinedDeep({
        ...notif,
        createdAt: serverTimestamp()
      });
      await setDoc(docRef, cleanPayload);
    } catch (err) {
      console.warn('Firestore write for owner notification failed, cached locally:', err);
    }

    // Also record email notification entry in emailNotifications collection
    try {
      let mappedTrigger: 'new_request_dispatched' | 'bid_awarded' | 'bid_rejected' | 'cancellation_requested' | 'cancellation_resolved' = 'new_request_dispatched';
      if (payload.type === 'BID_AWARDED') mappedTrigger = 'bid_awarded';
      else if (payload.type === 'BID_REJECTED') mappedTrigger = 'bid_rejected';
      else if (payload.type === 'CANCELLATION_REQUESTED') mappedTrigger = 'cancellation_requested';
      else if (payload.type === 'CANCELLATION_RESOLVED' || payload.type === 'CANCELLATION_PENALTY_ACCEPTED') mappedTrigger = 'cancellation_resolved';

      emailNotificationService.sendCateringTriggerEmailNotification({
        truckId: payload.truckId,
        truckName: payload.truckName || 'Food Truck',
        triggerType: mappedTrigger,
        title: payload.title,
        message: payload.message,
        requestId: payload.requestId,
        eventDetails: payload.eventDetails
      }).catch(err => console.warn('Email notification log skipped:', err));
    } catch (e) {
      // non-blocking
    }

    // Broadcast instant local custom event to active UI components
    if (typeof window !== 'undefined') {
      try {
        window.dispatchEvent(new CustomEvent('owner_notification_received', { detail: notif }));
        if (notif.type === 'CANCELLATION_REQUESTED') {
          window.dispatchEvent(new CustomEvent('owner_cancellation_received', { detail: notif }));
        }
      } catch (err) {
        // non-blocking
      }
    }

    return notif;
  },

  /**
   * Helper to notify all awarded/assigned trucks about an incoming cancellation request
   */
  async notifyAwardedTrucksOfCancellation(params: {
    truckIds: string[];
    requestId: string;
    eventTitle: string;
    eventDate: string;
    clientName: string;
    cancellationReason: string;
    headcount?: number;
    amount?: number;
  }): Promise<void> {
    for (const tid of params.truckIds) {
      await this.triggerNotification({
        truckId: tid,
        type: 'CANCELLATION_REQUESTED',
        title: `⚠️ Host Cancellation Request: ${params.eventTitle}`,
        message: `${params.clientName} requested to cancel ${params.eventTitle} (${params.eventDate}). Reason: "${params.cancellationReason}". Please review and select full waiver or penalty fee.`,
        requestId: params.requestId,
        eventDetails: {
          eventType: params.eventTitle,
          eventDate: params.eventDate,
          clientName: params.clientName,
          headcount: params.headcount,
          amount: params.amount,
          cancellationReason: params.cancellationReason
        }
      });
    }
  },

  /**
   * Get all notifications for a specific truck
   */
  async getNotificationsForTruck(truckId: string): Promise<OwnerNotification[]> {
    const local = getStoredNotifications();
    const truckLocal = filterValidOwnerNotifications(local, truckId);

    try {
      const q = query(collection(db, NOTIFICATIONS_COLLECTION), where('truckId', '==', truckId));
      const snap = await getDocs(q);
      if (!snap.empty) {
        const firestoreList = snap.docs.map(d => {
          const data = d.data();
          return {
            ...data,
            id: d.id,
            createdAt: data.createdAt?.toDate ? data.createdAt.toDate().toISOString() : data.createdAt || new Date().toISOString()
          } as OwnerNotification;
        });

        const map = new Map<string, OwnerNotification>();
        truckLocal.forEach(n => map.set(n.id, n));
        filterValidOwnerNotifications(firestoreList, truckId).forEach(n => map.set(n.id, n));

        const merged = Array.from(map.values()).sort((a, b) => 
          new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
        );
        return merged;
      }
    } catch (err) {
      console.warn(`Firestore query notifications for truck ${truckId} failed:`, err);
    }

    return truckLocal.sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
  },

  /**
   * Get all owner notifications across all trucks (for super admins or multi-truck owners)
   */
  async getAllNotifications(): Promise<OwnerNotification[]> {
    const local = filterValidOwnerNotifications(getStoredNotifications());
    try {
      const q = collection(db, NOTIFICATIONS_COLLECTION);
      const snap = await getDocs(q);
      if (!snap.empty) {
        const firestoreList = snap.docs.map(d => {
          const data = d.data();
          return {
            ...data,
            id: d.id,
            createdAt: data.createdAt?.toDate ? data.createdAt.toDate().toISOString() : data.createdAt || new Date().toISOString()
          } as OwnerNotification;
        });

        const map = new Map<string, OwnerNotification>();
        local.forEach(n => map.set(n.id, n));
        filterValidOwnerNotifications(firestoreList).forEach(n => map.set(n.id, n));
        return Array.from(map.values()).sort((a, b) => 
          new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
        );
      }
    } catch (err) {
      console.warn('Firestore query all notifications failed:', err);
    }
    return local;
  },

  /**
   * Mark a single notification as read
   */
  async markAsRead(notificationId: string): Promise<void> {
    addReadIds([notificationId]);
    const local = getStoredNotifications();
    const updated = local.map(n => n.id === notificationId ? { ...n, isRead: true } : n);
    saveStoredNotifications(updated);

    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('owner_notification_received', { detail: { readId: notificationId } }));
    }

    try {
      const docRef = doc(db, NOTIFICATIONS_COLLECTION, notificationId);
      await updateDoc(docRef, { isRead: true }).catch(() => {});
    } catch (err) {
      console.warn(`Firestore mark notification ${notificationId} read error:`, err);
    }
  },

  /**
   * Mark all notifications as read for a given truck
   */
  async markAllAsRead(truckId?: string): Promise<void> {
    const local = getStoredNotifications();
    const matchingIds = local
      .filter(n => !truckId || isMatchingTruckId(n.truckId, truckId))
      .map(n => n.id);
    addReadIds(matchingIds);

    const updated = local.map(n => {
      if (!truckId || isMatchingTruckId(n.truckId, truckId)) {
        return { ...n, isRead: true };
      }
      return n;
    });
    saveStoredNotifications(updated);

    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('owner_notification_received'));
    }

    try {
      const unreadList = local.filter(n => (!truckId || isMatchingTruckId(n.truckId, truckId)) && !n.isRead);
      for (const notif of unreadList) {
        const docRef = doc(db, NOTIFICATIONS_COLLECTION, notif.id);
        await updateDoc(docRef, { isRead: true }).catch(() => {});
      }
    } catch (err) {
      console.warn('Firestore markAllAsRead error:', err);
    }
  },

  /**
   * Real-time subscription to notifications for a truck or all trucks
   */
  subscribeToNotifications(
    truckId: string | undefined,
    callback: (notifications: OwnerNotification[]) => void
  ): () => void {
    let hasRemoteSnapshot = false;
    let latestRemoteList: OwnerNotification[] | undefined;

    const mergeAndEmit = (remoteList?: OwnerNotification[]) => {
      const dismissed = getDismissedIds();
      const readIds = getReadIds();
      const currentLocal = getStoredNotifications();
      const localReadMap = new Map<string, boolean>(currentLocal.map(n => [n.id, Boolean(n.isRead)]));
      const map = new Map<string, OwnerNotification>();

      if (hasRemoteSnapshot && remoteList !== undefined) {
        filterValidOwnerNotifications(remoteList, truckId).forEach(n => {
          if (!dismissed.has(n.id)) {
            map.set(n.id, {
              ...n,
              isRead: Boolean(n.isRead || localReadMap.get(n.id) || readIds.has(n.id))
            });
          }
        });
      } else {
        filterValidOwnerNotifications(currentLocal, truckId).forEach(n => {
          if (!dismissed.has(n.id)) {
            map.set(n.id, { ...n, isRead: Boolean(n.isRead || readIds.has(n.id)) });
          }
        });
      }

      const merged = Array.from(map.values()).sort((a, b) => 
        new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
      );
      callback(merged);
    };

    // Initial emit from cache
    mergeAndEmit();

    // Setup local custom event listener for instant cross-component sync
    const handleLocalEvent = () => {
      const dismissed = getDismissedIds();
      if (latestRemoteList) {
        latestRemoteList = latestRemoteList.filter(
          n => !dismissed.has(n.id) && !isGhostSeedOwnerNotification(n)
        );
      }
      mergeAndEmit(latestRemoteList);
    };

    if (typeof window !== 'undefined') {
      window.addEventListener('owner_notification_received', handleLocalEvent);
      window.addEventListener('storage', handleLocalEvent);
    }

    // Setup Firestore onSnapshot listener
    let unsubFirestore: (() => void) | null = null;
    try {
      const notifsRef = collection(db, NOTIFICATIONS_COLLECTION);
      const q = truckId && !truckId.startsWith('truck_') && truckId !== 'truck-1'
        ? query(notifsRef, where('truckId', '==', truckId))
        : notifsRef;

      unsubFirestore = onSnapshot(q, (snapshot) => {
        hasRemoteSnapshot = true;
        const dismissed = getDismissedIds();
        const readIds = getReadIds();
        const remoteList: OwnerNotification[] = [];

        snapshot.docs.forEach(d => {
          const data = d.data();
          const item = {
            ...data,
            id: d.id,
            createdAt: data.createdAt?.toDate ? data.createdAt.toDate().toISOString() : data.createdAt || new Date().toISOString()
          } as OwnerNotification;

          if (isGhostSeedOwnerNotification(item)) {
            deleteDoc(doc(db, NOTIFICATIONS_COLLECTION, d.id)).catch(() => {});
            return;
          }

          if (!dismissed.has(item.id)) {
            remoteList.push({
              ...item,
              isRead: Boolean(item.isRead || readIds.has(item.id))
            });
          }
        });

        latestRemoteList = remoteList;

        // Sync local cache for this truck scope with authoritative Firestore state
        const allLocal = getStoredNotifications();
        const preservedOtherTrucks = truckId
          ? allLocal.filter(n => !isMatchingTruckId(n.truckId, truckId) && !dismissed.has(n.id))
          : [];
        saveStoredNotifications([...preservedOtherTrucks, ...remoteList]);

        mergeAndEmit(latestRemoteList);
      }, (err) => {
        console.warn('Firestore onSnapshot error for notifications:', err);
      });
    } catch (err) {
      console.warn('Could not attach Firestore onSnapshot for notifications:', err);
    }

    return () => {
      if (typeof window !== 'undefined') {
        window.removeEventListener('owner_notification_received', handleLocalEvent);
        window.removeEventListener('storage', handleLocalEvent);
      }
      if (unsubFirestore) {
        unsubFirestore();
      }
    };
  },

  /**
   * Delete a notification
   */
  async deleteNotification(notificationId: string): Promise<void> {
    addDismissedId(notificationId);
    const local = getStoredNotifications();
    const updated = local.filter(n => n.id !== notificationId);
    saveStoredNotifications(updated);

    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('owner_notification_received', { detail: { deletedId: notificationId } }));
    }

    try {
      const docRef = doc(db, NOTIFICATIONS_COLLECTION, notificationId);
      await deleteDoc(docRef).catch(() => {});
    } catch (err) {
      console.warn(`Firestore delete notification ${notificationId} error:`, err);
    }
  },

  /**
   * Clear / delete all notifications for a given truck (or all trucks if omitted)
   */
  async clearAllNotifications(truckId?: string): Promise<void> {
    const local = getStoredNotifications();
    const matching = local.filter(n => !truckId || isMatchingTruckId(n.truckId, truckId));
    matching.forEach(n => addDismissedId(n.id));
    LEGACY_GHOST_OWNER_SEED_IDS.forEach(id => addDismissedId(id));
    const remaining = local.filter(n => truckId && !isMatchingTruckId(n.truckId, truckId));
    saveStoredNotifications(remaining);

    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('owner_notification_received', { detail: { clearedAll: true } }));
    }

    try {
      for (const item of matching) {
        await deleteDoc(doc(db, NOTIFICATIONS_COLLECTION, item.id)).catch(() => {});
      }
      const snap = await getDocs(collection(db, NOTIFICATIONS_COLLECTION));
      for (const d of snap.docs) {
        const data = d.data();
        if (!truckId || isMatchingTruckId(data?.truckId, truckId)) {
          addDismissedId(d.id);
          await deleteDoc(doc(db, NOTIFICATIONS_COLLECTION, d.id)).catch(() => {});
        }
      }
    } catch (err) {
      console.warn('Firestore clearAllNotifications error:', err);
    }
  },

  /**
   * Delete all owner notifications associated with a specific requestId (e.g. when an undispatched RFP is cancelled)
   */
  async deleteNotificationsForRequest(requestId: string): Promise<void> {
    const local = getStoredNotifications();
    const matching = local.filter(n => n.requestId === requestId);
    matching.forEach(n => addDismissedId(n.id));
    const updated = local.filter(n => n.requestId !== requestId);
    saveStoredNotifications(updated);

    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('owner_notification_received'));
    }

    try {
      for (const item of matching) {
        await deleteDoc(doc(db, NOTIFICATIONS_COLLECTION, item.id)).catch(() => {});
      }
      const q = query(collection(db, NOTIFICATIONS_COLLECTION), where('requestId', '==', requestId));
      const snap = await getDocs(q);
      for (const d of snap.docs) {
        addDismissedId(d.id);
        await deleteDoc(doc(db, NOTIFICATIONS_COLLECTION, d.id)).catch(() => {});
      }
    } catch {
      // ignore
    }
  }
};
