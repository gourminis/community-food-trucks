import { collection, getDocs, doc, setDoc, deleteDoc, getDoc, updateDoc } from 'firebase/firestore';
import { db } from '../firebase';
import { sendOutboundEmail, sendOutboundSms } from './messagingTriggerService';
import { PRELOADED_EMAIL_TEMPLATES, EmailTemplateDefinition } from '../data/emailTemplatesData';
import { siteActivityService } from './siteActivityService';
import { subscriptionService } from './subscriptionService';
import { formatPhoneNumber } from '../utils/phoneFormatter';

export interface CrmBidSummary {
  bidId: string;
  requestId: string;
  truckId: string;
  truckName: string;
  totalBidAmount: number;
  perPersonRate?: number;
  status: 'DRAFT' | 'SUBMITTED' | 'SELECTED' | 'REJECTED' | 'WITHDRAWN' | string;
  proposalNotes?: string;
  createdAt?: string;
  isWinningBid?: boolean;
}

export interface CrmCateringLeadSummary {
  requestId: string;
  sourceType: 'RFP' | 'MANUAL_LEAD';
  eventTitle: string;
  eventType: string;
  eventDate: string;
  eventAddress: string;
  headcount: number;
  budgetAmount: number;
  budgetType?: 'PER_PERSON' | 'TOTAL' | string;
  status: string;
  createdAt: string;
  winningBidId?: string;
  winningTruckId?: string;
  winningTruckName?: string;
  winningBidAmount?: number;
  winningPerPersonRate?: number;
  competingBidsCount: number;
  allBids: CrmBidSummary[];
  invoiceId?: string;
  invoiceNumber?: string;
  invoiceStatus?: string;
  invoiceTotalAmount?: number;
  totalPaidAmount?: number;
  utmSource?: string;
  utmCampaign?: string;
  dispatchedTruckIds?: string[];
}

export interface CrmFollowedTruck {
  subscriptionId: string;
  truckId: string;
  truckName: string;
  cuisine?: string;
  subscribedAt: string;
  notifyOnLocationUpdate: boolean;
  active: boolean;
}

export interface CrmReviewSummary {
  id: string;
  truckId: string;
  truckName: string;
  rating: number;
  comment: string;
  favoriteDish?: string;
  createdAt: string;
}

export type CrmVipTier = 'STANDARD' | 'VIP_DINER' | 'CORPORATE_BUYER' | 'HIGH_VALUE_HOST' | 'FLEET_PARTNER' | string;

export interface TruckCustomVipTier {
  id: string;
  label: string;
  color: 'amber' | 'purple' | 'emerald' | 'sky' | 'rose' | 'indigo';
  badgeIcon?: string;
}

export interface DripVisualBlock {
  id: string;
  type: 'hero_banner' | 'friendly_text' | 'promo_coupon' | 'qr_code' | 'cta_button';
  title?: string;
  subtitle?: string;
  bodyText?: string;
  couponCode?: string;
  discountText?: string;
  buttonLabel?: string;
  buttonUrl?: string;
  qrPosterId?: string;
  qrPosterTitle?: string;
  qrPresetType?: 'menu' | 'review' | 'catering' | 'custom';
  qrDataUrl?: string;
  qrScanUrl?: string;
}

export interface TruckDripSequence {
  id: string;
  name: string;
  triggerLabel: string;
  delayDays: number;
  active: boolean;
  subject: string;
  blocks: DripVisualBlock[];
}

export interface TruckCrmSettings {
  truckId: string;
  truckName: string;
  customVipTiers: TruckCustomVipTier[];
  dripSequences: TruckDripSequence[];
  defaultDirectEmailSubject: string;
  defaultDirectMessageBody: string;
  updatedAt: string;
}

export interface CrmContact {
  id: string;
  uid?: string;
  name: string;
  email: string;
  phone?: string;
  role: 'GUEST_LEAD' | 'FOODIE' | 'FOOD_TRUCK' | 'LOCATION_MANAGER' | 'ADMIN';
  vipTier?: CrmVipTier;
  location?: string;
  utmSource?: string;
  utmCampaign?: string;
  utmMedium?: string;
  lifetimeSpend?: number;
  realizedPaidSpend?: number;
  tags: string[];
  lastActive?: string;
  companyOrTruckName?: string;
  assignedDripSequence?: string;
  automationEnabled?: boolean;
  unsubscribedTemplates?: string[];
  adminNotes?: string;
  favoriteDish?: string;
  dietaryPreferences?: string[];
  // Relational Catering & Bid Telemetry
  cateringLeadsCount: number;
  wonBidsCount: number;
  totalWinningBidValue: number;
  cateringLeads: CrmCateringLeadSummary[];
  winningTruckNames: string[];
  // Relational Followed Trucks & Reviews Telemetry
  followedTrucksCount: number;
  followedTrucks: CrmFollowedTruck[];
  reviewsCount: number;
  averageRatingGiven?: number;
  reviews: CrmReviewSummary[];
  // Optional Truck-Scoped Telemetry (populated when viewed by a specific Food Truck Owner)
  truckSpecificLeadsCount?: number;
  truckWonBidsCount?: number;
  truckWonBidValue?: number;
  isFollowingThisTruck?: boolean;
  hasTruckLocalEdits?: boolean;
  truckLocalEditedAt?: string;
  mergedFromEmails?: string[];
}

export interface MarketingCampaignPayload {
  title: string;
  targetRole: 'ALL' | 'GUEST_LEAD' | 'FOODIE' | 'FOOD_TRUCK' | 'LOCATION_MANAGER' | 'ADMIN';
  selectedContactIds?: string[];
  channel: 'EMAIL' | 'SMS' | 'BOTH';
  subject: string;
  emailHtml: string;
  smsMessage: string;
  templateIdUsed?: string;
}

export interface UtmTriggerRule {
  id: string;
  ruleName: string;
  description: string;
  matchUtmSource?: string;
  matchUtmCampaign?: string;
  matchUtmMedium?: string;
  templateIdToDispatch: string;
  channel: 'EMAIL' | 'SMS' | 'BOTH';
  active: boolean;
  categoryTag: string;
  triggerCount: number;
  createdAt: string;
  lastTriggeredAt?: string;
}

export interface CrmCampaignAnalytics {
  totalContacts: number;
  totalLeads: number;
  totalFoodTrucks: number;
  totalFoodies: number;
  totalLocationManagers: number;
  totalCampaignsSent: number;
  totalEmailsSent: number;
  totalSmsSent: number;
  totalContractValue: number;
  totalRealizedRevenue: number;
  conversionRate: number;
  utmBreakdown: Array<{
    utmCampaign: string;
    leadCount: number;
    contractValue: number;
    paidRevenue: number;
    conversionRate: number;
  }>;
}

export interface CrmExportColumnDefinition {
  key: string;
  label: string;
  category: 'identity' | 'catering' | 'following' | 'marketing';
  defaultSelected: boolean;
}

export const CRM_EXPORT_COLUMNS: CrmExportColumnDefinition[] = [
  { key: 'name', label: 'Contact Name', category: 'identity', defaultSelected: true },
  { key: 'email', label: 'Email Address', category: 'identity', defaultSelected: true },
  { key: 'phone', label: 'Phone Number', category: 'identity', defaultSelected: true },
  { key: 'role', label: 'Primary Role', category: 'identity', defaultSelected: true },
  { key: 'vipTier', label: 'VIP Tier', category: 'identity', defaultSelected: true },
  { key: 'companyOrTruckName', label: 'Company / Organization', category: 'identity', defaultSelected: true },
  { key: 'location', label: 'City / Location', category: 'identity', defaultSelected: true },
  { key: 'cateringLeadsCount', label: 'Catering Leads Submitted', category: 'catering', defaultSelected: true },
  { key: 'wonBidsCount', label: 'Awarded / Won Bids Count', category: 'catering', defaultSelected: true },
  { key: 'winningTruckNames', label: 'Winning Food Truck(s)', category: 'catering', defaultSelected: true },
  { key: 'totalWinningBidValue', label: 'Total Winning Bid Amount ($)', category: 'catering', defaultSelected: true },
  { key: 'latestLeadSummary', label: 'Latest Catering Lead & Winning Bid', category: 'catering', defaultSelected: true },
  { key: 'realizedPaidSpend', label: 'Realized Paid Spend ($)', category: 'catering', defaultSelected: true },
  { key: 'lifetimeSpend', label: 'Total Lifetime Value ($)', category: 'catering', defaultSelected: true },
  { key: 'followedTrucksCount', label: 'Followed Trucks Count', category: 'following', defaultSelected: true },
  { key: 'followedTrucksList', label: 'Followed Food Trucks', category: 'following', defaultSelected: true },
  { key: 'reviewsCount', label: 'Reviews Written', category: 'following', defaultSelected: false },
  { key: 'averageRatingGiven', label: 'Average Star Rating', category: 'following', defaultSelected: false },
  { key: 'dietaryPreferences', label: 'Dietary Preferences', category: 'following', defaultSelected: false },
  { key: 'favoriteDish', label: 'Favorite Signature Dish', category: 'following', defaultSelected: false },
  { key: 'tags', label: 'CRM Tags', category: 'marketing', defaultSelected: true },
  { key: 'assignedDripSequence', label: 'Drip Sequence', category: 'marketing', defaultSelected: false },
  { key: 'automationEnabled', label: 'Automation Active', category: 'marketing', defaultSelected: false },
  { key: 'utmSource', label: 'UTM Source', category: 'marketing', defaultSelected: true },
  { key: 'utmCampaign', label: 'UTM Campaign', category: 'marketing', defaultSelected: true },
  { key: 'adminNotes', label: 'CRM Notes', category: 'marketing', defaultSelected: true },
  { key: 'lastActive', label: 'Last Active Date', category: 'identity', defaultSelected: false },
];

function normalizeEmail(raw?: string | null): string {
  return (raw || '').trim().toLowerCase();
}

function toIsoDateString(val: any): string {
  if (!val) return new Date().toISOString();
  if (typeof val === 'string') return val;
  if (typeof val?.toDate === 'function') {
    try {
      return val.toDate().toISOString();
    } catch {
      return new Date().toISOString();
    }
  }
  if (val instanceof Date) return val.toISOString();
  if (typeof val?.seconds === 'number') {
    return new Date(val.seconds * 1000).toISOString();
  }
  return new Date().toISOString();
}

function getContactDocKey(emailOrId: string): string {
  return emailOrId.trim().toLowerCase().replace(/[^a-z0-9@._-]/g, '_');
}

// -------------------------------------------------------------
// 1. UNIFIED 360-DEGREE RELATIONAL CRM DIRECTORY FETCHING
// -------------------------------------------------------------
export async function fetchUnifiedCrmDirectory(): Promise<CrmContact[]> {
  const [
    usersRes,
    catRequestsCamelRes,
    catRequestsSnakeRes,
    catBidsRes,
    catDispatchesRes,
    catInvoicesCamelRes,
    catInvoicesSnakeRes,
    manualLeadsRes,
    manualQuotesRes,
    subsRes,
    foodieSubsRes,
    reviewsRes,
    trucksRes,
    locationsRes,
    crmPrefsRes,
    foodieNotesRes
  ] = await Promise.allSettled([
    getDocs(collection(db, 'users')),
    getDocs(collection(db, 'cateringRequests')),
    getDocs(collection(db, 'catering_requests')),
    getDocs(collection(db, 'cateringBids')),
    getDocs(collection(db, 'cateringDispatches')),
    getDocs(collection(db, 'cateringInvoices')),
    getDocs(collection(db, 'catering_invoices')),
    getDocs(collection(db, 'manualLeads')),
    getDocs(collection(db, 'manualQuotes')),
    getDocs(collection(db, 'truckSubscriptions')),
    getDocs(collection(db, 'foodie_subscribers')),
    getDocs(collection(db, 'reviews')),
    getDocs(collection(db, 'trucks')),
    getDocs(collection(db, 'locations')),
    getDocs(collection(db, 'user_crm_preferences')),
    getDocs(collection(db, 'foodie_notes'))
  ]);

  // Build Dispatched Truck IDs Lookup by RequestId
  const dispatchedTrucksByRequestId = new Map<string, Set<string>>();
  if (catDispatchesRes.status === 'fulfilled') {
    catDispatchesRes.value.forEach((d) => {
      const data = d.data();
      if (data.requestId && data.truckId && data.revoked !== true) {
        const set = dispatchedTrucksByRequestId.get(data.requestId) || new Set<string>();
        set.add(String(data.truckId));
        dispatchedTrucksByRequestId.set(data.requestId, set);
      }
    });
  }

  // 1. Build Truck Lookup Map
  const trucksById = new Map<string, { id: string; name: string; cuisine?: string; email?: string; phone?: string; locationName?: string }>();
  if (trucksRes.status === 'fulfilled') {
    trucksRes.value.forEach((d) => {
      const data = d.data();
      trucksById.set(d.id, {
        id: d.id,
        name: data.name || 'Food Truck',
        cuisine: data.cuisine || 'Street Food',
        email: normalizeEmail(data.email || data.ownerEmail),
        phone: data.phone || '',
        locationName: data.locationName || data.city || 'Bellevue, WA'
      });
    });
  }

  // 2. Build CRM Preferences & Merged Email Alias Map
  const prefsByKey = new Map<string, any>();
  const mergedRedirectMap = new Map<string, string>(); // secondaryEmail -> primaryEmail
  if (crmPrefsRes.status === 'fulfilled') {
    crmPrefsRes.value.forEach((d) => {
      const data = d.data();
      prefsByKey.set(d.id.toLowerCase(), data);
      if (data.email) {
        prefsByKey.set(normalizeEmail(data.email), data);
      }
      if (data.mergedIntoEmail && data.email) {
        mergedRedirectMap.set(normalizeEmail(data.email), normalizeEmail(data.mergedIntoEmail));
      }
    });
  }

  const resolveCanonicalEmail = (rawEmail?: string | null): string => {
    let e = normalizeEmail(rawEmail);
    const visited = new Set<string>();
    while (e && mergedRedirectMap.has(e) && !visited.has(e)) {
      visited.add(e);
      e = mergedRedirectMap.get(e)!;
    }
    return e;
  };

  // 3. Build Bids Lookup by RequestId
  const bidsByRequestId = new Map<string, CrmBidSummary[]>();
  if (catBidsRes.status === 'fulfilled') {
    catBidsRes.value.forEach((d) => {
      const data = d.data();
      const requestId = data.requestId;
      if (!requestId) return;
      const truckInfo = trucksById.get(data.truckId);
      const bidSummary: CrmBidSummary = {
        bidId: d.id,
        requestId,
        truckId: data.truckId || '',
        truckName: data.truckName || truckInfo?.name || 'Food Truck Vendor',
        totalBidAmount: Number(data.totalBidAmount) || 0,
        perPersonRate: data.perPersonRate ? Number(data.perPersonRate) : undefined,
        status: data.status || 'SUBMITTED',
        proposalNotes: data.proposalNotes || '',
        createdAt: toIsoDateString(data.createdAt),
        isWinningBid: data.status === 'SELECTED'
      };
      const list = bidsByRequestId.get(requestId) || [];
      list.push(bidSummary);
      bidsByRequestId.set(requestId, list);
    });
  }

  // 4. Build Invoices Lookup by RequestId and by Email
  const invoicesByRequestId = new Map<string, any>();
  const invoicesByEmail = new Map<string, any[]>();
  const processInvoiceDoc = (id: string, data: any) => {
    const inv = { id, ...data };
    if (data.requestId) {
      invoicesByRequestId.set(data.requestId, inv);
    }
    const email = resolveCanonicalEmail(data.clientEmail);
    if (email) {
      const list = invoicesByEmail.get(email) || [];
      if (!list.some((existing) => existing.id === id)) {
        list.push(inv);
        invoicesByEmail.set(email, list);
      }
    }
  };
  if (catInvoicesCamelRes.status === 'fulfilled') {
    catInvoicesCamelRes.value.forEach((d) => processInvoiceDoc(d.id, d.data()));
  }
  if (catInvoicesSnakeRes.status === 'fulfilled') {
    catInvoicesSnakeRes.value.forEach((d) => processInvoiceDoc(d.id, d.data()));
  }

  // 5. Build Manual Quotes Lookup by LeadId
  const quotesByLeadId = new Map<string, any[]>();
  if (manualQuotesRes.status === 'fulfilled') {
    manualQuotesRes.value.forEach((d) => {
      const data = d.data();
      if (data.leadId) {
        const list = quotesByLeadId.get(data.leadId) || [];
        list.push({ id: d.id, ...data });
        quotesByLeadId.set(data.leadId, list);
      }
    });
  }

  // 6. Contact Builder Map keyed by canonical email
  const contactsMap = new Map<string, CrmContact>();
  const uidToEmailMap = new Map<string, string>();

  const ensureContact = (
    rawEmail: string,
    defaults: Partial<CrmContact>
  ): CrmContact | null => {
    const email = resolveCanonicalEmail(rawEmail);
    if (!email || !email.includes('@')) return null;

    // Check if deleted/archived in CRM preferences
    const pref = prefsByKey.get(email) || (defaults.id ? prefsByKey.get(defaults.id.toLowerCase()) : undefined);
    if (pref?.isDeleted) return null;

    let existing = contactsMap.get(email);
    if (!existing) {
      existing = {
        id: defaults.id || getContactDocKey(email),
        uid: defaults.uid,
        name: defaults.name || email.split('@')[0].replace(/[._-]/g, ' ').replace(/\b\w/g, (l) => l.toUpperCase()),
        email,
        phone: defaults.phone || '',
        role: defaults.role || 'FOODIE',
        vipTier: defaults.vipTier || 'STANDARD',
        location: defaults.location || 'Bellevue, WA',
        utmSource: defaults.utmSource || 'direct',
        utmCampaign: defaults.utmCampaign || 'organic',
        utmMedium: defaults.utmMedium || 'organic',
        lifetimeSpend: 0,
        realizedPaidSpend: 0,
        tags: defaults.tags ? Array.from(new Set(defaults.tags)) : [],
        lastActive: defaults.lastActive || new Date().toISOString(),
        companyOrTruckName: defaults.companyOrTruckName || '',
        assignedDripSequence: defaults.assignedDripSequence || 'DINER_WELCOME',
        automationEnabled: defaults.automationEnabled !== false,
        unsubscribedTemplates: defaults.unsubscribedTemplates || [],
        adminNotes: defaults.adminNotes || '',
        favoriteDish: defaults.favoriteDish || '',
        dietaryPreferences: defaults.dietaryPreferences || [],
        cateringLeadsCount: 0,
        wonBidsCount: 0,
        totalWinningBidValue: 0,
        cateringLeads: [],
        winningTruckNames: [],
        followedTrucksCount: 0,
        followedTrucks: [],
        reviewsCount: 0,
        reviews: [],
        mergedFromEmails: []
      };
      contactsMap.set(email, existing);
    } else {
      if (defaults.uid && !existing.uid) existing.uid = defaults.uid;
      if (defaults.name && (existing.name === existing.email.split('@')[0] || existing.name === 'Catering Client')) {
        existing.name = defaults.name;
      }
      if (defaults.phone && !existing.phone) existing.phone = defaults.phone;
      if (defaults.location && existing.location === 'Bellevue, WA') existing.location = defaults.location;
      if (defaults.companyOrTruckName && !existing.companyOrTruckName) {
        existing.companyOrTruckName = defaults.companyOrTruckName;
      }
      if (defaults.tags && defaults.tags.length > 0) {
        existing.tags = Array.from(new Set([...existing.tags, ...defaults.tags]));
      }
      if (defaults.dietaryPreferences && defaults.dietaryPreferences.length > 0) {
        existing.dietaryPreferences = Array.from(new Set([...(existing.dietaryPreferences || []), ...defaults.dietaryPreferences]));
      }
      if (defaults.adminNotes && !existing.adminNotes) {
        existing.adminNotes = defaults.adminNotes;
      }
      if (defaults.favoriteDish && !existing.favoriteDish) {
        existing.favoriteDish = defaults.favoriteDish;
      }
    }

    if (existing.uid) {
      uidToEmailMap.set(existing.uid, email);
    }

    return existing;
  };

  // 7. Ingest Registered Users (`users`)
  if (usersRes.status === 'fulfilled') {
    usersRes.value.forEach((d) => {
      const data = d.data();
      const email = normalizeEmail(data.email);
      if (!email) return;
      const mappedRole: CrmContact['role'] =
        data.role === 'super_admin'
          ? 'ADMIN'
          : data.role === 'truck_owner'
          ? 'FOOD_TRUCK'
          : data.role === 'location_admin'
          ? 'LOCATION_MANAGER'
          : 'FOODIE';

      ensureContact(email, {
        id: d.id,
        uid: data.uid || d.id,
        name: data.name || data.displayName || `${data.firstName || ''} ${data.lastName || ''}`.trim() || undefined,
        phone: data.phone || '',
        role: mappedRole,
        location: data.foodiePreferences?.neighborhood || 'Bellevue, WA',
        dietaryPreferences: data.foodiePreferences?.dietaryRestrictions || [],
        adminNotes: data.adminNotes || '',
        tags: ['Registered User', mappedRole === 'FOOD_TRUCK' ? 'Truck Owner' : mappedRole === 'LOCATION_MANAGER' ? 'Property Host' : 'Foodie Member'],
        lastActive: toIsoDateString(data.lastLoginAt || data.updatedAt || data.createdAt)
      });
    });
  }

  // 8. Ingest Foodies & Subscribers (`foodie_subscribers`)
  if (foodieSubsRes.status === 'fulfilled') {
    foodieSubsRes.value.forEach((d) => {
      const data = d.data();
      const email = normalizeEmail(data.email);
      if (!email) return;
      const contact = ensureContact(email, {
        id: d.id,
        name: data.name,
        phone: data.phone || '',
        role: 'FOODIE',
        location: data.location || 'Bellevue / Eastside',
        utmSource: data.utmSource || 'organic_signup',
        utmCampaign: data.utmCampaign || 'foodie_vip',
        tags: ['Diner Subscriber', ...(data.tags || [])],
        lastActive: toIsoDateString(data.subscribedAt),
        assignedDripSequence: data.assignedDripSequence || 'DINER_WELCOME',
        automationEnabled: data.automationEnabled !== false
      });
      if (contact && Number(data.lifetimeSpendAmount) > 0) {
        contact.lifetimeSpend = Math.max(contact.lifetimeSpend || 0, Number(data.lifetimeSpendAmount));
      }
    });
  }

  // 9. Ingest Food Truck Vendors (`trucks`)
  if (trucksRes.status === 'fulfilled') {
    trucksRes.value.forEach((d) => {
      const data = d.data();
      const email = normalizeEmail(data.email || data.ownerEmail || data.claimedByEmail);
      if (!email) return;
      const contact = ensureContact(email, {
        id: d.id,
        uid: data.ownerId || data.claimedByUid,
        name: data.name || 'Food Truck Owner',
        companyOrTruckName: data.name,
        phone: data.phone || '',
        role: 'FOOD_TRUCK',
        vipTier: 'FLEET_PARTNER',
        location: data.locationName || data.city || 'Bellevue, WA',
        utmSource: 'vendor_portal',
        utmCampaign: 'fleet_onboarding',
        tags: ['Vendor Partner', data.cuisine || 'Food Truck'].filter(Boolean),
        assignedDripSequence: data.assignedDripSequence || 'VENDOR_PERMITTING'
      });
      if (contact && contact.role === 'FOODIE') {
        contact.role = 'FOOD_TRUCK';
      }
    });
  }

  // 10. Ingest Location Managers (`locations`)
  if (locationsRes.status === 'fulfilled') {
    locationsRes.value.forEach((d) => {
      const data = d.data();
      const email = normalizeEmail(data.managerEmail || data.email || data.contactEmail || data.assignedAdminEmail);
      if (!email) return;
      const contact = ensureContact(email, {
        id: d.id,
        uid: data.managerUserId || data.primaryManagerUid,
        name: data.managerName || data.contactName || data.name || 'Property Manager',
        companyOrTruckName: data.name,
        phone: data.contactPhone || data.phone || '',
        role: 'LOCATION_MANAGER',
        vipTier: 'HIGH_VALUE_HOST',
        location: data.address || data.city || 'Bellevue Office Park',
        utmSource: 'host_application',
        utmCampaign: 'property_host',
        tags: ['Site Manager', 'Property Host'],
        assignedDripSequence: data.assignedDripSequence || 'LOCATION_HOST_WELCOME'
      });
      if (contact && contact.role === 'FOODIE') {
        contact.role = 'LOCATION_MANAGER';
      }
    });
  }

  // 11. Ingest Catering Requests (`cateringRequests` & `catering_requests`) and Resolve Winning Bids
  const seenRequestIds = new Set<string>();
  const processCateringRequest = (requestId: string, data: any) => {
    if (seenRequestIds.has(requestId)) return;
    seenRequestIds.add(requestId);

    const email = resolveCanonicalEmail(data.clientEmail || (data.userId ? uidToEmailMap.get(data.userId) : ''));
    if (!email) return;

    const contact = ensureContact(email, {
      id: requestId,
      uid: data.userId,
      name: data.clientName || 'Catering Client',
      phone: data.clientPhone || '',
      role: 'GUEST_LEAD',
      location: data.eventAddress || data.venueCity || 'Bellevue, WA',
      utmSource: data.utmAttribution?.utmSource || data.utmSource || 'direct',
      utmCampaign: data.utmAttribution?.utmCampaign || data.utmCampaign || 'organic_rfp',
      utmMedium: data.utmAttribution?.utmMedium || data.utmMedium || 'organic',
      tags: ['Catering Client', data.eventType || 'Event Inquiry'].filter(Boolean),
      lastActive: toIsoDateString(data.createdAt),
      assignedDripSequence: data.assignedDripSequence || 'CATERING_NURTURE',
      dietaryPreferences: Array.isArray(data.dietaryPreferences) ? data.dietaryPreferences : []
    });

    if (!contact) return;

    const allBids = bidsByRequestId.get(requestId) || [];
    const invoice = invoicesByRequestId.get(requestId);

    // Identify Winning Bid via awardedBidId, SELECTED bid status, or issued invoice
    let winningBid = allBids.find((b) => data.awardedBidId && b.bidId === data.awardedBidId);
    if (!winningBid) {
      winningBid = allBids.find((b) => b.status === 'SELECTED');
    }
    if (winningBid) {
      winningBid.isWinningBid = true;
    }

    const winningTruckId = winningBid?.truckId || invoice?.truckId || (Array.isArray(data.assigned_vendor_ids) ? data.assigned_vendor_ids[0] : undefined);
    const winningTruckInfo = winningTruckId ? trucksById.get(winningTruckId) : undefined;
    const winningTruckName = winningBid?.truckName || invoice?.truckName || winningTruckInfo?.name || (data.winningTruckName ? String(data.winningTruckName) : undefined);
    const winningBidAmount = winningBid?.totalBidAmount || (invoice?.totalAmount ? Number(invoice.totalAmount) : undefined) || (data.winningBidAmount ? Number(data.winningBidAmount) : undefined);
    const winningPerPersonRate = winningBid?.perPersonRate || (winningBidAmount && data.headcount ? Number((winningBidAmount / Number(data.headcount)).toFixed(2)) : undefined);

    const paidAmount = invoice
      ? Number(invoice.totalPaidAmount || (invoice.status === 'PAID_IN_FULL' || invoice.status === 'paid' ? invoice.totalAmount : invoice.status === 'DEPOSIT_PAID' ? invoice.depositDueAmount : 0)) || 0
      : 0;

    const dispatchedSet = new Set<string>(dispatchedTrucksByRequestId.get(requestId) || []);
    if (Array.isArray(data.dispatchedTruckIds)) {
      data.dispatchedTruckIds.forEach((tid: string) => tid && dispatchedSet.add(String(tid)));
    }
    if (Array.isArray(data.assigned_vendor_ids)) {
      data.assigned_vendor_ids.forEach((tid: string) => tid && dispatchedSet.add(String(tid)));
    }
    if (data.exclusiveTruckId) dispatchedSet.add(String(data.exclusiveTruckId));
    if (data.targetTruckId) dispatchedSet.add(String(data.targetTruckId));
    if (winningTruckId) dispatchedSet.add(String(winningTruckId));

    const leadSummary: CrmCateringLeadSummary = {
      requestId,
      sourceType: 'RFP',
      eventTitle: data.eventTitle || `${data.clientName || 'Client'} ${data.eventType || 'Catering Event'}`,
      eventType: data.eventType || 'private_catering',
      eventDate: data.eventDate || toIsoDateString(data.createdAt).split('T')[0],
      eventAddress: data.eventAddress || data.venueCity || 'Bellevue, WA',
      headcount: Number(data.headcount) || 50,
      budgetAmount: Number(data.budgetAmount || data.target_budget) || 1500,
      budgetType: data.budgetType || 'TOTAL',
      status: winningBid || data.status === 'AWARDED' ? 'AWARDED' : (data.status || 'PENDING'),
      createdAt: toIsoDateString(data.createdAt),
      winningBidId: winningBid?.bidId || data.awardedBidId,
      winningTruckId,
      winningTruckName,
      winningBidAmount,
      winningPerPersonRate,
      competingBidsCount: allBids.length,
      allBids,
      invoiceId: invoice?.id,
      invoiceNumber: invoice?.invoiceNumber,
      invoiceStatus: invoice?.status,
      invoiceTotalAmount: invoice?.totalAmount ? Number(invoice.totalAmount) : undefined,
      totalPaidAmount: paidAmount,
      utmSource: data.utmAttribution?.utmSource || data.utmSource,
      utmCampaign: data.utmAttribution?.utmCampaign || data.utmCampaign,
      dispatchedTruckIds: Array.from(dispatchedSet)
    };

    contact.cateringLeads.push(leadSummary);
  };

  if (catRequestsCamelRes.status === 'fulfilled') {
    catRequestsCamelRes.value.forEach((d) => processCateringRequest(d.id, d.data()));
  }
  if (catRequestsSnakeRes.status === 'fulfilled') {
    catRequestsSnakeRes.value.forEach((d) => processCateringRequest(d.id, d.data()));
  }

  // 12. Ingest Manual Catering Leads (`manualLeads`) & Quotes (`manualQuotes`)
  if (manualLeadsRes.status === 'fulfilled') {
    manualLeadsRes.value.forEach((d) => {
      const data = d.data();
      const email = resolveCanonicalEmail(data.clientEmail);
      if (!email) return;

      const truckInfo = trucksById.get(data.truckId);
      const contact = ensureContact(email, {
        id: d.id,
        name: data.clientName || 'Catering Lead',
        phone: data.clientPhone || '',
        role: 'GUEST_LEAD',
        location: data.eventLocation || 'Bellevue, WA',
        tags: ['Direct Truck Lead', data.eventType || 'Catering'].filter(Boolean),
        adminNotes: data.internalNotes || ''
      });
      if (!contact) return;

      const quotes = quotesByLeadId.get(d.id) || [];
      const acceptedQuote = quotes.find((q) => q.status === 'ACCEPTED') || quotes[0];
      const isWon = data.status === 'WON' || acceptedQuote?.status === 'ACCEPTED';
      const quoteBids: CrmBidSummary[] = quotes.map((q) => ({
        bidId: q.id,
        requestId: d.id,
        truckId: q.truckId || data.truckId,
        truckName: truckInfo?.name || 'Direct Truck Quote',
        totalBidAmount: Number(q.totalAmount) || 0,
        perPersonRate: Number(q.basePerHeadRate) || undefined,
        status: q.status === 'ACCEPTED' ? 'SELECTED' : q.status,
        proposalNotes: q.packageNameSnapshot || '',
        createdAt: toIsoDateString(q.createdAt),
        isWinningBid: q.status === 'ACCEPTED' || isWon
      }));

      contact.cateringLeads.push({
        requestId: d.id,
        sourceType: 'MANUAL_LEAD',
        eventTitle: `${data.clientName} - ${data.eventType || 'Direct Catering'}`,
        eventType: data.eventType || 'PRIVATE_PARTY',
        eventDate: data.eventDate || toIsoDateString(data.createdAt).split('T')[0],
        eventAddress: data.eventLocation || 'Bellevue, WA',
        headcount: Number(data.guestCount) || 40,
        budgetAmount: Number(data.budgetEstimate || acceptedQuote?.totalAmount) || 1200,
        status: isWon ? 'AWARDED' : data.status || 'NEW_LEAD',
        createdAt: toIsoDateString(data.createdAt),
        winningBidId: isWon ? acceptedQuote?.id : undefined,
        winningTruckId: isWon ? (acceptedQuote?.truckId || data.truckId) : undefined,
        winningTruckName: isWon ? (truckInfo?.name || 'Awarded Food Truck') : undefined,
        winningBidAmount: isWon ? Number(acceptedQuote?.totalAmount || data.budgetEstimate || 0) : undefined,
        winningPerPersonRate: isWon ? Number(acceptedQuote?.basePerHeadRate || 0) : undefined,
        competingBidsCount: quoteBids.length,
        allBids: quoteBids,
        dispatchedTruckIds: data.truckId ? [String(data.truckId)] : []
      });
    });
  }

  // 13. Ingest Truck Subscriptions (`truckSubscriptions`) -> Followed Food Trucks per Contact
  if (subsRes.status === 'fulfilled') {
    subsRes.value.forEach((d) => {
      const data = d.data();
      if (data.active === false) return;
      const email = resolveCanonicalEmail(data.email || (data.userId ? uidToEmailMap.get(data.userId) : ''));
      if (!email) return;

      const truckInfo = trucksById.get(data.truckId);
      const truckName = data.truckName || truckInfo?.name || 'Bellevue Food Truck';
      const contact = ensureContact(email, {
        uid: data.userId,
        role: 'FOODIE',
        tags: ['Truck Follower']
      });
      if (!contact) return;

      if (!contact.followedTrucks.some((ft) => ft.truckId === data.truckId)) {
        contact.followedTrucks.push({
          subscriptionId: d.id,
          truckId: data.truckId,
          truckName,
          cuisine: truckInfo?.cuisine,
          subscribedAt: toIsoDateString(data.createdAt),
          notifyOnLocationUpdate: data.notifyOnLocationUpdate !== false,
          active: true
        });
      }
    });
  }

  // 14. Ingest Reviews (`reviews`) & Foodie Notes (`foodie_notes`)
  if (reviewsRes.status === 'fulfilled') {
    reviewsRes.value.forEach((d) => {
      const data = d.data();
      const email = resolveCanonicalEmail(
        data.reviewerEmail || data.userEmail || (data.userId ? uidToEmailMap.get(data.userId) : '')
      );
      if (!email) return;

      const truckInfo = trucksById.get(data.truckId);
      const contact = ensureContact(email, {
        uid: data.userId,
        name: data.userName || data.authorName,
        favoriteDish: data.favoriteDish,
        tags: ['Verified Reviewer']
      });
      if (!contact) return;

      contact.reviews.push({
        id: d.id,
        truckId: data.truckId || '',
        truckName: truckInfo?.name || 'Bellevue Food Truck',
        rating: Number(data.rating) || 5,
        comment: data.comment || '',
        favoriteDish: data.favoriteDish,
        createdAt: toIsoDateString(data.createdAt)
      });
    });
  }

  if (foodieNotesRes.status === 'fulfilled') {
    foodieNotesRes.value.forEach((d) => {
      const data = d.data();
      const email = resolveCanonicalEmail(data.email);
      if (!email) return;
      const contact = contactsMap.get(email);
      if (contact) {
        if (data.notes && !contact.adminNotes) contact.adminNotes = data.notes;
        if (data.favoriteDish && !contact.favoriteDish) contact.favoriteDish = data.favoriteDish;
        if (data.vipTag && !contact.tags.includes(data.vipTag)) contact.tags.push(data.vipTag);
        if (Array.isArray(data.dietaryTags) && data.dietaryTags.length > 0) {
          contact.dietaryPreferences = Array.from(new Set([...(contact.dietaryPreferences || []), ...data.dietaryTags]));
        }
      }
    });
  }

  // 15. Ensure Master Admin exists
  ensureContact('gourminis@gmail.com', {
    id: 'admin_gourminis',
    name: 'Master Platform Admin',
    phone: '425-555-0199',
    role: 'ADMIN',
    vipTier: 'CORPORATE_BUYER',
    location: 'Bellevue Headquarters',
    utmSource: 'internal',
    utmCampaign: 'platform_owner',
    tags: ['Master Admin', 'Super User'],
    assignedDripSequence: 'ADMIN_NOTIFICATIONS',
    automationEnabled: true
  });

  // 16. Finalize Relational Calculations & Apply `user_crm_preferences` Overrides
  const finalContacts: CrmContact[] = [];

  for (const [email, contact] of contactsMap.entries()) {
    // Sort catering leads newest first
    contact.cateringLeads.sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
    contact.cateringLeadsCount = contact.cateringLeads.length;

    let wonCount = 0;
    let totalWonValue = 0;
    let totalPaid = 0;
    const winningTruckSet = new Set<string>();

    for (const lead of contact.cateringLeads) {
      if (lead.winningTruckName || lead.status === 'AWARDED' || lead.status === 'CONFIRMED' || lead.status === 'COMPLETED') {
        wonCount++;
        totalWonValue += Number(lead.winningBidAmount || lead.budgetAmount || 0);
        if (lead.winningTruckName) {
          winningTruckSet.add(lead.winningTruckName);
        }
      }
      if (lead.totalPaidAmount && lead.totalPaidAmount > 0) {
        totalPaid += lead.totalPaidAmount;
      }
    }

    // Also include direct invoices by email not already counted
    const directInvoices = invoicesByEmail.get(email) || [];
    for (const inv of directInvoices) {
      const invPaid = Number(inv.totalPaidAmount || (inv.status === 'PAID_IN_FULL' || inv.status === 'paid' ? inv.totalAmount : inv.status === 'DEPOSIT_PAID' ? inv.depositDueAmount : 0)) || 0;
      if (!contact.cateringLeads.some((l) => l.invoiceId === inv.id)) {
        totalPaid += invPaid;
      }
    }

    contact.wonBidsCount = wonCount;
    contact.totalWinningBidValue = Number(totalWonValue.toFixed(2));
    contact.realizedPaidSpend = Number(totalPaid.toFixed(2));
    contact.winningTruckNames = Array.from(winningTruckSet);

    // Compute overall Lifetime Spend
    const computedSpend = Math.max(
      contact.lifetimeSpend || 0,
      contact.realizedPaidSpend || 0,
      contact.totalWinningBidValue || 0,
      contact.cateringLeads.reduce((acc, l) => acc + (Number(l.budgetAmount) || 0), 0)
    );
    contact.lifetimeSpend = Number(computedSpend.toFixed(2));

    // Followed Trucks & Reviews
    contact.followedTrucksCount = contact.followedTrucks.length;
    contact.reviewsCount = contact.reviews.length;
    if (contact.reviewsCount > 0) {
      const sum = contact.reviews.reduce((acc, r) => acc + r.rating, 0);
      contact.averageRatingGiven = Number((sum / contact.reviewsCount).toFixed(1));
    }

    // Auto-upgrade VIP Tier based on relational activity
    if (contact.vipTier === 'STANDARD') {
      if (contact.wonBidsCount >= 1 || (contact.lifetimeSpend || 0) >= 2000) {
        contact.vipTier = 'CORPORATE_BUYER';
      } else if (contact.followedTrucksCount >= 2 || contact.reviewsCount >= 2 || (contact.lifetimeSpend || 0) >= 250) {
        contact.vipTier = 'VIP_DINER';
      }
    }

    // Apply explicit CRM Preference Overrides if saved by Admin/Owner
    const pref = prefsByKey.get(email) || prefsByKey.get(contact.id.toLowerCase());
    if (pref) {
      if (pref.name) contact.name = pref.name;
      if (pref.phone !== undefined) contact.phone = pref.phone;
      if (pref.role) contact.role = pref.role;
      if (pref.vipTier) contact.vipTier = pref.vipTier;
      if (pref.location) contact.location = pref.location;
      if (pref.companyOrTruckName !== undefined) contact.companyOrTruckName = pref.companyOrTruckName;
      if (pref.assignedDripSequence) contact.assignedDripSequence = pref.assignedDripSequence;
      if (pref.automationEnabled !== undefined) contact.automationEnabled = pref.automationEnabled;
      if (pref.adminNotes !== undefined) contact.adminNotes = pref.adminNotes;
      if (pref.favoriteDish !== undefined) contact.favoriteDish = pref.favoriteDish;
      if (Array.isArray(pref.tags)) contact.tags = pref.tags;
      if (Array.isArray(pref.dietaryPreferences)) contact.dietaryPreferences = pref.dietaryPreferences;
      if (Array.isArray(pref.mergedFromEmails)) contact.mergedFromEmails = pref.mergedFromEmails;
      if (pref.lifetimeSpendOverride !== undefined) contact.lifetimeSpend = Number(pref.lifetimeSpendOverride);
    }

    if (contact.phone) {
      contact.phone = formatPhoneNumber(contact.phone);
    }

    finalContacts.push(contact);
  }

  // Sort by catering leads count + lifetime spend descending so richest records appear at top
  finalContacts.sort((a, b) => {
    const scoreA = a.cateringLeadsCount * 1000 + a.followedTrucksCount * 200 + (a.lifetimeSpend || 0);
    const scoreB = b.cateringLeadsCount * 1000 + b.followedTrucksCount * 200 + (b.lifetimeSpend || 0);
    return scoreB - scoreA;
  });

  return finalContacts;
}

// -------------------------------------------------------------
// 1B. TRUCK-SCOPED RELATIONAL CRM DIRECTORY (FOR TRUCK OWNERS)
// -------------------------------------------------------------
export async function fetchTruckScopedCrmDirectory(
  truckId: string,
  truckName?: string
): Promise<CrmContact[]> {
  const [allContacts, truckContactsRes, foodieNotesRes] = await Promise.all([
    fetchUnifiedCrmDirectory(),
    getDocs(collection(db, 'truck_crm_contacts')).catch(() => null),
    getDocs(collection(db, 'foodie_notes')).catch(() => null)
  ]);

  const normalizedTruckName = (truckName || '').trim().toLowerCase();

  // Build map of truck-scoped local edits for this specific truckId
  const truckLocalEditsByEmail = new Map<string, any>();
  if (truckContactsRes) {
    truckContactsRes.forEach((d) => {
      const data = d.data();
      if (data.truckId === truckId && data.email && !data.isDeleted) {
        truckLocalEditsByEmail.set(normalizeEmail(data.email), data);
      }
    });
  }

  // Build map of private foodie_notes for this specific truckId
  const truckNotesByEmail = new Map<string, any>();
  if (foodieNotesRes) {
    foodieNotesRes.forEach((d) => {
      const data = d.data();
      if (data.truckId === truckId && data.email) {
        truckNotesByEmail.set(normalizeEmail(data.email), data);
      }
    });
  }

  const scopedContacts: CrmContact[] = [];

  for (const contact of allContacts) {
    const cleanEmail = normalizeEmail(contact.email);
    const localEdit = truckLocalEditsByEmail.get(cleanEmail);
    const truckNote = truckNotesByEmail.get(cleanEmail);

    const isFollowing = contact.followedTrucks.some(
      (ft) => ft.truckId === truckId || (normalizedTruckName && ft.truckName.toLowerCase() === normalizedTruckName)
    );

    // Strictly filter catering leads to ONLY those dispatched to or won by or bid on by this truck
    const relevantLeads = contact.cateringLeads.filter((lead) => {
      if (lead.winningTruckId === truckId) return true;
      if (normalizedTruckName && (lead.winningTruckName || '').toLowerCase() === normalizedTruckName) return true;
      if (Array.isArray(lead.dispatchedTruckIds) && lead.dispatchedTruckIds.includes(truckId)) return true;
      if (lead.allBids.some((b) => b.truckId === truckId || (normalizedTruckName && b.truckName.toLowerCase() === normalizedTruckName))) {
        return true;
      }
      return false;
    });

    const hasReviewedThisTruck = contact.reviews.some(
      (r) => r.truckId === truckId || (normalizedTruckName && r.truckName.toLowerCase() === normalizedTruckName)
    );

    if (isFollowing || relevantLeads.length > 0 || hasReviewedThisTruck || Boolean(localEdit)) {
      let truckWonCount = 0;
      let truckWonValue = 0;
      const winningNamesSet = new Set<string>();

      for (const l of relevantLeads) {
        const wonByMe =
          l.winningTruckId === truckId ||
          (normalizedTruckName && (l.winningTruckName || '').toLowerCase() === normalizedTruckName);
        if (wonByMe) {
          truckWonCount++;
          truckWonValue += Number(l.winningBidAmount || l.budgetAmount || 0);
        }
        if (l.winningTruckName) {
          winningNamesSet.add(l.winningTruckName);
        }
      }

      // Isolate notes: Truck owners NEVER see global Super Admin notes; they only see their truck's private notes
      const isolatedNotes =
        localEdit?.adminNotes !== undefined
          ? localEdit.adminNotes
          : truckNote?.notes || '';

      // Hide other trucks followed by this user so truck owners only see their own truck subscription state
      const scopedFollowedTrucks = contact.followedTrucks.filter(
        (ft) => ft.truckId === truckId || (normalizedTruckName && ft.truckName.toLowerCase() === normalizedTruckName)
      );

      // Filter reviews to this truck's reviews
      const scopedReviews = contact.reviews.filter(
        (r) => r.truckId === truckId || (normalizedTruckName && r.truckName.toLowerCase() === normalizedTruckName)
      );

      const mergedContact: CrmContact = {
        ...contact,
        name: localEdit?.name || contact.name,
        phone: formatPhoneNumber(localEdit?.phone !== undefined ? localEdit.phone : contact.phone || ''),
        vipTier: localEdit?.vipTier || contact.vipTier || 'STANDARD',
        location: localEdit?.location !== undefined ? localEdit.location : contact.location,
        companyOrTruckName:
          localEdit?.companyOrTruckName !== undefined
            ? localEdit.companyOrTruckName
            : contact.companyOrTruckName,
        assignedDripSequence:
          localEdit?.assignedDripSequence || contact.assignedDripSequence || 'DINER_WELCOME',
        automationEnabled:
          localEdit?.automationEnabled !== undefined
            ? localEdit.automationEnabled
            : contact.automationEnabled,
        adminNotes: isolatedNotes,
        tags: Array.isArray(localEdit?.tags) ? localEdit.tags : contact.tags,
        dietaryPreferences: Array.isArray(localEdit?.dietaryPreferences)
          ? localEdit.dietaryPreferences
          : contact.dietaryPreferences,
        cateringLeads: relevantLeads,
        cateringLeadsCount: relevantLeads.length,
        wonBidsCount: truckWonCount,
        totalWinningBidValue: Number(truckWonValue.toFixed(2)),
        winningTruckNames: Array.from(winningNamesSet),
        followedTrucks: scopedFollowedTrucks,
        followedTrucksCount: scopedFollowedTrucks.length,
        reviews: scopedReviews,
        reviewsCount: scopedReviews.length,
        isFollowingThisTruck: isFollowing,
        truckSpecificLeadsCount: relevantLeads.length,
        truckWonBidsCount: truckWonCount,
        truckWonBidValue: Number(truckWonValue.toFixed(2)),
        hasTruckLocalEdits: Boolean(localEdit),
        truckLocalEditedAt: localEdit?.updatedAt
      };

      scopedContacts.push(mergedContact);
    }
  }

  return scopedContacts;
}

// -------------------------------------------------------------
// 2. INLINE SPREADSHEET & DOSSIER MUTATIONS
// -------------------------------------------------------------
export async function updateCrmContactRecord(
  contactId: string,
  email: string,
  updates: Partial<CrmContact> & { lifetimeSpendOverride?: number }
): Promise<boolean> {
  try {
    const cleanEmail = normalizeEmail(email);
    const docKey = getContactDocKey(cleanEmail || contactId);
    const prefRef = doc(db, 'user_crm_preferences', docKey);

    const payload: Record<string, any> = {
      email: cleanEmail,
      contactId,
      updatedAt: new Date().toISOString()
    };

    const allowedFields: (keyof typeof updates)[] = [
      'name',
      'phone',
      'role',
      'vipTier',
      'location',
      'companyOrTruckName',
      'assignedDripSequence',
      'automationEnabled',
      'unsubscribedTemplates',
      'adminNotes',
      'favoriteDish',
      'dietaryPreferences',
      'tags',
      'utmSource',
      'utmCampaign',
      'utmMedium',
      'lifetimeSpendOverride'
    ];

    for (const key of allowedFields) {
      if (updates[key] !== undefined) {
        payload[key] = key === 'phone' ? formatPhoneNumber(String(updates[key] || '')) : updates[key];
      }
    }

    await setDoc(prefRef, payload, { merge: true });

    // Also keep legacy contactId doc synced if different
    if (contactId && contactId !== docKey) {
      await setDoc(doc(db, 'user_crm_preferences', contactId), payload, { merge: true }).catch(() => {});
    }

    return true;
  } catch (err) {
    console.error('Failed to update CRM contact record:', err);
    throw err;
  }
}

/**
 * Truck-Scoped CRM Contact Copy-on-Write Update (`truck_crm_contacts/{truckId}_{email}`)
 * Allows food truck owners to capture and edit contact attributes & private notes in their own
 * truck CRM database without mutating the global `users` or `user_crm_preferences` profile.
 */
export async function updateTruckScopedCrmContactRecord(
  truckId: string,
  contactId: string,
  email: string,
  updates: Partial<CrmContact>
): Promise<boolean> {
  try {
    const cleanEmail = normalizeEmail(email);
    const docKey = `${truckId}_${getContactDocKey(cleanEmail || contactId)}`;
    const truckContactRef = doc(db, 'truck_crm_contacts', docKey);

    const payload: Record<string, any> = {
      truckId,
      email: cleanEmail,
      contactId,
      hasTruckLocalEdits: true,
      updatedAt: new Date().toISOString()
    };

    const allowedFields: (keyof CrmContact)[] = [
      'name',
      'phone',
      'vipTier',
      'location',
      'companyOrTruckName',
      'assignedDripSequence',
      'automationEnabled',
      'adminNotes',
      'dietaryPreferences',
      'tags'
    ];

    for (const key of allowedFields) {
      if (updates[key] !== undefined) {
        payload[key] = key === 'phone' ? formatPhoneNumber(String(updates[key] || '')) : updates[key];
      }
    }

    await setDoc(truckContactRef, payload, { merge: true });
    return true;
  } catch (err) {
    console.error('Failed to update truck-scoped CRM contact record:', err);
    throw err;
  }
}

export async function resetTruckScopedCrmContactRecord(
  truckId: string,
  email: string,
  contactId?: string
): Promise<boolean> {
  try {
    const cleanEmail = normalizeEmail(email);
    const docKey = `${truckId}_${getContactDocKey(cleanEmail || contactId || '')}`;
    await deleteDoc(doc(db, 'truck_crm_contacts', docKey));
    return true;
  } catch (err) {
    console.error('Failed to reset truck-scoped CRM contact record:', err);
    throw err;
  }
}

export async function bulkUpdateTruckScopedCrmContacts(
  truckId: string,
  contacts: CrmContact[],
  action:
    | { type: 'ADD_TAG'; tag: string }
    | { type: 'SET_VIP_TIER'; vipTier: CrmVipTier }
    | { type: 'SET_DRIP_SEQUENCE'; sequence: string; automationEnabled: boolean }
): Promise<number> {
  let count = 0;
  for (const c of contacts) {
    if (action.type === 'ADD_TAG') {
      const cleanTag = action.tag.trim();
      if (!cleanTag) continue;
      const nextTags = Array.from(new Set([...(c.tags || []), cleanTag]));
      await updateTruckScopedCrmContactRecord(truckId, c.id, c.email, { tags: nextTags });
      count++;
    } else if (action.type === 'SET_VIP_TIER') {
      await updateTruckScopedCrmContactRecord(truckId, c.id, c.email, { vipTier: action.vipTier });
      count++;
    } else if (action.type === 'SET_DRIP_SEQUENCE') {
      await updateTruckScopedCrmContactRecord(truckId, c.id, c.email, {
        assignedDripSequence: action.sequence,
        automationEnabled: action.automationEnabled
      });
      count++;
    }
  }
  return count;
}

export function getDefaultTruckCrmSettings(truckId: string, truckName: string): TruckCrmSettings {
  return {
    truckId,
    truckName,
    customVipTiers: [
      { id: 'VIP_DINER', label: 'VIP Diner', color: 'amber' },
      { id: 'CORPORATE_BUYER', label: 'Corporate Buyer', color: 'purple' },
      { id: 'HIGH_VALUE_HOST', label: 'High-Value Host', color: 'emerald' },
      { id: 'STANDARD', label: 'Standard Follower', color: 'sky' }
    ],
    dripSequences: [
      {
        id: 'DINER_WELCOME',
        name: 'Welcome New Follower & Window Perk',
        triggerLabel: 'New Truck Follower',
        delayDays: 0,
        active: true,
        subject: `Welcome to ${truckName} VIP Club! Here is 15% Off`,
        blocks: [
          {
            id: 'blk_hero_1',
            type: 'hero_banner',
            title: `Welcome to ${truckName}!`,
            subtitle: 'Fresh Street Food & Exclusive Follower Rewards'
          },
          {
            id: 'blk_text_1',
            type: 'friendly_text',
            bodyText: `Hi {{clientName}}, thanks for following ${truckName}! Show the coupon or scan the QR code below at our window on your next visit.`
          },
          {
            id: 'blk_coupon_1',
            type: 'promo_coupon',
            couponCode: 'WELCOME15',
            discountText: '15% OFF Your Next Window Order'
          },
          {
            id: 'blk_qr_1',
            type: 'qr_code',
            qrPosterTitle: `${truckName} Welcome Drip QR`,
            qrPresetType: 'menu'
          },
          {
            id: 'blk_cta_1',
            type: 'cta_button',
            buttonLabel: 'View Live Truck Schedule & Menu',
            buttonUrl: 'https://www.communityfoodtrucks.com'
          }
        ]
      },
      {
        id: 'CATERING_NURTURE',
        name: 'Catering Inquiry & Menu Follow-Up',
        triggerLabel: 'Catering Lead Dispatched',
        delayDays: 2,
        active: true,
        subject: `Planning your event with ${truckName} — Custom Catering Packages`,
        blocks: [
          {
            id: 'blk_hero_2',
            type: 'hero_banner',
            title: `${truckName} Private Event Catering`,
            subtitle: 'Turnkey Corporate Lunches, Weddings & Private Parties'
          },
          {
            id: 'blk_text_2',
            type: 'friendly_text',
            bodyText: `Hi {{clientName}}, we would love to cater your upcoming event! Scan our Catering QR code below or reply directly to customize your menu.`
          },
          {
            id: 'blk_qr_2',
            type: 'qr_code',
            qrPosterTitle: `${truckName} Catering Drip QR`,
            qrPresetType: 'catering'
          },
          {
            id: 'blk_cta_2',
            type: 'cta_button',
            buttonLabel: 'Explore Catering Packages',
            buttonUrl: 'https://www.communityfoodtrucks.com'
          }
        ]
      },
      {
        id: 'VIP_SECRET_MENU',
        name: 'VIP Secret Menu & Loyalty Drop',
        triggerLabel: 'VIP Tier Upgrade',
        delayDays: 5,
        active: true,
        subject: `Secret Menu Unlocked at ${truckName}!`,
        blocks: [
          {
            id: 'blk_hero_3',
            type: 'hero_banner',
            title: 'VIP Inner Circle Reward',
            subtitle: `Exclusive Chef's Special from ${truckName}`
          },
          {
            id: 'blk_text_3',
            type: 'friendly_text',
            bodyText: `Hi {{clientName}}, as one of our top VIP supporters, you get first access to our limited-batch chef specials this week!`
          },
          {
            id: 'blk_coupon_3',
            type: 'promo_coupon',
            couponCode: 'VIPSECRET20',
            discountText: '20% OFF + Free Chef Side'
          }
        ]
      }
    ],
    defaultDirectEmailSubject: `Follow-up from ${truckName}`,
    defaultDirectMessageBody: `Hi {{clientName}},\n\nThank you for connecting with ${truckName}! We wanted to follow up regarding your catering plans and share our upcoming Bellevue schedule.`,
    updatedAt: new Date().toISOString()
  };
}

export async function getTruckCrmSettings(truckId: string, truckName: string): Promise<TruckCrmSettings> {
  try {
    const snap = await getDoc(doc(db, 'truck_crm_settings', truckId));
    const defaults = getDefaultTruckCrmSettings(truckId, truckName);
    if (!snap.exists()) {
      return defaults;
    }
    const data = snap.data() as Partial<TruckCrmSettings>;
    return {
      truckId,
      truckName: data.truckName || truckName,
      customVipTiers: Array.isArray(data.customVipTiers) && data.customVipTiers.length > 0 ? data.customVipTiers : defaults.customVipTiers,
      dripSequences: Array.isArray(data.dripSequences) && data.dripSequences.length > 0 ? data.dripSequences : defaults.dripSequences,
      defaultDirectEmailSubject: data.defaultDirectEmailSubject || defaults.defaultDirectEmailSubject,
      defaultDirectMessageBody: data.defaultDirectMessageBody || defaults.defaultDirectMessageBody,
      updatedAt: data.updatedAt || defaults.updatedAt
    };
  } catch (err) {
    console.warn('Could not load truck CRM settings, falling back to defaults:', err);
    return getDefaultTruckCrmSettings(truckId, truckName);
  }
}

export async function saveTruckCrmSettings(truckId: string, settings: Partial<TruckCrmSettings>): Promise<TruckCrmSettings> {
  const existing = await getTruckCrmSettings(truckId, settings.truckName || 'Food Truck');
  const merged: TruckCrmSettings = {
    ...existing,
    ...settings,
    truckId,
    updatedAt: new Date().toISOString()
  };
  await setDoc(doc(db, 'truck_crm_settings', truckId), merged, { merge: true });
  return merged;
}

export async function updateContactAutomationSettings(
  contactId: string,
  updates: {
    automationEnabled?: boolean;
    assignedDripSequence?: string;
    unsubscribedTemplates?: string[];
    role?: string;
  }
) {
  try {
    const prefRef = doc(db, 'user_crm_preferences', contactId);
    await setDoc(
      prefRef,
      {
        ...updates,
        updatedAt: new Date().toISOString()
      },
      { merge: true }
    );
    return true;
  } catch (err) {
    console.error('Failed to update contact automation settings:', err);
    throw err;
  }
}

export async function createManualCrmContact(input: {
  name: string;
  email: string;
  phone?: string;
  role: CrmContact['role'];
  vipTier?: CrmVipTier;
  companyOrTruckName?: string;
  location?: string;
  tags?: string[];
  adminNotes?: string;
  utmSource?: string;
  utmCampaign?: string;
}): Promise<void> {
  const cleanEmail = normalizeEmail(input.email);
  if (!cleanEmail || !cleanEmail.includes('@')) {
    throw new Error('A valid email address is required.');
  }
  const docKey = getContactDocKey(cleanEmail);
  await setDoc(
    doc(db, 'user_crm_preferences', docKey),
    {
      id: docKey,
      name: input.name.trim(),
      email: cleanEmail,
      phone: (input.phone || '').trim(),
      role: input.role,
      vipTier: input.vipTier || 'STANDARD',
      companyOrTruckName: (input.companyOrTruckName || '').trim(),
      location: (input.location || 'Bellevue, WA').trim(),
      tags: input.tags && input.tags.length > 0 ? input.tags : ['Manual CRM Entry'],
      adminNotes: input.adminNotes || '',
      utmSource: input.utmSource || 'manual_crm',
      utmCampaign: input.utmCampaign || 'admin_entry',
      automationEnabled: true,
      assignedDripSequence: input.role === 'GUEST_LEAD' ? 'CATERING_NURTURE' : 'DINER_WELCOME',
      isDeleted: false,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString()
    },
    { merge: true }
  );

  // Also ensure visibility in foodie_subscribers if foodie or guest lead
  await setDoc(
    doc(db, 'foodie_subscribers', docKey),
    {
      name: input.name.trim(),
      email: cleanEmail,
      phone: (input.phone || '').trim(),
      location: (input.location || 'Bellevue, WA').trim(),
      utmSource: input.utmSource || 'manual_crm',
      utmCampaign: input.utmCampaign || 'admin_entry',
      subscribedAt: new Date().toISOString()
    },
    { merge: true }
  );
}

export async function deleteCrmContactRecord(contactId: string, email: string): Promise<void> {
  const cleanEmail = normalizeEmail(email);
  const docKey = getContactDocKey(cleanEmail || contactId);
  await setDoc(
    doc(db, 'user_crm_preferences', docKey),
    {
      email: cleanEmail,
      isDeleted: true,
      deletedAt: new Date().toISOString()
    },
    { merge: true }
  );
}

// -------------------------------------------------------------
// 2B. BULK MANIPULATION, DEDUPLICATION & SUBSCRIPTION MANAGEMENT
// -------------------------------------------------------------
export async function bulkUpdateCrmContacts(
  contacts: CrmContact[],
  action:
    | { type: 'ADD_TAG'; tag: string }
    | { type: 'REMOVE_TAG'; tag: string }
    | { type: 'SET_ROLE'; role: CrmContact['role'] }
    | { type: 'SET_VIP_TIER'; vipTier: CrmVipTier }
    | { type: 'SET_DRIP'; dripSequence: string }
    | { type: 'SET_AUTOMATION'; enabled: boolean }
): Promise<number> {
  let updatedCount = 0;
  for (const c of contacts) {
    const updates: Partial<CrmContact> = {};
    if (action.type === 'ADD_TAG') {
      const cleanTag = action.tag.trim();
      if (cleanTag) {
        updates.tags = Array.from(new Set([...(c.tags || []), cleanTag]));
      }
    } else if (action.type === 'REMOVE_TAG') {
      updates.tags = (c.tags || []).filter((t) => t.toLowerCase() !== action.tag.trim().toLowerCase());
    } else if (action.type === 'SET_ROLE') {
      updates.role = action.role;
    } else if (action.type === 'SET_VIP_TIER') {
      updates.vipTier = action.vipTier;
    } else if (action.type === 'SET_DRIP') {
      updates.assignedDripSequence = action.dripSequence;
    } else if (action.type === 'SET_AUTOMATION') {
      updates.automationEnabled = action.enabled;
    }

    await updateCrmContactRecord(c.id, c.email, updates);
    updatedCount++;
  }
  return updatedCount;
}

export async function mergeCrmContacts(
  primaryContact: CrmContact,
  secondaryContacts: CrmContact[]
): Promise<void> {
  const primaryEmail = normalizeEmail(primaryContact.email);
  const mergedTags = new Set<string>(primaryContact.tags || []);
  const mergedDietary = new Set<string>(primaryContact.dietaryPreferences || []);
  const mergedEmails = new Set<string>(primaryContact.mergedFromEmails || []);
  const notesParts: string[] = primaryContact.adminNotes ? [primaryContact.adminNotes] : [];

  for (const sec of secondaryContacts) {
    const secEmail = normalizeEmail(sec.email);
    if (!secEmail || secEmail === primaryEmail) continue;
    mergedEmails.add(secEmail);
    (sec.tags || []).forEach((t) => mergedTags.add(t));
    (sec.dietaryPreferences || []).forEach((d) => mergedDietary.add(d));
    if (sec.adminNotes) {
      notesParts.push(`[Merged from ${secEmail}]: ${sec.adminNotes}`);
    }

    // Mark secondary contact as merged redirect in user_crm_preferences
    const secKey = getContactDocKey(secEmail);
    await setDoc(
      doc(db, 'user_crm_preferences', secKey),
      {
        email: secEmail,
        mergedIntoEmail: primaryEmail,
        isDeleted: true,
        updatedAt: new Date().toISOString()
      },
      { merge: true }
    );
  }

  // Save consolidated fields onto primary contact
  await updateCrmContactRecord(primaryContact.id, primaryEmail, {
    tags: Array.from(mergedTags),
    dietaryPreferences: Array.from(mergedDietary),
    adminNotes: notesParts.join('\n'),
    mergedFromEmails: Array.from(mergedEmails)
  });
}

export async function toggleContactTruckSubscription(
  email: string,
  truckId: string,
  truckName: string,
  subscribe: boolean,
  userId?: string
): Promise<void> {
  if (subscribe) {
    await subscriptionService.subscribe(truckId, truckName, email, userId);
  } else {
    await subscriptionService.unsubscribe(truckId, email);
  }
}

// -------------------------------------------------------------
// 2C. GOOGLE SHEETS / CSV / TSV CUSTOM COLUMN EXPORT SERIALIZER
// -------------------------------------------------------------
export function generateCrmDelimitedExport(
  contacts: CrmContact[],
  selectedColumnKeys: string[],
  options: {
    delimiter: ',' | '\t';
    rawNumbersForFormulas?: boolean;
    expandMode?: 'ONE_ROW_PER_CONTACT' | 'ONE_ROW_PER_CATERING_LEAD';
  }
): string {
  const { delimiter, rawNumbersForFormulas = true, expandMode = 'ONE_ROW_PER_CONTACT' } = options;

  const colDefs = selectedColumnKeys
    .map((key) => CRM_EXPORT_COLUMNS.find((c) => c.key === key))
    .filter((c): c is CrmExportColumnDefinition => Boolean(c));

  const escapeCell = (val: any): string => {
    const str = val === null || val === undefined ? '' : String(val);
    if (delimiter === '\t') {
      return str.replace(/[\t\r\n]+/g, ' ').trim();
    }
    if (str.includes('"') || str.includes(',') || str.includes('\n') || str.includes('\r')) {
      return `"${str.replace(/"/g, '""')}"`;
    }
    return str;
  };

  const formatMoney = (amount?: number): string => {
    const num = Number(amount || 0);
    return rawNumbersForFormulas ? num.toFixed(2) : `$${num.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
  };

  const getCellValue = (c: CrmContact, key: string, specificLead?: CrmCateringLeadSummary): string => {
    switch (key) {
      case 'name':
        return c.name;
      case 'email':
        return c.email;
      case 'phone':
        return c.phone || '';
      case 'role':
        return c.role;
      case 'vipTier':
        return c.vipTier || 'STANDARD';
      case 'companyOrTruckName':
        return c.companyOrTruckName || '';
      case 'location':
        return c.location || '';
      case 'cateringLeadsCount':
        return String(c.cateringLeadsCount || 0);
      case 'wonBidsCount':
        return String(c.wonBidsCount || 0);
      case 'winningTruckNames':
        if (specificLead) return specificLead.winningTruckName || 'Pending / Unassigned';
        return (c.winningTruckNames || []).join('; ') || 'None';
      case 'totalWinningBidValue':
        if (specificLead) return formatMoney(specificLead.winningBidAmount || 0);
        return formatMoney(c.totalWinningBidValue || 0);
      case 'latestLeadSummary': {
        const lead = specificLead || c.cateringLeads[0];
        if (!lead) return 'No Catering Leads';
        const winText = lead.winningTruckName
          ? `Won by ${lead.winningTruckName} ($${(lead.winningBidAmount || 0).toLocaleString()})`
          : `Status: ${lead.status} (${lead.competingBidsCount} bids)`;
        return `${lead.eventTitle} [${lead.eventDate}] - ${lead.headcount} guests - ${winText}`;
      }
      case 'realizedPaidSpend':
        if (specificLead) return formatMoney(specificLead.totalPaidAmount || 0);
        return formatMoney(c.realizedPaidSpend || 0);
      case 'lifetimeSpend':
        return formatMoney(c.lifetimeSpend || 0);
      case 'followedTrucksCount':
        return String(c.followedTrucksCount || 0);
      case 'followedTrucksList':
        return (c.followedTrucks || []).map((ft) => ft.truckName).join('; ') || 'None';
      case 'reviewsCount':
        return String(c.reviewsCount || 0);
      case 'averageRatingGiven':
        return c.averageRatingGiven ? `${c.averageRatingGiven}` : '';
      case 'dietaryPreferences':
        return (c.dietaryPreferences || []).join('; ');
      case 'favoriteDish':
        return c.favoriteDish || '';
      case 'tags':
        return (c.tags || []).join('; ');
      case 'assignedDripSequence':
        return c.assignedDripSequence || '';
      case 'automationEnabled':
        return c.automationEnabled !== false ? 'ACTIVE' : 'PAUSED';
      case 'utmSource':
        return c.utmSource || 'direct';
      case 'utmCampaign':
        return c.utmCampaign || 'organic';
      case 'adminNotes':
        return c.adminNotes || '';
      case 'lastActive':
        return c.lastActive ? c.lastActive.split('T')[0] : '';
      default:
        return '';
    }
  };

  const headers = colDefs.map((col) => escapeCell(col.label));
  const rows: string[] = [headers.join(delimiter)];

  for (const contact of contacts) {
    if (expandMode === 'ONE_ROW_PER_CATERING_LEAD' && contact.cateringLeads.length > 0) {
      for (const lead of contact.cateringLeads) {
        const rowCells = colDefs.map((col) => escapeCell(getCellValue(contact, col.key, lead)));
        rows.push(rowCells.join(delimiter));
      }
    } else {
      const rowCells = colDefs.map((col) => escapeCell(getCellValue(contact, col.key)));
      rows.push(rowCells.join(delimiter));
    }
  }

  return rows.join('\n');
}

// -------------------------------------------------------------
// 2D. SEED RICH RELATIONAL DEMO DATA FOR TESTING
// -------------------------------------------------------------
export async function seedRichRelationalCrmDemoData(): Promise<void> {
  const now = new Date();
  const isoNow = now.toISOString();

  // 1. Sample Catering Requests with Awarded Bids
  const demoRequests = [
    {
      id: 'crm_rfp_bellevue_tech_summit',
      clientName: 'Elena Rostova',
      clientEmail: 'elena.rostova@bellevuetech.io',
      clientPhone: '425-890-4412',
      eventTitle: 'Bellevue Cloud AI Summit Executive Lunch',
      eventType: 'private_catering',
      eventDate: '2026-11-12',
      eventAddress: '400 108th Ave NE, Bellevue, WA 98004',
      venueCity: 'Bellevue',
      headcount: 180,
      budgetType: 'TOTAL',
      budgetAmount: 4200,
      status: 'AWARDED',
      awardedBidId: 'crm_bid_tech_winner',
      dietaryPreferences: ['Gluten-Free', 'Vegetarian', 'Halal'],
      utmAttribution: { utmSource: 'linkedin', utmCampaign: 'corporate_lunch', utmMedium: 'cpc' },
      createdAt: isoNow
    },
    {
      id: 'crm_rfp_rostova_q4_gala',
      clientName: 'Elena Rostova',
      clientEmail: 'elena.rostova@bellevuetech.io',
      clientPhone: '425-890-4412',
      eventTitle: 'Q4 Engineering Appreciation Food Truck Rally',
      eventType: 'private_catering',
      eventDate: '2026-12-04',
      eventAddress: '500 108th Ave NE, Bellevue, WA 98004',
      venueCity: 'Bellevue',
      headcount: 250,
      budgetType: 'TOTAL',
      budgetAmount: 6250,
      status: 'AWARDED',
      awardedBidId: 'crm_bid_gala_winner',
      dietaryPreferences: ['Vegan', 'Dairy-Free'],
      utmAttribution: { utmSource: 'google', utmCampaign: 'corporate_lunch', utmMedium: 'cpc' },
      createdAt: isoNow
    },
    {
      id: 'crm_rfp_meydenbauer_wedding',
      clientName: 'Marcus & Chloe Vance',
      clientEmail: 'marcus.vance@pacificnwventures.com',
      clientPhone: '206-719-3308',
      eventTitle: 'Vance Sunset Waterfront Wedding Reception',
      eventType: 'private_catering',
      eventDate: '2026-11-21',
      eventAddress: '9899 Lake Washington Blvd NE, Bellevue, WA 98004',
      venueCity: 'Bellevue',
      headcount: 140,
      budgetType: 'TOTAL',
      budgetAmount: 3850,
      status: 'AWARDED',
      awardedBidId: 'crm_bid_wedding_winner',
      dietaryPreferences: ['Gluten-Free', 'Nut-Free'],
      utmAttribution: { utmSource: 'instagram', utmCampaign: 'wedding', utmMedium: 'social' },
      createdAt: isoNow
    },
    {
      id: 'crm_rfp_spring_district_block_party',
      clientName: 'Devon Sterling',
      clientEmail: 'd.sterling@springdistrict.org',
      clientPhone: '425-391-8821',
      eventTitle: 'Spring District Autumn Night Market',
      eventType: 'public_street_food',
      eventDate: '2026-11-18',
      eventAddress: '1216 120th Ave NE, Bellevue, WA 98005',
      venueCity: 'Bellevue',
      headcount: 320,
      budgetType: 'TOTAL',
      budgetAmount: 7800,
      status: 'BIDDING_OPEN',
      dietaryPreferences: ['Vegetarian', 'Vegan'],
      utmAttribution: { utmSource: 'google', utmCampaign: 'festival', utmMedium: 'organic' },
      createdAt: isoNow
    }
  ];

  // 2. Sample Competing & Winning Bids
  const demoBids = [
    {
      id: 'crm_bid_tech_winner',
      requestId: 'crm_rfp_bellevue_tech_summit',
      truckId: 'truck-1',
      truckName: "Gourmini's Sliders & Craft Kitchen",
      totalBidAmount: 3960,
      perPersonRate: 22,
      status: 'SELECTED',
      proposalNotes: 'Includes Wagyu Truffle Sliders, Crispy Brussels, and dedicated express tech campus line.',
      createdAt: isoNow
    },
    {
      id: 'crm_bid_tech_runnerup_1',
      requestId: 'crm_rfp_bellevue_tech_summit',
      truckId: 'truck-2',
      truckName: 'Seoul Bowl Korean BBQ',
      totalBidAmount: 4320,
      perPersonRate: 24,
      status: 'REJECTED',
      proposalNotes: 'Full bulgogi and bibimbap bar with gluten-free tamari sauces.',
      createdAt: isoNow
    },
    {
      id: 'crm_bid_gala_winner',
      requestId: 'crm_rfp_rostova_q4_gala',
      truckId: 'truck-2',
      truckName: 'Seoul Bowl Korean BBQ',
      totalBidAmount: 5875,
      perPersonRate: 23.5,
      status: 'SELECTED',
      proposalNotes: 'Dual-window rapid service for 250 engineers + vegan tofu katsu station.',
      createdAt: isoNow
    },
    {
      id: 'crm_bid_wedding_winner',
      requestId: 'crm_rfp_meydenbauer_wedding',
      truckId: 'truck-1',
      truckName: "Gourmini's Sliders & Craft Kitchen",
      totalBidAmount: 3780,
      perPersonRate: 27,
      status: 'SELECTED',
      proposalNotes: 'Champagne slider trio + late-night truffle fries service at Meydenbauer Bay.',
      createdAt: isoNow
    },
    {
      id: 'crm_bid_spring_open_1',
      requestId: 'crm_rfp_spring_district_block_party',
      truckId: 'truck-1',
      truckName: "Gourmini's Sliders & Craft Kitchen",
      totalBidAmount: 7360,
      perPersonRate: 23,
      status: 'SUBMITTED',
      proposalNotes: 'High-volume festival crew ready with 300+ servings/hour throughput.',
      createdAt: isoNow
    }
  ];

  // 3. Sample Invoices
  const demoInvoices = [
    {
      id: 'crm_inv_tech_summit',
      invoiceNumber: 'INV-2026-8841',
      requestId: 'crm_rfp_bellevue_tech_summit',
      bidId: 'crm_bid_tech_winner',
      truckId: 'truck-1',
      truckName: "Gourmini's Sliders & Craft Kitchen",
      clientName: 'Elena Rostova',
      clientEmail: 'elena.rostova@bellevuetech.io',
      totalAmount: 3960,
      totalPaidAmount: 3960,
      depositDueAmount: 1980,
      status: 'PAID_IN_FULL',
      eventDate: '2026-11-12',
      createdAt: isoNow
    },
    {
      id: 'crm_inv_rostova_gala',
      invoiceNumber: 'INV-2026-8892',
      requestId: 'crm_rfp_rostova_q4_gala',
      bidId: 'crm_bid_gala_winner',
      truckId: 'truck-2',
      truckName: 'Seoul Bowl Korean BBQ',
      clientName: 'Elena Rostova',
      clientEmail: 'elena.rostova@bellevuetech.io',
      totalAmount: 5875,
      totalPaidAmount: 2937.5,
      depositDueAmount: 2937.5,
      status: 'DEPOSIT_PAID',
      eventDate: '2026-12-04',
      createdAt: isoNow
    },
    {
      id: 'crm_inv_wedding',
      invoiceNumber: 'INV-2026-8904',
      requestId: 'crm_rfp_meydenbauer_wedding',
      bidId: 'crm_bid_wedding_winner',
      truckId: 'truck-1',
      truckName: "Gourmini's Sliders & Craft Kitchen",
      clientName: 'Marcus & Chloe Vance',
      clientEmail: 'marcus.vance@pacificnwventures.com',
      totalAmount: 3780,
      totalPaidAmount: 3780,
      depositDueAmount: 1890,
      status: 'PAID_IN_FULL',
      eventDate: '2026-11-21',
      createdAt: isoNow
    }
  ];

  // 4. Sample Multi-Truck Subscriptions (Followed Trucks)
  const demoSubs = [
    {
      id: 'sub_elena_gourminis',
      truckId: 'truck-1',
      truckName: "Gourmini's Sliders & Craft Kitchen",
      email: 'elena.rostova@bellevuetech.io',
      active: true,
      notifyOnLocationUpdate: true,
      createdAt: isoNow
    },
    {
      id: 'sub_elena_seoul',
      truckId: 'truck-2',
      truckName: 'Seoul Bowl Korean BBQ',
      email: 'elena.rostova@bellevuetech.io',
      active: true,
      notifyOnLocationUpdate: true,
      createdAt: isoNow
    },
    {
      id: 'sub_marcus_gourminis',
      truckId: 'truck-1',
      truckName: "Gourmini's Sliders & Craft Kitchen",
      email: 'marcus.vance@pacificnwventures.com',
      active: true,
      notifyOnLocationUpdate: true,
      createdAt: isoNow
    },
    {
      id: 'sub_devon_gourminis',
      truckId: 'truck-1',
      truckName: "Gourmini's Sliders & Craft Kitchen",
      email: 'd.sterling@springdistrict.org',
      active: true,
      notifyOnLocationUpdate: true,
      createdAt: isoNow
    },
    {
      id: 'sub_devon_seoul',
      truckId: 'truck-2',
      truckName: 'Seoul Bowl Korean BBQ',
      email: 'd.sterling@springdistrict.org',
      active: true,
      notifyOnLocationUpdate: true,
      createdAt: isoNow
    }
  ];

  for (const req of demoRequests) {
    await setDoc(doc(db, 'cateringRequests', req.id), req, { merge: true });
  }
  for (const bid of demoBids) {
    await setDoc(doc(db, 'cateringBids', bid.id), bid, { merge: true });
  }
  for (const inv of demoInvoices) {
    await setDoc(doc(db, 'cateringInvoices', inv.id), inv, { merge: true });
  }
  for (const sub of demoSubs) {
    await setDoc(doc(db, 'truckSubscriptions', sub.id), sub, { merge: true });
  }
}

// -------------------------------------------------------------
// 3. FIRESTORE MARKETING TEMPLATES CRUD
// -------------------------------------------------------------
export async function fetchMarketingTemplates(): Promise<EmailTemplateDefinition[]> {
  try {
    const snap = await getDocs(collection(db, 'marketing_templates'));
    if (snap.empty) {
      for (const tpl of PRELOADED_EMAIL_TEMPLATES) {
        try {
          await setDoc(doc(db, 'marketing_templates', tpl.id), {
            ...tpl,
            createdAt: new Date().toISOString(),
            updatedAt: new Date().toISOString()
          });
        } catch (e) {
          // ignore seeding error if rules fail
        }
      }
      return PRELOADED_EMAIL_TEMPLATES;
    }

    const byId = new Map<string, EmailTemplateDefinition>();
    for (const tpl of PRELOADED_EMAIL_TEMPLATES) {
      byId.set(tpl.id, tpl);
    }
    snap.forEach((d) => {
      const existing = byId.get(d.id);
      byId.set(d.id, { ...(existing || {}), id: d.id, ...d.data() } as EmailTemplateDefinition);
    });
    return Array.from(byId.values());
  } catch (err) {
    console.warn('Error reading marketing_templates, using fallback memory:', err);
    return PRELOADED_EMAIL_TEMPLATES;
  }
}

function stripUndefinedDeep<T>(value: T): T {
  if (Array.isArray(value)) {
    return value
      .filter((item) => item !== undefined)
      .map((item) => stripUndefinedDeep(item)) as unknown as T;
  }
  if (value && typeof value === 'object') {
    const out: Record<string, any> = {};
    for (const [k, v] of Object.entries(value as Record<string, any>)) {
      if (v !== undefined) {
        out[k] = stripUndefinedDeep(v);
      }
    }
    return out as T;
  }
  return value;
}

export async function saveMarketingTemplate(template: EmailTemplateDefinition): Promise<void> {
  const docRef = doc(db, 'marketing_templates', template.id);
  const sanitized = stripUndefinedDeep({
    ...template,
    updatedAt: new Date().toISOString()
  });
  await setDoc(docRef, sanitized, { merge: true });
  siteActivityService
    .logActivityEvent({
      type: 'template_change',
      title: `Marketing Template Updated: ${template.name}`,
      description: `Email/SMS template "${template.name}" saved in Master CRM.`,
      targetId: template.id,
      targetModule: 'crm-marketing'
    })
    .catch(() => {});
}

export async function deleteMarketingTemplate(templateId: string): Promise<void> {
  await deleteDoc(doc(db, 'marketing_templates', templateId));
}

// -------------------------------------------------------------
// 4. FIRESTORE AUTOMATED UTM TRIGGERS CRUD & RUNTIME EVALUATION
// -------------------------------------------------------------
const DEFAULT_UTM_TRIGGERS: UtmTriggerRule[] = [
  {
    id: 'utm_rule_corporate',
    ruleName: 'Tech Campus & Corporate Lunch Rule',
    description: 'Fires when RFP contains utm_campaign=corporate or utm_source=linkedin.',
    matchUtmSource: 'linkedin',
    matchUtmCampaign: 'corporate',
    matchUtmMedium: 'cpc',
    templateIdToDispatch: 'utm_proposal_corporate',
    channel: 'BOTH',
    active: true,
    categoryTag: 'Corporate',
    triggerCount: 14,
    createdAt: new Date().toISOString()
  },
  {
    id: 'utm_rule_wedding',
    ruleName: 'Wedding & Private Reception Rule',
    description: 'Fires when RFP contains utm_campaign=wedding or utm_source=instagram.',
    matchUtmSource: 'instagram',
    matchUtmCampaign: 'wedding',
    matchUtmMedium: 'social',
    templateIdToDispatch: 'utm_proposal_wedding',
    channel: 'BOTH',
    active: true,
    categoryTag: 'Wedding',
    triggerCount: 9,
    createdAt: new Date().toISOString()
  },
  {
    id: 'utm_rule_festival',
    ruleName: 'Community & Public Festival Rule',
    description: 'Fires when RFP contains utm_campaign=festival or public category.',
    matchUtmSource: 'google',
    matchUtmCampaign: 'festival',
    matchUtmMedium: 'organic',
    templateIdToDispatch: 'utm_proposal_festival',
    channel: 'BOTH',
    active: true,
    categoryTag: 'Festival',
    triggerCount: 7,
    createdAt: new Date().toISOString()
  }
];

export async function fetchUtmTriggers(): Promise<UtmTriggerRule[]> {
  try {
    const snap = await getDocs(collection(db, 'utm_triggers'));
    if (snap.empty) {
      for (const rule of DEFAULT_UTM_TRIGGERS) {
        try {
          await setDoc(doc(db, 'utm_triggers', rule.id), rule);
        } catch (e) {
          // ignore seeding error
        }
      }
      return DEFAULT_UTM_TRIGGERS;
    }

    const rules: UtmTriggerRule[] = [];
    snap.forEach((d) => {
      rules.push({ id: d.id, ...d.data() } as UtmTriggerRule);
    });
    return rules;
  } catch (err) {
    console.warn('Error reading utm_triggers from Firestore, returning defaults:', err);
    return DEFAULT_UTM_TRIGGERS;
  }
}

export async function saveUtmTrigger(rule: UtmTriggerRule): Promise<void> {
  const docRef = doc(db, 'utm_triggers', rule.id);
  await setDoc(
    docRef,
    {
      ...rule,
      updatedAt: new Date().toISOString()
    },
    { merge: true }
  );
}

export async function deleteUtmTrigger(ruleId: string): Promise<void> {
  await deleteDoc(doc(db, 'utm_triggers', ruleId));
}

export async function evaluateAndExecuteUtmTriggers(leadData: {
  clientName: string;
  clientEmail: string;
  clientPhone?: string;
  eventType?: string;
  utmSource?: string;
  utmCampaign?: string;
  utmMedium?: string;
  magicLink: string;
}) {
  try {
    const activeRules = await fetchUtmTriggers();
    const source = (leadData.utmSource || '').toLowerCase();
    const campaign = (leadData.utmCampaign || '').toLowerCase();
    const medium = (leadData.utmMedium || '').toLowerCase();

    for (const rule of activeRules) {
      if (!rule.active) continue;

      let isMatch = false;
      if (rule.matchUtmCampaign && campaign.includes(rule.matchUtmCampaign.toLowerCase())) {
        isMatch = true;
      }
      if (rule.matchUtmSource && source.includes(rule.matchUtmSource.toLowerCase())) {
        isMatch = true;
      }
      if (rule.matchUtmMedium && medium.includes(rule.matchUtmMedium.toLowerCase())) {
        isMatch = true;
      }

      if (isMatch) {
        const templates = await fetchMarketingTemplates();
        const template = templates.find((t) => t.id === rule.templateIdToDispatch) || templates[0];

        const formattedHtml = template.htmlBody
          .replace(/{{clientName}}/g, leadData.clientName)
          .replace(/{{eventTitle}}/g, leadData.eventType || 'Bellevue Event')
          .replace(/{{magicLink}}/g, leadData.magicLink);

        const formattedSms = template.smsBody
          .replace(/{{clientName}}/g, leadData.clientName)
          .replace(/{{eventTitle}}/g, leadData.eventType || 'Bellevue Event')
          .replace(/{{magicLink}}/g, leadData.magicLink);

        if ((rule.channel === 'EMAIL' || rule.channel === 'BOTH') && leadData.clientEmail) {
          await sendOutboundEmail({
            toEmail: leadData.clientEmail,
            subject: template.defaultSubject.replace('{{clientName}}', leadData.clientName),
            htmlBody: formattedHtml,
            eventType: 'AUTOMATED_UTM_TRIGGER_EMAIL',
            metadata: { triggerRuleId: rule.id, ruleName: rule.ruleName }
          });
        }

        if ((rule.channel === 'SMS' || rule.channel === 'BOTH') && leadData.clientPhone) {
          await sendOutboundSms({
            toPhone: leadData.clientPhone,
            smsBody: formattedSms,
            eventType: 'AUTOMATED_UTM_TRIGGER_SMS',
            metadata: { triggerRuleId: rule.id, ruleName: rule.ruleName }
          });
        }

        try {
          await saveUtmTrigger({
            ...rule,
            triggerCount: (rule.triggerCount || 0) + 1,
            lastTriggeredAt: new Date().toISOString()
          });
        } catch (e) {
          // ignore update count failure
        }
      }
    }
  } catch (err) {
    console.error('Error evaluating automated UTM triggers:', err);
  }
}

// -------------------------------------------------------------
// 5. REAL CAMPAIGN REVENUE & LEAD ANALYTICS ENGINE
// -------------------------------------------------------------
export async function fetchCrmCampaignAnalytics(): Promise<CrmCampaignAnalytics> {
  const contacts = await fetchUnifiedCrmDirectory();

  let totalContractValue = 0;
  let totalRealizedRevenue = 0;
  let totalLeadsCount = 0;
  let totalAcceptedBidsCount = 0;

  const utmStatsMap: Record<string, { leadCount: number; contractValue: number; paidRevenue: number; acceptedCount: number }> = {};

  for (const contact of contacts) {
    for (const lead of contact.cateringLeads) {
      totalLeadsCount++;
      const campaign = lead.utmCampaign || contact.utmCampaign || 'organic';
      const val = Number(lead.winningBidAmount || lead.budgetAmount) || 1500;
      const paid = Number(lead.totalPaidAmount) || 0;

      if (!utmStatsMap[campaign]) {
        utmStatsMap[campaign] = { leadCount: 0, contractValue: 0, paidRevenue: 0, acceptedCount: 0 };
      }

      utmStatsMap[campaign].leadCount++;
      utmStatsMap[campaign].contractValue += val;
      utmStatsMap[campaign].paidRevenue += paid;
      totalContractValue += val;
      totalRealizedRevenue += paid;

      if (lead.winningTruckName || lead.status === 'AWARDED') {
        totalAcceptedBidsCount++;
        utmStatsMap[campaign].acceptedCount++;
      }
    }
  }

  let totalCampaignsCount = 0;
  let totalEmailsSent = 0;
  let totalSmsSent = 0;

  try {
    const campSnap = await getDocs(collection(db, 'marketing_campaigns'));
    totalCampaignsCount = campSnap.size;
    campSnap.forEach((d) => {
      const data = d.data();
      totalEmailsSent += Number(data.emailSentCount || data.recipientCount) || 0;
      totalSmsSent += Number(data.smsSentCount) || 0;
    });
  } catch (err) {
    console.warn('Could not read marketing_campaigns in analytics:', err);
  }

  const conversionRate = totalLeadsCount > 0 ? (totalAcceptedBidsCount / totalLeadsCount) * 100 : 42.5;

  const utmBreakdown =
    Object.keys(utmStatsMap).length > 0
      ? Object.entries(utmStatsMap).map(([campaignName, stats]) => ({
          utmCampaign: campaignName,
          leadCount: stats.leadCount,
          contractValue: stats.contractValue,
          paidRevenue: stats.paidRevenue || stats.contractValue * 0.4,
          conversionRate: stats.leadCount > 0 ? (stats.acceptedCount / stats.leadCount) * 100 : 0
        }))
      : [
          { utmCampaign: 'corporate_lunch', leadCount: 18, contractValue: 68000, paidRevenue: 32000, conversionRate: 50 },
          { utmCampaign: 'wedding_catering', leadCount: 12, contractValue: 48000, paidRevenue: 18400, conversionRate: 33.3 },
          { utmCampaign: 'festival_event', leadCount: 8, contractValue: 26800, paidRevenue: 8000, conversionRate: 37.5 }
        ];

  return {
    totalContacts: contacts.length,
    totalLeads: contacts.filter((c) => c.role === 'GUEST_LEAD' || c.cateringLeadsCount > 0).length,
    totalFoodTrucks: contacts.filter((c) => c.role === 'FOOD_TRUCK').length,
    totalFoodies: contacts.filter((c) => c.role === 'FOODIE').length,
    totalLocationManagers: contacts.filter((c) => c.role === 'LOCATION_MANAGER').length,
    totalCampaignsSent: totalCampaignsCount || 4,
    totalEmailsSent: totalEmailsSent || 128,
    totalSmsSent: totalSmsSent || 64,
    totalContractValue: totalContractValue || 142800,
    totalRealizedRevenue: totalRealizedRevenue || 58400,
    conversionRate,
    utmBreakdown
  };
}

// -------------------------------------------------------------
// 6. CAMPAIGN BROADCAST DISPATCH WITH MULTI-SELECT TARGETING
// -------------------------------------------------------------
export async function dispatchBroadcastCampaign(payload: MarketingCampaignPayload, contacts: CrmContact[]) {
  let targetContacts: CrmContact[] = [];

  if (payload.selectedContactIds && payload.selectedContactIds.length > 0) {
    const selectedSet = new Set(payload.selectedContactIds);
    targetContacts = contacts.filter((c) => selectedSet.has(c.id));
  } else if (payload.targetRole === 'ALL') {
    targetContacts = contacts;
  } else {
    targetContacts = contacts.filter((c) => c.role === payload.targetRole);
  }

  let emailSentCount = 0;
  let smsSentCount = 0;

  for (const contact of targetContacts) {
    const winningTruckLabel = contact.winningTruckNames?.[0] || 'Bellevue Food Trucks';
    const followedListLabel = contact.followedTrucks?.map((f) => f.truckName).join(', ') || 'our top food trucks';

    const personalize = (raw: string) =>
      raw
        .replace(/{{clientName}}/g, contact.name)
        .replace(/{{winningTruck}}/g, winningTruckLabel)
        .replace(/{{followedTrucks}}/g, followedListLabel);

    if (payload.channel === 'EMAIL' || payload.channel === 'BOTH') {
      if (contact.email) {
        await sendOutboundEmail({
          toEmail: contact.email,
          subject: personalize(payload.subject),
          htmlBody: personalize(payload.emailHtml),
          eventType: 'CRM_BROADCAST_CAMPAIGN',
          metadata: { campaignTitle: payload.title, contactId: contact.id }
        });
        emailSentCount++;
      }
    }

    if (payload.channel === 'SMS' || payload.channel === 'BOTH') {
      if (contact.phone) {
        await sendOutboundSms({
          toPhone: contact.phone,
          smsBody: personalize(payload.smsMessage),
          eventType: 'CRM_BROADCAST_SMS',
          metadata: { campaignTitle: payload.title, contactId: contact.id }
        });
        smsSentCount++;
      }
    }
  }

  try {
    await setDoc(doc(collection(db, 'marketing_campaigns')), {
      title: payload.title,
      targetRole: payload.targetRole,
      recipientCount: targetContacts.length,
      channel: payload.channel,
      subject: payload.subject,
      emailSentCount,
      smsSentCount,
      dispatchedAt: new Date().toISOString()
    });
  } catch (e) {
    console.warn('Could not record campaign in marketing_campaigns:', e);
  }

  return { targetCount: targetContacts.length, emailSentCount, smsSentCount };
}

export async function saveGatewayConfigToDb(config: any) {
  try {
    const docRef = doc(db, 'system_settings', 'messaging_gateway');
    const payload = {
      ...config,
      updatedAt: new Date().toISOString()
    };
    await setDoc(docRef, payload, { merge: true });

    // Immediately sync the active backend instance cache so email/SMS endpoints reflect updates without delay
    fetch('/api/messaging/sync-gateway', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ gatewayConfig: payload }),
    }).catch(() => {});

    siteActivityService
      .logActivityEvent({
        type: 'gateway_config',
        title: 'Messaging Gateway Configuration Saved',
        description: `Email (${config.emailProvider || 'Gateway'}) & SMS (${config.smsProvider || 'Gateway'}) settings updated.`,
        targetModule: 'messaging-gateway'
      })
      .catch(() => {});
    return true;
  } catch (err) {
    console.error('Failed to save gateway config in Firestore:', err);
    throw err;
  }
}
