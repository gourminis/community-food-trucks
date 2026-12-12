import {
  collection,
  doc,
  getDoc,
  getDocs,
  setDoc,
  deleteDoc,
  query,
  where
} from 'firebase/firestore';
import { db } from '../firebase';
import { Truck } from '../types';

export type TradingCardRarity = 'bronze' | 'silver' | 'gold' | 'diamond';

export interface TradingCardVisitEntry {
  date: string;
  dishOrdered?: string;
  note?: string;
  locationName?: string;
}

export interface FoodieTradingCard {
  id: string;
  userId: string;
  userEmail?: string;
  userName?: string;
  truckId: string;
  truckName: string;
  cuisine: string;
  visitCount: number;
  rarity: TradingCardRarity;
  serialNumber: string;
  favoriteDish?: string;
  firstVisitedAt: string;
  lastVisitedAt: string;
  visitHistory: TradingCardVisitEntry[];
  updatedAt: string;
}

export interface RarityTierMetadata {
  rarity: TradingCardRarity;
  label: string;
  shortLabel: string;
  minVisits: number;
  nextRarity: TradingCardRarity | null;
  nextRarityMinVisits: number | null;
  perkDiscountPercent: number;
  perkDescription: string;
  voucherPrefix: string;
  borderGradient: string;
  headerBg: string;
  badgeStyle: string;
  foilSheen: string;
  accentText: string;
}

export interface CustomSetDefinition {
  id: string;
  title: string;
  subtitle: string;
  description: string;
  keywords: string[];
  explicitTruckIds?: string[];
  requiredCount: number;
  rewardDiscountPercent: number;
  voucherCode: string;
  rewardLabel: string;
  isActive: boolean;
}

export interface CollectorCuisineSet {
  id: string;
  title: string;
  subtitle: string;
  description: string;
  requiredCount: number;
  rewardDiscountPercent: number;
  voucherCode: string;
  rewardLabel: string;
  matchingTruckIds: string[];
  collectedTruckIds: string[];
  isCompleted: boolean;
}

export interface TruckCardTemplateOverride {
  truckId: string;
  customSerialNumber?: string;
  signatureDishOverride?: string;
  cardFlavorLore?: string;
  customCardArtUrl?: string;
  editionBadge?: string;
  xpMultiplier?: number;
  isCollectable?: boolean;
  guaranteedMinRarity?: TradingCardRarity;
  updatedAt: string;
}

export interface TradingCardSystemConfig {
  systemEnabled: boolean;
  firstUnlockXP: number;
  repeatVisitXP: number;
  checkInCooldownHours: number;
  allowSelfCheckIn: boolean;
  rarityTiers: Record<TradingCardRarity, RarityTierMetadata>;
  customSets: CustomSetDefinition[];
  updatedAt: string;
  updatedBy?: string;
}

export interface CheckInResult {
  card: FoodieTradingCard;
  isNewUnlock: boolean;
  didUpgradeRarity: boolean;
  previousRarity: TradingCardRarity | null;
  xpEarned: number;
}

const LOCAL_STORAGE_KEY_PREFIX = 'bellevue_foodie_trading_cards_v1_';
const CLAIMED_VOUCHERS_KEY_PREFIX = 'bellevue_foodie_card_vouchers_v1_';
const SYSTEM_CONFIG_CACHE_KEY = 'bellevue_trading_card_system_config_v1';
const TRUCK_TEMPLATES_CACHE_KEY = 'bellevue_trading_card_truck_templates_v1';

export const DEFAULT_RARITY_METADATA: Record<TradingCardRarity, RarityTierMetadata> = {
  bronze: {
    rarity: 'bronze',
    label: 'Street Bronze',
    shortLabel: 'Bronze',
    minVisits: 1,
    nextRarity: 'silver',
    nextRarityMinVisits: 2,
    perkDiscountPercent: 5,
    perkDescription: '5% Off Window Drink or Side Add-On',
    voucherPrefix: 'BRONZE5',
    borderGradient: 'from-amber-700 via-orange-500 to-amber-800',
    headerBg: 'from-amber-900 via-stone-900 to-amber-950',
    badgeStyle: 'bg-amber-900/90 text-amber-200 border-amber-500/40',
    foilSheen: 'from-amber-500/20 via-orange-300/15 to-transparent',
    accentText: 'text-amber-400'
  },
  silver: {
    rarity: 'silver',
    label: 'Chrome Silver',
    shortLabel: 'Silver',
    minVisits: 2,
    nextRarity: 'gold',
    nextRarityMinVisits: 3,
    perkDiscountPercent: 8,
    perkDescription: '8% Off Any Signature Entree Window Order',
    voucherPrefix: 'SILVER8',
    borderGradient: 'from-slate-400 via-slate-100 to-slate-500',
    headerBg: 'from-slate-800 via-slate-900 to-zinc-900',
    badgeStyle: 'bg-slate-800 text-slate-100 border-slate-300/50',
    foilSheen: 'from-white/30 via-slate-200/20 to-transparent',
    accentText: 'text-slate-200'
  },
  gold: {
    rarity: 'gold',
    label: 'Holographic Gold',
    shortLabel: 'Gold',
    minVisits: 3,
    nextRarity: 'diamond',
    nextRarityMinVisits: 5,
    perkDiscountPercent: 12,
    perkDescription: '12% Off Window Order + Priority Line Access',
    voucherPrefix: 'GOLD12',
    borderGradient: 'from-amber-300 via-yellow-500 to-orange-500',
    headerBg: 'from-amber-950 via-yellow-900/80 to-stone-950',
    badgeStyle: 'bg-amber-500 text-slate-950 border-yellow-200',
    foilSheen: 'from-yellow-300/35 via-amber-400/25 to-rose-400/20',
    accentText: 'text-amber-300'
  },
  diamond: {
    rarity: 'diamond',
    label: 'Mythic Diamond',
    shortLabel: 'Diamond',
    minVisits: 5,
    nextRarity: null,
    nextRarityMinVisits: null,
    perkDiscountPercent: 15,
    perkDescription: '15% VIP Window Discount + Chef Secret Menu Item',
    voucherPrefix: 'DIAMOND15',
    borderGradient: 'from-cyan-300 via-indigo-500 to-rose-500',
    headerBg: 'from-indigo-950 via-slate-900 to-rose-950',
    badgeStyle: 'bg-gradient-to-r from-cyan-400 to-indigo-500 text-slate-950 border-cyan-200',
    foilSheen: 'from-cyan-300/40 via-fuchsia-400/30 to-amber-300/30',
    accentText: 'text-cyan-300'
  }
};

export const DEFAULT_CUSTOM_SETS: CustomSetDefinition[] = [
  {
    id: 'bellevue_first_3',
    title: 'Bellevue Starter Trio',
    subtitle: 'Any 3 Local Food Trucks',
    description: 'Check in and collect your first 3 food truck trading cards across the Puget Sound fleet.',
    keywords: [],
    requiredCount: 3,
    rewardDiscountPercent: 10,
    voucherCode: 'TRUCKDECK10',
    rewardLabel: '10% Off Any Participating Truck Window Order',
    isActive: true
  },
  {
    id: 'taco_fiesta_trail',
    title: 'Taco & Fiesta Trail',
    subtitle: 'Mexican & Latin Street Food',
    description: 'Collect cards from local taco, birria, and Latin street kitchen trucks.',
    keywords: ['taco', 'mexican', 'latin', 'burrito', 'quesadilla', 'birria'],
    requiredCount: 2,
    rewardDiscountPercent: 12,
    voucherCode: 'TACOTRAIL12',
    rewardLabel: '12% Off Window Voucher + Free Chips & Salsa',
    isActive: true
  },
  {
    id: 'pacific_rim_noodles',
    title: 'Pacific Rim & Noodle Masters',
    subtitle: 'Asian Fusion, Ramen & Curry',
    description: 'Visit and collect cards from Korean BBQ, Ramen, Thai, Poke, or South Asian trucks.',
    keywords: ['asian', 'ramen', 'korean', 'thai', 'poke', 'japanese', 'chinese', 'vietnamese', 'noodle', 'sushi', 'curry', 'indian'],
    requiredCount: 2,
    rewardDiscountPercent: 12,
    voucherCode: 'PACIFICRIM12',
    rewardLabel: '12% Off Window Voucher on Bowls & Noodles',
    isActive: true
  },
  {
    id: 'artisan_grill_smokehouse',
    title: 'Artisan Grill & Wood-Fired',
    subtitle: 'Burgers, BBQ, Pizza & Gyros',
    description: 'Collect cards from smash burger, smokehouse BBQ, wood-fired pizza, or gyro trucks.',
    keywords: ['burger', 'bbq', 'pizza', 'grill', 'smoke', 'mediterranean', 'gyro', 'steak', 'sandwich', 'american'],
    requiredCount: 2,
    rewardDiscountPercent: 12,
    voucherCode: 'SMOKEHOUSE12',
    rewardLabel: '12% Off Window Voucher on Signature Entrees',
    isActive: true
  },
  {
    id: 'bellevue_fleet_master',
    title: 'Puget Sound Fleet Master',
    subtitle: '5+ Food Trucks Collected',
    description: 'Unlock 5 unique food truck trading cards to achieve Fleet Master collector status.',
    keywords: ['sweet', 'dessert', 'boba', 'tea', 'coffee', 'espresso', 'ice cream', 'bakery', 'pastry', 'waffle', 'crepe'],
    requiredCount: 5,
    rewardDiscountPercent: 15,
    voucherCode: 'DECKMASTER15',
    rewardLabel: '15% VIP Collector Discount Voucher',
    isActive: true
  }
];

export function getDefaultSystemConfig(): TradingCardSystemConfig {
  return {
    systemEnabled: true,
    firstUnlockXP: 25,
    repeatVisitXP: 15,
    checkInCooldownHours: 0,
    allowSelfCheckIn: true,
    rarityTiers: JSON.parse(JSON.stringify(DEFAULT_RARITY_METADATA)),
    customSets: JSON.parse(JSON.stringify(DEFAULT_CUSTOM_SETS)),
    updatedAt: new Date().toISOString()
  };
}

export function getCachedSystemConfig(): TradingCardSystemConfig {
  try {
    const raw = localStorage.getItem(SYSTEM_CONFIG_CACHE_KEY);
    if (!raw) return getDefaultSystemConfig();
    const parsed = JSON.parse(raw);
    return {
      ...getDefaultSystemConfig(),
      ...parsed,
      rarityTiers: {
        ...DEFAULT_RARITY_METADATA,
        ...(parsed.rarityTiers || {})
      }
    };
  } catch {
    return getDefaultSystemConfig();
  }
}

export function getCachedTruckTemplates(): Record<string, TruckCardTemplateOverride> {
  try {
    const raw = localStorage.getItem(TRUCK_TEMPLATES_CACHE_KEY);
    if (!raw) return {};
    return JSON.parse(raw);
  } catch {
    return {};
  }
}

// Live Proxy to active rarity metadata so UI components always reflect Super Admin edits
export const RARITY_METADATA: Record<TradingCardRarity, RarityTierMetadata> = new Proxy(
  DEFAULT_RARITY_METADATA,
  {
    get(target, prop: string) {
      if (prop === 'bronze' || prop === 'silver' || prop === 'gold' || prop === 'diamond') {
        const cached = getCachedSystemConfig();
        return cached.rarityTiers?.[prop] || target[prop];
      }
      return (target as any)[prop];
    }
  }
);

export function calculateCardRarity(
  visitCount: number,
  customTiers?: Record<TradingCardRarity, RarityTierMetadata>
): TradingCardRarity {
  const tiers = customTiers || getCachedSystemConfig().rarityTiers || DEFAULT_RARITY_METADATA;
  const diamondMin = tiers.diamond?.minVisits ?? 5;
  const goldMin = tiers.gold?.minVisits ?? 3;
  const silverMin = tiers.silver?.minVisits ?? 2;

  if (visitCount >= diamondMin) return 'diamond';
  if (visitCount >= goldMin) return 'gold';
  if (visitCount >= silverMin) return 'silver';
  return 'bronze';
}

export function formatCollectorSerial(indexZeroBased: number, truckId?: string): string {
  if (truckId) {
    const templates = getCachedTruckTemplates();
    if (templates[truckId]?.customSerialNumber) {
      return templates[truckId].customSerialNumber!;
    }
  }
  const num = Math.max(1, indexZeroBased + 1);
  return `#${String(num).padStart(3, '0')}`;
}

export function getSignatureDishSuggestion(truck: Truck): string {
  const templates = getCachedTruckTemplates();
  if (truck?.id && templates[truck.id]?.signatureDishOverride) {
    return templates[truck.id].signatureDishOverride!;
  }

  const cuisine = (truck.cuisine || '').toLowerCase();
  if (cuisine.includes('taco') || cuisine.includes('mexican') || cuisine.includes('latin')) {
    return 'Birria Street Tacos & Consomé';
  }
  if (cuisine.includes('burger') || cuisine.includes('american')) {
    return 'Double Wagyu Smash Burger';
  }
  if (cuisine.includes('korean') || cuisine.includes('bbq')) {
    return 'Bulgogi Short Rib Rice Bowl';
  }
  if (cuisine.includes('pizza') || cuisine.includes('italian')) {
    return 'Hot Honey Pepperoni Wood-Fired Pie';
  }
  if (cuisine.includes('ramen') || cuisine.includes('japanese') || cuisine.includes('noodle')) {
    return 'Black Garlic Tonkotsu Ramen';
  }
  if (cuisine.includes('thai') || cuisine.includes('asian')) {
    return 'Drunken Kee Mao Wide Noodles';
  }
  if (cuisine.includes('boba') || cuisine.includes('tea') || cuisine.includes('dessert') || cuisine.includes('sweet')) {
    return 'Brown Sugar Brulee Boba Milk Tea';
  }
  if (cuisine.includes('coffee') || cuisine.includes('espresso')) {
    return 'Cardamom Honey Oat Latte';
  }
  if (cuisine.includes('mediterranean') || cuisine.includes('gyro') || cuisine.includes('greek')) {
    return 'Chargrilled Lamb & Beef Gyro Wrap';
  }
  if (cuisine.includes('seafood') || cuisine.includes('poke') || cuisine.includes('fish')) {
    return 'Pacific Wild Salmon Spicy Poke Bowl';
  }
  if (cuisine.includes('indian') || cuisine.includes('curry')) {
    return 'Garlic Naan & Tikka Masala Bowl';
  }
  return `Chef's Signature ${truck.cuisine || 'Street'} Platter`;
}

function getLocalCards(userKey: string): Record<string, FoodieTradingCard> {
  try {
    const raw = localStorage.getItem(`${LOCAL_STORAGE_KEY_PREFIX}${userKey}`);
    if (!raw) return {};
    return JSON.parse(raw);
  } catch (err) {
    console.warn('[tradingCardService] Failed to read local cards:', err);
    return {};
  }
}

function saveLocalCards(userKey: string, map: Record<string, FoodieTradingCard>): void {
  try {
    localStorage.setItem(`${LOCAL_STORAGE_KEY_PREFIX}${userKey}`, JSON.stringify(map));
  } catch (err) {
    console.warn('[tradingCardService] Failed to save local cards:', err);
  }
}

export const tradingCardService = {
  /**
   * Load global Trading Card System Configuration from Firestore (and sync local cache).
   */
  async getSystemConfig(): Promise<TradingCardSystemConfig> {
    const fallback = getCachedSystemConfig();
    try {
      const snap = await getDoc(doc(db, 'system_settings', 'trading_card_config'));
      if (snap.exists()) {
        const data = snap.data() as Partial<TradingCardSystemConfig>;
        const merged: TradingCardSystemConfig = {
          ...fallback,
          ...data,
          rarityTiers: {
            ...DEFAULT_RARITY_METADATA,
            ...(data.rarityTiers || {})
          },
          customSets: Array.isArray(data.customSets) && data.customSets.length > 0
            ? data.customSets
            : fallback.customSets
        };
        localStorage.setItem(SYSTEM_CONFIG_CACHE_KEY, JSON.stringify(merged));
        return merged;
      }
    } catch (error) {
      console.warn('[tradingCardService] Using cached trading card system config:', error);
    }
    return fallback;
  },

  /**
   * Save global Trading Card System Configuration to Firestore & local cache.
   */
  async saveSystemConfig(config: TradingCardSystemConfig, adminEmail?: string): Promise<TradingCardSystemConfig> {
    // Sync nextRarityMinVisits across tiers automatically
    const updatedTiers: Record<TradingCardRarity, RarityTierMetadata> = {
      ...config.rarityTiers,
      bronze: {
        ...config.rarityTiers.bronze,
        nextRarity: 'silver',
        nextRarityMinVisits: config.rarityTiers.silver.minVisits
      },
      silver: {
        ...config.rarityTiers.silver,
        nextRarity: 'gold',
        nextRarityMinVisits: config.rarityTiers.gold.minVisits
      },
      gold: {
        ...config.rarityTiers.gold,
        nextRarity: 'diamond',
        nextRarityMinVisits: config.rarityTiers.diamond.minVisits
      },
      diamond: {
        ...config.rarityTiers.diamond,
        nextRarity: null,
        nextRarityMinVisits: null
      }
    };

    const payload: TradingCardSystemConfig = {
      ...config,
      rarityTiers: updatedTiers,
      updatedAt: new Date().toISOString(),
      ...(adminEmail ? { updatedBy: adminEmail } : {})
    };

    localStorage.setItem(SYSTEM_CONFIG_CACHE_KEY, JSON.stringify(payload));

    try {
      await setDoc(doc(db, 'system_settings', 'trading_card_config'), payload, { merge: true });
    } catch (error) {
      console.error('[tradingCardService] Failed to save system config to Firestore:', error);
      throw new Error('Failed to save Trading Card System Config to Firestore.');
    }

    return payload;
  },

  /**
   * Load all per-truck trading card template overrides.
   */
  async getTruckCardTemplates(): Promise<Record<string, TruckCardTemplateOverride>> {
    const cached = getCachedTruckTemplates();
    try {
      const snap = await getDocs(collection(db, 'truck_card_templates'));
      const map: Record<string, TruckCardTemplateOverride> = { ...cached };
      snap.docs.forEach((d) => {
        const data = d.data() as TruckCardTemplateOverride;
        if (data && (data.truckId || d.id)) {
          map[data.truckId || d.id] = {
            ...data,
            truckId: data.truckId || d.id
          };
        }
      });
      localStorage.setItem(TRUCK_TEMPLATES_CACHE_KEY, JSON.stringify(map));
      return map;
    } catch (error) {
      console.warn('[tradingCardService] Using cached truck card templates:', error);
      return cached;
    }
  },

  /**
   * Save or update a per-truck trading card template override.
   */
  async saveTruckCardTemplate(
    truckId: string,
    override: Partial<TruckCardTemplateOverride>
  ): Promise<TruckCardTemplateOverride> {
    const currentMap = getCachedTruckTemplates();
    const record: TruckCardTemplateOverride = {
      ...(currentMap[truckId] || {}),
      ...override,
      truckId,
      updatedAt: new Date().toISOString()
    };

    const nextMap = { ...currentMap, [truckId]: record };
    localStorage.setItem(TRUCK_TEMPLATES_CACHE_KEY, JSON.stringify(nextMap));

    try {
      await setDoc(doc(db, 'truck_card_templates', truckId), record, { merge: true });
    } catch (error) {
      console.error('[tradingCardService] Failed to save truck card template:', error);
      throw new Error('Failed to save truck card template to Firestore.');
    }

    return record;
  },

  /**
   * Fetch all collected trading cards for a foodie from Firestore (merged with local cache).
   */
  async getUserCards(userId?: string | null): Promise<Record<string, FoodieTradingCard>> {
    const userKey = userId || 'guest_explorer';
    const localMap = getLocalCards(userKey);

    // Also refresh system config & truck templates in background
    this.getSystemConfig().catch(() => {});
    this.getTruckCardTemplates().catch(() => {});

    if (!userId) {
      return localMap;
    }

    try {
      const q = query(
        collection(db, 'foodie_trading_cards'),
        where('userId', '==', userId)
      );
      const snap = await getDocs(q);
      const merged: Record<string, FoodieTradingCard> = { ...localMap };

      snap.docs.forEach((docSnap) => {
        const data = docSnap.data() as FoodieTradingCard;
        if (data && data.truckId) {
          merged[data.truckId] = {
            ...data,
            id: docSnap.id,
            rarity: data.rarity || calculateCardRarity(data.visitCount || 1)
          };
        }
      });

      saveLocalCards(userKey, merged);
      return merged;
    } catch (error) {
      console.warn('[tradingCardService] Falling back to local trading card cache:', error);
      return localMap;
    }
  },

  /**
   * Super Admin: Fetch ALL collected cards across all users in the platform.
   */
  async getAllCollectedCardsAdmin(): Promise<FoodieTradingCard[]> {
    try {
      const snap = await getDocs(collection(db, 'foodie_trading_cards'));
      const list: FoodieTradingCard[] = snap.docs.map((docSnap) => {
        const data = docSnap.data() as FoodieTradingCard;
        return {
          ...data,
          id: docSnap.id,
          rarity: data.rarity || calculateCardRarity(data.visitCount || 1)
        };
      });
      return list.sort((a, b) => (b.lastVisitedAt || '').localeCompare(a.lastVisitedAt || ''));
    } catch (error) {
      console.error('[tradingCardService] Failed to query all collected cards:', error);
      throw new Error('Unable to load platform trading card ledger from Firestore.');
    }
  },

  /**
   * Super Admin: Mint, grant, or edit a user's collected trading card directly.
   */
  async adminUpsertUserCard(params: {
    userId: string;
    userEmail?: string;
    userName?: string;
    truck: Truck;
    visitCount: number;
    rarityOverride?: TradingCardRarity;
    serialNumber?: string;
    favoriteDish?: string;
    adminNote?: string;
    existingCard?: FoodieTradingCard;
  }): Promise<FoodieTradingCard> {
    const {
      userId,
      userEmail,
      userName,
      truck,
      visitCount,
      rarityOverride,
      serialNumber,
      favoriteDish,
      adminNote,
      existingCard
    } = params;

    const cleanVisits = Math.max(1, Number(visitCount) || 1);
    const computedRarity = rarityOverride || calculateCardRarity(cleanVisits);
    const nowIso = new Date().toISOString();
    const docId =
      existingCard?.id ||
      `${userId}_${truck.id}`.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 128);

    const dish = (favoriteDish || '').trim() || existingCard?.favoriteDish || getSignatureDishSuggestion(truck);
    const history: TradingCardVisitEntry[] = existingCard?.visitHistory
      ? [...existingCard.visitHistory]
      : [];

    if (adminNote || !existingCard) {
      history.unshift({
        date: nowIso,
        dishOrdered: dish,
        note: adminNote ? `[Admin] ${adminNote.trim()}` : 'Granted via Super Admin Portal'
      });
    }

    const updatedCard: FoodieTradingCard = {
      id: docId,
      userId,
      ...(userEmail ? { userEmail } : existingCard?.userEmail ? { userEmail: existingCard.userEmail } : {}),
      ...(userName ? { userName } : existingCard?.userName ? { userName: existingCard.userName } : {}),
      truckId: truck.id,
      truckName: truck.name || 'Bellevue Food Truck',
      cuisine: truck.cuisine || 'Street Food',
      visitCount: cleanVisits,
      rarity: computedRarity,
      serialNumber: (serialNumber || '').trim() || existingCard?.serialNumber || '#001',
      favoriteDish: dish,
      firstVisitedAt: existingCard?.firstVisitedAt || nowIso,
      lastVisitedAt: nowIso,
      visitHistory: history.slice(0, 20),
      updatedAt: nowIso
    };

    try {
      await setDoc(doc(db, 'foodie_trading_cards', docId), updatedCard, { merge: true });
      const localMap = getLocalCards(userId);
      localMap[truck.id] = updatedCard;
      saveLocalCards(userId, localMap);
      return updatedCard;
    } catch (error) {
      console.error('[tradingCardService] Admin upsert card error:', error);
      throw new Error('Failed to save user trading card to Firestore.');
    }
  },

  /**
   * Super Admin: Permanently revoke/delete a collected card.
   */
  async adminDeleteUserCard(cardId: string, userId?: string, truckId?: string): Promise<void> {
    try {
      await deleteDoc(doc(db, 'foodie_trading_cards', cardId));
      if (userId && truckId) {
        const localMap = getLocalCards(userId);
        delete localMap[truckId];
        saveLocalCards(userId, localMap);
      }
    } catch (error) {
      console.error('[tradingCardService] Admin delete card error:', error);
      throw new Error('Failed to delete trading card from Firestore.');
    }
  },

  /**
   * Super Admin: Recalculate rarities across all collected cards using current rarity thresholds.
   */
  async adminRecalculateAllRarities(): Promise<number> {
    const config = await this.getSystemConfig();
    const allCards = await this.getAllCollectedCardsAdmin();
    let updatedCount = 0;

    for (const card of allCards) {
      const nextRarity = calculateCardRarity(card.visitCount || 1, config.rarityTiers);
      if (nextRarity !== card.rarity) {
        const updated: FoodieTradingCard = {
          ...card,
          rarity: nextRarity,
          updatedAt: new Date().toISOString()
        };
        await setDoc(doc(db, 'foodie_trading_cards', card.id), updated, { merge: true });
        updatedCount++;
      }
    }
    return updatedCount;
  },

  /**
   * Check in at a food truck to unlock its trading card or upgrade its rarity on repeat visits.
   */
  async checkInAndCollectCard(params: {
    userId?: string | null;
    truck: Truck;
    serialNumber?: string;
    dishOrdered?: string;
    note?: string;
    locationName?: string;
  }): Promise<CheckInResult> {
    const { userId, truck, serialNumber = '#001', dishOrdered, note, locationName } = params;
    const sysConfig = getCachedSystemConfig();
    const templates = getCachedTruckTemplates();
    const truckTemplate = templates[truck.id];

    if (!sysConfig.systemEnabled) {
      throw new Error('Trading card check-ins are temporarily paused by the administrator.');
    }

    if (truckTemplate && truckTemplate.isCollectable === false) {
      throw new Error('Trading card collection is currently disabled for this truck.');
    }

    const userKey = userId || 'guest_explorer';
    const currentCards = await this.getUserCards(userId);
    const existing = currentCards[truck.id];

    // Enforce cooldown if configured by Super Admin
    if (existing && sysConfig.checkInCooldownHours > 0 && existing.lastVisitedAt) {
      const elapsedMs = Date.now() - new Date(existing.lastVisitedAt).getTime();
      const cooldownMs = sysConfig.checkInCooldownHours * 3600 * 1000;
      if (elapsedMs < cooldownMs) {
        const hoursLeft = Math.ceil((cooldownMs - elapsedMs) / (3600 * 1000));
        throw new Error(
          `Check-in cooldown active: please wait ${hoursLeft}h before logging another visit at ${truck.name}.`
        );
      }
    }

    const nowIso = new Date().toISOString();
    const cleanDish =
      (dishOrdered || '').trim().slice(0, 120) ||
      existing?.favoriteDish ||
      getSignatureDishSuggestion(truck);
    const cleanNote = (note || '').trim().slice(0, 280);

    const newVisitEntry: TradingCardVisitEntry = {
      date: nowIso,
      ...(cleanDish ? { dishOrdered: cleanDish } : {}),
      ...(cleanNote ? { note: cleanNote } : {}),
      ...(locationName ? { locationName: locationName.slice(0, 120) } : {})
    };

    const previousRarity = existing ? existing.rarity : null;
    const newVisitCount = existing ? (existing.visitCount || 1) + 1 : 1;
    let newRarity = calculateCardRarity(newVisitCount, sysConfig.rarityTiers);

    // Honor guaranteed minimum rarity if set on truck template
    if (truckTemplate?.guaranteedMinRarity) {
      const rankOrder: TradingCardRarity[] = ['bronze', 'silver', 'gold', 'diamond'];
      if (rankOrder.indexOf(truckTemplate.guaranteedMinRarity) > rankOrder.indexOf(newRarity)) {
        newRarity = truckTemplate.guaranteedMinRarity;
      }
    }

    const isNewUnlock = !existing;
    const didUpgradeRarity = Boolean(existing && previousRarity !== newRarity);

    const baseXp = isNewUnlock ? (sysConfig.firstUnlockXP || 25) : (sysConfig.repeatVisitXP || 15);
    const multiplier = truckTemplate?.xpMultiplier || 1;
    const xpEarned = Math.round(baseXp * multiplier);

    const docId = `${userKey}_${truck.id}`.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 128);

    const updatedHistory = [
      newVisitEntry,
      ...(existing?.visitHistory || [])
    ].slice(0, 20);

    const resolvedSerial =
      truckTemplate?.customSerialNumber || existing?.serialNumber || serialNumber;

    const updatedCard: FoodieTradingCard = {
      id: docId,
      userId: userKey,
      truckId: truck.id,
      truckName: (truck.name || 'Bellevue Food Truck').slice(0, 100),
      cuisine: (truck.cuisine || 'Street Food').slice(0, 80),
      visitCount: newVisitCount,
      rarity: newRarity,
      serialNumber: resolvedSerial,
      favoriteDish: cleanDish,
      firstVisitedAt: existing?.firstVisitedAt || nowIso,
      lastVisitedAt: nowIso,
      visitHistory: updatedHistory,
      updatedAt: nowIso
    };

    // Persist locally immediately
    const nextMap = {
      ...currentCards,
      [truck.id]: updatedCard
    };
    saveLocalCards(userKey, nextMap);

    // Persist to Firestore if authenticated
    if (userId) {
      try {
        await setDoc(doc(db, 'foodie_trading_cards', docId), updatedCard, { merge: true });
      } catch (error) {
        console.error('[tradingCardService] Firestore write warning:', error);
        throw new Error('Could not sync card check-in to cloud database. Please try again.');
      }
    }

    return {
      card: updatedCard,
      isNewUnlock,
      didUpgradeRarity,
      previousRarity,
      xpEarned
    };
  },

  /**
   * Evaluate themed cuisine sets and voucher rewards against all trucks and collected cards.
   */
  evaluateCuisineSets(
    trucks: Truck[],
    collectedMap: Record<string, FoodieTradingCard>
  ): CollectorCuisineSet[] {
    const collectedIds = Object.keys(collectedMap);
    const sysConfig = getCachedSystemConfig();
    const activeSets = (sysConfig.customSets || DEFAULT_CUSTOM_SETS).filter((s) => s.isActive !== false);
    const allTruckIds = trucks.map((t) => t.id);

    const matchByKeywords = (keywords: string[]): string[] => {
      if (!keywords || keywords.length === 0) return allTruckIds;
      return trucks
        .filter((t) => {
          const haystack = `${t.name || ''} ${t.cuisine || ''} ${t.description || ''}`.toLowerCase();
          return keywords.some((kw) => haystack.includes(kw.toLowerCase().trim()));
        })
        .map((t) => t.id);
    };

    return activeSets.map((def) => {
      const candidateIds =
        def.explicitTruckIds && def.explicitTruckIds.length > 0
          ? def.explicitTruckIds
          : matchByKeywords(def.keywords || []);

      const effectivePool =
        candidateIds.length >= def.requiredCount ? candidateIds : allTruckIds;
      const collectedInPool = effectivePool.filter((tid) => collectedIds.includes(tid));
      const reqCount = Math.min(def.requiredCount, Math.max(1, effectivePool.length));

      return {
        id: def.id,
        title: def.title,
        subtitle: def.subtitle,
        description: def.description,
        requiredCount: reqCount,
        rewardDiscountPercent: def.rewardDiscountPercent,
        voucherCode: def.voucherCode,
        rewardLabel: def.rewardLabel,
        matchingTruckIds: effectivePool,
        collectedTruckIds: collectedInPool,
        isCompleted: collectedInPool.length >= reqCount
      };
    });
  },

  /**
   * Calculate total bonus Foodie XP earned from trading cards.
   */
  calculateCardCollectionXP(collectedMap: Record<string, FoodieTradingCard>): number {
    const sysConfig = getCachedSystemConfig();
    const templates = getCachedTruckTemplates();
    const firstXP = sysConfig.firstUnlockXP || 25;
    const repeatXP = sysConfig.repeatVisitXP || 15;

    const cards = Object.values(collectedMap);
    return cards.reduce((sum, card) => {
      const visits = Math.max(1, card.visitCount || 1);
      const repeatVisits = Math.max(0, visits - 1);
      const mult = templates[card.truckId]?.xpMultiplier || 1;
      return sum + Math.round((firstXP + repeatVisits * repeatXP) * mult);
    }, 0);
  },

  getClaimedVouchers(userId?: string | null): string[] {
    const userKey = userId || 'guest_explorer';
    try {
      const raw = localStorage.getItem(`${CLAIMED_VOUCHERS_KEY_PREFIX}${userKey}`);
      return raw ? JSON.parse(raw) : [];
    } catch {
      return [];
    }
  },

  markVoucherClaimed(userId: string | null | undefined, setId: string): string[] {
    const userKey = userId || 'guest_explorer';
    const current = this.getClaimedVouchers(userId);
    if (!current.includes(setId)) {
      const updated = [...current, setId];
      try {
        localStorage.setItem(`${CLAIMED_VOUCHERS_KEY_PREFIX}${userKey}`, JSON.stringify(updated));
      } catch {
        // ignore storage quota errors
      }
      return updated;
    }
    return current;
  }
};
