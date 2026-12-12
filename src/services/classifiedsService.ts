import {
  collection,
  doc,
  getDocs,
  setDoc,
  updateDoc,
  deleteDoc,
  onSnapshot,
  query,
  where,
  increment,
  addDoc,
} from 'firebase/firestore';
import { db, auth } from '../firebase';
import {
  ClassifiedListing,
  ClassifiedInquiry,
  ClassifiedCategory,
  ClassifiedCondition,
  ClassifiedStatus,
} from '../types';

const LISTINGS_COLLECTION = 'classified_listings';
const INQUIRIES_COLLECTION = 'classified_inquiries';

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
    tenantId?: string | null;
    providerInfo?: {
      providerId?: string | null;
      email?: string | null;
    }[];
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
      tenantId: auth.currentUser?.tenantId,
      providerInfo:
        auth.currentUser?.providerData?.map((provider) => ({
          providerId: provider.providerId,
          email: provider.email,
        })) || [],
    },
    operationType,
    path,
  };
  console.error('Firestore Error: ', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

export const CLASSIFIED_CATEGORIES: {
  id: ClassifiedCategory;
  label: string;
  shortLabel: string;
  description: string;
}[] = [
  {
    id: 'trucks_trailers',
    label: 'Complete Food Trucks & Trailers',
    shortLabel: 'Trucks & Trailers',
    description: 'Turn-key step-vans, concession trailers, and mobile kitchens ready for service.',
  },
  {
    id: 'kitchen_equipment',
    label: 'Commercial Kitchen & Cooking Equipment',
    shortLabel: 'Kitchen Equipment',
    description: 'Flat-top griddles, deep fryers, undercounter reach-in coolers, prep tables, and Type 1 hoods.',
  },
  {
    id: 'generators_parts_pos',
    label: 'Generators, Parts & POS Hardware',
    shortLabel: 'Generators & POS',
    description: 'Quiet inverter generators, propane tanks, water pumps, Square terminals, and kitchen KDS screens.',
  },
  {
    id: 'commissary_parking',
    label: 'Commissary Space & Parking Leases',
    shortLabel: 'Commissary & Parking',
    description: 'Health-approved commercial commissary bays, greywater dump stations, and overnight plug-in spots.',
  },
];

export const CLASSIFIED_CONDITIONS: {
  id: ClassifiedCondition;
  label: string;
}[] = [
  { id: 'new', label: 'Brand New / Unused' },
  { id: 'like_new', label: 'Like New / Mint' },
  { id: 'good', label: 'Good Working Condition' },
  { id: 'fair', label: 'Fair / Normal Wear' },
  { id: 'needs_work', label: 'Project / Needs Repair' },
];

export const DEFAULT_CLASSIFIED_CATEGORY_IMAGES: Record<ClassifiedCategory, string> = {
  trucks_trailers: '/assets/images/classifieds_stepvan_foodtruck_1794211574280.jpg',
  kitchen_equipment: '/assets/images/classifieds_commercial_griddle_1794211576664.jpg',
  generators_parts_pos: '/assets/images/classifieds_inverter_generator_1794211578452.jpg',
  commissary_parking: '/assets/images/classifieds_commissary_kitchen_1794211577308.jpg',
};

export function resolveClassifiedImageUrl(
  rawUrl?: string | null,
  category: ClassifiedCategory = 'trucks_trailers'
): string {
  const fallback =
    DEFAULT_CLASSIFIED_CATEGORY_IMAGES[category] ||
    DEFAULT_CLASSIFIED_CATEGORY_IMAGES.trucks_trailers;
  if (!rawUrl || typeof rawUrl !== 'string' || !rawUrl.trim()) {
    return fallback;
  }
  const trimmed = rawUrl.trim();
  if (trimmed.startsWith('/src/assets/images/')) {
    return trimmed.replace(/^\/src\/assets\/images\//, '/assets/images/');
  }
  if (trimmed.startsWith('src/assets/images/')) {
    return '/' + trimmed.replace(/^src\/assets\/images\//, 'assets/images/');
  }
  return trimmed;
}

function normalizeListingImages(item: ClassifiedListing): ClassifiedListing {
  const normalizedImages =
    Array.isArray(item.images) && item.images.length > 0
      ? item.images.map((u) => resolveClassifiedImageUrl(u, item.category))
      : [resolveClassifiedImageUrl(item.primaryImage, item.category)];
  return {
    ...item,
    images: normalizedImages,
    primaryImage: resolveClassifiedImageUrl(item.primaryImage || normalizedImages[0], item.category),
  };
}

export const INITIAL_CLASSIFIED_SEED_LISTINGS: ClassifiedListing[] = [
  {
    id: 'seed_truck_freightliner_22',
    title: '2021 Freightliner MT45 22ft Turn-Key Commercial Food Truck (WA L&I Approved)',
    description:
      'Fully equipped, health-inspected 2021 Freightliner MT45 step-van with a custom all-stainless commercial kitchen buildout. Features a 10ft CaptiveAire Type 1 hood with Ansul fire suppression system, 36" Vulcan flat-top griddle, dual Pitco 40lb fryers, 4-burner range, 60" True sandwich prep table, upright reach-in freezer, 3-compartment sink + hand sink, 45-gallon fresh water / 60-gallon greywater heated tanks, and dual rooftop Dometic AC units. Passes King County & WA L&I Labor & Industries inspection immediately.',
    price: 78500,
    priceType: 'obo',
    category: 'trucks_trailers',
    condition: 'like_new',
    city: 'Bellevue',
    state: 'WA',
    zipCode: '98004',
    images: ['/assets/images/classifieds_stepvan_foodtruck_1794211574280.jpg'],
    primaryImage: '/assets/images/classifieds_stepvan_foodtruck_1794211574280.jpg',
    specs: {
      year: 2021,
      makeModel: 'Freightliner MT45 Cummins 6.7L Diesel',
      lengthFeet: 22,
      mileage: 34200,
      generatorHours: 480,
      powerType: 'Cummins Onan 12kW Quiet Diesel + 50A Shore Power',
      healthPermitState: 'WA L&I Gold Insignia + King County Public Health',
    },
    sellerId: 'seed_seller_pnw_fleet',
    sellerName: 'Marcus Vance · Eastside Mobile Kitchens',
    sellerEmail: 'marcus.eastsidefleet@bellevuefoodtrucks.com',
    sellerPhone: '(425) 555-0192',
    sellerRole: 'foodie',
    allowPlatformMessages: true,
    showPhone: true,
    showEmail: true,
    externalUrl: 'https://bellevuefoodtrucks.com/trucks',
    status: 'active',
    isFeatured: true,
    viewsCount: 248,
    inquiriesCount: 6,
    createdAt: Date.now() - 1000 * 60 * 60 * 36,
    updatedAt: Date.now() - 1000 * 60 * 60 * 12,
  },
  {
    id: 'seed_equip_vulcan_griddle_36',
    title: 'Vulcan 36" Heavy-Duty Stainless Countertop Gas Flat-Top Griddle (90,000 BTU)',
    description:
      'Commercial-grade Vulcan 36-inch countertop gas griddle with a 1-inch thick polished steel griddle plate for rapid heat recovery during peak lunch rushes. Includes 3 manual snap-action thermostatic zone controls, front stainless grease trough, high splash guards, and LP/Propane conversion regulator kit already installed for mobile food truck service.',
    price: 1850,
    priceType: 'fixed',
    category: 'kitchen_equipment',
    condition: 'good',
    city: 'Redmond',
    state: 'WA',
    zipCode: '98052',
    images: ['/assets/images/classifieds_commercial_griddle_1794211576664.jpg'],
    primaryImage: '/assets/images/classifieds_commercial_griddle_1794211576664.jpg',
    specs: {
      year: 2023,
      makeModel: 'Vulcan VCCG36-AR Commercial Series',
      dimensions: '36" W x 31" D x 16" H',
      powerType: 'Liquid Propane (LP) · 90,000 BTU',
    },
    sellerId: 'seed_seller_elena_chef',
    sellerName: 'Chef Elena Rostova',
    sellerEmail: 'elena.kitchen@bellevuefoodtrucks.com',
    sellerPhone: '(425) 555-0148',
    sellerRole: 'foodie',
    allowPlatformMessages: true,
    showPhone: true,
    showEmail: true,
    status: 'active',
    isFeatured: true,
    viewsCount: 142,
    inquiriesCount: 3,
    createdAt: Date.now() - 1000 * 60 * 60 * 64,
    updatedAt: Date.now() - 1000 * 60 * 60 * 24,
  },
  {
    id: 'seed_gen_9500_inverter',
    title: '9500W Super-Quiet Enclosed Dual-Fuel Inverter Generator (50-Amp RV/Truck Ready)',
    description:
      'Ultra-quiet 61 dBA enclosed inverter generator ideal for corporate tech campus lunch shifts and city parks with strict decibel ordinances. Features electric push-button and remote key-fob start, digital load/runtime telemetry screen, 120V/240V 50-Amp NEMA 14-50R twist-lock outlet, and heavy-duty flat-free wheel kit. Only 115 operating hours.',
    price: 1495,
    priceType: 'obo',
    category: 'generators_parts_pos',
    condition: 'like_new',
    city: 'Kirkland',
    state: 'WA',
    zipCode: '98033',
    images: ['/assets/images/classifieds_inverter_generator_1794211578452.jpg'],
    primaryImage: '/assets/images/classifieds_inverter_generator_1794211578452.jpg',
    specs: {
      year: 2024,
      makeModel: '9500W Quiet Pro Inverter Dual-Fuel',
      generatorHours: 115,
      powerType: 'Unleaded Gasoline / Liquid Propane Dual-Fuel (120V/240V 50A)',
      dimensions: '29" L x 24" W x 28" H',
    },
    sellerId: 'seed_seller_kirkland_tacos',
    sellerName: 'Diego Morales',
    sellerEmail: 'diego.power@bellevuefoodtrucks.com',
    sellerPhone: '(206) 555-0184',
    sellerRole: 'foodie',
    allowPlatformMessages: true,
    showPhone: true,
    showEmail: true,
    status: 'active',
    isFeatured: false,
    viewsCount: 96,
    inquiriesCount: 2,
    createdAt: Date.now() - 1000 * 60 * 60 * 92,
    updatedAt: Date.now() - 1000 * 60 * 60 * 48,
  },
  {
    id: 'seed_commissary_bellevue_bay',
    title: 'Bellevue Health-Approved Commissary Kitchen Prep Station + 50A Overnight Truck Bay',
    description:
      'Dedicated commercial commissary station in Spring District / Bel-Red corridor approved for King County Public Health mobile food unit permits. Includes 24/7 keycard access, dedicated walk-in cooler & dry storage cages, high-volume ice machine, grease interceptor & potable water fill station, plus gated 50-Amp overnight shore-power parking stall.',
    price: 1150,
    priceType: 'lease_monthly',
    category: 'commissary_parking',
    condition: 'new',
    city: 'Bellevue',
    state: 'WA',
    zipCode: '98005',
    images: ['/assets/images/classifieds_commissary_kitchen_1794211577308.jpg'],
    primaryImage: '/assets/images/classifieds_commissary_kitchen_1794211577308.jpg',
    specs: {
      makeModel: 'Bel-Red Commercial Culinary Hub · Bay #4',
      powerType: '50A / 30A Dedicated Shore Power + Potable Water & Greywater Dump',
      healthPermitState: 'King County Commissary Verification Letter Included',
      availableDate: 'Immediate Move-In',
    },
    sellerId: 'seed_seller_belred_hub',
    sellerName: 'Bel-Red Culinary Commissary Management',
    sellerEmail: 'leasing@bellevuefoodtrucks.com',
    sellerPhone: '(425) 555-0177',
    sellerRole: 'foodie',
    allowPlatformMessages: true,
    showPhone: true,
    showEmail: true,
    externalUrl: 'https://bellevuefoodtrucks.com/locations',
    status: 'active',
    isFeatured: true,
    viewsCount: 310,
    inquiriesCount: 9,
    createdAt: Date.now() - 1000 * 60 * 60 * 18,
    updatedAt: Date.now() - 1000 * 60 * 60 * 6,
  },
];

let seedInProgress = false;

export const classifiedsService = {
  /**
   * Ensure the database has initial realistic classified listings if empty
   */
  async ensureSeedListings(): Promise<void> {
    if (seedInProgress) return;
    seedInProgress = true;
    try {
      const snap = await getDocs(collection(db, LISTINGS_COLLECTION));
      if (snap.empty) {
        await Promise.all(
          INITIAL_CLASSIFIED_SEED_LISTINGS.map((item) =>
            setDoc(doc(db, LISTINGS_COLLECTION, item.id), item)
          )
        );
      }
    } catch (error) {
      console.warn('[classifiedsService] Could not seed initial classifieds:', error);
    } finally {
      seedInProgress = false;
    }
  },

  /**
   * Real-time subscription to all classified listings
   */
  subscribeToListings(callback: (listings: ClassifiedListing[]) => void): () => void {
    this.ensureSeedListings().catch(() => {});
    const colRef = collection(db, LISTINGS_COLLECTION);
    return onSnapshot(
      colRef,
      (snapshot) => {
        if (snapshot.empty) {
          callback(INITIAL_CLASSIFIED_SEED_LISTINGS);
          return;
        }
        const items: ClassifiedListing[] = snapshot.docs.map((docSnap) =>
          normalizeListingImages({
            id: docSnap.id,
            ...(docSnap.data() as Omit<ClassifiedListing, 'id'>),
          })
        );
        items.sort((a, b) => {
          const timeA = typeof a.createdAt === 'number' ? a.createdAt : a.createdAt?.seconds ? a.createdAt.seconds * 1000 : 0;
          const timeB = typeof b.createdAt === 'number' ? b.createdAt : b.createdAt?.seconds ? b.createdAt.seconds * 1000 : 0;
          return timeB - timeA;
        });
        callback(items);
      },
      (error) => {
        console.warn('[classifiedsService] Listener fallback:', error);
        callback(INITIAL_CLASSIFIED_SEED_LISTINGS);
      }
    );
  },

  /**
   * Create a new classified listing (requires signed-in Foodie / platform user)
   */
  async createListing(
    payload: Omit<ClassifiedListing, 'id' | 'viewsCount' | 'inquiriesCount' | 'createdAt' | 'updatedAt'>
  ): Promise<ClassifiedListing> {
    try {
      const newDocRef = doc(collection(db, LISTINGS_COLLECTION));
      const now = Date.now();
      const cleanImages =
        payload.images && payload.images.length > 0
          ? payload.images.map((u) => resolveClassifiedImageUrl(u, payload.category))
          : [resolveClassifiedImageUrl(undefined, payload.category)];

      const fullListing: ClassifiedListing = {
        ...payload,
        id: newDocRef.id,
        title: payload.title.trim().slice(0, 160),
        description: payload.description.trim().slice(0, 5000),
        city: payload.city.trim().slice(0, 100),
        state: (payload.state || 'WA').trim().slice(0, 32),
        images: cleanImages,
        primaryImage: cleanImages[0],
        viewsCount: 1,
        inquiriesCount: 0,
        createdAt: now,
        updatedAt: now,
      };

      await setDoc(newDocRef, fullListing);
      return fullListing;
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, LISTINGS_COLLECTION);
      throw error;
    }
  },

  /**
   * Update an existing classified listing (Seller or Super Admin)
   */
  async updateListing(listingId: string, updates: Partial<ClassifiedListing>): Promise<void> {
    try {
      const docRef = doc(db, LISTINGS_COLLECTION, listingId);
      const cleanUpdates: Record<string, any> = {
        ...updates,
        updatedAt: Date.now(),
      };
      if (updates.images && updates.images.length > 0) {
        cleanUpdates.primaryImage = updates.images[0];
      }
      await setDoc(docRef, cleanUpdates, { merge: true });
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, `${LISTINGS_COLLECTION}/${listingId}`);
    }
  },

  /**
   * Increment view counter when a buyer opens the detail drawer
   */
  async incrementViewCount(listingId: string): Promise<void> {
    try {
      const docRef = doc(db, LISTINGS_COLLECTION, listingId);
      await updateDoc(docRef, {
        viewsCount: increment(1),
      });
    } catch {
      // Ignore passive telemetry errors on seed items
    }
  },

  /**
   * Toggle Featured status (Super Admin)
   */
  async toggleFeatured(listingId: string, isFeatured: boolean): Promise<void> {
    try {
      const docRef = doc(db, LISTINGS_COLLECTION, listingId);
      await setDoc(
        docRef,
        {
          isFeatured,
          updatedAt: Date.now(),
        },
        { merge: true }
      );
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, `${LISTINGS_COLLECTION}/${listingId}`);
    }
  },

  /**
   * Update listing status ('active' | 'sold' | 'pending' | 'flagged' | 'archived')
   */
  async updateListingStatus(
    listingId: string,
    status: ClassifiedStatus,
    moderationNotes?: string
  ): Promise<void> {
    try {
      const docRef = doc(db, LISTINGS_COLLECTION, listingId);
      const payload: Record<string, any> = {
        status,
        updatedAt: Date.now(),
      };
      if (moderationNotes !== undefined) {
        payload.moderationNotes = moderationNotes;
      }
      await setDoc(docRef, payload, { merge: true });
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, `${LISTINGS_COLLECTION}/${listingId}`);
    }
  },

  /**
   * Permanently delete a classified listing
   */
  async deleteListing(listingId: string): Promise<void> {
    try {
      await deleteDoc(doc(db, LISTINGS_COLLECTION, listingId));
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, `${LISTINGS_COLLECTION}/${listingId}`);
    }
  },

  /**
   * Submit a buyer inquiry on a classified listing and dispatch a real-time message alert to the seller
   */
  async submitInquiry(
    payload: Omit<ClassifiedInquiry, 'id' | 'status' | 'createdAt'>
  ): Promise<ClassifiedInquiry> {
    try {
      const inquiryRef = doc(collection(db, INQUIRIES_COLLECTION));
      const now = Date.now();
      const inquiry: ClassifiedInquiry = {
        ...payload,
        id: inquiryRef.id,
        buyerName: payload.buyerName.trim().slice(0, 120),
        buyerEmail: payload.buyerEmail.trim().slice(0, 255),
        message: payload.message.trim().slice(0, 3000),
        status: 'unread',
        createdAt: now,
      };

      await setDoc(inquiryRef, inquiry);

      // Increment inquiriesCount on the listing
      try {
        await updateDoc(doc(db, LISTINGS_COLLECTION, payload.listingId), {
          inquiriesCount: increment(1),
          updatedAt: now,
        });
      } catch {
        // Non-blocking if listing was a local fallback
      }

      // Also create a direct_messages alert so the seller sees a real-time toast in their Foodie Profile Hub
      try {
        await addDoc(collection(db, 'direct_messages'), {
          conversationId: `classified_${payload.listingId}_${payload.buyerId || 'guest'}`,
          senderId: payload.buyerId || 'classified_buyer',
          senderName: payload.buyerName,
          senderTruckName: `Classifieds: ${payload.listingTitle.slice(0, 40)}`,
          senderRole: 'foodie',
          recipientId: payload.sellerId,
          recipientName: payload.sellerName || 'Seller',
          text: `${payload.offerAmount ? `[Offer: $${payload.offerAmount.toLocaleString()}] ` : ''}${payload.message}`,
          createdAt: { seconds: Math.floor(now / 1000), nanoseconds: 0 },
        });
      } catch (msgErr) {
        console.warn('[classifiedsService] Optional direct_messages alert skipped:', msgErr);
      }

      return inquiry;
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, INQUIRIES_COLLECTION);
      throw error;
    }
  },

  /**
   * Subscribe to inquiries for a specific seller UID
   */
  subscribeToSellerInquiries(
    sellerId: string,
    callback: (inquiries: ClassifiedInquiry[]) => void
  ): () => void {
    const q = query(collection(db, INQUIRIES_COLLECTION), where('sellerId', '==', sellerId));
    return onSnapshot(
      q,
      (snapshot) => {
        const list: ClassifiedInquiry[] = snapshot.docs.map((d) => ({
          id: d.id,
          ...(d.data() as Omit<ClassifiedInquiry, 'id'>),
        }));
        list.sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));
        callback(list);
      },
      (err) => {
        console.warn('[classifiedsService] Seller inquiries listener notice:', err);
        callback([]);
      }
    );
  },

  /**
   * Subscribe to all inquiries across the platform (Super Admin)
   */
  subscribeToAllInquiries(callback: (inquiries: ClassifiedInquiry[]) => void): () => void {
    return onSnapshot(
      collection(db, INQUIRIES_COLLECTION),
      (snapshot) => {
        const list: ClassifiedInquiry[] = snapshot.docs.map((d) => ({
          id: d.id,
          ...(d.data() as Omit<ClassifiedInquiry, 'id'>),
        }));
        list.sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));
        callback(list);
      },
      (err) => {
        console.warn('[classifiedsService] Admin inquiries listener notice:', err);
        callback([]);
      }
    );
  },

  /**
   * Update inquiry status or save a seller reply
   */
  async updateInquiryStatus(
    inquiryId: string,
    status: ClassifiedInquiry['status'],
    sellerReply?: string
  ): Promise<void> {
    try {
      const docRef = doc(db, INQUIRIES_COLLECTION, inquiryId);
      const updates: Record<string, any> = { status };
      if (sellerReply !== undefined) {
        updates.sellerReply = sellerReply;
        updates.repliedAt = Date.now();
      }
      await setDoc(docRef, updates, { merge: true });
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, `${INQUIRIES_COLLECTION}/${inquiryId}`);
    }
  },
};
