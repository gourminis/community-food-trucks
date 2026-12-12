import { doc, getDoc, setDoc, onSnapshot, serverTimestamp, collection, getDocs, deleteDoc } from 'firebase/firestore';
import { db } from '../firebase';

export interface SiteCopyBlock {
  id: string; // Document ID (e.g. 'home.hero_title')
  section: 'home' | 'catering' | 'marketplace' | 'community' | 'locations' | 'footer' | 'general';
  label: string; // Human readable description for CMS Studio
  content: string; // Main text content
  subtitle?: string;
  badge?: string;
  ctaText?: string;
  ctaLink?: string;
  updatedAt?: any;
}

export const SITE_COPY_COLLECTION = 'site_copy_cms';

export const DEFAULT_SITE_COPY_BLOCKS: Record<string, SiteCopyBlock> = {
  // --------------------------------------------------------------------------
  // TRUCK MANAGEMENT NAV LINKS CMS DEFAULT COPY BLOCKS
  // --------------------------------------------------------------------------
  'nav.analytics.title': { id: 'nav.analytics.title', section: 'general', label: 'Nav Link: Analytics Title', content: 'Analytics & Trends' },
  'nav.analytics.desc': { id: 'nav.analytics.desc', section: 'general', label: 'Nav Link: Analytics Description', content: 'Revenue velocity, ticket size & telemetry' },
  'nav.analytics.group': { id: 'nav.analytics.group', section: 'general', label: 'Nav Link: Analytics Category Group', content: 'Financials' },
  'nav.analytics.visible': { id: 'nav.analytics.visible', section: 'general', label: 'Nav Link: Analytics Visibility', content: 'true' },

  'nav.profile.title': { id: 'nav.profile.title', section: 'general', label: 'Nav Link: Basic Profile Title', content: 'Basic Profile' },
  'nav.profile.desc': { id: 'nav.profile.desc', section: 'general', label: 'Nav Link: Basic Profile Description', content: 'Truck identity, cuisine, phone & home base' },
  'nav.profile.group': { id: 'nav.profile.group', section: 'general', label: 'Nav Link: Basic Profile Category Group', content: 'Core Operations' },
  'nav.profile.visible': { id: 'nav.profile.visible', section: 'general', label: 'Nav Link: Basic Profile Visibility', content: 'true' },

  'nav.special-offers.title': { id: 'nav.special-offers.title', section: 'general', label: 'Nav Link: Special Offers Title', content: 'Special Offers' },
  'nav.special-offers.desc': { id: 'nav.special-offers.desc', section: 'general', label: 'Nav Link: Special Offers Description', content: 'Promotional banner strip, daily specials & toggle' },
  'nav.special-offers.group': { id: 'nav.special-offers.group', section: 'general', label: 'Nav Link: Special Offers Category Group', content: 'Core Operations' },
  'nav.special-offers.visible': { id: 'nav.special-offers.visible', section: 'general', label: 'Nav Link: Special Offers Visibility', content: 'true' },

  'nav.qr-sign.title': { id: 'nav.qr-sign.title', section: 'general', label: 'Nav Link: QR Studio Title', content: 'QR Code Studio' },
  'nav.qr-sign.desc': { id: 'nav.qr-sign.desc', section: 'general', label: 'Nav Link: QR Studio Description', content: 'Printable window signs & scan analytics' },
  'nav.qr-sign.group': { id: 'nav.qr-sign.group', section: 'general', label: 'Nav Link: QR Studio Category Group', content: 'Core Operations' },
  'nav.qr-sign.visible': { id: 'nav.qr-sign.visible', section: 'general', label: 'Nav Link: QR Studio Visibility', content: 'true' },

  'nav.media.title': { id: 'nav.media.title', section: 'general', label: 'Nav Link: Media Vault Title', content: 'Media & Photos' },
  'nav.media.desc': { id: 'nav.media.desc', section: 'general', label: 'Nav Link: Media Vault Description', content: 'Logo, hero banner & menu photo vault' },
  'nav.media.group': { id: 'nav.media.group', section: 'general', label: 'Nav Link: Media Vault Category Group', content: 'Core Operations' },
  'nav.media.visible': { id: 'nav.media.visible', section: 'general', label: 'Nav Link: Media Vault Visibility', content: 'true' },

  'nav.menu.title': { id: 'nav.menu.title', section: 'general', label: 'Nav Link: Menu Dashboard Title', content: 'Menu Dashboard' },
  'nav.menu.desc': { id: 'nav.menu.desc', section: 'general', label: 'Nav Link: Menu Dashboard Description', content: 'Food items, pricing & availability' },
  'nav.menu.group': { id: 'nav.menu.group', section: 'general', label: 'Nav Link: Menu Dashboard Category Group', content: 'Core Operations' },
  'nav.menu.visible': { id: 'nav.menu.visible', section: 'general', label: 'Nav Link: Menu Dashboard Visibility', content: 'true' },

  'nav.schedule.title': { id: 'nav.schedule.title', section: 'general', label: 'Nav Link: Schedule & Spots Title', content: 'Schedule & Spots' },
  'nav.schedule.desc': { id: 'nav.schedule.desc', section: 'general', label: 'Nav Link: Schedule & Spots Description', content: 'Parking dates, spot bookings & conflict alerts' },
  'nav.schedule.group': { id: 'nav.schedule.group', section: 'general', label: 'Nav Link: Schedule & Spots Category Group', content: 'Core Operations' },
  'nav.schedule.visible': { id: 'nav.schedule.visible', section: 'general', label: 'Nav Link: Schedule & Spots Visibility', content: 'true' },

  'nav.catering.title': { id: 'nav.catering.title', section: 'general', label: 'Nav Link: Catering RFPs Title', content: 'Catering RFPs & Bids' },
  'nav.catering.desc': { id: 'nav.catering.desc', section: 'general', label: 'Nav Link: Catering RFPs Description', content: 'Corporate RFPs, bids & custom quotes' },
  'nav.catering.group': { id: 'nav.catering.group', section: 'general', label: 'Nav Link: Catering RFPs Category Group', content: 'Financials' },
  'nav.catering.visible': { id: 'nav.catering.visible', section: 'general', label: 'Nav Link: Catering RFPs Visibility', content: 'true' },

  'nav.compliance.title': { id: 'nav.compliance.title', section: 'general', label: 'Nav Link: Compliance Vault Title', content: 'Compliance Vault' },
  'nav.compliance.desc': { id: 'nav.compliance.desc', section: 'general', label: 'Nav Link: Compliance Vault Description', content: 'Health permits, commissary proof & insurance' },
  'nav.compliance.group': { id: 'nav.compliance.group', section: 'general', label: 'Nav Link: Compliance Vault Category Group', content: 'Support' },
  'nav.compliance.visible': { id: 'nav.compliance.visible', section: 'general', label: 'Nav Link: Compliance Vault Visibility', content: 'true' },

  'nav.social.title': { id: 'nav.social.title', section: 'general', label: 'Nav Link: Social Publisher Title', content: 'Social Auto-Publisher' },
  'nav.social.desc': { id: 'nav.social.desc', section: 'general', label: 'Nav Link: Social Publisher Description', content: 'Automated social drop announcements' },
  'nav.social.group': { id: 'nav.social.group', section: 'general', label: 'Nav Link: Social Publisher Category Group', content: 'Marketing & CRM' },
  'nav.social.visible': { id: 'nav.social.visible', section: 'general', label: 'Nav Link: Social Publisher Visibility', content: 'true' },

  'nav.subscribers.title': { id: 'nav.subscribers.title', section: 'general', label: 'Nav Link: Subscribers & CRM Title', content: 'Subscribers & CRM' },
  'nav.subscribers.desc': { id: 'nav.subscribers.desc', section: 'general', label: 'Nav Link: Subscribers & CRM Description', content: 'Diner follower list, email alerts & campaigns' },
  'nav.subscribers.group': { id: 'nav.subscribers.group', section: 'general', label: 'Nav Link: Subscribers & CRM Category Group', content: 'Marketing & CRM' },
  'nav.subscribers.visible': { id: 'nav.subscribers.visible', section: 'general', label: 'Nav Link: Subscribers & CRM Visibility', content: 'true' },

  'nav.messaging.title': { id: 'nav.messaging.title', section: 'general', label: 'Nav Link: Live Messenger Title', content: 'Live Messenger' },
  'nav.messaging.desc': { id: 'nav.messaging.desc', section: 'general', label: 'Nav Link: Live Messenger Description', content: 'Real-time customer & coordinator chat' },
  'nav.messaging.group': { id: 'nav.messaging.group', section: 'general', label: 'Nav Link: Live Messenger Category Group', content: 'Marketing & CRM' },
  'nav.messaging.visible': { id: 'nav.messaging.visible', section: 'general', label: 'Nav Link: Live Messenger Visibility', content: 'true' },

  'nav.reviews.title': { id: 'nav.reviews.title', section: 'general', label: 'Nav Link: Reviews Sync Title', content: 'Reviews & Rating Sync' },
  'nav.reviews.desc': { id: 'nav.reviews.desc', section: 'general', label: 'Nav Link: Reviews Sync Description', content: 'Public feedback, ratings & review sync' },
  'nav.reviews.group': { id: 'nav.reviews.group', section: 'general', label: 'Nav Link: Reviews Sync Category Group', content: 'Marketing & CRM' },
  'nav.reviews.visible': { id: 'nav.reviews.visible', section: 'general', label: 'Nav Link: Reviews Sync Visibility', content: 'true' },

  'nav.menu-packages.title': { id: 'nav.menu-packages.title', section: 'general', label: 'Nav Link: Manage Menu Packages Title', content: 'Manage Menu Packages' },
  'nav.menu-packages.desc': { id: 'nav.menu-packages.desc', section: 'general', label: 'Nav Link: Manage Menu Packages Description', content: 'Catering packages, set meal bundles & bulk event options' },
  'nav.menu-packages.group': { id: 'nav.menu-packages.group', section: 'general', label: 'Nav Link: Manage Menu Packages Category Group', content: 'Core Operations' },
  'nav.menu-packages.visible': { id: 'nav.menu-packages.visible', section: 'general', label: 'Nav Link: Manage Menu Packages Visibility', content: 'true' },

  'nav.invoice-branding.title': { id: 'nav.invoice-branding.title', section: 'general', label: 'Nav Link: Invoice Branding Title', content: 'Invoice Branding' },
  'nav.invoice-branding.desc': { id: 'nav.invoice-branding.desc', section: 'general', label: 'Nav Link: Invoice Branding Description', content: 'Custom invoice templates, payment terms & logo styling' },
  'nav.invoice-branding.group': { id: 'nav.invoice-branding.group', section: 'general', label: 'Nav Link: Invoice Branding Category Group', content: 'Financials' },
  'nav.invoice-branding.visible': { id: 'nav.invoice-branding.visible', section: 'general', label: 'Nav Link: Invoice Branding Visibility', content: 'true' },

  'nav.label-studio.title': { id: 'nav.label-studio.title', section: 'general', label: 'Nav Link: Label Studio Title', content: 'Label Studio' },
  'nav.label-studio.desc': { id: 'nav.label-studio.desc', section: 'general', label: 'Nav Link: Label Studio Description', content: 'Printable food labels, ingredient stickers & QR barcodes' },
  'nav.label-studio.group': { id: 'nav.label-studio.group', section: 'general', label: 'Nav Link: Label Studio Category Group', content: 'Core Operations' },
  'nav.label-studio.visible': { id: 'nav.label-studio.visible', section: 'general', label: 'Nav Link: Label Studio Visibility', content: 'true' },

  'home.hero_badge': {
    id: 'home.hero_badge',
    section: 'home',
    label: 'Homepage Hero Badge',
    content: 'Live Schedule Updates & Verified Health Permits',
  },
  'home.hero_title': {
    id: 'home.hero_title',
    section: 'home',
    label: 'Homepage Main Hero Title',
    content: "Bellevue's Premier Food Truck Network",
  },
  'home.hero_subtitle': {
    id: 'home.hero_subtitle',
    section: 'home',
    label: 'Homepage Hero Subtitle',
    content: 'Discover top-rated gourmet mobile kitchens, daily park schedules, and private event catering across Greater Bellevue.',
  },
  'locations.hero_title': {
    id: 'locations.hero_title',
    section: 'locations',
    label: 'Locations Hero Title',
    content: 'Live Food Truck Stops & Daily Schedules',
  },
  'seo.directory_title': {
    id: 'seo.directory_title',
    section: 'marketplace',
    label: 'SEO Directory Title',
    content: 'Explore Puget Sound Food Trucks & Catering Hubs',
  },
  'seo.directory_subtitle': {
    id: 'seo.directory_subtitle',
    section: 'marketplace',
    label: 'SEO Directory Subtitle',
    content: 'Discover verified local mobile kitchens serving Seattle, Bellevue, Redmond, Kirkland, and surrounding communities.',
  },
  'catering.hero_title': {
    id: 'catering.hero_title',
    section: 'catering',
    label: 'Catering Bidding Title',
    content: 'Corporate Catering & Multi-Truck Bidding Network',
  },
  'catering.hero_subtitle': {
    id: 'catering.hero_subtitle',
    section: 'catering',
    label: 'Catering Bidding Subtitle',
    content: "Submit your event specifications once. Bellevue's premier insured food truck vendors place transparent competitive bids within 24 hours.",
  },
  'marketplace.header_title': {
    id: 'marketplace.header_title',
    section: 'marketplace',
    label: 'Marketplace Header Title',
    content: 'Food Truck Vendor Marketplace Hub',
  },
  'marketplace.header_subtitle': {
    id: 'marketplace.header_subtitle',
    section: 'marketplace',
    label: 'Marketplace Header Subtitle',
    content: 'Connect with verified local suppliers, commercial kitchens, permit consultants, and mobile equipment vendors.',
  },
  'community.header_title': {
    id: 'community.header_title',
    section: 'community',
    label: 'Community Feed Title',
    content: 'Street Food Collective Feed',
  },
  'community.header_subtitle': {
    id: 'community.header_subtitle',
    section: 'community',
    label: 'Community Feed Subtitle',
    content: 'Real-time updates, daily specials, menu drops, and community chatter from Bellevue food truck operators.',
  },
  'locations.ticker_default_badge': {
    id: 'locations.ticker_default_badge',
    section: 'locations',
    label: 'Default Ticker Fallback Badge (When No Locations/Shifts Active)',
    content: 'BELLEVUE HUB',
  },
  'locations.ticker_default_text': {
    id: 'locations.ticker_default_text',
    section: 'locations',
    label: 'Default Ticker Fallback Message (When No Locations/Shifts Active)',
    content: '🚚 Welcome to Bellevue Food Truck Directory! Browse active spots, live maps & monthly schedules.',
  },
  'footer.tagline': {
    id: 'footer.tagline',
    section: 'footer',
    label: 'Footer Tagline Description',
    content: "Bellevue's street food collective connecting foodies, insured mobile vendors, and regional host locations.",
  },
  'portal.hero_badge': {
    id: 'portal.hero_badge',
    section: 'home',
    label: 'Entry Portal Top Kicker Badge',
    content: "Puget Sound's Curated Food Truck Catering Collective",
  },
  'portal.hero_headline': {
    id: 'portal.hero_headline',
    section: 'home',
    label: 'Entry Portal Welcome Headline',
    content: 'Elevated Food Truck Catering for Unforgettable Events.',
  },
  'portal.hero_subtext': {
    id: 'portal.hero_subtext',
    section: 'home',
    label: 'Entry Portal Welcome Subtext',
    content: "From executive campus lunches and milestone weddings to city-wide festivals — receive tailored menus and transparent per-guest proposals from Seattle & Eastside's top vetted food trucks in under 24 hours.",
  },
  'portal.card1_badge': {
    id: 'portal.card1_badge',
    section: 'home',
    label: 'Portal 1 Badge (Find Trucks)',
    content: 'Live Street Map',
  },
  'portal.card1_title': {
    id: 'portal.card1_title',
    section: 'home',
    label: 'Portal 1 Title',
    content: 'Find Food Trucks Near You',
  },
  'portal.card1_subtext': {
    id: 'portal.card1_subtext',
    section: 'home',
    label: 'Portal 1 Subtext',
    content: 'See who is open right now and track their live location.',
  },
  'portal.card2_badge': {
    id: 'portal.card2_badge',
    section: 'home',
    label: 'Portal 2 Badge (Private Party)',
    content: 'Host-Paid Catering',
  },
  'portal.card2_title': {
    id: 'portal.card2_title',
    section: 'home',
    label: 'Portal 2 Title',
    content: 'Book a Truck for a Private Party',
  },
  'portal.card2_subtext': {
    id: 'portal.card2_subtext',
    section: 'home',
    label: 'Portal 2 Subtext',
    content: 'Get easy catering estimates for weddings, birthdays, and private gatherings.',
  },
  'portal.card3_badge': {
    id: 'portal.card3_badge',
    section: 'home',
    label: 'Portal 3 Badge (Public Event)',
    content: 'Festivals & Street Rallies',
  },
  'portal.card3_title': {
    id: 'portal.card3_title',
    section: 'home',
    label: 'Portal 3 Title',
    content: 'Request Trucks for a Public Event',
  },
  'portal.card3_subtext': {
    id: 'portal.card3_subtext',
    section: 'home',
    label: 'Portal 3 Subtext',
    content: 'Invite food trucks to community festivals, corporate gatherings, or school functions.',
  },
  'portal.card4_badge': {
    id: 'portal.card4_badge',
    section: 'home',
    label: 'Portal 4 Badge (Host Property)',
    content: 'Property Onboarding',
  },
  'portal.card4_title': {
    id: 'portal.card4_title',
    section: 'home',
    label: 'Portal 4 Title',
    content: 'Host Trucks at My Property Regularly',
  },
  'portal.card4_subtext': {
    id: 'portal.card4_subtext',
    section: 'home',
    label: 'Portal 4 Subtext',
    content: 'Schedule ongoing food truck visits for your office building, apartment complex, or neighborhood.',
  },
  'portal.card5_badge': {
    id: 'portal.card5_badge',
    section: 'home',
    label: 'Portal 5 Badge (Register Truck)',
    content: 'Vendor Onboarding',
  },
  'portal.card5_title': {
    id: 'portal.card5_title',
    section: 'home',
    label: 'Portal 5 Title',
    content: 'Register My Food Truck',
  },
  'portal.card5_subtext': {
    id: 'portal.card5_subtext',
    section: 'home',
    label: 'Portal 5 Subtext',
    content: 'Join our Puget Sound network to receive booking requests and manage your schedule.',
  },
  'portal.card1_button': {
    id: 'portal.card1_button',
    section: 'home',
    label: 'Portal 1 Button Text (Find Trucks)',
    content: 'Launch Live Map',
  },
  'portal.card2_button': {
    id: 'portal.card2_button',
    section: 'home',
    label: 'Portal 2 Button Text (Private Party)',
    content: 'Continue to Portal',
  },
  'portal.card3_button': {
    id: 'portal.card3_button',
    section: 'home',
    label: 'Portal 3 Button Text (Public Event)',
    content: 'Continue to Portal',
  },
  'portal.card4_button': {
    id: 'portal.card4_button',
    section: 'home',
    label: 'Portal 4 Button Text (Host Property)',
    content: 'Continue to Portal',
  },
  'portal.card5_button': {
    id: 'portal.card5_button',
    section: 'home',
    label: 'Portal 5 Button Text (Register Truck)',
    content: 'Continue to Portal',
  },
  'portal.card1_image': {
    id: 'portal.card1_image',
    section: 'home',
    label: 'Portal 1 Banner Photo (Find Trucks)',
    content: '/assets/cartoon_food_trucks_map.svg',
  },
  'portal.card2_image': {
    id: 'portal.card2_image',
    section: 'home',
    label: 'Portal 2 Banner Photo (Private Party & Corporate Event)',
    content: '/assets/corporate_event_food_truck_graphic.svg',
  },
  'portal.card3_image': {
    id: 'portal.card3_image',
    section: 'home',
    label: 'Portal 3 Banner Photo (Public Event Food Truck Rally)',
    content: '/assets/public_event_food_trucks_graphic.svg',
  },
  'portal.card4_image': {
    id: 'portal.card4_image',
    section: 'home',
    label: 'Portal 4 Banner Photo (Host Property 3-Part Composite)',
    content: '/assets/property_host_composite_graphic.svg',
  },
  'portal.card5_image': {
    id: 'portal.card5_image',
    section: 'home',
    label: 'Portal 5 Banner Photo (Register Truck & Tablet Graphic)',
    content: '/assets/register_food_truck_graphic.svg',
  },
  'portal.eyebrow_badge': {
    id: 'portal.eyebrow_badge',
    section: 'home',
    label: 'Entry Portal Eyebrow Pill',
    content: 'Community Food Truck Hub',
  },
  'portal.eyebrow_subtext': {
    id: 'portal.eyebrow_subtext',
    section: 'home',
    label: 'Entry Portal Eyebrow Subtext',
    content: 'Select your path to discover open trucks, plan catering, or register your business.',
  },
  'portal.footer_login': {
    id: 'portal.footer_login',
    section: 'footer',
    label: 'Entry Portal Footer Login Text',
    content: 'Food Truck Owner & Site Manager Login',
  },
  'portal.footer_explore': {
    id: 'portal.footer_explore',
    section: 'footer',
    label: 'Entry Portal Footer Explore Text',
    content: 'Explore Complete Directory & Schedules',
  },
  'portal.footer_cities': {
    id: 'portal.footer_cities',
    section: 'footer',
    label: 'Entry Portal Footer Communities Text',
    content: 'Serving Seattle, Bellevue, Redmond, Kirkland, and Puget Sound Communities',
  },

  // --------------------------------------------------------------------------
  // CATERING RFP QUESTIONNAIRE DEFAULT COPY BLOCKS
  // --------------------------------------------------------------------------
  'rfp.hero.badge': {
    id: 'rfp.hero.badge',
    section: 'catering',
    label: 'RFP Hero Header Kicker Badge',
    content: 'Multi-Truck Bidding Network · Event RFP Portal',
  },
  'rfp.hero.title': {
    id: 'rfp.hero.title',
    section: 'catering',
    label: 'RFP Hero Headline',
    content: 'Effortless Food Truck Catering & Event Bids',
  },
  'rfp.hero.subtitle': {
    id: 'rfp.hero.subtitle',
    section: 'catering',
    label: 'RFP Hero Subtitle ("Your request is formatted...")',
    content: 'Fill out our streamlined 5-step questionnaire. Your request is formatted into an event-driven proposal and broadcast to verified local food trucks, who submit transparent, competitive line-item bids directly to your private client portal.',
  },
  'rfp.hero.trust1': {
    id: 'rfp.hero.trust1',
    section: 'catering',
    label: 'RFP Hero Trust Badge 1',
    content: '100% Free For Event Organizers',
  },
  'rfp.hero.trust2': {
    id: 'rfp.hero.trust2',
    section: 'catering',
    label: 'RFP Hero Trust Badge 2',
    content: 'Health & Fire Permitted Fleet',
  },
  'rfp.hero.trust3': {
    id: 'rfp.hero.trust3',
    section: 'catering',
    label: 'RFP Hero Trust Badge 3',
    content: 'Multi-Shift & Volume Scheduling',
  },
  'rfp.hero.trust4': {
    id: 'rfp.hero.trust4',
    section: 'catering',
    label: 'RFP Hero Trust Badge 4',
    content: 'Token-Protected Client Vault',
  },
  'rfp.tabs.new_btn': {
    id: 'rfp.tabs.new_btn',
    section: 'catering',
    label: 'RFP Tab New Inquiry Button',
    content: 'Submit Catering Request',
  },
  'rfp.tabs.lookup_btn': {
    id: 'rfp.tabs.lookup_btn',
    section: 'catering',
    label: 'RFP Tab Lookup Existing Button',
    content: 'Search Your Catering Request',
  },
  'rfp.lookup.title': {
    id: 'rfp.lookup.title',
    section: 'catering',
    label: 'RFP Lookup Title',
    content: 'Find Your Catering Request & Proposals',
  },
  'rfp.lookup.subtitle': {
    id: 'rfp.lookup.subtitle',
    section: 'catering',
    label: 'RFP Lookup Subtitle',
    content: 'Enter your email address, inquiry ID, or private access token below to open your live comparison matrix.',
  },
  'rfp.stepper.step1.title': {
    id: 'rfp.stepper.step1.title',
    section: 'catering',
    label: 'RFP Stepper Header Step 1',
    content: '1. Event Foundation & Type',
  },
  'rfp.stepper.step2.title': {
    id: 'rfp.stepper.step2.title',
    section: 'catering',
    label: 'RFP Stepper Header Step 2',
    content: '2. Location & Attendance Parameters',
  },
  'rfp.stepper.step3.title': {
    id: 'rfp.stepper.step3.title',
    section: 'catering',
    label: 'RFP Stepper Header Step 3',
    content: '3. Budget',
  },
  'rfp.stepper.step4.title': {
    id: 'rfp.stepper.step4.title',
    section: 'catering',
    label: 'RFP Stepper Header Step 4',
    content: '4. Logistics & Operations Override',
  },
  'rfp.stepper.step5.title': {
    id: 'rfp.stepper.step5.title',
    section: 'catering',
    label: 'RFP Stepper Header Step 5',
    content: '5. Organizer Contact Verification',
  },
  'rfp.tab.step1': {
    id: 'rfp.tab.step1',
    section: 'catering',
    label: 'RFP Tab Step 1 Label',
    content: 'Foundation',
  },
  'rfp.tab.step2': {
    id: 'rfp.tab.step2',
    section: 'catering',
    label: 'RFP Tab Step 2 Label',
    content: 'Location',
  },
  'rfp.tab.step3': {
    id: 'rfp.tab.step3',
    section: 'catering',
    label: 'RFP Tab Step 3 Label',
    content: 'Budget',
  },
  'rfp.tab.step4': {
    id: 'rfp.tab.step4',
    section: 'catering',
    label: 'RFP Tab Step 4 Label',
    content: 'Logistics',
  },
  'rfp.tab.step5': {
    id: 'rfp.tab.step5',
    section: 'catering',
    label: 'RFP Tab Step 5 Label',
    content: 'Review',
  },
  'rfp.step1.designation.label': {
    id: 'rfp.step1.designation.label',
    section: 'catering',
    label: 'Step 1 Designation Label',
    content: 'Event Designation Selector',
  },
  'rfp.step1.designation.subtext': {
    id: 'rfp.step1.designation.subtext',
    section: 'catering',
    label: 'Step 1 Designation Subtext',
    content: 'Initialized based on portal click',
  },
  'rfp.step1.private.title': {
    id: 'rfp.step1.private.title',
    section: 'catering',
    label: 'Step 1 Private Event Card Title',
    content: 'Private Event',
  },
  'rfp.step1.private.badge': {
    id: 'rfp.step1.private.badge',
    section: 'catering',
    label: 'Step 1 Private Event Badge',
    content: 'Host Pays',
  },
  'rfp.step1.private.desc': {
    id: 'rfp.step1.private.desc',
    section: 'catering',
    label: 'Step 1 Private Event Description',
    content: 'Host pays for guests (corporate events, weddings, parties).',
  },
  'rfp.step1.private.feature': {
    id: 'rfp.step1.private.feature',
    section: 'catering',
    label: 'Step 1 Private Event Feature Bullet',
    content: 'All-inclusive invoice & headcount quotes',
  },
  'rfp.step1.public.title': {
    id: 'rfp.step1.public.title',
    section: 'catering',
    label: 'Step 1 Public Event Card Title',
    content: 'Public Event',
  },
  'rfp.step1.public.badge': {
    id: 'rfp.step1.public.badge',
    section: 'catering',
    label: 'Step 1 Public Event Badge',
    content: 'Guests Pay',
  },
  'rfp.step1.public.desc': {
    id: 'rfp.step1.public.desc',
    section: 'catering',
    label: 'Step 1 Public Event Description',
    content: 'Guests buy directly from trucks (festivals, markets, schools).',
  },
  'rfp.step1.public.feature': {
    id: 'rfp.step1.public.feature',
    section: 'catering',
    label: 'Step 1 Public Event Feature Bullet',
    content: 'Individual window sales or minimum guarantee',
  },
  'rfp.step1.format.label': {
    id: 'rfp.step1.format.label',
    section: 'catering',
    label: 'Step 1 Format Dropdown Label',
    content: 'Specific Event Format',
  },
  'rfp.step1.date.label': {
    id: 'rfp.step1.date.label',
    section: 'catering',
    label: 'Step 1 Date Picker Label',
    content: 'Event Date Selection',
  },
  'rfp.step1.date.past_badge': {
    id: 'rfp.step1.date.past_badge',
    section: 'catering',
    label: 'Step 1 Past Dates Disabled Badge',
    content: 'Past Dates Strictly Disabled',
  },
  'rfp.step1.date.notice_title': {
    id: 'rfp.step1.date.notice_title',
    section: 'catering',
    label: 'Step 1 Advance Scheduling Notice Title',
    content: 'Advance Scheduling Notice',
  },
  'rfp.step1.date.notice_desc': {
    id: 'rfp.step1.date.notice_desc',
    section: 'catering',
    label: 'Step 1 Advance Scheduling Notice Description',
    content: 'Food trucks need 24-48 hours minimum notice for prep and health compliance filing. Dates prior to today are blocked.',
  },
  'rfp.step1.timing.title': {
    id: 'rfp.step1.timing.title',
    section: 'catering',
    label: 'Step 1 Timing Matrix Title',
    content: 'Service Timing Matrix',
  },
  'rfp.step1.timing.desc': {
    id: 'rfp.step1.timing.desc',
    section: 'catering',
    label: 'Step 1 Timing Matrix Subtitle',
    content: 'Configure primary service hours and optional extra non-continuous shifts.',
  },
  'rfp.step1.timing.add_btn': {
    id: 'rfp.step1.timing.add_btn',
    section: 'catering',
    label: 'Step 1 Add Extra Shift Button',
    content: 'Add Extra Time Slot',
  },
  'rfp.step1.timing.extra_label': {
    id: 'rfp.step1.timing.extra_label',
    section: 'catering',
    label: 'Step 1 Extra Shifts Label',
    content: 'Additional Food Service Shift',
  },
  'rfp.step2.address.label': {
    id: 'rfp.step2.address.label',
    section: 'catering',
    label: 'Step 2 Address Section Title',
    content: 'Full Event Venue & Service Address',
  },
  'rfp.step2.address.subtext': {
    id: 'rfp.step2.address.subtext',
    section: 'catering',
    label: 'Step 2 Address Subtext',
    content: 'Real-time Typeahead & CASS Normalization',
  },
  'rfp.step2.attendance.label': {
    id: 'rfp.step2.attendance.label',
    section: 'catering',
    label: 'Step 2 Headcount Label',
    content: 'Estimated Attendance / Crowd Headcount',
  },
  'rfp.step2.attendance.subtext': {
    id: 'rfp.step2.attendance.subtext',
    section: 'catering',
    label: 'Step 2 Headcount Subtext',
    content: 'Target guest count for fleet sizing',
  },
  'rfp.step2.attendance.rec_title': {
    id: 'rfp.step2.attendance.rec_title',
    section: 'catering',
    label: 'Step 2 Recommendation Title',
    content: 'Fleet Capacity Recommendation:',
  },
  'rfp.step2.attendance.rec_desc': {
    id: 'rfp.step2.attendance.rec_desc',
    section: 'catering',
    label: 'Step 2 Recommendation Description',
    content: 'Standard food trucks comfortably serve 60-100 meals per hour. Staging multiple trucks prevents long lines and accommodates diverse dietary preferences.',
  },
  'rfp.step3.budget.label': {
    id: 'rfp.step3.budget.label',
    section: 'catering',
    label: 'Step 3 Budget Selector Label',
    content: 'Budget Allocation Method',
  },
  'rfp.step3.budget_total.title': {
    id: 'rfp.step3.budget_total.title',
    section: 'catering',
    label: 'Step 3 Total Fixed Budget Title',
    content: 'Total Budget',
  },
  'rfp.step3.budget_total.badge': {
    id: 'rfp.step3.budget_total.badge',
    section: 'catering',
    label: 'Step 3 Total Fixed Budget Badge',
    content: 'Global Budget Cap',
  },
  'rfp.step3.budget_total.desc': {
    id: 'rfp.step3.budget_total.desc',
    section: 'catering',
    label: 'Step 3 Total Fixed Budget Description',
    content: 'You specify the total amount available to spend on food truck catering (e.g. $2,500 total).',
  },
  'rfp.step3.budget_per_person.title': {
    id: 'rfp.step3.budget_per_person.title',
    section: 'catering',
    label: 'Step 3 Budget Per Person Title',
    content: 'Budget Per Person',
  },
  'rfp.step3.budget_per_person.badge': {
    id: 'rfp.step3.budget_per_person.badge',
    section: 'catering',
    label: 'Step 3 Budget Per Person Badge',
    content: 'Cost-Per-Head Target',
  },
  'rfp.step3.budget_per_person.desc': {
    id: 'rfp.step3.budget_per_person.desc',
    section: 'catering',
    label: 'Step 3 Budget Per Person Description',
    content: 'You establish a target price per meal or attendee voucher (e.g. $25.00 per person).',
  },
  'rfp.step3.budget_none.title': {
    id: 'rfp.step3.budget_none.title',
    section: 'catering',
    label: 'Step 3 No Budget Specified Title',
    content: 'No Budget Specified',
  },
  'rfp.step3.budget_none.badge': {
    id: 'rfp.step3.budget_none.badge',
    section: 'catering',
    label: 'Step 3 No Budget Specified Badge',
    content: 'Open Quotes',
  },
  'rfp.step3.budget_none.desc': {
    id: 'rfp.step3.budget_none.desc',
    section: 'catering',
    label: 'Step 3 No Budget Specified Description',
    content: 'Leave budget open and let food trucks propose their standard catering packages and menu pricing.',
  },
  'rfp.step3.amount_total.label': {
    id: 'rfp.step3.amount_total.label',
    section: 'catering',
    label: 'Step 3 Currency Total Input Label',
    content: 'Global Total Event Budget ($)',
  },
  'rfp.step3.amount_per_person.label': {
    id: 'rfp.step3.amount_per_person.label',
    section: 'catering',
    label: 'Step 3 Currency Per Person Input Label',
    content: 'Target Price Per Person ($)',
  },
  'rfp.step3.calc.title': {
    id: 'rfp.step3.calc.title',
    section: 'catering',
    label: 'Step 3 Financial Summary Widget Title',
    content: 'Calculated Financial Summary:',
  },
  'rfp.step3.dietary.label': {
    id: 'rfp.step3.dietary.label',
    section: 'catering',
    label: 'Step 3 Dietary Checklist Label',
    content: 'Dietary Accommodations Checklist',
  },
  'rfp.step4.parking.label': {
    id: 'rfp.step4.parking.label',
    section: 'catering',
    label: 'Step 4 Parking Section Label',
    content: 'Parking & Site Accessibility Layout',
  },
  'rfp.step4.parking.desc': {
    id: 'rfp.step4.parking.desc',
    section: 'catering',
    label: 'Step 4 Parking Section Description',
    content: 'Describe physical parking layout, surface type (asphalt, gravel, grass), stall dimensions, or overhead clearance.',
  },
  'rfp.step4.logistics.label': {
    id: 'rfp.step4.logistics.label',
    section: 'catering',
    label: 'Step 4 Logistics Section Label',
    content: 'Special Logistics & Load-In Instructions',
  },
  'rfp.step4.logistics.desc': {
    id: 'rfp.step4.logistics.desc',
    section: 'catering',
    label: 'Step 4 Logistics Section Description',
    content: 'Detail arrival windows, security gate checkpoints, keycard access codes, or loading dock procedures.',
  },
  'rfp.step4.speed.label': {
    id: 'rfp.step4.speed.label',
    section: 'catering',
    label: 'Step 4 Speed of Service Label',
    content: 'Speed of Service Metrics (Throughput Requirement)',
  },
  'rfp.step4.speed_standard.title': {
    id: 'rfp.step4.speed_standard.title',
    section: 'catering',
    label: 'Step 4 Standard Speed Title',
    content: 'Standard Service Pace',
  },
  'rfp.step4.speed_standard.desc': {
    id: 'rfp.step4.speed_standard.desc',
    section: 'catering',
    label: 'Step 4 Standard Speed Description',
    content: 'Made-to-order culinary preparation with natural crowd flow (45-60 seconds per order).',
  },
  'rfp.step4.speed_fast.title': {
    id: 'rfp.step4.speed_fast.title',
    section: 'catering',
    label: 'Step 4 High Volume Speed Title',
    content: 'Fast Service / High Volume Crowd',
  },
  'rfp.step4.speed_fast.badge': {
    id: 'rfp.step4.speed_fast.badge',
    section: 'catering',
    label: 'Step 4 High Volume Speed Badge',
    content: 'Express Line',
  },
  'rfp.step4.speed_fast.desc': {
    id: 'rfp.step4.speed_fast.desc',
    section: 'catering',
    label: 'Step 4 High Volume Speed Description',
    content: 'Pre-packaged bento/boxes, dual serving windows, and accelerated throughput for tight 45-minute lunch breaks.',
  },
  'rfp.step4.special.label': {
    id: 'rfp.step4.special.label',
    section: 'catering',
    label: 'Step 4 Special Request Label',
    content: 'Special Request Canvas',
  },
  'rfp.step4.special.desc': {
    id: 'rfp.step4.special.desc',
    section: 'catering',
    label: 'Step 4 Special Request Description',
    content: 'Open canvas for custom culinary requests, specific vehicle sizes, theme requirements, or beverage pairings.',
  },
  'rfp.step5.contact.label': {
    id: 'rfp.step5.contact.label',
    section: 'catering',
    label: 'Step 5 Contact Section Label',
    content: 'Primary Organizer Identity & Verification',
  },
  'rfp.step5.name.label': {
    id: 'rfp.step5.name.label',
    section: 'catering',
    label: 'Step 5 Organizer Name Field Label',
    content: 'Organizer Full Name',
  },
  'rfp.step5.org.label': {
    id: 'rfp.step5.org.label',
    section: 'catering',
    label: 'Step 5 Organization Field Label',
    content: 'Company / Organization Name (Optional)',
  },
  'rfp.step5.email.label': {
    id: 'rfp.step5.email.label',
    section: 'catering',
    label: 'Step 5 Email Field Label',
    content: 'Primary Contact Email',
  },
  'rfp.step5.phone.label': {
    id: 'rfp.step5.phone.label',
    section: 'catering',
    label: 'Step 5 Phone Field Label',
    content: 'Mobile Phone Number',
  },
  'rfp.step5.review.title': {
    id: 'rfp.step5.review.title',
    section: 'catering',
    label: 'Step 5 Summary Review Card Title',
    content: 'Layered RFP Summary Review',
  },
  'rfp.step5.review.badge': {
    id: 'rfp.step5.review.badge',
    section: 'catering',
    label: 'Step 5 Summary Review Badge',
    content: 'Ready to Dispatch',
  },
  'rfp.nav.prev': {
    id: 'rfp.nav.prev',
    section: 'catering',
    label: 'RFP Navigation Previous Step Button',
    content: 'Previous Step',
  },
  'rfp.nav.submit': {
    id: 'rfp.nav.submit',
    section: 'catering',
    label: 'RFP Navigation Submit Button',
    content: 'Submit Request to Truck Network',
  },
};

const SITE_COPY_CACHE_KEY = 'cft_site_copy_cms_cache_v1';
const SITE_COPY_TTL_MS = 10 * 60 * 1000; // 10 minutes
let sharedCopyBlocks: Record<string, SiteCopyBlock> | null = null;
let sharedCopyFetchedAt = 0;
let sharedCopyFetchPromise: Promise<Record<string, SiteCopyBlock>> | null = null;
const blockListeners = new Set<(blocks: Record<string, SiteCopyBlock>) => void>();

function readCachedCopyBlocks(): Record<string, SiteCopyBlock> {
  if (sharedCopyBlocks) return sharedCopyBlocks;
  try {
    const raw = typeof window !== 'undefined' ? localStorage.getItem(SITE_COPY_CACHE_KEY) : null;
    if (raw) {
      const parsed = JSON.parse(raw);
      if (parsed && typeof parsed.blocks === 'object') {
        const merged: Record<string, SiteCopyBlock> = { ...DEFAULT_SITE_COPY_BLOCKS, ...parsed.blocks };
        sharedCopyBlocks = merged;
        sharedCopyFetchedAt = Number(parsed.fetchedAt || 0);
        return merged;
      }
    }
  } catch {
    // ignore storage errors
  }
  const defaults: Record<string, SiteCopyBlock> = { ...DEFAULT_SITE_COPY_BLOCKS };
  sharedCopyBlocks = defaults;
  return defaults;
}

function persistCopyBlocks(blocks: Record<string, SiteCopyBlock>, fetchedAt: number = Date.now()) {
  sharedCopyBlocks = blocks;
  sharedCopyFetchedAt = fetchedAt;
  try {
    if (typeof window !== 'undefined') {
      localStorage.setItem(SITE_COPY_CACHE_KEY, JSON.stringify({ blocks, fetchedAt }));
    }
  } catch {
    // ignore storage quota errors
  }
  blockListeners.forEach((cb) => {
    try {
      cb(blocks);
    } catch {
      // ignore listener errors
    }
  });
}

async function ensureSharedCopyLoaded(force: boolean = false): Promise<Record<string, SiteCopyBlock>> {
  const cached = readCachedCopyBlocks();
  if (!force && sharedCopyFetchedAt > 0 && Date.now() - sharedCopyFetchedAt < SITE_COPY_TTL_MS) {
    return cached;
  }
  if (!force && sharedCopyFetchPromise) {
    return sharedCopyFetchPromise;
  }
  sharedCopyFetchPromise = (async () => {
    try {
      const snap = await getDocs(collection(db, SITE_COPY_COLLECTION));
      const merged: Record<string, SiteCopyBlock> = { ...DEFAULT_SITE_COPY_BLOCKS };
      snap.docs.forEach((docSnap) => {
        if (docSnap.exists()) {
          const data = docSnap.data();
          if (data && typeof data.content === 'string' && data.content.trim() !== '' && data.content !== docSnap.id) {
            merged[docSnap.id] = {
              ...(DEFAULT_SITE_COPY_BLOCKS[docSnap.id] || { id: docSnap.id, section: 'general', label: docSnap.id, content: data.content }),
              ...data,
              id: docSnap.id,
            } as SiteCopyBlock;
          }
        }
      });
      persistCopyBlocks(merged, Date.now());
      return merged;
    } catch (err) {
      console.warn('Site Copy CMS shared fetch warning (using defaults/cache):', err);
      sharedCopyFetchedAt = Date.now();
      return cached;
    } finally {
      sharedCopyFetchPromise = null;
    }
  })();
  return sharedCopyFetchPromise;
}

export const siteCopyService = {
  /**
   * Subscribe to a specific copy block using a single shared cached store
   * (eliminates 50+ per-component onSnapshot listeners and never leaks raw copyKey strings)
   */
  subscribeToCopyBlock(
    copyKey: string,
    callback: (block: SiteCopyBlock) => void,
    defaultFallback?: string
  ): () => void {
    const buildBlock = (blocks: Record<string, SiteCopyBlock>): SiteCopyBlock => {
      const fromStore = blocks[copyKey];
      const fallbackContent = defaultFallback || DEFAULT_SITE_COPY_BLOCKS[copyKey]?.content || '';
      if (fromStore && typeof fromStore.content === 'string' && fromStore.content.trim() !== '' && fromStore.content !== copyKey) {
        return fromStore;
      }
      return {
        id: copyKey,
        section: DEFAULT_SITE_COPY_BLOCKS[copyKey]?.section || 'general',
        label: DEFAULT_SITE_COPY_BLOCKS[copyKey]?.label || copyKey,
        content: fallbackContent,
      };
    };

    const cached = readCachedCopyBlocks();
    callback(buildBlock(cached));

    const listener = (blocks: Record<string, SiteCopyBlock>) => {
      callback(buildBlock(blocks));
    };
    blockListeners.add(listener);

    ensureSharedCopyLoaded().catch(() => {});

    return () => {
      blockListeners.delete(listener);
    };
  },

  /**
   * Subscribe to ALL site copy blocks for the CMS Studio dashboard
   */
  subscribeToAllCopyBlocks(callback: (blocks: Record<string, SiteCopyBlock>) => void): () => void {
    const colRef = collection(db, SITE_COPY_COLLECTION);
    return onSnapshot(
      colRef,
      (snap) => {
        const result: Record<string, SiteCopyBlock> = { ...DEFAULT_SITE_COPY_BLOCKS };
        snap.docs.forEach((docSnap) => {
          if (docSnap.exists()) {
            result[docSnap.id] = {
              ...DEFAULT_SITE_COPY_BLOCKS[docSnap.id],
              ...docSnap.data(),
              id: docSnap.id,
            } as SiteCopyBlock;
          }
        });
        callback(result);
      },
      (err) => {
        console.warn('Site Copy CMS all-blocks listener warning:', err);
        callback(DEFAULT_SITE_COPY_BLOCKS);
      }
    );
  },

  /**
   * Save / Update a copy block (Super Admin only)
   */
  async updateCopyBlock(copyKey: string, content: string, extra?: Partial<SiteCopyBlock>): Promise<void> {
    const docRef = doc(db, SITE_COPY_COLLECTION, copyKey);
    const existingDefault = DEFAULT_SITE_COPY_BLOCKS[copyKey] || {
      section: 'general',
      label: copyKey,
    };

    await setDoc(
      docRef,
      {
        ...existingDefault,
        ...extra,
        id: copyKey,
        content,
        updatedAt: serverTimestamp(),
      },
      { merge: true }
    );
    const nextBlocks = {
      ...readCachedCopyBlocks(),
      [copyKey]: {
        ...(existingDefault as SiteCopyBlock),
        ...extra,
        id: copyKey,
        content,
      } as SiteCopyBlock,
    };
    persistCopyBlocks(nextBlocks, Date.now());
  },

  /**
   * Reset a single copy block to system default
   */
  async resetCopyBlock(copyKey: string): Promise<void> {
    const docRef = doc(db, SITE_COPY_COLLECTION, copyKey);
    try {
      await deleteDoc(docRef);
    } catch {
      const defaultBlock = DEFAULT_SITE_COPY_BLOCKS[copyKey];
      if (defaultBlock) {
        await this.updateCopyBlock(copyKey, defaultBlock.content, defaultBlock);
      }
    }
    const nextBlocks = { ...readCachedCopyBlocks() };
    if (DEFAULT_SITE_COPY_BLOCKS[copyKey]) {
      nextBlocks[copyKey] = DEFAULT_SITE_COPY_BLOCKS[copyKey];
    } else {
      delete nextBlocks[copyKey];
    }
    persistCopyBlocks(nextBlocks, Date.now());
  },

  /**
   * Reset all catering RFP copy blocks back to platform defaults
   * Deleting documents in Firestore causes live onSnapshot listeners to immediately
   * revert each EditableText component back to its built-in default copy.
   */
  async resetAllRfpCopy(): Promise<number> {
    const colRef = collection(db, SITE_COPY_COLLECTION);
    const snap = await getDocs(colRef);
    let resetCount = 0;
    const deletePromises: Promise<void>[] = [];

    snap.docs.forEach((docSnap) => {
      if (docSnap.id.startsWith('rfp.') || docSnap.id.startsWith('catering.')) {
        deletePromises.push(deleteDoc(doc(db, SITE_COPY_COLLECTION, docSnap.id)));
        resetCount++;
      }
    });

    await Promise.all(deletePromises);
    return resetCount;
  },

  /**
   * Subscribe to live Navigation Categories configuration
   */
  subscribeToNavCategories(callback: (categories: NavCategoryConfig[]) => void): () => void {
    const docRef = doc(db, SITE_COPY_COLLECTION, NAV_CATEGORIES_DOC_ID);
    return onSnapshot(
      docRef,
      (snap) => {
        if (snap.exists() && Array.isArray(snap.data()?.categories)) {
          callback(snap.data().categories as NavCategoryConfig[]);
        } else {
          callback(DEFAULT_NAV_CATEGORIES);
        }
      },
      (err) => {
        console.warn('Nav Categories listener warning:', err);
        callback(DEFAULT_NAV_CATEGORIES);
      }
    );
  },

  /**
   * Update Navigation Categories configuration
   */
  async updateNavCategories(categories: NavCategoryConfig[]): Promise<void> {
    const docRef = doc(db, SITE_COPY_COLLECTION, NAV_CATEGORIES_DOC_ID);
    await setDoc(
      docRef,
      {
        id: NAV_CATEGORIES_DOC_ID,
        section: 'general',
        label: 'Navigation Categories Configuration',
        categories,
        updatedAt: serverTimestamp(),
      },
      { merge: true }
    );
  },

  /**
   * Reset Navigation Categories back to defaults
   */
  async resetNavCategories(): Promise<void> {
    const docRef = doc(db, SITE_COPY_COLLECTION, NAV_CATEGORIES_DOC_ID);
    try {
      await deleteDoc(docRef);
    } catch {
      await this.updateNavCategories(DEFAULT_NAV_CATEGORIES);
    }
  }
};

export interface NavCategoryConfig {
  id: string;
  name: string;
  icon: string;
  visible: boolean;
  order: number;
}

export const NAV_CATEGORIES_DOC_ID = 'config.nav_categories';

export const DEFAULT_NAV_CATEGORIES: NavCategoryConfig[] = [
  { id: 'core-ops', name: 'Core Operations', icon: 'Truck', visible: true, order: 0 },
  { id: 'marketing-crm', name: 'Marketing & CRM', icon: 'Share2', visible: true, order: 1 },
  { id: 'financials', name: 'Financials', icon: 'BarChart2', visible: true, order: 2 },
  { id: 'support', name: 'Support', icon: 'ShieldCheck', visible: true, order: 3 },
];
