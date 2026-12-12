import { 
  collection, 
  doc, 
  getDoc, 
  getDocs, 
  setDoc, 
  updateDoc, 
  deleteDoc, 
  query, 
  where, 
  serverTimestamp,
  Timestamp 
} from 'firebase/firestore';
import { db } from '../firebase';
import { TruckSubscription } from '../types';
import { emailNotificationService } from './emailNotificationService';

const SUBSCRIPTIONS_COLLECTION = 'truckSubscriptions';

export const subscriptionService = {
  /**
   * Helper to derive a clean, unique document ID per truck and email address
   */
  getSubscriptionDocId(truckId: string, email: string): string {
    const cleanEmail = email.trim().toLowerCase().replace(/[^a-zA-Z0-9]/g, '_');
    return `${truckId}_${cleanEmail}`;
  },

  /**
   * Subscribe an email address to a truck's location and schedule updates.
   * Dispatches an automated welcome confirmation email.
   */
  async subscribe(
    truckId: string, 
    truckName: string, 
    email: string, 
    userId?: string
  ): Promise<{ subscription: TruckSubscription; isNew: boolean }> {
    const normalizedEmail = email.trim().toLowerCase();
    const docId = this.getSubscriptionDocId(truckId, normalizedEmail);
    const subRef = doc(db, SUBSCRIPTIONS_COLLECTION, docId);
    
    const existingSnap = await getDoc(subRef);
    const isNew = !existingSnap.exists();

    if (existingSnap.exists()) {
      const existingData = existingSnap.data() as TruckSubscription;
      if (!existingData.active) {
        await updateDoc(subRef, {
          active: true,
          truckName,
          notifyOnLocationUpdate: true,
          updatedAt: serverTimestamp()
        });
      }
      
      const updatedSub: TruckSubscription = {
        ...existingData,
        active: true,
        truckName,
        notifyOnLocationUpdate: true,
        updatedAt: Timestamp.now()
      };

      // Send welcome email if reactivated
      try {
        await emailNotificationService.sendWelcomeNotification(truckId, truckName, normalizedEmail);
      } catch (err) {
        console.warn('Could not dispatch welcome notification email:', err);
      }

      return { subscription: updatedSub, isNew: false };
    }

    const newSubscription: Omit<TruckSubscription, 'createdAt' | 'updatedAt'> = {
      id: docId,
      truckId,
      truckName,
      email: normalizedEmail,
      userId: userId || undefined,
      active: true,
      notifyOnLocationUpdate: true
    };

    const payload: any = {
      ...newSubscription,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp()
    };

    if (userId) {
      payload.userId = userId;
    }

    await setDoc(subRef, payload);

    // Send automated welcome email notification to subscriber
    try {
      await emailNotificationService.sendWelcomeNotification(truckId, truckName, normalizedEmail);
    } catch (err) {
      console.warn('Could not dispatch welcome notification email:', err);
    }

    return { 
      subscription: {
        ...newSubscription,
        createdAt: Timestamp.now(),
        updatedAt: Timestamp.now()
      }, 
      isNew: true 
    };
  },

  /**
   * Unsubscribe an email from a truck's updates
   */
  async unsubscribe(truckId: string, email: string): Promise<void> {
    const normalizedEmail = email.trim().toLowerCase();
    const docId = this.getSubscriptionDocId(truckId, normalizedEmail);
    const subRef = doc(db, SUBSCRIPTIONS_COLLECTION, docId);
    
    const existingSnap = await getDoc(subRef);
    if (existingSnap.exists()) {
      await updateDoc(subRef, {
        active: false,
        updatedAt: serverTimestamp()
      });
    }
  },

  /**
   * Permanently delete a subscription record
   */
  async deleteSubscription(truckId: string, email: string): Promise<void> {
    const normalizedEmail = email.trim().toLowerCase();
    const docId = this.getSubscriptionDocId(truckId, normalizedEmail);
    const subRef = doc(db, SUBSCRIPTIONS_COLLECTION, docId);
    await deleteDoc(subRef);
  },

  /**
   * Check if an email is actively subscribed to a truck
   */
  async isSubscribed(truckId: string, email?: string | null): Promise<boolean> {
    if (!email) return false;
    try {
      const normalizedEmail = email.trim().toLowerCase();
      const docId = this.getSubscriptionDocId(truckId, normalizedEmail);
      const subRef = doc(db, SUBSCRIPTIONS_COLLECTION, docId);
      const snap = await getDoc(subRef);
      if (!snap.exists()) return false;
      const data = snap.data() as TruckSubscription;
      return Boolean(data.active);
    } catch (err) {
      console.warn('Error checking subscription status:', err);
      return false;
    }
  },

  /**
   * Get all active subscriptions for a given email address
   */
  async getSubscriptionsByEmail(email: string): Promise<TruckSubscription[]> {
    if (!email) return [];
    try {
      const normalizedEmail = email.trim().toLowerCase();
      const subsRef = collection(db, SUBSCRIPTIONS_COLLECTION);
      const q = query(
        subsRef, 
        where('email', '==', normalizedEmail),
        where('active', '==', true)
      );
      const snap = await getDocs(q);
      return snap.docs.map(d => ({
        id: d.id,
        ...d.data()
      } as TruckSubscription));
    } catch (err) {
      console.warn('Error fetching subscriptions by email:', err);
      return [];
    }
  },

  /**
   * Get all active subscribers for a specific food truck
   */
  async getSubscriptionsByTruck(truckId: string): Promise<TruckSubscription[]> {
    try {
      const subsRef = collection(db, SUBSCRIPTIONS_COLLECTION);
      const q = query(
        subsRef, 
        where('truckId', '==', truckId),
        where('active', '==', true)
      );
      const snap = await getDocs(q);
      return snap.docs.map(d => ({
        id: d.id,
        ...d.data()
      } as TruckSubscription));
    } catch (err) {
      console.warn('Error fetching subscribers for truck:', err);
      return [];
    }
  },

  /**
   * Get subscriber count for a truck
   */
  async getSubscriberCount(truckId: string): Promise<number> {
    const list = await this.getSubscriptionsByTruck(truckId);
    return list.length;
  }
};
