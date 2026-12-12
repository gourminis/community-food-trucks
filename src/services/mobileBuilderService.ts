import { doc, getDoc, setDoc, onSnapshot, serverTimestamp } from 'firebase/firestore';
import { db } from '../firebase';

export type MobilePageKey = 'home' | 'explore' | 'catering' | 'truck_detail' | 'portal';
export type MobileLayoutVariant = 'stack' | 'bento_2col' | 'carousel' | 'compact_list';
export type MobileAccentTone = 'amber' | 'indigo' | 'emerald' | 'rose' | 'slate';
export type MobileDevicePresetId = 'iphone_16_pro' | 'iphone_se' | 'pixel_9_pro' | 'galaxy_ultra';

export interface MobileDeviceSpec {
  id: MobileDevicePresetId;
  name: string;
  width: number;
  height: number;
  safeAreaTop: number;
  safeAreaBottom: number;
  notchStyle: 'dynamic_island' | 'classic_bezel' | 'punch_hole';
}

export const MOBILE_DEVICE_SPECS: Record<MobileDevicePresetId, MobileDeviceSpec> = {
  iphone_16_pro: {
    id: 'iphone_16_pro',
    name: 'iPhone 16 Pro',
    width: 393,
    height: 852,
    safeAreaTop: 48,
    safeAreaBottom: 28,
    notchStyle: 'dynamic_island',
  },
  iphone_se: {
    id: 'iphone_se',
    name: 'iPhone SE (Compact)',
    width: 375,
    height: 667,
    safeAreaTop: 24,
    safeAreaBottom: 16,
    notchStyle: 'classic_bezel',
  },
  pixel_9_pro: {
    id: 'pixel_9_pro',
    name: 'Pixel 9 Pro',
    width: 412,
    height: 892,
    safeAreaTop: 36,
    safeAreaBottom: 24,
    notchStyle: 'punch_hole',
  },
  galaxy_ultra: {
    id: 'galaxy_ultra',
    name: 'Max / Ultra (430px)',
    width: 430,
    height: 932,
    safeAreaTop: 44,
    safeAreaBottom: 28,
    notchStyle: 'punch_hole',
  },
};

export interface MobileBlockConfig {
  id: string;
  type: string;
  title: string;
  subtitle?: string;
  enabled: boolean;
  layoutVariant: MobileLayoutVariant;
  scaleMultiplier: number; // 0.80 to 1.30
  paddingY: number; // 8 to 32
  bannerHeightPx: number; // 110 to 260
  accentTone: MobileAccentTone;
  badgeText?: string;
  ctaLabel?: string;
}

export interface MobileBottomNavTab {
  id: string;
  label: string;
  icon: 'Home' | 'Compass' | 'UtensilsCrossed' | 'Truck' | 'ShieldCheck';
  route: string;
  enabled: boolean;
}

export interface MobilePhysicsConfig {
  fontScale: number; // 0.85 to 1.25
  cardRadiusPx: number; // 8 to 32
  blockGapPx: number; // 8 to 28
  screenPaddingPx: number; // 10 to 24
  topBarHeightPx: number; // 44 to 58
  bottomNavHeightPx: number; // 54 to 68
  stickyCapEnforcement: boolean; // Enforce <= 15% of viewport height
  minTouchTargetPx: number; // 44 or 48
  springStiffness: number; // 260 to 420
  springDamping: number; // 22 to 36
}

export interface MobileSiteConfig {
  version: number;
  mobileThemeEnabled: boolean;
  autoRedirectMobileVisitors: boolean;
  showDesktopPhoneFrame: boolean;
  activePresetId: 'high_convert_catering' | 'map_first_finder' | 'compact_bento' | 'festival_mode' | 'custom';
  defaultDeviceId: MobileDevicePresetId;
  globalPhysics: MobilePhysicsConfig;
  bottomNavTabs: MobileBottomNavTab[];
  pages: Record<MobilePageKey, MobileBlockConfig[]>;
  updatedAt?: string;
  updatedBy?: string;
}

const STORAGE_KEY = 'bellevue_mobile_builder_config_v1';
const DESKTOP_OVERRIDE_SESSION_KEY = 'bellevue_prefer_desktop_site';

export const DEFAULT_BOTTOM_NAV_TABS: MobileBottomNavTab[] = [
  { id: 'tab_home', label: 'Gateway', icon: 'Home', route: '/m', enabled: true },
  { id: 'tab_explore', label: 'Live Map', icon: 'Compass', route: '/m/explore', enabled: true },
  { id: 'tab_catering', label: 'Catering', icon: 'UtensilsCrossed', route: '/m/catering', enabled: true },
  { id: 'tab_trucks', label: 'Trucks', icon: 'Truck', route: '/m/trucks', enabled: true },
  { id: 'tab_portal', label: 'Driver Ops', icon: 'ShieldCheck', route: '/m/portal', enabled: true },
];

export const DEFAULT_MOBILE_PAGES: Record<MobilePageKey, MobileBlockConfig[]> = {
  home: [
    {
      id: 'home_hero_banner',
      type: 'hero_banner',
      title: 'Bellevue Street Food & Catering Network',
      subtitle: 'Book verified food trucks for corporate catering, private parties, public festivals, or track live lunch stops.',
      enabled: true,
      layoutVariant: 'stack',
      scaleMultiplier: 1.0,
      paddingY: 16,
      bannerHeightPx: 180,
      accentTone: 'amber',
      badgeText: '50+ Verified Trucks · King County Permitted',
      ctaLabel: 'Get Instant Catering Quote',
    },
    {
      id: 'home_instant_estimator',
      type: 'instant_catering_estimator',
      title: '60-Second Catering Price Estimator',
      subtitle: 'Slide guest count & per-person budget to calculate instant fleet match.',
      enabled: true,
      layoutVariant: 'stack',
      scaleMultiplier: 1.0,
      paddingY: 16,
      bannerHeightPx: 140,
      accentTone: 'indigo',
      ctaLabel: 'Lock In Estimate & Request Bids',
    },
    {
      id: 'home_gateway_funnels',
      type: 'gateway_cards',
      title: 'Choose Your Mobile Experience',
      subtitle: 'Direct portals for diners, event planners, property hosts, and vendors.',
      enabled: true,
      layoutVariant: 'bento_2col',
      scaleMultiplier: 1.0,
      paddingY: 14,
      bannerHeightPx: 130,
      accentTone: 'amber',
    },
    {
      id: 'home_live_today_strip',
      type: 'live_today_carousel',
      title: 'Rolling Today Near You',
      subtitle: 'Swipe live food trucks parked across Bellevue & Eastside hubs.',
      enabled: true,
      layoutVariant: 'carousel',
      scaleMultiplier: 1.0,
      paddingY: 14,
      bannerHeightPx: 150,
      accentTone: 'emerald',
      ctaLabel: 'Open Live Map',
    },
    {
      id: 'home_trust_compliance',
      type: 'trust_proof_strip',
      title: 'Enterprise & Event Ready Compliance',
      subtitle: '$2M COI Insurance · Health & Fire Permitted · Fast High-Volume Service',
      enabled: true,
      layoutVariant: 'compact_list',
      scaleMultiplier: 0.95,
      paddingY: 12,
      bannerHeightPx: 120,
      accentTone: 'slate',
    },
  ],
  explore: [
    {
      id: 'explore_search_voice',
      type: 'search_and_cuisine_bar',
      title: 'Search & Voice Craving Filter',
      subtitle: 'Filter by taco, BBQ, vegan, or city hub in one tap.',
      enabled: true,
      layoutVariant: 'carousel',
      scaleMultiplier: 1.0,
      paddingY: 10,
      bannerHeightPx: 120,
      accentTone: 'indigo',
    },
    {
      id: 'explore_interactive_map',
      type: 'map_viewport_sheet',
      title: 'Interactive GPS Map & Physics Sheet',
      subtitle: 'Drag the bottom sheet between Peek, Half, and Full Roster.',
      enabled: true,
      layoutVariant: 'stack',
      scaleMultiplier: 1.0,
      paddingY: 12,
      bannerHeightPx: 240,
      accentTone: 'amber',
    },
    {
      id: 'explore_schedule_cards',
      type: 'schedule_roster_list',
      title: 'Scheduled Stops & Active Fleet',
      subtitle: 'Tap any truck for live menu, directions, or window reviews.',
      enabled: true,
      layoutVariant: 'stack',
      scaleMultiplier: 1.0,
      paddingY: 14,
      bannerHeightPx: 140,
      accentTone: 'emerald',
    },
  ],
  catering: [
    {
      id: 'catering_trust_header',
      type: 'catering_hero_badge',
      title: 'Multi-Truck Event & Catering RFP',
      subtitle: 'One 60-second request dispatches to all matching permitted trucks.',
      enabled: true,
      layoutVariant: 'stack',
      scaleMultiplier: 1.0,
      paddingY: 14,
      bannerHeightPx: 140,
      accentTone: 'indigo',
      badgeText: '100% Free For Organizers · Itemized Quotes',
    },
    {
      id: 'catering_event_type_selector',
      type: 'catering_category_pills',
      title: 'Event Category & Service Format',
      subtitle: 'Toggle between Private Corporate/Wedding Catering and Public Festivals.',
      enabled: true,
      layoutVariant: 'bento_2col',
      scaleMultiplier: 1.0,
      paddingY: 12,
      bannerHeightPx: 120,
      accentTone: 'amber',
    },
    {
      id: 'catering_swipe_wizard',
      type: 'catering_interactive_wizard',
      title: 'Thumb-Zone Quote Builder',
      subtitle: 'Interactive sliders for guest headcount, per-person budget, dietary tags, and date.',
      enabled: true,
      layoutVariant: 'stack',
      scaleMultiplier: 1.0,
      paddingY: 16,
      bannerHeightPx: 200,
      accentTone: 'indigo',
      ctaLabel: 'Dispatch Quote to Fleet',
    },
    {
      id: 'catering_faq_proof',
      type: 'catering_guarantee_cards',
      title: 'Speed-of-Service & COI Guarantees',
      subtitle: 'How our fleet serves 100 to 2,500+ guests in under 90 minutes.',
      enabled: true,
      layoutVariant: 'compact_list',
      scaleMultiplier: 0.95,
      paddingY: 12,
      bannerHeightPx: 120,
      accentTone: 'emerald',
    },
  ],
  truck_detail: [
    {
      id: 'truck_hero_profile',
      type: 'truck_profile_header',
      title: 'Truck Cover, Cuisine & Live Status',
      subtitle: 'High-contrast truck header with Favorite, Alert Bell, and Share.',
      enabled: true,
      layoutVariant: 'stack',
      scaleMultiplier: 1.0,
      paddingY: 16,
      bannerHeightPx: 190,
      accentTone: 'amber',
    },
    {
      id: 'truck_quick_actions',
      type: 'truck_action_dock',
      title: 'Window QR Review & Direct Catering Dock',
      subtitle: '1-tap buttons to leave a window review, book this truck, or chat.',
      enabled: true,
      layoutVariant: 'bento_2col',
      scaleMultiplier: 1.0,
      paddingY: 12,
      bannerHeightPx: 120,
      accentTone: 'indigo',
    },
    {
      id: 'truck_menu_showcase',
      type: 'truck_menu_list',
      title: 'Interactive Menu & Dietary Tags',
      subtitle: 'Category-filtered dishes with prices and high-res photos.',
      enabled: true,
      layoutVariant: 'stack',
      scaleMultiplier: 1.0,
      paddingY: 14,
      bannerHeightPx: 150,
      accentTone: 'emerald',
    },
    {
      id: 'truck_upcoming_stops',
      type: 'truck_schedule_strip',
      title: 'Upcoming Bellevue Stops',
      subtitle: 'Where to find this truck next with 1-tap Google Maps directions.',
      enabled: true,
      layoutVariant: 'compact_list',
      scaleMultiplier: 1.0,
      paddingY: 14,
      bannerHeightPx: 130,
      accentTone: 'slate',
    },
  ],
  portal: [
    {
      id: 'portal_driver_status',
      type: 'driver_gps_checkin',
      title: 'Driver Shift Check-In & Live GPS Broadcast',
      subtitle: 'Oversized 48px touch controls for kitchen and cab operation.',
      enabled: true,
      layoutVariant: 'stack',
      scaleMultiplier: 1.05,
      paddingY: 16,
      bannerHeightPx: 160,
      accentTone: 'emerald',
      ctaLabel: 'Broadcast Live Location',
    },
    {
      id: 'portal_catering_bids',
      type: 'driver_rfp_feed',
      title: 'Incoming Catering Leads & Quick Bid',
      subtitle: 'Respond to open corporate and private event RFPs from your phone.',
      enabled: true,
      layoutVariant: 'stack',
      scaleMultiplier: 1.0,
      paddingY: 14,
      bannerHeightPx: 150,
      accentTone: 'amber',
    },
    {
      id: 'portal_window_qr',
      type: 'driver_qr_display',
      title: 'Full-Screen Window QR Pass',
      subtitle: 'Show your truck QR code on screen for customers to scan at the window.',
      enabled: true,
      layoutVariant: 'bento_2col',
      scaleMultiplier: 1.0,
      paddingY: 14,
      bannerHeightPx: 150,
      accentTone: 'indigo',
    },
  ],
};

export const DEFAULT_MOBILE_SITE_CONFIG: MobileSiteConfig = {
  version: 1,
  mobileThemeEnabled: false,
  autoRedirectMobileVisitors: true,
  showDesktopPhoneFrame: true,
  activePresetId: 'high_convert_catering',
  defaultDeviceId: 'iphone_16_pro',
  globalPhysics: {
    fontScale: 1.0,
    cardRadiusPx: 20,
    blockGapPx: 14,
    screenPaddingPx: 16,
    topBarHeightPx: 52,
    bottomNavHeightPx: 60,
    stickyCapEnforcement: true,
    minTouchTargetPx: 44,
    springStiffness: 320,
    springDamping: 28,
  },
  bottomNavTabs: DEFAULT_BOTTOM_NAV_TABS,
  pages: DEFAULT_MOBILE_PAGES,
};

export interface MobileTemplatePreset {
  id: MobileSiteConfig['activePresetId'];
  name: string;
  tagline: string;
  description: string;
  badge: string;
  apply: (current: MobileSiteConfig) => MobileSiteConfig;
}

export const MOBILE_TEMPLATE_PRESETS: MobileTemplatePreset[] = [
  {
    id: 'high_convert_catering',
    name: 'High-Convert Catering Engine',
    tagline: 'Lead capture & instant quote first',
    description: 'Prioritizes the 60-second catering estimator and event funnel above the fold with high-contrast amber/indigo CTAs.',
    badge: 'Recommended',
    apply: (current) => ({
      ...current,
      activePresetId: 'high_convert_catering',
      globalPhysics: {
        ...current.globalPhysics,
        fontScale: 1.0,
        cardRadiusPx: 20,
        blockGapPx: 14,
        screenPaddingPx: 16,
      },
      pages: {
        ...DEFAULT_MOBILE_PAGES,
        home: [
          DEFAULT_MOBILE_PAGES.home[0],
          DEFAULT_MOBILE_PAGES.home[1],
          DEFAULT_MOBILE_PAGES.home[2],
          DEFAULT_MOBILE_PAGES.home[3],
          DEFAULT_MOBILE_PAGES.home[4],
        ],
      },
    }),
  },
  {
    id: 'map_first_finder',
    name: 'Map-First Street Food Radar',
    tagline: 'Live trucks & today stops upfront',
    description: 'Brings rolling today trucks and map discovery to the top of the gateway for hungry lunchtime commuters.',
    badge: 'Diner Focus',
    apply: (current) => ({
      ...current,
      activePresetId: 'map_first_finder',
      globalPhysics: {
        ...current.globalPhysics,
        fontScale: 0.98,
        cardRadiusPx: 24,
        blockGapPx: 12,
        screenPaddingPx: 14,
      },
      pages: {
        ...DEFAULT_MOBILE_PAGES,
        home: [
          DEFAULT_MOBILE_PAGES.home[3], // Live today strip first
          DEFAULT_MOBILE_PAGES.home[0], // Hero
          DEFAULT_MOBILE_PAGES.home[2], // Gateway cards
          DEFAULT_MOBILE_PAGES.home[1], // Catering estimator
          DEFAULT_MOBILE_PAGES.home[4], // Trust
        ],
      },
    }),
  },
  {
    id: 'compact_bento',
    name: 'Ultra-Compact Bento Grid',
    tagline: 'Maximum density · Zero wasted scroll',
    description: 'Tightens vertical rhythm, scales cards into 2-column Bento tiles, and fits 30% more actions above the thumb zone.',
    badge: 'High Density',
    apply: (current) => ({
      ...current,
      activePresetId: 'compact_bento',
      globalPhysics: {
        ...current.globalPhysics,
        fontScale: 0.92,
        cardRadiusPx: 14,
        blockGapPx: 10,
        screenPaddingPx: 12,
      },
      pages: {
        ...current.pages,
        home: current.pages.home.map((b) => ({
          ...b,
          scaleMultiplier: 0.92,
          paddingY: 10,
          bannerHeightPx: 130,
          layoutVariant: b.type === 'gateway_cards' ? 'bento_2col' : b.layoutVariant,
        })),
      },
    }),
  },
  {
    id: 'festival_mode',
    name: 'Public Festival & Event Mode',
    tagline: 'Oversized outdoor daylight cards',
    description: 'Boosts typography scale (1.10x), increases touch hitboxes to 48px, and highlights public event lineups and QR scanning.',
    badge: 'Outdoor / Event',
    apply: (current) => ({
      ...current,
      activePresetId: 'festival_mode',
      globalPhysics: {
        ...current.globalPhysics,
        fontScale: 1.1,
        cardRadiusPx: 26,
        blockGapPx: 18,
        screenPaddingPx: 18,
        minTouchTargetPx: 48,
      },
      pages: {
        ...current.pages,
        home: current.pages.home.map((b) => ({
          ...b,
          scaleMultiplier: 1.08,
          paddingY: 18,
        })),
      },
    }),
  },
];

function mergeWithDefaults(partial?: Partial<MobileSiteConfig> | null): MobileSiteConfig {
  if (!partial) return DEFAULT_MOBILE_SITE_CONFIG;
  const mergedPages: Record<MobilePageKey, MobileBlockConfig[]> = { ...DEFAULT_MOBILE_PAGES };

  if (partial.pages) {
    (Object.keys(DEFAULT_MOBILE_PAGES) as MobilePageKey[]).forEach((pageKey) => {
      const incomingList = partial.pages?.[pageKey];
      if (Array.isArray(incomingList) && incomingList.length > 0) {
        mergedPages[pageKey] = incomingList;
      }
    });
  }

  return {
    ...DEFAULT_MOBILE_SITE_CONFIG,
    ...partial,
    mobileThemeEnabled: typeof partial.mobileThemeEnabled === 'boolean' ? partial.mobileThemeEnabled : false,
    globalPhysics: {
      ...DEFAULT_MOBILE_SITE_CONFIG.globalPhysics,
      ...(partial.globalPhysics || {}),
    },
    bottomNavTabs:
      Array.isArray(partial.bottomNavTabs) && partial.bottomNavTabs.length > 0
        ? partial.bottomNavTabs
        : DEFAULT_BOTTOM_NAV_TABS,
    pages: mergedPages,
  };
}

class MobileBuilderService {
  getCachedConfig(): MobileSiteConfig {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) {
        return mergeWithDefaults(JSON.parse(raw));
      }
    } catch {
      // ignore storage errors
    }
    return DEFAULT_MOBILE_SITE_CONFIG;
  }

  async getConfig(): Promise<MobileSiteConfig> {
    try {
      const ref = doc(db, 'system_settings', 'mobile_builder_config');
      const snap = await getDoc(ref);
      if (snap.exists()) {
        const merged = mergeWithDefaults(snap.data() as Partial<MobileSiteConfig>);
        try {
          localStorage.setItem(STORAGE_KEY, JSON.stringify(merged));
        } catch {
          // ignore
        }
        return merged;
      }
    } catch (err) {
      console.warn('MobileBuilderService: Falling back to cached mobile config:', err);
    }
    return this.getCachedConfig();
  }

  subscribeToConfig(callback: (config: MobileSiteConfig) => void): () => void {
    callback(this.getCachedConfig());
    const ref = doc(db, 'system_settings', 'mobile_builder_config');
    return onSnapshot(
      ref,
      (snap) => {
        if (snap.exists()) {
          const merged = mergeWithDefaults(snap.data() as Partial<MobileSiteConfig>);
          try {
            localStorage.setItem(STORAGE_KEY, JSON.stringify(merged));
          } catch {
            // ignore
          }
          callback(merged);
        }
      },
      (err) => {
        console.warn('MobileBuilderService: Snapshot listener fallback:', err);
      }
    );
  }

  async saveConfig(config: MobileSiteConfig, userEmail?: string): Promise<MobileSiteConfig> {
    // Enforce 15% sticky surface cap if stickyCapEnforcement is active
    const device = MOBILE_DEVICE_SPECS[config.defaultDeviceId] || MOBILE_DEVICE_SPECS.iphone_16_pro;
    const maxStickyBudgetPx = Math.floor(device.height * 0.15); // e.g., ~127px on 852px height
    let topBarHeightPx = config.globalPhysics.topBarHeightPx;
    let bottomNavHeightPx = config.globalPhysics.bottomNavHeightPx;

    if (config.globalPhysics.stickyCapEnforcement && topBarHeightPx + bottomNavHeightPx > maxStickyBudgetPx) {
      topBarHeightPx = Math.min(52, Math.floor(maxStickyBudgetPx * 0.45));
      bottomNavHeightPx = Math.min(60, maxStickyBudgetPx - topBarHeightPx);
    }

    const sanitized: MobileSiteConfig = {
      ...config,
      globalPhysics: {
        ...config.globalPhysics,
        topBarHeightPx,
        bottomNavHeightPx,
        minTouchTargetPx: Math.max(44, config.globalPhysics.minTouchTargetPx || 44),
      },
      updatedAt: new Date().toISOString(),
      updatedBy: userEmail || 'Super Admin',
    };

    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(sanitized));
    } catch {
      // ignore
    }

    const ref = doc(db, 'system_settings', 'mobile_builder_config');
    await setDoc(
      ref,
      {
        ...sanitized,
        serverUpdatedAt: serverTimestamp(),
      },
      { merge: true }
    );

    return sanitized;
  }

  async setMobileThemeEnabled(enabled: boolean, userEmail?: string): Promise<MobileSiteConfig> {
    const current = this.getCachedConfig();
    return this.saveConfig(
      {
        ...current,
        mobileThemeEnabled: enabled,
      },
      userEmail
    );
  }

  async resetToFactoryDefault(userEmail?: string): Promise<MobileSiteConfig> {
    return this.saveConfig(DEFAULT_MOBILE_SITE_CONFIG, userEmail);
  }

  isDesktopPreferenceActive(): boolean {
    try {
      return sessionStorage.getItem(DESKTOP_OVERRIDE_SESSION_KEY) === 'true';
    } catch {
      return false;
    }
  }

  setDesktopPreference(preferDesktop: boolean): void {
    try {
      if (preferDesktop) {
        sessionStorage.setItem(DESKTOP_OVERRIDE_SESSION_KEY, 'true');
      } else {
        sessionStorage.removeItem(DESKTOP_OVERRIDE_SESSION_KEY);
      }
    } catch {
      // ignore
    }
  }
}

export const mobileBuilderService = new MobileBuilderService();
