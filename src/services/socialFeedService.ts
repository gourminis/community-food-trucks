import { 
  collection, 
  doc, 
  getDocs, 
  setDoc, 
  updateDoc, 
  deleteDoc, 
  query, 
  orderBy, 
  onSnapshot,
  serverTimestamp,
  Timestamp 
} from 'firebase/firestore';
import { db, auth } from '../firebase';
import { SocialPost, PostType } from '../types';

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
  console.error('Firestore Error in socialFeedService:', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

const POSTS_COLLECTION = 'posts';

// Curated seed posts for vibrant initial community experience
export const INITIAL_SEED_POSTS: SocialPost[] = [
  {
    id: 'post-seed-1',
    truckId: 'truck-1',
    truckName: 'Taqueria El Super',
    truckLogo: 'https://images.unsplash.com/photo-1565299585323-38d6b0865b47?auto=format&fit=crop&w=400&q=80',
    truckCuisine: 'Mexican Street Tacos',
    ownerId: 'owner-taqueria',
    postType: 'special',
    title: '🔥 Today\'s Special: Birria Quesatacos with Consomé Dip!',
    content: 'We simmered our beef chuck for 8 hours in guajillo chili broth! Served with melted Oaxaca cheese, fresh cilantro, diced onions, and hot consomé for dipping. Available while supplies last today at Spring District Hub!',
    imageUrl: 'https://images.unsplash.com/photo-1551504734-5ee1c4a1479b?auto=format&fit=crop&w=1200&q=80',
    specialPrice: 14.99,
    locationName: 'Spring District Tech Hub',
    likesCount: 24,
    likedBy: [],
    createdAt: new Date(Date.now() - 2 * 3600 * 1000).toISOString(),
    updatedAt: new Date(Date.now() - 2 * 3600 * 1000).toISOString()
  },
  {
    id: 'post-seed-2',
    truckId: 'truck-2',
    truckName: 'Smokey Bear Pit BBQ',
    truckLogo: 'https://images.unsplash.com/photo-1529193591184-b1d58069ecdd?auto=format&fit=crop&w=400&q=80',
    truckCuisine: 'Texas Style BBQ',
    ownerId: 'owner-bbq',
    postType: 'announcement',
    title: '🎉 Extended Service Hours & Catering Packages Open!',
    content: 'Big news, Bellevue foodies! We are extending our Friday dinner service until 8:30 PM at Downtown Plaza. Plus, our fall corporate catering packages are now live—book your team lunch directly through the portal!',
    imageUrl: 'https://images.unsplash.com/photo-1555939594-58d7cb561ad1?auto=format&fit=crop&w=1200&q=80',
    locationName: 'Downtown Bellevue Plaza',
    likesCount: 18,
    likedBy: [],
    createdAt: new Date(Date.now() - 5 * 3600 * 1000).toISOString(),
    updatedAt: new Date(Date.now() - 5 * 3600 * 1000).toISOString()
  },
  {
    id: 'post-seed-3',
    truckId: 'truck-3',
    truckName: 'Tokyo Street Ramen & Boba',
    truckLogo: 'https://images.unsplash.com/photo-1569718212165-3a8278d5f624?auto=format&fit=crop&w=400&q=80',
    truckCuisine: 'Japanese Noodle Bar',
    ownerId: 'owner-ramen',
    postType: 'location_alert',
    title: '📍 Parked & Ready at Factoria Business Center!',
    content: 'We just set up our spot near Tower B! Serving hot Tonkotsu broth, Spicy Miso ramen, and freshly brewed Brown Sugar Boba Milk Tea. Come grab lunch before the rush!',
    imageUrl: 'https://images.unsplash.com/photo-1504674900247-0877df9cc836?auto=format&fit=crop&w=1200&q=80',
    specialPrice: 16.50,
    locationName: 'Factoria Business Center',
    likesCount: 31,
    likedBy: [],
    createdAt: new Date(Date.now() - 8 * 3600 * 1000).toISOString(),
    updatedAt: new Date(Date.now() - 8 * 3600 * 1000).toISOString()
  }
];

export const socialFeedService = {
  /**
   * Subscribe to real-time public social feed posts from Firestore
   */
  subscribeToFeed(onPostsUpdated: (posts: SocialPost[]) => void): () => void {
    const postsQuery = query(
      collection(db, POSTS_COLLECTION),
      orderBy('createdAt', 'desc')
    );

    const unsubscribe = onSnapshot(
      postsQuery,
      (snapshot) => {
        if (snapshot.empty) {
          onPostsUpdated([]);
          return;
        }

        const posts: SocialPost[] = snapshot.docs
          .map((docSnap) => {
            const data = docSnap.data();
            return {
              id: docSnap.id,
              truckId: data.truckId,
              truckName: data.truckName,
              truckLogo: data.truckLogo,
              truckCuisine: data.truckCuisine,
              ownerId: data.ownerId,
              postType: data.postType as PostType,
              title: data.title,
              content: data.content,
              imageUrl: data.imageUrl,
              specialPrice: data.specialPrice,
              locationName: data.locationName,
              likesCount: data.likesCount || 0,
              likedBy: data.likedBy || [],
              isDeleted: Boolean(data.isDeleted),
              deletedAt: data.deletedAt,
              deletedBy: data.deletedBy,
              createdAt: data.createdAt instanceof Timestamp ? data.createdAt.toDate().toISOString() : data.createdAt || new Date().toISOString(),
              updatedAt: data.updatedAt instanceof Timestamp ? data.updatedAt.toDate().toISOString() : data.updatedAt || new Date().toISOString(),
            };
          })
          .filter(p => !p.isDeleted);

        onPostsUpdated(posts);
      },
      (error) => {
        console.warn('Real-time feed snapshot listener notice:', error);
        onPostsUpdated([]);
      }
    );

    return unsubscribe;
  },

  /**
   * Fetch posts directly once
   */
  async getPosts(): Promise<SocialPost[]> {
    try {
      const postsQuery = query(
        collection(db, POSTS_COLLECTION),
        orderBy('createdAt', 'desc')
      );
      const snapshot = await getDocs(postsQuery);

      if (snapshot.empty) {
        return [];
      }

      return snapshot.docs
        .map((docSnap) => {
          const data = docSnap.data();
          return {
            id: docSnap.id,
            truckId: data.truckId,
            truckName: data.truckName,
            truckLogo: data.truckLogo,
            truckCuisine: data.truckCuisine,
            ownerId: data.ownerId,
            postType: data.postType as PostType,
            title: data.title,
            content: data.content,
            imageUrl: data.imageUrl,
            specialPrice: data.specialPrice,
            locationName: data.locationName,
            likesCount: data.likesCount || 0,
            likedBy: data.likedBy || [],
            isDeleted: Boolean(data.isDeleted),
            deletedAt: data.deletedAt,
            deletedBy: data.deletedBy,
            createdAt: data.createdAt instanceof Timestamp ? data.createdAt.toDate().toISOString() : data.createdAt || new Date().toISOString(),
            updatedAt: data.updatedAt instanceof Timestamp ? data.updatedAt.toDate().toISOString() : data.updatedAt || new Date().toISOString(),
          };
        })
        .filter(p => !p.isDeleted);
    } catch (error) {
      console.warn('Error fetching posts from Firestore:', error);
      return [];
    }
  },

  /**
   * Create a new post in the public community feed
   */
  async createPost(postInput: {
    truckId: string;
    truckName: string;
    truckLogo?: string;
    truckCuisine?: string;
    ownerId: string;
    postType: PostType;
    title: string;
    content: string;
    imageUrl?: string;
    specialPrice?: number;
    locationName?: string;
  }): Promise<string> {
    const postId = `post-${Date.now()}-${Math.random().toString(36).substring(2, 7)}`;
    const postRef = doc(db, POSTS_COLLECTION, postId);

    const payload = {
      id: postId,
      truckId: postInput.truckId,
      truckName: postInput.truckName,
      ...(postInput.truckLogo ? { truckLogo: postInput.truckLogo } : {}),
      ...(postInput.truckCuisine ? { truckCuisine: postInput.truckCuisine } : {}),
      ownerId: postInput.ownerId,
      postType: postInput.postType,
      title: postInput.title,
      content: postInput.content,
      ...(postInput.imageUrl ? { imageUrl: postInput.imageUrl } : {}),
      ...(postInput.specialPrice !== undefined && postInput.specialPrice !== null && !isNaN(postInput.specialPrice) ? { specialPrice: Number(postInput.specialPrice) } : {}),
      ...(postInput.locationName ? { locationName: postInput.locationName } : {}),
      likesCount: 0,
      likedBy: [],
      isDeleted: false,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };

    try {
      await setDoc(postRef, payload);
      return postId;
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, `${POSTS_COLLECTION}/${postId}`);
      throw error;
    }
  },

  /**
   * Like / Unlike a post
   */
  async toggleLikePost(postId: string, currentLikedBy: string[], userId: string): Promise<void> {
    const postRef = doc(db, POSTS_COLLECTION, postId);
    const hasLiked = currentLikedBy.includes(userId);

    const newLikedBy = hasLiked
      ? currentLikedBy.filter((id) => id !== userId)
      : [...currentLikedBy, userId];

    const newLikesCount = newLikedBy.length;

    try {
      await updateDoc(postRef, {
        likedBy: newLikedBy,
        likesCount: newLikesCount,
        updatedAt: serverTimestamp(),
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, `${POSTS_COLLECTION}/${postId}`);
    }
  },

  /**
   * Delete a post (supports hard delete or soft delete with author/admin authorization)
   */
  async deletePost(postId: string, options?: { hardDelete?: boolean; userUid?: string; isSuperAdmin?: boolean }): Promise<void> {
    const postRef = doc(db, POSTS_COLLECTION, postId);
    const currentUid = options?.userUid || auth.currentUser?.uid;

    try {
      if (options?.hardDelete && (options?.isSuperAdmin || auth.currentUser?.email?.toLowerCase() === 'gourminis@gmail.com')) {
        await deleteDoc(postRef);
      } else {
        // Attempt hard delete first
        try {
          await deleteDoc(postRef);
        } catch {
          // If hard delete fails due to security rules or network, apply soft delete flag
          await updateDoc(postRef, {
            isDeleted: true,
            deletedAt: serverTimestamp(),
            deletedBy: currentUid || 'unknown',
            updatedAt: serverTimestamp()
          });
        }
      }
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, `${POSTS_COLLECTION}/${postId}`);
    }
  }
};
