import { doc, getDoc, setDoc, serverTimestamp } from 'firebase/firestore';
import { db } from '../firebase';
import { isQuotaError, isQuotaExhausted, markQuotaExhausted } from './quotaFallbackService';

export type CateringViewMode = 'GRID' | 'DENSE_ROWS' | 'CALENDAR';

const COLLECTION_NAME = 'user_dashboard_arrangements';
const LOCAL_STORAGE_KEY = 'bellevue_dashboard_app_order';
const CATERING_VIEW_STORAGE_KEY = 'bft_catering_view_mode';
const CATERING_LIST_VIEW_STORAGE_KEY = 'bft_catering_list_view_mode';

function isValidCateringViewMode(value: unknown): value is CateringViewMode {
  return value === 'GRID' || value === 'DENSE_ROWS' || value === 'CALENDAR';
}

function isValidCateringListViewMode(value: unknown): value is 'GRID' | 'DENSE_ROWS' {
  return value === 'GRID' || value === 'DENSE_ROWS';
}

export const dashboardLayoutService = {
  /**
   * Fetch custom app icon order for user profile
   */
  async getUserAppOrder(userId: string = 'default_admin'): Promise<string[] | null> {
    try {
      // 1. Try local storage first for instant render
      const local = localStorage.getItem(`${LOCAL_STORAGE_KEY}_${userId}`);
      let localOrder: string[] | null = null;
      if (local) {
        try {
          localOrder = JSON.parse(local);
        } catch {
          localOrder = null;
        }
      }

      // 2. Query live Firestore
      const docRef = doc(db, COLLECTION_NAME, userId);
      const snap = await getDoc(docRef);
      if (snap.exists() && snap.data()?.appOrder && Array.isArray(snap.data().appOrder)) {
        const firestoreOrder = snap.data().appOrder as string[];
        localStorage.setItem(`${LOCAL_STORAGE_KEY}_${userId}`, JSON.stringify(firestoreOrder));
        return firestoreOrder;
      }

      return localOrder;
    } catch (e) {
      console.warn('Could not load user dashboard layout from Firestore:', e);
      const local = localStorage.getItem(`${LOCAL_STORAGE_KEY}_${userId}`);
      return local ? JSON.parse(local) : null;
    }
  },

  /**
   * Save custom app icon order to Firestore and LocalStorage
   */
  async saveUserAppOrder(userId: string = 'default_admin', appOrder: string[]): Promise<void> {
    try {
      localStorage.setItem(`${LOCAL_STORAGE_KEY}_${userId}`, JSON.stringify(appOrder));
      const docRef = doc(db, COLLECTION_NAME, userId);
      await setDoc(docRef, {
        userId,
        appOrder,
        updatedAt: new Date().toISOString(),
        createdAt: serverTimestamp()
      }, { merge: true });
    } catch (e) {
      console.warn('Could not save user dashboard layout to Firestore:', e);
    }
  },

  /**
   * Reset user layout to default
   */
  async resetUserAppOrder(userId: string = 'default_admin'): Promise<void> {
    try {
      localStorage.removeItem(`${LOCAL_STORAGE_KEY}_${userId}`);
      const docRef = doc(db, COLLECTION_NAME, userId);
      await setDoc(docRef, {
        userId,
        appOrder: null,
        updatedAt: new Date().toISOString()
      }, { merge: true });
    } catch (e) {
      console.warn('Could not reset user dashboard layout:', e);
    }
  },

  /**
   * Fetch custom expanded nav groups state for user
   */
  async getUserNavExpandedGroups(userId: string = 'default_admin'): Promise<Record<string, boolean> | null> {
    try {
      const local = localStorage.getItem(`truck_nav_expanded_groups_${userId}`);
      let localState: Record<string, boolean> | null = null;
      if (local) {
        try {
          localState = JSON.parse(local);
        } catch {
          localState = null;
        }
      }

      const docRef = doc(db, COLLECTION_NAME, userId);
      const snap = await getDoc(docRef);
      if (snap.exists() && snap.data()?.expandedNavGroups && typeof snap.data().expandedNavGroups === 'object') {
        const firestoreState = snap.data().expandedNavGroups as Record<string, boolean>;
        localStorage.setItem(`truck_nav_expanded_groups_${userId}`, JSON.stringify(firestoreState));
        return firestoreState;
      }

      return localState;
    } catch (e) {
      console.warn('Could not load user nav expanded groups from Firestore:', e);
      const local = localStorage.getItem(`truck_nav_expanded_groups_${userId}`);
      return local ? JSON.parse(local) : null;
    }
  },

  /**
   * Save custom expanded nav groups state to Firestore and LocalStorage
   */
  async saveUserNavExpandedGroups(userId: string = 'default_admin', expandedNavGroups: Record<string, boolean>): Promise<void> {
    try {
      localStorage.setItem(`truck_nav_expanded_groups_${userId}`, JSON.stringify(expandedNavGroups));
      const docRef = doc(db, COLLECTION_NAME, userId);
      await setDoc(docRef, {
        userId,
        expandedNavGroups,
        updatedAt: new Date().toISOString()
      }, { merge: true });
    } catch (e) {
      console.warn('Could not save user nav expanded groups to Firestore:', e);
    }
  },

  /**
   * Fetch custom sub-link order for user profile
   */
  async getUserCustomSubLinkOrder(userId: string = 'default_admin'): Promise<string[] | null> {
    try {
      const local = localStorage.getItem(`truck_custom_sublink_order_${userId}`);
      let localOrder: string[] | null = null;
      if (local) {
        try {
          localOrder = JSON.parse(local);
        } catch {
          localOrder = null;
        }
      }

      const docRef = doc(db, COLLECTION_NAME, userId);
      const snap = await getDoc(docRef);
      if (snap.exists() && snap.data()?.customSubLinkOrder && Array.isArray(snap.data().customSubLinkOrder)) {
        const firestoreOrder = snap.data().customSubLinkOrder as string[];
        localStorage.setItem(`truck_custom_sublink_order_${userId}`, JSON.stringify(firestoreOrder));
        return firestoreOrder;
      }

      return localOrder;
    } catch (e) {
      console.warn('Could not load user custom sub-link order from Firestore:', e);
      const local = localStorage.getItem(`truck_custom_sublink_order_${userId}`);
      return local ? JSON.parse(local) : null;
    }
  },

  /**
   * Save custom sub-link order to Firestore and LocalStorage
   */
  async saveUserCustomSubLinkOrder(userId: string = 'default_admin', customSubLinkOrder: string[]): Promise<void> {
    try {
      localStorage.setItem(`truck_custom_sublink_order_${userId}`, JSON.stringify(customSubLinkOrder));
      const docRef = doc(db, COLLECTION_NAME, userId);
      await setDoc(docRef, {
        userId,
        customSubLinkOrder,
        updatedAt: new Date().toISOString()
      }, { merge: true });
    } catch (e) {
      console.warn('Could not save user custom sub-link order to Firestore:', e);
    }
  },

  /**
   * Synchronously read cached Catering & Bids view preference for instant zero-flicker render
   */
  getCachedCateringViewMode(userId?: string): CateringViewMode | null {
    if (!userId || typeof localStorage === 'undefined') return null;
    try {
      const stored = localStorage.getItem(`${CATERING_VIEW_STORAGE_KEY}_${userId}`);
      return isValidCateringViewMode(stored) ? stored : null;
    } catch {
      return null;
    }
  },

  /**
   * Synchronously read cached last non-calendar list view ('GRID' | 'DENSE_ROWS') for a user
   */
  getCachedCateringListViewMode(userId?: string): 'GRID' | 'DENSE_ROWS' | null {
    if (!userId || typeof localStorage === 'undefined') return null;
    try {
      const stored = localStorage.getItem(`${CATERING_LIST_VIEW_STORAGE_KEY}_${userId}`);
      return isValidCateringListViewMode(stored) ? stored : null;
    } catch {
      return null;
    }
  },

  /**
   * Load persisted Catering & Bids view preference for a user (Firestore with LocalStorage cache)
   */
  async getUserCateringViewPreferences(userId: string): Promise<{
    viewMode: CateringViewMode | null;
    lastListViewMode: 'GRID' | 'DENSE_ROWS' | null;
  }> {
    const cachedView = this.getCachedCateringViewMode(userId);
    const cachedList = this.getCachedCateringListViewMode(userId);

    if (!userId || isQuotaExhausted()) {
      return { viewMode: cachedView, lastListViewMode: cachedList };
    }

    try {
      const docRef = doc(db, COLLECTION_NAME, userId);
      const snap = await getDoc(docRef);
      if (snap.exists()) {
        const data = snap.data();
        const remoteView = isValidCateringViewMode(data?.cateringViewMode)
          ? data.cateringViewMode
          : null;
        const remoteList = isValidCateringListViewMode(data?.cateringListViewMode)
          ? data.cateringListViewMode
          : (remoteView && remoteView !== 'CALENDAR' ? remoteView : null);

        if (typeof localStorage !== 'undefined') {
          try {
            if (remoteView) {
              localStorage.setItem(`${CATERING_VIEW_STORAGE_KEY}_${userId}`, remoteView);
            }
            if (remoteList) {
              localStorage.setItem(`${CATERING_LIST_VIEW_STORAGE_KEY}_${userId}`, remoteList);
            }
          } catch {
            // ignore storage errors
          }
        }

        return {
          viewMode: remoteView ?? cachedView,
          lastListViewMode: remoteList ?? cachedList,
        };
      }

      return { viewMode: cachedView, lastListViewMode: cachedList };
    } catch (e) {
      if (isQuotaError(e)) {
        markQuotaExhausted();
      } else {
        console.warn('Could not load user catering view preference from Firestore:', e);
      }
      return { viewMode: cachedView, lastListViewMode: cachedList };
    }
  },

  /**
   * Persist the user's selected Catering & Bids view ('GRID' | 'DENSE_ROWS' | 'CALENDAR')
   * to both LocalStorage (instant) and Firestore (cross-session/device)
   */
  async saveUserCateringViewMode(userId: string, viewMode: CateringViewMode): Promise<void> {
    if (!userId || !isValidCateringViewMode(viewMode)) return;

    if (typeof localStorage !== 'undefined') {
      try {
        localStorage.setItem(`${CATERING_VIEW_STORAGE_KEY}_${userId}`, viewMode);
        if (viewMode === 'GRID' || viewMode === 'DENSE_ROWS') {
          localStorage.setItem(`${CATERING_LIST_VIEW_STORAGE_KEY}_${userId}`, viewMode);
        }
      } catch {
        // ignore storage quota errors
      }
    }

    if (isQuotaExhausted()) return;

    try {
      const docRef = doc(db, COLLECTION_NAME, userId);
      const payload: Record<string, any> = {
        userId,
        cateringViewMode: viewMode,
        updatedAt: new Date().toISOString()
      };
      if (viewMode === 'GRID' || viewMode === 'DENSE_ROWS') {
        payload.cateringListViewMode = viewMode;
      }
      await setDoc(docRef, payload, { merge: true });
    } catch (e) {
      if (isQuotaError(e)) {
        markQuotaExhausted();
        return;
      }
      console.warn('Could not save user catering view preference to Firestore:', e);
      throw e;
    }
  }
};
