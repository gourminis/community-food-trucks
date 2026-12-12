import { doc, getDoc, setDoc, updateDoc, deleteField } from 'firebase/firestore';
import { db } from '../firebase';
import { BudgetType, AdditionalTimeSlot } from '../types';

export interface CateringRfpDraft {
  eventTypeCategory: 'PRIVATE_CATERING' | 'PUBLIC_EVENT';
  eventType: string;
  customEventDescription?: string;
  serviceDate: string;
  serviceStartTime: string;
  serviceEndTime: string;
  additionalTimeSlots: AdditionalTimeSlot[];
  targetAddress: string;
  venueAddressDetails: {
    streetAddress: string;
    unitSuite: string;
    city: string;
    state: string;
    postalCode: string;
    country: string;
  };
  guestCount: number | '';
  budgetType: BudgetType;
  budgetAmount: number | '';
  budgetPerPerson: number | '';
  selectedDietary: string[];
  parkingLayout: string;
  loadInInstructions: string;
  speedOfService: 'standard' | 'fast';
  specialRequests: string;
  clientName: string;
  clientEmail: string;
  clientPhone: string;
  clientCompany: string;
  currentStep: number;
  savedAt: string; // ISO timestamp
  userId?: string;
}

const LOCAL_STORAGE_KEY = 'foodtruck_catering_rfp_draft';

export const cateringDraftService = {
  /**
   * Save draft to browser local storage and optionally to the signed-in user's Firestore profile
   */
  async saveDraft(draftData: Omit<CateringRfpDraft, 'savedAt'>, userId?: string): Promise<CateringRfpDraft> {
    const fullDraft: CateringRfpDraft = {
      ...draftData,
      savedAt: new Date().toISOString(),
      userId: userId || draftData.userId,
    };

    // 1. Save synchronously to browser local storage
    try {
      localStorage.setItem(LOCAL_STORAGE_KEY, JSON.stringify(fullDraft));
    } catch (err) {
      console.warn('Failed to save catering draft to localStorage:', err);
    }

    // 2. If user is authenticated, sync to Firestore under their user document
    if (userId) {
      try {
        const userRef = doc(db, 'users', userId);
        await setDoc(userRef, { savedCateringDraft: fullDraft }, { merge: true });
      } catch (err) {
        console.warn('Failed to sync catering draft to Firestore user profile:', err);
      }
    }

    return fullDraft;
  },

  /**
   * Get draft from localStorage directly (synchronous helper)
   */
  getLocalStorageDraft(): CateringRfpDraft | null {
    try {
      const stored = localStorage.getItem(LOCAL_STORAGE_KEY);
      if (!stored) return null;
      return JSON.parse(stored) as CateringRfpDraft;
    } catch (err) {
      console.warn('Error reading catering draft from localStorage:', err);
      return null;
    }
  },

  /**
   * Load draft by checking both localStorage and Firestore profile, returning the freshest draft
   */
  async loadDraft(userId?: string): Promise<CateringRfpDraft | null> {
    const localDraft = this.getLocalStorageDraft();
    let cloudDraft: CateringRfpDraft | null = null;

    if (userId) {
      try {
        const userRef = doc(db, 'users', userId);
        const userSnap = await getDoc(userRef);
        if (userSnap.exists() && userSnap.data()?.savedCateringDraft) {
          cloudDraft = userSnap.data().savedCateringDraft as CateringRfpDraft;
        }
      } catch (err) {
        console.warn('Failed to load catering draft from Firestore:', err);
      }
    }

    if (!localDraft && !cloudDraft) return null;
    if (localDraft && !cloudDraft) return localDraft;
    if (!localDraft && cloudDraft) {
      // Sync cloud draft back to local storage for offline continuity
      try {
        localStorage.setItem(LOCAL_STORAGE_KEY, JSON.stringify(cloudDraft));
      } catch {
        // ignore
      }
      return cloudDraft;
    }

    // Both exist: compare timestamps and return the most recently updated
    if (localDraft && cloudDraft) {
      const localTime = new Date(localDraft.savedAt).getTime() || 0;
      const cloudTime = new Date(cloudDraft.savedAt).getTime() || 0;
      if (cloudTime > localTime) {
        try {
          localStorage.setItem(LOCAL_STORAGE_KEY, JSON.stringify(cloudDraft));
        } catch {
          // ignore
        }
        return cloudDraft;
      }
      return localDraft;
    }

    return null;
  },

  /**
   * Clear saved draft from both local storage and Firestore profile
   */
  async clearDraft(userId?: string): Promise<void> {
    try {
      localStorage.removeItem(LOCAL_STORAGE_KEY);
    } catch (err) {
      console.warn('Failed to clear catering draft from localStorage:', err);
    }

    if (userId) {
      try {
        const userRef = doc(db, 'users', userId);
        await updateDoc(userRef, {
          savedCateringDraft: deleteField(),
        });
      } catch (err) {
        console.warn('Failed to clear catering draft from Firestore:', err);
      }
    }
  },
};
