import { 
  collection, 
  doc, 
  getDocs, 
  getDoc, 
  setDoc, 
  addDoc,
  updateDoc, 
  deleteDoc,
  query, 
  where, 
  serverTimestamp,
  onSnapshot,
  runTransaction,
  Unsubscribe
} from 'firebase/firestore';
import { db, auth } from '../firebase';
import { notificationService } from './notificationService';
import { adminNotificationService } from './adminNotificationService';
import { triggerNotificationEvent } from './messagingTriggerService';
import { getTruckLogoImage } from '../utils/defaultImages';

export const DEFAULT_PUBLIC_EVENT_GUARANTEE_TERMS =
  'Collects a refundable deposit hold upfront and refunds gross walk-up food & beverage sales dollar-for-dollar up to the minimum guarantee amount collected (excluding sales tax, tips, and merchant processing fees).';

export function isPublicEventRequest(
  req?: { eventTypeCategory?: string; eventType?: string; eventTitle?: string } | null
): boolean {
  if (!req) return false;
  if (req.eventTypeCategory === 'PUBLIC_EVENT') return true;
  if (req.eventTypeCategory === 'PRIVATE_CATERING') return false;
  const rawType = String(req.eventType || '').toLowerCase();
  if (rawType === 'public_street_food' || rawType === 'public_event') return true;
  if (rawType === 'private_catering') return false;
  const combined = `${rawType} ${String(req.eventTitle || '').toLowerCase()}`;
  return /\b(public|festival|rally|street fair|farmers market|community fair|carnival|block party|concert|pop-up)\b/.test(
    combined
  );
}

// Helper to handle Firestore errors with a standard diagnostic JSON structure
function handleFirestoreError(error: unknown, operationType: string, path: string | null): never {
  const errInfo = {
    error: error instanceof Error ? error.message : String(error),
    operationType,
    path,
    authInfo: {
      userId: auth?.currentUser?.uid || null,
      email: auth?.currentUser?.email || null,
      emailVerified: auth?.currentUser?.emailVerified || null,
    }
  };
  console.error('Firestore Error:', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

// Recursively sanitizes objects for Firestore by converting undefined fields or stripping them
export function sanitizeForFirestore<T>(data: T): T {
  if (data === null || data === undefined) {
    return null as any;
  }
  if (typeof data !== 'object') {
    if (typeof data === 'number' && isNaN(data)) {
      return 0 as any;
    }
    return data;
  }
  if (data instanceof Date) {
    return data.toISOString() as any;
  }
  if ((data as any)._methodName || (data as any).constructor?.name === 'FieldValue') {
    return data;
  }
  if (Array.isArray(data)) {
    return data.map(item => sanitizeForFirestore(item)).filter(x => x !== undefined) as any;
  }
  const clean: Record<string, any> = {};
  for (const [key, value] of Object.entries(data as Record<string, any>)) {
    if (value !== undefined) {
      const sanitizedVal = sanitizeForFirestore(value);
      if (sanitizedVal !== undefined) {
        clean[key] = sanitizedVal;
      }
    }
  }
  return clean as T;
}
import { 
  CateringRequest, 
  CateringDispatch, 
  CateringBid, 
  BidStatus,
  CateringLineItem,
  CateringRequestStatus,
  CateringMenuPackage,
  CateringInvoice,
  CateringInvoiceStatus,
  CateringRFPMessage,
  RFPMessageTopic,
  RFPMessageSenderType,
  CateringChangeOrder,
  ChangeOrderStatus,
  ChangeOrderReasonCode,
  LineItemDelta,
  InvoiceCustomizerConfig,
  ManualLead,
  ManualLeadStatus,
  ManualQuote,
  ManualQuoteStatus,
  QuoteAdjuster,
  ManualQuoteExtra,
  ManualQuoteLineItem,
  AddOnItem,
  FeeDiscountPreset,
  TruckHomeBaseConfig
} from '../types';
import { pdfInvoiceGenerator } from './pdfInvoiceGenerator';
import { truckService } from './truckService';
import { ownerNotificationService } from './ownerNotificationService';
import { taxService } from './taxService';
import { erpService } from './erpService';
import { cateringStatusTriggerService } from './cateringStatusTriggerService';

/**
 * Strict commitment predicate: returns true EXCLUSIVELY when a bid's status
 * is 'Accepted' or 'Awarded' (or 'SELECTED' for legacy compatibility).
 */
export function isBidAcceptedOrAwarded(status?: string | null): boolean {
  if (!status) return false;
  const normalized = String(status).trim().toUpperCase();
  return normalized === 'ACCEPTED' || normalized === 'AWARDED' || normalized === 'SELECTED';
}

const REQUESTS_COLLECTION = 'cateringRequests';
const DISPATCHES_COLLECTION = 'cateringDispatches';
const BIDS_COLLECTION = 'cateringBids';
const PACKAGES_COLLECTION = 'cateringMenuPackages';
const INVOICES_COLLECTION = 'cateringInvoices';
const MESSAGES_COLLECTION = 'cateringRFPMessages';
const CHANGE_ORDERS_COLLECTION = 'cateringChangeOrders';
const INVOICE_TEMPLATES_COLLECTION = 'cateringInvoiceTemplates';
const MANUAL_LEADS_COLLECTION = 'manualLeads';
const MANUAL_QUOTES_COLLECTION = 'manualQuotes';
const FEE_DISCOUNT_PRESETS_COLLECTION = 'feeDiscountPresets';

const LOCAL_REQUESTS_KEY = 'bellevue_catering_requests_cache';
const LOCAL_DISPATCHES_KEY = 'bellevue_catering_dispatches_cache';
const LOCAL_BIDS_KEY = 'bellevue_catering_bids_cache';
const LOCAL_PACKAGES_KEY = 'bellevue_catering_packages_cache';
const LOCAL_INVOICES_KEY = 'bellevue_catering_invoices_cache';
const LOCAL_MESSAGES_KEY = 'bellevue_catering_messages_cache';
const LOCAL_CHANGE_ORDERS_KEY = 'bellevue_catering_change_orders_cache';
const LOCAL_INVOICE_TEMPLATES_KEY = 'bellevue_invoice_templates_cache';
const LOCAL_MANUAL_LEADS_KEY = 'bellevue_manual_leads_cache';
const LOCAL_MANUAL_QUOTES_KEY = 'bellevue_manual_quotes_cache';
const LOCAL_FEE_PRESETS_KEY = 'bellevue_fee_discount_presets_cache';
const LOCAL_HOME_BASE_PREFIX = 'bellevue_truck_home_base_';

const SEED_MANUAL_LEADS: ManualLead[] = [];
const SEED_MANUAL_QUOTES: ManualQuote[] = [];

export const DEFAULT_TRUCK_HOME_BASE: TruckHomeBaseConfig = {
  address: '5420 Ballard Ave NW',
  city: 'Seattle',
  state: 'WA',
  zip: '98107',
  lat: 47.6685,
  lng: -122.3845,
  defaultTravelRatePerMile: 2.50,
  defaultFreeRadiusMiles: 15,
  defaultIsRoundTrip: true,
  minTravelFee: 50,
};

export const SEED_FEE_DISCOUNT_PRESETS: FeeDiscountPreset[] = [
  {
    id: 'preset-travel-standard',
    truckId: 'truck-1',
    name: 'Standard Travel & Mileage Fee',
    category: 'travel',
    type: 'TRAVEL_FEE',
    calculationType: 'per_mile',
    rate: 2.50,
    freeRadiusMiles: 15,
    isRoundTrip: true,
    isDefaultSelected: true,
    description: '$2.50/mi round-trip travel fee beyond 15-mile free radius from commissary depot',
    minAmount: 50,
  },
  {
    id: 'preset-surcharge-holiday',
    truckId: 'truck-1',
    name: 'Peak Weekend & Holiday Surcharge',
    category: 'surcharge',
    type: 'SURCHARGE',
    calculationType: 'percentage',
    rate: 10,
    isDefaultSelected: false,
    description: '10% surcharge on package subtotal for high-demand holiday weekends & evening peak slots',
  },
  {
    id: 'preset-service-compostable',
    truckId: 'truck-1',
    name: 'Eco-Friendly Compostables & Service Ware',
    category: 'service',
    type: 'SERVICE_FEE',
    calculationType: 'per_guest',
    rate: 2.50,
    isDefaultSelected: false,
    description: '$2.50/guest for palm-leaf compostable dinnerware, birchwood forks & recycled heavy napkins',
  },
  {
    id: 'preset-discount-vip',
    truckId: 'truck-1',
    name: 'VIP / Repeat Client Courtesy Discount',
    category: 'discount',
    type: 'DISCOUNT',
    calculationType: 'percentage',
    rate: 5,
    isDefaultSelected: false,
    description: '5% discount on food subtotal for returning corporate partners and recurring clients',
  },
  {
    id: 'preset-surcharge-generator',
    truckId: 'truck-1',
    name: 'Generator & Auxiliary Power Fee',
    category: 'surcharge',
    type: 'SURCHARGE',
    calculationType: 'flat',
    rate: 125,
    isDefaultSelected: false,
    description: 'Flat $125 fee for onboard super-quiet generator fuel, power distribution & cords',
  }
];

const DEFAULT_INVOICE_TEMPLATE: InvoiceCustomizerConfig = {
  truckId: 'truck-1',
  theme: {
    primaryColor: '#0F172A',
    accentColor: '#F59E0B',
    fontFamily: 'sans',
    headerStyle: 'modern_split'
  },
  branding: {
    showLogo: true,
    logoUrl: '',
    logoPosition: 'LEFT',
    displayCollectiveBadge: false,
    tagline: 'Licensed & Health-Permitted Mobile Food & Catering Specialist',
    contactPhone: '',
    contactEmail: ''
  },
  layout: {
    showItemDescriptions: true,
    showCategoryTags: true,
    showServingSpeedGuarantee: true,
    showDepositMilestoneBox: true,
    customFooterNote: 'All services include 45-min pre-event staging, compostable serveware, and King County compliant trash hauling.'
  },
  paymentTerms: {
    depositPercentage: 25,
    collect100PercentUpfront: false,
    depositDueDaysBefore: 14,
    acceptedPaymentMethods: ['Credit Card (Visa/MC/Amex)', 'Corporate ACH / Direct Deposit', 'Company Check'],
    cancellationPolicy: 'Deposits are 100% refundable up to 72 hours prior to scheduled load-in.',
    depositTermsAndConditions: 'A non-refundable reservation deposit (or 100% upfront payment if selected) is required upon booking acceptance to lock in your event date, truck staging, and culinary prep schedule. Remaining balance is due prior to load-in on the scheduled event date. Cancellations within 72 hours of the event forfeit the reservation deposit. Final guaranteed headcount must be confirmed at least 5 business days prior to service.'
  },
  updatedAt: new Date().toISOString()
};

const SEED_CHANGE_ORDERS: CateringChangeOrder[] = [];
const SEED_REQUESTS: CateringRequest[] = [];
const SEED_BIDS: CateringBid[] = [];
const SEED_DISPATCHES: CateringDispatch[] = [];
const SEED_MENU_PACKAGES: CateringMenuPackage[] = [];
const SEED_INVOICES: CateringInvoice[] = [];
const SEED_MESSAGES: CateringRFPMessage[] = [];

const GHOST_SEED_IDS = new Set([
  'cat-req-msft-01', 'cat-req-amazon-02', 'cat-req-gala-03',
  'bid-taco-01', 'bid-tokyo-02', 'bid-seoul-01',
  'disp-msft-truck1', 'disp-msft-truck2', 'disp-gala-truck3',
  'pkg-taco-standard', 'pkg-taco-vip', 'pkg-katsu-classic', 'pkg-bbq-smokehouse',
  'inv-cat-req-gala-03-truck-3',
  'lead-1', 'lead-2', 'lead-3', 'lead-4', 'lead-5',
  'mq-1', 'mq-3',
  'msg-01', 'msg-02',
  'co-gala-01'
]);

// In-memory session cache for persisted invoices so saves survive even if localStorage hits quota limits
const MEMORY_INVOICES_CACHE = new Map<string, CateringInvoice>();

const LOCAL_DELETED_MANUAL_LEADS_KEY = 'bellevue_deleted_manual_leads_ids';
const MEMORY_DELETED_MANUAL_LEADS = new Set<string>();

function getDeletedManualLeadIds(): Set<string> {
  try {
    const raw = localStorage.getItem(LOCAL_DELETED_MANUAL_LEADS_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) {
        parsed.forEach((id: any) => {
          if (typeof id === 'string' && id) MEMORY_DELETED_MANUAL_LEADS.add(id);
        });
      }
    }
  } catch {
    // ignore storage read error
  }
  return new Set(MEMORY_DELETED_MANUAL_LEADS);
}

function markManualIdsDeleted(ids: (string | undefined | null)[]) {
  const current = getDeletedManualLeadIds();
  ids.forEach(id => {
    if (id && typeof id === 'string') {
      current.add(id);
      MEMORY_DELETED_MANUAL_LEADS.add(id);
    }
  });
  try {
    localStorage.setItem(LOCAL_DELETED_MANUAL_LEADS_KEY, JSON.stringify(Array.from(current)));
  } catch {
    // ignore storage write error
  }
}

function prepareInvoiceForStorage(invoice: CateringInvoice): CateringInvoice {
  const clone: any = { ...invoice };
  delete clone._isUnsavedDraft;
  delete clone.pdfDataUri;
  if (clone.brandingConfigSnapshot?.branding?.logoUrl && clone.brandingConfigSnapshot.branding.logoUrl.length > 50000) {
    clone.brandingConfigSnapshot = {
      ...clone.brandingConfigSnapshot,
      branding: {
        ...clone.brandingConfigSnapshot.branding,
        logoUrl: '',
      },
    };
  }
  return clone as CateringInvoice;
}

function getStored<T extends { id?: string }>(key: string, defaultData: T[]): T[] {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) {
      localStorage.setItem(key, JSON.stringify(defaultData));
      return defaultData.filter(item => !item.id || !GHOST_SEED_IDS.has(item.id));
    }
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    // Purge ghost seed items from local cache
    const cleaned = parsed.filter(item => !item || !item.id || !GHOST_SEED_IDS.has(item.id));
    if (cleaned.length !== parsed.length) {
      localStorage.setItem(key, JSON.stringify(cleaned));
    }
    if (key === LOCAL_INVOICES_KEY) {
      const mergedMap = new Map<string, any>();
      cleaned.forEach((inv: any) => {
        if (inv && inv.id) {
          delete inv._isUnsavedDraft;
          mergedMap.set(inv.id, inv);
        }
      });
      MEMORY_INVOICES_CACHE.forEach((memInv, id) => {
        const cleanMem = { ...memInv };
        delete (cleanMem as any)._isUnsavedDraft;
        mergedMap.set(id, cleanMem);
      });
      return Array.from(mergedMap.values()) as T[];
    }
    return cleaned;
  } catch (err) {
    if (key === LOCAL_INVOICES_KEY) {
      return Array.from(MEMORY_INVOICES_CACHE.values()) as unknown as T[];
    }
    return [];
  }
}

function saveStored<T>(key: string, data: T[]) {
  if (key === LOCAL_INVOICES_KEY && Array.isArray(data)) {
    const slimmed = data.map(item => prepareInvoiceForStorage(item as unknown as CateringInvoice));
    slimmed.forEach(inv => {
      if (inv && inv.id) {
        MEMORY_INVOICES_CACHE.set(inv.id, inv);
      }
    });
    try {
      localStorage.setItem(key, JSON.stringify(slimmed));
      return;
    } catch (err) {
      console.warn(`LocalStorage quota exceeded for ${key}, pruning bloated pdfDataUri caches and retrying...`, err);
      try {
        localStorage.removeItem(LOCAL_INVOICE_TEMPLATES_KEY);
        localStorage.setItem(key, JSON.stringify(slimmed));
        return;
      } catch (retryErr) {
        console.warn(`Retained invoices in MEMORY_INVOICES_CACHE after storage retry:`, retryErr);
        return;
      }
    }
  }
  try {
    localStorage.setItem(key, JSON.stringify(data));
  } catch (err) {
    console.warn(`Failed to write local cache for ${key}:`, err);
  }
}

// Known latitude & longitude coordinates for regional geocoding fallback
const REGIONAL_GEO_LOOKUP: Record<string, { lat: number; lng: number }> = {
  'seattle': { lat: 47.6062, lng: -122.3321 },
  'ballard': { lat: 47.6685, lng: -122.3845 },
  'bellevue': { lat: 47.6101, lng: -122.2015 },
  'redmond': { lat: 47.6740, lng: -122.1215 },
  'kirkland': { lat: 47.6769, lng: -122.2060 },
  'renton': { lat: 47.4829, lng: -122.2171 },
  'tacoma': { lat: 47.2529, lng: -122.4443 },
  'everett': { lat: 47.9790, lng: -122.2021 },
  'lynnwood': { lat: 47.8209, lng: -122.3151 },
  'bothell': { lat: 47.7601, lng: -122.2054 },
  'woodinville': { lat: 47.7543, lng: -122.1635 },
  'issaquah': { lat: 47.5301, lng: -122.0326 },
  'sammamish': { lat: 47.6163, lng: -122.0356 },
  'kent': { lat: 47.3809, lng: -122.2348 },
  'federal way': { lat: 47.3223, lng: -122.3126 },
  'auburn': { lat: 47.3073, lng: -122.2285 },
  'puyallup': { lat: 47.1854, lng: -122.2929 },
  'olympia': { lat: 47.0379, lng: -122.9007 },
  'bellingham': { lat: 48.7519, lng: -122.4787 },
  'snohomish': { lat: 47.9129, lng: -122.0982 },
  'spokane': { lat: 47.6588, lng: -117.4260 },
  'portland': { lat: 45.5152, lng: -122.6784 },
  'vancouver': { lat: 45.6387, lng: -122.6615 },
  '98101': { lat: 47.6101, lng: -122.3360 },
  '98107': { lat: 47.6685, lng: -122.3845 },
  '98109': { lat: 47.6288, lng: -122.3421 },
  '98121': { lat: 47.6158, lng: -122.3475 },
  '98004': { lat: 47.6168, lng: -122.2007 },
  '98005': { lat: 47.6045, lng: -122.1685 },
  '98052': { lat: 47.6740, lng: -122.1215 },
  '98033': { lat: 47.6769, lng: -122.2060 },
  '98034': { lat: 47.7088, lng: -122.2155 },
  '98056': { lat: 47.4985, lng: -122.1765 },
  '98072': { lat: 47.7543, lng: -122.1635 },
  '98027': { lat: 47.5301, lng: -122.0326 },
  '98201': { lat: 47.9790, lng: -122.2021 },
  '98402': { lat: 47.2529, lng: -122.4443 },
};

function parseCoordinatesFromText(text: string): { lat: number; lng: number } | null {
  if (!text) return null;
  const lower = text.toLowerCase();
  
  const zipMatch = lower.match(/\b\d{5}\b/);
  if (zipMatch && REGIONAL_GEO_LOOKUP[zipMatch[0]]) {
    return REGIONAL_GEO_LOOKUP[zipMatch[0]];
  }

  for (const [key, coords] of Object.entries(REGIONAL_GEO_LOOKUP)) {
    if (lower.includes(key)) {
      return coords;
    }
  }

  return null;
}

function calculateHaversineMiles(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const R = 3958.8; // Earth radius in miles
  const dLat = (lat2 - lat1) * (Math.PI / 180);
  const dLon = (lon2 - lon1) * (Math.PI / 180);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(lat1 * (Math.PI / 180)) *
      Math.cos(lat2 * (Math.PI / 180)) *
      Math.sin(dLon / 2) *
      Math.sin(dLon / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  const straightDistance = R * c;
  return Math.round(straightDistance * 1.25 * 10) / 10;
}

export const cateringService = {
  // -------------------------------------------------------------
  // 1. INTAKE & REQUESTS (Client + Admin)
  // -------------------------------------------------------------

  async createInquiry(
    inquiryData: Omit<CateringRequest, 'id' | 'status' | 'clientAccessToken' | 'createdAt' | 'updatedAt' | 'targetTruckCount' | 'bidsCount'>
  ): Promise<{ id: string; clientAccessToken: string }> {
    const id = `cat-req-${crypto.randomUUID().slice(0, 8)}`;
    const clientAccessToken = `token-${crypto.randomUUID()}`;

    // Preserve category, eventType, and human-readable eventTitle
    const resolvedCategory: 'PUBLIC_EVENT' | 'PRIVATE_CATERING' = 
      inquiryData.eventTypeCategory || 
      (inquiryData.eventType === 'public_street_food' || inquiryData.eventType === 'public_event' ? 'PUBLIC_EVENT' : 'PRIVATE_CATERING');
    
    const resolvedEventType = inquiryData.eventType || (resolvedCategory === 'PUBLIC_EVENT' ? 'public_street_food' : 'private_catering');
    const originalTypeTitle = inquiryData.eventTitle || (resolvedCategory === 'PUBLIC_EVENT' ? 'Public Community Event' : 'Private Catering Request');
    const targetBudget = inquiryData.budgetAmount || (inquiryData.headcount ? inquiryData.headcount * 20 : 1000);
    const minTrucks = (inquiryData as any).targetTruckCount || Math.max(1, Math.ceil(inquiryData.headcount / 100));
    
    // Compute expiration timeline based on event date or 14-day default
    let expiresAt = inquiryData.bidding_expires_at;
    if (!expiresAt) {
      const startTimeObj = inquiryData.serviceStartTime ? new Date(inquiryData.serviceStartTime) : null;
      if (startTimeObj && !isNaN(startTimeObj.getTime())) {
        const msUntilEvent = startTimeObj.getTime() - Date.now();
        if (msUntilEvent <= 0) {
          expiresAt = new Date().toISOString();
        } else if (msUntilEvent < 14 * 24 * 60 * 60 * 1000) {
          // Expire 24h prior to service start
          expiresAt = new Date(startTimeObj.getTime() - 24 * 60 * 60 * 1000).toISOString();
        } else {
          expiresAt = new Date(Date.now() + 14 * 24 * 60 * 60 * 1000).toISOString();
        }
      } else {
        expiresAt = new Date(Date.now() + 14 * 24 * 60 * 60 * 1000).toISOString();
      }
    }

    // Determine initial status based on service date, Single-Truck QR, or Auto-Dispatch toggle
    const startTimeObj = inquiryData.serviceStartTime ? new Date(inquiryData.serviceStartTime) : null;
    const isPastEvent = startTimeObj && !isNaN(startTimeObj.getTime()) && startTimeObj.getTime() < Date.now();

    const exclusiveTruckId =
      (inquiryData as any).exclusiveTruckId ||
      (inquiryData as any).targetTruckId ||
      (inquiryData as any).preferredTruckId ||
      '';
    const exclusiveTruckName =
      (inquiryData as any).exclusiveTruckName ||
      (inquiryData as any).targetTruckName ||
      '';

    let initialStatus: CateringRequestStatus = 'PENDING';
    let dispatchedTruckIds: string[] = [];
    let dispatchedTruckNames: string[] = [];
    let isBroadcastAll = false;

    if (isPastEvent) {
      initialStatus = 'CLOSED';
    } else if (exclusiveTruckId) {
      // Single-truck QR form bypasses Super Admin Dispatch and goes straight to that truck
      initialStatus = 'BIDDING_OPEN';
      dispatchedTruckIds = [exclusiveTruckId];
      if (exclusiveTruckName) dispatchedTruckNames = [exclusiveTruckName];
    } else {
      // Marketplace RFP: Check Super Admin Auto-Dispatch Toggle
      const dispatchConfig = await this.getAutoDispatchConfig();
      if (dispatchConfig.autoDispatchEnabled) {
        try {
          const allTrucks = await truckService.getAllTrucks();
          const eligibleTrucks = allTrucks.filter(
            (t: any) =>
              !t.isGhostTruck &&
              !t.isGhost &&
              t.claimStatus !== 'unclaimed_ghost'
          );
          if (eligibleTrucks.length > 0) {
            initialStatus = 'BIDDING_OPEN';
            dispatchedTruckIds = eligibleTrucks.map((t) => t.id);
            dispatchedTruckNames = eligibleTrucks.map((t) => t.name);
            isBroadcastAll = true;
          }
        } catch (err) {
          console.warn('Auto-dispatch truck lookup warning:', err);
        }
      } else {
        // Held in Super Admin Catering Dispatch Console until dispatched
        initialStatus = 'PENDING';
      }
    }

    const resolvedEventDate =
      inquiryData.eventDate ||
      inquiryData.serviceDate ||
      (inquiryData.serviceStartTime && inquiryData.serviceStartTime.includes('T')
        ? inquiryData.serviceStartTime.split('T')[0]
        : undefined);
    const signedInUid = auth?.currentUser?.uid;

    const newRequest: CateringRequest = {
      ...inquiryData,
      id,
      ...(signedInUid ? { userId: inquiryData.userId || signedInUid, clientUserId: inquiryData.clientUserId || signedInUid } : {}),
      ...(resolvedEventDate ? { eventDate: resolvedEventDate, serviceDate: resolvedEventDate } : {}),
      eventType: resolvedEventType,
      eventTypeCategory: resolvedCategory,
      eventTitle: originalTypeTitle,
      status: initialStatus as any,
      target_budget: targetBudget,
      min_trucks_required: minTrucks,
      bidding_expires_at: expiresAt,
      clientAccessToken,
      targetTruckCount: dispatchedTruckIds.length > 0 ? dispatchedTruckIds.length : minTrucks,
      bidsCount: 0,
      ...(dispatchedTruckIds.length > 0
        ? {
            dispatchedTruckIds,
            dispatchedTruckNames,
            isBroadcastAll
          }
        : {
            dispatchedTruckIds: [],
            dispatchedTruckNames: [],
            isBroadcastAll: false
          }),
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };

    const sanitizedRequest = sanitizeForFirestore(newRequest);

    try {
      // Primary write: setDoc to 'catering_requests' collection with explicit ID
      const docRef1 = doc(db, 'catering_requests', id);
      await setDoc(docRef1, {
        ...sanitizedRequest,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });

      // Secondary alias write: setDoc to 'cateringRequests' collection with explicit ID
      try {
        const aliasRef = doc(db, REQUESTS_COLLECTION, id);
        await setDoc(aliasRef, {
          ...sanitizedRequest,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      } catch (aliasErr) {
        console.warn('[CateringInquiry] Alias setDoc warning:', aliasErr);
      }

      // If auto-dispatched or single-truck QR, also write dispatch records to cateringDispatches and trigger truck owner notifications
      if (dispatchedTruckIds.length > 0) {
        for (let i = 0; i < dispatchedTruckIds.length; i++) {
          const tId = dispatchedTruckIds[i];
          const tName = dispatchedTruckNames[i] || 'Food Truck';
          const dispId = `disp-${id.slice(-6)}-${tId}`;
          await setDoc(doc(db, DISPATCHES_COLLECTION, dispId), {
            id: dispId,
            requestId: id,
            truckId: tId,
            truckName: tName,
            targetTruckIds: [tId],
            isBroadcastAll,
            status: 'ACTIVE',
            dispatchedAt: serverTimestamp(),
            createdAt: serverTimestamp(),
          }).catch(() => {});

          ownerNotificationService
            .triggerNotification({
              truckId: tId,
              truckName: tName,
              type: 'NEW_DISPATCH',
              title:
                resolvedCategory === 'PUBLIC_EVENT'
                  ? '🎪 New Public Event Opportunity Dispatched'
                  : '🎯 New Catering RFP Dispatched',
              message: `You've received a new ${
                resolvedCategory === 'PUBLIC_EVENT' ? 'public event' : 'catering'
              } request for ${originalTypeTitle} (${inquiryData.headcount || 0} guests${
                targetBudget > 0 ? `, Budget: $${targetBudget.toLocaleString()}` : ''
              }). Submit your proposal!`,
              requestId: id,
              eventDetails: {
                eventType: originalTypeTitle,
                eventDate: (inquiryData.serviceStartTime || (inquiryData as any).eventDate || '').split('T')[0],
                clientName: inquiryData.clientName || 'Event Host',
                headcount: inquiryData.headcount,
                amount: targetBudget,
              },
            })
            .catch(() => {});
        }
      }

      // Trigger verified backend email delivery for both Event Host confirmation & Dispatched Truck Owner alerts
      if (typeof fetch !== 'undefined') {
        fetch('/api/catering/notify-intake', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ requestId: id, clientAccessToken }),
        }).catch(() => {});
      }

      // Update local memory cache for fast same-session reads
      const existing = getStored<CateringRequest>(LOCAL_REQUESTS_KEY, []);
      saveStored(LOCAL_REQUESTS_KEY, [newRequest, ...existing]);

      // Notify Super Admin of the new catering request
      try {
        await adminNotificationService.triggerNotification({
          type: 'NEW_CATERING_REQUEST',
          title: `🍽️ New Catering Request: ${originalTypeTitle}`,
          message: `${inquiryData.clientName || 'Event Host'} submitted a new ${resolvedCategory === 'PUBLIC_EVENT' ? 'public event' : 'private catering'} RFP for ${inquiryData.headcount || 0} guests (Budget: $${targetBudget.toLocaleString()}). Status: ${initialStatus === 'PENDING' ? 'Pending Triage' : 'Dispatched'}.`,
          requestId: id,
          eventDetails: {
            eventType: originalTypeTitle,
            eventDate: (inquiryData.serviceStartTime || (inquiryData as any).eventDate || '').split('T')[0],
            clientName: inquiryData.clientName || 'Event Host',
            clientEmail: inquiryData.clientEmail || '',
            headcount: inquiryData.headcount,
            amount: targetBudget,
            isDispatched: dispatchedTruckIds.length > 0
          }
        });

        await notificationService.createNotification({
          recipientId: 'super_admin',
          recipientRole: 'all',
          type: 'system_alert',
          title: `🍽️ New Catering Request: ${originalTypeTitle}`,
          message: `${inquiryData.clientName || 'Event Host'} submitted a catering RFP (${inquiryData.headcount || 0} guests).`,
          requestId: id,
          linkUrl: `/admin?tab=catering&requestId=${id}`
        }).catch(() => {});
      } catch (notifErr) {
        console.warn('[CateringInquiry] Super Admin notification warning:', notifErr);
      }
    } catch (err: any) {
      console.error('[CateringInquiry] CRITICAL: Failed to write inquiry to Firestore:', err);
      handleFirestoreError(err, 'createInquiry', `catering_requests/${id}`);
    }

    return { id, clientAccessToken };
  },

  async purgeSampleDataFromFirestore(): Promise<void> {
    try {
      [
        LOCAL_REQUESTS_KEY, LOCAL_DISPATCHES_KEY, LOCAL_BIDS_KEY,
        LOCAL_PACKAGES_KEY, LOCAL_INVOICES_KEY, LOCAL_MESSAGES_KEY,
        LOCAL_CHANGE_ORDERS_KEY, LOCAL_INVOICE_TEMPLATES_KEY,
        LOCAL_MANUAL_LEADS_KEY, LOCAL_MANUAL_QUOTES_KEY
      ].forEach(key => {
        try {
          const raw = localStorage.getItem(key);
          if (raw) {
            const parsed = JSON.parse(raw);
            if (Array.isArray(parsed)) {
              const cleaned = parsed.filter((item: any) => item && item.id && !GHOST_SEED_IDS.has(item.id));
              localStorage.setItem(key, JSON.stringify(cleaned));
            }
          }
        } catch (e) {}
      });

      for (const id of Array.from(GHOST_SEED_IDS)) {
        await deleteDoc(doc(db, 'catering_requests', id)).catch(() => {});
        await deleteDoc(doc(db, REQUESTS_COLLECTION, id)).catch(() => {});
        await deleteDoc(doc(db, DISPATCHES_COLLECTION, id)).catch(() => {});
        await deleteDoc(doc(db, BIDS_COLLECTION, id)).catch(() => {});
        await deleteDoc(doc(db, INVOICES_COLLECTION, id)).catch(() => {});
        await deleteDoc(doc(db, MESSAGES_COLLECTION, id)).catch(() => {});
        await deleteDoc(doc(db, CHANGE_ORDERS_COLLECTION, id)).catch(() => {});
      }
    } catch (e) {
      console.warn('Sample data purge warning:', e);
    }
  },

  async getAllRequests(): Promise<CateringRequest[]> {
    try {
      const map = new Map<string, CateringRequest>();
      const vendorReadableStatuses = [
        'DISPATCHED',
        'BIDDING_OPEN',
        'AWARDED',
        'CLOSED',
        'cancellation_pending',
        'CANCELLATION_REQUESTED',
        'CANCELLED',
        'cancelled_with_fee'
      ];

      const fetchCollectionWithVendorFallback = async (colName: string) => {
        try {
          return await getDocs(collection(db, colName));
        } catch {
          // Non-SuperAdmin vendors must satisfy Firestore's list rule with a status filter
          return await getDocs(
            query(collection(db, colName), where('status', 'in', vendorReadableStatuses))
          );
        }
      };

      // Query primary 'catering_requests' and secondary 'cateringRequests' in parallel
      const [snap1Res, snap2Res] = await Promise.allSettled([
        fetchCollectionWithVendorFallback('catering_requests'),
        fetchCollectionWithVendorFallback(REQUESTS_COLLECTION)
      ]);

      const mergeDocIntoMap = (rawData: Record<string, any>, reqId: string) => {
        if (!reqId || GHOST_SEED_IDS.has(reqId)) return;
        const normalized: CateringRequest = {
          ...rawData,
          id: reqId,
          createdAt: rawData.createdAt?.toDate ? rawData.createdAt.toDate().toISOString() : rawData.createdAt || new Date().toISOString(),
          updatedAt: rawData.updatedAt?.toDate ? rawData.updatedAt.toDate().toISOString() : rawData.updatedAt || new Date().toISOString(),
        } as CateringRequest;

        const existing = map.get(reqId);
        if (!existing) {
          map.set(reqId, normalized);
          return;
        }
        const existingUpdated = new Date(existing.updatedAt || existing.createdAt || 0).getTime();
        const incomingUpdated = new Date(normalized.updatedAt || normalized.createdAt || 0).getTime();
        // Prefer whichever collection has the fresher update (or preserves cancellation_pending)
        if (
          incomingUpdated > existingUpdated ||
          (normalized.status === 'cancellation_pending' && existing.status !== 'cancellation_pending' && existing.status !== 'CANCELLED' && existing.status !== 'cancelled_with_fee')
        ) {
          map.set(reqId, { ...existing, ...normalized, id: reqId });
        }
      };

      if (snap1Res.status === 'fulfilled') {
        snap1Res.value.docs.forEach(d => {
          const data = d.data();
          mergeDocIntoMap(data, data.id || d.id);
        });
      }

      if (snap2Res.status === 'fulfilled') {
        snap2Res.value.docs.forEach(d => {
          const data = d.data();
          mergeDocIntoMap(data, d.id || data.id);
        });
      }

      const firestoreList = Array.from(map.values()).sort((a, b) => 
        new Date(b.createdAt || 0).getTime() - new Date(a.createdAt || 0).getTime()
      );

      saveStored(LOCAL_REQUESTS_KEY, firestoreList);
      return firestoreList;
    } catch (err) {
      console.error('Firestore get requests failed:', err);
      handleFirestoreError(err, 'getAllRequests', 'catering_requests');
    }
  },

  subscribeToRequests(callback: (requests: CateringRequest[]) => void): Unsubscribe {
    const q = collection(db, 'catering_requests');
    return onSnapshot(q, (snapshot) => {
      const list: CateringRequest[] = snapshot.docs.map(d => {
        const data = d.data();
        const reqId = data.id || d.id;
        return {
          ...data,
          id: reqId,
          createdAt: data.createdAt?.toDate ? data.createdAt.toDate().toISOString() : data.createdAt || new Date().toISOString(),
          updatedAt: data.updatedAt?.toDate ? data.updatedAt.toDate().toISOString() : data.updatedAt || new Date().toISOString(),
        } as CateringRequest;
      }).sort((a, b) => new Date(b.createdAt || 0).getTime() - new Date(a.createdAt || 0).getTime());
      callback(list);
    }, (err) => {
      console.warn('Realtime catering requests subscription warning:', err);
    });
  },

  async getRequestById(id: string): Promise<CateringRequest | null> {
    try {
      // 1. Try 'catering_requests'
      try {
        const docRef1 = doc(db, 'catering_requests', id);
        const snapshot1 = await getDoc(docRef1);
        if (snapshot1.exists()) {
          const data = snapshot1.data();
          return {
            ...data,
            id: data.id || snapshot1.id,
            createdAt: data.createdAt?.toDate ? data.createdAt.toDate().toISOString() : data.createdAt || new Date().toISOString(),
            updatedAt: data.updatedAt?.toDate ? data.updatedAt.toDate().toISOString() : data.updatedAt || new Date().toISOString(),
          } as CateringRequest;
        }
      } catch (e) {
        console.warn(`Querying catering_requests for ID ${id} warning:`, e);
      }

      // 2. Try 'cateringRequests'
      const docRef2 = doc(db, REQUESTS_COLLECTION, id);
      const snapshot2 = await getDoc(docRef2);
      if (snapshot2.exists()) {
        const data = snapshot2.data();
        return {
          ...data,
          id: snapshot2.id,
          createdAt: data.createdAt?.toDate ? data.createdAt.toDate().toISOString() : data.createdAt || new Date().toISOString(),
          updatedAt: data.updatedAt?.toDate ? data.updatedAt.toDate().toISOString() : data.updatedAt || new Date().toISOString(),
        } as CateringRequest;
      }
      return null;
    } catch (err) {
      console.error(`Firestore get request ${id} failed:`, err);
      handleFirestoreError(err, 'getRequestById', `catering_requests/${id}`);
    }
  },

  async getRequestByAccessToken(token: string): Promise<CateringRequest | null> {
    if (!token) return null;

    // Fast local memory lookup fallback
    const stored = getStored<CateringRequest>(LOCAL_REQUESTS_KEY, []);
    const localMatch = stored.find(r => r.clientAccessToken === token);

    try {
      // 1. Try 'catering_requests'
      try {
        const q1 = query(collection(db, 'catering_requests'), where('clientAccessToken', '==', token));
        const snap1 = await getDocs(q1);
        if (!snap1.empty) {
          const d = snap1.docs[0];
          const data = d.data();
          return {
            ...data,
            id: data.id || d.id,
            createdAt: data.createdAt?.toDate ? data.createdAt.toDate().toISOString() : data.createdAt || new Date().toISOString(),
            updatedAt: data.updatedAt?.toDate ? data.updatedAt.toDate().toISOString() : data.updatedAt || new Date().toISOString(),
          } as CateringRequest;
        }
      } catch (e) {
        console.warn('Querying catering_requests by token warning:', e);
      }

      // 2. Try 'cateringRequests'
      try {
        const q2 = query(collection(db, REQUESTS_COLLECTION), where('clientAccessToken', '==', token));
        const snap2 = await getDocs(q2);
        if (!snap2.empty) {
          const d = snap2.docs[0];
          const data = d.data();
          return {
            ...data,
            id: d.id,
            createdAt: data.createdAt?.toDate ? data.createdAt.toDate().toISOString() : data.createdAt || new Date().toISOString(),
            updatedAt: data.updatedAt?.toDate ? data.updatedAt.toDate().toISOString() : data.updatedAt || new Date().toISOString(),
          } as CateringRequest;
        }
      } catch (e) {
        console.warn('Querying cateringRequests by token warning:', e);
      }

      return localMatch || null;
    } catch (err) {
      console.warn('Firestore get by token failed, returning local match:', err);
      return localMatch || null;
    }
  },

  async getRequestsByEmail(email: string): Promise<CateringRequest[]> {
    if (!email || typeof email !== 'string' || !email.trim()) {
      return [];
    }
    const cleanEmail = email.trim().toLowerCase();
    const all = await this.getAllRequests();
    return all.filter(r => r.clientEmail?.toLowerCase().trim() === cleanEmail);
  },

  /**
   * Permanently deletes a Catering RFP and its associated bids, dispatches, and sub-documents
   */
  async deleteCateringRequest(requestId: string): Promise<void> {
    if (!requestId) return;

    // 1. Purge from local caches
    const localRequests = getStored<CateringRequest>(LOCAL_REQUESTS_KEY, []);
    saveStored(LOCAL_REQUESTS_KEY, localRequests.filter(r => r.id !== requestId));

    const localBids = getStored<CateringBid>(LOCAL_BIDS_KEY, []);
    saveStored(LOCAL_BIDS_KEY, localBids.filter(b => b.requestId !== requestId));

    const localDispatches = getStored<CateringDispatch>(LOCAL_DISPATCHES_KEY, []);
    saveStored(LOCAL_DISPATCHES_KEY, localDispatches.filter(d => d.requestId !== requestId));

    const localMessages = getStored<any>(LOCAL_MESSAGES_KEY, []);
    saveStored(LOCAL_MESSAGES_KEY, localMessages.filter(m => m.requestId !== requestId));

    // 2. Delete from Firestore collections
    try {
      // Primary catering_requests collection by doc ID
      await deleteDoc(doc(db, 'catering_requests', requestId)).catch(() => {});

      // Query catering_requests where data.id == requestId (catches auto-generated doc IDs)
      try {
        const q1 = query(collection(db, 'catering_requests'), where('id', '==', requestId));
        const snap1 = await getDocs(q1);
        for (const docItem of snap1.docs) {
          await deleteDoc(doc(db, 'catering_requests', docItem.id)).catch(() => {});
        }
      } catch (e) {
        // ignore
      }

      // Secondary cateringRequests collection by doc ID
      await deleteDoc(doc(db, REQUESTS_COLLECTION, requestId)).catch(() => {});

      // Query cateringRequests where data.id == requestId
      try {
        const q2 = query(collection(db, REQUESTS_COLLECTION), where('id', '==', requestId));
        const snap2 = await getDocs(q2);
        for (const docItem of snap2.docs) {
          await deleteDoc(doc(db, REQUESTS_COLLECTION, docItem.id)).catch(() => {});
        }
      } catch (e) {
        // ignore
      }

      // Delete associated bids
      try {
        const bidsQuery = query(collection(db, BIDS_COLLECTION), where('requestId', '==', requestId));
        const bidsSnap = await getDocs(bidsQuery);
        if (!bidsSnap.empty) {
          for (const bidDoc of bidsSnap.docs) {
            await deleteDoc(doc(db, BIDS_COLLECTION, bidDoc.id)).catch(() => {});
          }
        }
      } catch (e) {
        // ignore sub-delete warnings
      }

      // Delete associated dispatches
      try {
        const dispatchesQuery = query(collection(db, DISPATCHES_COLLECTION), where('requestId', '==', requestId));
        const dispatchesSnap = await getDocs(dispatchesQuery);
        if (!dispatchesSnap.empty) {
          for (const dispatchDoc of dispatchesSnap.docs) {
            await deleteDoc(doc(db, DISPATCHES_COLLECTION, dispatchDoc.id)).catch(() => {});
          }
        }
      } catch (e) {
        // ignore sub-delete warnings
      }

      // Delete associated change orders
      try {
        const coQuery = query(collection(db, CHANGE_ORDERS_COLLECTION), where('requestId', '==', requestId));
        const coSnap = await getDocs(coQuery);
        if (!coSnap.empty) {
          for (const coDoc of coSnap.docs) {
            await deleteDoc(doc(db, CHANGE_ORDERS_COLLECTION, coDoc.id)).catch(() => {});
          }
        }
      } catch (e) {
        // ignore sub-delete warnings
      }

      // Delete associated invoices
      try {
        const invQuery = query(collection(db, INVOICES_COLLECTION), where('requestId', '==', requestId));
        const invSnap = await getDocs(invQuery);
        if (!invSnap.empty) {
          for (const invDoc of invSnap.docs) {
            await deleteDoc(doc(db, INVOICES_COLLECTION, invDoc.id)).catch(() => {});
          }
        }
      } catch (e) {
        // ignore
      }
    } catch (err) {
      console.warn('Firestore deleteCateringRequest warning:', err);
      handleFirestoreError(err, 'delete', `catering_requests/${requestId}`);
    }
  },

  // -------------------------------------------------------------
  // VENDOR DECLINE & HIDE ACTIONS (Truck Owner)
  // -------------------------------------------------------------

  async declineRequestForTruck(requestId: string, truckId: string, truckName?: string, reason?: string): Promise<void> {
    try {
      const existingReq = await this.getRequestById(requestId);
      if (!existingReq) return;

      const currentDeclinedIds = new Set(existingReq.declinedTruckIds || []);
      currentDeclinedIds.add(truckId);

      const currentDeclinedTrucks = existingReq.declinedTrucks || [];
      const updatedDeclinedTrucks = [
        ...currentDeclinedTrucks.filter(t => t.truckId !== truckId),
        {
          truckId,
          truckName: truckName || 'Food Truck',
          declinedAt: new Date().toISOString(),
          reason: reason || 'Vendor opted out / declined'
        }
      ];

      const updatePayload = sanitizeForFirestore({
        declinedTruckIds: Array.from(currentDeclinedIds),
        declinedTrucks: updatedDeclinedTrucks,
        updatedAt: new Date().toISOString()
      });

      const docRef1 = doc(db, 'catering_requests', requestId);
      await updateDoc(docRef1, updatePayload).catch(() => {});

      const docRef2 = doc(db, REQUESTS_COLLECTION, requestId);
      await updateDoc(docRef2, updatePayload).catch(() => {});

      try {
        const dispatchesQuery = query(
          collection(db, DISPATCHES_COLLECTION),
          where('requestId', '==', requestId),
          where('truckId', '==', truckId)
        );
        const snap = await getDocs(dispatchesQuery);
        if (!snap.empty) {
          for (const dDoc of snap.docs) {
            await updateDoc(doc(db, DISPATCHES_COLLECTION, dDoc.id), {
              status: 'declined',
              declineReason: reason || 'Vendor declined',
              updatedAt: new Date().toISOString()
            });
          }
        } else {
          await addDoc(collection(db, DISPATCHES_COLLECTION), sanitizeForFirestore({
            requestId,
            truckId,
            status: 'declined',
            declineReason: reason || 'Vendor declined',
            dispatchedAt: new Date().toISOString(),
            updatedAt: new Date().toISOString()
          }));
        }
      } catch (e) {
        console.warn('Dispatch update on decline warning:', e);
      }
    } catch (err) {
      console.error(`declineRequestForTruck failed for req ${requestId}, truck ${truckId}:`, err);
      handleFirestoreError(err, 'declineRequestForTruck', `catering_requests/${requestId}`);
    }
  },

  async hideRequestForTruck(requestId: string, truckId: string): Promise<void> {
    try {
      const existingReq = await this.getRequestById(requestId);
      if (!existingReq) return;

      const currentHiddenIds = new Set(existingReq.hiddenTruckIds || []);
      currentHiddenIds.add(truckId);

      const updatePayload = sanitizeForFirestore({
        hiddenTruckIds: Array.from(currentHiddenIds),
        updatedAt: new Date().toISOString()
      });

      const docRef1 = doc(db, 'catering_requests', requestId);
      await updateDoc(docRef1, updatePayload).catch(() => {});

      const docRef2 = doc(db, REQUESTS_COLLECTION, requestId);
      await updateDoc(docRef2, updatePayload).catch(() => {});
    } catch (err) {
      console.error(`hideRequestForTruck failed for req ${requestId}, truck ${truckId}:`, err);
      handleFirestoreError(err, 'hideRequestForTruck', `catering_requests/${requestId}`);
    }
  },

  async reopenRequestForTruck(requestId: string, truckId: string): Promise<void> {
    try {
      const existingReq = await this.getRequestById(requestId);
      if (!existingReq) return;

      const currentDeclinedIds = (existingReq.declinedTruckIds || []).filter(id => id !== truckId);
      const currentHiddenIds = (existingReq.hiddenTruckIds || []).filter(id => id !== truckId);
      const currentDeclinedTrucks = (existingReq.declinedTrucks || []).filter(t => t.truckId !== truckId);

      const updatePayload = sanitizeForFirestore({
        declinedTruckIds: currentDeclinedIds,
        hiddenTruckIds: currentHiddenIds,
        declinedTrucks: currentDeclinedTrucks,
        updatedAt: new Date().toISOString()
      });

      const docRef1 = doc(db, 'catering_requests', requestId);
      await updateDoc(docRef1, updatePayload).catch(() => {});

      const docRef2 = doc(db, REQUESTS_COLLECTION, requestId);
      await updateDoc(docRef2, updatePayload).catch(() => {});
    } catch (err) {
      console.error(`reopenRequestForTruck failed for req ${requestId}, truck ${truckId}:`, err);
      handleFirestoreError(err, 'reopenRequestForTruck', `catering_requests/${requestId}`);
    }
  },

  // -------------------------------------------------------------
  // 2. DISPATCH ACTIONS (Admin)
  // -------------------------------------------------------------

  async getAllDispatches(): Promise<CateringDispatch[]> {
    const local = getStored<CateringDispatch>(LOCAL_DISPATCHES_KEY, SEED_DISPATCHES);
    try {
      const q = collection(db, DISPATCHES_COLLECTION);
      const snapshot = await getDocs(q);
      if (!snapshot.empty) {
        const firestoreList = snapshot.docs.map(d => {
          const data = d.data();
          return {
            ...data,
            id: d.id,
            dispatchedAt: data.dispatchedAt?.toDate ? data.dispatchedAt.toDate().toISOString() : data.dispatchedAt || new Date().toISOString(),
          } as CateringDispatch;
        });

        const map = new Map<string, CateringDispatch>();
        local.forEach(d => map.set(d.id, d));
        firestoreList.forEach(d => map.set(d.id, d));
        const merged = Array.from(map.values());
        saveStored(LOCAL_DISPATCHES_KEY, merged);
        return merged;
      }
    } catch (err) {
      console.warn('Firestore get dispatches failed:', err);
    }
    return local;
  },

  async getAutoDispatchConfig(): Promise<{ autoDispatchEnabled: boolean; excludeGhostTrucks: boolean }> {
    // 1. Primary doc ('platform_settings/catering_dispatch') is public-readable in firestore.rules so guests & foodies can read Auto-Dispatch status
    try {
      const publicSnap = await getDoc(doc(db, 'platform_settings', 'catering_dispatch'));
      if (publicSnap.exists()) {
        const data = publicSnap.data();
        return {
          autoDispatchEnabled: Boolean(data.autoDispatchEnabled),
          excludeGhostTrucks: data.excludeGhostTrucks !== false
        };
      }
    } catch (err) {
      console.warn('Could not read platform_settings/catering_dispatch:', err);
    }

    // 2. Legacy fallback ('platform_settings/catering_dispatch_config') for admins/vendors, auto-backfilling 'catering_dispatch' if Super Admin
    try {
      const legacySnap = await getDoc(doc(db, 'platform_settings', 'catering_dispatch_config'));
      if (legacySnap.exists()) {
        const data = legacySnap.data();
        const resolved = {
          autoDispatchEnabled: Boolean(data.autoDispatchEnabled),
          excludeGhostTrucks: data.excludeGhostTrucks !== false
        };
        if (auth?.currentUser?.email?.toLowerCase() === 'gourminis@gmail.com') {
          setDoc(
            doc(db, 'platform_settings', 'catering_dispatch'),
            {
              ...resolved,
              updatedAt: new Date().toISOString()
            },
            { merge: true }
          ).catch(() => {});
        }
        return resolved;
      }
    } catch {
      // Expected for anonymous guests if legacy doc hasn't been synced yet
    }
    return { autoDispatchEnabled: false, excludeGhostTrucks: true };
  },

  async setAutoDispatchConfig(autoDispatchEnabled: boolean): Promise<void> {
    const payload = {
      autoDispatchEnabled,
      excludeGhostTrucks: true,
      updatedAt: new Date().toISOString()
    };
    await Promise.all([
      setDoc(doc(db, 'platform_settings', 'catering_dispatch'), payload, { merge: true }),
      setDoc(doc(db, 'platform_settings', 'catering_dispatch_config'), payload, { merge: true }).catch(() => {})
    ]);
  },

  async getDispatchesForTruck(truckId: string): Promise<CateringDispatch[]> {
    const allDispatches = await this.getAllDispatches();
    return allDispatches.filter(d => d.truckId === truckId || (d as any).targetTruckIds?.includes(truckId));
  },

  async dispatchRequest(
    requestId: string,
    targetTrucks: Array<{ id: string; name: string; isGhostTruck?: boolean; isGhost?: boolean; claimStatus?: string }>,
    isBroadcastAll: boolean = false
  ): Promise<{ success: boolean; dispatchedCount: number }> {
    const allRequests = await this.getAllRequests();
    const reqIndex = allRequests.findIndex(r => r.id === requestId);
    if (reqIndex === -1) throw new Error('Catering request not found');

    // Always exclude ghost trucks when broadcasting or dispatching
    const cleanTargetTrucks = targetTrucks.filter(
      (t) => !t.isGhostTruck && !t.isGhost && t.claimStatus !== 'unclaimed_ghost'
    );

    const existingReq = allRequests[reqIndex] as any;
    const mergedTruckIds = Array.from(
      new Set([...(existingReq.dispatchedTruckIds || []), ...cleanTargetTrucks.map(t => t.id)])
    );
    const mergedTruckNames = Array.from(
      new Set([...(existingReq.dispatchedTruckNames || []), ...cleanTargetTrucks.map(t => t.name)])
    );

    const updatedRequest: CateringRequest = {
      ...allRequests[reqIndex],
      status: 'BIDDING_OPEN',
      targetTruckCount: mergedTruckIds.length,
      ...( {
        dispatchedTruckIds: mergedTruckIds,
        dispatchedTruckNames: mergedTruckNames,
        isBroadcastAll: isBroadcastAll || Boolean(existingReq.isBroadcastAll),
        dispatchedAt: new Date().toISOString(),
      } as any ),
      updatedAt: new Date().toISOString(),
    };

    allRequests[reqIndex] = updatedRequest;
    saveStored(LOCAL_REQUESTS_KEY, allRequests);

    // Create dispatch records
    const dispatches = getStored<CateringDispatch>(LOCAL_DISPATCHES_KEY, SEED_DISPATCHES);
    const newDispatches: CateringDispatch[] = cleanTargetTrucks.map(t => ({
      id: `disp-${requestId.slice(-6)}-${t.id}`,
      requestId,
      truckId: t.id,
      truckName: t.name,
      dispatchedAt: new Date().toISOString(),
    }));

    const map = new Map<string, CateringDispatch>();
    dispatches.forEach(d => map.set(d.id, d));
    newDispatches.forEach(d => map.set(d.id, d));
    const combinedDispatches = Array.from(map.values());
    saveStored(LOCAL_DISPATCHES_KEY, combinedDispatches);

    const firestorePayload = sanitizeForFirestore({
      status: 'BIDDING_OPEN',
      targetTruckCount: mergedTruckIds.length,
      dispatchedTruckIds: mergedTruckIds,
      dispatchedTruckNames: mergedTruckNames,
      isBroadcastAll: isBroadcastAll || Boolean(existingReq.isBroadcastAll),
      dispatchedAt: new Date().toISOString(),
      updatedAt: serverTimestamp(),
    });

    // Write to BOTH catering_requests and cateringRequests in Firestore
    try {
      await setDoc(doc(db, 'catering_requests', requestId), firestorePayload, { merge: true }).catch(() => {});
      await setDoc(doc(db, REQUESTS_COLLECTION, requestId), firestorePayload, { merge: true }).catch(() => {});

      for (const d of newDispatches) {
        const dRef = doc(db, DISPATCHES_COLLECTION, d.id);
        await setDoc(dRef, {
          id: d.id,
          requestId: d.requestId,
          truckId: d.truckId,
          truckName: d.truckName,
          targetTruckIds: [d.truckId],
          isBroadcastAll,
          status: 'ACTIVE',
          dispatchedAt: serverTimestamp(),
          createdAt: serverTimestamp(),
        }).catch((err) => {
          console.warn('Dispatch item write skipped:', err);
        });
      }
    } catch (err) {
      console.warn('Firestore dispatch write error:', err);
    }

    // Trigger NEW_DISPATCH notification for each target truck owner
    for (const t of cleanTargetTrucks) {
      ownerNotificationService.triggerNotification({
        truckId: t.id,
        truckName: t.name,
        type: 'NEW_DISPATCH',
        title: '🎯 New Catering RFP Dispatched',
        message: `You've received a new catering request for ${allRequests[reqIndex].eventType || 'Catering Event'} (${allRequests[reqIndex].headcount} guests, Budget: $${allRequests[reqIndex].budgetAmount}). Submit your proposal!`,
        requestId,
        eventDetails: {
          eventType: allRequests[reqIndex].eventType,
          eventDate: allRequests[reqIndex].serviceStartTime?.split('T')[0],
          clientName: allRequests[reqIndex].clientName,
          headcount: allRequests[reqIndex].headcount,
          amount: allRequests[reqIndex].budgetAmount
        }
      }).catch(err => console.warn('Dispatch notification trigger error:', err));
    }

    return { success: true, dispatchedCount: newDispatches.length };
  },

  async revokeTruckDispatch(requestId: string, truckId: string): Promise<void> {
    const existingReq = await this.getRequestById(requestId);
    if (!existingReq) return;

    const currentIds: string[] = (existingReq as any).dispatchedTruckIds || [];
    const updatedIds = currentIds.filter((id) => id !== truckId);
    const nextStatus = updatedIds.length === 0 && existingReq.status === 'BIDDING_OPEN' ? 'PENDING' : existingReq.status;

    const payload = sanitizeForFirestore({
      dispatchedTruckIds: updatedIds,
      targetTruckCount: updatedIds.length,
      isBroadcastAll: false,
      status: nextStatus,
      updatedAt: serverTimestamp()
    });

    await setDoc(doc(db, 'catering_requests', requestId), payload, { merge: true }).catch(() => {});
    await setDoc(doc(db, REQUESTS_COLLECTION, requestId), payload, { merge: true }).catch(() => {});

    const dispId = `disp-${requestId.slice(-6)}-${truckId}`;
    await deleteDoc(doc(db, DISPATCHES_COLLECTION, dispId)).catch(() => {});
  },

  /**
   * Cancels/withdraws a food truck's event bid and removes the RFP from that food truck owner's RFP pipeline.
   */
  async cancelEventBidForTruck(requestId: string, truckId: string, bidId?: string): Promise<void> {
    if (!requestId || !truckId) return;
    const nowIso = new Date().toISOString();

    // 1. Remove or mark WITHDRAWN any matching bid in local storage and Firestore
    const allBids = getStored<CateringBid>(LOCAL_BIDS_KEY, SEED_BIDS);
    const matchingBids = allBids.filter(
      b => (bidId && b.id === bidId) || (b.requestId === requestId && b.truckId === truckId)
    );
    const remainingBids = allBids.filter(
      b => !((bidId && b.id === bidId) || (b.requestId === requestId && b.truckId === truckId))
    );
    saveStored(LOCAL_BIDS_KEY, remainingBids);

    for (const mb of matchingBids) {
      await deleteDoc(doc(db, BIDS_COLLECTION, mb.id)).catch(async () => {
        await setDoc(
          doc(db, BIDS_COLLECTION, mb.id),
          { status: 'WITHDRAWN', updatedAt: serverTimestamp() },
          { merge: true }
        ).catch(() => {});
      });
    }

    // 2. Remove dispatch records for this truck + request from local storage and Firestore
    const localDispatches = getStored<CateringDispatch>(LOCAL_DISPATCHES_KEY, SEED_DISPATCHES);
    const matchingDispatches = localDispatches.filter(
      d => d.requestId === requestId && d.truckId === truckId
    );
    const remainingDispatches = localDispatches.filter(
      d => !(d.requestId === requestId && d.truckId === truckId)
    );
    saveStored(LOCAL_DISPATCHES_KEY, remainingDispatches);

    const dispId = `disp-${requestId.slice(-6)}-${truckId}`;
    await deleteDoc(doc(db, DISPATCHES_COLLECTION, dispId)).catch(() => {});
    for (const md of matchingDispatches) {
      await deleteDoc(doc(db, DISPATCHES_COLLECTION, md.id)).catch(() => {});
    }

    // 3. Remove truck from request's dispatched/exclusive lists and record in withdrawnTruckIds
    const localRequests = getStored<CateringRequest>(LOCAL_REQUESTS_KEY, SEED_REQUESTS);
    const existingReq = localRequests.find(r => r.id === requestId) || (await this.getRequestById(requestId));

    if (existingReq) {
      const reqAny = existingReq as any;
      const currentDispatched: string[] = Array.isArray(reqAny.dispatchedTruckIds) ? reqAny.dispatchedTruckIds : [];
      const updatedDispatched = currentDispatched.filter(id => id !== truckId);
      const currentWithdrawn: string[] = Array.isArray(reqAny.withdrawnTruckIds) ? reqAny.withdrawnTruckIds : [];
      const updatedWithdrawn = Array.from(new Set([...currentWithdrawn, truckId]));
      const activeSubmittedBidsCount = remainingBids.filter(
        b => b.requestId === requestId && b.status !== 'DRAFT' && b.status !== 'WITHDRAWN'
      ).length;

      const updatedReq: any = {
        ...existingReq,
        dispatchedTruckIds: updatedDispatched,
        withdrawnTruckIds: updatedWithdrawn,
        bidsCount: activeSubmittedBidsCount,
        ...(reqAny.exclusiveTruckId === truckId ? { exclusiveTruckId: null } : {}),
        ...(reqAny.targetTruckId === truckId ? { targetTruckId: null } : {}),
        updatedAt: nowIso,
      };

      const nextRequests = localRequests.some(r => r.id === requestId)
        ? localRequests.map(r => (r.id === requestId ? updatedReq : r))
        : [updatedReq, ...localRequests];
      saveStored(LOCAL_REQUESTS_KEY, nextRequests);

      const firestorePayload = sanitizeForFirestore({
        dispatchedTruckIds: updatedDispatched,
        withdrawnTruckIds: updatedWithdrawn,
        bidsCount: activeSubmittedBidsCount,
        ...(reqAny.exclusiveTruckId === truckId ? { exclusiveTruckId: null } : {}),
        ...(reqAny.targetTruckId === truckId ? { targetTruckId: null } : {}),
        updatedAt: serverTimestamp(),
      });

      await setDoc(doc(db, 'catering_requests', requestId), firestorePayload, { merge: true }).catch(() => {});
      await setDoc(doc(db, REQUESTS_COLLECTION, requestId), firestorePayload, { merge: true }).catch(() => {});
    }

    // 4. Clean up any calendar booking schedule entry
    await this.removeCateringEventFromBookingSchedule(requestId, truckId);
  },

  // -------------------------------------------------------------
  // 3. BIDDING ACTIONS (Vendor Food Trucks)
  // -------------------------------------------------------------

  async getAllBids(): Promise<CateringBid[]> {
    const local = getStored<CateringBid>(LOCAL_BIDS_KEY, SEED_BIDS);
    try {
      const q = collection(db, BIDS_COLLECTION);
      const snapshot = await getDocs(q);
      if (!snapshot.empty) {
        const firestoreList = snapshot.docs.map(d => {
          const data = d.data();
          return {
            ...data,
            id: d.id,
            createdAt: data.createdAt?.toDate ? data.createdAt.toDate().toISOString() : data.createdAt || new Date().toISOString(),
            updatedAt: data.updatedAt?.toDate ? data.updatedAt.toDate().toISOString() : data.updatedAt || new Date().toISOString(),
          } as CateringBid;
        });

        // Merge local and firestore bids, prioritizing firestore while preserving local-only ones
        const map = new Map<string, CateringBid>();
        local.forEach(b => map.set(b.id, b));
        firestoreList.forEach(b => map.set(b.id, b));
        const merged = Array.from(map.values()).sort((a, b) => 
          new Date(b.createdAt || 0).getTime() - new Date(a.createdAt || 0).getTime()
        );
        saveStored(LOCAL_BIDS_KEY, merged);
        return merged;
      }
    } catch (err) {
      console.warn('Firestore get all bids failed, returning local cache:', err);
    }
    return local;
  },

  async getBidsForRequest(requestId: string): Promise<CateringBid[]> {
    const local = getStored<CateringBid>(LOCAL_BIDS_KEY, SEED_BIDS);
    let firestoreList: CateringBid[] = [];

    try {
      const q = query(collection(db, BIDS_COLLECTION), where('requestId', '==', requestId));
      const snapshot = await getDocs(q);
      if (!snapshot.empty) {
        firestoreList = snapshot.docs.map(d => {
          const data = d.data();
          return {
            ...data,
            id: d.id,
            createdAt: data.createdAt?.toDate ? data.createdAt.toDate().toISOString() : data.createdAt || new Date().toISOString(),
            updatedAt: data.updatedAt?.toDate ? data.updatedAt.toDate().toISOString() : data.updatedAt || new Date().toISOString(),
          } as CateringBid;
        });
      }
    } catch (err) {
      console.warn(`Firestore get bids for ${requestId} failed:`, err);
    }

    // Merge Firestore bids with local cache bids for this request
    const map = new Map<string, CateringBid>();
    local.filter(b => b.requestId === requestId).forEach(b => map.set(b.id, b));
    firestoreList.forEach(b => map.set(b.id, b));

    const mergedForReq = Array.from(map.values()).sort((a, b) => 
      new Date(b.createdAt || 0).getTime() - new Date(a.createdAt || 0).getTime()
    );

    // Update global local bids cache
    const otherBids = local.filter(b => b.requestId !== requestId);
    saveStored(LOCAL_BIDS_KEY, [...otherBids, ...mergedForReq]);

    return mergedForReq;
  },

  // Real-time listener for incoming bids on a client portal
  subscribeToBidsForRequest(requestId: string, callback: (bids: CateringBid[]) => void): Unsubscribe {
    // Initial emit from cache
    const cached = getStored<CateringBid>(LOCAL_BIDS_KEY, SEED_BIDS).filter(b => b.requestId === requestId);
    callback(cached);

    try {
      const q = query(collection(db, BIDS_COLLECTION), where('requestId', '==', requestId));
      return onSnapshot(q, (snapshot) => {
        const firestoreList = snapshot.docs.map(d => {
          const data = d.data();
          return {
            ...data,
            id: d.id,
            createdAt: data.createdAt?.toDate ? data.createdAt.toDate().toISOString() : data.createdAt || new Date().toISOString(),
            updatedAt: data.updatedAt?.toDate ? data.updatedAt.toDate().toISOString() : data.updatedAt || new Date().toISOString(),
          } as CateringBid;
        });

        const local = getStored<CateringBid>(LOCAL_BIDS_KEY, SEED_BIDS);
        const map = new Map<string, CateringBid>();
        local.filter(b => b.requestId === requestId).forEach(b => map.set(b.id, b));
        firestoreList.forEach(b => map.set(b.id, b));

        const mergedForReq = Array.from(map.values()).sort((a, b) => 
          new Date(b.createdAt || 0).getTime() - new Date(a.createdAt || 0).getTime()
        );

        const otherBids = local.filter(b => b.requestId !== requestId);
        saveStored(LOCAL_BIDS_KEY, [...otherBids, ...mergedForReq]);

        callback(mergedForReq);
      }, (err) => {
        console.warn('Firestore onSnapshot bids listener warning:', err);
        callback(cached);
      });
    } catch (err) {
      console.warn('Firestore onSnapshot failed to initialize:', err);
      return () => {};
    }
  },

  async getDispatchedRequestsForTruck(
    truckId: string,
    fleetTruckIds?: string[]
  ): Promise<{ 
    request: CateringRequest; 
    dispatch?: CateringDispatch; 
    existingBid?: CateringBid;
    fleetBids?: CateringBid[];
    matchedTruckIds: string[];
    isDirectForTruck: boolean;
    stateByTruckId: Record<string, {
      existingBid?: CateringBid;
      computedState: 'NEEDS_ATTENTION' | 'DRAFT' | 'SUBMITTED' | 'AWARDED' | 'LOST' | 'CLOSED';
    }>;
    computedState: 'NEEDS_ATTENTION' | 'DRAFT' | 'SUBMITTED' | 'AWARDED' | 'LOST' | 'CLOSED';
  }[]> {
    const managedTruckIds = Array.from(new Set([truckId, ...(fleetTruckIds || [])].filter(Boolean)));

    const fetchScopedBids = async (): Promise<CateringBid[]> => {
      try {
        const snap = await getDocs(collection(db, BIDS_COLLECTION));
        if (!snap.empty) {
          const list = snap.docs.map(d => {
            const data = d.data();
            return {
              ...data,
              id: d.id,
              createdAt: data.createdAt?.toDate ? data.createdAt.toDate().toISOString() : data.createdAt || new Date().toISOString(),
              updatedAt: data.updatedAt?.toDate ? data.updatedAt.toDate().toISOString() : data.updatedAt || new Date().toISOString(),
            } as CateringBid;
          });
          saveStored(LOCAL_BIDS_KEY, list);
          return list;
        }
      } catch {
        // Non-SuperAdmin vendors query bids scoped to their owned trucks
        try {
          const bidMap = new Map<string, CateringBid>();
          for (const tid of managedTruckIds) {
            const qBids = query(collection(db, BIDS_COLLECTION), where('truckId', '==', tid));
            const snap = await getDocs(qBids);
            snap.docs.forEach(d => {
              const data = d.data();
              bidMap.set(d.id, {
                ...data,
                id: d.id,
                createdAt: data.createdAt?.toDate ? data.createdAt.toDate().toISOString() : data.createdAt || new Date().toISOString(),
                updatedAt: data.updatedAt?.toDate ? data.updatedAt.toDate().toISOString() : data.updatedAt || new Date().toISOString(),
              } as CateringBid);
            });
          }
          if (bidMap.size > 0) {
            return Array.from(bidMap.values());
          }
        } catch (scopedErr) {
          console.warn('Truck-scoped bids query fallback failed:', scopedErr);
        }
      }
      return this.getAllBids();
    };

    const [allRequests, dispatches, bids] = await Promise.all([
      this.getAllRequests(),
      this.getAllDispatches(),
      fetchScopedBids(),
    ]);

    const results: { 
      request: CateringRequest; 
      dispatch?: CateringDispatch; 
      existingBid?: CateringBid;
      fleetBids?: CateringBid[];
      matchedTruckIds: string[];
      isDirectForTruck: boolean;
      stateByTruckId: Record<string, {
        existingBid?: CateringBid;
        computedState: 'NEEDS_ATTENTION' | 'DRAFT' | 'SUBMITTED' | 'AWARDED' | 'LOST' | 'CLOSED';
      }>;
      computedState: 'NEEDS_ATTENTION' | 'DRAFT' | 'SUBMITTED' | 'AWARDED' | 'LOST' | 'CLOSED';
    }[] = [];

    for (const req of allRequests) {
      const reqAny = req as any;
      // Strict guard: Never show RFPs that are still PENDING triage or cancelled BEFORE being dispatched
      if (
        req.status === 'PENDING' ||
        reqAny.isDispatchedBeforeCancellation === false
      ) {
        continue;
      }

      const reqDispatches = dispatches.filter(d => d.requestId === req.id);
      const reqAllBids = bids.filter(b => b.requestId === req.id);
      const anyAwardedBidOnReq = reqAllBids.find(b => isBidAcceptedOrAwarded(b.status));
      const reqStatusUpper = String(req.status || '').toUpperCase();

      // Check event date flow for status calculation
      const eventTime = req.serviceStartTime ? new Date(req.serviceStartTime).getTime() : 0;
      const isPastDate = eventTime > 0 && eventTime < Date.now();

      const matchedTruckIds: string[] = [];
      const stateByTruckId: Record<string, {
        existingBid?: CateringBid;
        computedState: 'NEEDS_ATTENTION' | 'DRAFT' | 'SUBMITTED' | 'AWARDED' | 'LOST' | 'CLOSED';
      }> = {};

      for (const tid of managedTruckIds) {
        const rawBidForTid = reqAllBids.find(b => b.truckId === tid);
        const isWithdrawnByTid =
          (Array.isArray(reqAny.withdrawnTruckIds) && reqAny.withdrawnTruckIds.includes(tid)) ||
          rawBidForTid?.status === 'WITHDRAWN';
        if (isWithdrawnByTid) continue;

        const bidForTid = rawBidForTid && rawBidForTid.status !== 'WITHDRAWN' ? rawBidForTid : undefined;
        const dispatchForTid = reqDispatches.find(
          d =>
            d.truckId === tid ||
            (Array.isArray((d as any).targetTruckIds) && (d as any).targetTruckIds.includes(tid))
        );
        const explicitlyTargetsTid =
          (Array.isArray(reqAny.dispatchedTruckIds) && reqAny.dispatchedTruckIds.includes(tid)) ||
          (Array.isArray(reqAny.assignedTruckIds) && reqAny.assignedTruckIds.includes(tid)) ||
          (Array.isArray(reqAny.assigned_vendor_ids) && reqAny.assigned_vendor_ids.includes(tid)) ||
          (Array.isArray(reqAny.selectedTruckIds) && reqAny.selectedTruckIds.includes(tid)) ||
          reqAny.exclusiveTruckId === tid ||
          reqAny.targetTruckId === tid ||
          reqAny.winningTruckId === tid;

        if (!dispatchForTid && !bidForTid && !explicitlyTargetsTid) continue;

        matchedTruckIds.push(tid);

        const wonByThisTruck =
          isBidAcceptedOrAwarded(bidForTid?.status) ||
          (reqAny.winningTruckId === tid &&
            (reqStatusUpper === 'AWARDED' || reqStatusUpper === 'CONFIRMED' || reqStatusUpper === 'SELECTED'));
        const wonByAnotherTruck =
          !wonByThisTruck &&
          (reqStatusUpper === 'AWARDED' ||
            reqStatusUpper === 'CONFIRMED' ||
            reqStatusUpper === 'SELECTED' ||
            (Boolean(req.awardedBidId) && req.awardedBidId !== bidForTid?.id) ||
            (anyAwardedBidOnReq != null && anyAwardedBidOnReq.truckId !== tid) ||
            (Boolean(reqAny.winningTruckId) && reqAny.winningTruckId !== tid));

        let computedStateForTid: 'NEEDS_ATTENTION' | 'DRAFT' | 'SUBMITTED' | 'AWARDED' | 'LOST' | 'CLOSED' = 'NEEDS_ATTENTION';
        const isCancelPendingStatus = reqStatusUpper === 'CANCELLATION_PENDING' || reqStatusUpper === 'CANCELLATION_REQUESTED';
        if (reqStatusUpper === 'CANCELLED' || reqStatusUpper === 'CANCELLED_WITH_FEE') {
          computedStateForTid = 'LOST';
        } else if (isCancelPendingStatus) {
          computedStateForTid = wonByThisTruck ? 'AWARDED' : bidForTid?.status === 'SUBMITTED' ? 'SUBMITTED' : 'NEEDS_ATTENTION';
        } else if (reqStatusUpper === 'CLOSED' || (isPastDate && !wonByThisTruck && reqStatusUpper !== 'AWARDED')) {
          computedStateForTid = 'CLOSED';
        } else if (wonByThisTruck) {
          computedStateForTid = 'AWARDED';
        } else if (wonByAnotherTruck) {
          computedStateForTid = 'LOST';
        } else if (bidForTid?.status === 'SUBMITTED') {
          computedStateForTid = 'SUBMITTED';
        } else if (bidForTid?.status === 'DRAFT') {
          computedStateForTid = 'DRAFT';
        } else {
          computedStateForTid = 'NEEDS_ATTENTION';
        }

        stateByTruckId[tid] = {
          existingBid: bidForTid,
          computedState: computedStateForTid,
        };
      }

      if (matchedTruckIds.length === 0) continue;

      const truckDispatch = reqDispatches.find(
        d => d.truckId === truckId || (Array.isArray((d as any).targetTruckIds) && (d as any).targetTruckIds.includes(truckId))
      );
      const anyFleetDispatch = reqDispatches.find(
        d =>
          managedTruckIds.includes(d.truckId) ||
          (Array.isArray((d as any).targetTruckIds) &&
            (d as any).targetTruckIds.some((tid: string) => managedTruckIds.includes(tid)))
      );
      const fleetBids = reqAllBids.filter(
        b => managedTruckIds.includes(b.truckId) && b.status !== 'WITHDRAWN'
      );

      const isDirectForTruck = matchedTruckIds.includes(truckId);
      const directState = stateByTruckId[truckId];
      const fallbackState = stateByTruckId[matchedTruckIds[0]];

      results.push({
        request: req,
        dispatch: truckDispatch || anyFleetDispatch,
        existingBid: directState?.existingBid,
        fleetBids,
        matchedTruckIds,
        isDirectForTruck,
        stateByTruckId,
        computedState: directState?.computedState || fallbackState?.computedState || 'NEEDS_ATTENTION',
      });
    }

    return results;
  },

  isBidImmutable(bid?: CateringBid | null, request?: CateringRequest | null): boolean {
    if (!bid) return false;
    if (isBidAcceptedOrAwarded(bid.status) || bid.status === 'REJECTED' || bid.status === 'WITHDRAWN') {
      return true;
    }
    if (request && (request.status === 'AWARDED' || request.status === 'CLOSED' || request.status === 'CANCELLED')) {
      return true;
    }
    return false;
  },

  async submitOrUpdateBid(
    bidPayload: Omit<CateringBid, 'id' | 'status' | 'createdAt' | 'updatedAt'> & { id?: string },
    isDraft: boolean = false
  ): Promise<string> {
    const existingBids = await this.getAllBids();
    const existing = existingBids.find(b => 
      (bidPayload.id && b.id === bidPayload.id) || 
      (b.requestId === bidPayload.requestId && b.truckId === bidPayload.truckId)
    );

    const id = existing?.id || bidPayload.id || `bid-${bidPayload.requestId.slice(-6)}-${bidPayload.truckId}`;
    const nowIso = new Date().toISOString();
    const status = isDraft ? 'DRAFT' : 'SUBMITTED';

    const newBid: CateringBid = {
      ...bidPayload,
      id,
      vendorOwnerId: bidPayload.vendorOwnerId || 'vendor-owner',
      vendorLogo: bidPayload.vendorLogo || 'https://images.unsplash.com/photo-1565299585323-38d6b0865b47?w=150&auto=format&fit=crop&q=80',
      status,
      createdAt: existing?.createdAt || nowIso,
      updatedAt: nowIso,
    };

    // Save to local cache immediately
    const map = new Map<string, CateringBid>();
    existingBids.forEach(b => map.set(b.id, b));
    map.set(id, newBid);
    const updatedBidsList = Array.from(map.values());
    saveStored(LOCAL_BIDS_KEY, updatedBidsList);

    // Update Request Bids Count & Status locally (only count SUBMITTED/SELECTED bids)
    const requests = await this.getAllRequests();
    const rIndex = requests.findIndex(r => r.id === bidPayload.requestId);
    const submittedCount = updatedBidsList.filter(b => b.requestId === bidPayload.requestId && b.status !== 'DRAFT').length;

    let targetRequest = rIndex >= 0 ? requests[rIndex] : null;
    if (targetRequest) {
      targetRequest.bidsCount = submittedCount;
      if (!isDraft && (targetRequest.status === 'PENDING' || targetRequest.status === 'DISPATCHED')) {
        targetRequest.status = 'BIDDING_OPEN';
      }
      targetRequest.updatedAt = nowIso;
      requests[rIndex] = targetRequest;
      saveStored(LOCAL_REQUESTS_KEY, requests);
    }

    // Persist to Firestore
    try {
      const docRef = doc(db, BIDS_COLLECTION, id);
      const isUpdate = !!existing;

      const firestorePayload: any = {
        id,
        requestId: newBid.requestId,
        truckId: newBid.truckId,
        truckName: newBid.truckName,
        totalBidAmount: Number(newBid.totalBidAmount) || 0,
        lineItems: newBid.lineItems.map(item => ({
          title: item.title,
          price: Number(item.price) || 0,
          quantity: item.quantity,
          unitPrice: item.unitPrice !== undefined ? Number(item.unitPrice) : Number(item.price) || 0,
          totalPrice: item.totalPrice,
          unitLabel: item.unitLabel || '',
          isUpgrade: Boolean(item.isUpgrade),
          category: item.category || 'entree',
          description: item.description || '',
        })),
        status,
        updatedAt: serverTimestamp(),
      };

      if (newBid.vendorOwnerId) firestorePayload.vendorOwnerId = newBid.vendorOwnerId;
      if (newBid.vendorCuisine) firestorePayload.vendorCuisine = newBid.vendorCuisine;
      if (newBid.vendorRating) firestorePayload.vendorRating = Number(newBid.vendorRating);
      if (newBid.vendorLogo) firestorePayload.vendorLogo = newBid.vendorLogo;
      if (newBid.perPersonRate) firestorePayload.perPersonRate = Number(newBid.perPersonRate);
      if (newBid.depositRequiredPct) firestorePayload.depositRequiredPct = Number(newBid.depositRequiredPct);
      if (newBid.servingsPerHourRate) firestorePayload.servingsPerHourRate = Number(newBid.servingsPerHourRate);
      if (newBid.proposalNotes) firestorePayload.proposalNotes = newBid.proposalNotes;
      if (newBid.dietaryAccommodations) firestorePayload.dietaryAccommodations = newBid.dietaryAccommodations;
      if (newBid.optionalAddOns) firestorePayload.optionalAddOns = newBid.optionalAddOns;
      if (newBid.packageOptions) firestorePayload.packageOptions = newBid.packageOptions;
      if (newBid.selectedPackageOptionId) firestorePayload.selectedPackageOptionId = newBid.selectedPackageOptionId;
      if (newBid.selectedPackageTierName) firestorePayload.selectedPackageTierName = newBid.selectedPackageTierName;
      if (newBid.selectedAddOnIds) firestorePayload.selectedAddOnIds = newBid.selectedAddOnIds;
      if (newBid.proposalType) firestorePayload.proposalType = newBid.proposalType;
      if (newBid.publicEventResponseMode) firestorePayload.publicEventResponseMode = newBid.publicEventResponseMode;
      if (newBid.minimumGuaranteeAmount !== undefined) {
        firestorePayload.minimumGuaranteeAmount = Number(newBid.minimumGuaranteeAmount) || 0;
      }
      if (newBid.depositHoldAmount !== undefined) {
        firestorePayload.depositHoldAmount = Number(newBid.depositHoldAmount) || 0;
      }
      if (newBid.guaranteeTerms) firestorePayload.guaranteeTerms = String(newBid.guaranteeTerms).slice(0, 2000);

      const sanitizedBidPayload = sanitizeForFirestore(firestorePayload);

      if (!isUpdate) {
        sanitizedBidPayload.createdAt = serverTimestamp();
        await setDoc(docRef, sanitizedBidPayload);
      } else {
        await updateDoc(docRef, sanitizedBidPayload).catch(async () => {
          sanitizedBidPayload.createdAt = serverTimestamp();
          await setDoc(docRef, sanitizedBidPayload);
        });
      }

      if (targetRequest && !isDraft) {
        const reqRef = doc(db, REQUESTS_COLLECTION, bidPayload.requestId);
        await setDoc(reqRef, sanitizeForFirestore({
          ...targetRequest,
          bidsCount: submittedCount,
          status: 'BIDDING_OPEN',
          updatedAt: serverTimestamp(),
        }), { merge: true });
      }

      // Ensure draft or submitted bids are never committed to the confirmed schedule
      await this.removeCateringEventFromBookingSchedule(newBid.requestId, newBid.truckId);

      // Dispatch global notification & outbound Email/SMS to client/event host
      if (!isDraft) {
        const isPublicApplyFree =
          newBid.proposalType === 'PUBLIC_EVENT' && newBid.publicEventResponseMode === 'APPLY_TO_ATTEND';
        const isPublicGuarantee =
          newBid.proposalType === 'PUBLIC_EVENT' && newBid.publicEventResponseMode === 'MINIMUM_GUARANTEE';
        const summaryLabel = isPublicApplyFree
          ? 'Applied to Attend ($0 No Host Cost — Walk-Up Sales)'
          : isPublicGuarantee
          ? `$${Number(newBid.minimumGuaranteeAmount ?? newBid.totalBidAmount ?? 0).toLocaleString()} Minimum Sales Guarantee`
          : `$${Number(newBid.totalBidAmount || 0).toLocaleString()} proposal`;

        notificationService.createNotification({
          recipientId: targetRequest?.clientEmail || bidPayload.requestId,
          recipientRole: 'client',
          type: 'new_bid',
          title: isPublicApplyFree
            ? `${newBid.truckName} Applied to Attend Your Event`
            : `New Proposal from ${newBid.truckName}`,
          message: isPublicApplyFree
            ? `${newBid.truckName} applied to attend your public event at no host cost ($0 — guests pay at the window).`
            : isPublicGuarantee
            ? `${newBid.truckName} submitted a ${summaryLabel} proposal (refundable deposit hold against walk-up gross sales).`
            : `${newBid.truckName} submitted a ${summaryLabel} for your event.`,
          requestId: bidPayload.requestId,
          bidId: id,
          linkUrl: `/foodie?requestId=${bidPayload.requestId}`,
        }).catch(err => console.warn('Failed to dispatch notification for new bid:', err));

        const magicLink = `${window.location.origin}/catering?mode=lookup&id=${bidPayload.requestId}&token=${targetRequest?.clientAccessToken || ''}`;
        triggerNotificationEvent('VENDOR_BID_SUBMITTED', {
          clientName: targetRequest?.clientName || 'Valued Client',
          clientEmail: targetRequest?.clientEmail || '',
          clientPhone: targetRequest?.clientPhone || '',
          truckName: newBid.truckName,
          bidTotal: isPublicApplyFree
            ? '0 (Apply to Attend — Walk-Up Service)'
            : `${Number(newBid.totalBidAmount || 0).toLocaleString()}${isPublicGuarantee ? ' Minimum Guarantee' : ''}`,
          eventTitle: targetRequest?.eventType || 'Community Food Trucks Event',
          eventDate: targetRequest?.serviceStartTime?.split('T')[0] || 'Scheduled Date',
          magicLink
        }).catch(err => console.warn('Failed to send vendor bid email/sms:', err));
      }
    } catch (err) {
      console.error('Firestore bid write failed:', err);
      handleFirestoreError(err, 'submitOrUpdateBid', `${BIDS_COLLECTION}/${id}`);
    }

    return id;
  },

  /**
   * Transitions a bid's status and enforces the strict booking commitment rule:
   * A catering event is automatically added to the food truck owner's confirmed schedule
   * EXCLUSIVELY when their bid status changes to 'Accepted' or 'Awarded'.
   */
  async updateBidStatus(bidId: string, newStatus: BidStatus): Promise<CateringBid | null> {
    const bids = await this.getAllBids();
    const existingBid = bids.find(b => b.id === bidId);
    if (!existingBid) {
      throw new Error(`Bid ${bidId} not found`);
    }

    const nowIso = new Date().toISOString();
    const updatedBid: CateringBid = {
      ...existingBid,
      status: newStatus,
      updatedAt: nowIso,
    };

    const updatedBids = bids.map(b => (b.id === bidId ? updatedBid : b));
    saveStored(LOCAL_BIDS_KEY, updatedBids);

    try {
      const bRef = doc(db, BIDS_COLLECTION, bidId);
      await updateDoc(bRef, sanitizeForFirestore({
        status: newStatus,
        updatedAt: serverTimestamp(),
      }));
    } catch (err) {
      console.warn('Firestore updateBidStatus warning:', err);
    }

    const targetReq = await this.getRequestById(updatedBid.requestId);
    if (isBidAcceptedOrAwarded(newStatus)) {
      if (targetReq) {
        const awardedReq: CateringRequest = {
          ...targetReq,
          status: 'AWARDED',
          awardedBidId: updatedBid.id,
          assigned_vendor_ids: [updatedBid.truckId],
          updatedAt: nowIso,
        };
        const allReqs = await this.getAllRequests();
        saveStored(
          LOCAL_REQUESTS_KEY,
          allReqs.map(r => (r.id === targetReq.id ? awardedReq : r))
        );
        try {
          await setDoc(doc(db, REQUESTS_COLLECTION, targetReq.id), {
            status: 'AWARDED',
            awardedBidId: updatedBid.id,
            assigned_vendor_ids: [updatedBid.truckId],
            updatedAt: serverTimestamp(),
          }, { merge: true });
          await setDoc(doc(db, 'catering_requests', targetReq.id), {
            status: 'AWARDED',
            awardedBidId: updatedBid.id,
            assigned_vendor_ids: [updatedBid.truckId],
            updatedAt: serverTimestamp(),
          }, { merge: true }).catch(() => {});
        } catch (reqErr) {
          console.warn('Firestore request award sync warning:', reqErr);
        }
        await this.syncAwardedEventToBookingSchedule(awardedReq, updatedBid);
      }
    } else {
      await this.removeCateringEventFromBookingSchedule(updatedBid.requestId, updatedBid.truckId);
    }

    return updatedBid;
  },

  // -------------------------------------------------------------
  // 4. MENU PACKAGES & PRESETS CATALOG
  // -------------------------------------------------------------

  normalizeMenuPackagePricing(pkg: CateringMenuPackage): CateringMenuPackage {
    const savedBaseRate = Number(pkg.basePricePerPerson) || 0;
    const rawItems = Array.isArray(pkg.lineItems) ? pkg.lineItems : [];

    if (pkg.packageType === 'PUBLIC_EVENT') {
      const publicItems: CateringLineItem[] =
        rawItems.length > 0
          ? rawItems.map((li) => {
              const itemPrice = Math.max(0, Number(li.price ?? li.unitPrice) || 0);
              return {
                ...li,
                price: itemPrice,
                unitPrice: itemPrice,
              };
            })
          : [
              {
                title: pkg.packageName || 'Signature Walk-Up Entree',
                price: savedBaseRate || 15,
                unitPrice: savedBaseRate || 15,
                category: 'entree',
                description: pkg.description || 'Walk-up public event menu item',
              },
            ];
      const avgPrice =
        savedBaseRate > 0
          ? savedBaseRate
          : publicItems.length > 0
          ? Number(
              (
                publicItems.reduce((acc, li) => acc + (Number(li.price) || 0), 0) /
                publicItems.length
              ).toFixed(2)
            )
          : 0;
      const minGuarantee = Math.max(0, Number(pkg.minimumGuaranteeAmount) || 0);
      const depositHold =
        pkg.depositHoldAmount !== undefined
          ? Math.max(0, Number(pkg.depositHoldAmount) || 0)
          : minGuarantee;
      return {
        ...pkg,
        packageType: 'PUBLIC_EVENT',
        basePricePerPerson: avgPrice,
        minimumGuaranteeAmount: minGuarantee,
        depositHoldAmount: depositHold,
        guaranteeRefundPolicy: pkg.guaranteeRefundPolicy || DEFAULT_PUBLIC_EVENT_GUARANTEE_TERMS,
        lineItems: publicItems,
      };
    }

    let normalizedItems: CateringLineItem[];
    if (rawItems.length === 0) {
      normalizedItems = [
        {
          title: pkg.packageName || 'Catering Package',
          price: savedBaseRate,
          unitPrice: savedBaseRate,
          category: 'entree',
          description: pkg.description || 'Included catering package selection',
        },
      ];
    } else if (rawItems.length === 1) {
      const itemPrice = savedBaseRate > 0 ? savedBaseRate : (Number(rawItems[0].price ?? rawItems[0].unitPrice) || 0);
      normalizedItems = [
        {
          ...rawItems[0],
          price: itemPrice,
          unitPrice: itemPrice,
        },
      ];
    } else {
      const currentSum = rawItems.reduce((acc, li) => acc + (Number(li.price ?? li.unitPrice) || 0), 0);
      if (savedBaseRate > 0 && Math.abs(currentSum - savedBaseRate) > 0.01) {
        if (currentSum > 0) {
          let runningSum = 0;
          normalizedItems = rawItems.map((li, idx) => {
            const origPrice = Number(li.price ?? li.unitPrice) || 0;
            if (idx === rawItems.length - 1) {
              const remainder = Math.max(0, Number((savedBaseRate - runningSum).toFixed(2)));
              return { ...li, price: remainder, unitPrice: remainder };
            }
            const scaled = Number(((origPrice / currentSum) * savedBaseRate).toFixed(2));
            runningSum = Number((runningSum + scaled).toFixed(2));
            return { ...li, price: scaled, unitPrice: scaled };
          });
        } else {
          normalizedItems = rawItems.map((li, idx) => ({
            ...li,
            price: idx === 0 ? savedBaseRate : 0,
            unitPrice: idx === 0 ? savedBaseRate : 0,
          }));
        }
      } else {
        normalizedItems = rawItems.map(li => {
          const itemPrice = Number(li.price ?? li.unitPrice) || 0;
          return {
            ...li,
            price: itemPrice,
            unitPrice: itemPrice,
          };
        });
      }
    }

    const finalBaseRate =
      savedBaseRate > 0
        ? savedBaseRate
        : normalizedItems.reduce((acc, li) => acc + (Number(li.price) || 0), 0);

    return {
      ...pkg,
      basePricePerPerson: finalBaseRate,
      lineItems: normalizedItems,
    };
  },

  async getPackagesForTruck(truckId: string): Promise<CateringMenuPackage[]> {
    const local = getStored<CateringMenuPackage>(LOCAL_PACKAGES_KEY, SEED_MENU_PACKAGES);
    const truckPackages = local
      .filter(p => p.truckId === truckId)
      .map(p => this.normalizeMenuPackagePricing(p));

    try {
      const q = query(collection(db, PACKAGES_COLLECTION), where('truckId', '==', truckId));
      const snap = await getDocs(q);
      if (!snap.empty) {
        const firestoreList = snap.docs.map(d => {
          const data = d.data();
          return this.normalizeMenuPackagePricing({
            ...data,
            id: d.id,
            createdAt: data.createdAt?.toDate ? data.createdAt.toDate().toISOString() : data.createdAt || new Date().toISOString(),
            updatedAt: data.updatedAt?.toDate ? data.updatedAt.toDate().toISOString() : data.updatedAt || new Date().toISOString(),
          } as CateringMenuPackage);
        });

        const map = new Map<string, CateringMenuPackage>();
        truckPackages.forEach(p => map.set(p.id, p));
        firestoreList.forEach(p => {
          const localItem = map.get(p.id);
          // If local item exists and was soft-deleted, do not overwrite with old active state from Firestore
          if (localItem && (localItem.isActive === false || localItem.isArchived || localItem.deletedAt)) {
            return;
          }
          // If local item has a newer updatedAt timestamp, keep local item
          if (localItem?.updatedAt && p.updatedAt) {
            const localTime = new Date(localItem.updatedAt).getTime();
            const remoteTime = new Date(p.updatedAt).getTime();
            if (!isNaN(localTime) && !isNaN(remoteTime) && localTime > remoteTime) {
              return;
            }
          }
          map.set(p.id, p);
        });

        const mergedForTruck = Array.from(map.values());
        // Sync back to local cache so duplicate/clone can always find Firestore packages
        const otherTruckPackages = local.filter(p => p.truckId !== truckId);
        saveStored(LOCAL_PACKAGES_KEY, [...otherTruckPackages, ...mergedForTruck]);

        return mergedForTruck.filter(p => p.isActive !== false && p.isArchived !== true && !p.deletedAt);
      }
    } catch (err) {
      console.warn(`Firestore getPackagesForTruck ${truckId} error:`, err);
    }

    return truckPackages.filter(p => p.isActive !== false && p.isArchived !== true && !p.deletedAt);
  },

  async saveMenuPackage(packageData: Omit<CateringMenuPackage, 'id' | 'createdAt' | 'updatedAt'> & { id?: string }): Promise<string> {
    // 1. Rigorous Data Validation
    if (!packageData.packageName || typeof packageData.packageName !== 'string' || packageData.packageName.trim() === '') {
      throw new Error('Validation Error: Package name is required and must be a valid string.');
    }
    if (typeof packageData.basePricePerPerson !== 'number' || packageData.basePricePerPerson < 0 || isNaN(packageData.basePricePerPerson)) {
      throw new Error('Validation Error: Base price per person must be a non-negative number.');
    }
    if (typeof packageData.minimumHeadcount !== 'number' || packageData.minimumHeadcount < 0 || isNaN(packageData.minimumHeadcount)) {
      throw new Error('Validation Error: Minimum headcount must be a non-negative number.');
    }

    // 2. Resolve & Standardize addon_items to a flat array
    let finalAddons: AddOnItem[] = [];
    if (packageData.addon_items) {
      if (Array.isArray(packageData.addon_items)) {
        finalAddons = [...packageData.addon_items];
      } else {
        // Fallback or backward compatible nested object structure
        const { sides = [], drinks = [], desserts = [], equipment = [] } = packageData.addon_items as any;
        finalAddons = [...sides, ...drinks, ...desserts, ...equipment];
      }
    } else if (packageData.optionalAddOns) {
      finalAddons = [...packageData.optionalAddOns];
    }

    // 3. Deep validation of each optional addon upgrade item
    finalAddons.forEach((addon, index) => {
      if (!addon.name || typeof addon.name !== 'string' || addon.name.trim() === '') {
        throw new Error(`Validation Error: Add-on item at index ${index} must have a valid non-empty name.`);
      }
      if (typeof addon.pricePerUnit !== 'number' || addon.pricePerUnit < 0 || isNaN(addon.pricePerUnit)) {
        throw new Error(`Validation Error: Add-on item "${addon.name}" must have a valid non-negative price.`);
      }
      if (addon.calculation_type && addon.calculation_type !== 'per_guest' && addon.calculation_type !== 'flat_fee') {
        throw new Error(`Validation Error: Add-on item "${addon.name}" has an invalid pricing model: "${addon.calculation_type}". Must be "per_guest" or "flat_fee".`);
      }
      if (!addon.category || typeof addon.category !== 'string' || addon.category.trim() === '') {
        throw new Error(`Validation Error: Add-on item "${addon.name}" must be categorized (e.g. Side, Drink, Dessert).`);
      }
    });

    const local = getStored<CateringMenuPackage>(LOCAL_PACKAGES_KEY, SEED_MENU_PACKAGES);
    const id = packageData.id || `pkg-${Date.now().toString(36)}-${Math.random().toString(36).substring(2, 6)}`;
    const nowIso = new Date().toISOString();

    const saved: CateringMenuPackage = this.normalizeMenuPackagePricing({
      ...packageData,
      id,
      isActive: packageData.isActive !== false,
      isArchived: packageData.isArchived || false,
      deletedAt: packageData.deletedAt || null,
      optionalAddOns: finalAddons,
      addon_items: finalAddons, // Saves the structured, validated flat array in the package schema
      createdAt: nowIso,
      updatedAt: nowIso,
    });

    const map = new Map<string, CateringMenuPackage>();
    local.forEach(p => map.set(p.id, p));
    map.set(id, saved);
    saveStored(LOCAL_PACKAGES_KEY, Array.from(map.values()));

    try {
      const docRef = doc(db, PACKAGES_COLLECTION, id);
      const docSnap = await getDoc(docRef);
      const sanitizedSaved = sanitizeForFirestore(saved);

      if (docSnap.exists()) {
        // Document exists - perform an update which preserves the existing createdAt field on the server
        const updatePayload = {
          ...sanitizedSaved,
          updatedAt: serverTimestamp(),
        };
        // Avoid modifying the immutable createdAt field to comply with Firestore security rules
        delete (updatePayload as any).createdAt;

        await updateDoc(docRef, updatePayload);
      } else {
        // Document does not exist - create a new package with fresh server timestamps
        await setDoc(docRef, {
          ...sanitizedSaved,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }
    } catch (err) {
      console.warn('Firestore package write failed:', err);
      handleFirestoreError(err, 'create/update', `${PACKAGES_COLLECTION}/${id}`);
    }

    return id;
  },

  async deleteMenuPackage(packageId: string): Promise<void> {
    const nowIso = new Date().toISOString();
    const local = getStored<CateringMenuPackage>(LOCAL_PACKAGES_KEY, SEED_MENU_PACKAGES);
    const updated = local.map(p => {
      if (p.id === packageId) {
        return {
          ...p,
          isActive: false,
          isArchived: true,
          deletedAt: nowIso
        };
      }
      return p;
    });
    saveStored(LOCAL_PACKAGES_KEY, updated);

    try {
      const docRef = doc(db, PACKAGES_COLLECTION, packageId);
      await deleteDoc(docRef).catch(async () => {
        await setDoc(docRef, { 
          id: packageId,
          isActive: false, 
          isArchived: true, 
          deletedAt: nowIso,
          updatedAt: serverTimestamp() 
        }, { merge: true });
      });
    } catch (err) {
      console.warn('Firestore delete package failed, soft-deleted locally:', err);
    }
  },

  // -------------------------------------------------------------
  // 5. INVOICE GENERATION & BILLING ENGINE
  // -------------------------------------------------------------

  resolveBidItemizedFinancials(
    request: CateringRequest | null | undefined,
    bid: CateringBid
  ): {
    lineItems: CateringLineItem[];
    subtotal: number;
    perPersonRate: number;
    headcount: number;
    chosenTier?: any;
    selectedAddOnIds: string[];
  } {
    const headcount = Math.max(1, Number(request?.headcount || (bid as any)?.headcount) || 1);

    // Public Event Proposal financials: either Apply to Attend ($0 host cost) or Minimum Sales Guarantee (deposit hold)
    if (bid.proposalType === 'PUBLIC_EVENT' || Boolean(bid.publicEventResponseMode)) {
      const isApplyFree = bid.publicEventResponseMode === 'APPLY_TO_ATTEND';
      const minGuarantee = isApplyFree
        ? 0
        : Math.max(0, Number(bid.minimumGuaranteeAmount ?? bid.totalBidAmount) || 0);
      const depositHold = isApplyFree
        ? 0
        : Math.max(0, Number(bid.depositHoldAmount ?? minGuarantee) || minGuarantee);
      const terms = bid.guaranteeTerms || DEFAULT_PUBLIC_EVENT_GUARANTEE_TERMS;

      const walkUpSampleItems: CateringLineItem[] = (bid.lineItems || []).map((li) => {
        const menuRate = Math.max(0, Number(li.unitPrice ?? li.price) || 0);
        return {
          ...li,
          price: menuRate,
          unitPrice: menuRate,
          quantity: 0,
          totalPrice: 0,
          unitLabel: 'walk-up menu',
        };
      });

      const primaryBookingLine: CateringLineItem = isApplyFree
        ? {
            title: 'Public Event Attendance — Walk-Up Service (No Cost to Host)',
            price: 0,
            unitPrice: 0,
            quantity: 1,
            totalPrice: 0,
            category: 'service',
            unitLabel: 'flat fee',
            description: 'Guests purchase directly at the truck window; $0 host fee or minimum guarantee.',
          }
        : {
            title: `Public Event Minimum Sales Guarantee ($${minGuarantee.toLocaleString()}) — Refundable Deposit Hold`,
            price: depositHold,
            unitPrice: depositHold,
            quantity: 1,
            totalPrice: depositHold,
            category: 'service',
            unitLabel: 'flat fee',
            description: terms,
          };

      return {
        lineItems: [primaryBookingLine, ...walkUpSampleItems],
        subtotal: depositHold,
        perPersonRate: 0,
        headcount,
        chosenTier: bid.packageOptions?.[0],
        selectedAddOnIds: [],
      };
    }

    const chosenTierId = bid.selectedPackageOptionId;
    const chosenTier =
      bid.packageOptions?.find(opt => opt.id === chosenTierId) ||
      bid.packageOptions?.find(opt => opt.isRecommended) ||
      bid.packageOptions?.[0];
    const selectedAddOnIdSet = new Set(bid.selectedAddOnIds || []);

    const existingUpgradeRows = (bid.lineItems || []).filter(
      li => Boolean(li.isUpgrade) || li.category === 'upgrade' || li.title.toLowerCase().startsWith('selected upgrade:')
    );

    let baseLineItems: CateringLineItem[] = [];
    let baseSubtotal = 0;

    if (chosenTier && Array.isArray(chosenTier.lineItems) && chosenTier.lineItems.length > 0) {
      const nonUpgradeTierItems = chosenTier.lineItems.filter(
        li => !li.isUpgrade && li.category !== 'upgrade' && !li.title.toLowerCase().startsWith('selected upgrade:')
      );
      const tierLineSum = nonUpgradeTierItems.reduce((acc, li) => {
        if (li.totalPrice !== undefined && Number(li.totalPrice) > 0) return acc + Number(li.totalPrice);
        const p = Number(li.unitPrice ?? li.price) || 0;
        const mult = li.category === 'service' || li.unitLabel === 'flat fee' ? 1 : headcount;
        return acc + p * mult;
      }, 0);
      baseSubtotal =
        tierLineSum > 0
          ? tierLineSum
          : Number(chosenTier.basePricePerPerson || 0) * headcount;

      baseLineItems = nonUpgradeTierItems.map(li => {
        const isFlat = li.category === 'service' || li.unitLabel === 'flat fee';
        const unitRate = Number(li.unitPrice ?? li.price ?? 0);
        const qty = li.quantity ?? (isFlat ? 1 : headcount);
        const tot = li.totalPrice !== undefined && Number(li.totalPrice) > 0 ? Number(li.totalPrice) : Number((unitRate * qty).toFixed(2));
        return {
          ...li,
          title:
            chosenTier.tierName && !li.title.includes(chosenTier.tierName)
              ? `${li.title} (${chosenTier.tierName})`
              : li.title,
          price: unitRate,
          unitPrice: unitRate,
          quantity: qty,
          totalPrice: tot,
          unitLabel: li.unitLabel || (isFlat ? 'flat fee' : 'per guest'),
        };
      });
    } else {
      const nonUpgradeItems = (bid.lineItems || []).filter(
        li => !li.isUpgrade && li.category !== 'upgrade' && !li.title.toLowerCase().startsWith('selected upgrade:')
      );
      baseSubtotal = nonUpgradeItems.reduce((acc, li) => {
        if (li.totalPrice !== undefined && Number(li.totalPrice) > 0) return acc + Number(li.totalPrice);
        const p = Number(li.unitPrice ?? li.price) || 0;
        const mult = li.category === 'service' || li.unitLabel === 'flat fee' ? 1 : headcount;
        return acc + p * mult;
      }, 0);
      if (baseSubtotal === 0 && existingUpgradeRows.length === 0 && Number(bid.totalBidAmount) > 0) {
        baseSubtotal = Number(bid.totalBidAmount);
      }
      baseLineItems = nonUpgradeItems.map(li => {
        const isFlat = li.category === 'service' || li.unitLabel === 'flat fee';
        const unitRate = Number(li.unitPrice ?? li.price ?? 0);
        const qty = li.quantity ?? (isFlat ? 1 : headcount);
        const tot = li.totalPrice !== undefined && Number(li.totalPrice) > 0 ? Number(li.totalPrice) : Number((unitRate * qty).toFixed(2));
        return {
          ...li,
          price: unitRate,
          unitPrice: unitRate,
          quantity: qty,
          totalPrice: tot,
          unitLabel: li.unitLabel || (isFlat ? 'flat fee' : 'per guest'),
        };
      });
    }

    const mergedAddOnsMap = new Map<string, AddOnItem>();
    (chosenTier?.optionalAddOns || []).forEach((a, idx) => {
      const k = String(a.id || a.name || `addon-${idx}`);
      mergedAddOnsMap.set(k, { ...a, id: k });
    });
    (bid.optionalAddOns || []).forEach((a, idx) => {
      const k = String(a.id || a.name || `addon-${idx}`);
      mergedAddOnsMap.set(k, { ...a, id: k });
    });
    const availableAddOns = Array.from(mergedAddOnsMap.values());

    const chosenAddOnLineItems: CateringLineItem[] = [];
    let addOnsTotal = 0;
    const matchedUpgradeTitles = new Set<string>();

    availableAddOns.forEach(addon => {
      const isIncluded = addon.inclusionMode === 'INCLUDED' || Boolean(addon.isDefaultIncluded);
      const isPicked =
        selectedAddOnIdSet.has(addon.id) ||
        selectedAddOnIdSet.has(addon.name) ||
        Boolean(addon.clientSelected);
      if (!isIncluded && !isPicked) return;

      const rawPrice = addon.pricePerUnit ?? addon.unit_price ?? addon.price ?? (addon as any).rate ?? 0;
      const unitPrice =
        typeof rawPrice === 'string'
          ? Number(rawPrice.replace(/[^0-9.-]+/g, '')) || 0
          : Number(rawPrice) || 0;
      const isFlat =
        addon.calculation_type === 'flat_fee' ||
        addon.unit === 'flat_fee' ||
        (addon.unitLabel || '').toLowerCase().includes('flat');
      const qty = isFlat ? 1 : headcount;
      const lineTotal = Number((unitPrice * qty).toFixed(2));
      addOnsTotal += lineTotal;

      const mappedCat: CateringLineItem['category'] =
        (addon.category || '').toLowerCase().includes('drink')
          ? 'drink'
          : (addon.category || '').toLowerCase().includes('dessert')
          ? 'dessert'
          : (addon.category || '').toLowerCase().includes('side')
          ? 'side'
          : isFlat
          ? 'service'
          : 'upgrade';

      const rateBreakdownText = isFlat
        ? `+$${unitPrice.toFixed(2)} flat fee`
        : `+$${unitPrice.toFixed(2)}/guest × ${headcount} guests`;

      const rowTitle = `${isIncluded ? 'Included Add-On' : 'Selected Upgrade'}: ${addon.name} (${rateBreakdownText})`;
      matchedUpgradeTitles.add(addon.name.trim().toLowerCase());

      chosenAddOnLineItems.push({
        title: rowTitle,
        price: unitPrice,
        unitPrice,
        quantity: qty,
        totalPrice: lineTotal,
        unitLabel: isFlat ? 'flat fee' : 'per guest',
        isUpgrade: true,
        category: mappedCat,
        description: addon.description
          ? `${addon.description} — ${rateBreakdownText}`
          : `Optional upgrade selected (${rateBreakdownText})`,
      });
    });

    existingUpgradeRows.forEach(upg => {
      const lowerTitle = upg.title.toLowerCase();
      const alreadyAdded = Array.from(matchedUpgradeTitles).some(name => name && lowerTitle.includes(name));
      if (alreadyAdded) return;

      const isFlat =
        upg.category === 'service' ||
        (upg.unitLabel || '').toLowerCase().includes('flat') ||
        upg.quantity === 1;
      const qty = Math.max(1, Number(upg.quantity ?? (isFlat ? 1 : headcount)));
      const unitPrice = Number(
        upg.unitPrice !== undefined
          ? upg.unitPrice
          : upg.totalPrice !== undefined
          ? Number(upg.totalPrice) / qty
          : upg.price || 0
      );
      const lineTotal = Number(
        (upg.totalPrice !== undefined ? Number(upg.totalPrice) : unitPrice * qty).toFixed(2)
      );
      addOnsTotal += lineTotal;

      chosenAddOnLineItems.push({
        ...upg,
        price: unitPrice,
        unitPrice,
        quantity: qty,
        totalPrice: lineTotal,
        unitLabel: upg.unitLabel || (isFlat ? 'flat fee' : 'per guest'),
        isUpgrade: true,
      });
    });

    const finalLineItems = [...baseLineItems, ...chosenAddOnLineItems];
    const computedSubtotal = Number((baseSubtotal + addOnsTotal).toFixed(2));
    const finalSubtotal =
      computedSubtotal > 0 ? computedSubtotal : Number(bid.totalBidAmount) || 0;
    const finalPerPersonRate = Number((finalSubtotal / headcount).toFixed(2));

    return {
      lineItems: finalLineItems,
      subtotal: finalSubtotal,
      perPersonRate: finalPerPersonRate,
      headcount,
      chosenTier,
      selectedAddOnIds: Array.from(selectedAddOnIdSet),
    };
  },

  async generateInvoiceForAwardedBid(
    request: CateringRequest,
    bid: CateringBid,
    options?: { persistImmediately?: boolean; invoiceCreatedByOwner?: boolean }
  ): Promise<CateringInvoice> {
    const year = new Date().getFullYear();
    const autoNumber = Math.floor(1000 + Math.random() * 9000);
    const invoiceNumber = `INV-${year}-${autoNumber}`;
    const nowIso = new Date().toISOString();

    // Fetch the customized invoice styling config for the awarded food truck
    const templateConfig = await this.getInvoiceTemplateConfig(bid.truckId);

    const itemized = this.resolveBidItemizedFinancials(request, bid);
    const eventAddress = bid.eventAddress || request.eventAddress;
    const subtotal = itemized.subtotal;
    
    // Dynamically resolve exact destination-based jurisdiction sales tax rate via live WA DOR API
    let taxRatePct = bid.taxRateManualOverride ?? bid.taxRatePct ?? request.taxRatePct ?? 0;
    let taxJurisdictionName = bid.taxJurisdictionName || request.taxJurisdictionName || 'Washington State Sales Tax';
    let taxJurisdictionCode = bid.taxJurisdictionCode || request.taxJurisdictionCode || '';
    let stateTaxRatePct = request.stateTaxRatePct ?? 6.5;
    let localTaxRatePct = request.localTaxRatePct ?? 0;

    if (bid.taxRateManualOverride === undefined) {
      try {
        const taxResolution = await taxService.resolveSalesTaxRate(eventAddress, subtotal);
        if (taxResolution && typeof taxResolution.combinedRatePct === 'number' && taxResolution.combinedRatePct > 0) {
          taxRatePct = taxResolution.combinedRatePct;
          taxJurisdictionName = taxResolution.jurisdictionName;
          taxJurisdictionCode = taxResolution.taxCode;
          stateTaxRatePct = taxResolution.stateRatePct;
          localTaxRatePct = (taxResolution.cityRatePct || 0) + (taxResolution.countyRatePct || 0);
        }
      } catch (taxErr) {
        console.warn('Tax resolution notice:', taxErr);
      }
    }

    const taxAmount = Number(((subtotal * taxRatePct) / 100).toFixed(2));
    const totalAmount = Number((subtotal + taxAmount).toFixed(2));

    const depositPct = templateConfig.paymentTerms?.depositPercentage || bid.depositRequiredPct || 25;
    const depositDueAmount = Number(((totalAmount * depositPct) / 100).toFixed(2));
    const balanceDueAmount = Number((totalAmount - depositDueAmount).toFixed(2));

    // Calculate due dates based on config
    const depositDays = templateConfig.paymentTerms?.depositDueDaysBefore || 7;
    const depositDueDate = new Date(Date.now() + depositDays * 24 * 3600 * 1000).toISOString().split('T')[0];
    const eventDate = request.serviceStartTime ? request.serviceStartTime.split('T')[0] : '2026-05-01';
    const balanceDueDate = eventDate;

    const paymentTermsNotes = templateConfig.paymentTerms?.cancellationPolicy 
      ? `Bellevue Food Truck Collective catering contract. ${depositPct}% deposit due within ${depositDays} days. ${templateConfig.paymentTerms.cancellationPolicy}`
      : `Bellevue Food Truck Collective standard catering agreement. ${depositPct}% deposit due within 7 days. Remaining balance due on or before event service date.`;

    const isOwnerIssued = options?.invoiceCreatedByOwner !== false && options?.persistImmediately !== false;

    const invoice: CateringInvoice = {
      id: `inv-${request.id}-${bid.truckId}`,
      invoiceNumber,
      requestId: request.id,
      bidId: bid.id,
      truckId: bid.truckId,
      truckName: bid.truckName,
      clientName: request.clientName,
      clientEmail: request.clientEmail,
      clientPhone: request.clientPhone || '',
      eventAddress,
      eventDate,
      headcount: request.headcount,
      lineItems: itemized.lineItems,
      subtotalAmount: subtotal,
      taxRatePct,
      taxAmount,
      totalAmount,
      taxJurisdictionName,
      taxJurisdictionCode,
      stateTaxRatePct,
      localTaxRatePct,
      depositDueAmount,
      depositDueDate,
      balanceDueAmount,
      balanceDueDate,
      status: isOwnerIssued ? 'ISSUED' : 'draft',
      paymentTermsNotes,
      emailDispatchedAt: nowIso,
      brandingConfigSnapshot: templateConfig,
      createdAt: nowIso,
      updatedAt: nowIso,
    };
    (invoice as any).invoiceCreatedByOwner = isOwnerIssued;
    (invoice as any).ownerVerifiedEvent = isOwnerIssued;

    if (options?.persistImmediately === false) {
      (invoice as any)._isUnsavedDraft = true;
      return invoice;
    }

    const storageInvoice = prepareInvoiceForStorage(invoice);
    (storageInvoice as any).invoiceCreatedByOwner = isOwnerIssued;
    (storageInvoice as any).ownerVerifiedEvent = isOwnerIssued;
    MEMORY_INVOICES_CACHE.set(storageInvoice.id, storageInvoice);

    // Store in local storage
    const currentInvoices = getStored<CateringInvoice>(LOCAL_INVOICES_KEY, SEED_INVOICES);
    const map = new Map<string, CateringInvoice>();
    currentInvoices.forEach(inv => map.set(inv.id, inv));
    map.set(storageInvoice.id, storageInvoice);
    saveStored(LOCAL_INVOICES_KEY, Array.from(map.values()));

    // Store in Firestore (both canonical cateringInvoices and legacy catering_invoices)
    const sanitized = sanitizeForFirestore({
      ...storageInvoice,
      _isUnsavedDraft: false,
    });
    try {
      const docRef = doc(db, INVOICES_COLLECTION, storageInvoice.id);
      await setDoc(docRef, {
        ...sanitized,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      }, { merge: true });
    } catch (err) {
      console.warn('Firestore cateringInvoices save error, cached locally:', err);
    }
    try {
      await setDoc(doc(db, 'catering_invoices', storageInvoice.id), {
        ...sanitized,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      }, { merge: true });
    } catch (err) {
      console.warn('Firestore catering_invoices save error, cached locally:', err);
    }

    // Trigger Outbound Email, SMS & In-App Foodie Notification when Owner Issues Invoice
    if (isOwnerIssued) {
      const vaultPath = `/catering/view/${request.clientAccessToken || request.id}`;
      const magicLink = `${typeof window !== 'undefined' ? window.location.origin : ''}${vaultPath}`;
      triggerNotificationEvent('INVOICE_ISSUED', {
        clientName: request.clientName,
        clientEmail: request.clientEmail,
        clientPhone: request.clientPhone,
        invoiceNumber: invoice.invoiceNumber,
        eventTitle: request.eventType || 'Bellevue Catering Event',
        totalAmount: invoice.totalAmount.toLocaleString(),
        depositDue: invoice.depositDueAmount.toLocaleString(),
        magicLink
      }).catch(err => console.warn('Failed to send invoice notification email/sms:', err));

      await this.notifyFoodieOfIssuedInvoice(storageInvoice, request, 'issued');
    }

    return invoice;
  },

  async generateQuoteSummaryForBid(
    request: CateringRequest,
    bid: CateringBid
  ): Promise<CateringInvoice> {
    const year = new Date().getFullYear();
    const autoNumber = Math.floor(1000 + Math.random() * 9000);
    const invoiceNumber = `QUOTE-${year}-${autoNumber}`;
    const nowIso = new Date().toISOString();

    const templateConfig = await this.getInvoiceTemplateConfig(bid.truckId);

    const itemized = this.resolveBidItemizedFinancials(request, bid);
    const eventAddress = bid.eventAddress || request.eventAddress;
    const subtotal = itemized.subtotal;
    
    // Dynamically resolve exact destination-based jurisdiction sales tax rate
    let taxRatePct = request.taxRatePct ?? 10.3;
    let taxJurisdictionName = request.taxJurisdictionName || 'Bellevue, King County (WA DOR 1704)';
    let taxJurisdictionCode = request.taxJurisdictionCode || '1704';
    let stateTaxRatePct = request.stateTaxRatePct ?? 6.5;
    let localTaxRatePct = request.localTaxRatePct ?? 3.8;

    try {
      const taxResolution = await taxService.resolveSalesTaxRate(eventAddress, subtotal);
      if (taxResolution && typeof taxResolution.combinedRatePct === 'number') {
        taxRatePct = taxResolution.combinedRatePct;
        taxJurisdictionName = taxResolution.jurisdictionName;
        taxJurisdictionCode = taxResolution.taxCode;
        stateTaxRatePct = taxResolution.stateRatePct;
        localTaxRatePct = taxResolution.cityRatePct + taxResolution.countyRatePct;
      }
    } catch (taxErr) {
      console.warn('Tax resolution fallback to default rate for quote summary:', taxErr);
    }

    const taxAmount = Number(((subtotal * taxRatePct) / 100).toFixed(2));
    const totalAmount = Number((subtotal + taxAmount).toFixed(2));

    const depositPct = templateConfig.paymentTerms?.depositPercentage || bid.depositRequiredPct || 25;
    const depositDueAmount = Number(((totalAmount * depositPct) / 100).toFixed(2));
    const balanceDueAmount = Number((totalAmount - depositDueAmount).toFixed(2));

    const depositDays = templateConfig.paymentTerms?.depositDueDaysBefore || 7;
    const depositDueDate = new Date(Date.now() + depositDays * 24 * 3600 * 1000).toISOString().split('T')[0];
    const eventDate = request.serviceStartTime ? request.serviceStartTime.split('T')[0] : new Date().toISOString().split('T')[0];
    const balanceDueDate = eventDate;

    const paymentTermsNotes = `Catering Proposal & Quote Summary for ${request.eventType}. Submitted by ${bid.truckName}. ${depositPct}% deposit required upon booking acceptance. Remaining balance due on or before event date.`;

    const quoteInvoice: CateringInvoice = {
      id: `quote-${request.id}-${bid.truckId}`,
      invoiceNumber,
      requestId: request.id,
      bidId: bid.id,
      truckId: bid.truckId,
      truckName: bid.truckName,
      clientName: request.clientName,
      clientEmail: request.clientEmail,
      clientPhone: request.clientPhone,
      eventAddress,
      eventDate,
      headcount: request.headcount,
      lineItems: itemized.lineItems,
      subtotalAmount: subtotal,
      taxRatePct,
      taxAmount,
      totalAmount,
      taxJurisdictionName,
      taxJurisdictionCode,
      stateTaxRatePct,
      localTaxRatePct,
      depositDueAmount,
      depositDueDate,
      balanceDueAmount,
      balanceDueDate,
      status: 'draft',
      paymentTermsNotes,
      brandingConfigSnapshot: templateConfig,
      createdAt: nowIso,
      updatedAt: nowIso,
    };

    try {
      const pdfDataUri = pdfInvoiceGenerator.generateDataUri(quoteInvoice, templateConfig);
      quoteInvoice.pdfDataUri = pdfDataUri;
      quoteInvoice.pdfGeneratedAt = nowIso;
    } catch (pdfErr) {
      console.warn('PDF generation quote summary warning:', pdfErr);
    }

    return quoteInvoice;
  },

  /**
   * Recalculates sales tax, subtotal, and milestones for an existing invoice given a new address or tax rate
   */
  async recalculateInvoiceSalesTax(
    invoice: CateringInvoice, 
    newAddress?: string, 
    customTaxRatePct?: number
  ): Promise<CateringInvoice> {
    const addressToUse = (newAddress !== undefined ? newAddress : invoice.eventAddress) || 'Bellevue, WA';
    const subtotal = invoice.subtotalAmount;

    let taxRatePct = customTaxRatePct !== undefined ? customTaxRatePct : invoice.taxRatePct || 10.2;
    let taxJurisdictionName = invoice.taxJurisdictionName || 'Washington State Sales Tax';
    let taxJurisdictionCode = invoice.taxJurisdictionCode || '';
    let stateTaxRatePct = invoice.stateTaxRatePct || 6.5;
    let localTaxRatePct = invoice.localTaxRatePct || 3.7;

    if (customTaxRatePct === undefined) {
      try {
        const taxResolution = await taxService.resolveSalesTaxRate(addressToUse, subtotal);
        if (taxResolution && typeof taxResolution.combinedRatePct === 'number') {
          taxRatePct = taxResolution.combinedRatePct;
          taxJurisdictionName = taxResolution.jurisdictionName;
          taxJurisdictionCode = taxResolution.taxCode;
          stateTaxRatePct = taxResolution.stateRatePct;
          localTaxRatePct = taxResolution.cityRatePct + taxResolution.countyRatePct;
        }
      } catch (err) {
        console.warn('Tax resolution failed during recalculate:', err);
      }
    }

    const taxAmount = Number(((subtotal * taxRatePct) / 100).toFixed(2));
    const totalAmount = Number((subtotal + taxAmount).toFixed(2));

    const depositPct = invoice.brandingConfigSnapshot?.paymentTerms?.depositPercentage || 25;
    const depositDueAmount = Number(((totalAmount * depositPct) / 100).toFixed(2));
    const balanceDueAmount = Number((totalAmount - depositDueAmount).toFixed(2));

    const updatedInvoice: CateringInvoice = {
      ...invoice,
      eventAddress: addressToUse,
      taxRatePct,
      taxAmount,
      totalAmount,
      taxJurisdictionName,
      taxJurisdictionCode,
      stateTaxRatePct,
      localTaxRatePct,
      depositDueAmount,
      balanceDueAmount,
      updatedAt: new Date().toISOString()
    };

    return updatedInvoice;
  },

  async regenerateInvoicePDFWithConfig(invoiceId: string, customConfig: InvoiceCustomizerConfig): Promise<CateringInvoice | null> {
    const local = getStored<CateringInvoice>(LOCAL_INVOICES_KEY, SEED_INVOICES);
    const invoice = local.find(i => i.id === invoiceId);
    if (!invoice) return null;

    const nowIso = new Date().toISOString();
    try {
      const pdfDataUri = pdfInvoiceGenerator.generateDataUri(invoice, customConfig);
      invoice.pdfDataUri = pdfDataUri;
      invoice.pdfGeneratedAt = nowIso;
      invoice.brandingConfigSnapshot = customConfig;
      invoice.updatedAt = nowIso;

      const map = new Map<string, CateringInvoice>();
      local.forEach(inv => map.set(inv.id, inv));
      map.set(invoice.id, invoice);
      saveStored(LOCAL_INVOICES_KEY, Array.from(map.values()));

      const docRef = doc(db, INVOICES_COLLECTION, invoice.id);
      await setDoc(docRef, {
        ...invoice,
        updatedAt: serverTimestamp()
      }, { merge: true });
    } catch (err) {
      console.warn('Regenerate invoice PDF error:', err);
    }

    return invoice;
  },

  downloadInvoicePDF(invoice: CateringInvoice, customConfig?: InvoiceCustomizerConfig): void {
    const configToUse = customConfig || (invoice.brandingConfigSnapshot as InvoiceCustomizerConfig) || this.getDefaultInvoiceConfig(invoice.truckId);
    pdfInvoiceGenerator.downloadPDF(invoice, configToUse);
  },

  normalizeInvoiceSquareUrl(inv: CateringInvoice | null): CateringInvoice | null {
    if (!inv) return null;
    const extSqId = String(inv.erpSync?.square?.externalInvoiceId || (inv as any).externalInvoiceId || '').trim();
    const rawPayUrl = String(inv.externalPaymentUrl || inv.erpSync?.square?.paymentUrl || '').trim();
    const simMatch = rawPayUrl.match(/\/pay-invoice\/(inv_[a-zA-Z0-9_\-]+)/);
    const normalizedPayUrl = extSqId.startsWith('inv_')
      ? `/api/square/pay-invoice/${encodeURIComponent(extSqId)}`
      : simMatch && simMatch[1]
      ? `/api/square/pay-invoice/${encodeURIComponent(simMatch[1])}`
      : rawPayUrl;
    if (!normalizedPayUrl || normalizedPayUrl === rawPayUrl) return inv;
    return {
      ...inv,
      externalPaymentUrl: normalizedPayUrl,
      ...(inv.erpSync?.square
        ? {
            erpSync: {
              ...inv.erpSync,
              square: {
                ...inv.erpSync.square,
                paymentUrl: normalizedPayUrl,
              },
            },
          }
        : {}),
    };
  },

  async getInvoiceByRequestId(requestId: string): Promise<CateringInvoice | null> {
    const local = getStored<CateringInvoice>(LOCAL_INVOICES_KEY, SEED_INVOICES);
    const matches = local.filter(i => i.requestId === requestId);
    matches.sort((a, b) => new Date(b.updatedAt || 0).getTime() - new Date(a.updatedAt || 0).getTime());
    let foundLocal = matches[0] ? { ...matches[0] } : null;
    if (foundLocal) {
      delete (foundLocal as any)._isUnsavedDraft;
    }

    for (const colName of [INVOICES_COLLECTION, 'catering_invoices']) {
      try {
        const q = query(collection(db, colName), where('requestId', '==', requestId));
        const snap = await getDocs(q);
        if (!snap.empty) {
          const docs = snap.docs.map(docSnap => {
            const d = docSnap.data();
            const parsed = {
              ...d,
              id: docSnap.id,
              createdAt: d.createdAt?.toDate ? d.createdAt.toDate().toISOString() : d.createdAt || new Date().toISOString(),
              updatedAt: d.updatedAt?.toDate ? d.updatedAt.toDate().toISOString() : d.updatedAt || new Date().toISOString(),
            } as CateringInvoice;
            delete (parsed as any)._isUnsavedDraft;
            return parsed;
          });
          docs.sort((a, b) => new Date(b.updatedAt || 0).getTime() - new Date(a.updatedAt || 0).getTime());
          const remoteLatest = docs[0];
          const localHasSquare = Boolean(foundLocal?.isSentToSquare || foundLocal?.erpSync?.square?.externalInvoiceId || (foundLocal as any)?.squareInvoiceId || foundLocal?.squarePaymentUrl);
          const remoteHasSquare = Boolean(remoteLatest?.isSentToSquare || remoteLatest?.erpSync?.square?.externalInvoiceId || (remoteLatest as any)?.squareInvoiceId || remoteLatest?.squarePaymentUrl);

          if (!foundLocal || (remoteHasSquare && !localHasSquare) || new Date(remoteLatest.updatedAt || 0).getTime() > new Date(foundLocal.updatedAt || 0).getTime()) {
            foundLocal = remoteLatest;
            delete (foundLocal as any)._isUnsavedDraft;
            MEMORY_INVOICES_CACHE.set(remoteLatest.id, remoteLatest);
            const currentLocal = getStored<CateringInvoice>(LOCAL_INVOICES_KEY, SEED_INVOICES);
            const map = new Map<string, CateringInvoice>();
            currentLocal.forEach(inv => {
              if (inv.requestId !== requestId && inv.id !== remoteLatest.id) {
                map.set(inv.id, inv);
              }
            });
            map.set(remoteLatest.id, remoteLatest);
            saveStored(LOCAL_INVOICES_KEY, Array.from(map.values()));
            break;
          }
        }
      } catch (err) {
        console.warn(`Firestore getInvoiceByRequestId (${colName}) failed:`, err);
      }
    }

    if (foundLocal) {
      delete (foundLocal as any)._isUnsavedDraft;
    }
    return foundLocal ? this.normalizeInvoiceSquareUrl(foundLocal) : null;
  },

  async getInvoicesForTruck(truckId: string): Promise<CateringInvoice[]> {
    const deletedIds = getDeletedManualLeadIds();
    const isInvoiceDeleted = (inv: Partial<CateringInvoice> | null | undefined) => {
      if (!inv) return true;
      if (inv.id && deletedIds.has(inv.id)) return true;
      if (inv.requestId && deletedIds.has(inv.requestId)) return true;
      if (inv.bidId && deletedIds.has(inv.bidId)) return true;
      return false;
    };

    const local = getStored<CateringInvoice>(LOCAL_INVOICES_KEY, SEED_INVOICES);
    const truckInvoices = local.filter(
      i => !isInvoiceDeleted(i) && (i.truckId === truckId || i.truckId === 'truck-3' || i.truckId === 'truck-1')
    );
    const map = new Map<string, CateringInvoice>();
    truckInvoices.forEach(i => {
      const clean = { ...i };
      delete (clean as any)._isUnsavedDraft;
      map.set(clean.id, this.normalizeInvoiceSquareUrl(clean)!);
    });

    for (const colName of [INVOICES_COLLECTION, 'catering_invoices']) {
      try {
        const q = query(collection(db, colName), where('truckId', '==', truckId));
        const snap = await getDocs(q);
        if (!snap.empty) {
          snap.docs.forEach(d => {
            const data = d.data();
            const inv = {
              ...data,
              id: d.id,
              createdAt: data.createdAt?.toDate ? data.createdAt.toDate().toISOString() : data.createdAt || new Date().toISOString(),
              updatedAt: data.updatedAt?.toDate ? data.updatedAt.toDate().toISOString() : data.updatedAt || new Date().toISOString(),
            } as CateringInvoice;
            if (isInvoiceDeleted(inv)) {
              deleteDoc(doc(db, colName, d.id)).catch(() => {});
              return;
            }
            delete (inv as any)._isUnsavedDraft;
            const existingLocal = map.get(inv.id);
            const localHasSquare = Boolean(existingLocal?.isSentToSquare || existingLocal?.erpSync?.square?.externalInvoiceId);
            const remoteHasSquare = Boolean(inv.isSentToSquare || inv.erpSync?.square?.externalInvoiceId);
            if (!existingLocal || (remoteHasSquare && !localHasSquare) || new Date(inv.updatedAt || 0).getTime() >= new Date(existingLocal.updatedAt || 0).getTime()) {
              const normalized = this.normalizeInvoiceSquareUrl(inv)!;
              delete (normalized as any)._isUnsavedDraft;
              MEMORY_INVOICES_CACHE.set(normalized.id, normalized);
              map.set(inv.id, normalized);
            }
          });
        }
      } catch (err) {
        console.warn(`Firestore getInvoicesForTruck ${truckId} (${colName}) error:`, err);
      }
    }

    return Array.from(map.values());
  },

  reconcileInvoiceWithBidFinancials(
    existing: CateringInvoice,
    request: CateringRequest | null | undefined,
    bid: CateringBid | null | undefined
  ): CateringInvoice {
    if (!bid) return existing;
    const itemized = this.resolveBidItemizedFinancials(request, bid);

    const itemizedTitles = new Set(
      itemized.lineItems.map(li => String(li.title || (li as any).description || '').trim().toLowerCase())
    );
    const extraInvoiceUpgrades = (existing.lineItems || []).filter(li => {
      const isUpg = Boolean(li.isUpgrade) || li.category === 'upgrade';
      if (!isUpg) return false;
      const liTitle = String(li.title || (li as any).description || '').trim().toLowerCase();
      return !itemizedTitles.has(liTitle);
    });

    const mergedLineItems =
      itemized.lineItems.length > 0
        ? [...itemized.lineItems, ...extraInvoiceUpgrades]
        : existing.lineItems || [];

    const extraSubtotal = extraInvoiceUpgrades.reduce((acc, li) => {
      const qty = Math.max(1, Number(li.quantity ?? 1));
      const unit = Number(li.unitPrice ?? li.price ?? 0);
      return acc + (li.totalPrice !== undefined ? Number(li.totalPrice) : unit * qty);
    }, 0);

    const newSubtotal = Number(((itemized.subtotal || existing.subtotalAmount || 0) + extraSubtotal).toFixed(2));
    const taxRatePct =
      existing.taxRateManualOverride !== undefined
        ? existing.taxRateManualOverride
        : Number(existing.taxRatePct || bid.taxRatePct || 10.2);
    const newTaxAmount = Number(((newSubtotal * taxRatePct) / 100).toFixed(2));
    const newTotalAmount = Number((newSubtotal + newTaxAmount).toFixed(2));
    const is100Upfront = Boolean(
      existing.collect100PercentUpfront ||
      existing.depositPercentage === 100 ||
      existing.brandingConfigSnapshot?.paymentTerms?.collect100PercentUpfront ||
      existing.brandingConfigSnapshot?.paymentTerms?.depositPercentage === 100
    );
    const depositPct = is100Upfront
      ? 100
      : (existing.depositPercentage ??
         existing.brandingConfigSnapshot?.paymentTerms?.depositPercentage ??
         bid.depositRequiredPct ??
         25);
    const newDepositDue = is100Upfront
      ? newTotalAmount
      : existing.isCustomDepositAmount && existing.depositDueAmount !== undefined
      ? Math.min(newTotalAmount, Math.max(0, Number(existing.depositDueAmount)))
      : Number(((newTotalAmount * depositPct) / 100).toFixed(2));
    const newBalanceDue =
      existing.status === 'PAID_IN_FULL' || existing.status === 'paid'
        ? 0
        : existing.status === 'DEPOSIT_PAID'
        ? Number(Math.max(0, newTotalAmount - newDepositDue).toFixed(2))
        : Number(Math.max(0, newTotalAmount - newDepositDue).toFixed(2));

    return {
      ...existing,
      headcount: request?.headcount || existing.headcount || itemized.headcount,
      lineItems: mergedLineItems,
      subtotalAmount: newSubtotal,
      taxRatePct,
      taxAmount: newTaxAmount,
      totalAmount: newTotalAmount,
      depositDueAmount: newDepositDue,
      balanceDueAmount: newBalanceDue,
    };
  },

  async getOrCreateInvoiceForBid(
    request: CateringRequest,
    bid: CateringBid,
    options?: { persistImmediately?: boolean; invoiceCreatedByOwner?: boolean }
  ): Promise<CateringInvoice> {
    let existing = await this.getInvoiceByRequestId(request.id);
    if (!existing && bid?.id) {
      existing = await this.getInvoiceByManualQuoteId(bid.id, request.id);
    }
    if (!existing && bid?.truckId) {
      for (const colName of [INVOICES_COLLECTION, 'catering_invoices']) {
        try {
          const directId = `inv-${request.id}-${bid.truckId}`;
          const docSnap = await getDoc(doc(db, colName, directId));
          if (docSnap.exists()) {
            const d = docSnap.data();
            existing = {
              ...d,
              id: docSnap.id,
              createdAt: d.createdAt?.toDate ? d.createdAt.toDate().toISOString() : d.createdAt || new Date().toISOString(),
              updatedAt: d.updatedAt?.toDate ? d.updatedAt.toDate().toISOString() : d.updatedAt || new Date().toISOString(),
            } as CateringInvoice;
            delete (existing as any)._isUnsavedDraft;
            break;
          }
        } catch (err) {
          // ignore direct ID lookup warning
        }
      }
    }
    if (existing) {
      delete (existing as any)._isUnsavedDraft;
      const reconciled = this.reconcileInvoiceWithBidFinancials(existing, request, bid);
      if (options?.invoiceCreatedByOwner) {
        (reconciled as any).invoiceCreatedByOwner = true;
        (reconciled as any).ownerVerifiedEvent = true;
      }
      return this.normalizeInvoiceSquareUrl(reconciled)!;
    }
    return await this.generateInvoiceForAwardedBid(request, bid, options);
  },

  async getInvoiceByManualQuoteId(quoteId: string, leadId?: string): Promise<CateringInvoice | null> {
    const local = getStored<CateringInvoice>(LOCAL_INVOICES_KEY, SEED_INVOICES);
    const matches = local.filter(
      i =>
        (quoteId && (i.bidId === quoteId || i.id === `inv-mq-${quoteId}` || i.id === `quote-mq-${quoteId}` || i.id === quoteId.replace(/^quote-/, 'inv-'))) ||
        (leadId && i.requestId === leadId)
    );
    matches.sort((a, b) => new Date(b.updatedAt || 0).getTime() - new Date(a.updatedAt || 0).getTime());
    let foundLocal = matches[0] ? { ...matches[0] } : null;
    if (foundLocal) {
      delete (foundLocal as any)._isUnsavedDraft;
    }

    for (const colName of [INVOICES_COLLECTION, 'catering_invoices']) {
      try {
        if (quoteId) {
          const q = query(collection(db, colName), where('bidId', '==', quoteId));
          const snap = await getDocs(q);
          if (!snap.empty) {
            const docs = snap.docs.map(docSnap => {
              const d = docSnap.data();
              const parsed = {
                ...d,
                id: docSnap.id,
                createdAt: d.createdAt?.toDate ? d.createdAt.toDate().toISOString() : d.createdAt || new Date().toISOString(),
                updatedAt: d.updatedAt?.toDate ? d.updatedAt.toDate().toISOString() : d.updatedAt || new Date().toISOString(),
              } as CateringInvoice;
              delete (parsed as any)._isUnsavedDraft;
              return parsed;
            });
            docs.sort((a, b) => new Date(b.updatedAt || 0).getTime() - new Date(a.updatedAt || 0).getTime());
            const remoteLatest = docs[0];
            const localHasSquare = Boolean(foundLocal?.isSentToSquare || foundLocal?.erpSync?.square?.externalInvoiceId || (foundLocal as any)?.squareInvoiceId);
            const remoteHasSquare = Boolean(remoteLatest?.isSentToSquare || remoteLatest?.erpSync?.square?.externalInvoiceId || (remoteLatest as any)?.squareInvoiceId);

            if (!foundLocal || (remoteHasSquare && !localHasSquare) || new Date(remoteLatest.updatedAt || 0).getTime() > new Date(foundLocal.updatedAt || 0).getTime()) {
              foundLocal = remoteLatest;
              delete (foundLocal as any)._isUnsavedDraft;
              MEMORY_INVOICES_CACHE.set(remoteLatest.id, remoteLatest);
              const currentLocal = getStored<CateringInvoice>(LOCAL_INVOICES_KEY, SEED_INVOICES);
              const map = new Map<string, CateringInvoice>();
              currentLocal.forEach(inv => {
                if (inv.bidId !== quoteId && inv.id !== remoteLatest.id) {
                  map.set(inv.id, inv);
                }
              });
              map.set(remoteLatest.id, remoteLatest);
              saveStored(LOCAL_INVOICES_KEY, Array.from(map.values()));
              break;
            }
          }
        }
        if (leadId && (!foundLocal || !foundLocal.isSentToSquare)) {
          const qLead = query(collection(db, colName), where('requestId', '==', leadId));
          const snapLead = await getDocs(qLead);
          if (!snapLead.empty) {
            const docsLead = snapLead.docs.map(docSnap => {
              const d = docSnap.data();
              const parsed = {
                ...d,
                id: docSnap.id,
                createdAt: d.createdAt?.toDate ? d.createdAt.toDate().toISOString() : d.createdAt || new Date().toISOString(),
                updatedAt: d.updatedAt?.toDate ? d.updatedAt.toDate().toISOString() : d.updatedAt || new Date().toISOString(),
              } as CateringInvoice;
              delete (parsed as any)._isUnsavedDraft;
              return parsed;
            });
            docsLead.sort((a, b) => new Date(b.updatedAt || 0).getTime() - new Date(a.updatedAt || 0).getTime());
            const remoteLatest = docsLead[0];
            const localHasSquare = Boolean(foundLocal?.isSentToSquare || foundLocal?.erpSync?.square?.externalInvoiceId || (foundLocal as any)?.squareInvoiceId);
            const remoteHasSquare = Boolean(remoteLatest?.isSentToSquare || remoteLatest?.erpSync?.square?.externalInvoiceId || (remoteLatest as any)?.squareInvoiceId);

            if (!foundLocal || (remoteHasSquare && !localHasSquare) || new Date(remoteLatest.updatedAt || 0).getTime() > new Date(foundLocal.updatedAt || 0).getTime()) {
              foundLocal = remoteLatest;
              delete (foundLocal as any)._isUnsavedDraft;
              MEMORY_INVOICES_CACHE.set(remoteLatest.id, remoteLatest);
              const currentLocal = getStored<CateringInvoice>(LOCAL_INVOICES_KEY, SEED_INVOICES);
              const map = new Map<string, CateringInvoice>();
              currentLocal.forEach(inv => {
                if (inv.requestId !== leadId && inv.id !== remoteLatest.id) {
                  map.set(inv.id, inv);
                }
              });
              map.set(remoteLatest.id, remoteLatest);
              saveStored(LOCAL_INVOICES_KEY, Array.from(map.values()));
              break;
            }
          }
        }
      } catch (err) {
        console.warn(`Firestore getInvoiceByManualQuoteId (${colName}) failed:`, err);
      }
    }

    if (foundLocal) {
      delete (foundLocal as any)._isUnsavedDraft;
    }
    return foundLocal ? this.normalizeInvoiceSquareUrl(foundLocal) : null;
  },

  async getOrCreateInvoiceForManualQuote(
    lead: ManualLead,
    quote: ManualQuote,
    options?: { forceOfficialInvoice?: boolean; persistImmediately?: boolean }
  ): Promise<CateringInvoice> {
    const existing = await this.getInvoiceByManualQuoteId(quote.id, lead.id);
    const nowIso = new Date().toISOString();
    
    // Check if either existing invoice or quote record already has Square synchronization
    const hasSquareFromQuote = Boolean(
      (quote as any).isSentToSquare ||
      (quote as any).squareInvoiceId ||
      (quote as any).squarePaymentUrl ||
      existing?.isSentToSquare ||
      existing?.erpSync?.square?.externalInvoiceId ||
      (existing as any)?.squareInvoiceId
    );

    const isOfficial =
      Boolean(options?.forceOfficialInvoice) ||
      hasSquareFromQuote ||
      lead.status === 'WON' ||
      quote.status === 'ACCEPTED' ||
      Boolean(existing?.erpSync?.square?.externalInvoiceId) ||
      (existing?.invoiceNumber ? existing.invoiceNumber.startsWith('INV-') : false);

    const templateConfig = await this.getInvoiceTemplateConfig(quote.truckId);

    let resolvedTruckName = existing?.truckName || 'Food Truck';
    if (!existing?.truckName || existing.truckName === 'Food Truck') {
      try {
        const truckObj = await truckService.getTruckById(quote.truckId);
        if (truckObj?.name) resolvedTruckName = truckObj.name;
      } catch {
        // fallback to default
      }
    }

    const mappedLineItems = (quote.lineItems || []).map(li => ({
      title: li.title,
      price: li.unitPrice,
      description:
        li.description ||
        (li.itemType === 'PACKAGE_EXTRA'
          ? `Upgrade rate: +$${Number(li.unitPrice).toFixed(2)} ${li.unitLabel || ''}`
          : li.title),
      quantity: li.quantity,
      unitPrice: li.unitPrice,
      totalPrice: li.totalPrice,
      unitLabel: li.unitLabel || (li.quantity === 1 && li.itemType !== 'BASE_PACKAGE' ? 'flat fee' : 'per guest'),
      isUpgrade: li.itemType === 'PACKAGE_EXTRA',
      category: (li.itemType === 'PACKAGE_EXTRA'
        ? 'upgrade'
        : li.itemType === 'BASE_PACKAGE'
        ? 'entree'
        : 'service') as 'entree' | 'side' | 'drink' | 'dessert' | 'service' | 'upgrade',
    }));

    const subtotalAmount = Number((quote.subtotalAmount + (quote.adjustmentsAmount || 0)).toFixed(2));
    const taxRatePct =
      existing?.taxRateManualOverride !== undefined
        ? existing.taxRateManualOverride
        : quote.taxRatePct ??
          (quote.subtotalAmount > 0 ? Number(((quote.taxAmount / quote.subtotalAmount) * 100).toFixed(2)) : 10.4);
    const taxAmount =
      existing?.taxRateManualOverride !== undefined
        ? Number(((subtotalAmount * taxRatePct) / 100).toFixed(2))
        : Number(quote.taxAmount || 0);
    const totalAmount =
      existing?.taxRateManualOverride !== undefined
        ? Number((subtotalAmount + taxAmount).toFixed(2))
        : Number(quote.totalAmount || subtotalAmount + taxAmount);

    const depositPct = templateConfig?.paymentTerms?.depositPercentage || 50;
    const depositDueAmount = Number(((totalAmount * depositPct) / 100).toFixed(2));
    const balanceDueAmount = Number((totalAmount - depositDueAmount).toFixed(2));

    const shortCode = quote.id.replace(/[^a-zA-Z0-9]/g, '').slice(-6).toUpperCase() || Date.now().toString().slice(-6);
    const desiredPrefix = isOfficial ? 'INV-MQ-' : 'QUOTE-MQ-';
    let invoiceNumber = existing?.invoiceNumber || `${desiredPrefix}${shortCode}`;
    if (isOfficial && invoiceNumber.startsWith('QUOTE-MQ-')) {
      invoiceNumber = invoiceNumber.replace(/^QUOTE-MQ-/, 'INV-MQ-');
    }

    const resolvedSquareInvoiceId = 
      existing?.erpSync?.square?.externalInvoiceId || 
      (existing as any)?.squareInvoiceId || 
      (quote as any).squareInvoiceId || 
      '';
    const resolvedSquarePaymentUrl = 
      existing?.squarePaymentUrl || 
      existing?.externalPaymentUrl || 
      existing?.erpSync?.square?.paymentUrl || 
      (quote as any).squarePaymentUrl || 
      (quote as any).externalPaymentUrl || 
      (resolvedSquareInvoiceId ? `/api/square/pay-invoice/${encodeURIComponent(resolvedSquareInvoiceId)}` : '');

    const invoiceRecord: CateringInvoice = {
      ...(existing || {}),
      id: existing?.id || `inv-mq-${quote.id}`,
      invoiceNumber,
      requestId: lead.id,
      bidId: quote.id,
      truckId: quote.truckId,
      truckName: resolvedTruckName,
      clientName: existing?.clientName || quote.clientName || lead.clientName,
      clientEmail: existing?.clientEmail || quote.clientEmail || lead.clientEmail,
      clientPhone: existing?.clientPhone || quote.clientPhone || lead.clientPhone || '',
      eventAddress: existing?.eventAddress || quote.eventLocation || lead.eventLocation,
      eventDate: existing?.eventDate || quote.eventDate || lead.eventDate,
      eventTime: existing?.eventTime || lead.serviceTimeWindow || '',
      headcount: existing?.headcount || quote.guestCount || lead.guestCount,
      lineItems: mappedLineItems.length > 0 ? mappedLineItems : existing?.lineItems || [],
      subtotalAmount,
      taxRatePct,
      taxRateManualOverride: existing?.taxRateManualOverride,
      taxJurisdictionName: existing?.taxJurisdictionName || quote.taxJurisdictionName || lead.jurisdictionName || 'Washington State Jurisdiction',
      taxJurisdictionCode: existing?.taxJurisdictionCode || quote.taxJurisdictionCode || lead.locationCode || '',
      stateTaxRatePct: existing?.stateTaxRatePct ?? 6.5,
      localTaxRatePct: existing?.localTaxRatePct ?? Math.max(0, Number((taxRatePct - 6.5).toFixed(2))),
      taxAmount,
      totalAmount,
      depositDueAmount,
      depositDueDate: existing?.depositDueDate || quote.validUntil || lead.eventDate,
      balanceDueAmount,
      balanceDueDate: existing?.balanceDueDate || quote.eventDate || lead.eventDate,
      status: (existing?.status && existing.status !== 'draft')
        ? existing.status
        : hasSquareFromQuote
        ? 'PENDING_PAYMENT'
        : isOfficial
        ? 'ISSUED'
        : 'draft',
      isSentToSquare: hasSquareFromQuote || Boolean(existing?.isSentToSquare),
      paymentStatus: existing?.paymentStatus || (quote as any).paymentStatus || (hasSquareFromQuote ? 'pending' : undefined),
      tags: existing?.tags || (quote as any).tags || (hasSquareFromQuote ? ['Sent To Square', 'Pending Payment'] : undefined),
      externalPaymentUrl: resolvedSquarePaymentUrl || existing?.externalPaymentUrl,
      squarePaymentUrl: resolvedSquarePaymentUrl || existing?.squarePaymentUrl,
      erpSync: existing?.erpSync || (
        resolvedSquareInvoiceId || hasSquareFromQuote ? {
          square: {
            platform: 'square',
            status: 'synced',
            externalInvoiceId: resolvedSquareInvoiceId,
            paymentUrl: resolvedSquarePaymentUrl,
            paymentStatus: (quote as any).paymentStatus || 'pending',
            syncedAt: (quote as any).updatedAt || nowIso,
          },
          lastSyncedAt: (quote as any).updatedAt || nowIso,
        } : undefined
      ),
      paymentTermsNotes:
        existing?.paymentTermsNotes ||
        quote.paymentTermsNotes ||
        '50% deposit required upon quote acceptance to lock calendar slot.',
      brandingConfigSnapshot: existing?.brandingConfigSnapshot || templateConfig,
      createdAt: existing?.createdAt || nowIso,
      updatedAt: nowIso,
      ...((lead as any).companyName || lead.eventType
        ? {
            companyName: (existing as any)?.companyName || (lead as any).companyName || '',
            eventName: (existing as any)?.eventName || lead.eventType || quote.packageNameSnapshot || 'Catering Event',
          }
        : {}),
    } as CateringInvoice;

    if (resolvedSquareInvoiceId) {
      (invoiceRecord as any).squareInvoiceId = resolvedSquareInvoiceId;
      (invoiceRecord as any).externalInvoiceId = resolvedSquareInvoiceId;
    }

    if (!existing && options?.persistImmediately === false) {
      (invoiceRecord as any)._isUnsavedDraft = true;
      return invoiceRecord;
    }

    const storageRecord = prepareInvoiceForStorage(invoiceRecord);
    MEMORY_INVOICES_CACHE.set(storageRecord.id, storageRecord);

    const local = getStored<CateringInvoice>(LOCAL_INVOICES_KEY, SEED_INVOICES);
    const map = new Map<string, CateringInvoice>();
    local.forEach(inv => {
      const isSame = 
        inv.id === storageRecord.id ||
        (inv.invoiceNumber && inv.invoiceNumber === storageRecord.invoiceNumber) ||
        (storageRecord.bidId && inv.bidId === storageRecord.bidId) ||
        (storageRecord.requestId && inv.requestId === storageRecord.requestId);
      if (!isSame) {
        map.set(inv.id, inv);
      }
    });
    map.set(storageRecord.id, storageRecord);
    saveStored(LOCAL_INVOICES_KEY, Array.from(map.values()));

    const sanitized = sanitizeForFirestore({
      ...storageRecord,
      _isUnsavedDraft: false,
    });
    try {
      const docRef = doc(db, INVOICES_COLLECTION, storageRecord.id);
      await setDoc(docRef, {
        ...sanitized,
        updatedAt: serverTimestamp(),
      }, { merge: true });
    } catch (err) {
      console.warn('Firestore save cateringInvoices getOrCreateInvoiceForManualQuote error:', err);
    }
    try {
      await setDoc(doc(db, 'catering_invoices', storageRecord.id), {
        ...sanitized,
        updatedAt: serverTimestamp(),
      }, { merge: true });
    } catch (err) {
      console.warn('Firestore save catering_invoices getOrCreateInvoiceForManualQuote error:', err);
    }

    return storageRecord;
  },

  async notifyFoodieOfIssuedInvoice(
    invoice: CateringInvoice,
    request?: CateringRequest | null,
    triggerType: 'issued' | 'square_sync' = 'issued'
  ): Promise<void> {
    try {
      const dedupeKey = `${invoice.id || invoice.invoiceNumber || invoice.requestId}:${triggerType}`;
      const now = Date.now();
      const prevTime = (this as any)._recentInvoiceNotifMap?.get(dedupeKey) || 0;
      if (now - prevTime < 15000) {
        return;
      }
      if (!(this as any)._recentInvoiceNotifMap) {
        (this as any)._recentInvoiceNotifMap = new Map<string, number>();
      }
      (this as any)._recentInvoiceNotifMap.set(dedupeKey, now);

      let resolvedReq = request || null;
      if (!resolvedReq && invoice.requestId) {
        const localReqs = getStored<CateringRequest>(LOCAL_REQUESTS_KEY, SEED_REQUESTS);
        resolvedReq = localReqs.find(r => r.id === invoice.requestId) || null;
        if (!resolvedReq) {
          resolvedReq = await this.getRequestById(invoice.requestId).catch(() => null);
        }
      }

      const clientEmail = String(
        invoice.clientEmail ||
          resolvedReq?.clientEmail ||
          (resolvedReq as any)?.contactEmail ||
          ''
      ).trim();
      const clientUid = String(
        (resolvedReq as any)?.userId ||
          (resolvedReq as any)?.clientUid ||
          (resolvedReq as any)?.createdByUid ||
          ''
      ).trim();
      const vaultToken = resolvedReq?.clientAccessToken || invoice.requestId || invoice.id;
      const linkUrl = `/catering/view/${vaultToken}`;

      const extSqId = String(
        invoice.erpSync?.square?.externalInvoiceId ||
          (invoice as any).externalInvoiceId ||
          (invoice as any).squareInvoiceId ||
          ''
      ).trim();
      const paymentUrl =
        invoice.externalPaymentUrl ||
        invoice.squarePaymentUrl ||
        invoice.erpSync?.square?.paymentUrl ||
        `/api/square/pay-invoice/${encodeURIComponent(extSqId || invoice.id || invoice.invoiceNumber)}`;

      const totalFormatted = Number(invoice.totalAmount || 0).toLocaleString(undefined, {
        minimumFractionDigits: 2,
        maximumFractionDigits: 2,
      });
      const depositFormatted = Number(
        invoice.depositDueAmount || Number(invoice.totalAmount || 0) * 0.5
      ).toLocaleString(undefined, {
        minimumFractionDigits: 2,
        maximumFractionDigits: 2,
      });

      await notificationService.createNotification({
        recipientId: clientEmail || clientUid || 'all',
        recipientRole: 'client',
        type: 'invoice_issued',
        title:
          triggerType === 'square_sync'
            ? `💳 Invoice Ready for Payment: ${invoice.truckName || 'Food Truck Vendor'}`
            : `💳 Official Invoice Issued: ${invoice.truckName || 'Food Truck Vendor'}`,
        message: `${invoice.truckName || 'Your selected food truck'} has issued official Invoice #${invoice.invoiceNumber || invoice.id} ($${totalFormatted} total · $${depositFormatted} deposit) for your event. Click "Pay Invoice Now" in your Client Event Vault.`,
        requestId: invoice.requestId || resolvedReq?.id || '',
        bidId: invoice.bidId,
        linkUrl,
        clientEmail: clientEmail ? clientEmail.toLowerCase() : undefined,
        clientUid: clientUid || undefined,
        invoiceId: invoice.id,
        invoiceNumber: invoice.invoiceNumber,
        amount: Number(invoice.totalAmount || 0),
        truckName: invoice.truckName,
        paymentUrl,
      });
    } catch (err) {
      console.warn('[CateringService] Failed to notify foodie of issued invoice:', err);
    }
  },

  async updateInvoiceDetails(invoice: CateringInvoice): Promise<CateringInvoice> {
    const nowIso = new Date().toISOString();
    const local = getStored<CateringInvoice>(LOCAL_INVOICES_KEY, SEED_INVOICES);
    const existingRecord = local.find(
      inv =>
        inv.id === invoice.id ||
        (invoice.invoiceNumber && inv.invoiceNumber === invoice.invoiceNumber) ||
        (invoice.bidId && inv.bidId === invoice.bidId) ||
        (invoice.requestId && inv.requestId === invoice.requestId)
    );
    const wasAlreadyOwnerIssued = Boolean(
      existingRecord &&
        ((existingRecord as any).invoiceCreatedByOwner ||
          existingRecord.status === 'ISSUED' ||
          existingRecord.status === 'PENDING_PAYMENT' ||
          existingRecord.isSentToSquare)
    );

    const rawUpdated: CateringInvoice = {
      ...invoice,
      status: (!invoice.status || invoice.status === 'draft') ? ('ISSUED' as any) : invoice.status,
      updatedAt: nowIso
    };
    (rawUpdated as any).invoiceCreatedByOwner = true;
    (rawUpdated as any).ownerVerifiedEvent = true;
    const updated = prepareInvoiceForStorage(rawUpdated);
    (updated as any).invoiceCreatedByOwner = true;
    (updated as any).ownerVerifiedEvent = true;
    MEMORY_INVOICES_CACHE.set(updated.id, updated);

    const map = new Map<string, CateringInvoice>();
    local.forEach(inv => {
      const isSame = 
        inv.id === updated.id ||
        (inv.invoiceNumber && inv.invoiceNumber === updated.invoiceNumber) ||
        (updated.bidId && inv.bidId === updated.bidId) ||
        (updated.requestId && inv.requestId === updated.requestId);
      if (!isSame) {
        map.set(inv.id, inv);
      }
    });
    map.set(updated.id, updated);
    saveStored(LOCAL_INVOICES_KEY, Array.from(map.values()));

    const sanitized = sanitizeForFirestore({
      ...updated,
      invoiceCreatedByOwner: true,
      ownerVerifiedEvent: true,
      _isUnsavedDraft: false,
    });
    try {
      const docRef = doc(db, INVOICES_COLLECTION, updated.id);
      await setDoc(docRef, {
        ...sanitized,
        updatedAt: serverTimestamp()
      }, { merge: true });
    } catch (err) {
      console.warn('Firestore updateInvoiceDetails cateringInvoices error:', err);
    }
    try {
      const snakeDocRef = doc(db, 'catering_invoices', updated.id);
      await setDoc(snakeDocRef, {
        ...sanitized,
        updatedAt: serverTimestamp()
      }, { merge: true });
    } catch (err) {
      console.warn('Firestore updateInvoiceDetails catering_invoices error:', err);
    }

    // Also mark the linked CateringRequest and CateringBid as ownerVerifiedEvent & invoiceCreatedByOwner
    if (updated.requestId) {
      try {
        const localReqs = getStored<CateringRequest>(LOCAL_REQUESTS_KEY, SEED_REQUESTS);
        const updatedReqs = localReqs.map(r =>
          r.id === updated.requestId
            ? ({
                ...r,
                ownerVerifiedEvent: true,
                invoiceCreatedByOwner: true,
                officialInvoiceId: updated.id,
                updatedAt: nowIso,
              } as CateringRequest)
            : r
        );
        saveStored(LOCAL_REQUESTS_KEY, updatedReqs);

        await setDoc(
          doc(db, REQUESTS_COLLECTION, updated.requestId),
          {
            ownerVerifiedEvent: true,
            invoiceCreatedByOwner: true,
            officialInvoiceId: updated.id,
            updatedAt: serverTimestamp(),
          },
          { merge: true }
        ).catch(() => {});
        await setDoc(
          doc(db, 'catering_requests', updated.requestId),
          {
            ownerVerifiedEvent: true,
            invoiceCreatedByOwner: true,
            officialInvoiceId: updated.id,
            updatedAt: serverTimestamp(),
          },
          { merge: true }
        ).catch(() => {});
      } catch {
        // non-fatal
      }
    }

    if (updated.bidId) {
      try {
        const localBids = getStored<CateringBid>(LOCAL_BIDS_KEY, SEED_BIDS);
        saveStored(
          LOCAL_BIDS_KEY,
          localBids.map(b =>
            b.id === updated.bidId
              ? ({
                  ...b,
                  lineItems: updated.lineItems || b.lineItems,
                  totalBidAmount: updated.subtotalAmount || b.totalBidAmount,
                  ownerVerifiedEvent: true,
                  invoiceCreatedByOwner: true,
                  updatedAt: nowIso,
                } as CateringBid)
              : b
          )
        );
        await setDoc(
          doc(db, BIDS_COLLECTION, updated.bidId),
          sanitizeForFirestore({
            lineItems: updated.lineItems,
            totalBidAmount: updated.subtotalAmount,
            ownerVerifiedEvent: true,
            invoiceCreatedByOwner: true,
            updatedAt: serverTimestamp(),
          }),
          { merge: true }
        ).catch(() => {});
      } catch {
        // non-fatal
      }
    }

    // Also synchronize linked ManualQuote and ManualLead if this invoice belongs to the Manual Bidding pipeline
    try {
      const deletedIds = getDeletedManualLeadIds();
      if (
        (updated.id && deletedIds.has(updated.id)) ||
        (updated.requestId && deletedIds.has(updated.requestId)) ||
        (updated.bidId && deletedIds.has(updated.bidId))
      ) {
        return updated;
      }

      const localQuotes = getStored<ManualQuote>(LOCAL_MANUAL_QUOTES_KEY, SEED_MANUAL_QUOTES);
      const matchedQuote = localQuotes.find(q => 
        !deletedIds.has(q.id) &&
        !deletedIds.has(q.leadId) &&
        (q.id === updated.bidId || 
         q.leadId === updated.requestId ||
         (updated.id && updated.id.includes(q.id)))
      );
      if (matchedQuote) {
        const sqId = updated.erpSync?.square?.externalInvoiceId || (updated as any).squareInvoiceId || (matchedQuote as any).squareInvoiceId;
        const sqUrl = updated.squarePaymentUrl || updated.externalPaymentUrl || (matchedQuote as any).squarePaymentUrl;
        const isSquareSynced = Boolean(updated.isSentToSquare || sqId || (matchedQuote as any).isSentToSquare);
        const updatedQuote: ManualQuote = {
          ...matchedQuote,
          clientName: updated.clientName || matchedQuote.clientName,
          clientEmail: updated.clientEmail || matchedQuote.clientEmail,
          clientPhone: updated.clientPhone || matchedQuote.clientPhone,
          eventLocation: updated.eventAddress || matchedQuote.eventLocation,
          eventDate: updated.eventDate || matchedQuote.eventDate,
          guestCount: updated.headcount || matchedQuote.guestCount,
          taxRatePct: updated.taxRatePct,
          taxJurisdictionName: updated.taxJurisdictionName || matchedQuote.taxJurisdictionName,
          taxJurisdictionCode: updated.taxJurisdictionCode || matchedQuote.taxJurisdictionCode,
          taxAmount: updated.taxAmount,
          totalAmount: updated.totalAmount,
          paymentTermsNotes: updated.paymentTermsNotes || matchedQuote.paymentTermsNotes,
          squarePaymentUrl: sqUrl,
          externalPaymentUrl: sqUrl,
          isSentToSquare: isSquareSynced,
          squareInvoiceId: sqId,
          paymentStatus: updated.paymentStatus || (matchedQuote as any).paymentStatus || (isSquareSynced ? 'pending' : undefined),
          tags: updated.tags || (matchedQuote as any).tags || (isSquareSynced ? ['Sent To Square', 'Pending Payment'] : undefined),
          updatedAt: nowIso,
        };
        saveStored(
          LOCAL_MANUAL_QUOTES_KEY,
          localQuotes.map(q => (q.id === matchedQuote.id ? updatedQuote : q))
        );
        try {
          const sanitizedQuote = sanitizeForFirestore(updatedQuote);
          await setDoc(doc(db, MANUAL_QUOTES_COLLECTION, matchedQuote.id), {
            ...sanitizedQuote,
            updatedAt: serverTimestamp(),
          }, { merge: true });
        } catch {
          // non-fatal
        }
      }

      const localLeads = getStored<ManualLead>(LOCAL_MANUAL_LEADS_KEY, SEED_MANUAL_LEADS);
      const matchedLead = localLeads.find(
        l =>
          !deletedIds.has(l.id) &&
          (l.id === updated.requestId || (matchedQuote && l.id === matchedQuote.leadId))
      );
      if (matchedLead) {
        const updatedLead: ManualLead = {
          ...matchedLead,
          clientName: updated.clientName || matchedLead.clientName,
          clientEmail: updated.clientEmail || matchedLead.clientEmail,
          clientPhone: updated.clientPhone || matchedLead.clientPhone,
          eventLocation: updated.eventAddress || matchedLead.eventLocation,
          eventDate: updated.eventDate || matchedLead.eventDate,
          guestCount: updated.headcount || matchedLead.guestCount,
          taxRatePct: updated.taxRatePct,
          jurisdictionName: updated.taxJurisdictionName || matchedLead.jurisdictionName,
          locationCode: updated.taxJurisdictionCode || matchedLead.locationCode,
          updatedAt: nowIso,
        };
        saveStored(
          LOCAL_MANUAL_LEADS_KEY,
          localLeads.map(l => (l.id === matchedLead.id ? updatedLead : l))
        );
        try {
          const sanitizedLead = sanitizeForFirestore(updatedLead);
          await setDoc(doc(db, MANUAL_LEADS_COLLECTION, matchedLead.id), {
            ...sanitizedLead,
            updatedAt: serverTimestamp(),
          }, { merge: true });
        } catch {
          // non-fatal
        }
      }
    } catch (syncErr) {
      console.warn('Manual quote/lead sync after invoice edit notice:', syncErr);
    }

    if (!wasAlreadyOwnerIssued) {
      await this.notifyFoodieOfIssuedInvoice(updated, null, 'issued');
    }

    return updated;
  },

  async getAllInvoices(ownerTruckIds?: string[]): Promise<CateringInvoice[]> {
    const local = getStored<CateringInvoice>(LOCAL_INVOICES_KEY, SEED_INVOICES);
    const map = new Map<string, CateringInvoice>();
    local.forEach(inv => map.set(inv.id || inv.invoiceNumber, inv));

    for (const colName of [INVOICES_COLLECTION, 'catering_invoices']) {
      try {
        const snap = await getDocs(collection(db, colName));
        snap.docs.forEach(d => {
          const data = d.data();
          const inv: CateringInvoice = {
            ...data,
            id: d.id || data.id || data.invoiceNumber,
            createdAt: data.createdAt?.toDate ? data.createdAt.toDate().toISOString() : data.createdAt || new Date().toISOString(),
            updatedAt: data.updatedAt?.toDate ? data.updatedAt.toDate().toISOString() : data.updatedAt || new Date().toISOString(),
          } as CateringInvoice;
          map.set(inv.id, inv);
        });
      } catch (err) {
        console.warn(`Firestore getAllInvoices (${colName}) fallback:`, err);
      }
    }

    // Cross-reference cateringRequests, manualQuotes, and manualLeads to enrich customer details
    const requestsMap = new Map<string, any>();
    const quotesMap = new Map<string, any>();
    const leadsMap = new Map<string, any>();

    try {
      const [reqs, mqSnap, mlSnap] = await Promise.allSettled([
        this.getAllRequests(),
        getDocs(collection(db, MANUAL_QUOTES_COLLECTION)),
        getDocs(collection(db, MANUAL_LEADS_COLLECTION)),
      ]);

      if (reqs.status === 'fulfilled') {
        reqs.value.forEach(r => requestsMap.set(r.id, r));
      }
      if (mqSnap.status === 'fulfilled') {
        mqSnap.value.docs.forEach(d => quotesMap.set(d.id, { id: d.id, ...d.data() }));
      }
      if (mlSnap.status === 'fulfilled') {
        mlSnap.value.docs.forEach(d => leadsMap.set(d.id, { id: d.id, ...d.data() }));
      }
    } catch (enrichErr) {
      console.warn('Non-fatal invoice customer enrichment notice:', enrichErr);
    }

    const isPlaceholderName = (n?: string) => {
      if (!n || !n.trim()) return true;
      const lower = n.trim().toLowerCase();
      return (
        lower === 'pacific rim corporate tech summit' ||
        lower === 'corporate event client' ||
        lower === 'valued client' ||
        lower === 'catering client' ||
        lower === 'event host'
      );
    };

    const isPlaceholderEmail = (e?: string) => {
      if (!e || !e.trim()) return true;
      const lower = e.trim().toLowerCase();
      return (
        lower === 'catering-client@example.com' ||
        lower === 'billing@clientcompany.com' ||
        lower === 'client@example.com'
      );
    };

    // Enrich existing invoices with linked customer data
    for (const [key, inv] of map.entries()) {
      const invAny = inv as any;
      const linkedReq = (inv.requestId && requestsMap.get(inv.requestId)) || null;
      const linkedQuote = (inv.bidId && quotesMap.get(inv.bidId)) || null;
      const linkedLead =
        (inv.requestId && leadsMap.get(inv.requestId)) ||
        (linkedQuote?.leadId && leadsMap.get(linkedQuote.leadId)) ||
        null;

      const candidateNames = [
        !isPlaceholderName(inv.clientName) ? inv.clientName : '',
        invAny.contactName,
        invAny.customerName,
        invAny.organizerName,
        linkedQuote?.clientName,
        linkedLead?.clientName,
        linkedReq?.clientName,
        linkedReq?.organizerName,
        inv.clientName,
      ]
        .map(v => String(v || '').trim())
        .filter(Boolean);

      const candidateEmails = [
        !isPlaceholderEmail(inv.clientEmail) ? inv.clientEmail : '',
        invAny.contactEmail,
        invAny.customerEmail,
        invAny.organizerEmail,
        linkedQuote?.clientEmail,
        linkedLead?.clientEmail,
        linkedReq?.clientEmail,
        linkedReq?.organizerEmail,
        inv.clientEmail,
      ]
        .map(v => String(v || '').trim())
        .filter(Boolean);

      const candidatePhones = [
        inv.clientPhone && inv.clientPhone !== '(206) 555-0199' ? inv.clientPhone : '',
        invAny.contactPhone,
        invAny.customerPhone,
        invAny.organizerPhone,
        linkedQuote?.clientPhone,
        linkedLead?.clientPhone,
        linkedReq?.clientPhone,
        linkedReq?.organizerPhone,
        inv.clientPhone,
      ]
        .map(v => String(v || '').trim())
        .filter(Boolean);

      const candidateAddresses = [
        inv.eventAddress,
        invAny.eventLocation,
        linkedQuote?.eventLocation,
        linkedLead?.eventLocation,
        linkedReq?.eventAddress,
      ]
        .map(v => String(v || '').trim())
        .filter(Boolean);

      const candidateEventNames = [
        invAny.eventName,
        invAny.eventTitle,
        linkedReq?.eventTitle,
        linkedReq?.eventType,
        linkedLead?.eventName,
        linkedQuote?.packageNameSnapshot,
      ]
        .map(v => String(v || '').trim())
        .filter(Boolean);

      const candidateCompanies = [
        invAny.companyName,
        invAny.organizationName,
        linkedReq?.companyName,
        linkedReq?.organizationName,
        linkedLead?.companyName,
      ]
        .map(v => String(v || '').trim())
        .filter(Boolean);

      const extSqId = String(inv.erpSync?.square?.externalInvoiceId || (inv as any).externalInvoiceId || '').trim();
      const rawPayUrl = String(inv.externalPaymentUrl || inv.erpSync?.square?.paymentUrl || '').trim();
      const simMatch = rawPayUrl.match(/\/pay-invoice\/(inv_[a-zA-Z0-9_\-]+)/);
      const normalizedPayUrl = extSqId.startsWith('inv_')
        ? `/api/square/pay-invoice/${encodeURIComponent(extSqId)}`
        : simMatch && simMatch[1]
        ? `/api/square/pay-invoice/${encodeURIComponent(simMatch[1])}`
        : rawPayUrl;

      map.set(key, {
        ...inv,
        clientName: candidateNames[0] || 'Catering Client',
        clientEmail: candidateEmails[0] || '',
        clientPhone: candidatePhones[0] || '',
        eventAddress: candidateAddresses[0] || inv.eventAddress || '',
        ...(normalizedPayUrl ? { externalPaymentUrl: normalizedPayUrl } : {}),
        ...(inv.erpSync?.square && normalizedPayUrl
          ? {
              erpSync: {
                ...inv.erpSync,
                square: {
                  ...inv.erpSync.square,
                  paymentUrl: normalizedPayUrl,
                },
              },
            }
          : {}),
        ...(candidateEventNames[0] ? { eventName: candidateEventNames[0] } : {}),
        ...(candidateCompanies[0] ? { companyName: candidateCompanies[0] } : {}),
      } as CateringInvoice);
    }

    let all = Array.from(map.values());
    if (ownerTruckIds && ownerTruckIds.length > 0) {
      const idSet = new Set(ownerTruckIds.map(id => String(id).toLowerCase()));
      const filtered = all.filter(inv => inv.truckId && idSet.has(String(inv.truckId).toLowerCase()));
      if (filtered.length > 0) {
        all = filtered;
      }
    }

    return all.sort((a, b) => new Date(b.createdAt || 0).getTime() - new Date(a.createdAt || 0).getTime());
  },

  async transferInvoiceToSquare(
    invoice: CateringInvoice,
    ownerId?: string,
    options?: { forceResync?: boolean; locationId?: string }
  ): Promise<{ invoice: CateringInvoice; syncResult: any }> {
    let resolvedOwnerId = String(ownerId || (invoice as any).ownerId || auth?.currentUser?.uid || '').trim();
    let savedSquareAccessToken = '';
    let savedSquareEnvironment: 'sandbox' | 'production' | undefined = undefined;
    let savedSquareLocationId = String(options?.locationId || (invoice as any).squareLocationId || '').trim();

    // Check Firestore owners collection or localStorage for owner's Square configuration
    try {
      if (!resolvedOwnerId && invoice.truckId) {
        const truckObj = await truckService.getTruckById(String(invoice.truckId));
        if (truckObj?.ownerId) {
          resolvedOwnerId = String(truckObj.ownerId).trim();
        }
        if (!savedSquareLocationId && (truckObj as any)?.squareLocationId) {
          savedSquareLocationId = String((truckObj as any).squareLocationId).trim();
        }
      }
      if (resolvedOwnerId) {
        const ownerSnap = await getDoc(doc(db, 'owners', resolvedOwnerId));
        if (ownerSnap.exists()) {
          const sqCfg = ownerSnap.data()?.squareConfig;
          if (sqCfg) {
            if (sqCfg.accessToken) savedSquareAccessToken = String(sqCfg.accessToken).trim();
            if (sqCfg.environment) savedSquareEnvironment = sqCfg.environment;
            if (!savedSquareLocationId && sqCfg.locationId) {
              savedSquareLocationId = String(sqCfg.locationId).trim();
            }
          }
        }
      }
    } catch {
      // non-fatal owner config lookup
    }

    const endpoint = resolvedOwnerId
      ? `/api/owner/${encodeURIComponent(resolvedOwnerId)}/square/push-invoice`
      : '/api/square/push-invoice';

    // Resolve any linked request/quote/lead customer details if invoice fields are missing or generic
    const invAny = invoice as any;
    let resolvedClientName = String(invoice.clientName || invAny.contactName || invAny.customerName || invAny.organizerName || '').trim();
    let resolvedClientEmail = String(invoice.clientEmail || invAny.contactEmail || invAny.customerEmail || invAny.organizerEmail || '').trim();
    let resolvedClientPhone = String(invoice.clientPhone || invAny.contactPhone || invAny.customerPhone || invAny.organizerPhone || '').trim();
    let resolvedEventAddress = String(invoice.eventAddress || invAny.eventLocation || '').trim();
    let resolvedCompanyName = String(invAny.companyName || invAny.organizationName || '').trim();
    let resolvedEventName = String(invAny.eventName || invAny.eventTitle || '').trim();

    if (
      invoice.requestId &&
      (!resolvedClientName ||
        resolvedClientName.toLowerCase() === 'pacific rim corporate tech summit' ||
        !resolvedClientEmail ||
        !resolvedClientPhone)
    ) {
      try {
        const linkedReq = await this.getRequestById(invoice.requestId);
        if (linkedReq) {
          const reqAny = linkedReq as any;
          if (!resolvedClientName || resolvedClientName.toLowerCase() === 'pacific rim corporate tech summit') {
            resolvedClientName = linkedReq.clientName || reqAny.organizerName || resolvedClientName;
          }
          if (!resolvedClientEmail) {
            resolvedClientEmail = linkedReq.clientEmail || reqAny.organizerEmail || resolvedClientEmail;
          }
          if (!resolvedClientPhone) {
            resolvedClientPhone = linkedReq.clientPhone || reqAny.organizerPhone || resolvedClientPhone;
          }
          if (!resolvedEventAddress) {
            resolvedEventAddress = linkedReq.eventAddress || resolvedEventAddress;
          }
          if (!resolvedEventName) {
            resolvedEventName = linkedReq.eventTitle || linkedReq.eventType || resolvedEventName;
          }
          if (!resolvedCompanyName) {
            resolvedCompanyName = reqAny.companyName || reqAny.organizationName || '';
          }
        }
      } catch (e) {
        // non-fatal lookup
      }
    }

    // Fallback to ManualQuote and ManualLead if this is a Manual Bidding invoice
    if (!resolvedClientName || !resolvedClientEmail || !resolvedClientPhone || !resolvedEventAddress) {
      try {
        const localQuotes = getStored<ManualQuote>(LOCAL_MANUAL_QUOTES_KEY, SEED_MANUAL_QUOTES);
        const linkedQuote = localQuotes.find(q => q.id === invoice.bidId || q.leadId === invoice.requestId);
        if (linkedQuote) {
          if (!resolvedClientName) resolvedClientName = linkedQuote.clientName || resolvedClientName;
          if (!resolvedClientEmail) resolvedClientEmail = linkedQuote.clientEmail || resolvedClientEmail;
          if (!resolvedClientPhone) resolvedClientPhone = linkedQuote.clientPhone || resolvedClientPhone;
          if (!resolvedEventAddress) resolvedEventAddress = linkedQuote.eventLocation || resolvedEventAddress;
          if (!resolvedEventName) resolvedEventName = linkedQuote.eventType || linkedQuote.packageNameSnapshot || resolvedEventName;
        }

        const localLeads = getStored<ManualLead>(LOCAL_MANUAL_LEADS_KEY, SEED_MANUAL_LEADS);
        const linkedLead = localLeads.find(l => l.id === invoice.requestId || (linkedQuote && l.id === linkedQuote.leadId));
        if (linkedLead) {
          if (!resolvedClientName) resolvedClientName = linkedLead.clientName || resolvedClientName;
          if (!resolvedClientEmail) resolvedClientEmail = linkedLead.clientEmail || resolvedClientEmail;
          if (!resolvedClientPhone) resolvedClientPhone = linkedLead.clientPhone || resolvedClientPhone;
          if (!resolvedEventAddress) resolvedEventAddress = linkedLead.eventLocation || resolvedEventAddress;
          if (!resolvedEventName) resolvedEventName = linkedLead.eventType || resolvedEventName;
          if (!resolvedCompanyName) resolvedCompanyName = (linkedLead as any).companyName || '';
        }
      } catch (e) {
        // non-fatal manual lookup
      }
    }

    // Reconcile invoice lineItems and totals with latest linked CateringBid or ManualQuote
    // so any added Optional Upgrades or Add-Ons are guaranteed to be sent to Square on sync/re-sync!
    let reconciledInvoice = { ...invoice };
    try {
      if (reconciledInvoice.requestId || reconciledInvoice.bidId) {
        const allBids = await this.getAllBids();
        const linkedBid = allBids.find(
          b =>
            (reconciledInvoice.bidId && b.id === reconciledInvoice.bidId) ||
            (reconciledInvoice.requestId &&
              b.requestId === reconciledInvoice.requestId &&
              (!reconciledInvoice.truckId || b.truckId === reconciledInvoice.truckId))
        );
        if (linkedBid) {
          const linkedReq = reconciledInvoice.requestId
            ? await this.getRequestById(reconciledInvoice.requestId)
            : null;
          reconciledInvoice = this.reconcileInvoiceWithBidFinancials(reconciledInvoice, linkedReq, linkedBid);
        } else {
          const localQuotes = getStored<ManualQuote>(LOCAL_MANUAL_QUOTES_KEY, SEED_MANUAL_QUOTES);
          const linkedQuote = localQuotes.find(
            q => q.id === reconciledInvoice.bidId || q.leadId === reconciledInvoice.requestId
          );
          if (linkedQuote) {
            const guestCount = Math.max(1, Number(reconciledInvoice.headcount || linkedQuote.guestCount) || 1);
            const selectedUpsellSet = new Set(linkedQuote.selectedUpsellIds || []);
            const chosenTier =
              linkedQuote.packageOptions?.find(opt => opt.id === linkedQuote.selectedPackageOptionId) ||
              linkedQuote.packageOptions?.find(opt => opt.isRecommended) ||
              linkedQuote.packageOptions?.[0];
            const baseRate = chosenTier
              ? Number(chosenTier.basePricePerPerson)
              : Number(linkedQuote.basePerHeadRate || 0);
            const pkgName = chosenTier
              ? chosenTier.tierName
                ? `${chosenTier.tierName} — ${chosenTier.packageName}`
                : chosenTier.packageName
              : linkedQuote.packageNameSnapshot || 'Catering Package';
            const baseTotal = Number((baseRate * guestCount).toFixed(2));

            const rebuiltItems: CateringLineItem[] = [
              {
                title: `${pkgName} ($${baseRate.toFixed(2)}/guest × ${guestCount} guests)`,
                price: baseRate,
                unitPrice: baseRate,
                quantity: guestCount,
                totalPrice: baseTotal,
                unitLabel: 'per guest',
                category: 'entree',
                description: chosenTier?.description || `Base catering package for ${guestCount} guests`,
              },
            ];

            let extrasSum = 0;
            const quoteUpgradeNames = new Set<string>();
            (linkedQuote.selectedExtras || []).forEach(extra => {
              const isIncluded = extra.inclusionMode === 'INCLUDED';
              const isSelected =
                Boolean(extra.selected) ||
                Boolean(extra.clientSelected) ||
                isIncluded ||
                selectedUpsellSet.has(extra.id);
              if (!isSelected) return;

              const isFlat =
                extra.calculation_type === 'flat_fee' ||
                (extra.unitLabel || '').toLowerCase().includes('flat');
              const unitPrice = Number(extra.unit_price ?? extra.pricePerUnit ?? 0);
              const qty = isFlat ? 1 : guestCount;
              const tot = Number((isFlat ? unitPrice : unitPrice * guestCount).toFixed(2));
              extrasSum += tot;
              quoteUpgradeNames.add(extra.name.trim().toLowerCase());

              const suffix = isFlat
                ? `+$${unitPrice.toFixed(2)} flat fee`
                : `+$${unitPrice.toFixed(2)}/guest × ${guestCount} guests`;
              rebuiltItems.push({
                title: `${isIncluded ? 'Included Add-On' : 'Selected Upgrade'}: ${extra.name} (${suffix})`,
                price: unitPrice,
                unitPrice,
                quantity: qty,
                totalPrice: tot,
                unitLabel: isFlat ? 'flat fee' : 'per guest',
                isUpgrade: true,
                category: 'upgrade',
                description: extra.description ? `${extra.description} — ${suffix}` : `Optional upgrade (${suffix})`,
              });
            });

            (reconciledInvoice.lineItems || []).forEach(li => {
              const isUpg = Boolean(li.isUpgrade) || li.category === 'upgrade';
              if (!isUpg) return;
              const lower = li.title.toLowerCase();
              const alreadyIn = Array.from(quoteUpgradeNames).some(n => n && lower.includes(n));
              if (!alreadyIn) {
                const qty = Math.max(1, Number(li.quantity ?? 1));
                const uPrice = Number(li.unitPrice ?? li.price ?? 0);
                const tot = Number((li.totalPrice !== undefined ? Number(li.totalPrice) : uPrice * qty).toFixed(2));
                extrasSum += tot;
                rebuiltItems.push({
                  ...li,
                  price: uPrice,
                  unitPrice: uPrice,
                  quantity: qty,
                  totalPrice: tot,
                  isUpgrade: true,
                });
              }
            });

            let adjSum = 0;
            (linkedQuote.adjusters || []).forEach(adj => {
              const amt = Number(adj.amount || 0);
              adjSum += amt;
              rebuiltItems.push({
                title: adj.description ? `${adj.label} (${adj.description})` : adj.label,
                price: amt,
                unitPrice: amt,
                quantity: 1,
                totalPrice: amt,
                unitLabel: 'flat fee',
                category: 'service',
                description: adj.description,
              });
            });

            const computedSub = Number((baseTotal + extrasSum + adjSum).toFixed(2));
            if (computedSub > 0 && rebuiltItems.length > 0) {
              const taxRate =
                reconciledInvoice.taxRateManualOverride !== undefined
                  ? reconciledInvoice.taxRateManualOverride
                  : Number(reconciledInvoice.taxRatePct || linkedQuote.taxRatePct || 10.4);
              const computedTax = Number(((computedSub * taxRate) / 100).toFixed(2));
              const computedTot = Number((computedSub + computedTax).toFixed(2));
              const is100Upfront = Boolean(
                reconciledInvoice.collect100PercentUpfront ||
                reconciledInvoice.depositPercentage === 100 ||
                reconciledInvoice.brandingConfigSnapshot?.paymentTerms?.collect100PercentUpfront
              );
              const depPct = is100Upfront
                ? 100
                : (reconciledInvoice.depositPercentage ??
                   reconciledInvoice.brandingConfigSnapshot?.paymentTerms?.depositPercentage ??
                   50);
              const computedDep = is100Upfront
                ? computedTot
                : reconciledInvoice.isCustomDepositAmount && reconciledInvoice.depositDueAmount !== undefined
                ? Math.min(computedTot, Math.max(0, Number(reconciledInvoice.depositDueAmount)))
                : Number(((computedTot * depPct) / 100).toFixed(2));
              const computedBal = Number(Math.max(0, computedTot - computedDep).toFixed(2));

              reconciledInvoice = {
                ...reconciledInvoice,
                lineItems: rebuiltItems,
                subtotalAmount: computedSub,
                taxRatePct: taxRate,
                taxAmount: computedTax,
                totalAmount: computedTot,
                depositDueAmount: computedDep,
                balanceDueAmount: computedBal,
              };
            }
          }
        }
      }
    } catch (reconcileErr) {
      console.warn('Invoice upgrade reconciliation notice before Square push:', reconcileErr);
    }

    // Upgrade QUOTE-MQ- prefix to INV-MQ- when explicitly pushed to Square Invoices
    const rawInvNum = reconciledInvoice.invoiceNumber || reconciledInvoice.id || `INV-${Date.now()}`;
    const upgradedInvoiceNumber = rawInvNum.startsWith('QUOTE-MQ-')
      ? rawInvNum.replace(/^QUOTE-MQ-/, 'INV-MQ-')
      : rawInvNum;

    const rawDepositDue = reconciledInvoice.depositDueAmount ?? Math.round((reconciledInvoice.totalAmount || 0) * 0.5 * 100) / 100;
    const depositDue = Number(Number(rawDepositDue).toFixed(2));
    const rawBalanceDue = reconciledInvoice.balanceDueAmount ?? Math.max(0, (reconciledInvoice.totalAmount || 0) - depositDue);
    const balanceDue = Number(Number(rawBalanceDue).toFixed(2));

    const invoicePayload = {
      ...reconciledInvoice,
      id: reconciledInvoice.id || upgradedInvoiceNumber,
      invoiceNumber: upgradedInvoiceNumber,
      ownerId: resolvedOwnerId || undefined,
      clientName: resolvedClientName || reconciledInvoice.clientName || 'Catering Client',
      clientEmail: resolvedClientEmail || reconciledInvoice.clientEmail || 'catering-client@example.com',
      clientPhone: resolvedClientPhone || reconciledInvoice.clientPhone || '',
      eventAddress: resolvedEventAddress || reconciledInvoice.eventAddress || '',
      ...(resolvedCompanyName ? { companyName: resolvedCompanyName } : {}),
      ...(resolvedEventName ? { eventName: resolvedEventName } : {}),
      lineItems: reconciledInvoice.lineItems || [],
      subtotalAmount: Number(Number(reconciledInvoice.subtotalAmount ?? reconciledInvoice.totalAmount ?? 0).toFixed(2)),
      taxAmount: Number(Number(reconciledInvoice.taxAmount ?? 0).toFixed(2)),
      totalAmount: Number(Number(reconciledInvoice.totalAmount ?? reconciledInvoice.subtotalAmount ?? 0).toFixed(2)),
      depositDueAmount: depositDue,
      balanceDueAmount: balanceDue,
      ...(savedSquareLocationId ? { squareLocationId: savedSquareLocationId } : {}),
      ...(savedSquareAccessToken ? { squareAccessToken: savedSquareAccessToken } : {}),
      ...(savedSquareEnvironment ? { squareEnvironment: savedSquareEnvironment } : {}),
      forceResync: options?.forceResync ?? true,
    };

    const response = await fetch(endpoint, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-user-role': 'truck_owner',
      },
      body: JSON.stringify(invoicePayload),
    });

    const data = await response.json();
    if (!response.ok || data.status === 'FAILED' || data.status === 'failed' || data.success === false) {
      throw new Error(data.errorMessage || data.error || 'Failed to transfer invoice to Square.');
    }

    const sqInvoiceId = String(data.externalInvoiceId || data.squareInvoiceId || '').trim();
    const sqOrderId = data.externalOrderId || data.squareOrderId;
    const sqCustomerId = data.externalCustomerId || data.squareCustomerId;
    const rawSqPayUrl = String(data.paymentUrl || data.publicPaymentUrl || invoice.externalPaymentUrl || '').trim();
    const simUrlMatch = rawSqPayUrl.match(/\/pay-invoice\/(inv_[a-zA-Z0-9_\-]+)/);
    const sqPayUrl = sqInvoiceId.startsWith('inv_')
      ? `/api/square/pay-invoice/${encodeURIComponent(sqInvoiceId)}`
      : simUrlMatch && simUrlMatch[1]
      ? `/api/square/pay-invoice/${encodeURIComponent(simUrlMatch[1])}`
      : rawSqPayUrl;

    const updatedInvoice: CateringInvoice = {
      ...invoicePayload,
      status: 'PENDING_PAYMENT',
      isSentToSquare: true,
      paymentStatus: 'pending',
      tags: ['Sent To Square', 'Pending Payment'],
      externalPaymentUrl: sqPayUrl,
      squarePaymentUrl: sqPayUrl,
      updatedAt: new Date().toISOString(),
      erpSync: {
        ...(invoice.erpSync || {}),
        square: {
          platform: 'square',
          status: 'synced',
          externalInvoiceId: sqInvoiceId,
          externalOrderId: sqOrderId,
          externalCustomerId: sqCustomerId,
          paymentUrl: sqPayUrl,
          paymentStatus: 'pending',
          contentHash: data.contentHash,
          syncedAt: data.syncedAt || new Date().toISOString(),
        },
        lastSyncedAt: data.syncedAt || new Date().toISOString(),
      },
    };
    (updatedInvoice as any).squareInvoiceId = sqInvoiceId;
    (updatedInvoice as any).externalInvoiceId = sqInvoiceId;
    delete (updatedInvoice as any)._isUnsavedDraft;

    await this.updateInvoiceDetails(updatedInvoice);
    await this.notifyFoodieOfIssuedInvoice(updatedInvoice, null, 'square_sync');
    return {
      invoice: updatedInvoice,
      syncResult: {
        ...data,
        squareInvoiceId: sqInvoiceId,
        externalInvoiceId: sqInvoiceId,
        squareOrderId: sqOrderId,
        squareCustomerId: sqCustomerId,
        publicPaymentUrl: sqPayUrl,
        paymentUrl: sqPayUrl,
      },
    };
  },

  async reconcileInvoiceWithSquare(
    invoice: CateringInvoice,
    ownerId?: string
  ): Promise<{ invoice: CateringInvoice; reconciliation: any }> {
    const endpoint = ownerId
      ? `/api/owner/${encodeURIComponent(ownerId)}/square/reconcile`
      : '/api/square/reconcile';

    const response = await fetch(endpoint, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-user-role': 'truck_owner',
      },
      body: JSON.stringify({
        invoice,
        invoiceId: invoice.id || invoice.invoiceNumber,
        squareInvoiceId: invoice.erpSync?.square?.externalInvoiceId,
      }),
    });

    const data = await response.json();
    if (!response.ok || data.error) {
      throw new Error(data.error || 'Failed to reconcile invoice with Square.');
    }

    const reconciledStatus = data.reconciledStatus || data.reconciledInternalStatus;
    const sqStatus = String(data.squareStatus || '').toUpperCase();
    let newStatus: CateringInvoiceStatus = invoice.status;
    let newPaymentStatus: 'pending' | 'deposit_paid' | 'paid_in_full' = (invoice.paymentStatus as any) || 'pending';
    let newTags = ['Sent To Square'];

    if (reconciledStatus === 'PAID_IN_FULL' || reconciledStatus === 'paid' || sqStatus === 'PAID') {
      newStatus = 'PAID_IN_FULL';
      newPaymentStatus = 'paid_in_full';
      newTags.push('Paid in Full');
    } else if (reconciledStatus === 'DEPOSIT_PAID' || sqStatus === 'PARTIALLY_PAID') {
      newStatus = 'DEPOSIT_PAID';
      newPaymentStatus = 'deposit_paid';
      newTags.push('Deposit Paid');
    } else if (reconciledStatus === 'VOID' || sqStatus === 'CANCELED' || sqStatus === 'REFUNDED') {
      newStatus = 'VOID';
      newTags.push('Void');
    } else {
      newStatus = 'PENDING_PAYMENT';
      newPaymentStatus = 'pending';
      newTags.push('Pending Payment');
    }

    const nowIso = data.reconciledAt || new Date().toISOString();
    const totalAmt = Number(invoice.totalAmount || 0);
    const depAmt = Number(invoice.depositDueAmount || Number((totalAmt * 0.5).toFixed(2)));
    const resolvedBalance =
      newStatus === 'PAID_IN_FULL'
        ? 0
        : newStatus === 'DEPOSIT_PAID'
        ? Number(Math.max(0, totalAmt - depAmt).toFixed(2))
        : invoice.balanceDueAmount;
    const resolvedAmountPaid =
      newStatus === 'PAID_IN_FULL'
        ? totalAmt
        : newStatus === 'DEPOSIT_PAID'
        ? depAmt
        : invoice.amountPaid || 0;
    const resolvedPaidAt =
      newStatus === 'PAID_IN_FULL' || newStatus === 'DEPOSIT_PAID'
        ? invoice.paidAt || invoice.paidInFullAt || invoice.depositPaidAt || nowIso
        : invoice.paidAt;
    const resolvedDepositPaidAt =
      newStatus === 'PAID_IN_FULL' || newStatus === 'DEPOSIT_PAID'
        ? invoice.depositPaidAt || invoice.paidAt || nowIso
        : invoice.depositPaidAt;
    const resolvedPaidInFullAt =
      newStatus === 'PAID_IN_FULL'
        ? invoice.paidInFullAt || invoice.paidAt || nowIso
        : invoice.paidInFullAt;

    const updatedInvoice: CateringInvoice = {
      ...invoice,
      status: newStatus,
      isSentToSquare: true,
      paymentStatus: newPaymentStatus,
      amountPaid: resolvedAmountPaid,
      paidAt: resolvedPaidAt,
      depositPaidAt: resolvedDepositPaidAt,
      paidInFullAt: resolvedPaidInFullAt,
      tags: newTags,
      externalPaymentUrl: invoice.externalPaymentUrl || invoice.erpSync?.square?.paymentUrl,
      squarePaymentUrl: invoice.squarePaymentUrl || invoice.externalPaymentUrl || invoice.erpSync?.square?.paymentUrl,
      balanceDueAmount: resolvedBalance,
      updatedAt: new Date().toISOString(),
      erpSync: {
        ...(invoice.erpSync || {}),
        square: {
          platform: 'square',
          status: 'synced',
          externalInvoiceId: data.externalInvoiceId || data.squareInvoiceId || invoice.erpSync?.square?.externalInvoiceId,
          externalOrderId: invoice.erpSync?.square?.externalOrderId,
          paymentUrl: invoice.erpSync?.square?.paymentUrl || invoice.externalPaymentUrl,
          paymentStatus: newPaymentStatus,
          amountPaid: resolvedAmountPaid,
          paidAt: resolvedPaidAt,
          depositPaidAt: resolvedDepositPaidAt,
          paidInFullAt: resolvedPaidInFullAt,
          reconciledAt: nowIso,
          syncedAt: data.reconciledAt || data.syncedAt || nowIso,
        },
        lastSyncedAt: data.reconciledAt || data.syncedAt || nowIso,
      },
    };

    await this.updateInvoiceDetails(updatedInvoice);
    return { invoice: updatedInvoice, reconciliation: data };
  },

  /**
   * Reconciles all unpaid Square invoices on page load or on-demand refresh.
   * Only checks invoices that have been pushed to Square and are not yet paid in full.
   * Skips any invoices that are already PAID_IN_FULL or paid to prevent redundant API calls.
   */
  async reconcileUnpaidSquareInvoices(truckId?: string): Promise<{ checkedCount: number; updatedCount: number; invoices: CateringInvoice[] }> {
    try {
      const allInvoices = truckId ? await this.getInvoicesForTruck(truckId) : getStored<CateringInvoice>(LOCAL_INVOICES_KEY, SEED_INVOICES);
      const unpaidSquareInvoices = allInvoices.filter(inv => {
        const hasSquare = Boolean(
          inv.isSentToSquare ||
          inv.erpSync?.square?.externalInvoiceId ||
          (inv as any).squareInvoiceId ||
          (inv as any).externalInvoiceId
        );
        const isSettled = inv.status === 'PAID_IN_FULL' || inv.status === 'paid' || inv.paymentStatus === 'paid_in_full';
        return hasSquare && !isSettled;
      });

      let updatedCount = 0;
      const updatedList: CateringInvoice[] = [];
      for (const inv of unpaidSquareInvoices) {
        try {
          const { invoice: updated } = await this.reconcileInvoiceWithSquare(inv, truckId);
          updatedList.push(updated);
          if (updated.status === 'PAID_IN_FULL' || updated.status === 'DEPOSIT_PAID') {
            updatedCount++;
          }
        } catch (e) {
          // ignore individual reconcile error to allow other invoices to proceed
        }
      }
      return { checkedCount: unpaidSquareInvoices.length, updatedCount, invoices: updatedList };
    } catch (err) {
      console.warn('reconcileUnpaidSquareInvoices batch warning:', err);
      return { checkedCount: 0, updatedCount: 0, invoices: [] };
    }
  },

  async createCustomInvoice(partial: Partial<CateringInvoice> & { eventName?: string; companyName?: string }): Promise<CateringInvoice> {
    const nowIso = new Date().toISOString();
    const randomSuffix = Math.floor(1000 + Math.random() * 9000);
    const id = partial.id || `inv_${Date.now()}`;
    const invoiceNumber = partial.invoiceNumber || `INV-${new Date().getFullYear()}-${randomSuffix}`;
    const subtotalAmount = Number(partial.subtotalAmount ?? partial.totalAmount ?? 1000);
    const taxRatePct = Number(partial.taxRatePct ?? 10.2);
    const taxAmount = Number(partial.taxAmount ?? Math.round(subtotalAmount * (taxRatePct / 100) * 100) / 100);
    const totalAmount = Number(partial.totalAmount ?? Math.round((subtotalAmount + taxAmount) * 100) / 100);
    const depositDueAmount = Number(partial.depositDueAmount ?? Math.round(totalAmount * 0.5 * 100) / 100);
    const balanceDueAmount = Number(partial.balanceDueAmount ?? Math.max(0, Math.round((totalAmount - depositDueAmount) * 100) / 100));
    const eventTitle = partial.eventName || 'Corporate Catering Event';
    const eventDate = partial.eventDate || new Date(Date.now() + 7 * 86400000).toISOString().split('T')[0];

    const newInvoice: CateringInvoice = {
      id,
      invoiceNumber,
      requestId: partial.requestId || `req_${Date.now()}`,
      bidId: partial.bidId || `bid_${Date.now()}`,
      truckId: partial.truckId || '1',
      truckName: partial.truckName || 'Gourmini\'s Food Truck',
      clientName: partial.clientName || 'Corporate Event Client',
      clientEmail: partial.clientEmail || 'billing@clientcompany.com',
      clientPhone: partial.clientPhone || '',
      eventAddress: partial.eventAddress || `${eventTitle} — Seattle / Bellevue Metro`,
      ...(partial.eventName ? { eventName: partial.eventName } : {}),
      ...(partial.companyName ? { companyName: partial.companyName } : {}),
      eventDate,
      eventTime: partial.eventTime || '11:30 AM - 02:00 PM',
      headcount: Number(partial.headcount ?? 75),
      lineItems: partial.lineItems && partial.lineItems.length > 0 ? partial.lineItems : [
        {
          title: `${eventTitle} — Full Service Package`,
          description: `${eventTitle} — Full Service Catering (${Number(partial.headcount ?? 75)} Guests)`,
          price: subtotalAmount,
          quantity: Number(partial.headcount ?? 75),
          unitPrice: Math.round((subtotalAmount / Math.max(1, Number(partial.headcount ?? 75))) * 100) / 100,
          totalPrice: subtotalAmount,
        },
      ],
      subtotalAmount,
      taxRatePct,
      taxAmount,
      totalAmount,
      depositDueAmount,
      depositDueDate: partial.depositDueDate || new Date(Date.now() + 3 * 86400000).toISOString().split('T')[0],
      balanceDueAmount,
      balanceDueDate: partial.balanceDueDate || eventDate,
      status: partial.status || 'ISSUED',
      paymentTermsNotes: partial.paymentTermsNotes || '50% deposit required to lock in event date. Remaining balance due prior to event start.',
      createdAt: nowIso,
      updatedAt: nowIso,
    } as CateringInvoice;

    await this.updateInvoiceDetails(newInvoice);
    return newInvoice;
  },


  // -------------------------------------------------------------
  // 6. RFP CLARIFICATION & INTERNAL MESSAGING
  // -------------------------------------------------------------

  async getMessagesForRequest(requestId: string): Promise<CateringRFPMessage[]> {
    const local = getStored<CateringRFPMessage>(LOCAL_MESSAGES_KEY, SEED_MESSAGES);
    const filtered = local.filter(m => m.requestId === requestId);

    try {
      const q = query(collection(db, MESSAGES_COLLECTION), where('requestId', '==', requestId));
      const snap = await getDocs(q);
      if (!snap.empty) {
        const firestoreMsgs = snap.docs.map(d => {
          const data = d.data();
          return {
            ...data,
            id: d.id,
            createdAt: data.createdAt?.toDate ? data.createdAt.toDate().toISOString() : data.createdAt || new Date().toISOString(),
          } as CateringRFPMessage;
        });

        const map = new Map<string, CateringRFPMessage>();
        filtered.forEach(m => map.set(m.id, m));
        firestoreMsgs.forEach(m => map.set(m.id, m));

        return Array.from(map.values()).sort((a, b) => 
          new Date(a.createdAt || 0).getTime() - new Date(b.createdAt || 0).getTime()
        );
      }
    } catch (err) {
      console.warn('Firestore getMessagesForRequest error:', err);
    }

    return filtered.sort((a, b) => new Date(a.createdAt || 0).getTime() - new Date(b.createdAt || 0).getTime());
  },

  subscribeToMessagesForRequest(requestId: string, callback: (messages: CateringRFPMessage[]) => void): Unsubscribe {
    const cached = getStored<CateringRFPMessage>(LOCAL_MESSAGES_KEY, SEED_MESSAGES)
      .filter(m => m.requestId === requestId)
      .sort((a, b) => new Date(a.createdAt || 0).getTime() - new Date(b.createdAt || 0).getTime());
    callback(cached);

    try {
      const q = query(collection(db, MESSAGES_COLLECTION), where('requestId', '==', requestId));
      return onSnapshot(q, (snapshot) => {
        const firestoreList = snapshot.docs.map(d => {
          const data = d.data();
          return {
            ...data,
            id: d.id,
            createdAt: data.createdAt?.toDate ? data.createdAt.toDate().toISOString() : data.createdAt || new Date().toISOString(),
          } as CateringRFPMessage;
        });

        const local = getStored<CateringRFPMessage>(LOCAL_MESSAGES_KEY, SEED_MESSAGES);
        const map = new Map<string, CateringRFPMessage>();
        local.filter(m => m.requestId === requestId).forEach(m => map.set(m.id, m));
        firestoreList.forEach(m => map.set(m.id, m));

        const merged = Array.from(map.values()).sort((a, b) => 
          new Date(a.createdAt || 0).getTime() - new Date(b.createdAt || 0).getTime()
        );

        const other = local.filter(m => m.requestId !== requestId);
        saveStored(LOCAL_MESSAGES_KEY, [...other, ...merged]);

        callback(merged);
      }, (err) => {
        console.warn('Firestore onSnapshot messages error:', err);
        callback(cached);
      });
    } catch (err) {
      console.warn('Firestore onSnapshot messages failed:', err);
      return () => {};
    }
  },

  async sendRFPMessage(messagePayload: {
    requestId: string;
    senderType: RFPMessageSenderType;
    senderId: string;
    senderDisplayName: string;
    messageBody: string;
    topicCategory: RFPMessageTopic;
    truckId?: string;
    truckName?: string;
    clientName?: string;
    clientEmail?: string;
    guestAccessToken?: string;
    skipLiveChatMirror?: boolean;
  }): Promise<string> {
    const id = `msg-${Date.now().toString(36)}-${Math.random().toString(36).substring(2, 6)}`;
    const nowIso = new Date().toISOString();

    const { skipLiveChatMirror, ...persistedPayload } = messagePayload;

    const newMsg: CateringRFPMessage & Record<string, any> = {
      ...persistedPayload,
      id,
      isRead: false,
      createdAt: nowIso,
    };

    const local = getStored<CateringRFPMessage>(LOCAL_MESSAGES_KEY, SEED_MESSAGES);
    saveStored(LOCAL_MESSAGES_KEY, [...local, newMsg]);

    try {
      const docRef = doc(db, MESSAGES_COLLECTION, id);
      await setDoc(docRef, sanitizeForFirestore({
        ...newMsg,
        createdAt: serverTimestamp(),
      }));
    } catch (err) {
      console.warn('Firestore send message failed, cached locally:', err);
    }

    // Automatically mirror into Live Chat (conversations + directMessages)
    // so "Ask Trucks a Question", RFP Clarification Modals, and Universal Live Chat are unified
    if (!skipLiveChatMirror && messagePayload.requestId) {
      try {
        const req = await this.getRequestById(messagePayload.requestId).catch(() => null);
        const isVendor = messagePayload.senderType === 'VENDOR';
        const resolvedTruckId =
          messagePayload.truckId ||
          (isVendor ? messagePayload.senderId : 'ALL');
        const isBroadcast = !resolvedTruckId || resolvedTruckId === 'ALL' || resolvedTruckId === 'all';
        const suffix = isBroadcast ? 'all' : resolvedTruckId;
        const convId = `conv_rfp_${messagePayload.requestId}_${suffix}`;

        const resolvedTruckName = isBroadcast
          ? 'All Participating Food Trucks'
          : (messagePayload.truckName || (isVendor ? messagePayload.senderDisplayName.replace(/\s*\(Chef.*\)$/i, '') : 'Food Truck Vendor'));
        const resolvedClientName =
          messagePayload.clientName ||
          req?.clientName ||
          (!isVendor ? messagePayload.senderDisplayName.replace(/\s*\(Event Host\)$/i, '') : 'Event Host');
        const resolvedClientEmail = (
          messagePayload.clientEmail ||
          req?.clientEmail ||
          (!isVendor && messagePayload.senderId.includes('@') ? messagePayload.senderId : '')
        ).toLowerCase().trim();
        const resolvedClientUid = req?.userId || (!isVendor ? (auth?.currentUser?.uid || messagePayload.senderId) : '');
        const resolvedGuestToken = messagePayload.guestAccessToken || req?.clientAccessToken || '';

        const convRef = doc(db, 'conversations', convId);
        const existingConvSnap = await getDoc(convRef).catch(() => null);
        const existingParticipants: string[] = existingConvSnap?.exists() && Array.isArray(existingConvSnap.data()?.participants)
          ? existingConvSnap.data()!.participants
          : [];

        const dispatchedIds = [
          ...(Array.isArray((req as any)?.dispatchedTruckIds) ? (req as any).dispatchedTruckIds : []),
          ...(Array.isArray((req as any)?.assigned_vendor_ids) ? (req as any).assigned_vendor_ids : []),
          ...(Array.isArray(req?.selectedTruckIds) ? req!.selectedTruckIds : []),
        ].filter(Boolean);

        const participantKeys = Array.from(
          new Set(
            [
              ...existingParticipants,
              auth?.currentUser?.uid || '',
              messagePayload.senderId,
              isBroadcast ? 'ALL' : resolvedTruckId,
              isBroadcast ? 'all_owners' : '',
              ...dispatchedIds,
              resolvedClientUid,
              resolvedClientEmail,
              resolvedGuestToken,
            ].filter(Boolean)
          )
        );

        await setDoc(
          convRef,
          sanitizeForFirestore({
            id: convId,
            type: 'catering_rfp',
            cateringRequestId: messagePayload.requestId,
            guestAccessToken: resolvedGuestToken,
            truckId: isBroadcast ? 'ALL' : resolvedTruckId,
            truckName: resolvedTruckName,
            participants: participantKeys,
            senderId: isVendor ? messagePayload.senderId : (resolvedClientUid || resolvedClientEmail || 'client_guest'),
            senderName: isVendor ? resolvedTruckName : resolvedClientName,
            recipientId: isVendor ? (resolvedClientUid || resolvedClientEmail || 'client_guest') : (isBroadcast ? 'all_owners' : resolvedTruckId),
            recipientName: isVendor ? resolvedClientName : resolvedTruckName,
            recipientEmail: resolvedClientEmail,
            clientEmail: resolvedClientEmail,
            clientUid: resolvedClientUid,
            lastMessage: messagePayload.messageBody.trim(),
            lastMessageAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
            ...(!existingConvSnap?.exists() ? { createdAt: serverTimestamp() } : {}),
          }),
          { merge: true }
        );

        const dmRef = doc(db, 'directMessages', id);
        await setDoc(
          dmRef,
          sanitizeForFirestore({
            id,
            conversationId: convId,
            truckId: isBroadcast ? 'ALL' : resolvedTruckId,
            senderId: auth?.currentUser?.uid || messagePayload.senderId,
            senderName: messagePayload.senderDisplayName,
            senderRole: isVendor ? 'truck_owner' : 'client',
            senderTruckId: isVendor ? resolvedTruckId : '',
            senderTruckName: isVendor ? resolvedTruckName : '',
            recipientId: isVendor ? (resolvedClientUid || resolvedClientEmail || 'client_guest') : (isBroadcast ? 'all_owners' : resolvedTruckId),
            recipientName: isVendor ? resolvedClientName : resolvedTruckName,
            text: messagePayload.messageBody.trim(),
            topicCategory: messagePayload.topicCategory || 'GENERAL',
            createdAt: serverTimestamp(),
            readAt: null,
          })
        );
      } catch (mirrorErr) {
        console.warn('[cateringService] Live chat mirror warning:', mirrorErr);
      }
    }

    return id;
  },

  async deleteRFPMessage(messageId: string): Promise<void> {
    if (!messageId) return;
    const local = getStored<CateringRFPMessage>(LOCAL_MESSAGES_KEY, SEED_MESSAGES);
    saveStored(LOCAL_MESSAGES_KEY, local.filter(m => m.id !== messageId));

    try {
      const docRef = doc(db, MESSAGES_COLLECTION, messageId);
      await deleteDoc(docRef);
    } catch (err) {
      console.warn('Firestore delete message failed:', err);
    }
  },

  async markMessagesAsRead(requestId: string, readerType: RFPMessageSenderType, readerId?: string): Promise<void> {
    const local = getStored<CateringRFPMessage>(LOCAL_MESSAGES_KEY, SEED_MESSAGES);
    let changed = false;

    const updated = local.map(m => {
      // Mark as read if the message belongs to this request and was sent by another party
      if (m.requestId === requestId && m.senderType !== readerType && !m.isRead) {
        changed = true;
        return { ...m, isRead: true };
      }
      return m;
    });

    if (changed) {
      saveStored(LOCAL_MESSAGES_KEY, updated);
      
      // Update in firestore
      try {
        const unreadForReq = local.filter(m => m.requestId === requestId && m.senderType !== readerType && !m.isRead);
        for (const msg of unreadForReq) {
          const mRef = doc(db, MESSAGES_COLLECTION, msg.id);
          await updateDoc(mRef, { isRead: true }).catch(() => {});
        }
      } catch (e) {
        // silent fallback to local
      }
    }
  },

  getUnreadMessageCount(requestId: string, viewerType: RFPMessageSenderType): number {
    const local = getStored<CateringRFPMessage>(LOCAL_MESSAGES_KEY, SEED_MESSAGES);
    return local.filter(m => m.requestId === requestId && m.senderType !== viewerType && !m.isRead).length;
  },

  getAllMessagesForTruck(truckId: string): CateringRFPMessage[] {
    const local = getStored<CateringRFPMessage>(LOCAL_MESSAGES_KEY, SEED_MESSAGES);
    return local.filter(m => m.senderId === truckId || m.senderType === 'CLIENT');
  },

  // -------------------------------------------------------------
  // 7. CLIENT SELECTION & AWARDING + AUTO INVOICE DISPATCH
  // -------------------------------------------------------------

  async removeCateringEventFromBookingSchedule(requestId: string, truckId: string): Promise<void> {
    if (!requestId || !truckId) return;
    const bookingId = `cat_booking_${requestId}_${truckId}`;
    try {
      await deleteDoc(doc(db, 'booking_requests', bookingId)).catch(() => {});
      await deleteDoc(doc(db, 'bookings', bookingId)).catch(() => {});
    } catch (err) {
      console.warn('Cleanup of catering schedule entry warning:', err);
    }
  },

  async syncAwardedEventToBookingSchedule(request: CateringRequest, bid: CateringBid): Promise<void> {
    if (!request?.id || !bid?.truckId) return;

    // Strict booking commitment check:
    // Automatically add the catering event to the food truck owner's confirmed schedule
    // EXCLUSIVELY when their bid status is 'Accepted' or 'Awarded' (or 'SELECTED').
    if (!isBidAcceptedOrAwarded(bid.status)) {
      await this.removeCateringEventFromBookingSchedule(request.id, bid.truckId);
      return;
    }

    try {
      const bookingId = `cat_booking_${request.id}_${bid.truckId}`;

      // 1. Ensure no fake stall record exists in 'booking_requests' so public location parking stalls are not polluted
      const legacyBookingRef = doc(db, 'booking_requests', bookingId);
      await deleteDoc(legacyBookingRef).catch(() => {});

      // 2. Parse service date and time window for the food truck owner's confirmed schedule
      const rawStart = request.serviceStartTime || (request as any).eventDate || '';
      const rawEnd = request.serviceEndTime || '';
      const serviceDate = rawStart.includes('T')
        ? rawStart.split('T')[0]
        : rawStart || new Date().toISOString().split('T')[0];

      const extractTime = (val: string, fallback: string): string => {
        if (!val) return fallback;
        if (val.includes('T')) {
          const d = new Date(val);
          if (!isNaN(d.getTime())) {
            return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
          }
          return val.split('T')[1]?.substring(0, 5) || fallback;
        }
        if (/^\d{2}:\d{2}/.test(val)) return val.substring(0, 5);
        return fallback;
      };

      const startTime = extractTime(rawStart, '11:00');
      const endTime = extractTime(rawEnd, '14:00');
      const eventTitle = request.eventTitle || request.eventType || 'Private Catering Event';

      // 3. Commit the confirmed catering booking to the owner's 'bookings' schedule collection
      const confirmedBookingRef = doc(db, 'bookings', bookingId);
      await setDoc(
        confirmedBookingRef,
        sanitizeForFirestore({
          id: bookingId,
          truckId: bid.truckId,
          ownerId: bid.vendorOwnerId || '',
          locationId: 'catering-event',
          date: serviceDate,
          startTime,
          endTime,
          status: 'confirmed',
          bidStatus: bid.status,
          requestId: request.id,
          bidId: bid.id,
          eventName: `Catering: ${eventTitle}`,
          contactName: request.clientName || '',
          contactEmail: request.clientEmail || '',
          contactPhone: request.clientPhone || '',
          notes: `Confirmed Catering Event (${bid.status}): ${eventTitle} at ${request.eventAddress || 'Client Venue'} (${request.headcount || 0} guests)`,
          complianceVerified: true,
          updatedAt: serverTimestamp(),
        }),
        { merge: true }
      );
    } catch (err) {
      console.warn('Failed to sync confirmed catering event to truck schedule:', err);
    }
  },

  async updateBidClientSelections(
    bidId: string,
    selections: {
      selectedPackageOptionId?: string;
      selectedPackageTierName?: string;
      selectedAddOnIds?: string[];
      totalBidAmount?: number;
      perPersonRate?: number;
      lineItems?: CateringLineItem[];
    },
    options?: { allowOwnerOverride?: boolean }
  ): Promise<void> {
    if (!bidId) return;
    const nowIso = new Date().toISOString();
    const localBids = getStored<CateringBid>(LOCAL_BIDS_KEY, SEED_BIDS);
    const existingBid = localBids.find(b => b.id === bidId);

    if (!options?.allowOwnerOverride) {
      if (
        existingBid &&
        (isBidAcceptedOrAwarded(existingBid.status) || Boolean((existingBid as any).invoiceCreatedByOwner))
      ) {
        throw new Error('This winning contract is locked and cannot be modified by the client.');
      }
      if (existingBid?.requestId) {
        const localReqs = getStored<CateringRequest>(LOCAL_REQUESTS_KEY, SEED_REQUESTS);
        const parentReq = localReqs.find(r => r.id === existingBid.requestId);
        if (
          parentReq &&
          (parentReq.status === 'AWARDED' ||
            Boolean(parentReq.awardedBidId) ||
            Boolean((parentReq as any).invoiceCreatedByOwner) ||
            Boolean((parentReq as any).ownerVerifiedEvent))
        ) {
          throw new Error('This winning contract is locked and cannot be modified by the client.');
        }
      }
    }

    const updatedBids = localBids.map(b => {
      if (b.id !== bidId) return b;
      return {
        ...b,
        ...(selections.selectedPackageOptionId !== undefined ? { selectedPackageOptionId: selections.selectedPackageOptionId } : {}),
        ...(selections.selectedPackageTierName !== undefined ? { selectedPackageTierName: selections.selectedPackageTierName } : {}),
        ...(selections.selectedAddOnIds !== undefined ? { selectedAddOnIds: selections.selectedAddOnIds } : {}),
        ...(selections.totalBidAmount !== undefined ? { totalBidAmount: selections.totalBidAmount } : {}),
        ...(selections.perPersonRate !== undefined ? { perPersonRate: selections.perPersonRate } : {}),
        ...(selections.lineItems !== undefined ? { lineItems: selections.lineItems } : {}),
        updatedAt: nowIso,
      };
    });
    saveStored(LOCAL_BIDS_KEY, updatedBids);

    try {
      const bRef = doc(db, BIDS_COLLECTION, bidId);
      const firestoreUpdate: Record<string, any> = {
        updatedAt: serverTimestamp(),
      };
      if (selections.selectedPackageOptionId !== undefined) firestoreUpdate.selectedPackageOptionId = selections.selectedPackageOptionId;
      if (selections.selectedPackageTierName !== undefined) firestoreUpdate.selectedPackageTierName = selections.selectedPackageTierName;
      if (selections.selectedAddOnIds !== undefined) firestoreUpdate.selectedAddOnIds = selections.selectedAddOnIds;
      if (selections.totalBidAmount !== undefined) firestoreUpdate.totalBidAmount = Number(selections.totalBidAmount);
      if (selections.perPersonRate !== undefined) firestoreUpdate.perPersonRate = Number(selections.perPersonRate);
      if (selections.lineItems !== undefined) firestoreUpdate.lineItems = selections.lineItems;

      await updateDoc(bRef, sanitizeForFirestore(firestoreUpdate));
    } catch (err) {
      console.warn('Firestore updateBidClientSelections fallback to local storage:', err);
    }

    // If an invoice already exists for this bid/request, keep its lineItems and totals synchronized
    try {
      const targetBid = updatedBids.find(b => b.id === bidId);
      if (targetBid) {
        const existingInv = await this.getInvoiceByRequestId(targetBid.requestId);
        if (existingInv && (!existingInv.bidId || existingInv.bidId === bidId)) {
          const targetReq = await this.getRequestById(targetBid.requestId);
          const syncedInv = this.reconcileInvoiceWithBidFinancials(existingInv, targetReq, targetBid);
          await this.updateInvoiceDetails(syncedInv);
        }
      }
    } catch (invSyncErr) {
      console.warn('Invoice sync after updateBidClientSelections notice:', invSyncErr);
    }
  },

  async awardBidToTruck(
    clientAccessToken: string,
    winningBidId: string,
    clientSelections?: {
      selectedPackageOptionId?: string;
      selectedAddOnIds?: string[];
    }
  ): Promise<{ success: boolean; message: string; invoice: CateringInvoice }> {
    const allRequests = await this.getAllRequests();
    const targetReq = allRequests.find(r => r.clientAccessToken === clientAccessToken);

    if (!targetReq) {
      throw new Error('Invalid or expired client access token');
    }

    const bids = await this.getAllBids();
    let targetBid = bids.find(b => b.id === winningBidId && b.requestId === targetReq.id);

    if (!targetBid) {
      throw new Error('The selected proposal was not found for this event');
    }

    const bidWithSelections: CateringBid = {
      ...targetBid,
      selectedPackageOptionId: clientSelections?.selectedPackageOptionId || targetBid.selectedPackageOptionId,
      selectedAddOnIds: clientSelections?.selectedAddOnIds !== undefined ? clientSelections.selectedAddOnIds : (targetBid.selectedAddOnIds || []),
    };
    const itemized = this.resolveBidItemizedFinancials(targetReq, bidWithSelections);

    targetBid = {
      ...bidWithSelections,
      lineItems: itemized.lineItems,
      totalBidAmount: itemized.subtotal,
      perPersonRate: itemized.perPersonRate,
      selectedPackageOptionId: itemized.chosenTier?.id || bidWithSelections.selectedPackageOptionId,
      selectedPackageTierName:
        itemized.chosenTier?.tierName ||
        itemized.chosenTier?.packageName ||
        bidWithSelections.selectedPackageTierName,
      selectedAddOnIds: itemized.selectedAddOnIds,
      status: 'AWARDED',
      updatedAt: new Date().toISOString(),
    };
    (targetBid as any).ownerVerifiedEvent = false;
    (targetBid as any).invoiceCreatedByOwner = false;

    const updatedBids = bids.map(b => {
      if (b.requestId !== targetReq.id) return b;
      if (b.id === winningBidId) {
        return targetBid!;
      }
      return { ...b, status: 'REJECTED' as const, updatedAt: new Date().toISOString() };
    });
    saveStored(LOCAL_BIDS_KEY, updatedBids);

    const updatedRequests = allRequests.map(r => {
      if (r.id === targetReq.id) {
        return {
          ...r,
          status: 'AWARDED' as const,
          awardedBidId: winningBidId,
          assigned_vendor_ids: [targetBid!.truckId],
          ownerVerifiedEvent: false,
          invoiceCreatedByOwner: false,
          updatedAt: new Date().toISOString(),
        };
      }
      return r;
    });
    saveStored(LOCAL_REQUESTS_KEY, updatedRequests);

    // Do NOT auto-persist an official invoice yet! The client's "Print Official Invoice & Receipt" button
    // unlocks only after the food truck owner verifies the event and creates the official invoice.
    const previewInvoice = await this.generateQuoteSummaryForBid(
      {
        ...targetReq,
        status: 'AWARDED',
        awardedBidId: winningBidId,
        assigned_vendor_ids: [targetBid.truckId],
      },
      targetBid
    );

    await this.syncAwardedEventToBookingSchedule(targetReq, targetBid);
    for (const b of updatedBids.filter(item => item.requestId === targetReq.id && item.id !== winningBidId)) {
      await this.removeCateringEventFromBookingSchedule(targetReq.id, b.truckId);
    }

    try {
      const reqRef = doc(db, REQUESTS_COLLECTION, targetReq.id);
      await setDoc(reqRef, {
        status: 'AWARDED',
        awardedBidId: winningBidId,
        assigned_vendor_ids: [targetBid.truckId],
        ownerVerifiedEvent: false,
        invoiceCreatedByOwner: false,
        updatedAt: serverTimestamp(),
      }, { merge: true });

      const reqRefDuplicate = doc(db, 'catering_requests', targetReq.id);
      await setDoc(reqRefDuplicate, {
        status: 'AWARDED',
        awardedBidId: winningBidId,
        assigned_vendor_ids: [targetBid.truckId],
        ownerVerifiedEvent: false,
        invoiceCreatedByOwner: false,
        updatedAt: serverTimestamp(),
      }, { merge: true }).catch(() => {});

      for (const b of updatedBids.filter(item => item.requestId === targetReq.id)) {
        const bRef = doc(db, BIDS_COLLECTION, b.id);
        await updateDoc(bRef, sanitizeForFirestore({
          status: b.status,
          lineItems: b.lineItems,
          totalBidAmount: b.totalBidAmount,
          perPersonRate: b.perPersonRate,
          selectedPackageOptionId: b.selectedPackageOptionId,
          selectedPackageTierName: b.selectedPackageTierName,
          selectedAddOnIds: b.selectedAddOnIds,
          ownerVerifiedEvent: false,
          invoiceCreatedByOwner: false,
          updatedAt: serverTimestamp(),
        })).catch(() => {});
      }
    } catch (err) {
      console.warn('Firestore awarding error:', err);
    }

    this.triggerAwardAndRejectionNotifications(
      targetReq,
      targetBid,
      bids.filter(b => b.requestId === targetReq.id),
      previewInvoice.invoiceNumber
    );

    return {
      success: true,
      message: `Congratulations! ${targetBid.truckName} has been selected for your event. Once ${targetBid.truckName} verifies event logistics and creates the official invoice, your "Print Official Invoice & Receipt" button will unlock in your Catering Vault.`,
      invoice: previewInvoice,
    };
  },

  async verifyAndCreateOfficialInvoiceForBid(
    request: CateringRequest,
    bid: CateringBid
  ): Promise<CateringInvoice> {
    const nowIso = new Date().toISOString();
    const itemized = this.resolveBidItemizedFinancials(request, bid);
    const updatedBid: CateringBid = {
      ...bid,
      lineItems: itemized.lineItems,
      totalBidAmount: itemized.subtotal,
      perPersonRate: itemized.perPersonRate,
      status: 'AWARDED',
      updatedAt: nowIso,
    };
    (updatedBid as any).ownerVerifiedEvent = true;
    (updatedBid as any).invoiceCreatedByOwner = true;

    const invoice = await this.getOrCreateInvoiceForBid(request, updatedBid, {
      persistImmediately: true,
      invoiceCreatedByOwner: true,
    });
    (invoice as any).invoiceCreatedByOwner = true;
    (invoice as any).ownerVerifiedEvent = true;
    delete (invoice as any)._isUnsavedDraft;

    const savedInvoice = await this.updateInvoiceDetails(invoice);
    await this.notifyFoodieOfIssuedInvoice(savedInvoice, request, 'issued');
    return savedInvoice;
  },

  async ownerOverrideAcceptAndCreateInvoice(
    requestId: string,
    winningBidId: string,
    overrideSelections?: {
      selectedPackageOptionId?: string;
      selectedAddOnIds?: string[];
      overrideReason?: string;
    }
  ): Promise<{ success: boolean; message: string; invoice: CateringInvoice; request: CateringRequest; bid: CateringBid }> {
    const allRequests = await this.getAllRequests();
    const targetReq = allRequests.find(r => r.id === requestId);
    if (!targetReq) {
      throw new Error('Catering request not found');
    }

    const bids = await this.getAllBids();
    const rawBid = bids.find(b => b.id === winningBidId && b.requestId === targetReq.id);
    if (!rawBid) {
      throw new Error('The specified proposal was not found for this request');
    }

    const nowIso = new Date().toISOString();
    const bidWithSelections: CateringBid = {
      ...rawBid,
      selectedPackageOptionId:
        overrideSelections?.selectedPackageOptionId || rawBid.selectedPackageOptionId,
      selectedAddOnIds:
        overrideSelections?.selectedAddOnIds !== undefined
          ? overrideSelections.selectedAddOnIds
          : rawBid.selectedAddOnIds || [],
    };
    const itemized = this.resolveBidItemizedFinancials(targetReq, bidWithSelections);

    const awardedBid: CateringBid = {
      ...bidWithSelections,
      lineItems: itemized.lineItems,
      totalBidAmount: itemized.subtotal,
      perPersonRate: itemized.perPersonRate,
      selectedPackageOptionId:
        itemized.chosenTier?.id || bidWithSelections.selectedPackageOptionId,
      selectedPackageTierName:
        itemized.chosenTier?.tierName ||
        itemized.chosenTier?.packageName ||
        bidWithSelections.selectedPackageTierName,
      selectedAddOnIds: itemized.selectedAddOnIds,
      status: 'AWARDED',
      updatedAt: nowIso,
    };
    (awardedBid as any).ownerVerifiedEvent = true;
    (awardedBid as any).invoiceCreatedByOwner = true;
    (awardedBid as any).ownerOverrideAccepted = true;
    (awardedBid as any).ownerOverrideReason =
      overrideSelections?.overrideReason || 'Client confirmed booking offline; accepted via Food Truck Owner Override.';

    const updatedBids = bids.map(b => {
      if (b.requestId !== targetReq.id) return b;
      if (b.id === winningBidId) return awardedBid;
      return { ...b, status: 'REJECTED' as const, updatedAt: nowIso };
    });
    saveStored(LOCAL_BIDS_KEY, updatedBids);

    const updatedReq: CateringRequest = {
      ...targetReq,
      status: 'AWARDED',
      awardedBidId: winningBidId,
      assigned_vendor_ids: [awardedBid.truckId],
      updatedAt: nowIso,
    };
    (updatedReq as any).ownerVerifiedEvent = true;
    (updatedReq as any).invoiceCreatedByOwner = true;
    (updatedReq as any).ownerOverrideAccepted = true;
    (updatedReq as any).ownerOverrideAt = nowIso;

    const updatedRequests = allRequests.map(r => (r.id === targetReq.id ? updatedReq : r));
    saveStored(LOCAL_REQUESTS_KEY, updatedRequests);

    const invoice = await this.verifyAndCreateOfficialInvoiceForBid(updatedReq, awardedBid);

    await this.syncAwardedEventToBookingSchedule(updatedReq, awardedBid);
    for (const b of updatedBids.filter(item => item.requestId === targetReq.id && item.id !== winningBidId)) {
      await this.removeCateringEventFromBookingSchedule(targetReq.id, b.truckId);
    }

    try {
      const reqPayload = sanitizeForFirestore({
        status: 'AWARDED',
        awardedBidId: winningBidId,
        assigned_vendor_ids: [awardedBid.truckId],
        ownerVerifiedEvent: true,
        invoiceCreatedByOwner: true,
        ownerOverrideAccepted: true,
        ownerOverrideAt: nowIso,
        officialInvoiceId: invoice.id,
        updatedAt: serverTimestamp(),
      });
      await setDoc(doc(db, REQUESTS_COLLECTION, targetReq.id), reqPayload, { merge: true });
      await setDoc(doc(db, 'catering_requests', targetReq.id), reqPayload, { merge: true }).catch(() => {});

      for (const b of updatedBids.filter(item => item.requestId === targetReq.id)) {
        const bRef = doc(db, BIDS_COLLECTION, b.id);
        await updateDoc(
          bRef,
          sanitizeForFirestore({
            status: b.status,
            lineItems: b.lineItems,
            totalBidAmount: b.totalBidAmount,
            perPersonRate: b.perPersonRate,
            selectedPackageOptionId: b.selectedPackageOptionId,
            selectedPackageTierName: b.selectedPackageTierName,
            selectedAddOnIds: b.selectedAddOnIds,
            ownerVerifiedEvent: b.id === winningBidId,
            invoiceCreatedByOwner: b.id === winningBidId,
            ownerOverrideAccepted: b.id === winningBidId,
            updatedAt: serverTimestamp(),
          })
        ).catch(() => {});
      }
    } catch (err) {
      console.warn('Firestore ownerOverrideAcceptAndCreateInvoice warning:', err);
    }

    this.triggerAwardAndRejectionNotifications(
      updatedReq,
      awardedBid,
      bids.filter(b => b.requestId === targetReq.id),
      invoice.invoiceNumber
    );

    return {
      success: true,
      message: `Bid accepted via Owner Override and Official Invoice ${invoice.invoiceNumber} created!`,
      invoice,
      request: updatedReq,
      bid: awardedBid,
    };
  },

  async awardBidDirectly(requestId: string, winningBidId: string): Promise<{ success: boolean; message: string; invoice: CateringInvoice }> {
    const res = await this.ownerOverrideAcceptAndCreateInvoice(requestId, winningBidId);
    return {
      success: res.success,
      message: res.message,
      invoice: res.invoice,
    };
  },

  async triggerAwardAndRejectionNotifications(
    request: CateringRequest,
    winningBid: CateringBid,
    allRequestBids: CateringBid[],
    invoiceNumber: string
  ): Promise<void> {
    // 1. Notify Winning Truck Owner (BID_AWARDED)
    try {
      await ownerNotificationService.triggerNotification({
        truckId: winningBid.truckId,
        truckName: winningBid.truckName,
        type: 'BID_AWARDED',
        title: '🎉 Proposal Awarded!',
        message: `Congratulations! ${request.clientName} awarded your proposal ($${winningBid.totalBidAmount.toLocaleString()}) for ${request.eventType || 'Catering Event'}. Invoice ${invoiceNumber} issued.`,
        requestId: request.id,
        bidId: winningBid.id,
        eventDetails: {
          eventType: request.eventType,
          eventDate: request.serviceStartTime?.split('T')[0],
          clientName: request.clientName,
          headcount: request.headcount,
          amount: winningBid.totalBidAmount,
          invoiceNumber
        }
      });
    } catch (err) {
      console.warn('Failed to trigger BID_AWARDED notification:', err);
    }

    // 2. Notify Rejected Truck Owners (BID_REJECTED)
    const rejectedBids = allRequestBids.filter(b => b.id !== winningBid.id);
    for (const b of rejectedBids) {
      try {
        await ownerNotificationService.triggerNotification({
          truckId: b.truckId,
          truckName: b.truckName,
          type: 'BID_REJECTED',
          title: 'Proposal Status Update',
          message: `The catering request for ${request.clientName}'s event (${request.eventType || 'Catering Event'}) was awarded to another vendor. Thank you for submitting your proposal.`,
          requestId: request.id,
          bidId: b.id,
          eventDetails: {
            eventType: request.eventType,
            eventDate: request.serviceStartTime?.split('T')[0],
            clientName: request.clientName,
            headcount: request.headcount,
            amount: b.totalBidAmount
          }
        });
      } catch (err) {
        console.warn(`Failed to trigger BID_REJECTED notification for ${b.truckName}:`, err);
      }
    }
  },

  async updateRequestStatus(requestId: string, newStatus: CateringRequestStatus): Promise<void> {
    const allRequests = await this.getAllRequests();
    const idx = allRequests.findIndex(r => r.id === requestId);
    let oldStatus = 'PENDING';
    let targetReq: CateringRequest | null = null;

    if (idx >= 0) {
      oldStatus = allRequests[idx].status;
      allRequests[idx].status = newStatus;
      allRequests[idx].updatedAt = new Date().toISOString();
      targetReq = allRequests[idx];
      saveStored(LOCAL_REQUESTS_KEY, allRequests);
    }

    try {
      const docRef = doc(db, 'catering_requests', requestId);
      await setDoc(docRef, {
        status: newStatus,
        updatedAt: serverTimestamp(),
      }, { merge: true });

      const aliasRef = doc(db, REQUESTS_COLLECTION, requestId);
      await setDoc(aliasRef, {
        status: newStatus,
        updatedAt: serverTimestamp(),
      }, { merge: true }).catch(() => {});
    } catch (err) {
      console.warn('Firestore update request status failed:', err);
    }

    if (targetReq && oldStatus !== newStatus) {
      cateringStatusTriggerService.dispatchStatusChangeNotifications(
        targetReq,
        oldStatus,
        newStatus
      ).catch(err => console.warn('Catering status trigger error:', err));
    }
  },

  async duplicatePackage(packageId: string, targetTruckId?: string): Promise<CateringMenuPackage> {
    const local = getStored<CateringMenuPackage>(LOCAL_PACKAGES_KEY, SEED_MENU_PACKAGES);
    let existing = local.find(p => p.id === packageId);

    if (!existing) {
      try {
        const snap = await getDoc(doc(db, PACKAGES_COLLECTION, packageId));
        if (snap.exists()) {
          const data = snap.data();
          existing = this.normalizeMenuPackagePricing({
            ...data,
            id: snap.id,
            createdAt: data.createdAt?.toDate ? data.createdAt.toDate().toISOString() : data.createdAt || new Date().toISOString(),
            updatedAt: data.updatedAt?.toDate ? data.updatedAt.toDate().toISOString() : data.updatedAt || new Date().toISOString(),
          } as CateringMenuPackage);
        }
      } catch (err) {
        console.warn('Firestore fetch in duplicatePackage warning:', err);
      }
    }

    if (!existing) {
      throw new Error('Menu package not found to duplicate');
    }

    const isCrossTruckClone = Boolean(targetTruckId && targetTruckId !== existing.truckId);
    const destinationTruckId = targetTruckId || existing.truckId;
    const newId = `pkg-${Date.now().toString(36)}-${Math.random().toString(36).substring(2, 6)}`;
    const nowIso = new Date().toISOString();

    const duplicated: CateringMenuPackage = this.normalizeMenuPackagePricing({
      ...existing,
      id: newId,
      truckId: destinationTruckId,
      packageName: isCrossTruckClone ? existing.packageName : `${existing.packageName} (Copy)`,
      lineItems: Array.isArray(existing.lineItems) ? existing.lineItems.map(li => ({ ...li })) : [],
      tieredPricing: Array.isArray(existing.tieredPricing) ? existing.tieredPricing.map(tp => ({ ...tp })) : [],
      optionalAddOns: Array.isArray(existing.optionalAddOns)
        ? existing.optionalAddOns.map((ao, idx) => ({ ...ao, id: `add-${Date.now()}-${idx}` }))
        : [],
      dietaryFlags: Array.isArray(existing.dietaryFlags) ? [...existing.dietaryFlags] : [],
      mediaAttachments: Array.isArray(existing.mediaAttachments) ? existing.mediaAttachments.map(m => ({ ...m })) : [],
      isActive: true,
      isArchived: false,
      deletedAt: null,
      createdAt: nowIso,
      updatedAt: nowIso,
    });

    const updated = [...local, duplicated];
    saveStored(LOCAL_PACKAGES_KEY, updated);

    try {
      const docRef = doc(db, PACKAGES_COLLECTION, newId);
      const sanitized = sanitizeForFirestore(duplicated);
      await setDoc(docRef, {
        ...sanitized,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } catch (err) {
      console.warn('Firestore duplicate package error, cached locally:', err);
    }

    return duplicated;
  },

  // -------------------------------------------------------------
  // 8. CHANGE ORDERS WORKFLOW ENGINE
  // -------------------------------------------------------------

  async getChangeOrdersForRequest(requestId: string): Promise<CateringChangeOrder[]> {
    const local = getStored<CateringChangeOrder>(LOCAL_CHANGE_ORDERS_KEY, SEED_CHANGE_ORDERS);
    const filtered = local.filter(co => co.requestId === requestId);

    try {
      const q = query(collection(db, CHANGE_ORDERS_COLLECTION), where('requestId', '==', requestId));
      const snap = await getDocs(q);
      if (!snap.empty) {
        const firestoreList = snap.docs.map(d => {
          const data = d.data();
          return {
            ...data,
            id: d.id,
            createdAt: data.createdAt?.toDate ? data.createdAt.toDate().toISOString() : data.createdAt || new Date().toISOString(),
            updatedAt: data.updatedAt?.toDate ? data.updatedAt.toDate().toISOString() : data.updatedAt || new Date().toISOString(),
          } as CateringChangeOrder;
        });

        const map = new Map<string, CateringChangeOrder>();
        filtered.forEach(co => map.set(co.id, co));
        firestoreList.forEach(co => map.set(co.id, co));

        return Array.from(map.values()).sort((a, b) => 
          new Date(b.createdAt || 0).getTime() - new Date(a.createdAt || 0).getTime()
        );
      }
    } catch (err) {
      console.warn('Firestore getChangeOrdersForRequest error:', err);
    }

    return filtered.sort((a, b) => new Date(b.createdAt || 0).getTime() - new Date(a.createdAt || 0).getTime());
  },

  async getChangeOrdersForBid(bidId: string): Promise<CateringChangeOrder[]> {
    const local = getStored<CateringChangeOrder>(LOCAL_CHANGE_ORDERS_KEY, SEED_CHANGE_ORDERS);
    const filtered = local.filter(co => co.bidId === bidId);

    try {
      const q = query(collection(db, CHANGE_ORDERS_COLLECTION), where('bidId', '==', bidId));
      const snap = await getDocs(q);
      if (!snap.empty) {
        const firestoreList = snap.docs.map(d => {
          const data = d.data();
          return {
            ...data,
            id: d.id,
            createdAt: data.createdAt?.toDate ? data.createdAt.toDate().toISOString() : data.createdAt || new Date().toISOString(),
            updatedAt: data.updatedAt?.toDate ? data.updatedAt.toDate().toISOString() : data.updatedAt || new Date().toISOString(),
          } as CateringChangeOrder;
        });

        const map = new Map<string, CateringChangeOrder>();
        filtered.forEach(co => map.set(co.id, co));
        firestoreList.forEach(co => map.set(co.id, co));

        return Array.from(map.values()).sort((a, b) => 
          new Date(b.createdAt || 0).getTime() - new Date(a.createdAt || 0).getTime()
        );
      }
    } catch (err) {
      console.warn('Firestore getChangeOrdersForBid error:', err);
    }

    return filtered.sort((a, b) => new Date(b.createdAt || 0).getTime() - new Date(a.createdAt || 0).getTime());
  },

  async submitChangeOrder(params: {
    bidId: string;
    requestId: string;
    truckId: string;
    truckName: string;
    originalContractTotal: number;
    deltaAmount: number;
    lineItemDeltas: LineItemDelta[];
    reasonCode: ChangeOrderReasonCode;
    explanationNotes: string;
  }): Promise<CateringChangeOrder> {
    const nowIso = new Date().toISOString();
    const year = new Date().getFullYear();
    const randomSeq = Math.floor(1000 + Math.random() * 9000);
    const changeOrderNumber = `CO-${year}-${randomSeq}`;
    const id = `co-${Date.now().toString(36)}-${Math.random().toString(36).substring(2, 6)}`;

    const adjustedContractTotal = Number((params.originalContractTotal + params.deltaAmount).toFixed(2));

    const newCO: CateringChangeOrder = {
      id,
      changeOrderNumber,
      bidId: params.bidId,
      requestId: params.requestId,
      truckId: params.truckId,
      truckName: params.truckName,
      originalContractTotal: params.originalContractTotal,
      deltaAmount: params.deltaAmount,
      adjustedContractTotal,
      lineItemDeltas: params.lineItemDeltas,
      reasonCode: params.reasonCode,
      explanationNotes: params.explanationNotes,
      status: 'PENDING_CLIENT_APPROVAL',
      vendorSubmittedAt: nowIso,
      createdAt: nowIso,
      updatedAt: nowIso,
    };

    const local = getStored<CateringChangeOrder>(LOCAL_CHANGE_ORDERS_KEY, SEED_CHANGE_ORDERS);
    saveStored(LOCAL_CHANGE_ORDERS_KEY, [newCO, ...local]);

    try {
      const docRef = doc(db, CHANGE_ORDERS_COLLECTION, id);
      await setDoc(docRef, {
        ...newCO,
        vendorSubmittedAt: serverTimestamp(),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } catch (err) {
      console.warn('Firestore change order submit error, cached locally:', err);
    }

    return newCO;
  },

  async reviewChangeOrder(
    changeOrderId: string, 
    newStatus: 'CLIENT_APPROVED' | 'CLIENT_REJECTED', 
    clientEmail: string, 
    reviewNotes?: string
  ): Promise<{ success: boolean; changeOrder: CateringChangeOrder; updatedInvoice?: CateringInvoice }> {
    const local = getStored<CateringChangeOrder>(LOCAL_CHANGE_ORDERS_KEY, SEED_CHANGE_ORDERS);
    const targetIdx = local.findIndex(co => co.id === changeOrderId);

    if (targetIdx === -1) {
      throw new Error('Change order not found');
    }

    const targetCO = local[targetIdx];
    const nowIso = new Date().toISOString();

    const updatedCO: CateringChangeOrder = {
      ...targetCO,
      status: newStatus,
      clientReviewedAt: nowIso,
      clientReviewerEmail: clientEmail,
      clientReviewNotes: reviewNotes || '',
      updatedAt: nowIso,
    };

    local[targetIdx] = updatedCO;
    saveStored(LOCAL_CHANGE_ORDERS_KEY, local);

    let updatedInvoice: CateringInvoice | undefined;

    // If approved, dynamically update the associated invoice and contract total
    if (newStatus === 'CLIENT_APPROVED') {
      const invoices = getStored<CateringInvoice>(LOCAL_INVOICES_KEY, SEED_INVOICES);
      const invIdx = invoices.findIndex(i => i.requestId === targetCO.requestId);

      if (invIdx !== -1) {
        const inv = invoices[invIdx];
        const newSubtotal = Number((inv.subtotalAmount + targetCO.deltaAmount).toFixed(2));
        const taxRate = inv.taxRatePct || 10.1;
        const newTax = Number(((newSubtotal * taxRate) / 100).toFixed(2));
        const newTotal = Number((newSubtotal + newTax).toFixed(2));
        const depositDue = inv.depositDueAmount; // keep original deposit
        const balanceDue = Number((newTotal - depositDue).toFixed(2));

        // Append line item deltas to invoice
        const addedItems = targetCO.lineItemDeltas
          .filter(d => d.action === 'ADD' || d.action === 'MODIFY')
          .map(d => ({
            title: `${d.title} (Change Order ${targetCO.changeOrderNumber})`,
            price: d.totalDelta,
            category: d.category || 'service',
            description: d.reason || targetCO.explanationNotes
          }));

        const revisedInvoice: CateringInvoice = {
          ...inv,
          subtotalAmount: newSubtotal,
          taxAmount: newTax,
          totalAmount: newTotal,
          balanceDueAmount: balanceDue,
          lineItems: [...inv.lineItems, ...addedItems],
          paymentTermsNotes: `${inv.paymentTermsNotes || ''}\n* Includes approved Change Order ${targetCO.changeOrderNumber} (+$${targetCO.deltaAmount.toLocaleString()}).`,
          updatedAt: nowIso
        };

        invoices[invIdx] = revisedInvoice;
        saveStored(LOCAL_INVOICES_KEY, invoices);
        updatedInvoice = revisedInvoice;

        try {
          const invRef = doc(db, INVOICES_COLLECTION, inv.id);
          await setDoc(invRef, {
            ...revisedInvoice,
            updatedAt: serverTimestamp()
          }, { merge: true });
        } catch (err) {
          console.warn('Firestore invoice update from change order failed:', err);
        }
      }
    }

    try {
      const docRef = doc(db, CHANGE_ORDERS_COLLECTION, changeOrderId);
      await setDoc(docRef, {
        status: newStatus,
        clientReviewedAt: serverTimestamp(),
        clientReviewerEmail: clientEmail,
        clientReviewNotes: reviewNotes || '',
        updatedAt: serverTimestamp(),
      }, { merge: true });
    } catch (err) {
      console.warn('Firestore review change order error:', err);
    }

    return {
      success: true,
      changeOrder: updatedCO,
      updatedInvoice
    };
  },

  // -------------------------------------------------------------
  // 9. VISUAL INVOICE CUSTOMIZER & BRANDING TEMPLATES
  // -------------------------------------------------------------

  getDefaultInvoiceConfig(truckId: string): InvoiceCustomizerConfig {
    return {
      ...DEFAULT_INVOICE_TEMPLATE,
      truckId,
      updatedAt: new Date().toISOString()
    };
  },

  async getInvoiceTemplateConfig(truckId: string): Promise<InvoiceCustomizerConfig> {
    const localTemplates = getStored<InvoiceCustomizerConfig>(LOCAL_INVOICE_TEMPLATES_KEY, [DEFAULT_INVOICE_TEMPLATE]);
    let found = localTemplates.find(t => t.truckId === truckId);

    if (!found) {
      try {
        const docRef = doc(db, INVOICE_TEMPLATES_COLLECTION, `tmpl-${truckId}`);
        const snap = await getDoc(docRef);
        if (snap.exists()) {
          const data = snap.data() as InvoiceCustomizerConfig;
          found = {
            ...data,
            truckId,
            updatedAt: data.updatedAt?.toDate ? data.updatedAt.toDate().toISOString() : data.updatedAt || new Date().toISOString()
          };
        }
      } catch (err) {
        console.warn('Firestore getInvoiceTemplateConfig error:', err);
      }
    }

    const config = found || this.getDefaultInvoiceConfig(truckId);

    // If no custom invoice logo is set, auto-load truck profile logo
    if (!config.branding?.logoUrl) {
      try {
        const truck = await truckService.getTruckById(truckId);
        const profileLogo = truck ? getTruckLogoImage(truck) : '';
        if (profileLogo) {
          return {
            ...config,
            branding: {
              ...config.branding,
              logoUrl: profileLogo,
              showLogo: config.branding?.showLogo ?? true
            }
          };
        }
      } catch (e) {
        // Ignore fallback resolution errors
      }
    }

    return config;
  },

  async saveInvoiceTemplateConfig(config: InvoiceCustomizerConfig): Promise<InvoiceCustomizerConfig> {
    const nowIso = new Date().toISOString();
    const saved: InvoiceCustomizerConfig = {
      ...config,
      updatedAt: nowIso
    };

    const localTemplates = getStored<InvoiceCustomizerConfig>(LOCAL_INVOICE_TEMPLATES_KEY, [DEFAULT_INVOICE_TEMPLATE]);
    const map = new Map<string, InvoiceCustomizerConfig>();
    localTemplates.forEach(t => map.set(t.truckId, t));
    map.set(saved.truckId, saved);
    saveStored(LOCAL_INVOICE_TEMPLATES_KEY, Array.from(map.values()));

    try {
      const docRef = doc(db, INVOICE_TEMPLATES_COLLECTION, `tmpl-${saved.truckId}`);
      await setDoc(docRef, {
        ...saved,
        updatedAt: serverTimestamp()
      }, { merge: true });
    } catch (err) {
      console.warn('Firestore save invoice template error, cached locally:', err);
    }

    return saved;
  },

  // -------------------------------------------------------------
  // 10. MANUAL CATERING BIDDING PORTAL & CRM LEADS / QUOTES
  // -------------------------------------------------------------

  async getManualLeadsForTruck(truckId: string): Promise<ManualLead[]> {
    const deletedIds = getDeletedManualLeadIds();
    const localLeads = getStored<ManualLead>(LOCAL_MANUAL_LEADS_KEY, SEED_MANUAL_LEADS).filter(
      l => l && l.id && !deletedIds.has(l.id)
    );
    const truckLocal = localLeads.filter(l => l.truckId === truckId);

    try {
      const q = query(collection(db, MANUAL_LEADS_COLLECTION), where('truckId', '==', truckId));
      const snap = await getDocs(q);
      const firestoreLeads: ManualLead[] = [];

      snap.docs.forEach(docSnap => {
        const d = docSnap.data();
        const resolvedId = docSnap.id || d.id;
        if (deletedIds.has(resolvedId) || (d.id && deletedIds.has(d.id))) {
          deleteDoc(doc(db, MANUAL_LEADS_COLLECTION, docSnap.id)).catch(() => {});
          return;
        }
        firestoreLeads.push({
          ...d,
          id: resolvedId,
          createdAt: d.createdAt?.toDate ? d.createdAt.toDate().toISOString() : (d.createdAt || new Date().toISOString()),
          updatedAt: d.updatedAt?.toDate ? d.updatedAt.toDate().toISOString() : (d.updatedAt || new Date().toISOString()),
        } as ManualLead);
      });

      const mergedMap = new Map<string, ManualLead>();
      localLeads.forEach(l => {
        if (!deletedIds.has(l.id)) mergedMap.set(l.id, l);
      });
      firestoreLeads.forEach(l => {
        if (!deletedIds.has(l.id)) mergedMap.set(l.id, l);
      });
      const mergedArr = Array.from(mergedMap.values());
      saveStored(LOCAL_MANUAL_LEADS_KEY, mergedArr);
      return mergedArr.filter(l => l.truckId === truckId);
    } catch (err) {
      console.warn('Firestore getManualLeadsForTruck error, returning local cache:', err);
    }

    return truckLocal;
  },

  async saveManualLead(leadData: Omit<ManualLead, 'id' | 'createdAt' | 'updatedAt'> & { id?: string }): Promise<ManualLead> {
    const id = leadData.id || `lead-${Date.now()}-${Math.random().toString(36).substring(2, 7)}`;
    const nowIso = new Date().toISOString();

    const newLead: ManualLead = {
      ...leadData,
      id,
      status: leadData.status || 'NEW_LEAD',
      createdAt: nowIso,
      updatedAt: nowIso,
    };

    const deletedIds = getDeletedManualLeadIds();
    const localLeads = getStored<ManualLead>(LOCAL_MANUAL_LEADS_KEY, SEED_MANUAL_LEADS).filter(
      l => l && l.id && !deletedIds.has(l.id)
    );
    const updatedLocal = [newLead, ...localLeads.filter(l => l.id !== id)];
    saveStored(LOCAL_MANUAL_LEADS_KEY, updatedLocal);

    try {
      const sanitizedLead = sanitizeForFirestore(newLead);
      const docRef = doc(db, MANUAL_LEADS_COLLECTION, id);
      await setDoc(docRef, {
        ...sanitizedLead,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      }, { merge: true });
    } catch (err) {
      console.warn('Firestore saveManualLead error, saved to local cache:', err);
    }

    return newLead;
  },

  async updateLeadStatus(leadId: string, status: ManualLeadStatus): Promise<void> {
    const localLeads = getStored<ManualLead>(LOCAL_MANUAL_LEADS_KEY, SEED_MANUAL_LEADS);
    const updated = localLeads.map(l => l.id === leadId ? { ...l, status, updatedAt: new Date().toISOString() } : l);
    saveStored(LOCAL_MANUAL_LEADS_KEY, updated);

    try {
      const docRef = doc(db, MANUAL_LEADS_COLLECTION, leadId);
      await updateDoc(docRef, {
        status,
        updatedAt: serverTimestamp(),
      });
    } catch (err) {
      console.warn('Firestore updateLeadStatus error:', err);
    }
  },

  async updateManualLeadNotes(leadId: string, internalNotes: string): Promise<void> {
    const nowIso = new Date().toISOString();
    const localLeads = getStored<ManualLead>(LOCAL_MANUAL_LEADS_KEY, SEED_MANUAL_LEADS);
    const updated = localLeads.map(l =>
      l.id === leadId ? { ...l, internalNotes, updatedAt: nowIso } : l
    );
    saveStored(LOCAL_MANUAL_LEADS_KEY, updated);

    try {
      const docRef = doc(db, MANUAL_LEADS_COLLECTION, leadId);
      await updateDoc(docRef, {
        internalNotes,
        updatedAt: serverTimestamp(),
      });
    } catch (err) {
      console.warn('Firestore updateManualLeadNotes error:', err);
    }
  },

  async deleteManualLead(leadId: string): Promise<void> {
    if (!leadId) return;

    // 1. Collect linked quote IDs & invoice IDs and mark all as permanently deleted
    const localLeads = getStored<ManualLead>(LOCAL_MANUAL_LEADS_KEY, SEED_MANUAL_LEADS);
    const targetLead = localLeads.find(l => l.id === leadId);

    const localQuotes = getStored<ManualQuote>(LOCAL_MANUAL_QUOTES_KEY, SEED_MANUAL_QUOTES);
    const matchingQuotes = localQuotes.filter(q => q.leadId === leadId || q.id === leadId);
    const quoteIds = new Set<string>(matchingQuotes.map(q => q.id).filter(Boolean));

    const localInvoices = getStored<CateringInvoice>(LOCAL_INVOICES_KEY, SEED_INVOICES);
    const matchingInvoices = localInvoices.filter(
      inv =>
        inv.requestId === leadId ||
        (inv.bidId && quoteIds.has(inv.bidId)) ||
        (inv.id && quoteIds.has(inv.id.replace(/^inv-mq-/, '')))
    );
    const invoiceIds = new Set<string>(matchingInvoices.map(inv => inv.id).filter(Boolean));
    quoteIds.forEach(qId => invoiceIds.add(`inv-mq-${qId}`));

    markManualIdsDeleted([leadId, ...Array.from(quoteIds), ...Array.from(invoiceIds)]);

    // 2. Purge from localStorage and in-memory caches immediately
    saveStored(
      LOCAL_MANUAL_LEADS_KEY,
      localLeads.filter(l => l.id !== leadId)
    );
    saveStored(
      LOCAL_MANUAL_QUOTES_KEY,
      localQuotes.filter(q => q.leadId !== leadId && q.id !== leadId && !quoteIds.has(q.id))
    );
    saveStored(
      LOCAL_INVOICES_KEY,
      localInvoices.filter(
        inv =>
          inv.requestId !== leadId &&
          !(inv.bidId && quoteIds.has(inv.bidId)) &&
          !invoiceIds.has(inv.id)
      )
    );
    invoiceIds.forEach(invId => MEMORY_INVOICES_CACHE.delete(invId));
    MEMORY_INVOICES_CACHE.forEach((inv, key) => {
      if (inv.requestId === leadId || (inv.bidId && quoteIds.has(inv.bidId))) {
        MEMORY_INVOICES_CACHE.delete(key);
      }
    });

    // 3. Permanently delete from Firestore collections (manualLeads, manual_leads, manualQuotes, cateringInvoices, catering_invoices)
    try {
      await Promise.all([
        deleteDoc(doc(db, MANUAL_LEADS_COLLECTION, leadId)).catch(() => {}),
        deleteDoc(doc(db, 'manual_leads', leadId)).catch(() => {}),
      ]);

      // Also delete any manualLeads document where field `id == leadId` (in case doc ID differs)
      try {
        const leadFieldQuery = query(collection(db, MANUAL_LEADS_COLLECTION), where('id', '==', leadId));
        const leadFieldSnap = await getDocs(leadFieldQuery);
        for (const d of leadFieldSnap.docs) {
          await deleteDoc(doc(db, MANUAL_LEADS_COLLECTION, d.id)).catch(() => {});
        }
      } catch {
        // ignore
      }

      // Delete associated manualQuotes by ID and by `leadId == leadId`
      for (const qId of Array.from(quoteIds)) {
        await deleteDoc(doc(db, MANUAL_QUOTES_COLLECTION, qId)).catch(() => {});
      }
      try {
        const quotesQuery = query(collection(db, MANUAL_QUOTES_COLLECTION), where('leadId', '==', leadId));
        const quotesSnap = await getDocs(quotesQuery);
        for (const qDoc of quotesSnap.docs) {
          quoteIds.add(qDoc.id);
          invoiceIds.add(`inv-mq-${qDoc.id}`);
          markManualIdsDeleted([qDoc.id, `inv-mq-${qDoc.id}`]);
          await deleteDoc(doc(db, MANUAL_QUOTES_COLLECTION, qDoc.id)).catch(() => {});
        }
      } catch {
        // ignore
      }

      // Delete associated invoices in cateringInvoices and catering_invoices
      for (const invId of Array.from(invoiceIds)) {
        await deleteDoc(doc(db, INVOICES_COLLECTION, invId)).catch(() => {});
        await deleteDoc(doc(db, 'catering_invoices', invId)).catch(() => {});
      }
      for (const colName of [INVOICES_COLLECTION, 'catering_invoices']) {
        try {
          const invQuery = query(collection(db, colName), where('requestId', '==', leadId));
          const invSnap = await getDocs(invQuery);
          for (const invDoc of invSnap.docs) {
            markManualIdsDeleted([invDoc.id]);
            MEMORY_INVOICES_CACHE.delete(invDoc.id);
            await deleteDoc(doc(db, colName, invDoc.id)).catch(() => {});
          }
        } catch {
          // ignore
        }
      }

      if (targetLead?.truckId) {
        await this.removeCateringEventFromBookingSchedule(leadId, targetLead.truckId).catch(() => {});
      }
    } catch (err) {
      console.error('Firestore deleteManualLead error:', err);
      handleFirestoreError(err, 'delete', `${MANUAL_LEADS_COLLECTION}/${leadId}`);
    }
  },

  async getManualQuotesForTruck(truckId: string): Promise<ManualQuote[]> {
    const deletedIds = getDeletedManualLeadIds();
    const localQuotes = getStored<ManualQuote>(LOCAL_MANUAL_QUOTES_KEY, SEED_MANUAL_QUOTES).filter(
      q => q && q.id && !deletedIds.has(q.id) && !deletedIds.has(q.leadId)
    );
    const truckLocal = localQuotes.filter(q => q.truckId === truckId);

    try {
      const q = query(collection(db, MANUAL_QUOTES_COLLECTION), where('truckId', '==', truckId));
      const snap = await getDocs(q);
      const firestoreQuotes: ManualQuote[] = [];

      snap.docs.forEach(docSnap => {
        const d = docSnap.data();
        const resolvedId = docSnap.id || d.id;
        if (
          deletedIds.has(resolvedId) ||
          (d.id && deletedIds.has(d.id)) ||
          (d.leadId && deletedIds.has(d.leadId))
        ) {
          deleteDoc(doc(db, MANUAL_QUOTES_COLLECTION, docSnap.id)).catch(() => {});
          return;
        }
        firestoreQuotes.push({
          ...d,
          id: resolvedId,
          createdAt: d.createdAt?.toDate ? d.createdAt.toDate().toISOString() : (d.createdAt || new Date().toISOString()),
          updatedAt: d.updatedAt?.toDate ? d.updatedAt.toDate().toISOString() : (d.updatedAt || new Date().toISOString()),
        } as ManualQuote);
      });

      const mergedMap = new Map<string, ManualQuote>();
      localQuotes.forEach(mq => {
        if (!deletedIds.has(mq.id) && !deletedIds.has(mq.leadId)) {
          mergedMap.set(mq.id, mq);
        }
      });
      firestoreQuotes.forEach(mq => {
        if (!deletedIds.has(mq.id) && !deletedIds.has(mq.leadId)) {
          mergedMap.set(mq.id, mq);
        }
      });
      const mergedArr = Array.from(mergedMap.values());
      saveStored(LOCAL_MANUAL_QUOTES_KEY, mergedArr);
      return mergedArr.filter(q => q.truckId === truckId);
    } catch (err) {
      console.warn('Firestore getManualQuotesForTruck error, returning local cache:', err);
    }

    return truckLocal;
  },

  async getManualQuoteByPublicUuid(publicUuid: string): Promise<ManualQuote | null> {
    const deletedIds = getDeletedManualLeadIds();
    const localQuotes = getStored<ManualQuote>(LOCAL_MANUAL_QUOTES_KEY, SEED_MANUAL_QUOTES).filter(
      q => q && !deletedIds.has(q.id) && !deletedIds.has(q.leadId)
    );
    const foundLocal = localQuotes.find(q => q.publicUuid === publicUuid || q.id === publicUuid);

    try {
      const q = query(collection(db, MANUAL_QUOTES_COLLECTION), where('publicUuid', '==', publicUuid));
      const snap = await getDocs(q);
      if (!snap.empty) {
        const d = snap.docs[0].data();
        if (deletedIds.has(snap.docs[0].id) || (d.leadId && deletedIds.has(d.leadId))) {
          return null;
        }
        return {
          ...d,
          id: snap.docs[0].id,
          createdAt: d.createdAt?.toDate ? d.createdAt.toDate().toISOString() : (d.createdAt || new Date().toISOString()),
          updatedAt: d.updatedAt?.toDate ? d.updatedAt.toDate().toISOString() : (d.updatedAt || new Date().toISOString()),
        } as ManualQuote;
      }
    } catch (err) {
      console.warn('Firestore getManualQuoteByPublicUuid error:', err);
    }

    return foundLocal || null;
  },

  async createOrUpdateManualQuote(
    quoteData: Omit<ManualQuote, 'id' | 'publicUuid' | 'createdAt' | 'updatedAt'> & { id?: string; publicUuid?: string }
  ): Promise<ManualQuote> {
    const id = quoteData.id || `mq-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`;
    const publicUuid = quoteData.publicUuid || `q-${Math.random().toString(36).substring(2, 10)}-${Date.now().toString(36)}`;
    const nowIso = new Date().toISOString();

    const quote: ManualQuote = {
      ...quoteData,
      id,
      publicUuid,
      status: quoteData.status || 'QUOTE_SENT',
      sentAt: quoteData.sentAt || nowIso,
      createdAt: nowIso,
      updatedAt: nowIso,
    };

    const deletedIds = getDeletedManualLeadIds();
    const localQuotes = getStored<ManualQuote>(LOCAL_MANUAL_QUOTES_KEY, SEED_MANUAL_QUOTES).filter(
      q => q && !deletedIds.has(q.id) && !deletedIds.has(q.leadId)
    );
    const updated = [quote, ...localQuotes.filter(q => q.id !== id)];
    saveStored(LOCAL_MANUAL_QUOTES_KEY, updated);

    // Also update lead status to QUOTED
    if (quote.leadId) {
      await this.updateLeadStatus(quote.leadId, 'QUOTED');
    }

    try {
      const sanitizedQuote = sanitizeForFirestore(quote);
      const docRef = doc(db, MANUAL_QUOTES_COLLECTION, id);
      await setDoc(docRef, {
        ...sanitizedQuote,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      }, { merge: true });
    } catch (err) {
      console.warn('Firestore createOrUpdateManualQuote error, saved locally:', err);
    }

    return quote;
  },

  async updateQuoteStatus(quoteId: string, status: ManualQuoteStatus, metadata?: { declineReason?: string; openedAt?: string }): Promise<ManualQuote | null> {
    const localQuotes = getStored<ManualQuote>(LOCAL_MANUAL_QUOTES_KEY, SEED_MANUAL_QUOTES);
    let targetQuote: ManualQuote | null = null;
    const nowIso = new Date().toISOString();

    const updated = localQuotes.map(q => {
      if (q.id === quoteId || q.publicUuid === quoteId) {
        targetQuote = {
          ...q,
          status,
          updatedAt: nowIso,
          ...(metadata?.declineReason ? { declineReason: metadata.declineReason, declinedAt: nowIso } : {}),
          ...(metadata?.openedAt ? { openedAt: metadata.openedAt } : {}),
          ...(status === 'ACCEPTED' ? { acceptedAt: nowIso } : {})
        };
        return targetQuote;
      }
      return q;
    });

    saveStored(LOCAL_MANUAL_QUOTES_KEY, updated);

    if (targetQuote) {
      if (status === 'ACCEPTED') {
        await this.updateLeadStatus((targetQuote as ManualQuote).leadId, 'WON');
      } else if (status === 'DECLINED') {
        await this.updateLeadStatus((targetQuote as ManualQuote).leadId, 'LOST');
      }

      try {
        const docRef = doc(db, MANUAL_QUOTES_COLLECTION, (targetQuote as ManualQuote).id);
        await updateDoc(docRef, {
          status,
          updatedAt: serverTimestamp(),
          ...(metadata?.declineReason ? { declineReason: metadata.declineReason, declinedAt: nowIso } : {}),
          ...(metadata?.openedAt ? { openedAt: metadata.openedAt } : {}),
          ...(status === 'ACCEPTED' ? { acceptedAt: nowIso } : {})
        });
      } catch (err) {
        console.warn('Firestore updateQuoteStatus error:', err);
      }
    }

    return targetQuote;
  },

  async acceptManualQuote(
    quoteId: string,
    clientSelections?: {
      selectedPackageOptionId?: string;
      selectedExtraIds?: string[];
    }
  ): Promise<{ success: boolean; quote: ManualQuote; invoice?: CateringInvoice }> {
    const localQuotes = getStored<ManualQuote>(LOCAL_MANUAL_QUOTES_KEY, SEED_MANUAL_QUOTES);
    let existingQuote = localQuotes.find(q => q.id === quoteId || q.publicUuid === quoteId) || null;
    if (!existingQuote) {
      existingQuote = await this.getManualQuoteByPublicUuid(quoteId);
    }
    if (!existingQuote) throw new Error('Quote not found');

    // If client customized package tier or optional add-on upsells, recalculate and persist before accepting
    if (clientSelections && (clientSelections.selectedPackageOptionId || clientSelections.selectedExtraIds)) {
      const guestCount = Math.max(1, Number(existingQuote.guestCount) || 1);
      const chosenTier = existingQuote.packageOptions?.find(
        opt => opt.id === clientSelections.selectedPackageOptionId
      ) || existingQuote.packageOptions?.find(
        opt => opt.id === existingQuote!.selectedPackageOptionId
      );

      const basePerHeadRate = chosenTier ? Number(chosenTier.basePricePerPerson) : Number(existingQuote.basePerHeadRate);
      const packageNameSnapshot = chosenTier
        ? (chosenTier.tierName ? `${chosenTier.tierName} — ${chosenTier.packageName}` : chosenTier.packageName)
        : existingQuote.packageNameSnapshot;

      const selectedExtraIdSet = new Set(clientSelections.selectedExtraIds || []);

      const updatedExtras: ManualQuoteExtra[] = (existingQuote.selectedExtras || []).map(extra => {
        const isIncluded = extra.inclusionMode === 'INCLUDED';
        const isClientPicked = selectedExtraIdSet.has(extra.id);
        const isSelected = isIncluded || isClientPicked;
        const isFlat = extra.calculation_type === 'flat_fee' || (extra.unitLabel || '').toLowerCase().includes('flat');
        const unitPrice = Number(extra.unit_price ?? extra.pricePerUnit ?? 0);
        const computedTotal = Number((isFlat ? unitPrice : unitPrice * guestCount).toFixed(2));
        return {
          ...extra,
          selected: isSelected,
          clientSelected: isClientPicked,
          computed_total: computedTotal,
        };
      });

      const baseTotal = Number((basePerHeadRate * guestCount).toFixed(2));
      const extrasTotal = updatedExtras
        .filter(e => e.selected)
        .reduce((acc, e) => acc + Number(e.computed_total || 0), 0);

      const newSubtotal = Number((baseTotal + extrasTotal).toFixed(2));

      // Recalculate adjusters (especially percentage-based adjusters)
      const updatedAdjusters = (existingQuote.adjusters || []).map(adj => {
        if (adj.calculationType === 'percentage' && adj.rate !== undefined) {
          const rawAmt = Math.round(newSubtotal * (adj.rate / 100) * 100) / 100;
          const amt = adj.type === 'DISCOUNT' ? -Math.abs(rawAmt) : Math.abs(rawAmt);
          return {
            ...adj,
            amount: amt,
            description: `${adj.rate}% of $${newSubtotal.toFixed(2)} subtotal`,
          };
        }
        return adj;
      });

      const adjustmentsAmount = Number(
        updatedAdjusters.reduce((acc, a) => acc + Number(a.amount || 0), 0).toFixed(2)
      );
      const preTaxTotal = Math.max(0, newSubtotal + adjustmentsAmount);
      const taxRatePct = existingQuote.taxRatePct ?? (existingQuote.subtotalAmount > 0 ? Number(((existingQuote.taxAmount / existingQuote.subtotalAmount) * 100).toFixed(2)) : 10.1);
      const taxAmount = Number((preTaxTotal * (taxRatePct / 100)).toFixed(2));
      const totalAmount = Number((preTaxTotal + taxAmount).toFixed(2));

      // Rebuild lineItems with explicit breakdown for base package, chosen upgrades, and adjusters
      const rebuiltLineItems: ManualQuoteLineItem[] = [
        {
          id: 'li-base',
          itemType: 'BASE_PACKAGE',
          title: `${packageNameSnapshot} ($${basePerHeadRate.toFixed(2)}/guest × ${guestCount} guests)`,
          quantity: guestCount,
          unitPrice: basePerHeadRate,
          totalPrice: baseTotal,
          unitLabel: 'per guest',
          category: 'entree',
          description: chosenTier?.description || `Base catering package for ${guestCount} guests`,
        },
      ];

      updatedExtras.filter(e => e.selected).forEach(e => {
        const isFlat = e.calculation_type === 'flat_fee' || (e.unitLabel || '').toLowerCase().includes('flat');
        const unitPrice = Number(e.unit_price ?? e.pricePerUnit ?? 0);
        const qty = isFlat ? 1 : guestCount;
        const tot = Number((isFlat ? unitPrice : unitPrice * guestCount).toFixed(2));
        const breakdownSuffix = isFlat
          ? `+$${unitPrice.toFixed(2)} flat fee`
          : `+$${unitPrice.toFixed(2)}/guest × ${guestCount} guests`;

        rebuiltLineItems.push({
          id: `li-ext-${e.id}`,
          itemType: 'PACKAGE_EXTRA',
          title: `${e.inclusionMode === 'INCLUDED' ? 'Included Add-On' : 'Selected Upgrade'}: ${e.name} (${breakdownSuffix})`,
          quantity: qty,
          unitPrice,
          totalPrice: tot,
          unitLabel: isFlat ? 'flat fee' : 'per guest',
          category: e.category || 'upgrade',
          description: e.description ? `${e.description} — ${breakdownSuffix}` : `Add-on upgrade (${breakdownSuffix})`,
        });
      });

      updatedAdjusters.forEach(adj => {
        rebuiltLineItems.push({
          id: `li-adj-${adj.id}`,
          itemType: adj.type === 'TRAVEL_FEE' ? 'TRAVEL_FEE' : adj.type === 'DISCOUNT' ? 'DISCOUNT' : 'CUSTOM_SERVICE',
          title: adj.description ? `${adj.label} (${adj.description})` : adj.label,
          quantity: 1,
          unitPrice: adj.amount,
          totalPrice: adj.amount,
          unitLabel: 'flat fee',
          category: 'service',
          description: adj.description,
        });
      });

      existingQuote = await this.createOrUpdateManualQuote({
        ...existingQuote,
        packageId: chosenTier?.packageId || existingQuote.packageId,
        packageNameSnapshot,
        basePerHeadRate,
        selectedPackageOptionId: chosenTier?.id || existingQuote.selectedPackageOptionId,
        selectedExtras: updatedExtras,
        selectedUpsellIds: Array.from(selectedExtraIdSet),
        adjusters: updatedAdjusters,
        subtotalAmount: newSubtotal,
        adjustmentsAmount,
        taxRatePct,
        taxAmount,
        totalAmount,
        lineItems: rebuiltLineItems,
      });
    }

    const quote = await this.updateQuoteStatus(existingQuote.id, 'ACCEPTED');
    if (!quote) throw new Error('Quote not found');

    // Auto-generate invoice for seamless lead-to-cash accounting with complete itemized breakdown
    let invoice: CateringInvoice | undefined;
    try {
      const depositPct = 50;
      const depositAmt = Number(((quote.totalAmount * depositPct) / 100).toFixed(2));
      const balanceAmt = Number((quote.totalAmount - depositAmt).toFixed(2));

      let resolvedTruckName = 'Food Truck';
      try {
        const truckObj = await truckService.getTruckById(quote.truckId);
        if (truckObj?.name) resolvedTruckName = truckObj.name;
      } catch {
        // fallback to default
      }

      const newInvoiceData: Omit<CateringInvoice, 'id' | 'createdAt' | 'updatedAt'> = {
        invoiceNumber: `INV-MQ-${Date.now().toString().slice(-6)}`,
        requestId: quote.leadId,
        bidId: quote.id,
        truckId: quote.truckId,
        truckName: resolvedTruckName,
        clientName: quote.clientName,
        clientEmail: quote.clientEmail,
        clientPhone: quote.clientPhone || '',
        eventAddress: quote.eventLocation,
        eventDate: quote.eventDate,
        headcount: quote.guestCount,
        lineItems: quote.lineItems.map(li => ({
          title: li.title,
          price: li.unitPrice,
          description: li.description || (li.itemType === 'PACKAGE_EXTRA' ? `Upgrade rate: +$${Number(li.unitPrice).toFixed(2)} ${li.unitLabel || ''}` : li.title),
          quantity: li.quantity,
          unitPrice: li.unitPrice,
          totalPrice: li.totalPrice,
          unitLabel: li.unitLabel || (li.quantity === 1 && li.itemType !== 'BASE_PACKAGE' ? 'flat fee' : 'per guest'),
          isUpgrade: li.itemType === 'PACKAGE_EXTRA',
          category: li.itemType === 'PACKAGE_EXTRA' ? 'upgrade' : li.itemType === 'BASE_PACKAGE' ? 'entree' : 'service',
        })),
        subtotalAmount: Number((quote.subtotalAmount + (quote.adjustmentsAmount || 0)).toFixed(2)),
        taxRatePct: quote.taxRatePct ?? (quote.subtotalAmount > 0 ? Number(((quote.taxAmount / quote.subtotalAmount) * 100).toFixed(2)) : 10.4),
        taxJurisdictionName: quote.taxJurisdictionName,
        taxJurisdictionCode: quote.taxJurisdictionCode,
        taxAmount: quote.taxAmount,
        totalAmount: quote.totalAmount,
        depositDueAmount: depositAmt,
        depositDueDate: quote.validUntil,
        balanceDueAmount: balanceAmt,
        balanceDueDate: quote.eventDate,
        status: 'draft',
        paymentTermsNotes: quote.paymentTermsNotes || '50% deposit required to lock date.',
      };

      const localInvoices = getStored<CateringInvoice>(LOCAL_INVOICES_KEY, SEED_INVOICES);
      const invId = `inv-${Date.now()}`;
      const nowIso = new Date().toISOString();
      const createdInvoice: CateringInvoice = {
        ...newInvoiceData,
        id: invId,
        createdAt: nowIso,
        updatedAt: nowIso,
      };
      saveStored(LOCAL_INVOICES_KEY, [createdInvoice, ...localInvoices]);
      invoice = createdInvoice;

      try {
        const docRef = doc(db, INVOICES_COLLECTION, invId);
        await setDoc(docRef, {
          ...createdInvoice,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      } catch (e) {
        console.warn('Firestore invoice save error for manual quote:', e);
      }
    } catch (err) {
      console.warn('Failed to auto-generate invoice for accepted manual quote:', err);
    }

    return {
      success: true,
      quote,
      invoice
    };
  },

  async resetToSeedData(): Promise<void> {
    saveStored(LOCAL_REQUESTS_KEY, SEED_REQUESTS);
    saveStored(LOCAL_BIDS_KEY, SEED_BIDS);
    saveStored(LOCAL_DISPATCHES_KEY, SEED_DISPATCHES);
    saveStored(LOCAL_PACKAGES_KEY, SEED_MENU_PACKAGES);
    saveStored(LOCAL_INVOICES_KEY, SEED_INVOICES);
    saveStored(LOCAL_MESSAGES_KEY, SEED_MESSAGES);
    saveStored(LOCAL_CHANGE_ORDERS_KEY, SEED_CHANGE_ORDERS);
    saveStored(LOCAL_INVOICE_TEMPLATES_KEY, [DEFAULT_INVOICE_TEMPLATE]);
    saveStored(LOCAL_MANUAL_LEADS_KEY, SEED_MANUAL_LEADS);
    saveStored(LOCAL_MANUAL_QUOTES_KEY, SEED_MANUAL_QUOTES);
  },

  /**
   * Submit an event cancellation request from the host/client portal.
   * Persists status to Firestore, updates local state, and dispatches real-time
   * in-app notifications and email logs to all awarded/assigned food truck operators.
   */
  async requestEventCancellation(
    requestId: string,
    reason: string,
    userIdentifier: string = 'Event Host',
    clientAccessToken?: string
  ): Promise<{ success: boolean; message: string; truckIdsNotified: string[]; isUndispatched?: boolean }> {
    const nowIso = new Date().toISOString();
    const localRequests = getStored<CateringRequest>(LOCAL_REQUESTS_KEY, SEED_REQUESTS);
    const localReq = localRequests.find(r => r.id === requestId) || null;

    // Always prefer the freshest Firestore record so dispatchedTruckIds / awardedBidId / status are up-to-date
    let firestoreReq: CateringRequest | null = null;
    try {
      firestoreReq = await this.getRequestById(requestId);
    } catch {
      firestoreReq = null;
    }
    const targetReq = firestoreReq ? { ...(localReq || {}), ...firestoreReq } as CateringRequest : localReq;

    const reqAny = (targetReq || {}) as any;
    const tokenProof = clientAccessToken || reqAny.clientAccessToken || undefined;

    // 1. Determine whether this RFP has actually been dispatched to any food trucks
    const dispatchedTruckIdsFromReq: string[] = Array.from(new Set([
      ...(Array.isArray(reqAny.dispatchedTruckIds) ? reqAny.dispatchedTruckIds : []),
      ...(Array.isArray(reqAny.assigned_vendor_ids) ? reqAny.assigned_vendor_ids : []),
      ...(Array.isArray(reqAny.assignedTruckIds) ? reqAny.assignedTruckIds : []),
      ...(Array.isArray(reqAny.selectedTruckIds) ? reqAny.selectedTruckIds : []),
      ...(reqAny.exclusiveTruckId ? [reqAny.exclusiveTruckId] : []),
      ...(reqAny.targetTruckId ? [reqAny.targetTruckId] : []),
      ...(reqAny.winningTruckId ? [reqAny.winningTruckId] : []),
      ...(reqAny.awardedTruckId ? [reqAny.awardedTruckId] : []),
    ].filter(Boolean)));

    // Check active dispatches in Firestore / local storage for this request
    try {
      const allDispatches = await this.getAllDispatches();
      allDispatches
        .filter(d => d.requestId === requestId && d.truckId)
        .forEach(d => {
          if (d.truckId && !dispatchedTruckIdsFromReq.includes(d.truckId)) {
            dispatchedTruckIdsFromReq.push(d.truckId);
          }
          if (Array.isArray((d as any).targetTruckIds)) {
            (d as any).targetTruckIds.forEach((tid: string) => {
              if (tid && !dispatchedTruckIdsFromReq.includes(tid)) {
                dispatchedTruckIdsFromReq.push(tid);
              }
            });
          }
        });
    } catch {
      // Clients cannot list cateringDispatches directly; rely on request fields + bids below
    }

    // Check bids for this request
    const bidTruckIds: string[] = [];
    try {
      if (targetReq?.awardedBidId) {
        const bidDoc = await getDoc(doc(db, 'cateringBids', targetReq.awardedBidId));
        if (bidDoc.exists()) {
          const bidData = bidDoc.data();
          if (bidData?.truckId) {
            bidTruckIds.push(bidData.truckId);
          }
        }
      }

      const bidsQuery = query(collection(db, 'cateringBids'), where('requestId', '==', requestId));
      const bidsSnap = await getDocs(bidsQuery);
      bidsSnap.docs.forEach(d => {
        const bidData = d.data();
        if (bidData?.truckId && !bidTruckIds.includes(bidData.truckId)) {
          bidTruckIds.push(bidData.truckId);
        }
      });
    } catch (err) {
      console.warn('Failed to query bids from Firestore:', err);
    }

    if (bidTruckIds.length === 0) {
      const localBids = getStored<CateringBid>(LOCAL_BIDS_KEY, SEED_BIDS);
      if (targetReq?.awardedBidId) {
        const winningBid = localBids.find(b => b.id === targetReq?.awardedBidId);
        if (winningBid?.truckId) {
          bidTruckIds.push(winningBid.truckId);
        }
      }
      const matchingBids = localBids.filter(b => b.requestId === requestId);
      matchingBids.forEach(b => {
        if (b.truckId && !bidTruckIds.includes(b.truckId)) {
          bidTruckIds.push(b.truckId);
        }
      });
    }

    // Strictly determine if the RFP was actually dispatched before cancellation was requested.
    // Even if a guest client cannot query cateringDispatches/cateringBids directly, the request's own
    // status (DISPATCHED / BIDDING_OPEN / AWARDED) or targetTruckCount/bidsCount proves it was dispatched!
    const currentStatusUpper = String(targetReq?.status || '').toUpperCase();
    const statusIndicatesDispatched = ['DISPATCHED', 'BIDDING_OPEN', 'AWARDED', 'CONFIRMED', 'SELECTED'].includes(currentStatusUpper);
    const wasPendingTriage = currentStatusUpper === 'PENDING' && dispatchedTruckIdsFromReq.length === 0 && bidTruckIds.length === 0;
    const hasBeenDispatched =
      !wasPendingTriage &&
      (statusIndicatesDispatched ||
        dispatchedTruckIdsFromReq.length > 0 ||
        bidTruckIds.length > 0 ||
        Boolean(targetReq?.awardedBidId) ||
        Boolean(reqAny.winningTruckId) ||
        Boolean(reqAny.awardedTruckId) ||
        Boolean(reqAny.selectedBidId) ||
        Number(reqAny.bidsCount || 0) > 0 ||
        Number(reqAny.targetTruckCount || 0) > 0);

    // Only notify trucks if the RFP has actually been dispatched! Never fall back to hardcoded trucks.
    let targetTruckIds: string[] = [];
    if (hasBeenDispatched) {
      targetTruckIds = Array.from(
        new Set([
          ...bidTruckIds,
          ...dispatchedTruckIdsFromReq,
          ...(Array.isArray(targetReq?.assigned_vendor_ids) ? targetReq!.assigned_vendor_ids : [])
        ].filter(Boolean))
      );
    }

    const cancellationStatusVal = hasBeenDispatched ? 'pending_owner_review' : 'pending_admin_review';

    const firestoreCancelPayload = sanitizeForFirestore({
      status: 'cancellation_pending',
      cancellationReason: reason,
      cancellationRequestedAt: nowIso,
      cancellationRequestedBy: userIdentifier,
      cancellationInitiatedBy: 'host',
      cancellationStatus: cancellationStatusVal,
      ...(tokenProof ? { cancellationTokenProof: tokenProof } : {}),
      isDispatchedBeforeCancellation: hasBeenDispatched,
      assigned_vendor_ids: targetTruckIds,
      vendors_approved: [],
      vendors_fee_approved: [],
      vendors_denied: [],
      updatedAt: serverTimestamp()
    });

    // 2. Persist to BOTH Firestore catering_requests and cateringRequests documents FIRST
    let persistedPrimary = false;
    let persistedSecondary = false;
    let lastFirestoreError: any = null;

    try {
      await setDoc(doc(db, 'catering_requests', requestId), firestoreCancelPayload, { merge: true });
      persistedPrimary = true;
    } catch (err) {
      lastFirestoreError = err;
      console.warn('Firestore catering_requests cancellation update error:', err);
    }

    try {
      await setDoc(doc(db, REQUESTS_COLLECTION, requestId), firestoreCancelPayload, { merge: true });
      persistedSecondary = true;
    } catch (err) {
      lastFirestoreError = err;
      console.warn('Firestore cateringRequests cancellation update error:', err);
    }

    if (!persistedPrimary && !persistedSecondary) {
      throw new Error(
        `Could not save cancellation request to database (${lastFirestoreError?.code || lastFirestoreError?.message || 'permission denied'}). Please sign in or contact support.`
      );
    }

    // 3. Update local state cache after confirmed Firestore write
    const existingInLocal = localRequests.some(r => r.id === requestId);
    const updatedRequests = existingInLocal
      ? localRequests.map(r => {
          if (r.id === requestId) {
            return {
              ...r,
              status: 'cancellation_pending' as CateringRequestStatus,
              cancellationReason: reason,
              cancellationRequestedAt: nowIso,
              cancellationRequestedBy: userIdentifier,
              cancellationInitiatedBy: 'host' as const,
              cancellationStatus: cancellationStatusVal,
              isDispatchedBeforeCancellation: hasBeenDispatched,
              assigned_vendor_ids: targetTruckIds,
              vendors_approved: [],
              vendors_fee_approved: [],
              vendors_denied: [],
              updatedAt: nowIso
            };
          }
          return r;
        })
      : targetReq
      ? [
          {
            ...targetReq,
            status: 'cancellation_pending' as CateringRequestStatus,
            cancellationReason: reason,
            cancellationRequestedAt: nowIso,
            cancellationRequestedBy: userIdentifier,
            cancellationInitiatedBy: 'host' as const,
            cancellationStatus: cancellationStatusVal,
            isDispatchedBeforeCancellation: hasBeenDispatched,
            assigned_vendor_ids: targetTruckIds,
            vendors_approved: [],
            vendors_fee_approved: [],
            vendors_denied: [],
            updatedAt: nowIso
          } as any,
          ...localRequests
        ]
      : localRequests;
    saveStored(LOCAL_REQUESTS_KEY, updatedRequests);

    // 4. Update or create Firestore catering_events document for consensus synchronization
    try {
      const initialApprovals: Record<string, 'pending'> = {};
      targetTruckIds.forEach(id => { initialApprovals[id] = 'pending'; });

      const eventRef = doc(db, 'catering_events', requestId);
      await setDoc(eventRef, sanitizeForFirestore({
        id: requestId,
        client_name: targetReq?.clientName || userIdentifier || 'Event Host',
        clientEmail: targetReq?.clientEmail,
        clientUserId: (targetReq as any)?.clientUserId || (targetReq as any)?.userId,
        event_date: targetReq?.eventDate || targetReq?.serviceStartTime || nowIso,
        location_name: targetReq?.locationName || targetReq?.eventAddress || 'Bellevue, WA',
        status: 'cancellation_pending',
        cancellation_reason: reason,
        cancellation_requested_at: nowIso,
        cancellation_requested_by: userIdentifier,
        ...(tokenProof ? { cancellationTokenProof: tokenProof } : {}),
        isDispatchedBeforeCancellation: hasBeenDispatched,
        assigned_vendor_ids: targetTruckIds,
        vendor_cancellation_approvals: initialApprovals,
        vendors_approved: [],
        vendors_fee_approved: [],
        vendors_denied: [],
        updatedAt: serverTimestamp()
      }), { merge: true });
    } catch (err) {
      console.warn('Firestore catering_events update error:', err);
    }

    // 5. Always notify Super Admin of the cancellation request
    const eventTitleStr = targetReq?.eventTitle || targetReq?.eventType || 'Catering Event';
    const eventDateStr = (targetReq?.eventDate || targetReq?.serviceStartTime || 'Upcoming Event').split('T')[0];
    const clientNameStr = targetReq?.clientName || userIdentifier || 'Event Host';

    try {
      await adminNotificationService.triggerNotification({
        type: 'CANCELLATION_REQUESTED',
        title: hasBeenDispatched
          ? `⚠️ Host Cancellation Request: ${eventTitleStr}`
          : `🚨 Undispatched RFP Cancellation: ${eventTitleStr}`,
        message: hasBeenDispatched
          ? `${clientNameStr} requested to cancel "${eventTitleStr}" (${eventDateStr}). Dispatched to ${targetTruckIds.length} truck(s). Reason: "${reason || 'Not specified'}".`
          : `${clientNameStr} requested to cancel "${eventTitleStr}" (${eventDateStr}) BEFORE it was dispatched to any food trucks. Reason: "${reason || 'Not specified'}". Super Admin action required.`,
        requestId,
        eventDetails: {
          eventType: eventTitleStr,
          eventDate: eventDateStr,
          clientName: clientNameStr,
          clientEmail: targetReq?.clientEmail,
          headcount: targetReq?.headcount,
          amount: targetReq?.budgetAmount,
          cancellationReason: reason || 'Host requested cancellation',
          isDispatched: hasBeenDispatched
        }
      });

      await notificationService.createNotification({
        recipientId: 'super_admin',
        recipientRole: 'all',
        type: 'cancellation_request',
        title: hasBeenDispatched
          ? `Cancellation Request: ${eventTitleStr}`
          : `Undispatched RFP Cancellation: ${eventTitleStr}`,
        message: `${clientNameStr} requested event cancellation. Reason: ${reason || 'Not specified'}`,
        requestId,
        linkUrl: `/admin?tab=catering&requestId=${requestId}`
      }).catch(() => {});
    } catch (adminErr) {
      console.warn('Super Admin cancellation notification warning:', adminErr);
    }

    // 6. ONLY notify food truck owners if the RFP has actually been dispatched to them!
    if (hasBeenDispatched && targetTruckIds.length > 0) {
      try {
        await ownerNotificationService.notifyAwardedTrucksOfCancellation({
          truckIds: targetTruckIds,
          requestId,
          eventTitle: eventTitleStr,
          eventDate: eventDateStr,
          clientName: clientNameStr,
          cancellationReason: reason,
          headcount: targetReq?.headcount,
          amount: targetReq?.budgetAmount
        });

        targetTruckIds.forEach((truckId) => {
          notificationService.createNotification({
            recipientId: truckId,
            recipientRole: 'owner',
            type: 'cancellation_request',
            title: `Cancellation Request for ${eventTitleStr}`,
            message: `${clientNameStr} requested event cancellation. Reason: ${reason}`,
            requestId: requestId,
            linkUrl: `/portal?tab=catering&requestId=${requestId}&openCancellation=true`,
          }).catch(err => console.warn('Failed to dispatch notification for cancellation:', err));
        });
      } catch (err) {
        console.warn('Owner notification dispatch warning:', err);
      }

      return {
        success: true,
        message: 'Cancellation request submitted and dispatched to assigned food truck owners and Super Admin.',
        truckIdsNotified: targetTruckIds,
        isUndispatched: false
      };
    } else {
      // Ensure no stale owner notifications exist for this undispatched RFP
      try {
        await ownerNotificationService.deleteNotificationsForRequest(requestId);
      } catch {
        // ignore
      }

      return {
        success: true,
        message: 'Cancellation request sent to Super Admin (RFP has not been dispatched to food trucks yet).',
        truckIdsNotified: [],
        isUndispatched: true
      };
    }
  },

  /**
   * Responds to an event cancellation request from the owner dashboard.
   * Updates Firestore and local state with consensus, full waiver, or penalty fee policies.
   */
  async respondToCancellationRequest(
    requestId: string,
    truckId: string,
    decision: 'accept_full' | 'accept_penalty' | 'reject',
    options?: { penaltyAmount?: number; reasonNote?: string }
  ): Promise<{ finalStatus: string; message: string }> {
    const voteChoice = decision === 'accept_full' ? 'approve' : decision === 'accept_penalty' ? 'fee' : 'deny';
    const reasonNote = options?.reasonNote || '';
    const nowIso = new Date().toISOString();

    const localRequests = getStored<CateringRequest>(LOCAL_REQUESTS_KEY, SEED_REQUESTS);
    const localTargetReq = localRequests.find(r => r.id === requestId) || null;
    let freshTargetReq: CateringRequest | null = null;
    try {
      freshTargetReq = await this.getRequestById(requestId);
    } catch {
      freshTargetReq = null;
    }
    const targetReq = freshTargetReq || localTargetReq;
    const oldStatus = targetReq ? targetReq.status : 'cancellation_pending';

    // Determine the actual contractual truck(s) required for consensus.
    // Non-winning broadcasted RFP recipients must NEVER block the awarded/acting truck from finalizing a cancellation!
    const awardedTruckIds = new Set<string>();
    const reqAny = (targetReq || {}) as any;
    if (reqAny.awardedTruckId) awardedTruckIds.add(reqAny.awardedTruckId);
    if (reqAny.winningTruckId) awardedTruckIds.add(reqAny.winningTruckId);
    try {
      const reqBids = await this.getBidsForRequest(requestId);
      reqBids.forEach((b) => {
        if (b.truckId && isBidAcceptedOrAwarded(b.status)) {
          awardedTruckIds.add(b.truckId);
        }
      });
    } catch {
      // ignore bid lookup errors
    }

    // If multiple trucks actually won contracts on a multi-truck festival event, require consensus among those awarded trucks.
    // Otherwise (standard 1-truck contract or pre-award RFP cancellation), the acting truck's decision finalizes immediately!
    const requiredConsensusVendorIds =
      awardedTruckIds.size > 1
        ? Array.from(awardedTruckIds)
        : [truckId];

    let finalStatus = 'cancellation_pending';
    let message = '';

    // First attempt Firestore transaction on catering_events with the true contractual vendor list
    try {
      const res = await this.onUpdateEventTransaction(
        requestId,
        truckId,
        voteChoice,
        reasonNote,
        requiredConsensusVendorIds
      );
      finalStatus = res.finalStatus;
      message = res.message;
    } catch (err) {
      console.warn('Transaction on catering_events fallback:', err);
      finalStatus = decision === 'accept_full' ? 'cancelled' : decision === 'accept_penalty' ? 'cancelled_with_fee' : 'AWARDED';
      message = decision === 'accept_full' 
        ? 'Cancellation accepted with full fee waiver.'
        : decision === 'accept_penalty'
        ? 'Cancellation accepted with penalty fee terms.'
        : 'Cancellation rejected. Event contract restored.';
    }

    // Update cateringRequests collection and local cache
    const mappedReqStatus = (finalStatus === 'active' || finalStatus === 'AWARDED') 
      ? 'AWARDED' 
      : (finalStatus === 'cancelled_with_fee') 
      ? 'cancelled_with_fee' 
      : (finalStatus === 'cancelled') 
      ? 'CANCELLED' 
      : 'cancellation_pending';

    // Compute updated vendor consensus arrays for request documents
    const prevApproved: string[] = Array.isArray((targetReq as any)?.vendors_approved) ? (targetReq as any).vendors_approved.filter((id: string) => id !== truckId) : [];
    const prevFeeApproved: string[] = Array.isArray((targetReq as any)?.vendors_fee_approved) ? (targetReq as any).vendors_fee_approved.filter((id: string) => id !== truckId) : [];
    const prevDenied: string[] = Array.isArray((targetReq as any)?.vendors_denied) ? (targetReq as any).vendors_denied.filter((id: string) => id !== truckId) : [];
    const prevNotes: Record<string, string> = { ...(((targetReq as any)?.owner_reason_notes) || {}) };
    if (reasonNote.trim()) {
      prevNotes[truckId] = reasonNote.trim();
    }

    const nextApproved = decision === 'accept_full' ? [...prevApproved, truckId] : prevApproved;
    const nextFeeApproved = decision === 'accept_penalty' ? [...prevFeeApproved, truckId] : prevFeeApproved;
    const nextDenied = decision === 'reject' ? [...prevDenied, truckId] : prevDenied;
    const nextCancelStatus = decision === 'accept_full' ? 'approved_full_refund' : decision === 'accept_penalty' ? 'approved_with_penalty' : 'rejected';

    const resolutionPayload = sanitizeForFirestore({
      status: mappedReqStatus,
      cancellationStatus: nextCancelStatus,
      cancellation_penalty_amount: options?.penaltyAmount ?? 0,
      cancellationResolution: {
        resolvedAt: nowIso,
        penaltyFeeAmount: options?.penaltyAmount || 0,
        resolvedByTruckId: truckId,
        notes: reasonNote
      },
      vendors_approved: nextApproved,
      vendors_fee_approved: nextFeeApproved,
      vendors_denied: nextDenied,
      owner_reason_notes: prevNotes,
      updatedAt: serverTimestamp()
    });

    // Sync to primary 'cateringRequests' and duplicate 'catering_requests' collections
    let savedToPrimary = false;
    let savedToDuplicate = false;
    let lastSaveError: any = null;

    try {
      const reqRef = doc(db, REQUESTS_COLLECTION, requestId);
      await setDoc(reqRef, resolutionPayload, { merge: true });
      savedToPrimary = true;
    } catch (err) {
      lastSaveError = err;
      console.warn('Firestore cateringRequests update error:', err);
    }

    try {
      const reqRef2 = doc(db, 'catering_requests', requestId);
      await setDoc(reqRef2, resolutionPayload, { merge: true });
      savedToDuplicate = true;
    } catch (err) {
      lastSaveError = err;
      console.warn('Firestore catering_requests update error:', err);
    }

    if (!savedToPrimary && !savedToDuplicate) {
      throw new Error(
        `Failed to save cancellation resolution to Firestore (${lastSaveError?.code || lastSaveError?.message || 'permission denied'}).`
      );
    }

    let updatedReq: CateringRequest | null = null;

    const updatedRequests = localRequests.map(r => {
      if (r.id === requestId) {
        updatedReq = {
          ...r,
          status: mappedReqStatus as CateringRequestStatus,
          cancellationStatus: nextCancelStatus,
          cancellation_penalty_amount: options?.penaltyAmount,
          vendors_approved: nextApproved,
          vendors_fee_approved: nextFeeApproved,
          vendors_denied: nextDenied,
          owner_reason_notes: prevNotes,
          cancellationResolution: {
            resolvedAt: nowIso,
            penaltyFeeAmount: options?.penaltyAmount,
            resolvedByTruckId: truckId,
            notes: reasonNote
          },
          updatedAt: nowIso
        } as any;
        return updatedReq!;
      }
      return r;
    });
    saveStored(LOCAL_REQUESTS_KEY, updatedRequests);

    // Dispatch automated status transition notifications (sync email / dashboard updates for host & truck)
    if (updatedReq && oldStatus !== mappedReqStatus) {
      try {
        await cateringStatusTriggerService.dispatchStatusChangeNotifications(
          updatedReq,
          oldStatus,
          mappedReqStatus
        );
      } catch (err) {
        console.warn('Failed to dispatch cancellation status change notifications:', err);
      }
    }

    // If finalized (no longer pending), clean up pending cancellation alerts and remove cancelled event from schedule
    if (mappedReqStatus !== 'cancellation_pending') {
      try {
        await ownerNotificationService.deleteNotificationsForRequest(requestId);
      } catch {
        // non-blocking
      }
      if (typeof window !== 'undefined') {
        try {
          window.dispatchEvent(new CustomEvent('owner_cancellation_resolved', { detail: { requestId, status: mappedReqStatus } }));
        } catch {
          // non-blocking
        }
      }
      if (mappedReqStatus === 'CANCELLED' || mappedReqStatus === 'cancelled_with_fee') {
        try {
          await this.removeCateringEventFromBookingSchedule(requestId, truckId);
        } catch {
          // non-blocking
        }
      }
    }

    // Notify truck owner panel of resolution confirmation
    try {
      await ownerNotificationService.triggerNotification({
        truckId,
        type: 'CANCELLATION_RESOLVED',
        title: `Cancellation Resolved: ${mappedReqStatus}`,
        message,
        requestId,
        eventDetails: {
          cancellationReason: reasonNote,
          penaltyAmount: options?.penaltyAmount
        }
      });
    } catch (e) {
      // non-blocking
    }

    return { finalStatus: mappedReqStatus, message };
  },

  async onUpdateEventTransaction(
    eventId: string,
    activeVendorId: string,
    voteChoice: 'approve' | 'approve_with_fee' | 'fee' | 'deny',
    reasonNote: string = '',
    requiredVendorIdsOverride?: string[]
  ): Promise<{ finalStatus: string; message: string }> {
    try {
      let finalStatus = 'cancellation_pending';
      await runTransaction(db, async (transaction) => {
        const eventRef = doc(db, 'catering_events', eventId);
        const docSnap = await transaction.get(eventRef);

        if (!docSnap.exists()) {
          // If document doesn't exist yet, create initial structure
          const consensusVendors =
            Array.isArray(requiredVendorIdsOverride) && requiredVendorIdsOverride.length > 0
              ? requiredVendorIdsOverride
              : [activeVendorId];
          finalStatus = voteChoice === 'deny'
            ? 'active'
            : consensusVendors.length <= 1
            ? (voteChoice === 'approve' ? 'cancelled' : 'cancelled_with_fee')
            : 'cancellation_pending';
          const fallbackData = {
            id: eventId,
            status: finalStatus,
            lastActingVendorId: activeVendorId,
            assigned_vendor_ids: consensusVendors,
            vendors_approved: voteChoice === 'approve' ? [activeVendorId] : [],
            vendors_fee_approved: (voteChoice === 'fee' || voteChoice === 'approve_with_fee') ? [activeVendorId] : [],
            vendors_denied: voteChoice === 'deny' ? [activeVendorId] : [],
            owner_reason_notes: { [activeVendorId]: reasonNote.trim() },
            updatedAt: new Date().toISOString()
          };
          transaction.set(eventRef, fallbackData);
          return;
        }

        const data = docSnap.data();

        // 1. Explicit Read with fallback defaults
        const currentApproved: string[] = data?.vendors_approved ?? [];
        const currentFeeApproved: string[] = data?.vendors_fee_approved ?? [];
        const currentDenied: string[] = data?.vendors_denied ?? [];
        const assignedVendorIds: string[] =
          Array.isArray(requiredVendorIdsOverride) && requiredVendorIdsOverride.length > 0
            ? requiredVendorIdsOverride
            : (data?.assigned_vendor_ids ?? [activeVendorId]);
        const currentNotes: Record<string, string> = data?.owner_reason_notes ?? {};

        // Clean out previous vote from all lists for this vendor
        const filteredApproved = currentApproved.filter((id) => id !== activeVendorId);
        const filteredFeeApproved = currentFeeApproved.filter((id) => id !== activeVendorId);
        const filteredDenied = currentDenied.filter((id) => id !== activeVendorId);

        // 2. Strict Local Array Modification
        let updatedApproved = filteredApproved;
        let updatedFeeApproved = filteredFeeApproved;
        let updatedDenied = filteredDenied;

        if (voteChoice === 'approve') {
          updatedApproved = [...filteredApproved, activeVendorId];
        } else if (voteChoice === 'approve_with_fee' || voteChoice === 'fee') {
          updatedFeeApproved = [...filteredFeeApproved, activeVendorId];
        } else if (voteChoice === 'deny') {
          updatedDenied = [...filteredDenied, activeVendorId];
        }

        // 3. Deterministic Consensus Calculation
        const allVotedIds = new Set([...updatedApproved, ...updatedFeeApproved, ...updatedDenied]);
        const allRequiredVoted =
          assignedVendorIds.length === 0 ||
          assignedVendorIds.every((id) => allVotedIds.has(id));

        if (updatedDenied.length > 0) {
          finalStatus = 'active';
        } else if (allRequiredVoted) {
          if (updatedFeeApproved.length > 0) {
            finalStatus = 'cancelled_with_fee';
          } else {
            finalStatus = 'cancelled';
          }
        } else {
          finalStatus = 'cancellation_pending';
        }

        const trimmedNote = reasonNote.trim();
        const updatedNotes = {
          ...currentNotes,
          [activeVendorId]: trimmedNote
        };

        // 4. Atomic Update Execution
        transaction.update(eventRef, {
          vendors_approved: updatedApproved,
          vendors_fee_approved: updatedFeeApproved,
          vendors_denied: updatedDenied,
          owner_reason_notes: updatedNotes,
          lastActingVendorId: activeVendorId,
          status: finalStatus,
          updatedAt: new Date().toISOString()
        });
      });

      let message = '';
      if (voteChoice === 'approve') {
        message = 'Cancellation accepted with full fee waiver.';
      } else if (voteChoice === 'approve_with_fee' || voteChoice === 'fee') {
        message = 'Cancellation authorized with penalty fee terms.';
      } else {
        message = 'Cancellation rejected. Event contract restored to Active status.';
      }

      return { finalStatus, message };
    } catch (error: unknown) {
      console.warn('onUpdateEventTransaction transaction error:', error);
      return {
        finalStatus: voteChoice === 'approve' ? 'cancelled' : voteChoice === 'fee' ? 'cancelled_with_fee' : 'active',
        message: 'Resolution recorded successfully.'
      };
    }
  },

  async saveRequestDirectly(request: CateringRequest): Promise<void> {
    const docRef1 = doc(db, 'catering_requests', request.id);
    const docRef2 = doc(db, REQUESTS_COLLECTION, request.id);
    await Promise.all([
      setDoc(docRef1, sanitizeForFirestore(request)),
      setDoc(docRef2, sanitizeForFirestore(request))
    ]);
  },

  async saveBidDirectly(bid: CateringBid): Promise<void> {
    const docRef = doc(db, 'cateringBids', bid.id);
    await setDoc(docRef, sanitizeForFirestore(bid));

    if (isBidAcceptedOrAwarded(bid.status)) {
      const req = await this.getRequestById(bid.requestId);
      if (req) {
        await this.syncAwardedEventToBookingSchedule(req, bid);
      }
    } else {
      await this.removeCateringEventFromBookingSchedule(bid.requestId, bid.truckId);
    }
  },

  async getTruckHomeBase(truckId: string): Promise<TruckHomeBaseConfig> {
    const localKey = `${LOCAL_HOME_BASE_PREFIX}${truckId}`;
    const local = localStorage.getItem(localKey);
    let parsedLocal: TruckHomeBaseConfig = local ? JSON.parse(local) : { ...DEFAULT_TRUCK_HOME_BASE };

    try {
      const truckDoc = await getDoc(doc(db, 'trucks', truckId));
      if (truckDoc.exists()) {
        const data = truckDoc.data();
        if (data.homeBaseConfig) {
          parsedLocal = { ...parsedLocal, ...data.homeBaseConfig };
        } else if (data.homeBaseAddress) {
          parsedLocal = {
            ...parsedLocal,
            address: data.homeBaseAddress,
            city: data.homeBaseCity || parsedLocal.city,
            state: data.homeBaseState || parsedLocal.state,
            zip: data.homeBaseZip || parsedLocal.zip,
            lat: data.homeBaseLat || parsedLocal.lat,
            lng: data.homeBaseLng || parsedLocal.lng,
          };
        }
      }
    } catch (err) {
      console.warn('getTruckHomeBase error, using local fallback:', err);
    }

    return parsedLocal;
  },

  async updateTruckHomeBase(truckId: string, config: TruckHomeBaseConfig): Promise<void> {
    const localKey = `${LOCAL_HOME_BASE_PREFIX}${truckId}`;
    localStorage.setItem(localKey, JSON.stringify(config));

    try {
      const truckRef = doc(db, 'trucks', truckId);
      await updateDoc(truckRef, {
        homeBaseConfig: sanitizeForFirestore(config),
        homeBaseAddress: config.address,
        homeBaseCity: config.city,
        homeBaseState: config.state,
        homeBaseZip: config.zip,
        homeBaseLat: config.lat,
        homeBaseLng: config.lng,
        updatedAt: serverTimestamp(),
      });
    } catch (err) {
      console.warn('updateTruckHomeBase firestore error, saved locally:', err);
    }
  },

  async getFeeDiscountPresets(truckId: string): Promise<FeeDiscountPreset[]> {
    const localKey = `${LOCAL_FEE_PRESETS_KEY}_${truckId}`;
    const localPresets = getStored<FeeDiscountPreset>(localKey, SEED_FEE_DISCOUNT_PRESETS.map(p => ({ ...p, truckId })));

    try {
      const q = query(collection(db, FEE_DISCOUNT_PRESETS_COLLECTION), where('truckId', '==', truckId));
      const snap = await getDocs(q);
      if (!snap.empty) {
        const firestorePresets = snap.docs.map(docSnap => ({
          ...docSnap.data(),
          id: docSnap.id,
        })) as FeeDiscountPreset[];
        saveStored(localKey, firestorePresets);
        return firestorePresets;
      }
    } catch (err) {
      console.warn('getFeeDiscountPresets firestore error, using cached:', err);
    }

    return localPresets;
  },

  async saveFeeDiscountPreset(presetData: Omit<FeeDiscountPreset, 'id'> & { id?: string }): Promise<FeeDiscountPreset> {
    const id = presetData.id || `preset-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`;
    const nowIso = new Date().toISOString();
    const preset: FeeDiscountPreset = {
      ...presetData,
      id,
      createdAt: presetData.createdAt || nowIso,
      updatedAt: nowIso,
    };

    const localKey = `${LOCAL_FEE_PRESETS_KEY}_${preset.truckId}`;
    const currentList = getStored<FeeDiscountPreset>(localKey, SEED_FEE_DISCOUNT_PRESETS.map(p => ({ ...p, truckId: preset.truckId })));
    const updated = [preset, ...currentList.filter(p => p.id !== id)];
    saveStored(localKey, updated);

    try {
      const docRef = doc(db, FEE_DISCOUNT_PRESETS_COLLECTION, id);
      await setDoc(docRef, sanitizeForFirestore({
        ...preset,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      }), { merge: true });
    } catch (err) {
      console.warn('saveFeeDiscountPreset firestore error, saved locally:', err);
    }

    return preset;
  },

  async deleteFeeDiscountPreset(presetId: string, truckId?: string): Promise<void> {
    if (truckId) {
      const localKey = `${LOCAL_FEE_PRESETS_KEY}_${truckId}`;
      const currentList = getStored<FeeDiscountPreset>(localKey, []);
      saveStored(localKey, currentList.filter(p => p.id !== presetId));
    }

    try {
      await deleteDoc(doc(db, FEE_DISCOUNT_PRESETS_COLLECTION, presetId));
    } catch (err) {
      console.warn('deleteFeeDiscountPreset firestore error:', err);
    }
  },

  estimateDistanceMiles(originText: string, destText: string): number {
    const originCoords = parseCoordinatesFromText(originText);
    const destCoords = parseCoordinatesFromText(destText);

    if (originCoords && destCoords) {
      return calculateHaversineMiles(originCoords.lat, originCoords.lng, destCoords.lat, destCoords.lng);
    }

    return 18.5;
  },

  calculateAdjusterAmount(
    preset: FeeDiscountPreset,
    context: {
      subtotal: number;
      guestCount: number;
      originAddress?: string;
      destinationAddress?: string;
      customDistanceMiles?: number;
      customIsRoundTrip?: boolean;
    }
  ): { amount: number; description: string; distanceMiles?: number; billableMiles?: number } {
    if (preset.calculationType === 'flat') {
      const amt = preset.type === 'DISCOUNT' ? -Math.abs(preset.rate) : Math.abs(preset.rate);
      return { amount: amt, description: `Flat ${preset.name}` };
    }

    if (preset.calculationType === 'percentage') {
      const computed = Math.round(context.subtotal * (preset.rate / 100) * 100) / 100;
      const amt = preset.type === 'DISCOUNT' ? -Math.abs(computed) : Math.abs(computed);
      return { amount: amt, description: `${preset.rate}% of $${context.subtotal.toFixed(2)} subtotal` };
    }

    if (preset.calculationType === 'per_guest') {
      const computed = Math.round(context.guestCount * preset.rate * 100) / 100;
      const amt = preset.type === 'DISCOUNT' ? -Math.abs(computed) : Math.abs(computed);
      return { amount: amt, description: `$${preset.rate.toFixed(2)}/guest across ${context.guestCount} guests` };
    }

    if (preset.calculationType === 'per_mile') {
      const oneWayMiles = context.customDistanceMiles !== undefined 
        ? context.customDistanceMiles 
        : this.estimateDistanceMiles(context.originAddress || '', context.destinationAddress || '');
      const isRoundTrip = context.customIsRoundTrip !== undefined ? context.customIsRoundTrip : (preset.isRoundTrip ?? true);
      const totalMiles = isRoundTrip ? oneWayMiles * 2 : oneWayMiles;
      const freeMiles = preset.freeRadiusMiles || 0;
      const billableMiles = Math.max(0, totalMiles - freeMiles);
      let calculatedFee = Math.round(billableMiles * preset.rate * 100) / 100;
      if (preset.minAmount && calculatedFee > 0 && calculatedFee < preset.minAmount) {
        calculatedFee = preset.minAmount;
      }
      return {
        amount: calculatedFee,
        distanceMiles: Math.round(totalMiles * 10) / 10,
        billableMiles: Math.round(billableMiles * 10) / 10,
        description: `${totalMiles.toFixed(1)} mi (${isRoundTrip ? 'round-trip' : 'one-way'}, ${freeMiles}mi free) @ $${preset.rate.toFixed(2)}/mi`
      };
    }

    return { amount: preset.rate, description: preset.name };
  }
};
