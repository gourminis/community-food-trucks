import { doc, getDoc, setDoc, onSnapshot, serverTimestamp } from 'firebase/firestore';
import { db } from '../firebase';
import { CmsBlock } from '../types';

const CMS_COLLECTION = 'cms_blocks';
const CORPORATE_BIDDING_BLOCK_ID = 'corporate_bidding_callout';

export const NAVIGATION_CONFIG_COLLECTION = 'navigation_config';
export const NAVIGATION_CONFIG_DOC_ID = 'main_nav';

export interface NavItemConfig {
  id: string;
  href: string;
  label: string;
  shortLabel: string;
  icon: string; // Icon key: MapPin, Truck, Building, Calendar, MessageSquare, Store, Radio, Sparkles, UtensilsCrossed
  visible: boolean;
  highlight?: boolean;
}

export interface NavigationCmsConfig {
  brandTitle: string;
  brandSubtitle: string;
  navItems: NavItemConfig[];
  findFoodLabel?: string;
  findFoodShortLabel?: string;
  trucksLabel?: string;
  trucksShortLabel?: string;
  spotsLabel?: string;
  spotsShortLabel?: string;
  cateringLabel?: string;
  cateringShortLabel?: string;
  feedLabel?: string;
  feedShortLabel?: string;
  marketplaceLabel?: string;
  marketplaceShortLabel?: string;
}

export const DEFAULT_CORPORATE_BIDDING_BLOCK: CmsBlock = {
  id: CORPORATE_BIDDING_BLOCK_ID,
  title: 'Corporate Catering & Multi-Truck Bidding Network',
  description: 'Submit your event specifications once. Bellevue\'s premier insured food truck vendors place transparent competitive bids within 24 hours.',
  badge: 'Corporate & Tech Campus Services',
  buttonText: 'Launch Catering RFP',
  buttonLink: '/catering',
  highlightBullets: [
    'Single consolidated master invoice with DOR tax automation',
    'Full COI certificate verification & health permits',
    'Custom dietary menus for 20 to 2,000+ attendees'
  ],
  isActive: true,
};

export const DEFAULT_NAV_ITEMS: NavItemConfig[] = [
  { id: 'home', href: '/', label: 'Home', shortLabel: 'Home', icon: 'Building', visible: true },
  { id: 'spots', href: '/locations', label: 'Spots', shortLabel: 'Spots', icon: 'MapPin', visible: true },
  { id: 'trucks', href: '/trucks', label: 'Trucks', shortLabel: 'Trucks', icon: 'Truck', visible: true },
  { id: 'catering', href: '/catering', label: 'Catering', shortLabel: 'Catering', icon: 'Calendar', visible: true, highlight: true },
  { id: 'classifieds', href: '/classifieds', label: 'Classifieds', shortLabel: 'Classifieds', icon: 'Tag', visible: false },
  { id: 'findFood', href: '/explore', label: 'Find Food', shortLabel: 'Find Food', icon: 'MapPin', visible: false },
  { id: 'feed', href: '/community', label: 'Feed', shortLabel: 'Feed', icon: 'MessageSquare', visible: false },
  { id: 'marketplace', href: '/marketplace', label: 'Marketplace', shortLabel: 'Market', icon: 'Store', visible: false },
];

export const DEFAULT_NAVIGATION_CMS: NavigationCmsConfig = {
  brandTitle: 'Community Food Trucks',
  brandSubtitle: 'Catering & Events',
  navItems: DEFAULT_NAV_ITEMS,
  findFoodLabel: 'Find Food',
  findFoodShortLabel: 'Find Food',
  trucksLabel: 'Trucks',
  trucksShortLabel: 'Trucks',
  spotsLabel: 'Spots',
  spotsShortLabel: 'Spots',
  cateringLabel: 'Catering',
  cateringShortLabel: 'Catering',
  feedLabel: 'Feed',
  feedShortLabel: 'Feed',
  marketplaceLabel: 'Marketplace',
  marketplaceShortLabel: 'Market',
};

export const cmsService = {
  /**
   * Fetch a specific CMS block by ID with default fallback
   */
  async getCmsBlock(blockId: string = CORPORATE_BIDDING_BLOCK_ID): Promise<CmsBlock> {
    try {
      const docRef = doc(db, CMS_COLLECTION, blockId);
      const snap = await getDoc(docRef);
      if (snap.exists()) {
        return {
          id: snap.id,
          ...snap.data()
        } as CmsBlock;
      }
      return DEFAULT_CORPORATE_BIDDING_BLOCK;
    } catch (err) {
      console.warn(`Could not load CMS block ${blockId}, using default:`, err);
      return DEFAULT_CORPORATE_BIDDING_BLOCK;
    }
  },

  /**
   * Subscribe to live updates for a CMS block
   */
  subscribeToCmsBlock(blockId: string = CORPORATE_BIDDING_BLOCK_ID, callback: (block: CmsBlock) => void): () => void {
    const docRef = doc(db, CMS_COLLECTION, blockId);
    return onSnapshot(docRef, (snap) => {
      if (snap.exists()) {
        callback({
          id: snap.id,
          ...snap.data()
        } as CmsBlock);
      } else {
        callback(DEFAULT_CORPORATE_BIDDING_BLOCK);
      }
    }, (err) => {
      console.warn(`CMS block listener warning for ${blockId}:`, err);
      callback(DEFAULT_CORPORATE_BIDDING_BLOCK);
    });
  },

  /**
   * Update a CMS block (Super Admin only)
   */
  async updateCmsBlock(block: Partial<CmsBlock> & { id: string }): Promise<void> {
    const docRef = doc(db, CMS_COLLECTION, block.id);
    await setDoc(docRef, {
      ...block,
      updatedAt: serverTimestamp()
    }, { merge: true });
  },

  /**
   * Subscribe to live Navigation Config updates from 'navigation_config/main_nav'
   */
  subscribeToNavigationCms(callback: (config: NavigationCmsConfig) => void): () => void {
    const docRef = doc(db, NAVIGATION_CONFIG_COLLECTION, NAVIGATION_CONFIG_DOC_ID);
    return onSnapshot(docRef, (snap) => {
      if (snap.exists()) {
        const data = snap.data();
        const rawItems: NavItemConfig[] = Array.isArray(data.navItems) && data.navItems.length > 0 
          ? data.navItems 
          : DEFAULT_NAV_ITEMS;

        const hasHome = rawItems.some((i) => i.id === 'home' || i.href === '/');
        const navItems = hasHome
          ? rawItems
          : [{ id: 'home', href: '/', label: 'Home', shortLabel: 'Home', icon: 'Building', visible: true }, ...rawItems];

        const brandTitle =
          !data.brandTitle || data.brandTitle === 'Bellevue Food Trucks'
            ? DEFAULT_NAVIGATION_CMS.brandTitle
            : data.brandTitle;
        const brandSubtitle =
          !data.brandSubtitle || data.brandSubtitle === 'Street Food Collective' || data.brandSubtitle === 'CFT.'
            ? DEFAULT_NAVIGATION_CMS.brandSubtitle
            : data.brandSubtitle;

        callback({
          ...DEFAULT_NAVIGATION_CMS,
          ...data,
          brandTitle,
          brandSubtitle,
          navItems
        } as NavigationCmsConfig);
      } else {
        callback(DEFAULT_NAVIGATION_CMS);
      }
    }, (err) => {
      console.warn('Navigation Config Firestore listener warning:', err);
      callback(DEFAULT_NAVIGATION_CMS);
    });
  },

  /**
   * Update Navigation Config in 'navigation_config/main_nav' (Super Admin only)
   */
  async updateNavigationCms(config: Partial<NavigationCmsConfig>): Promise<void> {
    const docRef = doc(db, NAVIGATION_CONFIG_COLLECTION, NAVIGATION_CONFIG_DOC_ID);
    await setDoc(docRef, {
      ...config,
      updatedAt: serverTimestamp()
    }, { merge: true });

    // Keep Foodie Portal Classifieds top-nav toggle synchronized when edited via Navigation CMS
    if (Array.isArray(config.navItems)) {
      const classifiedsItem = config.navItems.find(
        (i) => i.id === 'classifieds' || i.href === '/classifieds'
      );
      if (classifiedsItem) {
        setDoc(
          doc(db, 'platformSettings', 'foodie_portal'),
          {
            classifiedsTopNavLinkEnabled: classifiedsItem.visible !== false,
            updatedAt: new Date().toISOString(),
            serverUpdatedAt: serverTimestamp(),
          },
          { merge: true }
        ).catch(() => {});
      }
    }
  }
};
