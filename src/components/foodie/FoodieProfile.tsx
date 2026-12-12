import React, { useState, useEffect, useMemo, useCallback } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { 
  Heart, 
  UtensilsCrossed, 
  Star, 
  Calendar, 
  MapPin, 
  Clock, 
  Search, 
  Sparkles, 
  ArrowRight, 
  Trash2, 
  Edit3, 
  ExternalLink, 
  Bell, 
  ShieldCheck, 
  User, 
  UserPlus,
  AlertCircle, 
  CheckCircle2, 
  ChevronRight, 
  RefreshCw, 
  FileText, 
  DollarSign, 
  Users, 
  Send,
  X,
  XCircle,
  Share2,
  LogIn,
  LogOut,
  Settings,
  KeyRound,
  Phone,
  Trophy,
  Award,
  Crown,
  Compass,
  Flame,
  Zap,
  Lock,
  Gift,
  BadgePercent,
  Check,
  TrendingUp,
  Info,
  Sliders,
  Mail,
  Smartphone,
  Globe,
  Radio,
  Eye,
  EyeOff,
  Camera,
  Plus,
  Building2,
  Navigation as NavigationIcon,
  Layers,
  Map as MapIcon,
  CheckCircle,
  Truck as TruckIcon,
  MessageSquare,
  Bookmark
} from 'lucide-react';
import { updateProfile, sendPasswordResetEmail } from 'firebase/auth';
import { doc, updateDoc, serverTimestamp } from 'firebase/firestore';
import { useAuth, auth, db } from '../../firebase';
import { useFavorites } from '../../hooks/useFavorites';
import { useTrucks, useSchedules, useLocations } from '../../hooks/useFirestore';
import { cateringService } from '../../services/cateringService';
import { cateringDraftService, CateringRfpDraft } from '../../services/cateringDraftService';
import { reviewService } from '../../services/reviewService';
import { truckService } from '../../services/truckService';
import { userService } from '../../services/userService';
import { neighborhoodService, NeighborhoodItem } from '../../services/neighborhoodService';
import { foodieGpsCacheService } from '../../services/foodieGpsCacheService';
import { subscriptionService } from '../../services/subscriptionService';
import { CateringRequest, Review, Truck, Location, Schedule, FoodiePreferences, TruckSubscription } from '../../types';
import { MySubscriptionsModal } from '../trucks/MySubscriptionsModal';
import { AccountSettings } from './AccountSettings';
import { UniversalLiveMessenger } from '../messaging/UniversalLiveMessenger';
import { useDebouncedValue } from '../../hooks/useDebounce';
import { 
  getTruckCoverImage, 
  getTruckProfileImage, 
  getTruckLogoImage 
} from '../../utils/defaultImages';
import { formatTime12h } from '../common/SleekDatePicker';
import { FoodTruckTradingCardVault } from './FoodTruckTradingCardVault';
import { 
  tradingCardService, 
  FoodieTradingCard, 
  CheckInResult 
} from '../../services/tradingCardService';
import { useFoodiePortalSettings } from '../../services/foodiePortalSettingsService';

type ProfileTab = 'favorites' | 'cards' | 'catering' | 'reviews' | 'loyalty' | 'messenger' | 'account' | 'preferences';
type AccountSubTab = 'profile' | 'taste' | 'notifications' | 'security';

export const AVATAR_PRESETS = [
  { id: 'taco', label: 'Taco Explorer', emoji: '🌮', url: 'https://images.unsplash.com/photo-1565299585323-38d6b0865b47?auto=format&fit=crop&w=300&q=80' },
  { id: 'burger', label: 'Smash Burger Pro', emoji: '🍔', url: 'https://images.unsplash.com/photo-1568901346375-23c9450c58cd?auto=format&fit=crop&w=300&q=80' },
  { id: 'pizza', label: 'Wood-Fired Lover', emoji: '🍕', url: 'https://images.unsplash.com/photo-1513104890138-7c749659a591?auto=format&fit=crop&w=300&q=80' },
  { id: 'ramen', label: 'Noodle Connoisseur', emoji: '🍜', url: 'https://images.unsplash.com/photo-1569718212165-3a8278d5f624?auto=format&fit=crop&w=300&q=80' },
  { id: 'bbq', label: 'Smokehouse VIP', emoji: '🍖', url: 'https://images.unsplash.com/photo-1529193591184-b1d58069ecdd?auto=format&fit=crop&w=300&q=80' },
  { id: 'boba', label: 'Boba & Sweets', emoji: '🧋', url: 'https://images.unsplash.com/photo-1551024709-8f23befc6f87?auto=format&fit=crop&w=300&q=80' },
  { id: 'coffee', label: 'Specialty Roasts', emoji: '☕', url: 'https://images.unsplash.com/photo-1509042239860-f550ce710b93?auto=format&fit=crop&w=300&q=80' },
  { id: 'salad', label: 'Fresh & Green', emoji: '🥗', url: 'https://images.unsplash.com/photo-1512621776951-a57141f2eefd?auto=format&fit=crop&w=300&q=80' },
];

export const BELLEVUE_NEIGHBORHOODS = [
  'Downtown Bellevue',
  'Bellevue Square & Old Town',
  'Spring District',
  'BelRed Arts District',
  'Crossroads',
  'Factoria',
  'Overlake & Tech Campus',
  'West Bellevue',
  'Somerset & Eastgate',
  'Wilburton',
  'Newport & Lake Hills',
  'Greater Puget Sound'
];

export const ALL_DIETARY_OPTIONS = [
  { id: 'Gluten-Free', label: 'Gluten-Free', icon: '🌾' },
  { id: 'Vegetarian', label: 'Vegetarian', icon: '🥕' },
  { id: 'Vegan', label: 'Vegan', icon: '🌱' },
  { id: 'Halal', label: 'Halal', icon: '🌙' },
  { id: 'Nut-Free', label: 'Nut-Free Allergy', icon: '🥜' },
  { id: 'Dairy-Free', label: 'Dairy-Free', icon: '🥛' },
  { id: 'Kosher', label: 'Kosher', icon: '✡️' },
  { id: 'Keto / Low-Carb', label: 'Keto / Low-Carb', icon: '🥑' },
  { id: 'Pescatarian', label: 'Pescatarian', icon: '🐟' },
  { id: 'Shellfish-Free', label: 'Shellfish Allergy', icon: '🦐' },
];

export const ALL_CUISINE_PREFERENCES = [
  'Mexican & Street Tacos',
  'Korean BBQ & Fusion',
  'Artisan Smash Burgers',
  'Wood-Fired Pizza',
  'Mediterranean & Gyros',
  'Boba & Artisan Teas',
  'Thai & Southeast Asian',
  'Texas BBQ & Smoked Meats',
  'Pacific Seafood & Poke',
  'Japanese Ramen & Katsu',
  'Indian & South Asian Curry',
  'Gourmet Pastries & Desserts'
];

export interface LoyaltyBadge {
  id: string;
  name: string;
  description: string;
  category: 'reviews' | 'catering' | 'favorites' | 'all';
  icon: 'compass' | 'crown' | 'star' | 'award' | 'flame' | 'calendar' | 'heart' | 'trophy';
  unlocked: boolean;
  progress: number;
  maxProgress: number;
  progressLabel: string;
  perk: string;
  rarity: 'Explorer' | 'Specialist' | 'VIP' | 'Legendary';
  color: string;
}

export interface LoyaltyTierInfo {
  level: number;
  title: string;
  badgeLabel: string;
  minXP: number;
  nextTierXP: number;
  currentXP: number;
  progressPercent: number;
  color: string;
  gradient: string;
  icon: string;
  perks: string[];
}

export interface FoodiePortalCounts {
  favorites: number;
  catering: number;
  reviews: number;
  alerts: number;
  cards: number;
  loyaltyLevel: number;
}

export interface FoodieProfileProps {
  initialTab?: ProfileTab;
  activeTabOverride?: ProfileTab;
  onTabChange?: (tab: ProfileTab) => void;
  hideShellChrome?: boolean;
  onCountsChange?: (counts: FoodiePortalCounts) => void;
}

export function FoodieProfile({
  initialTab = 'favorites',
  activeTabOverride,
  onTabChange,
  hideShellChrome = false,
  onCountsChange
}: FoodieProfileProps = {}) {
  // 1. All hooks placed at the absolute top before any logic/returns
  const { currentUser, userProfile, isFoodie, isSuperAdmin, logout, refreshProfile } = useAuth();
  const { config: portalSettings } = useFoodiePortalSettings();
  const canViewFeature = (enabled: boolean) => enabled || Boolean(isSuperAdmin && portalSettings.superAdminBypassDisabledFeatures);
  const navigate = useNavigate();
  const { favoriteIds, favoritesCount, toggleFavorite } = useFavorites();
  const { data: trucks, loading: trucksLoading } = useTrucks();
  const { data: schedules } = useSchedules();
  const { data: rawLocations } = useLocations();

  const [internalActiveTab, setInternalActiveTab] = useState<ProfileTab>(initialTab);
  const activeTab = activeTabOverride || internalActiveTab;
  const setActiveTab = (tab: ProfileTab) => {
    setInternalActiveTab(tab);
    if (onTabChange) onTabChange(tab);
  };
  const [searchQuery, setSearchQuery] = useState('');
  const debouncedSearch = useDebouncedValue(searchQuery, 300);
  const [selectedCuisine, setSelectedCuisine] = useState<string>('All');
  
  // Catering Requests State
  const [cateringRequests, setCateringRequests] = useState<CateringRequest[]>([]);
  const [cateringLoading, setCateringLoading] = useState(false);
  const [cateringFilter, setCateringFilter] = useState<'all' | 'active' | 'completed'>('all');
  const [savedCateringDraft, setSavedCateringDraft] = useState<CateringRfpDraft | null>(null);
  const [confirmDiscardDraft, setConfirmDiscardDraft] = useState(false);

  // Reviews State
  const [userReviews, setUserReviews] = useState<Review[]>([]);
  const [reviewsLoading, setReviewsLoading] = useState(false);
  const [editingReviewId, setEditingReviewId] = useState<string | null>(null);
  const [editRating, setEditRating] = useState<number>(5);
  const [editComment, setEditComment] = useState<string>('');
  const [savingReview, setSavingReview] = useState(false);

  // Loyalty & Badges filter state
  const [badgeCategoryFilter, setBadgeCategoryFilter] = useState<'all' | 'unlocked' | 'reviews' | 'catering'>('all');
  const [selectedBadgeModal, setSelectedBadgeModal] = useState<LoyaltyBadge | null>(null);

  // Collector Trading Cards state
  const [collectedCardsMap, setCollectedCardsMap] = useState<Record<string, FoodieTradingCard>>({});

  // Two-step deletion states (Anti-Sandbox alert/confirm)
  const [confirmDeleteReviewId, setConfirmDeleteReviewId] = useState<string | null>(null);
  const [confirmClearFavorites, setConfirmClearFavorites] = useState(false);

  // Subscriptions Modal & Active Truck Arrival Alerts State
  const [showSubsModal, setShowSubsModal] = useState(false);
  const [userSubscriptions, setUserSubscriptions] = useState<TruckSubscription[]>([]);
  const [subsLoading, setSubsLoading] = useState(false);
  const [unsubscribingSubId, setUnsubscribingSubId] = useState<string | null>(null);
  const [subscribingTruckId, setSubscribingTruckId] = useState<string | null>(null);
  const [notificationMsg, setNotificationMsg] = useState<{ text: string; type: 'success' | 'error' } | null>(null);

  // Account Settings State
  const [accountSubTab, setAccountSubTab] = useState<AccountSubTab>('profile');
  const [displayNameInput, setDisplayNameInput] = useState<string>(currentUser?.displayName || userProfile?.name || '');
  const [phoneInput, setPhoneInput] = useState<string>(userProfile?.phone || '');
  const [neighborhoodInput, setNeighborhoodInput] = useState<string>(userProfile?.foodiePreferences?.neighborhood || 'Downtown Bellevue');
  const [bioInput, setBioInput] = useState<string>(userProfile?.foodiePreferences?.bio || '');
  const [avatarUrlInput, setAvatarUrlInput] = useState<string>(currentUser?.photoURL || userProfile?.photoURL || '');
  const [selectedAvatarPreset, setSelectedAvatarPreset] = useState<string>(userProfile?.foodiePreferences?.avatarPreset || '');
  const [dietaryRestrictions, setDietaryRestrictions] = useState<string[]>(userProfile?.foodiePreferences?.dietaryRestrictions || []);
  const [favoriteCuisines, setFavoriteCuisines] = useState<string[]>(userProfile?.foodiePreferences?.favoriteCuisines || []);
  const [budgetPreference, setBudgetPreference] = useState<'$' | '$$' | '$$$'>(userProfile?.foodiePreferences?.pricePreference || '$$');
  const [emailArrivalAlerts, setEmailArrivalAlerts] = useState<boolean>(userProfile?.foodiePreferences?.emailNotifications?.arrivalAlerts ?? true);
  const [emailCateringAlerts, setEmailCateringAlerts] = useState<boolean>(userProfile?.foodiePreferences?.emailNotifications?.cateringUpdates ?? true);
  const [emailDigest, setEmailDigest] = useState<boolean>(userProfile?.foodiePreferences?.emailNotifications?.weeklyScheduleDigest ?? true);
  const [emailPromotions, setEmailPromotions] = useState<boolean>(userProfile?.foodiePreferences?.emailNotifications?.promotionsAndDiscounts ?? true);
  const [emailNeighborhoodPulse, setEmailNeighborhoodPulse] = useState<boolean>(userProfile?.foodiePreferences?.emailNotifications?.neighborhoodLunchPulse ?? true);
  const [showNameOnReviews, setShowNameOnReviews] = useState<boolean>(userProfile?.foodiePreferences?.privacySettings?.showFullNameOnReviews ?? true);
  const [allowDirectMessages, setAllowDirectMessages] = useState<boolean>(userProfile?.foodiePreferences?.privacySettings?.allowDirectMessages ?? true);
  const [isSavingAccount, setIsSavingAccount] = useState<boolean>(false);
  const [passwordResetSent, setPasswordResetSent] = useState<boolean>(false);
  const [isSendingReset, setIsSendingReset] = useState<boolean>(false);
  const [confirmSignOutModal, setConfirmSignOutModal] = useState<boolean>(false);
  const [confirmResetPrefsModal, setConfirmResetPrefsModal] = useState<boolean>(false);

  // Database Neighborhoods & Custom Neighborhood Creation State
  const [databaseNeighborhoods, setDatabaseNeighborhoods] = useState<NeighborhoodItem[]>([]);
  const [loadingNeighborhoods, setLoadingNeighborhoods] = useState<boolean>(true);
  const [showAddCustomNeighborhoodModal, setShowAddCustomNeighborhoodModal] = useState<boolean>(false);
  const [customNeighborhoodName, setCustomNeighborhoodName] = useState<string>('');
  const [customNeighborhoodCity, setCustomNeighborhoodCity] = useState<string>('Bellevue');
  const [customNeighborhoodError, setCustomNeighborhoodError] = useState<string | null>(null);
  const [isSavingCustomNeighborhood, setIsSavingCustomNeighborhood] = useState<boolean>(false);
  const [neighborhoodSearchFilter, setNeighborhoodSearchFilter] = useState<string>('');
  const [showNeighborhoodPulseModal, setShowNeighborhoodPulseModal] = useState<boolean>(false);

  // Load database areas & custom neighborhoods on mount & location sync
  useEffect(() => {
    let isMounted = true;
    async function fetchNeighborhoods() {
      setLoadingNeighborhoods(true);
      try {
        const list = await neighborhoodService.getAllNeighborhoods(rawLocations);
        if (isMounted) {
          setDatabaseNeighborhoods(list);
        }
      } catch (err) {
        console.warn('Could not load database neighborhoods:', err);
      } finally {
        if (isMounted) {
          setLoadingNeighborhoods(false);
        }
      }
    }
    fetchNeighborhoods();
    return () => {
      isMounted = false;
    };
  }, [rawLocations]);

  // Sync account form inputs when auth loads
  useEffect(() => {
    if (currentUser?.displayName || userProfile?.name) {
      setDisplayNameInput(currentUser?.displayName || userProfile?.name || '');
    }
    if (userProfile?.phone) {
      setPhoneInput(userProfile.phone);
    }
    if (userProfile?.photoURL || currentUser?.photoURL) {
      setAvatarUrlInput(userProfile?.photoURL || currentUser?.photoURL || '');
    }
    if (userProfile?.foodiePreferences) {
      const prefs = userProfile.foodiePreferences;
      if (prefs.neighborhood) setNeighborhoodInput(prefs.neighborhood);
      if (prefs.bio !== undefined) setBioInput(prefs.bio);
      if (prefs.avatarPreset) setSelectedAvatarPreset(prefs.avatarPreset);
      if (prefs.dietaryRestrictions) setDietaryRestrictions(prefs.dietaryRestrictions);
      if (prefs.favoriteCuisines) setFavoriteCuisines(prefs.favoriteCuisines);
      if (prefs.pricePreference) setBudgetPreference(prefs.pricePreference);
      if (prefs.emailNotifications) {
        if (prefs.emailNotifications.arrivalAlerts !== undefined) setEmailArrivalAlerts(prefs.emailNotifications.arrivalAlerts);
        if (prefs.emailNotifications.cateringUpdates !== undefined) setEmailCateringAlerts(prefs.emailNotifications.cateringUpdates);
        if (prefs.emailNotifications.weeklyScheduleDigest !== undefined) setEmailDigest(prefs.emailNotifications.weeklyScheduleDigest);
        if (prefs.emailNotifications.promotionsAndDiscounts !== undefined) setEmailPromotions(prefs.emailNotifications.promotionsAndDiscounts);
        if (prefs.emailNotifications.neighborhoodLunchPulse !== undefined) setEmailNeighborhoodPulse(prefs.emailNotifications.neighborhoodLunchPulse);
      }
      if (prefs.privacySettings) {
        if (prefs.privacySettings.showFullNameOnReviews !== undefined) setShowNameOnReviews(prefs.privacySettings.showFullNameOnReviews);
        if (prefs.privacySettings.allowDirectMessages !== undefined) setAllowDirectMessages(prefs.privacySettings.allowDirectMessages);
      }
    }
  }, [currentUser, userProfile]);

  // Map locations by ID
  const locationsMap = useMemo(() => {
    const map: Record<string, Location> = {};
    rawLocations.forEach(loc => {
      map[loc.id] = loc;
    });
    return map;
  }, [rawLocations]);

  // Map trucks by ID
  const trucksMap = useMemo(() => {
    const map: Record<string, Truck> = {};
    trucks.forEach(t => {
      map[t.id] = t;
    });
    return map;
  }, [trucks]);

  // Filter trucks to only user's favorited list
  const favoriteTrucks = useMemo(() => {
    return trucks.filter(t => favoriteIds.includes(t.id));
  }, [trucks, favoriteIds]);

  // Available cuisines in favorites
  const availableCuisines = useMemo(() => {
    const set = new Set<string>();
    favoriteTrucks.forEach(t => {
      if (t.cuisine) {
        t.cuisine.split(',').forEach(c => set.add(c.trim()));
      }
    });
    return Array.from(set).sort();
  }, [favoriteTrucks]);

  // Filtered favorite trucks by search and cuisine
  const filteredFavorites = useMemo(() => {
    return favoriteTrucks.filter(truck => {
      const q = debouncedSearch.toLowerCase().trim();
      const matchesSearch = !q || 
        truck.name.toLowerCase().includes(q) ||
        (truck.cuisine && truck.cuisine.toLowerCase().includes(q)) ||
        (truck.description && truck.description.toLowerCase().includes(q));

      const matchesCuisine = selectedCuisine === 'All' || 
        (truck.cuisine && truck.cuisine.toLowerCase().includes(selectedCuisine.toLowerCase()));

      return matchesSearch && matchesCuisine;
    });
  }, [favoriteTrucks, debouncedSearch, selectedCuisine]);

  // Load Catering Requests & Active Draft
  const loadCateringRequests = useCallback(async () => {
    setCateringLoading(true);
    try {
      if (currentUser?.email) {
        const list = await cateringService.getRequestsByEmail(currentUser.email);
        setCateringRequests(list);
      } else {
        setCateringRequests([]);
      }
      const draft = await cateringDraftService.loadDraft(currentUser?.uid);
      setSavedCateringDraft(draft);
    } catch (err) {
      console.warn('Could not load catering requests for foodie:', err);
    } finally {
      setCateringLoading(false);
    }
  }, [currentUser?.email, currentUser?.uid]);

  // RFP Permanent Deletion State & Handler
  const [deleteConfirmReqId, setDeleteConfirmReqId] = useState<string | null>(null);
  const [deletingReqId, setDeletingReqId] = useState<string | null>(null);

  const handleDeleteRfp = async (reqId: string) => {
    if (!reqId) return;
    setDeletingReqId(reqId);
    // Optimistically update local state immediately so RFP disappears without page refresh
    setCateringRequests(prev => prev.filter(r => r.id !== reqId));
    setDeleteConfirmReqId(null);

    try {
      await cateringService.deleteCateringRequest(reqId);
    } catch (err) {
      console.error('Failed to delete RFP in Foodie Hub:', err);
      // Re-sync with Firestore if unexpected failure occurs
      await loadCateringRequests();
    } finally {
      setDeletingReqId(null);
    }
  };

  // Load User Reviews
  const loadUserReviews = useCallback(async () => {
    if (!currentUser) {
      setUserReviews([]);
      return;
    }
    setReviewsLoading(true);
    try {
      const reviews = await reviewService.getReviewsByUser(currentUser.uid);
      setUserReviews(reviews);
    } catch (err) {
      console.warn('Could not load user reviews:', err);
    } finally {
      setReviewsLoading(false);
    }
  }, [currentUser]);

  // Effects to load data
  useEffect(() => {
    loadCateringRequests();
  }, [loadCateringRequests]);

  useEffect(() => {
    loadUserReviews();
  }, [loadUserReviews]);

  // Load Collector Trading Cards
  const loadTradingCards = useCallback(async () => {
    try {
      const map = await tradingCardService.getUserCards(currentUser?.uid);
      setCollectedCardsMap(map);
    } catch (err) {
      console.warn('Could not load foodie trading cards:', err);
    }
  }, [currentUser?.uid]);

  useEffect(() => {
    loadTradingCards();
  }, [loadTradingCards]);

  // Load Subscribed Food Truck Arrival Alerts
  const loadUserSubscriptions = useCallback(async () => {
    const emailToQuery = currentUser?.email || userProfile?.email || localStorage.getItem('bellevue_trucks_subscriber_email') || '';
    if (!emailToQuery.trim()) {
      setUserSubscriptions([]);
      return;
    }
    setSubsLoading(true);
    try {
      const subs = await subscriptionService.getSubscriptionsByEmail(emailToQuery.trim());
      setUserSubscriptions(subs);
    } catch (err: any) {
      console.warn('Could not load truck subscriptions:', err);
    } finally {
      setSubsLoading(false);
    }
  }, [currentUser?.email, userProfile?.email]);

  useEffect(() => {
    loadUserSubscriptions();
  }, [loadUserSubscriptions]);

  const handleQuickSubscribeTruck = async (truck: Truck) => {
    const targetEmail = currentUser?.email || userProfile?.email || '';
    if (!targetEmail) {
      setShowSubsModal(true);
      return;
    }
    setSubscribingTruckId(truck.id);
    try {
      await subscriptionService.subscribe(truck.id, truck.name, targetEmail);
      await loadUserSubscriptions();
      setNotificationMsg({
        text: `Subscribed to arrival alerts for ${truck.name}!`,
        type: 'success'
      });
    } catch (err: any) {
      setNotificationMsg({
        text: err?.message || `Failed to subscribe to ${truck.name}.`,
        type: 'error'
      });
    } finally {
      setSubscribingTruckId(null);
    }
  };

  const handleQuickUnsubscribeTruck = async (sub: TruckSubscription) => {
    setUnsubscribingSubId(sub.id);
    try {
      await subscriptionService.unsubscribe(sub.truckId, sub.email);
      setUserSubscriptions(prev => prev.filter(s => s.id !== sub.id));
      setNotificationMsg({
        text: `Unsubscribed from ${sub.truckName} arrival alerts.`,
        type: 'success'
      });
    } catch (err: any) {
      setNotificationMsg({
        text: err?.message || 'Failed to unsubscribe from truck alerts.',
        type: 'error'
      });
    } finally {
      setUnsubscribingSubId(null);
    }
  };

  const handleCardCollected = (result: CheckInResult) => {
    setCollectedCardsMap((prev) => ({
      ...prev,
      [result.card.truckId]: result.card
    }));
    setNotificationMsg({
      text: result.isNewUnlock
        ? `Unlocked ${result.card.truckName} Trading Card (+${result.xpEarned} XP)!`
        : result.didUpgradeRarity
        ? `Upgraded ${result.card.truckName} Card to ${result.card.rarity.toUpperCase()} (+${result.xpEarned} XP)!`
        : `Logged visit #${result.card.visitCount} at ${result.card.truckName} (+${result.xpEarned} XP)!`,
      type: 'success'
    });
  };

  // Auto-dismiss notification
  useEffect(() => {
    if (notificationMsg) {
      const timer = setTimeout(() => setNotificationMsg(null), 4000);
      return () => clearTimeout(timer);
    }
  }, [notificationMsg]);

  // =========================================================================
  // LOYALTY TIER & BADGE CALCULATION ENGINE
  // =========================================================================
  const reviewCount = userReviews.length;
  const cateringCount = cateringRequests.length;
  const favCount = favoriteIds.length;
  const collectedCardsCount = Object.keys(collectedCardsMap).length;
  const cardCollectionXP = useMemo(
    () => tradingCardService.calculateCardCollectionXP(collectedCardsMap),
    [collectedCardsMap]
  );

  // XP Formula: 35 XP per review + 75 XP per Catering RFP + 10 XP per Favorited Truck + Trading Card XP
  const totalXP = useMemo(() => {
    const reviewXP = reviewCount * 35;
    const cateringXP = cateringCount * 75;
    const favXP = favCount * 10;
    return reviewXP + cateringXP + favXP + cardCollectionXP;
  }, [reviewCount, cateringCount, favCount, cardCollectionXP]);

  // Compute Tier Level based on total XP and core achievements
  const loyaltyTier = useMemo<LoyaltyTierInfo>(() => {
    if (totalXP >= 500 || (cateringCount >= 4 && reviewCount >= 5)) {
      return {
        level: 5,
        title: 'Epicurean Legend',
        badgeLabel: '💎 Epicurean Legend',
        minXP: 500,
        nextTierXP: 1000,
        currentXP: totalXP,
        progressPercent: Math.min(100, Math.round(((totalXP - 500) / 500) * 100)),
        color: 'from-rose-500 to-amber-500 text-rose-500 border-rose-500/30 bg-rose-500/10',
        gradient: 'from-rose-600 via-pink-600 to-amber-500',
        icon: '💎',
        perks: [
          'Exclusive VIP Invitations to Secret Menu Tastings',
          'Maximum 15% QR Voucher Instant Truck Discount',
          'Direct Priority Concierge Hotline for Corporate Events',
          'Legendary Profile Glow & Hall of Fame Badge'
        ]
      };
    } else if (totalXP >= 250 || cateringCount >= 2 || reviewCount >= 5) {
      return {
        level: 4,
        title: 'Catering VIP',
        badgeLabel: '👑 Catering VIP',
        minXP: 250,
        nextTierXP: 500,
        currentXP: totalXP,
        progressPercent: Math.min(100, Math.round(((totalXP - 250) / 250) * 100)),
        color: 'from-purple-500 to-indigo-500 text-purple-400 border-purple-500/30 bg-purple-500/10',
        gradient: 'from-purple-600 via-indigo-600 to-blue-600',
        icon: '👑',
        perks: [
          'Guaranteed Under-2hr RFP Response from Top Bellevue Trucks',
          'Custom Multi-Truck Fleet Coordination Assistance',
          '10% QR Voucher Window Discount Network',
          'Catering VIP Badge in All Inquiry Direct Lines'
        ]
      };
    } else if (totalXP >= 120 || (cateringCount >= 1 && reviewCount >= 2) || reviewCount >= 3) {
      return {
        level: 3,
        title: 'Flavor Connoisseur',
        badgeLabel: '🌟 Flavor Connoisseur',
        minXP: 120,
        nextTierXP: 250,
        currentXP: totalXP,
        progressPercent: Math.min(100, Math.round(((totalXP - 120) / 130) * 100)),
        color: 'from-amber-500 to-yellow-500 text-amber-400 border-amber-500/30 bg-amber-500/10',
        gradient: 'from-amber-500 via-yellow-600 to-orange-500',
        icon: '🌟',
        perks: [
          'Verified Window Reviewer Status with High Visibility',
          'Priority Slot on Popular Food Truck Pop-Up Alerts',
          '8% Instant QR Window Voucher Access',
          'Direct Messaging Access with Food Truck Operators'
        ]
      };
    } else if (totalXP >= 45 || reviewCount >= 1 || cateringCount >= 1) {
      return {
        level: 2,
        title: 'Bellevue Foodie Insider',
        badgeLabel: '🌮 Foodie Insider',
        minXP: 45,
        nextTierXP: 120,
        currentXP: totalXP,
        progressPercent: Math.min(100, Math.round(((totalXP - 45) / 75) * 100)),
        color: 'from-emerald-500 to-teal-500 text-emerald-400 border-emerald-500/30 bg-emerald-500/10',
        gradient: 'from-emerald-600 via-teal-600 to-cyan-600',
        icon: '🌮',
        perks: [
          'Instant Email Arrival Notifications for Saved Trucks',
          '5% Window QR Discount Voucher at Participating Trucks',
          'Ability to Submit and Edit Live Truck Reviews',
          'Saved Favorites Multi-Device Sync'
        ]
      };
    } else {
      return {
        level: 1,
        title: 'Foodie Explorer',
        badgeLabel: '🥑 Foodie Explorer',
        minXP: 0,
        nextTierXP: 45,
        currentXP: totalXP,
        progressPercent: Math.min(100, Math.round((totalXP / 45) * 100)),
        color: 'from-slate-400 to-indigo-400 text-indigo-300 border-indigo-500/30 bg-indigo-500/10',
        gradient: 'from-slate-700 via-indigo-900 to-slate-900',
        icon: '🥑',
        perks: [
          'Browse Real-Time Food Truck Locations & Menus',
          'Curate Unlimited Favorite Food Trucks',
          'Submit Catering & Corporate Event RFPs',
          'View Community Feeds and Window Reviews'
        ]
      };
    }
  }, [totalXP, cateringCount, reviewCount]);

  // Complete Badges Catalog
  const allBadges = useMemo<LoyaltyBadge[]>(() => {
    return [
      {
        id: 'foodie_explorer',
        name: 'Foodie Explorer',
        description: 'Initiated your journey across the Bellevue and Puget Sound street food ecosystem.',
        category: 'all',
        icon: 'compass',
        unlocked: true,
        progress: 1,
        maxProgress: 1,
        progressLabel: 'Unlocked on Join',
        perk: 'Unlocks interactive food truck discovery & map pins',
        rarity: 'Explorer',
        color: 'from-blue-500 to-indigo-600 text-blue-400'
      },
      {
        id: 'first_bite_reviewer',
        name: 'First Bite Reviewer',
        description: 'Authored your first verified review for a local food truck.',
        category: 'reviews',
        icon: 'star',
        unlocked: reviewCount >= 1,
        progress: Math.min(reviewCount, 1),
        maxProgress: 1,
        progressLabel: `${Math.min(reviewCount, 1)} / 1 Review`,
        perk: 'Earns Verified Diner status tag on public truck reviews',
        rarity: 'Explorer',
        color: 'from-amber-400 to-amber-600 text-amber-400'
      },
      {
        id: 'taste_master',
        name: 'Taste Master',
        description: 'Consistently reviewing local trucks with at least 3 detailed ratings.',
        category: 'reviews',
        icon: 'award',
        unlocked: reviewCount >= 3,
        progress: Math.min(reviewCount, 3),
        maxProgress: 3,
        progressLabel: `${Math.min(reviewCount, 3)} / 3 Reviews`,
        perk: 'Boosts review helpfulness rank in truck cards',
        rarity: 'Specialist',
        color: 'from-yellow-400 to-orange-500 text-yellow-400'
      },
      {
        id: 'critic_extraordinaire',
        name: 'Critic Extraordinaire',
        description: 'Authored 5 or more comprehensive ratings across multiple mobile cuisines.',
        category: 'reviews',
        icon: 'flame',
        unlocked: reviewCount >= 5,
        progress: Math.min(reviewCount, 5),
        maxProgress: 5,
        progressLabel: `${Math.min(reviewCount, 5)} / 5 Reviews`,
        perk: 'Unlocks 8% QR Window Discount tier',
        rarity: 'VIP',
        color: 'from-rose-500 to-red-600 text-rose-400'
      },
      {
        id: 'event_starter',
        name: 'Event Starter',
        description: 'Submitted your first corporate or private food truck Catering RFP.',
        category: 'catering',
        icon: 'calendar',
        unlocked: cateringCount >= 1,
        progress: Math.min(cateringCount, 1),
        maxProgress: 1,
        progressLabel: `${Math.min(cateringCount, 1)} / 1 Inquiry`,
        perk: 'Unlocks Client Event Vault quote management',
        rarity: 'Explorer',
        color: 'from-emerald-500 to-teal-600 text-emerald-400'
      },
      {
        id: 'catering_vip',
        name: 'Catering VIP',
        description: 'Coordinated multiple catering events (2+ RFPs) with food truck fleets.',
        category: 'catering',
        icon: 'crown',
        unlocked: cateringCount >= 2,
        progress: Math.min(cateringCount, 2),
        maxProgress: 2,
        progressLabel: `${Math.min(cateringCount, 2)} / 2 RFPs`,
        perk: 'Priority dispatch queue and direct vendor negotiation line',
        rarity: 'VIP',
        color: 'from-purple-500 to-indigo-600 text-purple-400'
      },
      {
        id: 'truck_tracker',
        name: 'Truck Tracker',
        description: 'Saved 3 or more food trucks to your curated personal fleet.',
        category: 'favorites',
        icon: 'heart',
        unlocked: favCount >= 3,
        progress: Math.min(favCount, 3),
        maxProgress: 3,
        progressLabel: `${Math.min(favCount, 3)} / 3 Favorites`,
        perk: 'Personalized weekly schedule dispatch digest',
        rarity: 'Specialist',
        color: 'from-pink-500 to-rose-600 text-pink-400'
      },
      {
        id: 'bellevue_legend',
        name: 'Bellevue Local Legend',
        description: 'Curated 5+ favorite trucks and written 2+ verified reviews in the Puget Sound area.',
        category: 'all',
        icon: 'trophy',
        unlocked: favCount >= 5 && reviewCount >= 2,
        progress: (favCount >= 5 ? 1 : 0) + (reviewCount >= 2 ? 1 : 0),
        maxProgress: 2,
        progressLabel: `${favCount}/5 Favs • ${reviewCount}/2 Revs`,
        perk: 'Maximum 15% QR instant voucher discount eligibility',
        rarity: 'Legendary',
        color: 'from-amber-400 via-rose-500 to-purple-600 text-amber-300'
      },
      {
        id: 'deck_collector_master',
        name: 'Trading Card Collector',
        description: 'Checked in at 3 or more food trucks to unlock their 3D holographic collector trading cards.',
        category: 'all',
        icon: 'award',
        unlocked: collectedCardsCount >= 3,
        progress: Math.min(collectedCardsCount, 3),
        maxProgress: 3,
        progressLabel: `${Math.min(collectedCardsCount, 3)} / 3 Cards`,
        perk: 'Unlocks Bellevue Starter Trio 10% QR Window Voucher',
        rarity: 'VIP',
        color: 'from-amber-400 to-orange-600 text-amber-300'
      }
    ];
  }, [reviewCount, cateringCount, favCount, collectedCardsCount]);

  // Filtered badges based on user selection
  const filteredBadges = useMemo(() => {
    return allBadges.filter(b => {
      if (badgeCategoryFilter === 'all') return true;
      if (badgeCategoryFilter === 'unlocked') return b.unlocked;
      if (badgeCategoryFilter === 'reviews') return b.category === 'reviews';
      if (badgeCategoryFilter === 'catering') return b.category === 'catering';
      return true;
    });
  }, [allBadges, badgeCategoryFilter]);

  const unlockedBadgesCount = useMemo(() => {
    return allBadges.filter(b => b.unlocked).length;
  }, [allBadges]);

  // Review Edit Handlers
  const handleStartEditReview = (review: Review) => {
    setEditingReviewId(review.id);
    setEditRating(review.rating);
    setEditComment(review.comment);
  };

  const handleCancelEditReview = () => {
    setEditingReviewId(null);
    setEditRating(5);
    setEditComment('');
  };

  const handleSaveReview = async (review: Review) => {
    if (!editComment.trim()) {
      setNotificationMsg({ text: 'Review comment cannot be empty.', type: 'error' });
      return;
    }
    setSavingReview(true);
    try {
      await reviewService.updateReview(review.id, editRating, editComment.trim(), review.truckId);
      setNotificationMsg({ text: 'Review updated successfully!', type: 'success' });
      setEditingReviewId(null);
      await loadUserReviews();
    } catch (err: any) {
      setNotificationMsg({ text: err?.message || 'Failed to update review.', type: 'error' });
    } finally {
      setSavingReview(false);
    }
  };

  const handleDeleteReview = async (review: Review) => {
    try {
      await reviewService.deleteReview(review.id, review.truckId);
      setNotificationMsg({ text: 'Review deleted successfully.', type: 'success' });
      setConfirmDeleteReviewId(null);
      await loadUserReviews();
    } catch (err: any) {
      setNotificationMsg({ text: 'Failed to delete review.', type: 'error' });
    }
  };

  const handleClearAllFavorites = () => {
    favoriteIds.forEach(id => toggleFavorite(id));
    setConfirmClearFavorites(false);
    setNotificationMsg({ text: 'All favorite food trucks removed.', type: 'success' });
  };

  // Toggle Dietary Tag
  const handleToggleDietary = (tagId: string) => {
    setDietaryRestrictions(prev => 
      prev.includes(tagId) ? prev.filter(t => t !== tagId) : [...prev, tagId]
    );
  };

  // Toggle Cuisine Preference Tag
  const handleToggleCuisine = (cuisine: string) => {
    setFavoriteCuisines(prev => 
      prev.includes(cuisine) ? prev.filter(c => c !== cuisine) : [...prev, cuisine]
    );
  };

  // Select Avatar Preset
  const handleSelectAvatarPreset = (preset: typeof AVATAR_PRESETS[0]) => {
    setSelectedAvatarPreset(preset.id);
    setAvatarUrlInput(preset.url);
  };

  // Computed Neighborhood Live Pulse from database
  const neighborhoodPulse = useMemo(() => {
    return neighborhoodService.calculateNeighborhoodInsights(
      neighborhoodInput,
      rawLocations,
      schedules,
      trucks,
      favoriteCuisines
    );
  }, [neighborhoodInput, rawLocations, schedules, trucks, favoriteCuisines]);

  // Filtered Neighborhoods based on search query in modal/selector
  const filteredDatabaseNeighborhoods = useMemo(() => {
    if (!neighborhoodSearchFilter.trim()) return databaseNeighborhoods;
    const q = neighborhoodSearchFilter.toLowerCase().trim();
    return databaseNeighborhoods.filter(
      (n) =>
        n.name.toLowerCase().includes(q) ||
        n.city.toLowerCase().includes(q) ||
        (n.description && n.description.toLowerCase().includes(q))
    );
  }, [databaseNeighborhoods, neighborhoodSearchFilter]);

  // Handler for adding a new custom neighborhood
  const handleAddCustomNeighborhood = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    const name = customNeighborhoodName.trim();
    if (!name) {
      setCustomNeighborhoodError('Please enter a neighborhood or district name.');
      return;
    }

    // Check if duplicate exists
    const existing = databaseNeighborhoods.find(
      (n) => n.name.toLowerCase().trim() === name.toLowerCase()
    );
    if (existing) {
      setNeighborhoodInput(existing.name);
      setShowAddCustomNeighborhoodModal(false);
      setCustomNeighborhoodName('');
      setCustomNeighborhoodError(null);
      setNotificationMsg({ text: `Switched to existing area: ${existing.name}`, type: 'success' });
      return;
    }

    setIsSavingCustomNeighborhood(true);
    setCustomNeighborhoodError(null);
    try {
      const added = await neighborhoodService.addCustomNeighborhood(
        name,
        customNeighborhoodCity.trim() || 'Bellevue',
        currentUser?.uid
      );
      setDatabaseNeighborhoods((prev) => [added, ...prev]);
      setNeighborhoodInput(added.name);
      setShowAddCustomNeighborhoodModal(false);
      setCustomNeighborhoodName('');
      setCustomNeighborhoodCity('Bellevue');
      setNotificationMsg({
        text: `Custom neighborhood "${added.name}" added to database and set as primary!`,
        type: 'success'
      });
    } catch (err: any) {
      setCustomNeighborhoodError(err?.message || 'Failed to save custom neighborhood.');
    } finally {
      setIsSavingCustomNeighborhood(false);
    }
  };

  // Save All Account & Foodie Settings
  const handleSaveAccountDetails = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (!currentUser) return;
    setIsSavingAccount(true);

    const resolvedNeighborhoodGps = foodieGpsCacheService.resolveNeighborhoodCoords(neighborhoodInput);
    const existingSavedGps = foodieGpsCacheService.getSavedFoodieOrSearchGps(userProfile);

    const foodiePrefs: FoodiePreferences = {
      dietaryRestrictions,
      favoriteCuisines,
      neighborhood: neighborhoodInput,
      bio: bioInput.trim(),
      avatarPreset: selectedAvatarPreset || undefined,
      pricePreference: budgetPreference,
      ...(resolvedNeighborhoodGps
        ? {
            lastGpsLocation: {
              lat: resolvedNeighborhoodGps.lat,
              lng: resolvedNeighborhoodGps.lng,
              label: `Foodie Hub: ${resolvedNeighborhoodGps.label}`,
              source: 'foodie_profile',
              updatedAt: new Date().toISOString()
            }
          }
        : existingSavedGps
        ? { lastGpsLocation: existingSavedGps }
        : {}),
      emailNotifications: {
        arrivalAlerts: emailArrivalAlerts,
        cateringUpdates: emailCateringAlerts,
        weeklyScheduleDigest: emailDigest,
        promotionsAndDiscounts: emailPromotions,
        neighborhoodLunchPulse: emailNeighborhoodPulse
      },
      privacySettings: {
        showFullNameOnReviews: showNameOnReviews,
        allowDirectMessages: allowDirectMessages
      }
    };

    try {
      const chosenPhoto = avatarUrlInput.trim() || undefined;
      await userService.updateFoodieSettings(currentUser.uid, {
        name: displayNameInput.trim() || undefined,
        phone: phoneInput.trim() || undefined,
        photoURL: chosenPhoto,
        foodiePreferences: foodiePrefs
      }, currentUser);

      if (resolvedNeighborhoodGps) {
        await foodieGpsCacheService.saveUserGpsSearchLocation({
          lat: resolvedNeighborhoodGps.lat,
          lng: resolvedNeighborhoodGps.lng,
          label: `Foodie Hub: ${resolvedNeighborhoodGps.label}`,
          source: 'foodie_profile',
          uid: currentUser.uid
        });
      }

      await refreshProfile();
      setNotificationMsg({ text: 'Account settings & foodie preferences saved successfully!', type: 'success' });
    } catch (err: any) {
      setNotificationMsg({ text: err?.message || 'Failed to update account settings.', type: 'error' });
    } finally {
      setIsSavingAccount(false);
    }
  };

  // Reset Dietary & Taste Preferences to Default
  const handleResetPreferences = async () => {
    setDietaryRestrictions([]);
    setFavoriteCuisines([]);
    setBudgetPreference('$$');
    setBioInput('');
    setConfirmResetPrefsModal(false);
    
    if (currentUser) {
      try {
        await userService.updateFoodieSettings(currentUser.uid, {
          foodiePreferences: {
            dietaryRestrictions: [],
            favoriteCuisines: [],
            neighborhood: neighborhoodInput,
            bio: '',
            pricePreference: '$$',
            emailNotifications: {
              arrivalAlerts: true,
              cateringUpdates: true,
              weeklyScheduleDigest: true,
              promotionsAndDiscounts: true
            },
            privacySettings: {
              showFullNameOnReviews: true,
              allowDirectMessages: true
            }
          }
        }, currentUser);
        await refreshProfile();
        setNotificationMsg({ text: 'Foodie preferences reset to default.', type: 'success' });
      } catch (err) {
        console.warn('Could not reset preferences:', err);
      }
    }
  };

  const handleSendPasswordReset = async () => {
    if (!currentUser?.email) return;
    setIsSendingReset(true);
    try {
      await sendPasswordResetEmail(auth, currentUser.email);
      setPasswordResetSent(true);
      setNotificationMsg({ text: `Password reset link sent to ${currentUser.email}`, type: 'success' });
    } catch (err: any) {
      setNotificationMsg({ text: err?.message || 'Failed to send password reset email.', type: 'error' });
    } finally {
      setIsSendingReset(false);
    }
  };

  const handleSignOut = async () => {
    setConfirmSignOutModal(false);
    try {
      await logout();
      navigate('/login');
    } catch (err) {
      console.error('Failed to log out:', err);
    }
  };

  // Helper to get today's active schedule for a truck
  const getTruckTodayStatus = (truckId: string) => {
    const truckSchedules = schedules.filter(s => s.truckId === truckId);
    const today = new Date().toISOString().split('T')[0];
    const todaySched = truckSchedules.find(s => s.date === today);

    if (todaySched && locationsMap[todaySched.locationId]) {
      const loc = locationsMap[todaySched.locationId];
      return {
        isOpenToday: true,
        locationName: loc.name,
        time: `${todaySched.startTime || '11:00 AM'} - ${todaySched.endTime || '2:00 PM'}`,
        address: loc.address
      };
    }
    return {
      isOpenToday: false,
      locationName: null,
      time: null,
      address: null
    };
  };

  // Sync live counts up to FoodieProfilePage so single tab strip badges stay accurate
  useEffect(() => {
    if (!onCountsChange) return;
    onCountsChange({
      favorites: favoritesCount,
      catering: cateringCount,
      reviews: reviewCount,
      alerts: userSubscriptions.length,
      cards: collectedCardsCount,
      loyaltyLevel: loyaltyTier.level
    });
  }, [
    onCountsChange,
    favoritesCount,
    cateringCount,
    reviewCount,
    userSubscriptions.length,
    collectedCardsCount,
    loyaltyTier.level
  ]);

  // Filter catering requests based on sub-tab
  const isClosedOrPastStatus = useCallback((rawStatus?: string) => {
    const s = (rawStatus || '').toUpperCase();
    return (
      s === 'COMPLETED' ||
      s === 'CANCELLED' ||
      s === 'CANCELLED_WITH_FEE' ||
      s === 'CLOSED' ||
      s === 'CANCELLATION_PENDING'
    );
  }, []);

  const closedCateringCount = useMemo(
    () => cateringRequests.filter((r) => isClosedOrPastStatus(r.status as string)).length,
    [cateringRequests, isClosedOrPastStatus]
  );
  const activeCateringCount = cateringRequests.length - closedCateringCount;

  const filteredCateringRequests = useMemo(() => {
    if (cateringFilter === 'all') return cateringRequests;
    if (cateringFilter === 'active') {
      return cateringRequests.filter((r) => !isClosedOrPastStatus(r.status as string));
    }
    return cateringRequests.filter((r) => isClosedOrPastStatus(r.status as string));
  }, [cateringRequests, cateringFilter, isClosedOrPastStatus]);

  // Compute average rating given by this foodie
  const averageRatingGiven = useMemo(() => {
    if (userReviews.length === 0) return 0;
    const sum = userReviews.reduce((acc, r) => acc + (Number(r.rating) || 5), 0);
    return (sum / userReviews.length).toFixed(1);
  }, [userReviews]);

  // Render Badge Icon Helper
  const renderBadgeIcon = (iconName: string, className: string = 'w-6 h-6') => {
    switch (iconName) {
      case 'compass': return <Compass className={className} />;
      case 'crown': return <Crown className={className} />;
      case 'star': return <Star className={className} />;
      case 'award': return <Award className={className} />;
      case 'flame': return <Flame className={className} />;
      case 'calendar': return <Calendar className={className} />;
      case 'heart': return <Heart className={className} />;
      case 'trophy': return <Trophy className={className} />;
      default: return <Sparkles className={className} />;
    }
  };

  return (
    <div className={hideShellChrome ? 'space-y-3 pb-4' : 'space-y-8 max-w-7xl mx-auto pb-12'}>
      {/* Toast Notification Alert */}
      {notificationMsg && (
        <div className={`px-4 py-2.5 rounded-xl flex items-center justify-between text-xs sm:text-sm font-semibold shadow-sm transition-all animate-in fade-in ${
          notificationMsg.type === 'success' 
            ? 'bg-emerald-50 dark:bg-emerald-950/60 text-emerald-800 dark:text-emerald-200 border border-emerald-200 dark:border-emerald-800' 
            : 'bg-rose-50 dark:bg-rose-950/60 text-rose-800 dark:text-rose-200 border border-rose-200 dark:border-rose-800'
        }`}>
          <div className="flex items-center gap-2">
            {notificationMsg.type === 'success' ? (
              <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
            ) : (
              <AlertCircle className="w-4 h-4 text-rose-600 dark:text-rose-400" />
            )}
            <span>{notificationMsg.text}</span>
          </div>
          <button 
            onClick={() => setNotificationMsg(null)}
            className="text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {!hideShellChrome && (
        <>
      {/* Hero Header: Foodie Hub Identity Banner & Loyalty Level */}
      <div className="relative overflow-hidden bg-gradient-to-br from-slate-900 via-indigo-950 to-slate-900 text-white rounded-3xl p-6 sm:p-10 shadow-xl border border-indigo-900/30">
        <div className="absolute right-0 top-0 w-96 h-96 bg-indigo-500/10 rounded-full blur-3xl pointer-events-none" />
        <div className="absolute left-1/3 bottom-0 w-80 h-80 bg-rose-500/10 rounded-full blur-3xl pointer-events-none" />

        <div className="relative z-10 flex flex-col md:flex-row md:items-center justify-between gap-6">
          <div className="flex items-center gap-5">
            {/* Avatar / Profile Icon */}
            <div className="relative flex-shrink-0">
              {currentUser?.photoURL ? (
                <img 
                  src={currentUser.photoURL} 
                  alt={currentUser.displayName || 'Foodie Avatar'} 
                  className="w-20 h-20 sm:w-24 sm:h-24 rounded-2xl object-cover border-2 border-indigo-400/40 shadow-lg"
                />
              ) : (
                <div className="w-20 h-20 sm:w-24 sm:h-24 rounded-2xl bg-gradient-to-tr from-indigo-600 to-rose-500 flex items-center justify-center text-white text-2xl sm:text-3xl font-black shadow-lg border border-white/20">
                  {currentUser?.displayName ? currentUser.displayName.charAt(0).toUpperCase() : <User className="w-10 h-10" />}
                </div>
              )}
              {/* Dynamic Badge Pin on Avatar */}
              <div 
                className="absolute -bottom-1 -right-1 bg-amber-500 text-slate-950 p-1.5 rounded-lg shadow-xs border border-white/40 cursor-pointer hover:scale-110 transition-transform" 
                title={`Loyalty Level ${loyaltyTier.level}: ${loyaltyTier.title}`}
                onClick={() => setActiveTab('loyalty')}
              >
                <span className="text-xs font-black">{loyaltyTier.icon}</span>
              </div>
            </div>

            {/* Name & Credentials */}
            <div className="space-y-1.5">
              <div className="flex flex-wrap items-center gap-2">
                <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold bg-indigo-500/20 text-indigo-300 border border-indigo-500/30">
                  <ShieldCheck className="w-3.5 h-3.5 text-indigo-400" />
                  <span>Bellevue Foodie Hub</span>
                </div>

                {/* Primary Dining Neighborhood Chip */}
                {canViewFeature(portalSettings.neighborhoodPulseEnabled) && (
                  <button
                    onClick={() => setShowNeighborhoodPulseModal(true)}
                    className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold bg-rose-500/20 text-rose-200 border border-rose-500/40 hover:bg-rose-500/30 transition-all hover:scale-105 cursor-pointer"
                    title="Click to view today's food truck pulse in this neighborhood"
                  >
                    <MapPin className="w-3.5 h-3.5 text-rose-400" />
                    <span>{neighborhoodInput}</span>
                    {neighborhoodPulse.todayTrucksCount > 0 ? (
                      <span className="text-[10px] px-1.5 py-0.2 bg-rose-500 text-white rounded-full font-black animate-pulse">
                        {neighborhoodPulse.todayTrucksCount} Live Trucks
                      </span>
                    ) : neighborhoodPulse.totalHubs > 0 ? (
                      <span className="text-[10px] px-1.5 py-0.2 bg-rose-500/40 text-rose-100 rounded-full font-semibold">
                        {neighborhoodPulse.totalHubs} Hubs
                      </span>
                    ) : null}
                  </button>
                )}

                {/* Primary Loyalty Tier Badge Chip */}
                {canViewFeature(portalSettings.loyaltyTabEnabled) && (
                  <button
                    onClick={() => setActiveTab('loyalty')}
                    className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-black border transition-all hover:scale-105 cursor-pointer ${
                      loyaltyTier.level >= 4 
                        ? 'bg-purple-500/30 text-purple-200 border-purple-400/50 shadow-sm shadow-purple-500/20' 
                        : loyaltyTier.level >= 3
                        ? 'bg-amber-500/30 text-amber-200 border-amber-400/50'
                        : loyaltyTier.level >= 2
                        ? 'bg-emerald-500/30 text-emerald-200 border-emerald-400/50'
                        : 'bg-indigo-500/20 text-indigo-300 border-indigo-400/40'
                    }`}
                  >
                    <Trophy className="w-3.5 h-3.5 text-amber-300" />
                    <span>Level {loyaltyTier.level}: {loyaltyTier.title}</span>
                  </button>
                )}
              </div>

              <h1 className="text-2xl sm:text-3xl font-black text-white tracking-tight">
                {currentUser?.displayName || userProfile?.name || 'Bellevue Food Explorer'}
              </h1>
              
              <div className="flex flex-wrap items-center gap-3 text-xs sm:text-sm text-slate-300">
                <span>{currentUser?.email || 'Guest Explorer Mode'}</span>
                {canViewFeature(portalSettings.loyaltyTabEnabled) && (
                  <>
                    <span className="w-1 h-1 bg-slate-500 rounded-full" />
                    <span className="text-amber-300 font-bold flex items-center gap-1">
                      <Zap className="w-3.5 h-3.5 fill-amber-300" />
                      {totalXP} Foodie XP
                    </span>
                    <span className="w-1 h-1 bg-slate-500 rounded-full" />
                    <button 
                      onClick={() => setActiveTab('loyalty')}
                      className="text-indigo-300 hover:text-white font-semibold underline underline-offset-2 transition-colors cursor-pointer"
                    >
                      {unlockedBadgesCount} / {allBadges.length} Badges Unlocked
                    </button>
                  </>
                )}
              </div>
            </div>
          </div>

            {/* Quick Actions / Role State */}
            <div className="flex flex-wrap items-center gap-3">
              {currentUser ? (
                <>
                  {canViewFeature(portalSettings.accountSettingsTabEnabled) && (
                    <button
                      onClick={() => setActiveTab('account')}
                      className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-white/10 hover:bg-white/20 text-white text-xs sm:text-sm font-bold border border-white/15 backdrop-blur-md transition-colors cursor-pointer shadow-xs"
                    >
                      <Settings className="w-4 h-4 text-slate-300" />
                      <span>Account Settings</span>
                    </button>
                  )}
                  <button
                    onClick={handleSignOut}
                    className="inline-flex items-center gap-2 px-3 py-2.5 rounded-xl bg-rose-500/20 hover:bg-rose-500/30 text-rose-200 text-xs sm:text-sm font-bold border border-rose-400/30 transition-colors cursor-pointer"
                    title="Sign out of Foodie Hub"
                  >
                    <LogOut className="w-4 h-4" />
                    <span>Sign Out</span>
                  </button>
                </>
              ) : (
                <div className="flex items-center gap-2">
                  <Link
                    to="/login"
                    className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs sm:text-sm font-black transition-all shadow-md cursor-pointer hover:scale-105"
                  >
                    <LogIn className="w-4 h-4" />
                    <span>Sign In</span>
                  </Link>
                  <Link
                    to="/signup"
                    className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-white text-slate-950 hover:bg-slate-100 text-xs sm:text-sm font-black transition-all shadow-md cursor-pointer hover:scale-105"
                  >
                    <UserPlus className="w-4 h-4 text-indigo-600" />
                    <span>Create Account</span>
                  </Link>
                </div>
              )}
            </div>
        </div>

        {/* Loyalty XP Progress Bar Strip */}
        {canViewFeature(portalSettings.loyaltyTabEnabled) && (
          <div className="mt-6 pt-5 border-t border-white/10">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs mb-2">
              <div className="flex items-center gap-2 font-bold text-slate-200">
                <Sparkles className="w-4 h-4 text-amber-400" />
                <span>Tier Progress: <span className="text-amber-300 font-extrabold">{loyaltyTier.title}</span> (Level {loyaltyTier.level})</span>
              </div>
              <div className="text-slate-400 font-medium">
                {loyaltyTier.level === 5 ? (
                  <span className="text-emerald-400 font-bold">Max Tier Achieved • {totalXP} XP</span>
                ) : (
                  <span>{totalXP} / {loyaltyTier.nextTierXP} XP to Level {loyaltyTier.level + 1} ({loyaltyTier.nextTierXP - totalXP} XP remaining)</span>
                )}
              </div>
            </div>
            
            <div className="w-full bg-white/10 h-3 rounded-full overflow-hidden p-0.5 border border-white/10">
              <div 
                className={`h-full rounded-full bg-gradient-to-r ${loyaltyTier.gradient} transition-all duration-700 shadow-sm`}
                style={{ width: `${loyaltyTier.level === 5 ? 100 : Math.max(8, loyaltyTier.progressPercent)}%` }}
              />
            </div>
          </div>
        )}

        {/* Metric Summary Ribbon */}
        <div className="mt-6 pt-5 border-t border-white/10 grid grid-cols-2 sm:grid-cols-6 gap-3">
          {canViewFeature(portalSettings.favoritesTabEnabled) && (
            <button 
              onClick={() => setActiveTab('favorites')}
              className="text-left bg-white/5 hover:bg-white/10 p-3 rounded-2xl border border-white/5 transition-all cursor-pointer"
            >
              <div className="flex items-center gap-1.5 text-rose-400 text-xs font-bold">
                <Heart className="w-3.5 h-3.5 fill-rose-400" />
                <span>Saved Trucks</span>
              </div>
              <div className="text-xl sm:text-2xl font-black text-white mt-1 tabular-nums">{favoritesCount}</div>
              <div className="text-[10px] text-slate-400">Curated Favorites</div>
            </button>
          )}

          {canViewFeature(portalSettings.tradingCardsPortalTabEnabled) && (
            <button 
              onClick={() => setActiveTab('cards')}
              className="text-left bg-white/5 hover:bg-white/10 p-3 rounded-2xl border border-amber-400/20 transition-all cursor-pointer"
            >
              <div className="flex items-center gap-1.5 text-amber-300 text-xs font-bold">
                <Layers className="w-3.5 h-3.5" />
                <span>Trading Cards</span>
              </div>
              <div className="text-xl sm:text-2xl font-black text-white mt-1 tabular-nums">{collectedCardsCount} / {Math.max(1, trucks.length)}</div>
              <div className="text-[10px] text-amber-300/90 font-semibold">3D Collector Vault</div>
            </button>
          )}

          {canViewFeature(portalSettings.cateringTabEnabled) && (
            <button 
              onClick={() => setActiveTab('catering')}
              className="text-left bg-white/5 hover:bg-white/10 p-3 rounded-2xl border border-white/5 transition-all cursor-pointer"
            >
              <div className="flex items-center gap-1.5 text-indigo-400 text-xs font-bold">
                <Calendar className="w-3.5 h-3.5" />
                <span>Catering RFPs</span>
              </div>
              <div className="text-xl sm:text-2xl font-black text-white mt-1">{cateringRequests.length}</div>
              <div className="text-[10px] text-slate-400">Inquiries Tracked</div>
            </button>
          )}

          {canViewFeature(portalSettings.reviewsTabEnabled) && (
            <button 
              onClick={() => setActiveTab('reviews')}
              className="text-left bg-white/5 hover:bg-white/10 p-3 rounded-2xl border border-white/5 transition-all cursor-pointer"
            >
              <div className="flex items-center gap-1.5 text-amber-400 text-xs font-bold">
                <Star className="w-3.5 h-3.5 fill-amber-400" />
                <span>Reviews Left</span>
              </div>
              <div className="text-xl sm:text-2xl font-black text-white mt-1">{userReviews.length}</div>
              <div className="text-[10px] text-slate-400">{userReviews.length > 0 ? `Avg: ${averageRatingGiven} ★` : 'Window Scores'}</div>
            </button>
          )}

          {canViewFeature(portalSettings.loyaltyTabEnabled) && (
            <button 
              onClick={() => setActiveTab('loyalty')}
              className="text-left bg-white/5 hover:bg-white/10 p-3 rounded-2xl border border-white/5 transition-all cursor-pointer"
            >
              <div className="flex items-center gap-1.5 text-yellow-300 text-xs font-bold">
                <Trophy className="w-3.5 h-3.5" />
                <span>Badges Won</span>
              </div>
              <div className="text-xl sm:text-2xl font-black text-white mt-1">{unlockedBadgesCount} / {allBadges.length}</div>
              <div className="text-[10px] text-amber-300/80 font-semibold">Tier {loyaltyTier.level} Perks</div>
            </button>
          )}

          {canViewFeature(portalSettings.alertsPerksTabEnabled) && (
            <button 
              onClick={() => setActiveTab('preferences')}
              className="text-left bg-white/5 hover:bg-white/10 p-3 rounded-2xl border border-white/5 transition-all cursor-pointer"
            >
              <div className="flex items-center gap-1.5 text-sky-400 text-xs font-bold">
                <Bell className="w-3.5 h-3.5" />
                <span>Alerts & Perks</span>
              </div>
              <div className="text-xl sm:text-2xl font-black text-white mt-1">
                {userSubscriptions.length > 0 ? `${userSubscriptions.length} Trucks` : 'Active'}
              </div>
              <div className="text-[10px] text-slate-400">Arrival Pulses & Perks</div>
            </button>
          )}
        </div>
      </div>

      {/* Main Tab Navigation Bar */}
      <div className="bg-white dark:bg-slate-900 p-2 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-xs flex flex-wrap gap-2">
        {canViewFeature(portalSettings.favoritesTabEnabled) && (
          <button
            onClick={() => setActiveTab('favorites')}
            className={`flex-1 min-w-[130px] flex items-center justify-center gap-2 py-3 px-3 rounded-xl text-xs sm:text-sm font-bold transition-all cursor-pointer ${
              activeTab === 'favorites'
                ? 'bg-rose-500 text-white shadow-sm'
                : 'text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800'
            }`}
          >
            <Heart className={`w-4 h-4 ${activeTab === 'favorites' ? 'fill-white' : 'text-rose-500'}`} />
            <span>Saved Favorites</span>
            <span className={`px-2 py-0.5 rounded-full text-[11px] font-black ${
              activeTab === 'favorites' ? 'bg-white/20 text-white' : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300'
            }`}>
              {favoritesCount}
            </span>
          </button>
        )}

        {canViewFeature(portalSettings.tradingCardsPortalTabEnabled) && (
          <button
            onClick={() => setActiveTab('cards')}
            className={`flex-1 min-w-[140px] flex items-center justify-center gap-2 py-3 px-3 rounded-xl text-xs sm:text-sm font-bold transition-all cursor-pointer ${
              activeTab === 'cards'
                ? 'bg-amber-500 text-slate-950 shadow-sm font-black'
                : 'text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800'
            }`}
          >
            <Layers className={`w-4 h-4 ${activeTab === 'cards' ? 'text-slate-950' : 'text-amber-500'}`} />
            <span>Trading Cards</span>
            <span className={`px-2 py-0.5 rounded-full text-[11px] font-black tabular-nums ${
              activeTab === 'cards' ? 'bg-slate-950/20 text-slate-950' : 'bg-amber-100 dark:bg-amber-950/80 text-amber-800 dark:text-amber-300'
            }`}>
              {collectedCardsCount}/{Math.max(1, trucks.length)}
            </span>
          </button>
        )}

        {canViewFeature(portalSettings.cateringTabEnabled) && (
          <button
            onClick={() => setActiveTab('catering')}
            className={`flex-1 min-w-[130px] flex items-center justify-center gap-2 py-3 px-3 rounded-xl text-xs sm:text-sm font-bold transition-all cursor-pointer ${
              activeTab === 'catering'
                ? 'bg-indigo-600 text-white shadow-sm'
                : 'text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800'
            }`}
          >
            <UtensilsCrossed className="w-4 h-4" />
            <span>Catering & RFPs</span>
            <span className={`px-2 py-0.5 rounded-full text-[11px] font-black ${
              activeTab === 'catering' ? 'bg-white/20 text-white' : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300'
            }`}>
              {cateringRequests.length}
            </span>
          </button>
        )}

        {canViewFeature(portalSettings.reviewsTabEnabled) && (
          <button
            onClick={() => setActiveTab('reviews')}
            className={`flex-1 min-w-[130px] flex items-center justify-center gap-2 py-3 px-3 rounded-xl text-xs sm:text-sm font-bold transition-all cursor-pointer ${
              activeTab === 'reviews'
                ? 'bg-amber-500 text-slate-950 shadow-sm'
                : 'text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800'
            }`}
          >
            <Star className={`w-4 h-4 ${activeTab === 'reviews' ? 'fill-slate-950' : 'text-amber-500'}`} />
            <span>My Reviews</span>
            <span className={`px-2 py-0.5 rounded-full text-[11px] font-black ${
              activeTab === 'reviews' ? 'bg-slate-950/20 text-slate-950' : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300'
            }`}>
              {userReviews.length}
            </span>
          </button>
        )}

        {canViewFeature(portalSettings.loyaltyTabEnabled) && (
          <button
            onClick={() => setActiveTab('loyalty')}
            className={`flex-1 min-w-[140px] flex items-center justify-center gap-2 py-3 px-3 rounded-xl text-xs sm:text-sm font-bold transition-all cursor-pointer ${
              activeTab === 'loyalty'
                ? 'bg-gradient-to-r from-amber-500 to-orange-500 text-slate-950 shadow-sm font-black'
                : 'text-amber-600 dark:text-amber-400 hover:bg-amber-50 dark:hover:bg-amber-950/30'
            }`}
          >
            <Trophy className="w-4 h-4" />
            <span>Loyalty & Badges</span>
            <span className={`px-2 py-0.5 rounded-full text-[11px] font-black ${
              activeTab === 'loyalty' ? 'bg-slate-950/20 text-slate-950' : 'bg-amber-100 dark:bg-amber-900/60 text-amber-800 dark:text-amber-300'
            }`}>
              Lvl {loyaltyTier.level}
            </span>
          </button>
        )}

        {canViewFeature(portalSettings.messengerTabEnabled) && (
          <button
            onClick={() => setActiveTab('messenger')}
            className={`flex-1 min-w-[140px] flex items-center justify-center gap-2 py-3 px-3 rounded-xl text-xs sm:text-sm font-bold transition-all cursor-pointer ${
              activeTab === 'messenger'
                ? 'bg-emerald-600 text-white shadow-sm font-black'
                : 'text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800'
            }`}
          >
            <MessageSquare className="w-4 h-4 text-emerald-500" />
            <span>Live Messenger</span>
            <span className="px-2 py-0.5 rounded-full text-[10px] font-black uppercase bg-emerald-500/20 text-emerald-700 dark:text-emerald-300">
              Live
            </span>
          </button>
        )}

        {canViewFeature(portalSettings.accountSettingsTabEnabled) && (
          <button
            onClick={() => setActiveTab('account')}
            className={`flex-1 min-w-[130px] flex items-center justify-center gap-2 py-3 px-3 rounded-xl text-xs sm:text-sm font-bold transition-all cursor-pointer ${
              activeTab === 'account'
                ? 'bg-slate-900 dark:bg-white text-white dark:text-slate-950 shadow-sm font-black'
                : 'text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800'
            }`}
          >
            <Settings className="w-4 h-4" />
            <span>Account Settings</span>
          </button>
        )}

        {canViewFeature(portalSettings.alertsPerksTabEnabled) && (
          <button
            onClick={() => setActiveTab('preferences')}
            className={`flex-1 min-w-[130px] flex items-center justify-center gap-2 py-3 px-3 rounded-xl text-xs sm:text-sm font-bold transition-all cursor-pointer ${
              activeTab === 'preferences'
                ? 'bg-sky-600 text-white shadow-sm font-black'
                : 'text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800'
            }`}
          >
            <Bell className={`w-4 h-4 ${activeTab === 'preferences' ? 'text-white' : 'text-sky-500'}`} />
            <span>Alerts & Perks</span>
            <span className={`px-2 py-0.5 rounded-full text-[10px] font-black uppercase ${
              activeTab === 'preferences'
                ? 'bg-white/20 text-white'
                : 'bg-sky-100 dark:bg-sky-950/80 text-sky-700 dark:text-sky-300'
            }`}>
              {userSubscriptions.length > 0 ? userSubscriptions.length : 'VIP'}
            </span>
          </button>
        )}
      </div>
        </>
      )}

      {/* ========================================================================= */}
      {/* TAB 1: SAVED FAVORITES LIST */}
      {/* ========================================================================= */}
      {activeTab === 'favorites' && (
        <div className="space-y-3">
          {/* Compact Controls Bar */}
          <div className="bg-white dark:bg-slate-900 px-3.5 py-2.5 rounded-2xl border border-stone-200/90 dark:border-slate-800 shadow-2xs flex flex-col md:flex-row md:items-center justify-between gap-2.5">
            {/* Search Input */}
            <div className="relative flex-1 max-w-md">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-stone-400" />
              <input
                type="text"
                placeholder="Filter saved food trucks by name or cuisine..."
                value={searchQuery}
                onChange={e => setSearchQuery(e.target.value)}
                className="w-full pl-9 pr-3 py-1.5 min-h-[36px] bg-stone-50 dark:bg-slate-800 border border-stone-200 dark:border-slate-700 rounded-xl text-xs font-medium focus:bg-white dark:focus:bg-slate-900 focus:outline-none focus:ring-2 focus:ring-amber-500/20 focus:border-amber-500 transition-all text-stone-900 dark:text-white"
              />
            </div>

            {/* Cuisine Filter & Clear Button */}
            <div className="flex items-center gap-2 flex-wrap">
              {availableCuisines.length > 0 && (
                <div className="flex items-center gap-1.5 overflow-x-auto scrollbar-none">
                  <button
                    onClick={() => setSelectedCuisine('All')}
                    className={`px-2.5 py-1 rounded-lg text-xs font-bold transition-all cursor-pointer whitespace-nowrap ${
                      selectedCuisine === 'All'
                        ? 'bg-stone-950 text-white dark:bg-amber-400 dark:text-stone-950'
                        : 'bg-stone-100 dark:bg-slate-800 text-stone-600 dark:text-slate-300 hover:bg-stone-200 dark:hover:bg-slate-700'
                    }`}
                  >
                    All Cuisines
                  </button>
                  {availableCuisines.map(c => (
                    <button
                      key={c}
                      onClick={() => setSelectedCuisine(c)}
                      className={`px-2.5 py-1 rounded-lg text-xs font-bold transition-all cursor-pointer whitespace-nowrap ${
                        selectedCuisine.toLowerCase() === c.toLowerCase()
                          ? 'bg-stone-950 text-white dark:bg-amber-400 dark:text-stone-950'
                          : 'bg-stone-100 dark:bg-slate-800 text-stone-600 dark:text-slate-300 hover:bg-stone-200 dark:hover:bg-slate-700'
                      }`}
                    >
                      {c}
                    </button>
                  ))}
                </div>
              )}

              {favoriteIds.length > 0 && (
                <div>
                  {confirmClearFavorites ? (
                    <div className="flex items-center gap-1.5 bg-rose-50 dark:bg-rose-950/70 p-1 rounded-xl border border-rose-200 dark:border-rose-800">
                      <button
                        onClick={handleClearAllFavorites}
                        className="px-2.5 py-1 text-xs font-bold bg-rose-600 text-white rounded-lg hover:bg-rose-700 transition-colors cursor-pointer"
                      >
                        Confirm
                      </button>
                      <button
                        onClick={() => setConfirmClearFavorites(false)}
                        className="px-2 py-1 text-xs font-medium text-stone-600 dark:text-slate-300 hover:bg-stone-200 dark:hover:bg-slate-700 rounded-lg cursor-pointer"
                      >
                        Cancel
                      </button>
                    </div>
                  ) : (
                    <button
                      onClick={() => setConfirmClearFavorites(true)}
                      className="px-2.5 py-1.5 rounded-xl border border-stone-200 dark:border-slate-700 hover:bg-rose-50 dark:hover:bg-rose-950/40 text-stone-600 dark:text-slate-400 hover:text-rose-600 dark:hover:text-rose-400 text-xs font-bold transition-colors flex items-center gap-1.5 cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      <span>Clear All</span>
                    </button>
                  )}
                </div>
              )}
            </div>
          </div>

          {/* Favorites Grid */}
          {filteredFavorites.length === 0 ? (
            <div className="bg-white dark:bg-slate-900 rounded-2xl py-10 px-6 text-center border border-stone-200/90 dark:border-slate-800 shadow-2xs space-y-3">
              <div className="w-12 h-12 rounded-2xl bg-amber-50 dark:bg-amber-950/40 text-amber-600 dark:text-amber-400 mx-auto flex items-center justify-center">
                <Heart className="w-6 h-6" />
              </div>
              <div className="space-y-1">
                <h3 className="text-base font-black text-stone-950 dark:text-white">
                  {favoriteIds.length === 0 ? 'No Saved Food Trucks Yet' : 'No Trucks Match Your Filter'}
                </h3>
                <p className="text-xs text-stone-500 dark:text-slate-400 max-w-md mx-auto">
                  {favoriteIds.length === 0
                    ? 'Browse the Community Food Trucks directory and tap the heart icon on any truck to bookmark menus and daily schedules.'
                    : 'Try selecting a different cuisine or clearing your search filter.'}
                </p>
              </div>
              <div className="pt-1">
                <Link
                  to="/trucks"
                  className="inline-flex items-center gap-2 px-4 py-2 min-h-[40px] rounded-xl bg-stone-950 hover:bg-stone-800 dark:bg-amber-400 dark:hover:bg-amber-300 text-white dark:text-stone-950 text-xs font-bold transition-all shadow-2xs"
                >
                  <Search className="w-3.5 h-3.5" />
                  <span>Browse Food Trucks</span>
                </Link>
              </div>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {filteredFavorites.map(truck => {
                const todayStatus = getTruckTodayStatus(truck.id);
                return (
                  <div 
                    key={truck.id}
                    className="group bg-white dark:bg-slate-900 rounded-2xl border border-stone-200/90 dark:border-slate-800 overflow-hidden shadow-2xs hover:shadow-md transition-all flex flex-col"
                  >
                    <div className="relative h-32 w-full bg-stone-900 overflow-hidden">
                      <img 
                        src={getTruckProfileImage(truck)} 
                        alt={truck.name}
                        className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500"
                        onError={(e) => {
                          const target = e.currentTarget;
                          target.onerror = null;
                          target.src = getTruckCoverImage(truck);
                        }}
                      />
                      <div className="absolute inset-0 bg-gradient-to-t from-stone-950/85 via-stone-950/25 to-black/20" />
                      
                      <div className="absolute top-2.5 right-2.5 flex items-center gap-2 z-10">
                        <button
                          onClick={(e) => {
                            e.preventDefault();
                            toggleFavorite(truck.id);
                          }}
                          className="p-1.5 rounded-full bg-white/90 dark:bg-slate-900/90 text-rose-500 hover:scale-105 transition-transform shadow-sm cursor-pointer"
                          title="Remove from saved trucks"
                        >
                          <Heart className="w-3.5 h-3.5 fill-rose-500" />
                        </button>
                      </div>

                      <div className="absolute top-2.5 left-2.5 flex flex-wrap gap-1.5 z-10">
                        <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-white/90 dark:bg-slate-900/90 text-stone-800 dark:text-slate-100 backdrop-blur-md">
                          {truck.cuisine || 'Street Food'}
                        </span>
                      </div>

                      <div className="absolute bottom-2.5 left-2.5 right-2.5 flex items-end justify-between z-10">
                        <div className="w-9 h-9 rounded-xl bg-white dark:bg-slate-800 p-0.5 shadow-sm border border-white/80 overflow-hidden shrink-0">
                          <img
                            src={getTruckLogoImage(truck)}
                            alt={`${truck.name} logo`}
                            className="w-full h-full object-cover rounded-lg"
                            onError={(e) => {
                              const target = e.currentTarget;
                              target.onerror = null;
                              target.src = getTruckLogoImage(truck);
                            }}
                          />
                        </div>

                        <div className="flex items-center gap-1 bg-black/65 backdrop-blur-md text-amber-400 px-2 py-0.5 rounded-lg text-[11px] font-black">
                          <Star className="w-3 h-3 fill-amber-400" />
                          <span>{truck.rating ? Number(truck.rating).toFixed(1) : '5.0'}</span>
                        </div>
                      </div>
                    </div>

                    <div className="p-3.5 flex-1 flex flex-col justify-between space-y-2.5">
                      <div>
                        <Link 
                          to={`/trucks/${truck.id}`}
                          className="text-sm font-black text-stone-950 dark:text-white group-hover:text-amber-600 dark:group-hover:text-amber-400 transition-colors block truncate"
                        >
                          {truck.name}
                        </Link>
                        <div className="mt-1 flex items-center gap-1.5 text-[11px]">
                          {todayStatus.isOpenToday ? (
                            <span className="inline-flex items-center gap-1 text-emerald-600 dark:text-emerald-400 font-bold truncate">
                              <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 shrink-0" />
                              <span className="truncate">{todayStatus.locationName} ({todayStatus.time})</span>
                            </span>
                          ) : (
                            <span className="text-stone-400 dark:text-slate-500">No shift posted today</span>
                          )}
                        </div>
                      </div>

                      <div className="flex items-center gap-2 pt-2 border-t border-stone-100 dark:border-slate-800">
                        <Link
                          to={`/trucks/${truck.id}`}
                          className="flex-1 py-1.5 px-3 min-h-[36px] rounded-xl bg-stone-100 dark:bg-slate-800 hover:bg-stone-200 dark:hover:bg-slate-700 text-stone-800 dark:text-slate-200 text-xs font-bold text-center transition-colors flex items-center justify-center gap-1"
                        >
                          <span>View Menu</span>
                          <ChevronRight className="w-3.5 h-3.5" />
                        </Link>
                        <Link
                          to={`/catering?truckId=${truck.id}`}
                          className="py-1.5 px-3 min-h-[36px] rounded-xl bg-amber-400 hover:bg-amber-300 text-stone-950 text-xs font-black transition-colors flex items-center gap-1"
                          title="Request Catering Quote"
                        >
                          <UtensilsCrossed className="w-3.5 h-3.5" />
                          <span>Book</span>
                        </Link>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* ========================================================================= */}
      {/* TAB 1B: FOOD TRUCK COLLECTOR TRADING CARDS VAULT */}
      {/* ========================================================================= */}
      {activeTab === 'cards' && (
        <FoodTruckTradingCardVault
          trucks={trucks}
          schedules={schedules}
          locationsMap={locationsMap}
          userId={currentUser?.uid}
          collectedCardsMap={collectedCardsMap}
          onCardCollected={handleCardCollected}
        />
      )}

      {/* ========================================================================= */}
      {/* TAB 2: CATERING & RFP STATUS TRACKER (SINGLE-SCREEN COMPACT DENSITY) */}
      {/* ========================================================================= */}
      {activeTab === 'catering' && (
        <div className="space-y-2.5">
          {/* Compact Saved Catering Draft Strip */}
          {savedCateringDraft && (
            <div className="bg-amber-50 dark:bg-amber-950/40 rounded-xl px-3.5 py-2.5 border border-amber-200 dark:border-amber-800/70 flex flex-wrap items-center justify-between gap-2.5 text-xs">
              <div className="flex items-center gap-2.5 min-w-0">
                <span className="p-1.5 bg-amber-400 text-stone-950 rounded-lg shrink-0">
                  <Bookmark className="w-3.5 h-3.5" />
                </span>
                <div className="min-w-0">
                  <span className="font-black text-stone-950 dark:text-white">
                    Draft: {savedCateringDraft.eventType || 'Custom Catering Request'}
                  </span>
                  <span className="text-stone-500 dark:text-amber-200/80 ml-2">
                    Step {savedCateringDraft.currentStep || 1}/5
                    {savedCateringDraft.guestCount ? ` · ${savedCateringDraft.guestCount} guests` : ''}
                  </span>
                </div>
              </div>

              <div className="flex items-center gap-2 shrink-0 ml-auto">
                {confirmDiscardDraft ? (
                  <div className="flex items-center gap-1 bg-rose-50 dark:bg-rose-950/70 px-1.5 py-1 rounded-lg border border-rose-200 dark:border-rose-800">
                    <button
                      onClick={async () => {
                        await cateringDraftService.clearDraft(currentUser?.uid);
                        setSavedCateringDraft(null);
                        setConfirmDiscardDraft(false);
                        setNotificationMsg({ text: 'Saved catering draft removed.', type: 'success' });
                      }}
                      className="px-2 py-0.5 text-[11px] font-bold bg-rose-600 text-white rounded hover:bg-rose-700 cursor-pointer"
                    >
                      Delete
                    </button>
                    <button
                      onClick={() => setConfirmDiscardDraft(false)}
                      className="px-1.5 py-0.5 text-[11px] font-medium text-stone-600 dark:text-slate-300 cursor-pointer"
                    >
                      Cancel
                    </button>
                  </div>
                ) : (
                  <button
                    onClick={() => setConfirmDiscardDraft(true)}
                    className="px-2 py-1 text-xs font-semibold text-stone-500 hover:text-rose-600 dark:text-slate-400 dark:hover:text-rose-400 cursor-pointer"
                  >
                    Discard
                  </button>
                )}

                <Link
                  to="/catering?resume=true"
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-stone-950 hover:bg-stone-800 dark:bg-amber-400 dark:hover:bg-amber-300 text-white dark:text-stone-950 text-xs font-bold transition-colors"
                >
                  <span>Resume Draft</span>
                  <ArrowRight className="w-3 h-3" />
                </Link>
              </div>
            </div>
          )}

          {/* Compact Filter & Toolbar Row */}
          <div className="bg-white dark:bg-slate-900 px-3 py-2 rounded-2xl border border-stone-200/90 dark:border-slate-800 shadow-2xs flex items-center justify-between gap-2 flex-wrap">
            <div className="flex items-center gap-1 bg-stone-100 dark:bg-slate-800/80 p-1 rounded-xl">
              <button
                onClick={() => setCateringFilter('all')}
                className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer tabular-nums ${
                  cateringFilter === 'all'
                    ? 'bg-stone-950 text-white dark:bg-amber-400 dark:text-stone-950 shadow-2xs'
                    : 'text-stone-600 dark:text-slate-400 hover:text-stone-950 dark:hover:text-white'
                }`}
              >
                All ({cateringRequests.length})
              </button>
              <button
                onClick={() => setCateringFilter('active')}
                className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer tabular-nums ${
                  cateringFilter === 'active'
                    ? 'bg-stone-950 text-white dark:bg-amber-400 dark:text-stone-950 shadow-2xs'
                    : 'text-stone-600 dark:text-slate-400 hover:text-stone-950 dark:hover:text-white'
                }`}
              >
                Active ({activeCateringCount})
              </button>
              <button
                onClick={() => setCateringFilter('completed')}
                className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer tabular-nums ${
                  cateringFilter === 'completed'
                    ? 'bg-stone-950 text-white dark:bg-amber-400 dark:text-stone-950 shadow-2xs'
                    : 'text-stone-600 dark:text-slate-400 hover:text-stone-950 dark:hover:text-white'
                }`}
              >
                Closed &amp; Past ({closedCateringCount})
              </button>
            </div>

            <div className="flex items-center gap-2 ml-auto">
              <button
                onClick={loadCateringRequests}
                disabled={cateringLoading}
                className="min-h-[36px] min-w-[36px] p-2 text-stone-500 hover:text-stone-900 dark:hover:text-white rounded-xl hover:bg-stone-100 dark:hover:bg-slate-800 transition-colors cursor-pointer flex items-center justify-center"
                title="Refresh Catering Requests"
                aria-label="Refresh Catering Requests"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${cateringLoading ? 'animate-spin text-amber-500' : ''}`} />
              </button>
              {!hideShellChrome && (
                <Link
                  to="/catering"
                  className="inline-flex items-center gap-1.5 px-3.5 py-1.5 min-h-[36px] rounded-xl bg-amber-400 hover:bg-amber-300 text-stone-950 text-xs font-black transition-colors"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Request Catering</span>
                </Link>
              )}
            </div>
          </div>

          {/* High-Density Scannable Catering List */}
          {cateringLoading ? (
            <div className="py-10 px-6 text-center bg-white dark:bg-slate-900 rounded-2xl border border-stone-200/90 dark:border-slate-800">
              <RefreshCw className="w-6 h-6 text-amber-500 animate-spin mx-auto mb-2" />
              <p className="text-xs font-bold text-stone-500">Loading catering requests &amp; quotes...</p>
            </div>
          ) : filteredCateringRequests.length === 0 ? (
            <div className="bg-white dark:bg-slate-900 rounded-2xl py-10 px-6 text-center border border-stone-200/90 dark:border-slate-800 shadow-2xs space-y-3">
              <div className="w-12 h-12 rounded-2xl bg-amber-50 dark:bg-amber-950/40 text-amber-600 dark:text-amber-400 mx-auto flex items-center justify-center">
                <Calendar className="w-6 h-6" />
              </div>
              <div className="space-y-1">
                <h3 className="text-base font-black text-stone-950 dark:text-white">
                  No Catering Requests Here Yet
                </h3>
                <p className="text-xs text-stone-500 dark:text-slate-400 max-w-md mx-auto">
                  Planning an office lunch, wedding, or community event? Submit one request to receive custom proposals from verified local food trucks.
                </p>
              </div>
              <div className="pt-1">
                <Link
                  to="/catering"
                  className="inline-flex items-center gap-2 px-4 py-2 min-h-[40px] rounded-xl bg-stone-950 hover:bg-stone-800 dark:bg-amber-400 dark:hover:bg-amber-300 text-white dark:text-stone-950 text-xs font-bold transition-all shadow-2xs"
                >
                  <UtensilsCrossed className="w-3.5 h-3.5" />
                  <span>Start Catering Request</span>
                </Link>
              </div>
            </div>
          ) : (
            <div className="space-y-2.5">
              {filteredCateringRequests.map((req) => {
                const statusStr = ((req.status as string) || 'PENDING').toUpperCase();
                const hasOwnerInvoice = Boolean(
                  (req as any).invoiceCreatedByOwner ||
                    (req as any).ownerVerifiedEvent ||
                    (req as any).invoiceId
                );
                const isReqPaid =
                  statusStr === 'PAID' ||
                  statusStr === 'PAID_IN_FULL' ||
                  statusStr === 'DEPOSIT_PAID' ||
                  Boolean((req as any).paidAt || (req as any).depositPaidAt || (req as any).amountPaid);

                const isCancelledOrClosed =
                  statusStr === 'CANCELLED' ||
                  statusStr === 'CANCELLED_WITH_FEE' ||
                  statusStr === 'CLOSED' ||
                  statusStr === 'CANCELLATION_PENDING';

                const getStatusMeta = () => {
                  if (statusStr === 'CANCELLATION_PENDING') {
                    return {
                      step: 0,
                      label: 'Cancellation Pending',
                      shortStage: 'Vendor Review',
                      badgeBg:
                        'bg-amber-100 dark:bg-amber-950/70 text-amber-800 dark:text-amber-300 border-amber-300 dark:border-amber-800',
                      barColor: 'bg-amber-500',
                      cardBorder: 'border-l-4 border-l-amber-500',
                      icon: <Clock className="w-3 h-3" />
                    };
                  }
                  if (isCancelledOrClosed) {
                    return {
                      step: 0,
                      label: statusStr === 'CANCELLED_WITH_FEE' ? 'Cancelled (Fee Applied)' : 'Cancelled',
                      shortStage: 'Closed',
                      badgeBg:
                        'bg-rose-50 dark:bg-rose-950/70 text-rose-700 dark:text-rose-300 border-rose-200 dark:border-rose-800',
                      barColor: 'bg-rose-500',
                      cardBorder: 'border-l-4 border-l-rose-400',
                      icon: <X className="w-3 h-3" />
                    };
                  }
                  if (statusStr === 'COMPLETED') {
                    return {
                      step: 5,
                      label: 'Completed',
                      shortStage: 'Step 5/5 · Done',
                      badgeBg:
                        'bg-emerald-50 dark:bg-emerald-950/70 text-emerald-700 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800',
                      barColor: 'bg-emerald-500',
                      cardBorder: 'border-l-4 border-l-emerald-500',
                      icon: <CheckCircle2 className="w-3 h-3" />
                    };
                  }
                  if (isReqPaid) {
                    return {
                      step: 4,
                      label: 'Paid & Booked',
                      shortStage: 'Step 4/5 · Paid',
                      badgeBg:
                        'bg-emerald-50 dark:bg-emerald-950/70 text-emerald-700 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800',
                      barColor: 'bg-emerald-500',
                      cardBorder: 'border-l-4 border-l-emerald-500',
                      icon: <CheckCircle2 className="w-3 h-3" />
                    };
                  }
                  if ((statusStr === 'AWARDED' || statusStr === 'CONFIRMED') && hasOwnerInvoice) {
                    return {
                      step: 3,
                      label: 'Awaiting Payment · Booked',
                      shortStage: 'Step 3/5 · Invoice Ready',
                      badgeBg:
                        'bg-amber-50 dark:bg-amber-950/70 text-amber-800 dark:text-amber-300 border-amber-300 dark:border-amber-800',
                      barColor: 'bg-amber-500',
                      cardBorder: 'border-l-4 border-l-amber-500',
                      icon: <CheckCircle2 className="w-3 h-3" />
                    };
                  }
                  if (statusStr === 'AWARDED' || statusStr === 'CONFIRMED') {
                    return {
                      step: 2,
                      label: 'Awaiting Final Invoice',
                      shortStage: 'Step 2/5 · Confirming',
                      badgeBg:
                        'bg-amber-50 dark:bg-amber-950/70 text-amber-800 dark:text-amber-300 border-amber-200 dark:border-amber-800',
                      barColor: 'bg-amber-500',
                      cardBorder: 'border-l-4 border-l-amber-400',
                      icon: <Clock className="w-3 h-3" />
                    };
                  }
                  return {
                    step: 1,
                    label:
                      statusStr === 'PROPOSAL_SUBMITTED' ||
                      statusStr === 'BIDDING_OPEN' ||
                      statusStr === 'DISPATCHED'
                        ? 'Receiving Quotes'
                        : 'RFP Sent',
                    shortStage: 'Step 1/5 · Quotes Open',
                    badgeBg:
                      'bg-sky-50 dark:bg-sky-950/70 text-sky-700 dark:text-sky-300 border-sky-200 dark:border-sky-800',
                    barColor: 'bg-sky-500',
                    cardBorder: 'border-l-4 border-l-sky-500',
                    icon: <RefreshCw className="w-3 h-3" />
                  };
                };

                const statusMeta = getStatusMeta();

                // Clean short reference ID (fixes #cat-req- truncation)
                const cleanRefId =
                  req.id
                    .replace(/^(cat[-_]?req[-_]?|catering[-_]?|req[-_]?)/i, '')
                    .slice(-6)
                    .toUpperCase() || req.id.slice(-6).toUpperCase();

                // Compact readable US date + 12h time window
                const rawDateSource =
                  req.eventDate ||
                  (req.serviceStartTime && req.serviceStartTime.includes('T')
                    ? req.serviceStartTime.split('T')[0]
                    : '');
                let compactDate = 'Flexible Date';
                if (rawDateSource && /^\d{4}-\d{2}-\d{2}$/.test(rawDateSource)) {
                  const [y, m, d] = rawDateSource.split('-').map(Number);
                  const dateObj = new Date(y, m - 1, d);
                  if (!isNaN(dateObj.getTime())) {
                    compactDate = dateObj.toLocaleDateString('en-US', {
                      weekday: 'short',
                      month: 'short',
                      day: 'numeric',
                      year: 'numeric'
                    });
                  }
                } else if (req.createdAt?.seconds) {
                  compactDate = new Date(req.createdAt.seconds * 1000).toLocaleDateString('en-US', {
                    month: 'short',
                    day: 'numeric',
                    year: 'numeric'
                  });
                }

                const extractRawTime = (val?: string) => {
                  if (!val) return '';
                  if (val.includes('T')) return (val.split('T')[1] || '').slice(0, 5);
                  return val;
                };
                const start12h = formatTime12h(extractRawTime(req.serviceStartTime));
                const end12h = formatTime12h(extractRawTime(req.serviceEndTime));
                const timeWindowDisplay =
                  start12h && end12h ? `${start12h}–${end12h}` : start12h || 'Flexible Time';

                const locationDisplay = [
                  req.venueStreet || (req.eventAddress ? req.eventAddress.split(',')[0]?.trim() : ''),
                  req.venueCity ||
                    (req.eventAddress && req.eventAddress.includes(',')
                      ? req.eventAddress.split(',')[1]?.trim()
                      : '')
                ]
                  .filter(Boolean)
                  .join(', ') || 'Puget Sound Area';

                const budgetDisplay = req.budgetAmount
                  ? `$${Number(req.budgetAmount).toLocaleString('en-US')}${
                      req.budgetType === 'PER_PERSON' ? '/guest' : ''
                    }`
                  : req.target_budget
                  ? `$${Number(req.target_budget).toLocaleString('en-US')}`
                  : 'Open Budget';

                const stepLabels = ['Quotes', 'Invoice', 'Payment', 'Paid', 'Done'];

                return (
                  <div
                    key={req.id}
                    className={`bg-white dark:bg-slate-900 rounded-2xl px-4 py-3.5 border border-stone-200/90 dark:border-slate-800 ${statusMeta.cardBorder} shadow-2xs hover:shadow-sm transition-all flex flex-col lg:flex-row lg:items-center justify-between gap-3`}
                  >
                    {/* Left: Title, Status Pill & Inline Metadata */}
                    <div className="min-w-0 flex-1 space-y-1.5">
                      <div className="flex flex-wrap items-center gap-2">
                        <h3
                          className={`text-sm sm:text-base font-black leading-snug truncate max-w-full sm:max-w-md ${
                            isCancelledOrClosed && statusStr !== 'CANCELLATION_PENDING'
                              ? 'text-stone-500 dark:text-slate-400'
                              : 'text-stone-950 dark:text-white'
                          }`}
                        >
                          {req.eventTitle || req.clientName || 'Private Catering Event'}
                        </h3>

                        <span
                          className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[11px] font-bold border ${statusMeta.badgeBg}`}
                        >
                          {statusMeta.icon}
                          <span>{statusMeta.label}</span>
                        </span>

                        <span className="text-[11px] font-mono font-semibold text-stone-400 dark:text-slate-500">
                          #{cleanRefId}
                        </span>

                        {req.declinedTrucks && req.declinedTrucks.length > 0 && (
                          <span
                            className="text-[11px] font-semibold text-amber-700 dark:text-amber-400 bg-amber-50 dark:bg-amber-950/50 px-2 py-0.5 rounded-md border border-amber-200/70 dark:border-amber-800/60"
                            title={req.declinedTrucks
                              .map((dt) => `${dt.truckName || 'Vendor'}${dt.reason ? ` (${dt.reason})` : ''}`)
                              .join(', ')}
                          >
                            {req.declinedTrucks.length} passed
                          </span>
                        )}
                      </div>

                      <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-stone-600 dark:text-slate-400">
                        <span className="inline-flex items-center gap-1.5 font-semibold text-stone-800 dark:text-slate-200">
                          <Calendar className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400 shrink-0" />
                          <span>{compactDate}</span>
                          <span className="text-stone-400 dark:text-slate-500">·</span>
                          <span className="text-stone-600 dark:text-slate-300 font-medium">{timeWindowDisplay}</span>
                        </span>

                        <span className="inline-flex items-center gap-1 min-w-0">
                          <MapPin className="w-3.5 h-3.5 text-stone-400 shrink-0" />
                          <span className="truncate max-w-[220px] sm:max-w-[260px]">{locationDisplay}</span>
                        </span>

                        <span className="inline-flex items-center gap-1 font-medium tabular-nums">
                          <Users className="w-3.5 h-3.5 text-stone-400 shrink-0" />
                          <span>{req.headcount ? `${req.headcount} guests` : 'Flex guests'}</span>
                        </span>

                        <span className="inline-flex items-center gap-0.5 font-bold text-stone-800 dark:text-slate-200 tabular-nums">
                          <DollarSign className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400 shrink-0" />
                          <span>{budgetDisplay.replace(/^\$/, '')}</span>
                        </span>
                      </div>
                    </div>

                    {/* Middle: Slim 5-Step Pipeline Indicator (Active Requests Only) */}
                    {statusMeta.step > 0 && (
                      <div className="w-full lg:w-56 shrink-0 space-y-1">
                        <div className="flex items-center justify-between text-[11px]">
                          <span className="font-bold text-stone-700 dark:text-slate-300">
                            {statusMeta.shortStage}
                          </span>
                        </div>
                        <div className="grid grid-cols-5 gap-1">
                          {stepLabels.map((lbl, idx) => {
                            const stepNum = idx + 1;
                            const isFilled = statusMeta.step >= stepNum;
                            return (
                              <div key={lbl} className="space-y-0.5">
                                <div
                                  className={`h-1.5 rounded-full transition-colors ${
                                    isFilled
                                      ? statusMeta.barColor
                                      : 'bg-stone-200 dark:bg-slate-800'
                                  }`}
                                />
                                <div
                                  className={`text-[9px] font-bold truncate text-center ${
                                    statusMeta.step === stepNum
                                      ? 'text-stone-900 dark:text-white'
                                      : 'text-stone-400 dark:text-slate-500'
                                  }`}
                                >
                                  {lbl}
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      </div>
                    )}

                    {/* Right: Vault CTA + Subtle Trash Icon */}
                    <div className="flex items-center justify-end gap-2 shrink-0 pt-2 lg:pt-0 border-t lg:border-t-0 border-stone-100 dark:border-slate-800">
                      <Link
                        to={`/catering/portal/${req.clientAccessToken || req.id}`}
                        className={`flex-1 sm:flex-initial min-h-[40px] px-3.5 py-2 rounded-xl text-xs font-bold inline-flex items-center justify-center gap-1.5 whitespace-nowrap transition-colors ${
                          isCancelledOrClosed && statusStr !== 'CANCELLATION_PENDING'
                            ? 'bg-stone-100 hover:bg-stone-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-stone-700 dark:text-slate-200'
                            : 'bg-stone-950 hover:bg-stone-800 dark:bg-amber-400 dark:hover:bg-amber-300 text-white dark:text-stone-950 shadow-2xs'
                        }`}
                      >
                        <FileText className="w-3.5 h-3.5" />
                        <span>{isCancelledOrClosed ? 'View Vault' : 'Open Vault & Quotes'}</span>
                        <ArrowRight className="w-3.5 h-3.5" />
                      </Link>

                      <button
                        type="button"
                        onClick={() => setDeleteConfirmReqId(req.id)}
                        className="min-h-[40px] min-w-[40px] p-2 rounded-xl text-stone-400 hover:text-rose-600 dark:text-slate-500 dark:hover:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/50 transition-colors cursor-pointer inline-flex items-center justify-center"
                        title="Delete catering request"
                        aria-label="Delete catering request"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {/* Delete RFP Confirmation Overlay */}
          {deleteConfirmReqId && (
            <div className="fixed inset-0 bg-slate-950/70 backdrop-blur-xs flex items-center justify-center p-4 z-50 animate-in fade-in duration-150">
              <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl p-6 sm:p-7 w-full max-w-md space-y-4 shadow-2xl">
                <div className="flex items-center gap-3 text-rose-600 dark:text-rose-400">
                  <div className="p-3 bg-rose-100 dark:bg-rose-950/60 rounded-2xl">
                    <Trash2 className="w-6 h-6" />
                  </div>
                  <div>
                    <h3 className="text-lg font-black text-slate-900 dark:text-white">Delete Catering RFP</h3>
                    <p className="text-xs text-slate-500 dark:text-slate-400">Irreversible Action</p>
                  </div>
                </div>
                <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                  Are you sure you want to permanently delete this catering RFP? All associated quotes, proposals, and messenger histories will be erased.
                </p>
                <div className="flex justify-end gap-3 pt-2">
                  <button
                    disabled={deletingReqId === deleteConfirmReqId}
                    onClick={() => setDeleteConfirmReqId(null)}
                    className="px-4 py-2 bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-300 rounded-xl font-bold text-xs transition-colors cursor-pointer border-none"
                  >
                    Cancel
                  </button>
                  <button
                    disabled={deletingReqId === deleteConfirmReqId}
                    onClick={() => handleDeleteRfp(deleteConfirmReqId)}
                    className="px-4 py-2 bg-rose-600 hover:bg-rose-700 disabled:opacity-50 text-white rounded-xl font-bold text-xs transition-colors shadow-sm cursor-pointer border-none flex items-center gap-1.5"
                  >
                    {deletingReqId === deleteConfirmReqId ? (
                      <>
                        <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                        <span>Deleting...</span>
                      </>
                    ) : (
                      <>
                        <Trash2 className="w-3.5 h-3.5" />
                        <span>Permanently Delete</span>
                      </>
                    )}
                  </button>
                </div>
              </div>
            </div>
          )}
        </div>
      )}

      {/* ========================================================================= */}
      {/* TAB 3: MY REVIEW HISTORY */}
      {/* ========================================================================= */}
      {activeTab === 'reviews' && (
        <div className="space-y-3">
          {/* Compact Review Summary Bar */}
          <div className="bg-white dark:bg-slate-900 px-4 py-3 rounded-2xl border border-stone-200/90 dark:border-slate-800 shadow-2xs flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <Star className="w-4 h-4 text-amber-500 fill-amber-500 shrink-0" />
              <div>
                <h3 className="text-sm font-black text-stone-950 dark:text-white">
                  Window Reviews &amp; Ratings
                </h3>
                <p className="text-xs text-stone-500 dark:text-slate-400">
                  Manage ratings shared with local food truck vendors.
                </p>
              </div>
            </div>

            <div className="flex items-center gap-4 px-3 py-1.5 bg-stone-50 dark:bg-slate-800/60 rounded-xl border border-stone-200/70 dark:border-slate-800 text-xs">
              <span className="font-bold text-stone-700 dark:text-slate-200 tabular-nums">
                <strong className="text-stone-950 dark:text-white">{userReviews.length}</strong> Reviews
              </span>
              <span className="w-px h-3.5 bg-stone-200 dark:bg-slate-700" />
              <span className="font-bold text-amber-600 dark:text-amber-400 tabular-nums">
                {averageRatingGiven} ★ Avg
              </span>
            </div>
          </div>

          {/* Reviews List */}
          {reviewsLoading ? (
            <div className="py-10 px-6 text-center bg-white dark:bg-slate-900 rounded-2xl border border-stone-200/90 dark:border-slate-800">
              <RefreshCw className="w-6 h-6 text-amber-500 animate-spin mx-auto mb-2" />
              <p className="text-xs font-bold text-stone-500">Loading your review history...</p>
            </div>
          ) : userReviews.length === 0 ? (
            <div className="bg-white dark:bg-slate-900 rounded-2xl py-10 px-6 text-center border border-stone-200/90 dark:border-slate-800 shadow-2xs space-y-3">
              <div className="w-12 h-12 rounded-2xl bg-amber-50 dark:bg-amber-950/40 text-amber-600 dark:text-amber-400 mx-auto flex items-center justify-center">
                <Star className="w-6 h-6" />
              </div>
              <div className="space-y-1">
                <h3 className="text-base font-black text-stone-950 dark:text-white">
                  No Reviews Written Yet
                </h3>
                <p className="text-xs text-stone-500 dark:text-slate-400 max-w-md mx-auto">
                  Visited a local food truck recently? Open any truck profile to leave a verified window rating.
                </p>
              </div>
              <div className="pt-1">
                <Link
                  to="/trucks"
                  className="inline-flex items-center gap-2 px-4 py-2 min-h-[40px] rounded-xl bg-stone-950 hover:bg-stone-800 dark:bg-amber-400 dark:hover:bg-amber-300 text-white dark:text-stone-950 text-xs font-bold transition-all shadow-2xs"
                >
                  <Search className="w-3.5 h-3.5" />
                  <span>Find Trucks to Review</span>
                </Link>
              </div>
            </div>
          ) : (
            <div className="space-y-4">
              {userReviews.map((review) => {
                const truck = trucksMap[review.truckId];
                const isEditing = editingReviewId === review.id;
                const isConfirmingDelete = confirmDeleteReviewId === review.id;

                return (
                  <div
                    key={review.id}
                    className="bg-white dark:bg-slate-900 rounded-3xl p-6 border border-slate-200 dark:border-slate-800 shadow-xs hover:shadow-md transition-all space-y-4"
                  >
                    {/* Review Header */}
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                      <div className="flex items-center gap-3">
                        {truck ? (
                          <img 
                            src={getTruckLogoImage(truck)} 
                            alt={truck.name} 
                            className="w-12 h-12 rounded-xl object-cover border border-slate-200 dark:border-slate-700"
                            onError={(e) => {
                              const target = e.currentTarget;
                              target.onerror = null;
                              target.src = getTruckLogoImage(truck);
                            }}
                          />
                        ) : (
                          <div className="w-12 h-12 rounded-xl bg-slate-100 dark:bg-slate-800 flex items-center justify-center text-slate-500">
                            <UtensilsCrossed className="w-6 h-6" />
                          </div>
                        )}
                        <div>
                          <div className="flex items-center gap-2">
                            <Link
                              to={`/trucks/${review.truckId}`}
                              className="font-black text-slate-900 dark:text-white hover:text-indigo-600 dark:hover:text-indigo-400 transition-colors"
                            >
                              {truck?.name || 'Bellevue Food Truck'}
                            </Link>
                            <span className="px-2 py-0.5 rounded-md text-[10px] font-bold bg-emerald-100 dark:bg-emerald-950 text-emerald-700 dark:text-emerald-300">
                              Verified Diner
                            </span>
                          </div>
                          <div className="text-xs text-slate-400 mt-0.5">
                            {review.createdAt?.seconds 
                              ? new Date(review.createdAt.seconds * 1000).toLocaleDateString() 
                              : 'Recent Review'}
                          </div>
                        </div>
                      </div>

                      {/* Rating Stars & Action Buttons */}
                      <div className="flex items-center gap-3 self-end sm:self-auto">
                        {!isEditing && (
                          <div className="flex items-center gap-1">
                            {[1, 2, 3, 4, 5].map((star) => (
                              <Star
                                key={star}
                                className={`w-4 h-4 ${
                                  star <= review.rating 
                                    ? 'fill-amber-400 text-amber-400' 
                                    : 'text-slate-300 dark:text-slate-700'
                                }`}
                              />
                            ))}
                          </div>
                        )}

                        <div className="flex items-center gap-1">
                          {!isEditing ? (
                            <>
                              <button
                                onClick={() => handleStartEditReview(review)}
                                className="p-1.5 text-slate-500 hover:text-indigo-600 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-lg transition-colors cursor-pointer"
                                title="Edit your review"
                              >
                                <Edit3 className="w-4 h-4" />
                              </button>

                              {isConfirmingDelete ? (
                                <div className="flex items-center gap-1 bg-rose-50 dark:bg-rose-950/60 p-1 rounded-lg border border-rose-200 dark:border-rose-800">
                                  <button
                                    onClick={() => handleDeleteReview(review)}
                                    className="px-2 py-0.5 text-xs font-bold bg-rose-600 text-white rounded hover:bg-rose-700 cursor-pointer"
                                  >
                                    Delete
                                  </button>
                                  <button
                                    onClick={() => setConfirmDeleteReviewId(null)}
                                    className="px-1.5 py-0.5 text-xs font-medium text-slate-600 dark:text-slate-400 hover:bg-slate-200 dark:hover:bg-slate-700 rounded cursor-pointer"
                                  >
                                    Cancel
                                  </button>
                                </div>
                              ) : (
                                <button
                                  onClick={() => setConfirmDeleteReviewId(review.id)}
                                  className="p-1.5 text-slate-500 hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/50 rounded-lg transition-colors cursor-pointer"
                                  title="Delete review"
                                >
                                  <Trash2 className="w-4 h-4" />
                                </button>
                              )}
                            </>
                          ) : null}
                        </div>
                      </div>
                    </div>

                    {/* Review Body (Normal vs Inline Editing) */}
                    {isEditing ? (
                      <div className="space-y-3 pt-2 border-t border-slate-100 dark:border-slate-800 animate-in fade-in">
                        {/* Interactive Star Picker */}
                        <div className="flex items-center gap-2">
                          <span className="text-xs font-bold text-slate-700 dark:text-slate-300">Rating:</span>
                          <div className="flex items-center gap-1">
                            {[1, 2, 3, 4, 5].map((star) => (
                              <button
                                key={star}
                                type="button"
                                onClick={() => setEditRating(star)}
                                className="p-1 cursor-pointer hover:scale-110 transition-transform"
                              >
                                <Star
                                  className={`w-5 h-5 ${
                                    star <= editRating 
                                      ? 'fill-amber-400 text-amber-400' 
                                      : 'text-slate-300 dark:text-slate-700'
                                  }`}
                                />
                              </button>
                            ))}
                          </div>
                        </div>

                        {/* Comment Textarea */}
                        <textarea
                          value={editComment}
                          onChange={(e) => setEditComment(e.target.value)}
                          maxLength={1000}
                          rows={3}
                          className="w-full p-3 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-xs sm:text-sm font-medium focus:bg-white dark:focus:bg-slate-900 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 transition-all text-slate-900 dark:text-white"
                          placeholder="Update your feedback for this food truck..."
                        />

                        {/* Action Buttons */}
                        <div className="flex items-center justify-end gap-2">
                          <button
                            onClick={handleCancelEditReview}
                            className="px-3 py-1.5 text-xs font-semibold text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-xl transition-colors cursor-pointer"
                          >
                            Cancel
                          </button>
                          <button
                            onClick={() => handleSaveReview(review)}
                            disabled={savingReview}
                            className="px-4 py-1.5 bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold rounded-xl shadow-xs transition-colors flex items-center gap-1.5 cursor-pointer"
                          >
                            {savingReview ? (
                              <>
                                <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                                <span>Saving...</span>
                              </>
                            ) : (
                              <>
                                <Send className="w-3.5 h-3.5" />
                                <span>Save Changes</span>
                              </>
                            )}
                          </button>
                        </div>
                      </div>
                    ) : (
                      <p className="text-xs sm:text-sm text-slate-700 dark:text-slate-300 leading-relaxed bg-slate-50 dark:bg-slate-800/40 p-3.5 rounded-xl border border-slate-100 dark:border-slate-800/80">
                        "{review.comment}"
                      </p>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* ========================================================================= */}
      {/* TAB 4: LOYALTY TIER & BADGES SHOWCASE */}
      {/* ========================================================================= */}
      {activeTab === 'loyalty' && (
        <div className="space-y-8">
          {/* Main Loyalty Tier Banner Card */}
          <div className="bg-gradient-to-br from-slate-900 via-slate-800 to-indigo-950 text-white rounded-3xl p-6 sm:p-8 border border-amber-500/20 shadow-xl relative overflow-hidden">
            <div className="absolute top-0 right-0 w-80 h-80 bg-amber-500/10 rounded-full blur-3xl pointer-events-none" />
            <div className="absolute bottom-0 left-1/4 w-60 h-60 bg-purple-500/10 rounded-full blur-3xl pointer-events-none" />

            <div className="relative z-10 flex flex-col lg:flex-row lg:items-center justify-between gap-6">
              {/* Left Column: Current Tier Details */}
              <div className="space-y-3 max-w-xl">
                <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full text-xs font-black bg-amber-500/20 text-amber-300 border border-amber-500/30">
                  <Trophy className="w-4 h-4 text-amber-400" />
                  <span>LOYALTY STATUS • LEVEL {loyaltyTier.level} OF 5</span>
                </div>

                <div className="flex items-center gap-3">
                  <span className="text-3xl sm:text-4xl">{loyaltyTier.icon}</span>
                  <div>
                    <h2 className="text-2xl sm:text-3xl font-black text-white tracking-tight">
                      {loyaltyTier.title}
                    </h2>
                    <p className="text-xs sm:text-sm text-slate-300 mt-0.5">
                      Earn Foodie XP by writing window reviews, submitting catering RFPs, and curating saved trucks.
                    </p>
                  </div>
                </div>

                {/* Active Tier Perks */}
                <div className="pt-2">
                  <div className="text-xs font-black text-amber-300 uppercase tracking-wider mb-2">
                    Unlocked Tier {loyaltyTier.level} Privileges:
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    {loyaltyTier.perks.map((perk, i) => (
                      <div key={i} className="flex items-start gap-2 text-xs text-slate-200">
                        <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400 flex-shrink-0 mt-0.5" />
                        <span>{perk}</span>
                      </div>
                    ))}
                  </div>
                </div>
              </div>

              {/* Right Column: XP Card & Next Unlock */}
              <div className="bg-white/10 backdrop-blur-md rounded-2xl p-5 border border-white/15 lg:w-80 flex flex-col justify-between space-y-4">
                <div className="space-y-1">
                  <div className="text-xs font-bold text-slate-300 flex items-center justify-between">
                    <span>Total Experience Score</span>
                    <span className="text-amber-400 font-extrabold flex items-center gap-1">
                      <Zap className="w-3.5 h-3.5 fill-amber-400" />
                      {totalXP} XP
                    </span>
                  </div>
                  
                  <div className="w-full bg-black/40 h-2.5 rounded-full overflow-hidden p-0.5">
                    <div 
                      className={`h-full rounded-full bg-gradient-to-r ${loyaltyTier.gradient}`}
                      style={{ width: `${loyaltyTier.level === 5 ? 100 : Math.max(10, loyaltyTier.progressPercent)}%` }}
                    />
                  </div>

                  <div className="text-[11px] text-slate-400 flex justify-between pt-1">
                    <span>Level {loyaltyTier.level} ({loyaltyTier.minXP} XP)</span>
                    <span>{loyaltyTier.level === 5 ? 'Max Level' : `Level ${loyaltyTier.level + 1} (${loyaltyTier.nextTierXP} XP)`}</span>
                  </div>
                </div>

                {/* XP Breakdown Matrix */}
                <div className="pt-3 border-t border-white/10 grid grid-cols-3 gap-2 text-center text-xs">
                  <div className="bg-black/20 p-2 rounded-xl">
                    <div className="text-amber-400 font-black">{reviewCount}</div>
                    <div className="text-[10px] text-slate-300">Reviews (+35 XP)</div>
                  </div>
                  <div className="bg-black/20 p-2 rounded-xl">
                    <div className="text-indigo-400 font-black">{cateringCount}</div>
                    <div className="text-[10px] text-slate-300">RFPs (+75 XP)</div>
                  </div>
                  <div className="bg-black/20 p-2 rounded-xl">
                    <div className="text-rose-400 font-black">{favCount}</div>
                    <div className="text-[10px] text-slate-300">Favs (+10 XP)</div>
                  </div>
                </div>

                {/* Quick Next Tier Teaser */}
                {loyaltyTier.level < 5 && (
                  <div className="text-xs text-amber-200/90 font-medium bg-amber-500/10 p-2.5 rounded-xl border border-amber-500/20 flex items-center gap-2">
                    <TrendingUp className="w-4 h-4 text-amber-400 flex-shrink-0" />
                    <span>
                      Need <strong>{loyaltyTier.nextTierXP - totalXP} more XP</strong> to unlock next loyalty perks!
                    </span>
                  </div>
                )}
              </div>
            </div>
          </div>

          {/* Badges Gallery & Filter Controls */}
          <div className="space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <h3 className="text-xl font-black text-slate-900 dark:text-white flex items-center gap-2">
                  <Award className="w-5 h-5 text-amber-500" />
                  <span>Achievement Badges & Milestones</span>
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Unlock specialized collector badges by participating actively in Bellevue's dining registry.
                </p>
              </div>

              {/* Category Filter Pills */}
              <div className="flex items-center gap-1.5 overflow-x-auto pb-1 sm:pb-0">
                <button
                  onClick={() => setBadgeCategoryFilter('all')}
                  className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all cursor-pointer whitespace-nowrap ${
                    badgeCategoryFilter === 'all'
                      ? 'bg-amber-500 text-slate-950 shadow-xs'
                      : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400 hover:bg-slate-200 dark:hover:bg-slate-700'
                  }`}
                >
                  All ({allBadges.length})
                </button>
                <button
                  onClick={() => setBadgeCategoryFilter('unlocked')}
                  className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all cursor-pointer whitespace-nowrap ${
                    badgeCategoryFilter === 'unlocked'
                      ? 'bg-amber-500 text-slate-950 shadow-xs'
                      : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400 hover:bg-slate-200 dark:hover:bg-slate-700'
                  }`}
                >
                  Unlocked ({unlockedBadgesCount})
                </button>
                <button
                  onClick={() => setBadgeCategoryFilter('reviews')}
                  className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all cursor-pointer whitespace-nowrap ${
                    badgeCategoryFilter === 'reviews'
                      ? 'bg-amber-500 text-slate-950 shadow-xs'
                      : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400 hover:bg-slate-200 dark:hover:bg-slate-700'
                  }`}
                >
                  Review Badges
                </button>
                <button
                  onClick={() => setBadgeCategoryFilter('catering')}
                  className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all cursor-pointer whitespace-nowrap ${
                    badgeCategoryFilter === 'catering'
                      ? 'bg-amber-500 text-slate-950 shadow-xs'
                      : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400 hover:bg-slate-200 dark:hover:bg-slate-700'
                  }`}
                >
                  Catering VIP Badges
                </button>
              </div>
            </div>

            {/* Badges Grid */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              {filteredBadges.map((badge) => {
                return (
                  <div
                    key={badge.id}
                    onClick={() => setSelectedBadgeModal(badge)}
                    className={`rounded-3xl p-5 border transition-all cursor-pointer flex flex-col justify-between space-y-4 ${
                      badge.unlocked 
                        ? 'bg-white dark:bg-slate-900 border-amber-400/40 dark:border-amber-500/30 shadow-sm hover:shadow-lg hover:border-amber-500' 
                        : 'bg-slate-50 dark:bg-slate-900/40 border-slate-200 dark:border-slate-800 opacity-75 hover:opacity-100'
                    }`}
                  >
                    <div className="space-y-3">
                      {/* Top Header & Rarity */}
                      <div className="flex items-center justify-between">
                        <div className={`w-12 h-12 rounded-2xl flex items-center justify-center shadow-md ${
                          badge.unlocked 
                            ? `bg-gradient-to-tr ${badge.color} text-white` 
                            : 'bg-slate-200 dark:bg-slate-800 text-slate-400'
                        }`}>
                          {badge.unlocked ? (
                            renderBadgeIcon(badge.icon, 'w-6 h-6')
                          ) : (
                            <Lock className="w-5 h-5 text-slate-400" />
                          )}
                        </div>

                        <span className={`px-2.5 py-0.5 rounded-full text-[10px] font-black uppercase tracking-wider ${
                          badge.unlocked
                            ? 'bg-amber-100 dark:bg-amber-950/80 text-amber-800 dark:text-amber-300'
                            : 'bg-slate-200 dark:bg-slate-800 text-slate-500'
                        }`}>
                          {badge.rarity}
                        </span>
                      </div>

                      {/* Badge Title & Description */}
                      <div className="space-y-1">
                        <h4 className="text-base font-black text-slate-900 dark:text-white flex items-center gap-1.5">
                          <span>{badge.name}</span>
                          {badge.unlocked && (
                            <CheckCircle2 className="w-4 h-4 text-emerald-500 flex-shrink-0" />
                          )}
                        </h4>
                        <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed line-clamp-2">
                          {badge.description}
                        </p>
                      </div>
                    </div>

                    {/* Progress Bar & Status */}
                    <div className="space-y-1.5 pt-3 border-t border-slate-100 dark:border-slate-800/80">
                      <div className="flex items-center justify-between text-[11px]">
                        <span className="font-bold text-slate-500 dark:text-slate-400">Progress:</span>
                        <span className={`font-black ${badge.unlocked ? 'text-emerald-600 dark:text-emerald-400' : 'text-slate-700 dark:text-slate-300'}`}>
                          {badge.unlocked ? 'UNLOCKED' : badge.progressLabel}
                        </span>
                      </div>

                      <div className="w-full bg-slate-200 dark:bg-slate-800 h-1.5 rounded-full overflow-hidden">
                        <div 
                          className={`h-full rounded-full transition-all duration-500 ${
                            badge.unlocked ? 'bg-emerald-500' : 'bg-amber-500'
                          }`}
                          style={{ width: `${Math.min(100, Math.round((badge.progress / badge.maxProgress) * 100))}%` }}
                        />
                      </div>

                      <div className="text-[10px] text-slate-400 truncate pt-0.5">
                        <span className="font-bold text-slate-600 dark:text-slate-300">Perk: </span>
                        {badge.perk}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* 5-Tier Road Map Matrix */}
          <div className="bg-white dark:bg-slate-900 rounded-3xl p-6 sm:p-8 border border-slate-200 dark:border-slate-800 shadow-xs space-y-6">
            <div className="space-y-1">
              <h3 className="text-lg font-black text-slate-900 dark:text-white flex items-center gap-2">
                <Crown className="w-5 h-5 text-amber-500" />
                <span>Foodie Loyalty Progression Hierarchy</span>
              </h3>
              <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400">
                Level up your foodie profile to unlock instant window QR discounts, priority catering queues, and culinary community perks.
              </p>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-5 gap-4">
              {/* Level 1 */}
              <div className={`p-4 rounded-2xl border space-y-3 ${
                loyaltyTier.level >= 1
                  ? 'bg-slate-50 dark:bg-slate-800/60 border-slate-300 dark:border-slate-700'
                  : 'bg-slate-50/50 dark:bg-slate-900/30 border-slate-200 dark:border-slate-800 opacity-60'
              }`}>
                <div className="flex items-center justify-between">
                  <span className="text-2xl">🥑</span>
                  <span className="text-[10px] font-black px-2 py-0.5 rounded-md bg-slate-200 dark:bg-slate-700 text-slate-700 dark:text-slate-300">
                    0 XP
                  </span>
                </div>
                <div>
                  <div className="text-xs font-black text-slate-900 dark:text-white">Level 1: Explorer</div>
                  <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-1">Saved favorites & map tracker.</div>
                </div>
                <div className="text-[10px] font-bold text-emerald-600 dark:text-emerald-400 flex items-center gap-1">
                  <Check className="w-3 h-3" />
                  <span>Always Active</span>
                </div>
              </div>

              {/* Level 2 */}
              <div className={`p-4 rounded-2xl border space-y-3 ${
                loyaltyTier.level >= 2
                  ? 'bg-emerald-50/50 dark:bg-emerald-950/30 border-emerald-300 dark:border-emerald-800'
                  : 'bg-slate-50/50 dark:bg-slate-900/30 border-slate-200 dark:border-slate-800 opacity-60'
              }`}>
                <div className="flex items-center justify-between">
                  <span className="text-2xl">🌮</span>
                  <span className="text-[10px] font-black px-2 py-0.5 rounded-md bg-emerald-100 dark:bg-emerald-900/60 text-emerald-700 dark:text-emerald-300">
                    45 XP
                  </span>
                </div>
                <div>
                  <div className="text-xs font-black text-slate-900 dark:text-white">Level 2: Insider</div>
                  <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-1">5% QR window vouchers & arrival alerts.</div>
                </div>
                <div className={`text-[10px] font-bold flex items-center gap-1 ${
                  loyaltyTier.level >= 2 ? 'text-emerald-600 dark:text-emerald-400' : 'text-slate-400'
                }`}>
                  {loyaltyTier.level >= 2 ? <Check className="w-3 h-3" /> : <Lock className="w-3 h-3" />}
                  <span>{loyaltyTier.level >= 2 ? 'Unlocked' : 'Requires 45 XP'}</span>
                </div>
              </div>

              {/* Level 3 */}
              <div className={`p-4 rounded-2xl border space-y-3 ${
                loyaltyTier.level >= 3
                  ? 'bg-amber-50/50 dark:bg-amber-950/30 border-amber-300 dark:border-amber-800'
                  : 'bg-slate-50/50 dark:bg-slate-900/30 border-slate-200 dark:border-slate-800 opacity-60'
              }`}>
                <div className="flex items-center justify-between">
                  <span className="text-2xl">🌟</span>
                  <span className="text-[10px] font-black px-2 py-0.5 rounded-md bg-amber-100 dark:bg-amber-900/60 text-amber-700 dark:text-amber-300">
                    120 XP
                  </span>
                </div>
                <div>
                  <div className="text-xs font-black text-slate-900 dark:text-white">Level 3: Connoisseur</div>
                  <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-1">8% QR vouchers & verified reviewer tag.</div>
                </div>
                <div className={`text-[10px] font-bold flex items-center gap-1 ${
                  loyaltyTier.level >= 3 ? 'text-emerald-600 dark:text-emerald-400' : 'text-slate-400'
                }`}>
                  {loyaltyTier.level >= 3 ? <Check className="w-3 h-3" /> : <Lock className="w-3 h-3" />}
                  <span>{loyaltyTier.level >= 3 ? 'Unlocked' : 'Requires 120 XP'}</span>
                </div>
              </div>

              {/* Level 4 */}
              <div className={`p-4 rounded-2xl border space-y-3 ${
                loyaltyTier.level >= 4
                  ? 'bg-purple-50/50 dark:bg-purple-950/30 border-purple-300 dark:border-purple-800'
                  : 'bg-slate-50/50 dark:bg-slate-900/30 border-slate-200 dark:border-slate-800 opacity-60'
              }`}>
                <div className="flex items-center justify-between">
                  <span className="text-2xl">👑</span>
                  <span className="text-[10px] font-black px-2 py-0.5 rounded-md bg-purple-100 dark:bg-purple-900/60 text-purple-700 dark:text-purple-300">
                    250 XP
                  </span>
                </div>
                <div>
                  <div className="text-xs font-black text-slate-900 dark:text-white">Level 4: Catering VIP</div>
                  <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-1">10% QR vouchers & priority catering queue.</div>
                </div>
                <div className={`text-[10px] font-bold flex items-center gap-1 ${
                  loyaltyTier.level >= 4 ? 'text-emerald-600 dark:text-emerald-400' : 'text-slate-400'
                }`}>
                  {loyaltyTier.level >= 4 ? <Check className="w-3 h-3" /> : <Lock className="w-3 h-3" />}
                  <span>{loyaltyTier.level >= 4 ? 'Unlocked' : 'Requires 250 XP'}</span>
                </div>
              </div>

              {/* Level 5 */}
              <div className={`p-4 rounded-2xl border space-y-3 ${
                loyaltyTier.level >= 5
                  ? 'bg-rose-50/50 dark:bg-rose-950/30 border-rose-300 dark:border-rose-800'
                  : 'bg-slate-50/50 dark:bg-slate-900/30 border-slate-200 dark:border-slate-800 opacity-60'
              }`}>
                <div className="flex items-center justify-between">
                  <span className="text-2xl">💎</span>
                  <span className="text-[10px] font-black px-2 py-0.5 rounded-md bg-rose-100 dark:bg-rose-900/60 text-rose-700 dark:text-rose-300">
                    500 XP
                  </span>
                </div>
                <div>
                  <div className="text-xs font-black text-slate-900 dark:text-white">Level 5: Legend</div>
                  <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-1">15% discount, secret tastings & VIP line.</div>
                </div>
                <div className={`text-[10px] font-bold flex items-center gap-1 ${
                  loyaltyTier.level >= 5 ? 'text-emerald-600 dark:text-emerald-400' : 'text-slate-400'
                }`}>
                  {loyaltyTier.level >= 5 ? <Check className="w-3 h-3" /> : <Lock className="w-3 h-3" />}
                  <span>{loyaltyTier.level >= 5 ? 'Unlocked' : 'Requires 500 XP'}</span>
                </div>
              </div>
            </div>
          </div>

          {/* Quick Action XP Earners */}
          <div className="bg-slate-50 dark:bg-slate-800/40 rounded-3xl p-6 border border-slate-200 dark:border-slate-800">
            <h4 className="text-sm font-black text-slate-900 dark:text-white mb-3">
              How to Earn More Foodie Experience Points (XP):
            </h4>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <Link
                to="/trucks"
                className="p-3.5 bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 hover:border-amber-400 transition-colors flex items-center gap-3 cursor-pointer"
              >
                <div className="p-2 rounded-xl bg-amber-50 dark:bg-amber-950/60 text-amber-500 font-black">
                  <Star className="w-4 h-4" />
                </div>
                <div>
                  <div className="text-xs font-black text-slate-900 dark:text-white">Write a Window Review</div>
                  <div className="text-[11px] text-amber-500 font-bold">+35 XP per review</div>
                </div>
              </Link>

              <Link
                to="/catering"
                className="p-3.5 bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 hover:border-indigo-400 transition-colors flex items-center gap-3 cursor-pointer"
              >
                <div className="p-2 rounded-xl bg-indigo-50 dark:bg-indigo-950/60 text-indigo-500 font-black">
                  <UtensilsCrossed className="w-4 h-4" />
                </div>
                <div>
                  <div className="text-xs font-black text-slate-900 dark:text-white">Submit a Catering RFP</div>
                  <div className="text-[11px] text-indigo-500 font-bold">+75 XP per inquiry</div>
                </div>
              </Link>

              <Link
                to="/trucks"
                className="p-3.5 bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 hover:border-rose-400 transition-colors flex items-center gap-3 cursor-pointer"
              >
                <div className="p-2 rounded-xl bg-rose-50 dark:bg-rose-950/60 text-rose-500 font-black">
                  <Heart className="w-4 h-4" />
                </div>
                <div>
                  <div className="text-xs font-black text-slate-900 dark:text-white">Favorite a Food Truck</div>
                  <div className="text-[11px] text-rose-500 font-bold">+10 XP per saved truck</div>
                </div>
              </Link>
            </div>
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* TAB 5: LIVE MESSENGER HUB */}
      {/* ========================================================================= */}
      {activeTab === 'messenger' && (
        <div className="bg-white dark:bg-slate-900 rounded-3xl border border-slate-200 dark:border-slate-800 p-3 sm:p-5 shadow-sm min-h-[650px]">
          <div className="mb-4 pb-3 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between">
            <div>
              <h3 className="text-lg font-black text-slate-900 dark:text-white flex items-center gap-2">
                <MessageSquare className="w-5 h-5 text-emerald-500" />
                Foodie Live Messenger
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Direct messages with Bellevue food truck vendors and customer support
              </p>
            </div>
            <span className="px-3 py-1 rounded-full text-xs font-bold bg-emerald-100 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 border border-emerald-300 dark:border-emerald-800">
              Active Connection
            </span>
          </div>
          <UniversalLiveMessenger
            allTrucks={trucks || []}
            initialTabType="trucks"
          />
        </div>
      )}

      {/* ========================================================================= */}
      {/* TAB 6: ACCOUNT SETTINGS */}
      {/* ========================================================================= */}
      {activeTab === 'account' && (
        <AccountSettings
          rawLocations={rawLocations}
          trucks={trucks}
          schedules={schedules}
          onSettingsSaved={() => refreshProfile()}
        />
      )}

      {/* ========================================================================= */}
      {/* TAB 7: ALERTS & PERKS (COMPACT SINGLE-SCREEN LAYOUT) */}
      {/* ========================================================================= */}
      {activeTab === 'preferences' && (
        <div className="space-y-3 animate-in fade-in">
          {/* Compact Top Zone & Save Toolbar */}
          <div className="bg-white dark:bg-slate-900 rounded-2xl px-4 py-3 border border-stone-200/90 dark:border-slate-800 shadow-2xs flex flex-col lg:flex-row lg:items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2.5">
              <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-bold bg-amber-500/10 text-amber-800 dark:text-amber-300 border border-amber-500/20">
                <Radio className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400" />
                <span>Alert Zone</span>
              </span>

              <select
                value={neighborhoodInput}
                onChange={(e) => setNeighborhoodInput(e.target.value)}
                className="px-3 py-1.5 min-h-[38px] bg-stone-50 dark:bg-slate-800 border border-stone-200 dark:border-slate-700 rounded-xl text-xs font-bold text-stone-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-amber-500/20 cursor-pointer"
              >
                {databaseNeighborhoods.length > 0
                  ? databaseNeighborhoods.map((nh) => (
                      <option key={nh.id || nh.name} value={nh.name} className="text-slate-900">
                        {nh.name} ({nh.city})
                      </option>
                    ))
                  : BELLEVUE_NEIGHBORHOODS.map((nh) => (
                      <option key={nh} value={nh} className="text-slate-900">
                        {nh}
                      </option>
                    ))}
              </select>

              <button
                type="button"
                onClick={() => setShowNeighborhoodPulseModal(true)}
                className="min-h-[38px] px-3 py-1.5 rounded-xl bg-stone-100 hover:bg-stone-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-stone-700 dark:text-slate-200 font-bold text-xs inline-flex items-center gap-1.5 transition-colors cursor-pointer"
              >
                <MapPin className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400" />
                <span>Today's Lineup ({neighborhoodPulse.todayTrucksCount} Live)</span>
              </button>
            </div>

            <div className="flex flex-wrap items-center gap-2 ml-auto">
              <button
                type="button"
                onClick={() => setShowSubsModal(true)}
                className="min-h-[38px] px-3 py-1.5 rounded-xl bg-stone-100 dark:bg-slate-800 hover:bg-stone-200 dark:hover:bg-slate-700 text-stone-700 dark:text-slate-200 text-xs font-bold inline-flex items-center gap-1.5 transition-colors cursor-pointer"
              >
                <Mail className="w-3.5 h-3.5 text-stone-500" />
                <span>Lookup by Email</span>
              </button>

              <button
                type="button"
                onClick={() => handleSaveAccountDetails()}
                disabled={isSavingAccount || !currentUser}
                className="min-h-[38px] px-4 py-1.5 rounded-xl bg-stone-950 hover:bg-stone-800 dark:bg-amber-400 dark:hover:bg-amber-300 text-white dark:text-stone-950 text-xs font-black shadow-2xs transition-all disabled:opacity-50 inline-flex items-center gap-1.5 cursor-pointer"
              >
                {isSavingAccount ? (
                  <>
                    <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                    <span>Saving...</span>
                  </>
                ) : (
                  <>
                    <Check className="w-3.5 h-3.5" />
                    <span>Save Preferences</span>
                  </>
                )}
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
            {/* Left Column: Compact Email Alert Toggles */}
            <div className="lg:col-span-7 bg-white dark:bg-slate-900 rounded-2xl p-4 sm:p-5 border border-stone-200/90 dark:border-slate-800 shadow-2xs space-y-3">
              <div>
                <h3 className="text-sm font-black text-stone-950 dark:text-white flex items-center gap-2">
                  <Bell className="w-4 h-4 text-amber-600 dark:text-amber-400" />
                  <span>Email Notifications ({currentUser?.email || 'Inbox'})</span>
                </h3>
              </div>

              <div className="divide-y divide-stone-100 dark:divide-slate-800">
                {[
                  {
                    label: 'Favorite Truck Arrival Alerts',
                    desc: `Alert when saved or subscribed trucks park in ${neighborhoodInput}.`,
                    checked: emailArrivalAlerts,
                    onChange: setEmailArrivalAlerts
                  },
                  {
                    label: '11:00 AM Daily Lunch Lineup',
                    desc: `Mid-morning digest of trucks serving lunch in ${neighborhoodInput}.`,
                    checked: emailNeighborhoodPulse,
                    onChange: setEmailNeighborhoodPulse
                  },
                  {
                    label: 'Catering Quote & Proposal Alerts',
                    desc: 'Instant notification when vendors submit quotes or reply to RFPs.',
                    checked: emailCateringAlerts,
                    onChange: setEmailCateringAlerts
                  },
                  {
                    label: 'Window Perks & Special Drops',
                    desc: 'Member QR vouchers and flash window specials from local trucks.',
                    checked: emailPromotions,
                    onChange: setEmailPromotions
                  },
                  {
                    label: 'Weekly Schedule Digest',
                    desc: 'Monday summary of upcoming truck rotations and new vendors.',
                    checked: emailDigest,
                    onChange: setEmailDigest
                  }
                ].map((item) => (
                  <div key={item.label} className="py-2.5 first:pt-1 last:pb-0 flex items-center justify-between gap-4">
                    <div className="min-w-0">
                      <div className="text-xs font-bold text-stone-900 dark:text-white">{item.label}</div>
                      <p className="text-[11px] text-stone-500 dark:text-slate-400 truncate">{item.desc}</p>
                    </div>
                    <label className="relative inline-flex items-center cursor-pointer shrink-0">
                      <input
                        type="checkbox"
                        checked={item.checked}
                        onChange={(e) => item.onChange(e.target.checked)}
                        className="sr-only peer"
                      />
                      <div className="w-10 h-5 bg-stone-200 peer-focus:outline-none rounded-full peer dark:bg-slate-700 peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-stone-300 after:border after:rounded-full after:h-4 after:w-4 after:transition-all dark:border-slate-600 peer-checked:bg-amber-500" />
                    </label>
                  </div>
                ))}
              </div>
            </div>

            {/* Right Column: Subscribed Trucks */}
            <div className="lg:col-span-5 bg-white dark:bg-slate-900 rounded-2xl p-4 sm:p-5 border border-stone-200/90 dark:border-slate-800 shadow-2xs space-y-3">
              <div className="flex items-center justify-between">
                <div>
                  <h3 className="text-sm font-black text-stone-950 dark:text-white flex items-center gap-2">
                    <TruckIcon className="w-4 h-4 text-amber-600 dark:text-amber-400" />
                    <span>Subscribed Trucks ({userSubscriptions.length})</span>
                  </h3>
                  <p className="text-[11px] text-stone-500 dark:text-slate-400">
                    Direct shift &amp; arrival dispatches
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setShowSubsModal(true)}
                  className="px-2.5 py-1 rounded-lg bg-stone-100 dark:bg-slate-800 hover:bg-stone-200 text-stone-700 dark:text-slate-200 text-xs font-bold transition-colors cursor-pointer"
                >
                  Manage
                </button>
              </div>

              {subsLoading ? (
                <div className="py-6 text-center text-xs text-stone-400 flex items-center justify-center gap-2">
                  <RefreshCw className="w-4 h-4 animate-spin text-amber-500" />
                  <span>Loading subscriptions...</span>
                </div>
              ) : userSubscriptions.length > 0 ? (
                <div className="divide-y divide-stone-100 dark:divide-slate-800 border border-stone-200/80 dark:border-slate-800 rounded-xl overflow-hidden max-h-60 overflow-y-auto">
                  {userSubscriptions.map((sub) => (
                    <div key={sub.id} className="px-3 py-2.5 flex items-center justify-between gap-2 bg-stone-50/50 dark:bg-slate-800/30">
                      <div className="min-w-0">
                        <Link
                          to={`/trucks/${sub.truckId}`}
                          className="text-xs font-bold text-stone-900 dark:text-white hover:text-amber-600 dark:hover:text-amber-400 truncate block"
                        >
                          {sub.truckName}
                        </Link>
                        <p className="text-[11px] text-stone-500 dark:text-slate-400 truncate">
                          {sub.email}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => handleQuickUnsubscribeTruck(sub)}
                        disabled={unsubscribingSubId === sub.id}
                        className="px-2 py-1 rounded-lg border border-rose-200 dark:border-rose-800 text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/50 text-[11px] font-bold transition-colors cursor-pointer shrink-0"
                      >
                        {unsubscribingSubId === sub.id ? '...' : 'Remove'}
                      </button>
                    </div>
                  ))}
                </div>
              ) : (
                <div className="p-4 rounded-xl bg-stone-50 dark:bg-slate-800/40 border border-dashed border-stone-200 dark:border-slate-700 text-center space-y-2.5">
                  <p className="text-xs font-bold text-stone-700 dark:text-slate-200">
                    No Truck Subscriptions Yet
                  </p>
                  <p className="text-[11px] text-stone-500 dark:text-slate-400">
                    Subscribe to any food truck to get notified when they post new shifts nearby.
                  </p>
                  <Link
                    to="/trucks"
                    className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-stone-950 dark:bg-amber-400 text-white dark:text-stone-950 text-xs font-bold transition-colors"
                  >
                    <span>Browse Trucks</span>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </Link>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* MODAL 1: SUBSCRIBED FOOD TRUCK ARRIVAL ALERTS MODAL */}
      {/* ========================================================================= */}
      <MySubscriptionsModal
        isOpen={showSubsModal}
        onClose={() => {
          setShowSubsModal(false);
          loadUserSubscriptions();
        }}
        initialEmail={currentUser?.email || userProfile?.email || ''}
      />

      {/* ========================================================================= */}
      {/* MODAL 2: NEIGHBORHOOD STREET FOOD PULSE QUICK PREVIEW */}
      {/* ========================================================================= */}
      {showNeighborhoodPulseModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs animate-in fade-in">
          <div className="bg-white dark:bg-slate-900 rounded-3xl max-w-2xl w-full p-6 sm:p-8 border border-slate-200 dark:border-slate-800 shadow-2xl relative space-y-6 max-h-[90vh] overflow-y-auto">
            <button
              onClick={() => setShowNeighborhoodPulseModal(false)}
              className="absolute top-4 right-4 p-2 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 rounded-xl hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>

            <div className="flex items-center gap-4">
              <div className="w-14 h-14 rounded-2xl bg-gradient-to-tr from-rose-500 to-indigo-600 text-white flex items-center justify-center flex-shrink-0 shadow-md">
                <MapPin className="w-7 h-7" />
              </div>
              <div>
                <div className="inline-flex items-center gap-1.5 text-[11px] font-bold text-rose-600 dark:text-rose-400">
                  <span className="w-2 h-2 rounded-full bg-rose-500 animate-ping" />
                  <span>Live Street Food Pulse</span>
                </div>
                <h3 className="text-2xl font-black text-slate-900 dark:text-white">
                  {neighborhoodInput}
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  {neighborhoodPulse.totalHubs} food truck host locations • {neighborhoodPulse.todayTrucksCount} trucks scheduled today
                </p>
              </div>
            </div>

            {/* Metrics */}
            <div className="grid grid-cols-3 gap-3">
              <div className="p-3 bg-slate-50 dark:bg-slate-800/60 rounded-2xl border border-slate-100 dark:border-slate-800 text-center">
                <div className="text-xl font-black text-slate-900 dark:text-white">
                  {neighborhoodPulse.todayTrucksCount}
                </div>
                <div className="text-[11px] text-slate-400 font-medium">Live Trucks Today</div>
              </div>
              <div className="p-3 bg-slate-50 dark:bg-slate-800/60 rounded-2xl border border-slate-100 dark:border-slate-800 text-center">
                <div className="text-xl font-black text-slate-900 dark:text-white">
                  {neighborhoodPulse.totalHubs}
                </div>
                <div className="text-[11px] text-slate-400 font-medium">Host Parks/Plazas</div>
              </div>
              <div className="p-3 bg-slate-50 dark:bg-slate-800/60 rounded-2xl border border-slate-100 dark:border-slate-800 text-center">
                <div className="text-xl font-black text-emerald-600 dark:text-emerald-400">
                  {neighborhoodPulse.matchPercent}%
                </div>
                <div className="text-[11px] text-slate-400 font-medium">Taste Match</div>
              </div>
            </div>

            {/* Today's Scheduled Trucks */}
            <div className="space-y-3">
              <h4 className="text-xs font-black uppercase tracking-wider text-slate-700 dark:text-slate-300">
                Today's Food Truck Lineup in {neighborhoodInput}:
              </h4>
              {neighborhoodPulse.activeTodayTrucks.length > 0 ? (
                <div className="space-y-2 max-h-60 overflow-y-auto pr-1">
                  {neighborhoodPulse.activeTodayTrucks.map((truck) => {
                    const sched = neighborhoodPulse.todaySchedules.find(s => s.truckId === truck.id);
                    const loc = sched ? locationsMap[sched.locationId] : null;
                    return (
                      <div
                        key={truck.id}
                        className="p-3 bg-slate-50 dark:bg-slate-800/60 rounded-2xl border border-slate-200 dark:border-slate-700 flex items-center justify-between gap-3"
                      >
                        <div className="flex items-center gap-3 min-w-0">
                          <img 
                            src={getTruckLogoImage(truck)} 
                            alt={truck.name} 
                            className="w-10 h-10 rounded-xl object-cover" 
                            onError={(e) => {
                              const target = e.currentTarget;
                              target.onerror = null;
                              target.src = getTruckLogoImage(truck);
                            }}
                          />
                          <div className="min-w-0">
                            <div className="text-xs font-black text-slate-900 dark:text-white truncate">{truck.name}</div>
                            <div className="text-[11px] text-indigo-500 font-semibold">{truck.cuisine}</div>
                            <div className="text-[10px] text-slate-400 truncate">
                              {loc?.name || 'Parked today'} • {sched?.startTime} - {sched?.endTime}
                            </div>
                          </div>
                        </div>

                        <Link
                          to={`/trucks/${truck.id}`}
                          onClick={() => setShowNeighborhoodPulseModal(false)}
                          className="px-3 py-1.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-[11px] font-bold flex-shrink-0"
                        >
                          View Menu
                        </Link>
                      </div>
                    );
                  })}
                </div>
              ) : (
                <div className="p-6 bg-slate-50 dark:bg-slate-800/40 rounded-2xl border border-slate-200 dark:border-slate-800 text-center space-y-2">
                  <div className="text-xs font-bold text-slate-700 dark:text-slate-300">
                    No food trucks scheduled in {neighborhoodInput} today.
                  </div>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">
                    You can switch to another neighborhood or check all active trucks on the interactive map.
                  </p>
                </div>
              )}
            </div>

            <div className="flex items-center gap-3 pt-3 border-t border-slate-100 dark:border-slate-800">
              <Link
                to="/locations"
                onClick={() => setShowNeighborhoodPulseModal(false)}
                className="flex-1 py-2.5 px-4 rounded-xl bg-indigo-50 dark:bg-indigo-950 text-indigo-600 dark:text-indigo-400 font-bold text-xs text-center hover:bg-indigo-100 transition-colors"
              >
                Explore Locations Map
              </Link>
              <button
                type="button"
                onClick={() => {
                  setShowNeighborhoodPulseModal(false);
                  setActiveTab('account');
                  setAccountSubTab('profile');
                }}
                className="flex-1 py-2.5 px-4 rounded-xl bg-slate-900 dark:bg-white text-white dark:text-slate-900 font-bold text-xs hover:opacity-90 transition-opacity"
              >
                Change Neighborhood
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
