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
  orderBy, 
  serverTimestamp,
  Timestamp 
} from 'firebase/firestore';
import { db, auth } from '../config/backend';
import { Review } from '../types';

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
  console.error('Firestore Error in reviewService:', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

const REVIEWS_COLLECTION = 'reviews';

const SEEDED_REVIEW_COMMENT_SNIPPETS = [
  'Hands down one of the best food trucks in the Bellevue area! The flavors were incredibly fresh',
  'Ordered for our entire tech team in the Spring District. Everything arrived piping hot',
  'Authentic taste with generous portions. Great value for the price. The house sauce adds the perfect kick',
  'Really delicious street food! Line moved surprisingly quick even though it was peak noon hour',
  'Absolute top-tier tacos in King County! The handmade tortillas, tender carne asada',
  'The birria tacos with rich dipping consommé are legendary. Crispy, cheesy, juicy perfection',
  'Great portions, fresh cilantro and lime, and super flavorful marinades',
  'Smoked brisket has that perfect bark and melt-in-your-mouth smoke ring. Ribs pulled clean off the bone',
  'The pulled pork sandwich with sweet tangy slaw was out of this world',
  'Incredible wok aroma and deep rich flavors. The noodle bowls and crispy dumplings are unmatched',
  'Best lunch spot when they park near our corporate campus. Fresh herbs, aromatic broths',
  'Bellevue foodie scene just keeps getting better with trucks like this. Everything tasted freshly made',
  'Solid 4.5 stars rounded up! High quality ingredients, great seasoning, and friendly staff',
  'The flavor profile is top notch. You can tell the chef puts heart into every recipe'
];

export function isSeededReview(docId: string, data: any): boolean {
  if (!data) return true;
  const id = String(docId || data.id || '');
  const userId = String(data.userId || '');
  const origId = String(data.originalReviewId || '');
  const truckId = String(data.truckId || '');
  const sourceUrl = String(data.sourceUrl || '');
  const comment = String(data.comment || data.reviewText || data.text || '');

  if (
    id.startsWith('google_sim_') ||
    id.startsWith('yelp_sim_') ||
    id.startsWith('g_rev_') ||
    id.startsWith('y_rev_') ||
    id.startsWith('google_38ac856c-64f7-44db-99f6-7a8d10396367') ||
    id.startsWith('yelp_38ac856c-64f7-44db-99f6-7a8d10396367')
  ) {
    return true;
  }

  if (
    userId.startsWith('google_user_') ||
    userId.startsWith('yelp_user_') ||
    origId.startsWith('g_place_') ||
    origId.startsWith('yelp_orig_') ||
    origId.startsWith('g_p_')
  ) {
    return true;
  }

  if (
    truckId === '38ac856c-64f7-44db-99f6-7a8d10396367' ||
    sourceUrl.includes('Test%20Truck') ||
    sourceUrl.includes('test-truck-bellevue')
  ) {
    return true;
  }

  if (SEEDED_REVIEW_COMMENT_SNIPPETS.some(snippet => comment.includes(snippet))) {
    return true;
  }

  return false;
}

export const reviewService = {
  /**
   * Get all reviews for a specific food truck
   */
  async getReviewsForTruck(truckId: string): Promise<Review[]> {
    try {
      const [topSnap, subSnap] = await Promise.all([
        getDocs(query(collection(db, REVIEWS_COLLECTION), where('truckId', '==', truckId))).catch(() => null),
        getDocs(collection(db, 'trucks', truckId, REVIEWS_COLLECTION)).catch(() => null)
      ]);

      const reviewMap = new Map<string, Review>();

      const processDoc = (docSnap: any) => {
        const data = docSnap.data();
        if (isSeededReview(docSnap.id, data)) {
          if (auth.currentUser) {
            deleteDoc(doc(db, REVIEWS_COLLECTION, docSnap.id)).catch(() => {});
            deleteDoc(doc(db, 'trucks', truckId, REVIEWS_COLLECTION, docSnap.id)).catch(() => {});
          }
          return;
        }
        reviewMap.set(docSnap.id, {
          id: docSnap.id,
          truckId: data.truckId || truckId,
          userId: data.userId,
          userName: data.userName || 'Bellevue Foodie',
          userPhoto: data.userPhoto || '',
          rating: Number(data.rating) || 5,
          comment: data.comment || '',
          source: data.source || 'local',
          moderationStatus: data.moderationStatus || 'approved',
          favoriteDish: data.favoriteDish || '',
          quickTags: Array.isArray(data.quickTags) ? data.quickTags : [],
          reviewerEmail: data.reviewerEmail || '',
          posterId: data.posterId || '',
          posterTitle: data.posterTitle || '',
          sourceUrl: data.sourceUrl || '',
          sourceAuthorPhoto: data.sourceAuthorPhoto || '',
          relativePublishTimeDescription: data.relativePublishTimeDescription || '',
          originalReviewId: data.originalReviewId || '',
          isVerified: data.isVerified ?? true,
          ownerReply: data.ownerReply || undefined,
          ownerReplyAt: data.ownerReplyAt || undefined,
          createdAt: data.createdAt,
          updatedAt: data.updatedAt
        });
      };

      if (topSnap) topSnap.forEach(processDoc);
      if (subSnap) subSnap.forEach(processDoc);

      const reviews = Array.from(reviewMap.values());
      reviews.sort((a, b) => {
        const timeA = a.createdAt?.seconds ? a.createdAt.seconds * 1000 : (a.createdAt as any) || 0;
        const timeB = b.createdAt?.seconds ? b.createdAt.seconds * 1000 : (b.createdAt as any) || 0;
        return timeB - timeA;
      });

      return reviews;
    } catch (err) {
      handleFirestoreError(err, OperationType.LIST, `trucks/${truckId}/reviews`);
      return [];
    }
  },

  /**
   * Get all reviews authored by a specific user across all food trucks
   */
  async getReviewsByUser(userId: string): Promise<Review[]> {
    try {
      const q = query(
        collection(db, REVIEWS_COLLECTION),
        where('userId', '==', userId)
      );
      const snapshot = await getDocs(q);
      const reviews: Review[] = [];
      snapshot.forEach((docSnap) => {
        const data = docSnap.data();
        if (isSeededReview(docSnap.id, data)) return;
        reviews.push({
          id: docSnap.id,
          truckId: data.truckId,
          userId: data.userId,
          userName: data.userName || 'Bellevue Foodie',
          userPhoto: data.userPhoto || '',
          rating: Number(data.rating) || 5,
          comment: data.comment || '',
          source: data.source || 'local',
          sourceUrl: data.sourceUrl || '',
          isVerified: data.isVerified ?? true,
          createdAt: data.createdAt,
          updatedAt: data.updatedAt
        });
      });

      reviews.sort((a, b) => {
        const timeA = a.createdAt?.seconds ? a.createdAt.seconds * 1000 : (a.createdAt as any) ? new Date(a.createdAt).getTime() : 0;
        const timeB = b.createdAt?.seconds ? b.createdAt.seconds * 1000 : (b.createdAt as any) ? new Date(b.createdAt).getTime() : 0;
        return timeB - timeA;
      });

      return reviews;
    } catch (err) {
      console.warn('Could not fetch user reviews from Firestore:', err);
      return [];
    }
  },

  /**
   * Check if current user has already reviewed this truck
   */
  async getUserReviewForTruck(truckId: string, userId: string): Promise<Review | null> {
    const path = `${REVIEWS_COLLECTION}?truckId=${truckId}&userId=${userId}`;
    try {
      const q = query(
        collection(db, REVIEWS_COLLECTION),
        where('truckId', '==', truckId),
        where('userId', '==', userId)
      );
      const snapshot = await getDocs(q);
      if (snapshot.empty) return null;

      const docSnap = snapshot.docs[0];
      const data = docSnap.data();
      return {
        id: docSnap.id,
        truckId: data.truckId,
        userId: data.userId,
        userName: data.userName || 'Bellevue Foodie',
        userPhoto: data.userPhoto || '',
        rating: Number(data.rating) || 5,
        comment: data.comment || '',
        createdAt: data.createdAt,
        updatedAt: data.updatedAt
      };
    } catch (err) {
      handleFirestoreError(err, OperationType.GET, path);
      return null;
    }
  },

  /**
   * Recalculate and update the truck's public rating & reviewCount from approved reviews only
   */
  async recalculateTruckPublicRating(truckId: string): Promise<{ rating: number; reviewCount: number }> {
    try {
      const allReviews = await this.getReviewsForTruck(truckId);
      const approvedReviews = allReviews.filter((r) => r.moderationStatus !== 'pending_approval' && r.moderationStatus !== 'rejected');
      const reviewCount = approvedReviews.length;
      const rating =
        reviewCount > 0
          ? Number((approvedReviews.reduce((acc, r) => acc + (Number(r.rating) || 5), 0) / reviewCount).toFixed(1))
          : 4.8;

      const truckRef = doc(db, 'trucks', truckId);
      await updateDoc(truckRef, {
        rating,
        reviewCount,
        updatedAt: serverTimestamp()
      }).catch(() => {});

      return { rating, reviewCount };
    } catch {
      return { rating: 4.8, reviewCount: 0 };
    }
  },

  /**
   * Add a new review for a truck
   */
  async addReview(reviewData: {
    truckId: string;
    userId: string;
    userName: string;
    userPhoto?: string;
    rating: number;
    comment: string;
    source?: 'local' | 'google' | 'yelp' | 'qr_scan';
    moderationStatus?: 'pending_approval' | 'approved';
    favoriteDish?: string;
    quickTags?: string[];
    reviewerEmail?: string;
    posterId?: string;
    posterTitle?: string;
    isVerified?: boolean;
  }): Promise<string> {
    const reviewId = `review_${reviewData.truckId}_${reviewData.userId}_${Date.now()}`;
    const topDocRef = doc(db, REVIEWS_COLLECTION, reviewId);
    const subDocRef = doc(db, 'trucks', reviewData.truckId, REVIEWS_COLLECTION, reviewId);
    const path = `trucks/${reviewData.truckId}/reviews/${reviewId}`;

    const moderationStatus = reviewData.moderationStatus || (reviewData.source === 'qr_scan' ? 'pending_approval' : 'approved');

    const payload = {
      id: reviewId,
      truckId: reviewData.truckId,
      userId: reviewData.userId,
      userName: reviewData.userName,
      userPhoto: reviewData.userPhoto || '',
      rating: Math.min(5, Math.max(1, Math.round(reviewData.rating))),
      comment: reviewData.comment.slice(0, 2000),
      source: reviewData.source || 'local',
      moderationStatus,
      favoriteDish: reviewData.favoriteDish || '',
      quickTags: reviewData.quickTags || [],
      reviewerEmail: reviewData.reviewerEmail || '',
      posterId: reviewData.posterId || '',
      posterTitle: reviewData.posterTitle || '',
      isVerified: reviewData.isVerified ?? true,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp()
    };

    try {
      await Promise.all([
        setDoc(topDocRef, payload, { merge: true }),
        setDoc(subDocRef, payload, { merge: true })
      ]);

      if (moderationStatus === 'approved') {
        await this.recalculateTruckPublicRating(reviewData.truckId);
      }
      return reviewId;
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, path);
      throw err;
    }
  },

  /**
   * Approve a pending QR customer review so it publishes to the public truck profile
   */
  async approveReview(reviewId: string, truckId: string): Promise<{ rating: number; reviewCount: number }> {
    const topDocRef = doc(db, REVIEWS_COLLECTION, reviewId);
    const subDocRef = doc(db, 'trucks', truckId, REVIEWS_COLLECTION, reviewId);
    const updatePayload = {
      moderationStatus: 'approved',
      isVerified: true,
      updatedAt: serverTimestamp()
    };

    try {
      await Promise.all([
        updateDoc(topDocRef, updatePayload),
        updateDoc(subDocRef, updatePayload).catch(() => {})
      ]);
      return await this.recalculateTruckPublicRating(truckId);
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `reviews/${reviewId}/approve`);
      throw err;
    }
  },

  /**
   * Update an existing review
   */
  async updateReview(
    reviewId: string,
    rating: number,
    comment: string,
    truckId?: string
  ): Promise<void> {
    const topDocRef = doc(db, REVIEWS_COLLECTION, reviewId);
    const updatePayload = {
      rating: Math.min(5, Math.max(1, Math.round(rating))),
      comment: comment.slice(0, 2000),
      updatedAt: serverTimestamp()
    };

    try {
      const promises: Promise<any>[] = [updateDoc(topDocRef, updatePayload)];
      if (truckId) {
        const subDocRef = doc(db, 'trucks', truckId, REVIEWS_COLLECTION, reviewId);
        promises.push(updateDoc(subDocRef, updatePayload).catch(() => {}));
      }
      await Promise.all(promises);
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `reviews/${reviewId}`);
      throw err;
    }
  },

  /**
   * Add or update an owner reply to a review
   */
  async updateOwnerReply(reviewId: string, truckId: string, replyText: string): Promise<void> {
    const topDocRef = doc(db, REVIEWS_COLLECTION, reviewId);
    const subDocRef = doc(db, 'trucks', truckId, REVIEWS_COLLECTION, reviewId);
    
    const updatePayload = {
      ownerReply: replyText.trim(),
      ownerReplyAt: serverTimestamp(),
      updatedAt: serverTimestamp()
    };

    try {
      await Promise.all([
        updateDoc(topDocRef, updatePayload),
        updateDoc(subDocRef, updatePayload).catch(() => {})
      ]);
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `reviews/${reviewId}/reply`);
      throw err;
    }
  },

  /**
   * Delete a review
   */
  async deleteReview(reviewId: string, truckId?: string): Promise<void> {
    const topDocRef = doc(db, REVIEWS_COLLECTION, reviewId);

    try {
      const promises: Promise<any>[] = [deleteDoc(topDocRef)];
      if (truckId) {
        const subDocRef = doc(db, 'trucks', truckId, REVIEWS_COLLECTION, reviewId);
        promises.push(deleteDoc(subDocRef).catch(() => {}));
      }
      await Promise.all(promises);
      if (truckId) {
        await this.recalculateTruckPublicRating(truckId);
      }
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `reviews/${reviewId}`);
      throw err;
    }
  },

  /**
   * Get AI-powered insights for a truck's reviews
   */
  async getReviewInsights(truckId: string, reviews: Review[]): Promise<{
    sentimentSummary: string;
    strengths: string[];
    weaknesses: string[];
    customerQuotes: string[];
    actionableTip: string;
    isSimulated?: boolean;
  }> {
    try {
      const response = await fetch('/api/reviews/insights', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ truckId, reviews })
      });
      
      if (!response.ok) {
        const errData = await response.json().catch(() => ({}));
        if (response.status === 402) {
          throw new Error(`AI_QUOTA_EXHAUSTED: ${errData.message || 'AI credits depleted'}`);
        }
        throw new Error(errData.error || 'AI insights service unavailable');
      }
      
      return await response.json();
    } catch (err) {
      console.error('Failed to get AI insights:', err);
      throw err;
    }
  }
};
