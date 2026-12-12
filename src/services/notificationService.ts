import {
  collection,
  doc,
  setDoc,
  updateDoc,
  deleteDoc,
  query,
  orderBy,
  limit,
  onSnapshot,
  writeBatch,
  serverTimestamp
} from 'firebase/firestore';
import { db } from '../firebase';

export interface CateringNotification {
  id: string;
  recipientId: string; // truckId, clientEmail, clientUid, or 'all'
  recipientRole: 'owner' | 'client' | 'all';
  type:
    | 'cancellation_request'
    | 'new_bid'
    | 'change_order'
    | 'chat_message'
    | 'invoice_issued'
    | 'general'
    | 'system_alert';
  title: string;
  message: string;
  requestId: string;
  bidId?: string;
  isRead: boolean;
  createdAt: string;
  linkUrl?: string;
  clientEmail?: string;
  clientUid?: string;
  invoiceId?: string;
  invoiceNumber?: string;
  amount?: number;
  truckName?: string;
  paymentUrl?: string;
}

const NOTIFICATIONS_COLLECTION = 'catering_notifications';
const DISMISSED_CATERING_NOTIFS_KEY = 'bellevue_catering_notifications_dismissed';

function getDismissedCateringIds(): Set<string> {
  try {
    const raw = localStorage.getItem(DISMISSED_CATERING_NOTIFS_KEY);
    return raw ? new Set(JSON.parse(raw)) : new Set();
  } catch {
    return new Set();
  }
}

function addDismissedCateringIds(ids: string[]) {
  if (!ids.length) return;
  try {
    const set = getDismissedCateringIds();
    ids.forEach(id => {
      if (id) set.add(id.replace(/^gen-/, ''));
    });
    localStorage.setItem(DISMISSED_CATERING_NOTIFS_KEY, JSON.stringify(Array.from(set)));
  } catch {
    // ignore
  }
}

export const notificationService = {
  /**
   * Creates and persists a new notification document to Firestore
   */
  async createNotification(payload: Omit<CateringNotification, 'id' | 'createdAt' | 'isRead'>): Promise<CateringNotification> {
    const id = `notif-${Date.now()}-${Math.random().toString(36).substring(2, 8)}`;
    const notification: CateringNotification = {
      ...payload,
      id,
      isRead: false,
      createdAt: new Date().toISOString(),
    };

    try {
      await setDoc(doc(db, NOTIFICATIONS_COLLECTION, id), {
        ...notification,
        createdAtServer: serverTimestamp(),
      });
      return notification;
    } catch (err) {
      console.warn('[NotificationService] Firestore setDoc fallback error:', err);
      return notification;
    }
  },

  /**
   * Subscribes in real-time to notifications matching a recipientId, clientEmail, or recipientRole
   */
  subscribeToNotifications(
    recipientId: string,
    role: 'owner' | 'client' | 'all',
    onUpdate: (notifications: CateringNotification[]) => void,
    extraRecipientEmail?: string
  ): () => void {
    let latestRawItems: CateringNotification[] = [];

    const filterAndEmit = (rawItems: CateringNotification[]) => {
      const dismissed = getDismissedCateringIds();
      onUpdate(rawItems.filter(n => !dismissed.has(n.id)));
    };

    const handleLocalDismiss = () => {
      filterAndEmit(latestRawItems);
    };

    if (typeof window !== 'undefined') {
      window.addEventListener('catering_notification_updated', handleLocalDismiss);
      window.addEventListener('storage', handleLocalDismiss);
    }

    try {
      const q = query(
        collection(db, NOTIFICATIONS_COLLECTION),
        orderBy('createdAt', 'desc'),
        limit(50)
      );

      const normRecip = String(recipientId || '').trim().toLowerCase();
      const normEmail = String(extraRecipientEmail || '').trim().toLowerCase();

      if (!normRecip && !normEmail) {
        onUpdate([]);
        return () => {
          if (typeof window !== 'undefined') {
            window.removeEventListener('catering_notification_updated', handleLocalDismiss);
            window.removeEventListener('storage', handleLocalDismiss);
          }
        };
      }

      const unsubscribe = onSnapshot(
        q,
        (snapshot) => {
          const items: CateringNotification[] = [];
          snapshot.forEach((docSnap) => {
            const rawData = docSnap.data() as CateringNotification;
            const data: CateringNotification = {
              ...rawData,
              id: rawData.id || docSnap.id,
            };
            const docRecip = String(data.recipientId || '').trim().toLowerCase();
            const docClientEmail = String(data.clientEmail || '').trim().toLowerCase();
            const docClientUid = String(data.clientUid || '').trim().toLowerCase();
            const docRequestId = String(data.requestId || '').trim().toLowerCase();

            // Strictly match recipient by specific user ID, email, truck ID, or request ID
            const matchesSpecificRecipient = Boolean(
              (normRecip &&
                (docRecip === normRecip ||
                  docClientEmail === normRecip ||
                  docClientUid === normRecip ||
                  docRequestId === normRecip)) ||
                (normEmail &&
                  (docRecip === normEmail ||
                    docClientEmail === normEmail))
            );

            // Allow super_admin ('all' role) to also receive system-wide / super_admin alerts
            const matchesSuperAdmin =
              role === 'all' &&
              (docRecip === 'super_admin' || docRecip === 'all' || data.recipientRole === 'all');

            if (matchesSpecificRecipient || matchesSuperAdmin) {
              items.push(data);
            }
          });
          latestRawItems = items;
          filterAndEmit(items);
        },
        (error) => {
          console.warn('[NotificationService] onSnapshot listener warning:', error);
          onUpdate([]);
        }
      );

      return () => {
        if (typeof window !== 'undefined') {
          window.removeEventListener('catering_notification_updated', handleLocalDismiss);
          window.removeEventListener('storage', handleLocalDismiss);
        }
        unsubscribe();
      };
    } catch (err) {
      console.warn('[NotificationService] Subscription failed:', err);
      onUpdate([]);
      return () => {
        if (typeof window !== 'undefined') {
          window.removeEventListener('catering_notification_updated', handleLocalDismiss);
          window.removeEventListener('storage', handleLocalDismiss);
        }
      };
    }
  },

  /**
   * Marks a single notification as read
   */
  async markAsRead(notificationId: string): Promise<void> {
    if (!notificationId) return;
    const cleanId = notificationId.replace(/^gen-/, '');
    try {
      await updateDoc(doc(db, NOTIFICATIONS_COLLECTION, cleanId), {
        isRead: true,
      });
    } catch (err) {
      console.warn('[NotificationService] Mark as read error:', err);
    }
  },

  /**
   * Marks all provided notifications as read in a batch
   */
  async markAllAsRead(notifications: CateringNotification[]): Promise<void> {
    const unread = notifications.filter((n) => !n.isRead);
    if (unread.length === 0) return;

    try {
      const batch = writeBatch(db);
      unread.forEach((n) => {
        batch.update(doc(db, NOTIFICATIONS_COLLECTION, n.id.replace(/^gen-/, '')), { isRead: true });
      });
      await batch.commit();
    } catch (err) {
      console.warn('[NotificationService] Mark all as read error:', err);
    }
  },

  /**
   * Deletes a single notification permanently
   */
  async deleteNotification(notificationId: string): Promise<void> {
    if (!notificationId) return;
    const cleanId = notificationId.replace(/^gen-/, '');
    addDismissedCateringIds([cleanId]);
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('catering_notification_updated', { detail: { deletedId: cleanId } }));
    }
    try {
      await deleteDoc(doc(db, NOTIFICATIONS_COLLECTION, cleanId));
    } catch (err) {
      console.warn('[NotificationService] Delete notification error:', err);
    }
  },

  /**
   * Deletes / clears all provided notifications permanently
   */
  async clearAllNotifications(notifications: CateringNotification[]): Promise<void> {
    if (!notifications.length) return;
    const cleanIds = notifications.map(n => n.id.replace(/^gen-/, ''));
    addDismissedCateringIds(cleanIds);
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('catering_notification_updated', { detail: { clearedAll: true } }));
    }
    try {
      const batch = writeBatch(db);
      cleanIds.forEach(id => {
        batch.delete(doc(db, NOTIFICATIONS_COLLECTION, id));
      });
      await batch.commit();
    } catch (err) {
      console.warn('[NotificationService] Clear all notifications error:', err);
    }
  }
};
