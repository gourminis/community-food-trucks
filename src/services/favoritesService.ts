import { doc, getDocs, collection, query, where, setDoc, deleteDoc, serverTimestamp } from 'firebase/firestore';
import { db, auth } from '../firebase';
import { isQuotaError, markQuotaExhausted, isQuotaExhausted } from './quotaFallbackService';

const LOCAL_STORAGE_KEY_PREFIX = 'bellevue_favorite_trucks';

function getStorageKey(): string {
  const user = auth.currentUser;
  return user ? `${LOCAL_STORAGE_KEY_PREFIX}_${user.uid}` : `${LOCAL_STORAGE_KEY_PREFIX}_guest`;
}

export const favoritesService = {
  /**
   * Get array of favorited food truck IDs from localStorage (scoped to active user)
   */
  getFavoriteTruckIds(): string[] {
    try {
      const key = getStorageKey();
      const stored = localStorage.getItem(key);
      if (!stored) return [];
      const parsed = JSON.parse(stored);
      return Array.isArray(parsed) ? parsed : [];
    } catch (err) {
      console.error('Error reading favorites from localStorage:', err);
      return [];
    }
  },

  /**
   * Check if a truck is favorited
   */
  isFavorite(truckId: string): boolean {
    const ids = this.getFavoriteTruckIds();
    return ids.includes(truckId);
  },

  /**
   * Save array of truck IDs to localStorage and notify app
   */
  saveFavorites(ids: string[]): void {
    try {
      const key = getStorageKey();
      const uniqueIds = Array.from(new Set(ids));
      localStorage.setItem(key, JSON.stringify(uniqueIds));
      window.dispatchEvent(new Event('bft_favorites_changed'));
    } catch (err) {
      console.error('Error saving favorites to localStorage:', err);
    }
  },

  /**
   * Toggle favorite state for a truck ID
   */
  toggleFavorite(truckId: string): string[] {
    const ids = this.getFavoriteTruckIds();
    const isFav = ids.includes(truckId);
    let updated: string[];

    if (isFav) {
      updated = ids.filter(id => id !== truckId);
      this.syncFirestoreFavorite(truckId, false);
    } else {
      updated = [...ids, truckId];
      this.syncFirestoreFavorite(truckId, true);
    }

    this.saveFavorites(updated);
    return updated;
  },

  /**
   * Add a truck to favorites
   */
  addFavorite(truckId: string): string[] {
    const ids = this.getFavoriteTruckIds();
    if (!ids.includes(truckId)) {
      const updated = [...ids, truckId];
      this.saveFavorites(updated);
      this.syncFirestoreFavorite(truckId, true);
      return updated;
    }
    return ids;
  },

  /**
   * Remove a truck from favorites
   */
  removeFavorite(truckId: string): string[] {
    const ids = this.getFavoriteTruckIds();
    const updated = ids.filter(id => id !== truckId);
    this.saveFavorites(updated);
    this.syncFirestoreFavorite(truckId, false);
    return updated;
  },

  /**
   * Purge client-side favorites cache and state on logout
   */
  purgeFavoritesCache(): void {
    try {
      // Remove all legacy and user-scoped keys including favoriteTrucks
      const keysToRemove: string[] = [];
      for (let i = 0; i < localStorage.length; i++) {
        const key = localStorage.key(i);
        if (
          key &&
          (key.startsWith(LOCAL_STORAGE_KEY_PREFIX) ||
            key.toLowerCase().includes('favoritetruck') ||
            key.toLowerCase().includes('favorite_truck'))
        ) {
          keysToRemove.push(key);
        }
      }
      keysToRemove.forEach(k => localStorage.removeItem(k));
      localStorage.removeItem('favoriteTrucks');
      localStorage.removeItem('favorite_trucks');
      localStorage.removeItem('bellevue_favorite_trucks');
      
      // Dispatch event to reset UI state across the app
      window.dispatchEvent(new Event('bft_favorites_changed'));
    } catch (err) {
      console.error('Error purging favorites cache on logout:', err);
    }
  },

  /**
   * Sync favorites from Firestore for an authenticated user
   */
  async loadUserFavoritesFromFirestore(userId: string): Promise<string[]> {
    if (isQuotaExhausted()) {
      return this.getFavoriteTruckIds();
    }

    try {
      const [q1, q2] = await Promise.all([
        getDocs(query(collection(db, 'favorites'), where('userId', '==', userId))).catch((err) => {
          if (isQuotaError(err)) markQuotaExhausted();
          return null;
        }),
        getDocs(query(collection(db, 'userFavorites'), where('userId', '==', userId))).catch((err) => {
          if (isQuotaError(err)) markQuotaExhausted();
          return null;
        })
      ]);

      const truckIdsSet = new Set<string>();
      if (q1) {
        q1.docs.forEach(doc => {
          const tId = doc.data().truckId;
          if (tId) truckIdsSet.add(tId);
        });
      }
      if (q2) {
        q2.docs.forEach(doc => {
          const tId = doc.data().truckId;
          if (tId) truckIdsSet.add(tId);
        });
      }

      const truckIds = Array.from(truckIdsSet);
      if (truckIds.length > 0) {
        this.saveFavorites(truckIds);
      }
      return truckIds;
    } catch (err) {
      if (isQuotaError(err)) {
        markQuotaExhausted();
      } else {
        console.warn('Could not load user favorites from Firestore:', err);
      }
      return this.getFavoriteTruckIds();
    }
  },

  /**
   * Optionally sync user's favorite trucks to Firestore if user is authenticated
   */
  async syncFirestoreFavorite(truckId: string, isFavorite: boolean): Promise<void> {
    if (isQuotaExhausted()) return;

    try {
      const user = auth.currentUser;
      if (!user) return;

      const docRef1 = doc(db, 'favorites', `${user.uid}_${truckId}`);
      const docRef2 = doc(db, 'userFavorites', `${user.uid}_${truckId}`);

      if (isFavorite) {
        const payload = {
          userId: user.uid,
          userEmail: user.email || '',
          truckId,
          createdAt: serverTimestamp()
        };
        await Promise.all([
          setDoc(docRef1, payload, { merge: true }),
          setDoc(docRef2, payload, { merge: true })
        ]);
      } else {
        await Promise.all([
          deleteDoc(docRef1).catch(() => {}),
          deleteDoc(docRef2).catch(() => {})
        ]);
      }
    } catch (err) {
      if (isQuotaError(err)) {
        markQuotaExhausted();
      } else {
        console.warn('Could not sync favorite to Firestore:', err);
      }
    }
  }
};
