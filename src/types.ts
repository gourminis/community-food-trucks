import { Timestamp } from 'firebase/firestore';

export type UserRole = 'super_admin' | 'location_admin' | 'truck_owner' | 'foodie';

export interface OwnerSquareLocation {
  id: string;
  name: string;
  address?: string;
  isDefault?: boolean;
  status?: 'active' | 'inactive';
  createdAt?: string;
}

export interface OwnerSquareConfig {
  accessToken?: string;
  environment: 'sandbox' | 'production';
  locationId?: string;
  locationName?: string;
  merchantId?: string;
  webhookSignatureKey?: string;
  isConfigured: boolean;
  maskedToken?: string;
  connectedAt?: string;
  accountEmail?: string;
  nickname?: string;
  locations?: OwnerSquareLocation[];
  autoSyncInvoices?: boolean;
}

export interface FoodiePreferences {
  dietaryRestrictions?: string[];
  favoriteCuisines?: string[];
  neighborhood?: string;
  customNeighborhoods?: string[];
  bio?: string;
  avatarPreset?: string;
  pricePreference?: '$' | '$$' | '$$$';
  emailNotifications?: {
    arrivalAlerts?: boolean;
    cateringUpdates?: boolean;
    weeklyScheduleDigest?: boolean;
    promotionsAndDiscounts?: boolean;
    neighborhoodLunchPulse?: boolean;
    smsDispatchAlerts?: boolean;
    pushNotifications?: boolean;
  };
  privacySettings?: {
    showFullNameOnReviews?: boolean;
    allowDirectMessages?: boolean;
    profileVisibility?: 'public' | 'private';
    showXPOnLeaderboard?: boolean;
    hideActivityFromPublic?: boolean;
  };
  lastGpsLocation?: {
    lat: number;
    lng: number;
    label?: string;
    source?: 'gps_search' | 'address_search' | 'foodie_profile' | 'qr_device_gps';
    updatedAt?: string;
  };
}

export type UserAccountStatus = 'active' | 'suspended' | 'pending' | 'removed';

export interface UserProfile {
  uid: string;
  email: string;
  name: string;
  firstName?: string;
  lastName?: string;
  phone?: string;
  photoURL?: string;
  role: UserRole;
  status?: UserAccountStatus;
  isSuspended?: boolean;
  suspensionReason?: string;
  suspendedAt?: string;
  suspendedBy?: string;
  adminNotes?: string;
  isAdmin?: boolean; // Legacy fallback
  isPro?: boolean; // PRO Membership subscription status in Firestore
  isProMember?: boolean; // PRO Membership flag alias
  assignedLocations?: string[]; // Regional hubs/location IDs assigned to location admin
  squareConfig?: OwnerSquareConfig;
  foodiePreferences?: FoodiePreferences;
  lastLoginAt?: string;
  authMethod?: string;
  registrationSources?: string[];
  needsMasterSync?: boolean;
  createdAt: Timestamp;
  updatedAt: Timestamp;
}

export interface LoginHistoryEntry {
  id: string;
  uid: string;
  email: string;
  name?: string;
  role: UserRole;
  authMethod: 'google' | 'email_password' | 'apple' | 'session_refresh' | 'anonymous';
  status: 'success' | 'failed' | 'stale_purged' | 'incognito_purged';
  ip?: string;
  userAgent?: string;
  browser?: string;
  os?: string;
  isIncognito?: boolean;
  timestamp: Timestamp | any;
  metadata?: Record<string, any>;
}

export type Owner = UserProfile;

export interface SocialPublishingConfig {
  autoPublishEnabled?: boolean;
  publishTime?: string; // e.g. "09:00"
  xUsername?: string;
  instagramUsername?: string;
  webhookUrl?: string; // Optional Zapier / Make / Buffer automation webhook
  defaultTags?: string[];
  includeDirectionsLink?: boolean;
  includeMenuHighlight?: boolean;
  preferredTone?: 'enthusiastic' | 'concise' | 'urgent' | 'foodie';
}

export type SocialPlatform = 'x_twitter' | 'instagram' | 'both';

export interface SocialPostLog {
  id: string;
  truckId: string;
  scheduleId?: string;
  platform: SocialPlatform;
  content: string;
  status: 'published' | 'intent_opened' | 'copied' | 'scheduled';
  createdAt: Timestamp;
}

export interface TruckGalleryAsset {
  id: string;
  url: string;
  name: string;
  source: 'profile_photo' | 'menu_dish' | 'user_upload' | 'preset';
  uploadedAt: string;
}

export interface TruckSocialLinks {
  twitter?: string; // X / Twitter
  facebook?: string;
  yelp?: string;
  googleReviews?: string;
  instagram?: string;
  website?: string;
  linkedin?: string;
  tiktok?: string;
}

export type TruckMediaCategory = 'food_closeup' | 'truck_exterior' | 'catering_setup' | 'menu_dish';

export interface TruckMediaAsset {
  id: string;
  url: string;
  title: string;
  category: TruckMediaCategory;
  caption?: string;
  uploadedAt: string;
  isCover?: boolean;
}

export interface TruckPromoCode {
  id: string;
  code: string;
  headline: string;
  eyebrow?: string;
  finePrint?: string;
  discountType: 'percent' | 'fixed' | 'free_item';
  discountValue?: number;
  expiresAt?: string;
  active: boolean;
  showOnBanner?: boolean;
  createdAt?: string;
}

export interface Truck {
  id: string;
  name: string;
  description: string;
  cuisine: string;
  tags?: string[];
  priceCategory?: string;
  phone?: string;
  email?: string;
  website?: string;
  instagram?: string;
  twitter?: string;
  socialLinks?: TruckSocialLinks;
  mediaVault?: TruckMediaAsset[];
  taxJurisdictionCode?: string;
  taxJurisdictionName?: string;
  squareLocationId?: string;
  squareLocationName?: string;
  socialPublishingConfig?: SocialPublishingConfig;
  logo?: string;
  profileImage?: string;
  truckPhoto?: string;
  foodPhotos?: string[];
  galleryImages?: (string | TruckGalleryAsset)[];
  menuPhoto?: string;
  promoGraphic?: string;
  promoBannerText?: string;
  promotionalBadge?: string;
  specialOffersEnabled?: boolean;
  promoCodes?: TruckPromoCode[];
  rating?: number;
  reviewCount?: number;
  googlePlaceId?: string;
  googleRating?: number;
  googleReviewCount?: number;
  googleReviewsUrl?: string;
  yelpBusinessId?: string;
  yelpRating?: number;
  yelpReviewCount?: number;
  yelpUrl?: string;
  lastReviewSync?: string;
  syncAutoImportEnabled?: boolean;
  cateringPresetConfig?: {
    extrasPresets?: ManualQuoteExtra[];
    feeDiscountPresets?: QuoteAdjuster[];
  };
  homeBaseConfig?: TruckHomeBaseConfig;
  homeBaseAddress?: string;
  homeBaseCity?: string;
  homeBaseState?: string;
  homeBaseZip?: string;
  homeBaseLat?: number;
  homeBaseLng?: number;
  image?: string; // Legacy fallback
  socialMedia?: string; // Legacy fallback
  reviewWidgetId?: string;
  googleWidgetId?: string;
  yelpWidgetId?: string;
  showGoogleWidgetOnProfile?: boolean;
  showYelpWidgetOnProfile?: boolean;
  isGhost?: boolean;
  verificationStatus?: 'unverified' | 'claim_pending' | 'verified';
  ghostSource?: 'manual' | 'spreadsheet_import' | 'google_sheet' | 'city_seed';
  city?: string;
  state?: string;
  claimedAt?: string;
  claimedByUid?: string;
  claimedByEmail?: string;
  ownerId: string;
  createdAt: Timestamp;
  updatedAt: Timestamp;
}

export type LocationStatus = 'active' | 'maintenance' | 'closed';

export interface LocationSiteContact {
  id: string;
  name: string;
  role: string;
  phone: string;
}

export interface SponsoredPerk {
  id: string;
  campaignName: string;
  discountType: 'percentage' | 'flat' | 'perk';
  discountValue: number; // e.g. 10 (10%), 2 ($2.00 off), 0 for perk
  redemptionTerms: string; // e.g. 'Show corporate employee badge at register'
  isActive: boolean;
  createdAt?: string;
}

export interface LocationAmenities {
  has50AmpPower?: boolean;
  has30AmpPower?: boolean;
  hasPublicRestroom?: boolean;
  hasPrivateRestroom?: boolean;
  gateAccessCode?: string;
  bathroomLocation?: string;
  staffParkingCount?: number;
  staffParkingLat?: number;
  staffParkingLng?: number;
  staffParkingInstructions?: string;
  staffParkingPhotoUrl?: string;
  staffContactOverrideName?: string;
  sponsoredDiscountTerms?: string;
  sponsoredPerks?: SponsoredPerk[];
}

export interface ParkingLocationBoundingBox {
  north: number;
  south: number;
  east: number;
  west: number;
}

export interface ParkingLocationConfig {
  spotNumber: number; // e.g. 1, 2, 3...
  name?: string; // e.g. "Parking Location 1"
  latitude: number;
  longitude: number;
  boxBounds?: ParkingLocationBoundingBox;
  photoUrl?: string; // Diagram or ground photo stored in Firebase Storage
  parkingInstructions?: string; // Specific instructions for this parking location
  spotLengthFeet?: number;
  spotWidthFeet?: number;
  updatedAt?: string;
}

export interface LocationCmsText {
  dashboardTitle?: string;
  propertyConfigTab?: string;
  restroomsAndBadges?: string;
  staffParkingInstructions?: string;
  perksTab?: string;
}

export interface LocationShift {
  id: string;
  name: string; // e.g. "Lunch Shift", "Dinner Shift", "Breakfast Shift"
  timeSlotKey: 'lunch' | 'dinner' | 'full_day' | 'breakfast' | 'late_night' | 'custom' | string;
  startTime: string; // e.g. "11:00"
  endTime: string; // e.g. "14:30"
  daysOfWeek: number[]; // 0 = Sun, 1 = Mon, 2 = Tue, 3 = Wed, 4 = Thu, 5 = Fri, 6 = Sat
  fee?: number; // Optional custom shift fee
  maxSpots?: number; // Optional override for spot capacity for this shift
  notes?: string;
  timeZone?: string; // IANA timezone identifier, e.g. "America/Los_Angeles"
  isActive?: boolean;
}

export type ShiftPatternType = 'daily' | 'weekly' | 'custom';

export interface ShiftSchedule {
  id: string;
  locationId: string;
  stallNumber: number; // 1-indexed designated parking spot / stall at the location
  shiftName: string; // e.g. "Lunch Shift", "Evening Service", "Weekend Market"
  pattern: ShiftPatternType;
  date: string; // YYYY-MM-DD
  startTime: string; // HH:MM 24hr format
  endTime: string; // HH:MM 24hr format
  timeZone?: string; // IANA timezone identifier, e.g. "America/Los_Angeles"
  timeSlotKey?: string; // 'lunch' | 'dinner' | 'full_day' | 'breakfast' | 'late_night' | 'custom'
  daysOfWeek?: number[]; // 0 = Sun, 1 = Mon, ... 6 = Sat
  dailyFee?: number;
  baseDailyFee?: number;
  pricingMode?: 'dynamic' | 'fixed_override';
  pricingBreakdown?: string[];
  depositRequired?: number;
  peakHourSurgePercent?: number;
  chargeTrigger?: string;
  status: 'available' | 'booked' | 'blocked' | 'inactive';
  isAvailable: boolean;
  notes?: string;
  createdBy?: string;
  createdAt: any;
  updatedAt: any;
}

export interface Location {
  id: string;
  name: string;
  address: string;
  zone?: string; // E.g., 'Downtown Bellevue', 'Spring District', 'BelRed Arts District', 'Factoria'
  latitude?: number;
  longitude?: number;
  maxTruckCapacity?: number; // How many food truck parking spots are available to book
  totalSpots?: number; // Helper alias for maxTruckCapacity
  dailyFee?: number; // Standard daily spot fee
  parkingInstructions?: string; // Text-based parking instructions
  parkingDiagramUrl?: string; // General or primary parking diagram image URL
  parkingLocations?: Record<string, ParkingLocationConfig> | ParkingLocationConfig[];
  parkingLocationConfigs?: ParkingLocationConfig[];
  availableShifts?: LocationShift[]; // Structured list of shifts configured for this location
  contactName?: string; // On-site contact name
  contactPhone?: string; // On-site contact cell phone number
  has50AmpPower?: boolean; // 50 Amp Power amenity
  has30AmpPower?: boolean; // 30 Amp Power amenity
  hasPublicRestroom?: boolean; // Public Restroom Access
  hasPrivateRestroom?: boolean; // Private Restroom Access
  gateAccessCode?: string; // Gate or lockbox entry code for operators
  bathroomLocation?: string; // Detailed instructions/directions to restrooms
  staffParkingCount?: number; // Number of reserved support/staff parking stalls
  staffParkingLat?: number; // Off-site or secondary staff parking latitude
  staffParkingLng?: number; // Off-site or secondary staff parking longitude
  staffParkingInstructions?: string; // Specific instructions for staff parking
  staffParkingPhotoUrl?: string; // Direct photo/diagram URL of staff garage entrance
  staffContactOverrideName?: string; // Optional override contact name for staff parking
  siteContacts?: LocationSiteContact[]; // Multi-contact directory for location
  sponsoredDiscountTerms?: string; // Custom sponsored discount/coupon terms for host property
  sponsoredPerks?: SponsoredPerk[]; // Active promotional discount and coupon campaigns
  managerUserId?: string; // Bound User Account ID of the property manager (Primary Manager)
  managerEmail?: string; // Email of the linked manager
  primaryManagerUid?: string; // Explicit primary location manager UID
  coManagerUserIds?: string[]; // Array of assigned assistant/co-manager user UIDs
  amenities?: LocationAmenities;
  operatingHours?: string; // E.g., '10:30 AM - 3:00 PM'
  timeZone?: string; // IANA timezone identifier for this venue, e.g. "America/Los_Angeles"
  complianceNotes?: string; // Site compliance: Health permits, fire clearances, waste disposal
  cmsText?: LocationCmsText; // Dynamic customizable layout strings
  status?: LocationStatus;
  isArchived?: boolean; // True when property has been archived (soft-deleted)
  archivedAt?: string; // ISO timestamp of archival
  taxRatePct?: number; // Verified destination WA combined tax rate percentage (e.g. 10.4, 10.5)
  taxLocationCode?: string; // WA DOR 4-digit municipal location code (e.g. 1715, 2741, 1724)
  taxJurisdictionName?: string; // Verified municipal jurisdiction label (e.g. "Kent (Incorporated)")
  taxVerifiedAt?: string; // ISO timestamp of CASS + WA DOR verification
  taxVerifiedBy?: string; // Verification authority (e.g. "CASS_WA_DOR_LIVE_SYNC")
  streetLine?: string; // Normalized delivery line
  city?: string; // Normalized municipal city
  state?: string; // State code (WA)
  zipCode?: string; // 5-digit postal code
  plus4?: string; // 4-digit CASS sector code
  assignedAdminEmail?: string;
  assignedAdminUid?: string;
  banner_url?: string; // Cover photo banner URL stored in Storage or Unsplash
  image?: string; // Legacy fallback image URL
  isGhost?: boolean;
  verificationStatus?: 'unverified' | 'claim_pending' | 'verified';
  ghostSource?: 'manual' | 'spreadsheet_import' | 'google_sheet' | 'city_seed';
  publicCalendarEmbedUrl?: string;
  externalScheduleUrl?: string;
  icalFeedUrl?: string;
  lastIcalSyncAt?: string;
  claimedAt?: string;
  claimedByUid?: string;
  claimedByEmail?: string;
  createdAt: Timestamp;
  updatedAt: Timestamp;
}

export interface HostLocationApplication {
  id: string;
  propertyName: string;
  contactName: string;
  contactEmail: string;
  contactPhone: string;
  streetAddress: string;
  city: string;
  state: string;
  zipCode: string;
  latitude: number;
  longitude: number;
  maxTruckCapacity: number;
  operatingHours: string;
  has50AmpPower: boolean;
  has30AmpPower: boolean;
  hasPublicRestroom: boolean;
  parkingInstructions?: string;
  notes?: string;
  applicantUid?: string;
  status: 'pending' | 'approved' | 'declined';
  reviewNotes?: string;
  reviewedBy?: string;
  reviewedAt?: string;
  approvedLocationId?: string;
  createdAt: any;
  updatedAt: any;
}

export interface LocationManagerInvite {
  id: string;
  code: string;
  locationId: string;
  locationName: string;
  invitedByUid: string;
  invitedByEmail: string;
  subManagerEmail?: string;
  status: 'active' | 'redeemed' | 'revoked';
  redeemedByUid?: string;
  redeemedByEmail?: string;
  redeemedAt?: string;
  createdAt: any;
  expiresAt?: string;
}

export interface MenuItem {
  id: string;
  truckId: string;
  name: string;
  description: string;
  price: number;
  photo?: string;
  image?: string;
  category: string;
  isAvailable: boolean;
  createdAt: Timestamp;
  updatedAt: Timestamp;
}

export interface Schedule {
  id: string;
  truckId: string;
  locationId: string;
  date: string; // YYYY-MM-DD
  startTime: string; // HH:MM
  endTime: string; // HH:MM
  timeZone?: string; // IANA timezone identifier, e.g. "America/Los_Angeles"
  ownerId: string;
  spotNumber?: number; // 1-indexed parking spot at the location (e.g. Spot 1, Spot 2)
  targetTimeSlot?: string; // 'lunch' | 'dinner' | 'full_day'
  notes?: string;
  eventName?: string;
  contactName?: string;
  contactEmail?: string;
  contactPhone?: string;
  status?: 'confirmed' | 'pending' | 'pending_approval' | 'completed' | 'rejected' | 'cancelled';
  rejectionReason?: string;
  complianceVerified?: boolean;
  reminderSent24h?: boolean;
  reminderSentAt?: any;
  feeAmount?: number;
  dailyFee?: number;
  baseDailyFee?: number;
  pricingMode?: 'dynamic' | 'fixed_override';
  pricingBreakdown?: string[];
  superAdminOverrideConfirmed?: boolean;
  isGhostShift?: boolean;
  createdAt: Timestamp;
  updatedAt: Timestamp;
}

// ================= EVENT-DRIVEN BOOKING REQUEST MODEL =================

export type BookingRequestStatus = 'pending' | 'approved' | 'rejected' | 'cancelled';

export interface AdditionalTimeSlot {
  id: string;
  label: string;
  startTime: string;
  endTime: string;
}

export interface BookingRequest {
  id: string; // auto-generated
  truckId: string;
  truckName: string;
  locationId: string;
  targetDate: string; // YYYY-MM-DD
  targetTimeSlot: string; // e.g., "lunch", "dinner", "11:00-14:00", "10:30-14:30"
  timeZone?: string; // IANA timezone identifier, e.g. "America/Los_Angeles"
  status: BookingRequestStatus; // default: 'pending'
  parkingLocationNumber: number | null; // default: null
  ownerId?: string;
  notes?: string;
  rejectionReason?: string;
  reviewedBy?: string;
  reviewedAt?: Timestamp;
  createdAt: Timestamp;
  updatedAt?: Timestamp;
  // Layered RFP Questionnaire & Bidding Network Properties
  requestType?: 'spot_booking' | 'rfp_catering_inquiry';
  eventDesignation?: 'PRIVATE_CATERING' | 'PUBLIC_EVENT';
  eventType?: string;
  serviceStartTime?: string;
  serviceEndTime?: string;
  additionalTimeSlots?: AdditionalTimeSlot[];
  eventAddress?: string;
  venueStreet?: string;
  venueSuite?: string;
  venueCity?: string;
  venueState?: string;
  venueZip?: string;
  venueLat?: number;
  venueLng?: number;
  taxRatePct?: number;
  taxJurisdictionName?: string;
  taxJurisdictionCode?: string;
  stateTaxRatePct?: number;
  localTaxRatePct?: number;
  clientUserId?: string;
  headcount?: number;
  budgetType?: BudgetType;
  budgetAmount?: number;
  calculatedTotalBudget?: number;
  calculatedPerPersonRate?: number;
  dietaryPreferences?: string[];
  parkingDetails?: string;
  loadInInstructions?: string;
  speedOfService?: string;
  acceleratedThroughput?: boolean;
  specialRequests?: string;
  customEventDescription?: string;
  organizerName?: string;
  organizerEmail?: string;
  organizerPhone?: string;
  organizationName?: string;
  clientAccessToken?: string;
  cateringRequestId?: string;
  utmAttribution?: Record<string, any>;
}

export type CreateBookingRequestDTO = {
  truckId: string;
  truckName: string;
  locationId: string;
  targetDate: string;
  targetTimeSlot: string;
  status?: BookingRequestStatus;
  parkingLocationNumber?: number | null;
  ownerId?: string;
  notes?: string;
};

export type CreateRfpBookingRequestDTO = {
  eventDesignation: 'PRIVATE_CATERING' | 'PUBLIC_EVENT';
  eventType: string;
  customEventDescription?: string;
  targetDate: string;
  serviceStartTime: string;
  serviceEndTime: string;
  additionalTimeSlots?: AdditionalTimeSlot[];
  eventAddress: string;
  venueStreet?: string;
  venueSuite?: string;
  venueCity?: string;
  venueState?: string;
  venueZip?: string;
  venueLat?: number;
  venueLng?: number;
  taxRatePct?: number;
  taxJurisdictionName?: string;
  taxJurisdictionCode?: string;
  stateTaxRatePct?: number;
  localTaxRatePct?: number;
  clientUserId?: string;
  headcount: number;
  budgetType: BudgetType;
  budgetAmount: number;
  calculatedTotalBudget?: number;
  calculatedPerPersonRate?: number;
  dietaryPreferences: string[];
  parkingDetails: string;
  loadInInstructions: string;
  speedOfService: string;
  acceleratedThroughput?: boolean;
  specialRequests: string;
  organizerName: string;
  organizerEmail: string;
  organizerPhone: string;
  organizationName?: string;
  clientAccessToken?: string;
  utmAttribution?: Record<string, any>;
};

export interface TruckSubscription {
  id: string;
  truckId: string;
  truckName: string;
  email: string;
  userId?: string;
  active: boolean;
  notifyOnLocationUpdate: boolean;
  createdAt: Timestamp;
  updatedAt: Timestamp;
}

export interface EmailNotification {
  id: string;
  truckId: string;
  truckName: string;
  recipientEmail: string;
  subject: string;
  htmlBody: string;
  textBody: string;
  locationName: string;
  locationAddress?: string;
  date: string;
  startTime?: string;
  endTime?: string;
  triggerType?: string;
  status?: 'sent' | 'pending' | 'failed';
  sentAt: Timestamp;
  createdAt: Timestamp;
}

export interface FoodieNote {

  id: string;
  truckId: string;
  email: string;
  userId?: string;
  notes: string;
  dietaryTags?: string[];
  vipTag?: string; // e.g. "VIP", "Regular", "Office Coordinator", "Frequent Catering"
  favoriteDish?: string;
  updatedAt: any;
}

export interface MarketingCampaign {
  id: string;
  truckId: string;
  truckName: string;
  campaignType: 'exclusive_discount' | 'special_event' | 'loyalty_vip' | 'custom_message';
  subject: string;
  headline: string;
  messageBody: string;
  promoCode?: string;
  discountPercentage?: number;
  discountAmount?: number;
  targetAudience: 'all_followers' | 'selected_foodies' | 'vip_diners' | 'catering_leads';
  recipientCount: number;
  recipientEmails: string[];
  expiresAt?: string;
  locationId?: string;
  locationName?: string;
  status: 'draft' | 'dispatched' | 'scheduled';
  createdAt: any;
  updatedAt: any;
}

export interface FoodieFollowerDetail {
  id: string;
  email: string;
  userId?: string;
  displayName: string;
  phone?: string;
  photoUrl?: string;
  subscribedAt: any;
  notifyOnLocationUpdate: boolean;
  active: boolean;
  isFavorite: boolean;
  reviewsCount: number;
  averageRatingGiven?: number;
  cateringOrdersCount: number;
  lifetimeSpendAmount: number;
  engagementTier: 'vip_diner' | 'frequent_buyer' | 'loyal_follower' | 'new_subscriber';
  dietaryPreferences?: string[];
  favoriteDish?: string;
  privateOwnerNotes?: string;
  vipCustomTag?: string;
  lastInteractionDate?: string;
}

// ================= SITE COMPLIANCE & SAFETY STANDARDS =================


export type AuditItemStatus = 'pass' | 'warning' | 'fail' | 'not_applicable';

export interface AuditCheckItem {
  id: string;
  label: string;
  category: 'health' | 'fire' | 'environmental' | 'electrical';
  status: AuditItemStatus;
  notes?: string;
}

export interface ComplianceAuditLog {
  id: string;
  date: string; // YYYY-MM-DD
  time: string; // HH:MM
  locationId: string;
  locationName: string;
  truckId: string;
  truckName: string;
  spotNumber?: number;
  inspectorName: string;
  overallResult: 'passed' | 'conditional_pass' | 'failed';
  checklist: AuditCheckItem[];
  handwashTempF?: number;
  coldHoldingTempF?: number;
  decibelReadingDBA?: number;
  fireExtinguisherTagDate?: string;
  generalNotes?: string;
  createdAt: string;
}

export interface TruckPermitRecord {
  truckId: string;
  truckName: string;
  kingCountyPermitNo?: string;
  kingCountyExpiry?: string; // YYYY-MM-DD
  bellevueFirePermitNo?: string;
  bellevueFireExpiry?: string; // YYYY-MM-DD
  waLiInsigniaNo?: string;
  insuranceCarrier?: string;
  insurancePolicyNo?: string;
  insuranceExpiry?: string; // YYYY-MM-DD
  insuranceMinLiabilityCoverage?: number; // e.g., 1000000 ($1M)
  commissaryKitchenName?: string;
  commissaryAddress?: string;
  isCompliant: boolean;
  updatedAt: string;
}

export type IncidentSeverity = 'low_warning' | 'medium_notice' | 'high_suspension';
export type IncidentStatus = 'open' | 'investigating' | 'remediated' | 'closed';

export interface SiteIncidentReport {
  id: string;
  locationId: string;
  locationName: string;
  truckId?: string;
  truckName?: string;
  date: string; // YYYY-MM-DD
  time: string; // HH:MM
  category: 'noise_violation' | 'grease_spill' | 'unauthorized_generator' | 'late_departure' | 'fire_lane_obstruction' | 'unauthorized_spot' | 'health_violation' | 'other';
  title: string;
  description: string;
  severity: IncidentSeverity;
  status: IncidentStatus;
  reportedBy: string;
  remediationAction?: string;
  resolvedAt?: string;
  createdAt: string;
}

export interface LocationComplianceRules {
  locationId: string;
  maxDecibelDBA: number; // e.g. 60 dBA
  powerMandate: 'shore_power_only' | 'inverter_generator_allowed' | 'standard_generator_allowed';
  ingressDeadlineMinutes: number; // e.g. 30 mins before shift
  curfewTime: string; // e.g. "20:30"
  greaseDisposalAllowedOnSite: boolean;
  graywaterDisposalAllowedOnSite: boolean;
  requiresClassKExtinguisher: boolean;
  requiresGreaseMat: boolean;
  requiresWheelChocks: boolean;
  emergencyContactName: string;
  emergencyContactPhone: string;
  specialInstructions?: string;
}

export interface LocationOrdinance {
  id: string;
  locationId?: string | null; // null for regional blanket rule
  locationName?: string;
  region?: string;
  title: string;
  description: string;
  penaltyFee: number;
  isActive: boolean;
  category?: 'noise' | 'fire_safety' | 'waste_grease' | 'power_generators' | 'parking_ingress' | 'health_sanitation' | 'general';
  lastUpdated: string; // ISO 8601
}

export type ComplianceDocType = 'food_permit' | 'fire_permit' | 'insurance';
export type DocumentStatus = 'active' | 'expiring_soon' | 'expired';

export interface TruckComplianceDocument {
  id: string;
  truckId: string;
  documentType: ComplianceDocType;
  documentNumber?: string;
  fileUrl: string;
  fileName: string;
  fileSize?: string;
  uploadDate: string; // ISO 8601
  expirationDate: string; // YYYY-MM-DD
  status: DocumentStatus; // Computed or stored
  daysUntilExpiration?: number;
  notes?: string;
}

export type CateringRequestStatus = 
  | 'PENDING' 
  | 'DISPATCHED' 
  | 'BIDDING'
  | 'BIDDING_OPEN' 
  | 'AWARDED' 
  | 'CLOSED' 
  | 'CANCELLED' 
  | 'cancellation_pending' 
  | 'cancellation_request'
  | 'cancellation_requested'
  | 'cancelled' 
  | 'cancelled_with_fee'
  | 'active';
export type BudgetType = 'PER_PERSON' | 'TOTAL' | 'NO_BUDGET';
export type BidStatus = 'DRAFT' | 'SUBMITTED' | 'SELECTED' | 'ACCEPTED' | 'AWARDED' | 'Accepted' | 'Awarded' | 'REJECTED' | 'WITHDRAWN';

export interface CateringLineItem {
  title: string;
  price: number | string;
  quantity?: number;
  unitPrice?: number | string;
  totalPrice?: number;
  unitLabel?: string;
  isUpgrade?: boolean;
  description?: string;
  category?: 'entree' | 'side' | 'drink' | 'dessert' | 'service' | 'upgrade';
}

export interface TieredPricingTier {
  minHeadcount: number;
  maxHeadcount?: number;
  pricePerPerson: number | string;
}

export interface AddOnItem {
  id: string;
  name: string;
  display_name?: string;
  pricePerUnit: number | string;
  unit_price?: number | string;
  price?: number | string;
  unitLabel: string; // e.g., 'per person', 'per item', 'flat fee'
  calculation_type?: 'per_guest' | 'flat_fee';
  unit?: 'per_guest' | 'flat_fee' | string;
  category?: 'Drink' | 'Side' | 'Dessert' | 'Service' | 'Equipment' | 'Sides' | 'Drinks' | 'Desserts' | 'Custom';
  description?: string;
  isDefaultIncluded?: boolean;
  inclusionMode?: 'INCLUDED' | 'OPTIONAL_UPSELL';
  clientSelected?: boolean;
}

export interface QuotePackageOption {
  id: string;
  packageId?: string;
  tierName: string; // e.g., "Silver Tier - Classic Taco Bar" (Customizable by truck)
  packageName: string;
  description?: string;
  basePricePerPerson: number;
  minHeadcount?: number;
  minimumGuaranteeAmount?: number;
  depositHoldAmount?: number;
  guaranteeRefundPolicy?: string;
  lineItems: CateringLineItem[];
  optionalAddOns?: AddOnItem[];
  isRecommended?: boolean;
}

export interface MediaAsset {
  id: string;
  type: 'IMAGE' | 'PDF_MENU';
  url: string;
  fileName: string;
  uploadedAt: string;
}

export interface CateringMenuPackage {
  id: string;
  truckId: string;
  packageName: string;
  packageType?: 'PRIVATE_CATERING' | 'PUBLIC_EVENT';
  category?: string;
  description?: string;
  basePricePerPerson: number;
  minimumGuaranteeAmount?: number;
  depositHoldAmount?: number;
  guaranteeRefundPolicy?: string;
  tieredPricing?: TieredPricingTier[];
  minimumHeadcount: number;
  estimatedServingRatePerHour: number;
  depositPercentage: number;
  dietaryFlags: string[];
  dietaryAccommodations?: string[]; // e.g., ['Nut-Free', 'Halal', 'Kosher', 'Gluten-Free', 'Vegetarian', 'Vegan', 'Dairy-Free']
  optionalAddOns?: AddOnItem[];
  addon_items?: AddOnItem[] | {
    sides?: AddOnItem[];
    drinks?: AddOnItem[];
    desserts?: AddOnItem[];
    equipment?: AddOnItem[];
  };
  mediaAttachments?: MediaAsset[];
  lineItems: CateringLineItem[];
  isActive: boolean;
  isArchived?: boolean;
  deletedAt?: string | null;
  createdAt: any;
  updatedAt: any;
}

export type ChangeOrderStatus = 'PENDING_CLIENT_APPROVAL' | 'CLIENT_APPROVED' | 'CLIENT_REJECTED' | 'WITHDRAWN_BY_VENDOR';

export type ChangeOrderReasonCode = 
  | 'HEADCOUNT_ADJUSTMENT' 
  | 'LOGISTICS_GENERATOR_FEE' 
  | 'MENU_UPGRADE_ADDON' 
  | 'DIETARY_SUBSTITUTION' 
  | 'EXTENDED_SERVICE_HOURS' 
  | 'VENUE_SURCHARGE' 
  | 'OTHER';

export interface LineItemDelta {
  action: 'ADD' | 'REMOVE' | 'MODIFY';
  title: string;
  category?: 'entree' | 'side' | 'drink' | 'dessert' | 'service';
  unitPriceDelta: number;
  quantity: number;
  totalDelta: number;
  reason?: string;
}

export interface CateringChangeOrder {
  id: string;
  changeOrderNumber: string;
  bidId: string;
  requestId: string;
  truckId: string;
  truckName: string;
  originalContractTotal: number;
  deltaAmount: number;
  adjustedContractTotal: number;
  lineItemDeltas: LineItemDelta[];
  reasonCode: ChangeOrderReasonCode;
  explanationNotes: string;
  status: ChangeOrderStatus;
  vendorSubmittedAt: any;
  clientReviewedAt?: any;
  clientReviewNotes?: string;
  clientReviewerEmail?: string;
  createdAt: any;
  updatedAt: any;
}

export interface InvoiceCustomizerConfig {
  id?: string;
  truckId: string;
  theme: {
    primaryColor: string; // e.g. #0F172A
    accentColor: string; // e.g. #F59E0B
    backgroundColor?: string; // e.g. #FFFFFF or #F8FAFC
    fontFamily: 'sans' | 'serif' | 'mono';
    headerStyle: 'modern_split' | 'classic_formal' | 'minimalist' | 'gradient_banner';
    watermarkText?: string;
    showWatermark?: boolean;
  };
  branding: {
    showLogo: boolean;
    logoUrl?: string;
    logoPosition: 'LEFT' | 'RIGHT' | 'CENTER' | 'BANNER';
    logoHeight?: number; // 40 to 120 px
    logoShape?: 'square' | 'rounded' | 'circle' | 'badge';
    displayCollectiveBadge: boolean;
    tagline?: string;
    contactPhone?: string;
    contactEmail?: string;
    website?: string;
    jurisdictionNote?: string;
  };
  layout: {
    showItemDescriptions: boolean;
    showCategoryTags: boolean;
    showServingSpeedGuarantee: boolean;
    showDepositMilestoneBox: boolean;
    showQrPaymentBadge?: boolean;
    qrPaymentNote?: string;
    customFooterNote?: string;
    tableHeaderStyle?: 'filled' | 'tinted' | 'underlined' | 'minimal';
  };
  paymentTerms: {
    depositPercentage: number;
    collect100PercentUpfront?: boolean;
    depositDueDaysBefore: number;
    acceptedPaymentMethods: string[];
    cancellationPolicy: string;
    depositTermsAndConditions?: string;
    paymentInstructions?: string;
  };
  updatedAt: any;
}

export type CateringInvoiceStatus = 'draft' | 'sent' | 'paid' | 'ISSUED' | 'PENDING_PAYMENT' | 'DEPOSIT_PAID' | 'PAID_IN_FULL' | 'VOID';

export interface TaxJurisdictionResult {
  address: string;
  state: string;
  city: string;
  county: string;
  zip?: string;
  combinedRatePct: number;
  stateRatePct: number;
  countyRatePct: number;
  cityRatePct: number;
  jurisdictionName: string;
  taxCode: string;
  estimatedTax?: number;
  source: 'taxjar' | 'avatax' | 'wa_dor_live' | 'wa_dor_table' | 'wa_dor_gis' | 'manual_override';
  resolvedAt: string;
}

export interface ERPSyncStatus {
  platform: 'square' | 'quickbooks';
  status: 'synced' | 'pending' | 'failed' | 'webhook_received';
  externalInvoiceId?: string;
  externalCustomerId?: string;
  externalOrderId?: string;
  paymentUrl?: string;
  version?: number;
  paymentStatus?: 'pending' | 'deposit_paid' | 'paid_in_full' | 'failed' | 'refunded' | string;
  amountPaid?: number;
  paidAt?: string;
  depositPaidAt?: string;
  paidInFullAt?: string;
  contentHash?: string;
  reconciledAt?: string;
  syncedAt?: string;
  rawPayloadSummary?: string;
  error?: string;
}

export interface CateringInvoice {
  id: string;
  invoiceNumber: string;
  requestId: string;
  bidId: string;
  truckId: string;
  truckName: string;
  clientName: string;
  clientEmail: string;
  clientPhone?: string;
  externalPaymentUrl?: string;
  squarePaymentUrl?: string;
  externalInvoiceId?: string;
  squareInvoiceId?: string;
  isSentToSquare?: boolean;
  paymentStatus?: 'pending' | 'deposit_paid' | 'paid_in_full' | 'failed' | 'refunded';
  amountPaid?: number;
  paidAt?: string;
  depositPaidAt?: string;
  paidInFullAt?: string;
  tags?: string[];
  eventAddress: string;
  eventDate: string;
  eventTime?: string;
  headcount: number;
  lineItems: CateringLineItem[];
  subtotalAmount: number;
  taxRatePct: number;
  taxRateManualOverride?: number;
  taxAmount: number;
  totalAmount: number;
  taxJurisdictionName?: string;
  taxJurisdictionCode?: string;
  stateTaxRatePct?: number;
  localTaxRatePct?: number;
  erpSync?: {
    square?: ERPSyncStatus;
    quickbooks?: ERPSyncStatus;
    lastSyncedAt?: string;
  };
  depositPercentage?: number;
  collect100PercentUpfront?: boolean;
  isCustomDepositAmount?: boolean;
  depositDueAmount: number;
  depositDueDate: string;
  balanceDueAmount: number;
  balanceDueDate: string;
  status: CateringInvoiceStatus;
  paymentTermsNotes?: string;
  depositTermsAndConditions?: string;
  emailDispatchedAt?: string;
  pdfDataUri?: string;
  pdfUrl?: string;
  pdfGeneratedAt?: string;
  brandingConfigSnapshot?: Partial<InvoiceCustomizerConfig>;
  isLocked?: boolean;
  parkingInfo?: string;
  loadInTime?: string;
  foodServiceStartTime?: string;
  foodServiceEndTime?: string;
  specialNotes?: string;
  eventContactName?: string;
  eventContactPhone?: string;
  createdAt: any;
  updatedAt: any;
}

export interface MasterAuditLog {
  id: string;
  adminUid: string;
  adminEmail: string;
  actionType: 
    | 'USER_ROLE_OVERRIDE'
    | 'TRUCK_REASSIGN'
    | 'PERMIT_OVERRIDE'
    | 'INVOICE_STATUS_OVERRIDE'
    | 'DISPUTE_FORCE_AWARD'
    | 'SYSTEM_FLAG_UPDATE';
  targetEntityId: string;
  targetEntityName: string;
  previousState: any;
  newState: any;
  notes: string;
  timestamp: string;
}

export type RFPMessageSenderType = 'VENDOR' | 'CLIENT' | 'ADMIN';
export type RFPMessageTopic = 'POWER_HOOKUP' | 'PARKING_SPACE' | 'DIETARY' | 'TIMING' | 'LOGISTICS' | 'GENERAL' | 'MENU';

export interface CateringRFPMessage {
  id: string;
  requestId: string;
  senderType: RFPMessageSenderType;
  senderId: string;
  senderDisplayName: string;
  messageBody: string;
  topicCategory: RFPMessageTopic;
  isRead: boolean;
  createdAt: any;
}

export interface CateringRequest {
  id: string;
  clientName: string;
  clientEmail: string;
  clientPhone: string;
  eventAddress: string;
  venueStreet?: string;
  venueSuite?: string;
  venueCity?: string;
  venueState?: string;
  venueZip?: string;
  venueLat?: number;
  venueLng?: number;
  taxRatePct?: number;
  taxJurisdictionName?: string;
  taxJurisdictionCode?: string;
  stateTaxRatePct?: number;
  localTaxRatePct?: number;
  clientUserId?: string;
  eventType: 'private_catering' | 'public_street_food' | string;
  eventTypeCategory?: 'PUBLIC_EVENT' | 'PRIVATE_CATERING';
  eventTitle?: string;
  target_budget?: number;
  min_trucks_required?: number;
  bidding_expires_at?: string;
  headcount: number;
  budgetType: BudgetType;
  budgetAmount: number;
  serviceStartTime: string;
  serviceEndTime: string;
  drinksNeeded: boolean;
  dietaryPreferences: string[];
  specialRequests?: string;
  customEventDescription?: string;
  status: CateringRequestStatus;
  clientAccessToken: string;
  userId?: string;
  eventDate?: string;
  serviceDate?: string;
  targetDate?: string;
  locationName?: string;
  eventLocation?: string;
  awardedBidId?: string;
  exclusiveTruckId?: string;
  targetTruckCount?: number;
  bidsCount?: number;
  eventBriefPdfUrl?: string;
  assigned_vendor_ids?: string[];
  assignedTruckIds?: string[];
  selectedTruckIds?: string[];
  cancellationRequestedAt?: string;
  cancellationReason?: string;
  cancellationRequestedBy?: string;
  cancellationInitiatedBy?: 'host' | 'client' | 'truck_owner' | 'admin';
  cancellationStatus?: 'pending_owner_review' | 'approved_full_refund' | 'approved_with_penalty' | 'disputed' | 'rejected' | string;
  vendors_approved?: string[];
  vendors_fee_approved?: string[];
  vendors_denied?: string[];
  owner_reason_notes?: Record<string, string>;
  cancellation_penalty_amount?: number;
  cancellationResolution?: {
    resolvedAt: string;
    penaltyFeeAmount?: number;
    penaltyPolicy?: string;
    resolvedByTruckId?: string;
    notes?: string;
  };
  declinedTruckIds?: string[];
  hiddenTruckIds?: string[];
  declinedTrucks?: {
    truckId: string;
    truckName?: string;
    declinedAt: string;
    reason?: string;
  }[];
  utmAttribution?: any;
  createdAt: any;
  updatedAt: any;
}

export interface CateringDispatch {
  id: string;
  requestId: string;
  truckId: string;
  truckName: string;
  dispatchedAt: any;
  viewedAt?: any;
}

export interface CateringBid {
  id: string;
  requestId: string;
  truckId: string;
  truckName: string;
  vendorOwnerId?: string;
  vendorCuisine?: string;
  vendorRating?: number;
  vendorLogo?: string;
  proposalType?: 'PRIVATE_CATERING' | 'PUBLIC_EVENT';
  publicEventResponseMode?: 'APPLY_TO_ATTEND' | 'MINIMUM_GUARANTEE';
  minimumGuaranteeAmount?: number;
  depositHoldAmount?: number;
  guaranteeTerms?: string;
  totalBidAmount: number;
  perPersonRate?: number;
  depositRequiredPct?: number;
  servingsPerHourRate?: number;
  lineItems: CateringLineItem[];
  optionalAddOns?: AddOnItem[];
  packageOptions?: QuotePackageOption[];
  selectedPackageOptionId?: string;
  selectedPackageTierName?: string;
  selectedAddOnIds?: string[];
  proposalNotes?: string;
  dietaryAccommodations?: string[];
  eventAddress?: string;
  venueStreet?: string;
  venueSuite?: string;
  venueCity?: string;
  venueState?: string;
  venueZip?: string;
  venueLat?: number;
  venueLng?: number;
  taxRatePct?: number;
  taxRateManualOverride?: number;
  taxAmount?: number;
  taxJurisdictionName?: string;
  taxJurisdictionCode?: string;
  stateTaxRatePct?: number;
  localTaxRatePct?: number;
  status: BidStatus;
  createdAt: any;
  updatedAt: any;
}

export type OwnerNotificationType = 
  | 'NEW_DISPATCH' 
  | 'BID_AWARDED' 
  | 'BID_REJECTED' 
  | 'CANCELLATION_REQUESTED' 
  | 'CANCELLATION_RESOLVED' 
  | 'CANCELLATION_PENALTY_ACCEPTED'
  | 'CHANGE_ORDER_SUBMITTED' 
  | 'RFP_MESSAGE';

export interface OwnerNotification {
  id: string;
  truckId: string;
  truckName?: string;
  type: OwnerNotificationType;
  title: string;
  message: string;
  requestId: string;
  bidId?: string;
  isRead: boolean;
  createdAt: string;
  eventDetails?: {
    eventType?: string;
    eventDate?: string;
    clientName?: string;
    headcount?: number;
    amount?: number;
    invoiceNumber?: string;
    cancellationReason?: string;
    penaltyAmount?: number;
  };
}

export type AdminNotificationType =
  | 'NEW_CATERING_REQUEST'
  | 'CANCELLATION_REQUESTED'
  | 'NEW_USER_JOIN'
  | 'SPOT_BOOKING_REQUEST'
  | 'SYSTEM_ALERT';

export interface AdminNotification {
  id: string;
  type: AdminNotificationType;
  title: string;
  message: string;
  requestId?: string;
  userId?: string;
  isRead: boolean;
  createdAt: string;
  eventDetails?: {
    eventType?: string;
    eventDate?: string;
    clientName?: string;
    clientEmail?: string;
    headcount?: number;
    amount?: number;
    cancellationReason?: string;
    isDispatched?: boolean;
    userName?: string;
    userEmail?: string;
    userRole?: string;
    locationName?: string;
    truckName?: string;
  };
}

// ==========================================
// MANUAL CATERING BIDDING PORTAL & CRM TYPES
// ==========================================

export type ManualLeadStatus = 'NEW_LEAD' | 'QUOTED' | 'QUOTE_SENT' | 'REVIEWS' | 'WON' | 'LOST' | 'ARCHIVED';

export type ManualQuoteStatus = 'DRAFT' | 'QUOTE_SENT' | 'REVIEWS' | 'ACCEPTED' | 'DECLINED' | 'EXPIRED' | 'ARCHIVED';

export interface ManualLead {
  id: string;
  truckId: string;
  clientName: string;
  clientEmail: string;
  clientPhone?: string;
  eventDate: string;
  eventLocation: string;
  guestCount: number;
  eventType: string; // 'PRIVATE_PARTY' | 'PUBLIC_EVENT' | 'CORPORATE' | 'WEDDING' | etc.
  internalNotes?: string;
  status: ManualLeadStatus;
  leadSource?: 'manual' | 'qr_scan' | 'direct_profile';
  posterId?: string;
  posterTitle?: string;
  dietaryNotes?: string;
  serviceTimeWindow?: string;
  budgetEstimate?: number;
  locationCode?: string;
  taxRatePct?: number;
  jurisdictionName?: string;
  isUnverified?: boolean;
  addressMeta?: any;
  createdAt: any;
  updatedAt: any;
}

export interface TruckHomeBaseConfig {
  address: string;
  city: string;
  state: string;
  zip: string;
  lat?: number;
  lng?: number;
  defaultTravelRatePerMile: number;
  defaultFreeRadiusMiles: number;
  defaultIsRoundTrip: boolean;
  minTravelFee?: number;
  maxTravelFee?: number;
  updatedAt?: any;
}

export type AdjusterCategory = 'travel' | 'surcharge' | 'discount' | 'service';
export type AdjusterCalculationType = 'flat' | 'percentage' | 'per_mile' | 'per_guest';

export interface FeeDiscountPreset {
  id: string;
  truckId: string;
  name: string;
  category: AdjusterCategory;
  type: 'DISCOUNT' | 'SURCHARGE' | 'TRAVEL_FEE' | 'SERVICE_FEE';
  calculationType: AdjusterCalculationType;
  rate: number; // e.g. 150 for flat, 10 for 10%, 2.50 for $/mile, 3 for $/guest
  description?: string;
  freeRadiusMiles?: number; // for per_mile
  isRoundTrip?: boolean; // for per_mile
  isDefaultSelected?: boolean;
  minAmount?: number;
  maxAmount?: number;
  createdAt?: any;
  updatedAt?: any;
}

export interface QuoteAdjuster {
  id: string;
  type: 'TRAVEL_FEE' | 'DISCOUNT' | 'SERVICE_FEE' | 'CUSTOM' | 'SURCHARGE';
  label: string;
  amount: number; // Positive for fees, negative for discounts
  presetId?: string;
  calculationType?: AdjusterCalculationType;
  rate?: number;
  distanceMiles?: number;
  billableMiles?: number;
  isRoundTrip?: boolean;
  freeRadiusMiles?: number;
  originAddress?: string;
  destinationAddress?: string;
  description?: string;
}

export interface ManualQuoteExtra {
  id: string;
  upgrade_id?: string;
  name: string;
  display_name?: string;
  pricePerUnit: number;
  unit_price?: number;
  unitLabel: string;
  calculation_type?: 'flat_fee' | 'per_guest';
  computed_total?: number;
  category?: string;
  description?: string;
  selected: boolean;
  inclusionMode?: 'INCLUDED' | 'OPTIONAL_UPSELL';
  clientSelected?: boolean;
}

export interface ManualQuoteLineItem {
  id: string;
  itemType: 'BASE_PACKAGE' | 'PACKAGE_EXTRA' | 'TRAVEL_FEE' | 'DISCOUNT' | 'CUSTOM_SERVICE';
  title: string;
  quantity: number;
  unitPrice: number;
  totalPrice: number;
  unitLabel?: string;
  category?: string;
  description?: string;
}

export interface ManualQuote {
  id: string;
  publicUuid: string;
  truckId: string;
  leadId: string;
  packageId?: string;
  packageNameSnapshot: string;
  basePerHeadRate: number;
  guestCount: number;
  packageOptions?: QuotePackageOption[];
  selectedPackageOptionId?: string;
  selectedExtras: ManualQuoteExtra[];
  selectedUpsellIds?: string[];
  adjusters: QuoteAdjuster[];
  subtotalAmount: number;
  adjustmentsAmount: number;
  taxRatePct?: number;
  taxJurisdictionName?: string;
  taxJurisdictionCode?: string;
  taxVerifiedBy?: string;
  taxAmount: number;
  totalAmount: number;
  status: ManualQuoteStatus;
  validUntil: string;
  paymentTermsNotes?: string;
  sentAt?: string;
  openedAt?: string;
  acceptedAt?: string;
  declinedAt?: string;
  declineReason?: string;
  clientName: string;
  clientEmail: string;
  clientPhone?: string;
  eventDate: string;
  eventLocation: string;
  eventType: string;
  lineItems: ManualQuoteLineItem[];
  squareInvoiceId?: string;
  squarePaymentUrl?: string;
  externalPaymentUrl?: string;
  isSentToSquare?: boolean;
  paymentStatus?: 'pending' | 'deposit_paid' | 'paid_in_full' | 'failed' | 'refunded';
  tags?: string[];
  createdAt: any;
  updatedAt: any;
}

export type ConversationType = 
  | 'user_to_truck' 
  | 'truck_to_truck' 
  | 'foodie_to_foodie' 
  | 'catering_rfp' 
  | 'catering_bid'
  | 'multi_truck_group';

export interface Conversation {
  id: string;
  type: ConversationType;
  roomType?: string;
  rfpId?: string;
  eventTitle?: string;
  eventDescription?: string;
  eventLocation?: string;
  eventDate?: string;
  budgetAmount?: number;
  headcount?: number;
  bidAmount?: number;
  bidStatus?: string;
  truckId?: string;
  truckName?: string;
  participants: string[];
  participantNames?: Record<string, string>;
  senderId?: string;
  senderName?: string;
  senderRole?: string;
  recipientId?: string;
  recipientName?: string;
  recipientEmail?: string;
  recipientTruckId?: string;
  cateringRequestId?: string;
  guestAccessToken?: string;
  groupName?: string;
  groupAdminUid?: string;
  groupMemberTruckIds?: string[];
  memberTrucks?: { id: string; name: string; ownerId?: string }[];
  lastMessage: string;
  lastMessageAt: any;
  unreadCount?: number;
  createdAt: any;
  updatedAt: any;
}

export interface Friendship {
  id: string;
  participants: string[];
  requesterId: string;
  requesterName: string;
  requesterEmail?: string;
  requesterAvatar?: string;
  receiverId: string;
  receiverName: string;
  receiverEmail?: string;
  receiverAvatar?: string;
  status: 'pending' | 'accepted' | 'declined';
  createdAt: any;
  updatedAt: any;
}

export interface DirectMessage {
  id: string;
  conversationId: string;
  truckId?: string;
  senderId: string;
  senderName: string;
  senderRole: 'foodie' | 'truck_owner' | 'super_admin' | 'location_admin' | 'client';
  senderAvatar?: string;
  senderTruckId?: string;
  senderTruckName?: string;
  recipientId?: string;
  recipientName?: string;
  text: string;
  isBroadcast?: boolean;
  createdAt: any;
  readAt?: any;
}

export interface Review {
  id: string;
  truckId: string;
  userId: string;
  userName: string;
  userPhoto?: string;
  rating: number; // 1 to 5
  comment: string;
  source?: 'local' | 'google' | 'yelp' | 'qr_scan';
  moderationStatus?: 'pending_approval' | 'approved' | 'rejected';
  favoriteDish?: string;
  quickTags?: string[];
  reviewerEmail?: string;
  posterId?: string;
  posterTitle?: string;
  sourceUrl?: string;
  sourceAuthorPhoto?: string;
  relativePublishTimeDescription?: string;
  originalReviewId?: string;
  isVerified?: boolean;
  ownerReply?: string;
  ownerReplyAt?: any;
  createdAt: any;
  updatedAt: any;
}

export type PostType = 'special' | 'announcement' | 'update' | 'location_alert';

export interface SocialPost {
  id: string;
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
  likesCount: number;
  likedBy?: string[];
  isDeleted?: boolean;
  deletedAt?: any;
  deletedBy?: string;
  createdAt: any;
  updatedAt: any;
}

export interface CmsBlock {
  id: string;
  title: string;
  description: string;
  badge?: string;
  buttonText?: string;
  buttonLink?: string;
  highlightBullets?: string[];
  isActive?: boolean;
  updatedAt?: any;
}

export interface OperatingZone {
  id: string;
  name: string;
  county: string;
  state: string;
  status: 'active' | 'inactive';
  description?: string;
  taxCodes?: string[];
  defaultTaxRatePct?: number;
  centerLat?: number;
  centerLng?: number;
  priorityOrder?: number;
  createdAt?: any;
  updatedAt?: any;
}

export interface TenantCorporateIdentity {
  legalEntityName: string;
  brandDisplayName: string;
  tagline: string;
  streetAddress: string;
  city: string;
  state: string;
  zipCode: string;
  phone: string;
  email: string;
  website?: string;
  taxIdUbi?: string;
  invoiceTermsNotes?: string;
  updatedAt?: any;
}

export type TransactionStatus = 'unpaid' | 'paid' | 'processing';
export type PaymentMethod = 'stripe' | 'manual_cash' | 'none';

export interface LedgerTransaction {
  id: string;
  bookingRequestId: string;
  truckId: string;
  truckName: string;
  locationId: string;
  amountCharged: number;
  status: TransactionStatus;
  paymentMethod: PaymentMethod;
  processedAt: number;
  createdAt?: number;
  updatedAt?: number;
}

export interface LocationBalance {
  locationId: string;
  managerId: string;
  totalRevenueEarned: number;
  availableBalance: number;
  lastPayoutDate: number | null;
  updatedAt?: number;
}

export interface VisitorDeviceInfo {
  deviceType: 'mobile' | 'tablet' | 'desktop' | 'bot';
  browser: string;
  os: string;
  userAgent: string;
  screenResolution: string;
  language: string;
  timezone: string;
  isTouchDevice: boolean;
  isBot: boolean;
  botReason?: string;
}

export interface VisitorLocationInfo {
  ip?: string;
  city?: string;
  region?: string;
  country?: string;
  postal?: string;
  isp?: string;
}

export interface MapsApiUsageEvent {
  id: string;
  sessionId: string;
  service: 'maps_js_sdk' | 'geocoding' | 'places_autocomplete' | 'directions' | 'static_map';
  sourcePage: string; // e.g. '/', '/locations', '/locations/manage', 'shift_modal'
  action: string; // e.g. 'map_initialized', 'address_geocoded', 'marker_clicked', 'autocomplete_query'
  details?: string;
  timestamp: number;
  createdAt: any;
}

export interface VisitorSession {
  id: string;
  sessionId: string;
  visitorToken: string;
  isFirstVisit: boolean;
  landingPage: string;
  currentPage: string;
  pageViews: string[];
  pageViewCount: number;
  referrer: string;
  referrerDomain?: string;
  device: VisitorDeviceInfo;
  location?: VisitorLocationInfo;
  mapsApiCallCount: number;
  mapsServicesUsed: string[];
  totalDwellTimeSeconds: number;
  isBot: boolean;
  botScore: number; // 0 to 100
  botFlags: string[];
  userRole?: UserRole | 'guest';
  userEmail?: string;
  userUid?: string;
  firstSeenAt: number;
  lastActiveAt: number;
  createdAt: any;
  updatedAt: any;
}

export interface TickerAnnouncement {
  id: string;
  text: string;
  linkUrl?: string;
  truckId?: string;
  locationId?: string;
  isPinned?: boolean;
  priority?: number;
  badge?: string;
  authorEmail?: string;
  expiresAt?: string;
  createdAt: any;
  updatedAt?: any;
}

export interface CravingPreset {
  id: string;
  label: string;
  icon: string;
  categoryKeyword: string;
  bgClass?: string;
  order?: number;
  isActive?: boolean;
  updatedAt?: any;
}

export type GhostVerificationStatus = 'unverified' | 'claim_pending' | 'verified';

export interface GhostClaimVerificationChecklist {
  emailVerified?: boolean;
  proofUrlVerified?: boolean;
  permitVerified?: boolean;
  phoneVerified?: boolean;
}

export interface GhostClaimAuditLogEntry {
  timestamp: string;
  adminEmail: string;
  action: string;
  note: string;
}

export interface GhostClaimRequest {
  id: string;
  targetType: 'truck' | 'location';
  targetId: string;
  targetName: string;
  targetCity?: string;
  claimantUid: string;
  claimantName: string;
  claimantEmail: string;
  claimantPhone: string;
  businessRole: string;
  verificationProofUrl: string;
  permitNumber?: string;
  instagramOrSocial?: string;
  notes?: string;
  status: 'pending' | 'needs_info' | 'approved' | 'rejected' | 'revoked';
  priority?: 'normal' | 'high' | 'urgent';
  verificationChecklist?: GhostClaimVerificationChecklist;
  assignedOwnerUid?: string;
  transferSchedulesToOwner?: boolean;
  adminCommunicationLog?: GhostClaimAuditLogEntry[];
  reviewedByUid?: string;
  reviewedByEmail?: string;
  reviewedAt?: string;
  reviewNotes?: string;
  createdAt: any;
  updatedAt?: any;
}

export type BookingHistorySourceType =
  | 'manual_ghost_shift'
  | 'ical_import'
  | 'spreadsheet_import'
  | 'city_seed'
  | 'platform_booking';

export interface TruckBookingHistoryEntry {
  id: string;
  truckId: string;
  truckName: string;
  truckCuisine?: string;
  isGhostTruck?: boolean;
  locationId: string;
  locationName: string;
  locationAddress?: string;
  city: string;
  state: string;
  date: string; // YYYY-MM-DD
  startTime: string; // HH:MM
  endTime: string; // HH:MM
  timeSlot?: string;
  spotNumber?: number;
  sourceType: BookingHistorySourceType;
  scheduleId?: string;
  externalEventUid?: string;
  notes?: string;
  recordedByUid?: string;
  recordedByEmail?: string;
  createdAt: any;
}

// ==========================================
// PUBLIC CLASSIFIEDS MARKETPLACE TYPES
// ==========================================

export type ClassifiedCategory =
  | 'trucks_trailers'
  | 'kitchen_equipment'
  | 'generators_parts_pos'
  | 'commissary_parking';

export type ClassifiedCondition =
  | 'new'
  | 'like_new'
  | 'good'
  | 'fair'
  | 'needs_work';

export type ClassifiedPriceType =
  | 'fixed'
  | 'obo'
  | 'lease_monthly'
  | 'contact';

export type ClassifiedStatus =
  | 'active'
  | 'sold'
  | 'pending'
  | 'flagged'
  | 'archived';

export interface ClassifiedSpecs {
  year?: number | string;
  makeModel?: string;
  lengthFeet?: number | string;
  mileage?: number | string;
  generatorHours?: number | string;
  powerType?: string; // e.g., 'Propane', 'Electric 120V/240V', 'Diesel', 'Dual Fuel'
  healthPermitState?: string; // e.g., 'WA L&I / King County Approved'
  dimensions?: string; // e.g., '36" W x 28" D x 15" H'
  availableDate?: string;
}

export interface ClassifiedListing {
  id: string;
  title: string;
  description: string;
  price: number;
  priceType: ClassifiedPriceType;
  category: ClassifiedCategory;
  condition: ClassifiedCondition;
  city: string;
  state: string;
  zipCode?: string;
  images: string[];
  primaryImage: string;
  specs: ClassifiedSpecs;
  sellerId: string;
  sellerName: string;
  sellerEmail: string;
  sellerPhone?: string;
  sellerRole: UserRole;
  allowPlatformMessages: boolean;
  showPhone: boolean;
  showEmail: boolean;
  externalUrl?: string;
  status: ClassifiedStatus;
  isFeatured: boolean;
  viewsCount: number;
  inquiriesCount: number;
  moderationNotes?: string;
  createdAt: any;
  updatedAt: any;
}

export interface ClassifiedInquiry {
  id: string;
  listingId: string;
  listingTitle: string;
  listingImage?: string;
  listingPrice?: number;
  sellerId: string;
  sellerName?: string;
  sellerEmail?: string;
  buyerId?: string;
  buyerName: string;
  buyerEmail: string;
  buyerPhone?: string;
  offerAmount?: number;
  message: string;
  status: 'unread' | 'read' | 'replied' | 'archived';
  sellerReply?: string;
  repliedAt?: any;
  createdAt: any;
}

