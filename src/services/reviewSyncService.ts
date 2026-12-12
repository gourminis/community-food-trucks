import { 
  collection, 
  doc, 
  getDocs, 
  getDoc,
  setDoc, 
  updateDoc, 
  deleteDoc,
  query, 
  where, 
  serverTimestamp 
} from 'firebase/firestore';
import { db, auth } from '../config/backend';
import { Truck, Review } from '../types';
import { isQuotaError, markQuotaExhausted, isQuotaExhausted } from './quotaFallbackService';

enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
  };
}

function handleFirestoreError(error: unknown, operationType: OperationType, path: string | null) {
  if (isQuotaError(error)) {
    markQuotaExhausted();
    console.warn('[reviewSyncService] Quota limit reached for operation:', operationType, path);
    return;
  }
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth.currentUser?.uid,
      email: auth.currentUser?.email,
      emailVerified: auth.currentUser?.emailVerified,
      isAnonymous: auth.currentUser?.isAnonymous,
    },
    operationType,
    path
  };
  console.error('Firestore Error in reviewSyncService:', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

const REVIEWS_COLLECTION = 'reviews';
const TRUCKS_COLLECTION = 'trucks';

export interface SyncResult {
  success: boolean;
  platform: 'google' | 'yelp' | 'all';
  importedCount: number;
  updatedRating: number;
  totalReviewCount: number;
  platformUrl?: string;
  syncedReviews: Review[];
  message: string;
}

export type ConnectionStatus = 'connected' | 'invalid_format' | 'missing' | 'testing';

export const reviewSyncService = {
  /**
   * Extract and validate platform identifiers from HTTP strings
   */
  validateReviewUrl(url: string, platform: 'google' | 'yelp'): { isValid: boolean; extractedId?: string; type?: string } {
    if (!url || !url.trim()) return { isValid: false };
    const trimmed = url.trim();

    if (platform === 'google') {
      const isGoogle = trimmed.includes('google.com') || trimmed.includes('g.page') || trimmed.includes('goo.gl');
      if (!isGoogle) return { isValid: false };

      const cidMatch = trimmed.match(/cid=([0-9]+)/);
      if (cidMatch) return { isValid: true, extractedId: cidMatch[1], type: 'cid' };

      const placeIdMatch = trimmed.match(/place\/([a-zA-Z0-9\-_]+)/) || trimmed.match(/ludocid=([0-9]+)/);
      if (placeIdMatch) return { isValid: true, extractedId: placeIdMatch[1], type: 'place_id' };

      if (trimmed.includes('g.page/')) {
        const slug = trimmed.split('g.page/')[1]?.split(/[?#/]/)[0];
        if (slug) return { isValid: true, extractedId: slug, type: 'slug' };
      }

      return { isValid: true, type: 'search_query' };
    }

    if (platform === 'yelp') {
      const yelpMatch = trimmed.match(/yelp\.com\/biz\/([a-zA-Z0-9\-]+)/);
      if (yelpMatch) return { isValid: true, extractedId: yelpMatch[1], type: 'business_id' };

      return { isValid: trimmed.includes('yelp.com'), type: trimmed.includes('yelp.com') ? 'yelp_link' : undefined };
    }

    return { isValid: false };
  },

  /**
   * Check connection status of platform links
   */
  async checkPlatformConnectionStatus(truck: Truck): Promise<{ google: ConnectionStatus; yelp: ConnectionStatus }> {
    const status: { google: ConnectionStatus; yelp: ConnectionStatus } = {
      google: 'missing',
      yelp: 'missing'
    };

    if (truck.googleReviewsUrl) {
      const gCheck = this.validateReviewUrl(truck.googleReviewsUrl, 'google');
      status.google = gCheck.isValid ? 'connected' : 'invalid_format';
    }

    if (truck.yelpUrl) {
      const yCheck = this.validateReviewUrl(truck.yelpUrl, 'yelp');
      status.yelp = yCheck.isValid ? 'connected' : 'invalid_format';
    }

    return status;
  },

  /**
   * Sync verified reviews from Google Maps / Google Places to the food truck
   */
  async syncGoogleReviews(truck: Truck): Promise<SyncResult> {
    if (!truck.id) throw new Error('Truck ID is required');

    const urlString = truck.googleReviewsUrl || '';
    const validation = this.validateReviewUrl(urlString, 'google');
    const placeId = truck.googlePlaceId || validation.extractedId;

    if (placeId) {
      try {
        const res = await fetch(`/api/reviews/google-places/${encodeURIComponent(placeId)}?truckId=${encodeURIComponent(truck.id)}`);
        if (res.ok) {
          const apiRes = await res.json();
          if (apiRes.success && apiRes.source === 'live_api') {
            const { rating, user_ratings_total, reviews, url } = apiRes.data;

            const importedReviews: Review[] = [];
            for (const r of reviews) {
              const reviewId = `google_live_${truck.id}_${Date.now()}_${Math.random().toString(36).substr(2, 5)}`;
              const payload = {
                id: reviewId,
                truckId: truck.id,
                userId: `google_ext_${r.author_name.replace(/\s+/g, '_')}`,
                userName: r.author_name,
                userPhoto: r.profile_photo_url,
                rating: r.rating,
                comment: r.text,
                source: 'google' as const,
                sourceUrl: url,
                sourceAuthorPhoto: r.profile_photo_url,
                relativePublishTimeDescription: r.relative_time_description,
                isVerified: true,
                createdAt: serverTimestamp(),
                updatedAt: serverTimestamp()
              };

              await setDoc(doc(db, REVIEWS_COLLECTION, reviewId), payload, { merge: true });
              await setDoc(doc(db, TRUCKS_COLLECTION, truck.id, REVIEWS_COLLECTION, reviewId), payload, { merge: true }).catch(() => {});
              importedReviews.push(payload as any);
            }

            await setDoc(doc(db, TRUCKS_COLLECTION, truck.id), {
              googleRating: rating,
              googleReviewCount: user_ratings_total,
              googleReviewsUrl: url,
              googlePlaceId: placeId,
              lastReviewSync: new Date().toISOString(),
              updatedAt: serverTimestamp()
            }, { merge: true });

            return {
              success: true,
              platform: 'google',
              importedCount: importedReviews.length,
              updatedRating: rating,
              totalReviewCount: user_ratings_total,
              platformUrl: url,
              syncedReviews: importedReviews,
              message: `Live Sync Successful! Imported ${importedReviews.length} recent reviews directly from Google Maps.`
            };
          }
        }
      } catch (err) {
        console.warn('[ReviewSync] Live Google Sync failed:', err);
      }
    }

    return {
      success: false,
      platform: 'google',
      importedCount: 0,
      updatedRating: truck.googleRating || 0,
      totalReviewCount: truck.googleReviewCount || 0,
      platformUrl: truck.googleReviewsUrl || '',
      syncedReviews: [],
      message: 'Live Google Places API key and Place ID are required to import verified Google reviews.'
    };
  },

  /**
   * Sync verified reviews from Yelp to the food truck
   */
  async syncYelpReviews(truck: Truck): Promise<SyncResult> {
    if (!truck.id) throw new Error('Truck ID is required');

    const urlString = truck.yelpUrl || '';
    const validation = this.validateReviewUrl(urlString, 'yelp');
    const yelpAlias = truck.yelpBusinessId || validation.extractedId;

    if (yelpAlias) {
      try {
        const res = await fetch(`/api/reviews/yelp-fusion/${encodeURIComponent(yelpAlias)}?truckId=${encodeURIComponent(truck.id)}`);
        if (res.ok) {
          const apiRes = await res.json();
          if (apiRes.success && apiRes.source === 'live_api') {
            const { rating, review_count, reviews, url } = apiRes.data;

            const importedReviews: Review[] = [];
            for (const r of reviews) {
              const reviewId = `yelp_live_${truck.id}_${r.id}`;
              const payload = {
                id: reviewId,
                truckId: truck.id,
                userId: `yelp_ext_${r.user.name.replace(/\s+/g, '_')}`,
                userName: r.user.name,
                userPhoto: r.user.image_url,
                rating: r.rating,
                comment: r.text,
                source: 'yelp' as const,
                sourceUrl: r.url,
                sourceAuthorPhoto: r.user.image_url,
                relativePublishTimeDescription: 'Recent',
                isVerified: true,
                createdAt: serverTimestamp(),
                updatedAt: serverTimestamp()
              };

              await setDoc(doc(db, REVIEWS_COLLECTION, reviewId), payload, { merge: true });
              await setDoc(doc(db, TRUCKS_COLLECTION, truck.id, REVIEWS_COLLECTION, reviewId), payload, { merge: true }).catch(() => {});
              importedReviews.push(payload as any);
            }

            await setDoc(doc(db, TRUCKS_COLLECTION, truck.id), {
              yelpRating: rating,
              yelpReviewCount: review_count,
              yelpUrl: url,
              yelpBusinessId: yelpAlias,
              lastReviewSync: new Date().toISOString(),
              updatedAt: serverTimestamp()
            }, { merge: true });

            return {
              success: true,
              platform: 'yelp',
              importedCount: importedReviews.length,
              updatedRating: rating,
              totalReviewCount: review_count,
              platformUrl: url,
              syncedReviews: importedReviews,
              message: `Live Sync Successful! Imported ${importedReviews.length} verified reviews directly from Yelp Fusion.`
            };
          }
        }
      } catch (err) {
        console.warn('[ReviewSync] Live Yelp Sync failed:', err);
      }
    }

    return {
      success: false,
      platform: 'yelp',
      importedCount: 0,
      updatedRating: truck.yelpRating || 0,
      totalReviewCount: truck.yelpReviewCount || 0,
      platformUrl: truck.yelpUrl || '',
      syncedReviews: [],
      message: 'Live Yelp Fusion API key and Business Alias are required to import verified Yelp reviews.'
    };
  },

  /**
   * Sync all connected platforms (Google + Yelp) in a single synchronized flow
   */
  async syncAllPlatforms(truck: Truck): Promise<SyncResult> {
    const [googleRes, yelpRes] = await Promise.all([
      this.syncGoogleReviews(truck),
      this.syncYelpReviews(truck)
    ]);

    const totalImported = googleRes.importedCount + yelpRes.importedCount;
    const totalCount = googleRes.totalReviewCount + yelpRes.totalReviewCount;
    const combinedRating = totalCount > 0
      ? Number(((googleRes.updatedRating * googleRes.totalReviewCount + yelpRes.updatedRating * yelpRes.totalReviewCount) / totalCount).toFixed(1))
      : 0;

    return {
      success: googleRes.success || yelpRes.success,
      platform: 'all',
      importedCount: totalImported,
      updatedRating: combinedRating,
      totalReviewCount: totalCount,
      syncedReviews: [...googleRes.syncedReviews, ...yelpRes.syncedReviews],
      message: totalImported > 0
        ? `Unified Sync Complete: Imported ${totalImported} verified reviews across Google & Yelp!`
        : 'No new live external reviews imported. Configure live Google Places or Yelp Fusion credentials to sync external reviews.'
    };
  },

  /**
   * Save custom platform credentials or links
   */
  async updatePlatformLinks(
    truckId: string, 
    links: { 
      googlePlaceId?: string; 
      googleReviewsUrl?: string; 
      yelpBusinessId?: string; 
      yelpUrl?: string;
      syncAutoImportEnabled?: boolean;
    }
  ): Promise<void> {
    const truckRef = doc(db, TRUCKS_COLLECTION, truckId);
    try {
      // Use setDoc with merge to support creating the truck doc if it doesn't exist (important for new owners)
      await setDoc(truckRef, {
        ...links,
        updatedAt: serverTimestamp()
      }, { merge: true });
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `${TRUCKS_COLLECTION}/${truckId}`);
    }
  },

  /**
   * Load private reputation configuration (API keys)
   */
  async getPrivateReputationConfig(ownerId: string): Promise<{ googleApiKey?: string; yelpApiKey?: string }> {
    try {
      const docRef = doc(db, 'owners', ownerId, 'private_configs', 'reputation');
      const snap = await getDoc(docRef);
      if (snap.exists()) {
        return snap.data() as any;
      }
    } catch (err) {
      console.warn('[ReviewSync] Could not load private reputation config:', err);
    }
    return {};
  },

  /**
   * Save private reputation configuration (API keys)
   */
  async savePrivateReputationConfig(ownerId: string, config: { googleApiKey: string; yelpApiKey: string }): Promise<void> {
    const docRef = doc(db, 'owners', ownerId, 'private_configs', 'reputation');
    try {
      await setDoc(docRef, {
        ...config,
        updatedAt: serverTimestamp()
      }, { merge: true });
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, `owners/${ownerId}/private_configs/reputation`);
    }
  },

  /**
   * Purge all ghost sample / synced reviews for a food truck
   */
  async purgeGhostReviews(truckId: string): Promise<number> {
    if (!truckId) throw new Error('Truck ID is required');
    try {
      // 1. Fetch from root collection
      const reviewsRef = collection(db, REVIEWS_COLLECTION);
      const q = query(reviewsRef, where('truckId', '==', truckId));
      const rootSnapshot = await getDocs(q);
      
      // 2. Fetch from subcollection
      const subRef = collection(db, TRUCKS_COLLECTION, truckId, REVIEWS_COLLECTION);
      const subSnapshot = await getDocs(subRef);

      const deletePromises: Promise<any>[] = [];
      const deletedIds = new Set<string>();

      const processSnap = (snap: any) => {
        snap.forEach((docSnap: any) => {
          const data = docSnap.data();
          // Delete if it's a synced review or has a synced ID pattern
          if (
            data.source === 'google' || 
            data.source === 'yelp' || 
            docSnap.id.startsWith('google_') || 
            docSnap.id.startsWith('yelp_') ||
            docSnap.id.startsWith('g_rev_') ||
            docSnap.id.startsWith('y_rev_')
          ) {
            deletedIds.add(docSnap.id);
            // Delete from both potential locations to be thorough
            deletePromises.push(deleteDoc(doc(db, REVIEWS_COLLECTION, docSnap.id)));
            deletePromises.push(deleteDoc(doc(db, TRUCKS_COLLECTION, truckId, REVIEWS_COLLECTION, docSnap.id)).catch(() => {}));
          }
        });
      };

      processSnap(rootSnapshot);
      processSnap(subSnapshot);

      if (deletePromises.length > 0) {
        await Promise.all(deletePromises);
      }

      // 3. Reset truck review metrics in Firestore
      const truckRef = doc(db, TRUCKS_COLLECTION, truckId);
      // Use setDoc with merge to support creating/resetting even if doc is new
      await setDoc(truckRef, {
        googleRating: 0,
        googleReviewCount: 0,
        yelpRating: 0,
        yelpReviewCount: 0,
        rating: 4.8, // Default baseline
        reviewCount: 0,
        lastReviewSync: null,
        updatedAt: serverTimestamp()
      }, { merge: true }).catch((err) => {
        console.warn('[reviewSyncService] Could not reset truck metrics:', err);
      });

      return deletedIds.size;
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `${REVIEWS_COLLECTION}/purge_${truckId}`);
      throw err;
    }
  }

};
