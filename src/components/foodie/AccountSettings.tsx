import React, { useState, useEffect, useMemo } from 'react';
import {
  enableWebPushForCurrentUser,
  disableWebPushForCurrentUser,
} from '../../services/webPushService';
import { 
  User, 
  Mail, 
  Phone, 
  MapPin, 
  Bell, 
  ShieldCheck, 
  Lock, 
  Sparkles, 
  Check, 
  AlertCircle, 
  RefreshCw, 
  Camera, 
  Sliders, 
  Globe, 
  Eye, 
  EyeOff, 
  Plus, 
  ExternalLink, 
  Send, 
  LogOut, 
  KeyRound, 
  Smartphone,
  CheckCircle,
  Building2,
  Trophy,
  Layers,
  Map as MapIcon,
  Truck as TruckIcon,
  X
} from 'lucide-react';
import { sendPasswordResetEmail, sendEmailVerification } from 'firebase/auth';
import { useAuth, auth } from '../../firebase';
import { userService } from '../../services/userService';
import { neighborhoodService, NeighborhoodItem } from '../../services/neighborhoodService';
import { FoodiePreferences, Location, Schedule, Truck } from '../../types';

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

export type AccountSubTab = 'profile' | 'notifications' | 'privacy' | 'taste' | 'security';

interface AccountSettingsProps {
  rawLocations?: Location[];
  trucks?: Truck[];
  schedules?: Schedule[];
  onSettingsSaved?: () => void;
}

export function AccountSettings({
  rawLocations = [],
  trucks = [],
  schedules = [],
  onSettingsSaved
}: AccountSettingsProps) {
  // Top React Hooks
  const { currentUser, userProfile, refreshProfile, logout } = useAuth();
  const [activeSubTab, setActiveSubTab] = useState<AccountSubTab>('profile');

  // Personal Info Form State
  const [displayNameInput, setDisplayNameInput] = useState<string>(currentUser?.displayName || userProfile?.name || '');
  const [emailInput, setEmailInput] = useState<string>(currentUser?.email || userProfile?.email || '');
  const [phoneInput, setPhoneInput] = useState<string>(userProfile?.phone || '');
  const [neighborhoodInput, setNeighborhoodInput] = useState<string>(userProfile?.foodiePreferences?.neighborhood || 'Downtown Bellevue');
  const [bioInput, setBioInput] = useState<string>(userProfile?.foodiePreferences?.bio || '');
  const [avatarUrlInput, setAvatarUrlInput] = useState<string>(currentUser?.photoURL || userProfile?.photoURL || '');
  const [selectedAvatarPreset, setSelectedAvatarPreset] = useState<string>(userProfile?.foodiePreferences?.avatarPreset || '');

  // Dietary & Taste Preferences State
  const [dietaryRestrictions, setDietaryRestrictions] = useState<string[]>(userProfile?.foodiePreferences?.dietaryRestrictions || []);
  const [favoriteCuisines, setFavoriteCuisines] = useState<string[]>(userProfile?.foodiePreferences?.favoriteCuisines || []);
  const [budgetPreference, setBudgetPreference] = useState<'$' | '$$' | '$$$'>(userProfile?.foodiePreferences?.pricePreference || '$$');

  // Notification Preferences State
  const [emailArrivalAlerts, setEmailArrivalAlerts] = useState<boolean>(userProfile?.foodiePreferences?.emailNotifications?.arrivalAlerts ?? true);
  const [emailCateringAlerts, setEmailCateringAlerts] = useState<boolean>(userProfile?.foodiePreferences?.emailNotifications?.cateringUpdates ?? true);
  const [emailDigest, setEmailDigest] = useState<boolean>(userProfile?.foodiePreferences?.emailNotifications?.weeklyScheduleDigest ?? true);
  const [emailPromotions, setEmailPromotions] = useState<boolean>(userProfile?.foodiePreferences?.emailNotifications?.promotionsAndDiscounts ?? true);
  const [emailNeighborhoodPulse, setEmailNeighborhoodPulse] = useState<boolean>(userProfile?.foodiePreferences?.emailNotifications?.neighborhoodLunchPulse ?? true);
  const [smsDispatchAlerts, setSmsDispatchAlerts] = useState<boolean>(userProfile?.foodiePreferences?.emailNotifications?.smsDispatchAlerts ?? false);
  const [pushNotifications, setPushNotifications] = useState<boolean>(userProfile?.foodiePreferences?.emailNotifications?.pushNotifications ?? true);

  // Profile Privacy Settings State
  const [showNameOnReviews, setShowNameOnReviews] = useState<boolean>(userProfile?.foodiePreferences?.privacySettings?.showFullNameOnReviews ?? true);
  const [allowDirectMessages, setAllowDirectMessages] = useState<boolean>(userProfile?.foodiePreferences?.privacySettings?.allowDirectMessages ?? true);
  const [profileVisibility, setProfileVisibility] = useState<'public' | 'private'>(userProfile?.foodiePreferences?.privacySettings?.profileVisibility ?? 'public');
  const [showXPOnLeaderboard, setShowXPOnLeaderboard] = useState<boolean>(userProfile?.foodiePreferences?.privacySettings?.showXPOnLeaderboard ?? true);
  const [hideActivityFromPublic, setHideActivityFromPublic] = useState<boolean>(userProfile?.foodiePreferences?.privacySettings?.hideActivityFromPublic ?? false);

  // Database Neighborhoods & Custom Neighborhood State
  const [databaseNeighborhoods, setDatabaseNeighborhoods] = useState<NeighborhoodItem[]>([]);
  const [loadingNeighborhoods, setLoadingNeighborhoods] = useState<boolean>(true);
  const [showAddCustomModal, setShowAddCustomModal] = useState<boolean>(false);
  const [customName, setCustomName] = useState<string>('');
  const [customCity, setCustomCity] = useState<string>('Bellevue');
  const [customError, setCustomError] = useState<string | null>(null);
  const [isSavingCustom, setIsSavingCustom] = useState<boolean>(false);

  // Status & Feedback States
  const [isSaving, setIsSaving] = useState<boolean>(false);
  const [notificationMsg, setNotificationMsg] = useState<{ text: string; type: 'success' | 'error' } | null>(null);
  const [passwordResetSent, setPasswordResetSent] = useState<boolean>(false);
  const [isSendingReset, setIsSendingReset] = useState<boolean>(false);
  const [verificationSent, setVerificationSent] = useState<boolean>(false);
  const [isSendingVerification, setIsSendingVerification] = useState<boolean>(false);
  const [confirmSignOutModal, setConfirmSignOutModal] = useState<boolean>(false);
  const [confirmResetPrefsModal, setConfirmResetPrefsModal] = useState<boolean>(false);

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

  // Sync state when userProfile updates
  useEffect(() => {
    if (currentUser?.displayName || userProfile?.name) {
      setDisplayNameInput(currentUser?.displayName || userProfile?.name || '');
    }
    if (currentUser?.email || userProfile?.email) {
      setEmailInput(currentUser?.email || userProfile?.email || '');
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
        if (prefs.emailNotifications.smsDispatchAlerts !== undefined) setSmsDispatchAlerts(prefs.emailNotifications.smsDispatchAlerts);
        if (prefs.emailNotifications.pushNotifications !== undefined) setPushNotifications(prefs.emailNotifications.pushNotifications);
      }
      if (prefs.privacySettings) {
        if (prefs.privacySettings.showFullNameOnReviews !== undefined) setShowNameOnReviews(prefs.privacySettings.showFullNameOnReviews);
        if (prefs.privacySettings.allowDirectMessages !== undefined) setAllowDirectMessages(prefs.privacySettings.allowDirectMessages);
        if (prefs.privacySettings.profileVisibility !== undefined) setProfileVisibility(prefs.privacySettings.profileVisibility);
        if (prefs.privacySettings.showXPOnLeaderboard !== undefined) setShowXPOnLeaderboard(prefs.privacySettings.showXPOnLeaderboard);
        if (prefs.privacySettings.hideActivityFromPublic !== undefined) setHideActivityFromPublic(prefs.privacySettings.hideActivityFromPublic);
      }
    }
  }, [currentUser, userProfile]);

  // Pulse stats for selected neighborhood
  const neighborhoodPulse = useMemo(() => {
    return neighborhoodService.calculateNeighborhoodInsights(
      neighborhoodInput,
      rawLocations,
      schedules,
      trucks,
      favoriteCuisines
    );
  }, [neighborhoodInput, rawLocations, schedules, trucks, favoriteCuisines]);

  // Handlers
  const handleToggleDietary = (tagId: string) => {
    setDietaryRestrictions(prev => 
      prev.includes(tagId) ? prev.filter(t => t !== tagId) : [...prev, tagId]
    );
  };

  const handleToggleCuisine = (cuisine: string) => {
    setFavoriteCuisines(prev => 
      prev.includes(cuisine) ? prev.filter(c => c !== cuisine) : [...prev, cuisine]
    );
  };

  const handleSelectAvatarPreset = (preset: typeof AVATAR_PRESETS[0]) => {
    setSelectedAvatarPreset(preset.id);
    setAvatarUrlInput(preset.url);
  };

  const handleAddCustomNeighborhood = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    const name = customName.trim();
    if (!name) {
      setCustomError('Please enter a neighborhood or district name.');
      return;
    }

    const existing = databaseNeighborhoods.find(
      (n) => n.name.toLowerCase().trim() === name.toLowerCase()
    );
    if (existing) {
      setNeighborhoodInput(existing.name);
      setShowAddCustomModal(false);
      setCustomName('');
      setCustomError(null);
      setNotificationMsg({ text: `Switched to existing area: ${existing.name}`, type: 'success' });
      return;
    }

    setIsSavingCustom(true);
    setCustomError(null);
    try {
      const added = await neighborhoodService.addCustomNeighborhood(
        name,
        customCity.trim() || 'Bellevue',
        currentUser?.uid
      );
      setDatabaseNeighborhoods((prev) => [added, ...prev]);
      setNeighborhoodInput(added.name);
      setShowAddCustomModal(false);
      setCustomName('');
      setCustomCity('Bellevue');
      setNotificationMsg({
        text: `Custom neighborhood "${added.name}" added to database and set as primary!`,
        type: 'success'
      });
    } catch (err: any) {
      setCustomError(err?.message || 'Failed to save custom neighborhood.');
    } finally {
      setIsSavingCustom(false);
    }
  };

  // Master Save Function (Persists directly to Firestore & Auth)
  const handleSaveAllSettings = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (!currentUser) return;
    setIsSaving(true);
    setNotificationMsg(null);

    const foodiePrefs: FoodiePreferences = {
      dietaryRestrictions,
      favoriteCuisines,
      neighborhood: neighborhoodInput,
      bio: bioInput.trim(),
      avatarPreset: selectedAvatarPreset || undefined,
      pricePreference: budgetPreference,
      emailNotifications: {
        arrivalAlerts: emailArrivalAlerts,
        cateringUpdates: emailCateringAlerts,
        weeklyScheduleDigest: emailDigest,
        promotionsAndDiscounts: emailPromotions,
        neighborhoodLunchPulse: emailNeighborhoodPulse,
        smsDispatchAlerts: smsDispatchAlerts,
        pushNotifications: pushNotifications
      },
      privacySettings: {
        showFullNameOnReviews: showNameOnReviews,
        allowDirectMessages: allowDirectMessages,
        profileVisibility: profileVisibility,
        showXPOnLeaderboard: showXPOnLeaderboard,
        hideActivityFromPublic: hideActivityFromPublic
      }
    };

    try {
      const chosenPhoto = avatarUrlInput.trim() || undefined;
      await userService.updateFoodieSettings(currentUser.uid, {
        name: displayNameInput.trim() || undefined,
        email: emailInput.trim() || undefined,
        phone: phoneInput.trim() || undefined,
        photoURL: chosenPhoto,
        foodiePreferences: foodiePrefs
      }, currentUser);

      await refreshProfile();
      if (onSettingsSaved) onSettingsSaved();
      setNotificationMsg({ text: 'Account settings and privacy preferences saved to your Firestore profile!', type: 'success' });
    } catch (err: any) {
      setNotificationMsg({ text: err?.message || 'Failed to persist account changes.', type: 'error' });
    } finally {
      setIsSaving(false);
    }
  };

  // Password Reset Email Trigger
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

  // Email Verification Trigger
  const handleSendVerificationEmail = async () => {
    if (!currentUser) return;
    setIsSendingVerification(true);
    try {
      await sendEmailVerification(currentUser);
      setVerificationSent(true);
      setNotificationMsg({ text: `Verification email dispatched to ${currentUser.email}`, type: 'success' });
    } catch (err: any) {
      setNotificationMsg({ text: err?.message || 'Failed to send verification link.', type: 'error' });
    } finally {
      setIsSendingVerification(false);
    }
  };

  // Reset Dietary & Taste Preferences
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
              promotionsAndDiscounts: true,
              neighborhoodLunchPulse: true,
              smsDispatchAlerts: false,
              pushNotifications: true
            },
            privacySettings: {
              showFullNameOnReviews: true,
              allowDirectMessages: true,
              profileVisibility: 'public',
              showXPOnLeaderboard: true,
              hideActivityFromPublic: false
            }
          }
        }, currentUser);
        await refreshProfile();
        setNotificationMsg({ text: 'Taste preferences reset to standard default.', type: 'success' });
      } catch (e) {
        setNotificationMsg({ text: 'Could not reset preferences in Firestore.', type: 'error' });
      }
    }
  };

  return (
    <div className="space-y-3">
      {/* Toast Notification Banner */}
      {notificationMsg && (
        <div className={`px-4 py-2.5 rounded-xl border flex items-center justify-between gap-3 animate-in fade-in ${
          notificationMsg.type === 'success'
            ? 'bg-emerald-50 dark:bg-emerald-950/60 border-emerald-200 dark:border-emerald-800 text-emerald-800 dark:text-emerald-200'
            : 'bg-rose-50 dark:bg-rose-950/60 border-rose-200 dark:border-rose-800 text-rose-800 dark:text-rose-200'
        }`}>
          <div className="flex items-center gap-2 text-xs font-bold">
            {notificationMsg.type === 'success' ? <CheckCircle className="w-4 h-4 shrink-0" /> : <AlertCircle className="w-4 h-4 shrink-0" />}
            <span>{notificationMsg.text}</span>
          </div>
          <button
            onClick={() => setNotificationMsg(null)}
            className="p-1 hover:bg-black/10 rounded-lg text-xs cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Compact Combined Sub-Tab & Save Bar */}
      <div className="bg-white dark:bg-slate-900 rounded-2xl px-3 py-2 border border-stone-200/90 dark:border-slate-800 shadow-2xs flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-1 overflow-x-auto scrollbar-none bg-stone-100 dark:bg-slate-800/80 p-1 rounded-xl">
          <button
            type="button"
            onClick={() => setActiveSubTab('profile')}
            className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer whitespace-nowrap ${
              activeSubTab === 'profile'
                ? 'bg-stone-950 text-white dark:bg-amber-400 dark:text-stone-950 shadow-2xs'
                : 'text-stone-600 dark:text-slate-400 hover:text-stone-950 dark:hover:text-white'
            }`}
          >
            <User className="w-3.5 h-3.5" />
            <span>Profile</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveSubTab('notifications')}
            className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer whitespace-nowrap ${
              activeSubTab === 'notifications'
                ? 'bg-stone-950 text-white dark:bg-amber-400 dark:text-stone-950 shadow-2xs'
                : 'text-stone-600 dark:text-slate-400 hover:text-stone-950 dark:hover:text-white'
            }`}
          >
            <Bell className="w-3.5 h-3.5" />
            <span>Notifications</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveSubTab('taste')}
            className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer whitespace-nowrap ${
              activeSubTab === 'taste'
                ? 'bg-stone-950 text-white dark:bg-amber-400 dark:text-stone-950 shadow-2xs'
                : 'text-stone-600 dark:text-slate-400 hover:text-stone-950 dark:hover:text-white'
            }`}
          >
            <Sparkles className="w-3.5 h-3.5" />
            <span>Dietary &amp; Taste</span>
            {dietaryRestrictions.length > 0 && (
              <span className="px-1.5 py-0.5 rounded-full bg-amber-400/20 text-[10px] font-black">
                {dietaryRestrictions.length}
              </span>
            )}
          </button>

          <button
            type="button"
            onClick={() => setActiveSubTab('privacy')}
            className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer whitespace-nowrap ${
              activeSubTab === 'privacy'
                ? 'bg-stone-950 text-white dark:bg-amber-400 dark:text-stone-950 shadow-2xs'
                : 'text-stone-600 dark:text-slate-400 hover:text-stone-950 dark:hover:text-white'
            }`}
          >
            <ShieldCheck className="w-3.5 h-3.5" />
            <span>Privacy</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveSubTab('security')}
            className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer whitespace-nowrap ${
              activeSubTab === 'security'
                ? 'bg-stone-950 text-white dark:bg-amber-400 dark:text-stone-950 shadow-2xs'
                : 'text-stone-600 dark:text-slate-400 hover:text-stone-950 dark:hover:text-white'
            }`}
          >
            <Lock className="w-3.5 h-3.5" />
            <span>Security</span>
          </button>
        </div>

        <button
          type="button"
          onClick={() => handleSaveAllSettings()}
          disabled={isSaving || !currentUser}
          className="min-h-[38px] inline-flex items-center gap-1.5 px-4 py-1.5 rounded-xl bg-stone-950 hover:bg-stone-800 dark:bg-amber-400 dark:hover:bg-amber-300 text-white dark:text-stone-950 text-xs font-black shadow-2xs transition-all disabled:opacity-50 cursor-pointer ml-auto"
        >
          {isSaving ? (
            <>
              <RefreshCw className="w-3.5 h-3.5 animate-spin" />
              <span>Saving...</span>
            </>
          ) : (
            <>
              <Check className="w-3.5 h-3.5" />
              <span>Save Changes</span>
            </>
          )}
        </button>
      </div>

      {/* ========================================================================= */}
      {/* SUBTAB 1: PERSONAL PROFILE & DISPLAY IDENTITY (SINGLE-SCREEN 2-COL) */}
      {/* ========================================================================= */}
      {activeSubTab === 'profile' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 animate-in fade-in">
          {/* Left Column: Avatar Presets & Custom Picture */}
          <div className="lg:col-span-5 bg-white dark:bg-slate-900 rounded-2xl p-4 sm:p-5 border border-stone-200/90 dark:border-slate-800 shadow-2xs space-y-4">
            <div className="flex items-center gap-3">
              <div className="relative shrink-0">
                {(avatarUrlInput?.trim() || currentUser?.photoURL?.trim()) ? (
                  <img
                    src={(avatarUrlInput?.trim() || currentUser?.photoURL?.trim())!}
                    alt="Foodie Avatar"
                    className="w-14 h-14 rounded-2xl object-cover border border-stone-200 dark:border-slate-700 shadow-xs"
                  />
                ) : (
                  <div className="w-14 h-14 rounded-2xl bg-stone-950 dark:bg-amber-400 flex items-center justify-center text-amber-400 dark:text-stone-950 text-xl font-black shadow-xs">
                    {displayNameInput ? displayNameInput.charAt(0).toUpperCase() : <User className="w-7 h-7" />}
                  </div>
                )}
              </div>
              <div className="min-w-0">
                <h3 className="text-sm font-black text-stone-950 dark:text-white flex items-center gap-1.5">
                  <Camera className="w-4 h-4 text-amber-600 dark:text-amber-400" />
                  <span>Avatar &amp; Photo</span>
                </h3>
                <p className="text-xs text-stone-500 dark:text-slate-400">
                  Pick a quick preset or paste an image URL.
                </p>
              </div>
            </div>

            <div className="grid grid-cols-4 gap-2">
              {AVATAR_PRESETS.map((preset) => {
                const isSelected = selectedAvatarPreset === preset.id || avatarUrlInput === preset.url;
                return (
                  <button
                    key={preset.id}
                    type="button"
                    onClick={() => handleSelectAvatarPreset(preset)}
                    className={`p-2 rounded-xl border transition-all text-center flex flex-col items-center gap-1 cursor-pointer ${
                      isSelected
                        ? 'bg-amber-50 dark:bg-amber-950/50 border-amber-500 ring-1 ring-amber-500/30'
                        : 'bg-stone-50 dark:bg-slate-800/60 border-stone-200 dark:border-slate-700 hover:border-stone-300 dark:hover:border-slate-600'
                    }`}
                  >
                    <img
                      src={preset.url}
                      alt={preset.label}
                      className="w-9 h-9 rounded-lg object-cover bg-stone-200 dark:bg-slate-700"
                      onError={(e) => {
                        e.currentTarget.style.display = 'none';
                      }}
                    />
                    <div className="text-[10px] font-bold text-stone-800 dark:text-slate-200 truncate w-full">
                      {preset.emoji} {preset.label.split(' ')[0]}
                    </div>
                  </button>
                );
              })}
            </div>

            <div className="space-y-1">
              <label className="text-xs font-bold text-stone-700 dark:text-slate-300 flex items-center justify-between">
                <span>Custom Photo URL</span>
                <span className="text-[10px] text-stone-400 font-normal">HTTPS link</span>
              </label>
              <input
                type="url"
                placeholder="https://example.com/photo.jpg"
                value={avatarUrlInput}
                onChange={(e) => {
                  setAvatarUrlInput(e.target.value);
                  setSelectedAvatarPreset('');
                }}
                className="w-full px-3 py-2 bg-stone-50 dark:bg-slate-800 border border-stone-200 dark:border-slate-700 rounded-xl text-xs font-medium focus:bg-white dark:focus:bg-slate-900 focus:outline-none focus:ring-2 focus:ring-amber-500/20 focus:border-amber-500 transition-all text-stone-900 dark:text-white"
              />
            </div>
          </div>

          {/* Right Column: Contact & Personal Identity Details */}
          <div className="lg:col-span-7 bg-white dark:bg-slate-900 rounded-2xl p-4 sm:p-5 border border-stone-200/90 dark:border-slate-800 shadow-2xs space-y-4">
            <h3 className="text-sm font-black text-stone-950 dark:text-white flex items-center gap-2">
              <User className="w-4 h-4 text-amber-600 dark:text-amber-400" />
              <span>Contact &amp; Display Identity</span>
            </h3>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              {/* Display Name */}
              <div className="space-y-1">
                <label className="text-xs font-bold text-stone-700 dark:text-slate-300">
                  Display Name *
                </label>
                <input
                  type="text"
                  required
                  value={displayNameInput}
                  onChange={(e) => setDisplayNameInput(e.target.value)}
                  placeholder="e.g. Alex Rivera"
                  className="w-full px-3 py-2 bg-stone-50 dark:bg-slate-800 border border-stone-200 dark:border-slate-700 rounded-xl text-xs font-medium focus:bg-white dark:focus:bg-slate-900 focus:outline-none focus:ring-2 focus:ring-amber-500/20 focus:border-amber-500 transition-all text-stone-900 dark:text-white"
                />
              </div>

              {/* Email Address */}
              <div className="space-y-1">
                <div className="flex items-center justify-between">
                  <label className="text-xs font-bold text-stone-700 dark:text-slate-300">
                    Email Address
                  </label>
                  {currentUser?.emailVerified ? (
                    <span className="inline-flex items-center gap-1 text-[10px] font-bold text-emerald-600 dark:text-emerald-400">
                      <CheckCircle className="w-3 h-3" /> Verified
                    </span>
                  ) : (
                    <button
                      type="button"
                      onClick={handleSendVerificationEmail}
                      disabled={isSendingVerification || verificationSent}
                      className="text-[10px] font-bold text-amber-600 dark:text-amber-400 hover:underline cursor-pointer"
                    >
                      {isSendingVerification ? 'Sending...' : verificationSent ? 'Sent!' : 'Verify'}
                    </button>
                  )}
                </div>
                <input
                  type="email"
                  value={emailInput}
                  onChange={(e) => setEmailInput(e.target.value)}
                  placeholder="name@example.com"
                  className="w-full px-3 py-2 bg-stone-50 dark:bg-slate-800 border border-stone-200 dark:border-slate-700 rounded-xl text-xs font-medium focus:bg-white dark:focus:bg-slate-900 focus:outline-none focus:ring-2 focus:ring-amber-500/20 focus:border-amber-500 transition-all text-stone-900 dark:text-white"
                />
              </div>

              {/* Phone Number */}
              <div className="space-y-1">
                <label className="text-xs font-bold text-stone-700 dark:text-slate-300">
                  Mobile Phone
                </label>
                <input
                  type="tel"
                  value={phoneInput}
                  onChange={(e) => setPhoneInput(e.target.value)}
                  placeholder="(425) 555-0199"
                  className="w-full px-3 py-2 bg-stone-50 dark:bg-slate-800 border border-stone-200 dark:border-slate-700 rounded-xl text-xs font-medium focus:bg-white dark:focus:bg-slate-900 focus:outline-none focus:ring-2 focus:ring-amber-500/20 focus:border-amber-500 transition-all text-stone-900 dark:text-white"
                />
              </div>

              {/* Primary Dining Neighborhood */}
              <div className="space-y-1">
                <div className="flex items-center justify-between">
                  <label className="text-xs font-bold text-stone-700 dark:text-slate-300">
                    Primary Neighborhood
                  </label>
                  <button
                    type="button"
                    onClick={() => {
                      setCustomError(null);
                      setShowAddCustomModal(true);
                    }}
                    className="text-[10px] font-bold text-amber-700 dark:text-amber-400 hover:underline flex items-center gap-0.5 cursor-pointer"
                  >
                    <Plus className="w-3 h-3" />
                    <span>Custom</span>
                  </button>
                </div>

                <select
                  value={neighborhoodInput}
                  onChange={(e) => {
                    if (e.target.value === '__add_custom__') {
                      setCustomError(null);
                      setShowAddCustomModal(true);
                    } else {
                      setNeighborhoodInput(e.target.value);
                    }
                  }}
                  className="w-full px-3 py-2 bg-stone-50 dark:bg-slate-800 border border-stone-200 dark:border-slate-700 rounded-xl text-xs font-medium focus:bg-white dark:focus:bg-slate-900 focus:outline-none focus:ring-2 focus:ring-amber-500/20 focus:border-amber-500 transition-all text-stone-900 dark:text-white cursor-pointer"
                >
                  <optgroup label="Verified Areas &amp; Locations">
                    {databaseNeighborhoods.map((nh) => (
                      <option key={nh.id || nh.name} value={nh.name}>
                        {nh.name} ({nh.city})
                      </option>
                    ))}
                  </optgroup>
                  <option value="__add_custom__">+ Add Custom Neighborhood...</option>
                </select>
              </div>
            </div>

            {/* Foodie Bio */}
            <div className="space-y-1">
              <label className="text-xs font-bold text-stone-700 dark:text-slate-300">
                Bio (Optional)
              </label>
              <textarea
                rows={2}
                value={bioInput}
                onChange={(e) => setBioInput(e.target.value)}
                placeholder="Tell local food trucks what cuisines you enjoy..."
                className="w-full px-3 py-2 bg-stone-50 dark:bg-slate-800 border border-stone-200 dark:border-slate-700 rounded-xl text-xs font-medium focus:bg-white dark:focus:bg-slate-900 focus:outline-none focus:ring-2 focus:ring-amber-500/20 focus:border-amber-500 transition-all text-stone-900 dark:text-white"
              />
            </div>

            <div className="flex justify-end">
              <button
                type="button"
                onClick={() => handleSaveAllSettings()}
                disabled={isSaving}
                className="min-h-[38px] px-4 py-1.5 rounded-xl bg-stone-950 hover:bg-stone-800 dark:bg-amber-400 dark:hover:bg-amber-300 text-white dark:text-stone-950 font-black text-xs shadow-2xs transition-all flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
              >
                {isSaving ? <RefreshCw className="w-3.5 h-3.5 animate-spin" /> : <Check className="w-3.5 h-3.5" />}
                <span>Save Profile</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* SUBTAB 2: NOTIFICATION PREFERENCES */}
      {/* ========================================================================= */}
      {activeSubTab === 'notifications' && (
        <div className="bg-white dark:bg-slate-900 rounded-3xl p-6 sm:p-8 border border-slate-200 dark:border-slate-800 shadow-xs space-y-6 animate-in fade-in">
          <div>
            <h3 className="text-lg font-black text-slate-900 dark:text-white flex items-center gap-2">
              <Bell className="w-5 h-5 text-indigo-500" />
              <span>Street Food Notification Preferences</span>
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Control when and how you receive alerts about food truck schedules, secret window drops, and catering inquiries.
            </p>
          </div>

          <div className="divide-y divide-slate-100 dark:divide-slate-800 space-y-4">
            {/* Real Browser Push Alerts (Firebase Cloud Messaging — Free) */}
            <div className="pt-4 flex items-start justify-between gap-4">
              <div className="space-y-1 max-w-xl">
                <div className="text-sm font-black text-slate-900 dark:text-white flex items-center gap-2">
                  <span>🔔 Instant Browser &amp; Mobile Push Alerts</span>
                  <span className="text-[10px] px-2 py-0.5 rounded-full bg-indigo-100 dark:bg-indigo-950 text-indigo-700 dark:text-indigo-300 font-bold">Free</span>
                </div>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Receive real-time push alerts on this device when food trucks arrive nearby or send catering quotes.
                </p>
              </div>
              <label className="relative inline-flex items-center cursor-pointer flex-shrink-0 mt-1">
                <input
                  type="checkbox"
                  checked={pushNotifications}
                  onChange={async (e) => {
                    const nextVal = e.target.checked;
                    if (nextVal) {
                      const res = await enableWebPushForCurrentUser();
                      if (res.success) {
                        setPushNotifications(true);
                        setNotificationMsg({ text: 'Browser Push Notifications enabled on this device!', type: 'success' });
                      } else {
                        setPushNotifications(false);
                        setNotificationMsg({ text: res.error || 'Could not enable browser push alerts.', type: 'error' });
                      }
                    } else {
                      await disableWebPushForCurrentUser();
                      setPushNotifications(false);
                      setNotificationMsg({ text: 'Browser Push Notifications disabled on this device.', type: 'success' });
                    }
                  }}
                  className="sr-only peer"
                />
                <div className="w-11 h-6 bg-slate-200 peer-focus:outline-none rounded-full peer dark:bg-slate-700 peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-slate-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all dark:border-slate-600 peer-checked:bg-indigo-600"></div>
              </label>
            </div>

            {/* Arrival Alerts */}
            <div className="pt-4 flex items-start justify-between gap-4">
              <div className="space-y-1 max-w-xl">
                <div className="text-sm font-black text-slate-900 dark:text-white flex items-center gap-2">
                  <span>🚚 Food Truck Arrival Alerts</span>
                  <span className="text-[10px] px-2 py-0.5 rounded-full bg-emerald-100 dark:bg-emerald-950 text-emerald-700 dark:text-emerald-300 font-bold">Recommended</span>
                </div>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Instant notification when any of your favorite food trucks arrive or park in {neighborhoodInput}.
                </p>
              </div>
              <label className="relative inline-flex items-center cursor-pointer flex-shrink-0 mt-1">
                <input
                  type="checkbox"
                  checked={emailArrivalAlerts}
                  onChange={(e) => setEmailArrivalAlerts(e.target.checked)}
                  className="sr-only peer"
                />
                <div className="w-11 h-6 bg-slate-200 peer-focus:outline-none rounded-full peer dark:bg-slate-700 peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-slate-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all dark:border-slate-600 peer-checked:bg-indigo-600"></div>
              </label>
            </div>

            {/* Catering RFP Updates */}
            <div className="pt-4 flex items-start justify-between gap-4">
              <div className="space-y-1 max-w-xl">
                <div className="text-sm font-black text-slate-900 dark:text-white">
                  📋 Catering Quotes & Inquiries
                </div>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Real-time status notifications when a food truck operator responds to your catering RFP or sends a custom menu proposal.
                </p>
              </div>
              <label className="relative inline-flex items-center cursor-pointer flex-shrink-0 mt-1">
                <input
                  type="checkbox"
                  checked={emailCateringAlerts}
                  onChange={(e) => setEmailCateringAlerts(e.target.checked)}
                  className="sr-only peer"
                />
                <div className="w-11 h-6 bg-slate-200 peer-focus:outline-none rounded-full peer dark:bg-slate-700 peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-slate-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all dark:border-slate-600 peer-checked:bg-indigo-600"></div>
              </label>
            </div>

            {/* Weekly Schedule Digest */}
            <div className="pt-4 flex items-start justify-between gap-4">
              <div className="space-y-1 max-w-xl">
                <div className="text-sm font-black text-slate-900 dark:text-white">
                  📅 Weekly Bellevue Street Food Guide
                </div>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Delivered every Monday morning with the full week's truck rotations, plaza lineups, and new food truck arrivals.
                </p>
              </div>
              <label className="relative inline-flex items-center cursor-pointer flex-shrink-0 mt-1">
                <input
                  type="checkbox"
                  checked={emailDigest}
                  onChange={(e) => setEmailDigest(e.target.checked)}
                  className="sr-only peer"
                />
                <div className="w-11 h-6 bg-slate-200 peer-focus:outline-none rounded-full peer dark:bg-slate-700 peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-slate-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all dark:border-slate-600 peer-checked:bg-indigo-600"></div>
              </label>
            </div>

            {/* Secret Vouchers & Discounts */}
            <div className="pt-4 flex items-start justify-between gap-4">
              <div className="space-y-1 max-w-xl">
                <div className="text-sm font-black text-slate-900 dark:text-white">
                  🏷️ Secret Window Drops & Exclusive Vouchers
                </div>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Member-only promo codes, loyalty double-point days, and flash discounts from participating trucks.
                </p>
              </div>
              <label className="relative inline-flex items-center cursor-pointer flex-shrink-0 mt-1">
                <input
                  type="checkbox"
                  checked={emailPromotions}
                  onChange={(e) => setEmailPromotions(e.target.checked)}
                  className="sr-only peer"
                />
                <div className="w-11 h-6 bg-slate-200 peer-focus:outline-none rounded-full peer dark:bg-slate-700 peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-slate-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all dark:border-slate-600 peer-checked:bg-indigo-600"></div>
              </label>
            </div>

            {/* Neighborhood Lunch Pulse */}
            <div className="pt-4 flex items-start justify-between gap-4">
              <div className="space-y-1 max-w-xl">
                <div className="text-sm font-black text-slate-900 dark:text-white">
                  🍲 Neighborhood Lunch Pulse (11 AM Daily)
                </div>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  A concise daily lunch lineup briefing for {neighborhoodInput} matching your favorite cuisines.
                </p>
              </div>
              <label className="relative inline-flex items-center cursor-pointer flex-shrink-0 mt-1">
                <input
                  type="checkbox"
                  checked={emailNeighborhoodPulse}
                  onChange={(e) => setEmailNeighborhoodPulse(e.target.checked)}
                  className="sr-only peer"
                />
                <div className="w-11 h-6 bg-slate-200 peer-focus:outline-none rounded-full peer dark:bg-slate-700 peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-slate-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all dark:border-slate-600 peer-checked:bg-indigo-600"></div>
              </label>
            </div>

            {/* SMS Dispatch Alerts */}
            <div className="pt-4 flex items-start justify-between gap-4">
              <div className="space-y-1 max-w-xl">
                <div className="text-sm font-black text-slate-900 dark:text-white flex items-center gap-2">
                  <Smartphone className="w-4 h-4 text-indigo-500" />
                  <span>SMS Mobile Dispatch Alerts</span>
                </div>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Receive SMS text message reminders 30 minutes before your favorite trucks begin lunch service.
                </p>
              </div>
              <label className="relative inline-flex items-center cursor-pointer flex-shrink-0 mt-1">
                <input
                  type="checkbox"
                  checked={smsDispatchAlerts}
                  onChange={(e) => setSmsDispatchAlerts(e.target.checked)}
                  className="sr-only peer"
                />
                <div className="w-11 h-6 bg-slate-200 peer-focus:outline-none rounded-full peer dark:bg-slate-700 peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-slate-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all dark:border-slate-600 peer-checked:bg-indigo-600"></div>
              </label>
            </div>
          </div>

          <div className="pt-4 flex justify-end border-t border-slate-100 dark:border-slate-800">
            <button
              type="button"
              onClick={() => handleSaveAllSettings()}
              disabled={isSaving}
              className="px-5 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white font-bold text-xs shadow-md transition-all flex items-center gap-2 cursor-pointer disabled:opacity-50"
            >
              {isSaving ? <RefreshCw className="w-4 h-4 animate-spin" /> : <Check className="w-4 h-4" />}
              <span>Save Notification Preferences</span>
            </button>
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* SUBTAB 3: PROFILE PRIVACY & VISIBILITY */}
      {/* ========================================================================= */}
      {activeSubTab === 'privacy' && (
        <div className="bg-white dark:bg-slate-900 rounded-3xl p-6 sm:p-8 border border-slate-200 dark:border-slate-800 shadow-xs space-y-6 animate-in fade-in">
          <div>
            <h3 className="text-lg font-black text-slate-900 dark:text-white flex items-center gap-2">
              <ShieldCheck className="w-5 h-5 text-indigo-500" />
              <span>Profile Privacy & Community Visibility</span>
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Manage how your identity, window reviews, and foodie achievements are displayed to the public and food truck operators.
            </p>
          </div>

          <div className="divide-y divide-slate-100 dark:divide-slate-800 space-y-4">
            {/* Profile Visibility */}
            <div className="pt-4 flex items-start justify-between gap-4">
              <div className="space-y-1 max-w-xl">
                <div className="text-sm font-black text-slate-900 dark:text-white flex items-center gap-2">
                  <Globe className="w-4 h-4 text-indigo-500" />
                  <span>Public Foodie Explorer Profile</span>
                </div>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Allow other diners to see your curated favorite food truck collection and public foodie bio.
                </p>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setProfileVisibility('public')}
                  className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all cursor-pointer ${
                    profileVisibility === 'public'
                      ? 'bg-indigo-600 text-white shadow-xs'
                      : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400'
                  }`}
                >
                  Public
                </button>
                <button
                  type="button"
                  onClick={() => setProfileVisibility('private')}
                  className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all cursor-pointer ${
                    profileVisibility === 'private'
                      ? 'bg-indigo-600 text-white shadow-xs'
                      : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400'
                  }`}
                >
                  Private
                </button>
              </div>
            </div>

            {/* Display Name on Reviews */}
            <div className="pt-4 flex items-start justify-between gap-4">
              <div className="space-y-1 max-w-xl">
                <div className="text-sm font-black text-slate-900 dark:text-white">
                  Show Full Name on Window Reviews
                </div>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  When enabled, your public reviews display "{displayNameInput || 'Alex R.'}". If disabled, reviews display anonymously as "Bellevue Foodie".
                </p>
              </div>
              <label className="relative inline-flex items-center cursor-pointer flex-shrink-0 mt-1">
                <input
                  type="checkbox"
                  checked={showNameOnReviews}
                  onChange={(e) => setShowNameOnReviews(e.target.checked)}
                  className="sr-only peer"
                />
                <div className="w-11 h-6 bg-slate-200 peer-focus:outline-none rounded-full peer dark:bg-slate-700 peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-slate-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all dark:border-slate-600 peer-checked:bg-indigo-600"></div>
              </label>
            </div>

            {/* Direct Messages from Operators */}
            <div className="pt-4 flex items-start justify-between gap-4">
              <div className="space-y-1 max-w-xl">
                <div className="text-sm font-black text-slate-900 dark:text-white">
                  Direct Messages from Food Truck Operators
                </div>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Allow food trucks you've reviewed or requested catering quotes from to send direct message updates.
                </p>
              </div>
              <label className="relative inline-flex items-center cursor-pointer flex-shrink-0 mt-1">
                <input
                  type="checkbox"
                  checked={allowDirectMessages}
                  onChange={(e) => setAllowDirectMessages(e.target.checked)}
                  className="sr-only peer"
                />
                <div className="w-11 h-6 bg-slate-200 peer-focus:outline-none rounded-full peer dark:bg-slate-700 peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-slate-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all dark:border-slate-600 peer-checked:bg-indigo-600"></div>
              </label>
            </div>

            {/* Leaderboard XP Visibility */}
            <div className="pt-4 flex items-start justify-between gap-4">
              <div className="space-y-1 max-w-xl">
                <div className="text-sm font-black text-slate-900 dark:text-white flex items-center gap-2">
                  <Trophy className="w-4 h-4 text-amber-500" />
                  <span>Display on Community XP Leaderboard</span>
                </div>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Show your foodie level and badge achievements on the Bellevue Foodie leaderboard.
                </p>
              </div>
              <label className="relative inline-flex items-center cursor-pointer flex-shrink-0 mt-1">
                <input
                  type="checkbox"
                  checked={showXPOnLeaderboard}
                  onChange={(e) => setShowXPOnLeaderboard(e.target.checked)}
                  className="sr-only peer"
                />
                <div className="w-11 h-6 bg-slate-200 peer-focus:outline-none rounded-full peer dark:bg-slate-700 peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-slate-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all dark:border-slate-600 peer-checked:bg-indigo-600"></div>
              </label>
            </div>
          </div>

          <div className="pt-4 flex justify-end border-t border-slate-100 dark:border-slate-800">
            <button
              type="button"
              onClick={() => handleSaveAllSettings()}
              disabled={isSaving}
              className="px-5 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white font-bold text-xs shadow-md transition-all flex items-center gap-2 cursor-pointer disabled:opacity-50"
            >
              {isSaving ? <RefreshCw className="w-4 h-4 animate-spin" /> : <Check className="w-4 h-4" />}
              <span>Save Privacy Settings</span>
            </button>
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* SUBTAB 4: TASTE & DIETARY PROFILE */}
      {/* ========================================================================= */}
      {activeSubTab === 'taste' && (
        <div className="space-y-6 animate-in fade-in">
          {/* Dietary Requirements Multi-Select */}
          <div className="bg-white dark:bg-slate-900 rounded-3xl p-6 sm:p-8 border border-slate-200 dark:border-slate-800 shadow-xs space-y-6">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="text-lg font-black text-slate-900 dark:text-white flex items-center gap-2">
                  <Sparkles className="w-5 h-5 text-indigo-500" />
                  <span>Dietary Accommodations & Allergens</span>
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Select your dietary needs so menus automatically highlight safe dishes.
                </p>
              </div>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
              {ALL_DIETARY_OPTIONS.map((item) => {
                const isSelected = dietaryRestrictions.includes(item.id);
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => handleToggleDietary(item.id)}
                    className={`p-3.5 rounded-2xl border text-left flex items-center gap-3 transition-all cursor-pointer ${
                      isSelected
                        ? 'bg-indigo-50 dark:bg-indigo-950/60 border-indigo-500 text-indigo-900 dark:text-indigo-200 font-bold shadow-xs'
                        : 'bg-slate-50 dark:bg-slate-800/60 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:border-slate-300'
                    }`}
                  >
                    <span className="text-xl">{item.icon}</span>
                    <div className="text-xs font-bold leading-tight">{item.label}</div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Favorite Cuisines */}
          <div className="bg-white dark:bg-slate-900 rounded-3xl p-6 sm:p-8 border border-slate-200 dark:border-slate-800 shadow-xs space-y-6">
            <div>
              <h3 className="text-lg font-black text-slate-900 dark:text-white">
                Favorite Street Food Cuisines
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Powers your personal Live Match compatibility score when trucks park in {neighborhoodInput}.
              </p>
            </div>

            <div className="flex flex-wrap gap-2.5">
              {ALL_CUISINE_PREFERENCES.map((cuisine) => {
                const isSelected = favoriteCuisines.includes(cuisine);
                return (
                  <button
                    key={cuisine}
                    type="button"
                    onClick={() => handleToggleCuisine(cuisine)}
                    className={`px-4 py-2 rounded-xl text-xs font-bold border transition-all cursor-pointer ${
                      isSelected
                        ? 'bg-indigo-600 text-white border-indigo-600 shadow-xs'
                        : 'bg-slate-50 dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:border-slate-300'
                    }`}
                  >
                    {isSelected ? '✓ ' : '+ '} {cuisine}
                  </button>
                );
              })}
            </div>

            <div className="pt-4 flex items-center justify-between border-t border-slate-100 dark:border-slate-800">
              <button
                type="button"
                onClick={() => setConfirmResetPrefsModal(true)}
                className="text-xs font-bold text-rose-600 hover:underline cursor-pointer"
              >
                Reset Taste Preferences
              </button>

              <button
                type="button"
                onClick={() => handleSaveAllSettings()}
                disabled={isSaving}
                className="px-5 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white font-bold text-xs shadow-md transition-all flex items-center gap-2 cursor-pointer disabled:opacity-50"
              >
                {isSaving ? <RefreshCw className="w-4 h-4 animate-spin" /> : <Check className="w-4 h-4" />}
                <span>Save Taste Profile</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* SUBTAB 5: SECURITY & LINKED AUTH */}
      {/* ========================================================================= */}
      {activeSubTab === 'security' && (
        <div className="bg-white dark:bg-slate-900 rounded-3xl p-6 sm:p-8 border border-slate-200 dark:border-slate-800 shadow-xs space-y-6 animate-in fade-in">
          <div>
            <h3 className="text-lg font-black text-slate-900 dark:text-white flex items-center gap-2">
              <Lock className="w-5 h-5 text-indigo-500" />
              <span>Authentication & Security Credentials</span>
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Manage your linked sign-in providers, password resets, and session controls.
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            {/* Linked Authentication Methods */}
            <div className="p-5 bg-slate-50 dark:bg-slate-800/40 rounded-2xl border border-slate-100 dark:border-slate-800 space-y-3">
              <div className="text-xs font-black uppercase tracking-wider text-slate-400">
                Connected Sign-In Provider
              </div>
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 flex items-center justify-center font-bold text-slate-700 dark:text-slate-200">
                  {currentUser?.providerData?.[0]?.providerId === 'google.com' ? 'G' : 
                   currentUser?.providerData?.[0]?.providerId === 'apple.com' ? '' : '✉️'}
                </div>
                <div>
                  <div className="text-sm font-black text-slate-900 dark:text-white">
                    {currentUser?.providerData?.[0]?.providerId === 'google.com' ? 'Google OAuth' : 
                     currentUser?.providerData?.[0]?.providerId === 'apple.com' ? 'Apple ID' : 'Email & Password'}
                  </div>
                  <div className="text-xs text-slate-400">
                    {currentUser?.email}
                  </div>
                </div>
              </div>
            </div>

            {/* Password Reset Dispatch */}
            <div className="p-5 bg-slate-50 dark:bg-slate-800/40 rounded-2xl border border-slate-100 dark:border-slate-800 space-y-3">
              <div className="text-xs font-black uppercase tracking-wider text-slate-400">
                Password Management
              </div>
              <div className="text-xs text-slate-500 dark:text-slate-400">
                Need to change or reset your account password? We will send a secure reset link.
              </div>
              <button
                type="button"
                onClick={handleSendPasswordReset}
                disabled={isSendingReset || passwordResetSent}
                className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-white dark:bg-slate-800 text-slate-900 dark:text-white text-xs font-bold border border-slate-200 dark:border-slate-700 hover:border-indigo-400 transition-all cursor-pointer disabled:opacity-50"
              >
                <KeyRound className="w-3.5 h-3.5 text-indigo-500" />
                <span>{isSendingReset ? 'Sending...' : passwordResetSent ? 'Reset Email Sent!' : 'Send Password Reset Link'}</span>
              </button>
            </div>
          </div>

          <div className="pt-4 flex items-center justify-between border-t border-slate-100 dark:border-slate-800">
            <div className="text-xs text-slate-400">
              User UID: <code className="text-[11px] bg-slate-100 dark:bg-slate-800 px-2 py-0.5 rounded">{currentUser?.uid}</code>
            </div>

            <button
              type="button"
              onClick={() => setConfirmSignOutModal(true)}
              className="px-4 py-2 rounded-xl bg-rose-50 dark:bg-rose-950/60 text-rose-600 dark:text-rose-400 font-bold text-xs border border-rose-200 dark:border-rose-900 hover:bg-rose-100 transition-colors cursor-pointer flex items-center gap-1.5"
            >
              <LogOut className="w-3.5 h-3.5" />
              <span>Sign Out of Foodie Hub</span>
            </button>
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* MODAL 1: ADD CUSTOM NEIGHBORHOOD */}
      {/* ========================================================================= */}
      {showAddCustomModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs animate-in fade-in">
          <div className="bg-white dark:bg-slate-900 rounded-3xl max-w-lg w-full p-6 sm:p-8 border border-slate-200 dark:border-slate-800 shadow-2xl relative space-y-6">
            <button
              onClick={() => {
                setShowAddCustomModal(false);
                setCustomError(null);
              }}
              className="absolute top-4 right-4 p-2 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 rounded-xl hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>

            <div className="flex items-center gap-3">
              <div className="w-12 h-12 rounded-2xl bg-indigo-50 dark:bg-indigo-950/60 text-indigo-600 dark:text-indigo-400 flex items-center justify-center">
                <Plus className="w-6 h-6" />
              </div>
              <div>
                <h3 className="text-xl font-black text-slate-900 dark:text-white">
                  Add Custom Neighborhood
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Add any district, corporate plaza, or residential zone to the database.
                </p>
              </div>
            </div>

            {customError && (
              <div className="p-3 bg-rose-50 dark:bg-rose-950/60 border border-rose-200 dark:border-rose-800 rounded-xl text-rose-700 dark:text-rose-300 text-xs font-bold flex items-center gap-2">
                <AlertCircle className="w-4 h-4 flex-shrink-0" />
                <span>{customError}</span>
              </div>
            )}

            <form onSubmit={handleAddCustomNeighborhood} className="space-y-4">
              <div className="space-y-1.5">
                <label className="text-xs font-bold text-slate-700 dark:text-slate-300">
                  Neighborhood or District Name *
                </label>
                <input
                  type="text"
                  required
                  placeholder="e.g. Eastgate Tech Center"
                  value={customName}
                  onChange={(e) => setCustomName(e.target.value)}
                  className="w-full px-4 py-2.5 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-xs sm:text-sm font-medium focus:bg-white dark:focus:bg-slate-900 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 transition-all text-slate-900 dark:text-white"
                />
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-bold text-slate-700 dark:text-slate-300">
                  City / Region
                </label>
                <input
                  type="text"
                  placeholder="Bellevue"
                  value={customCity}
                  onChange={(e) => setCustomCity(e.target.value)}
                  className="w-full px-4 py-2.5 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-xs sm:text-sm font-medium focus:bg-white dark:focus:bg-slate-900 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 transition-all text-slate-900 dark:text-white"
                />
              </div>

              <div className="flex items-center gap-3 pt-3 border-t border-slate-100 dark:border-slate-800">
                <button
                  type="button"
                  onClick={() => setShowAddCustomModal(false)}
                  className="flex-1 py-3 px-4 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 font-bold text-xs hover:bg-slate-200 transition-colors cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSavingCustom || !customName.trim()}
                  className="flex-1 py-3 px-4 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white font-bold text-xs shadow-md transition-all flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
                >
                  {isSavingCustom ? (
                    <>
                      <RefreshCw className="w-4 h-4 animate-spin" />
                      <span>Saving...</span>
                    </>
                  ) : (
                    <>
                      <Check className="w-4 h-4" />
                      <span>Add & Set Primary</span>
                    </>
                  )}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* MODAL 2: CONFIRM SIGN OUT */}
      {/* ========================================================================= */}
      {confirmSignOutModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs animate-in fade-in">
          <div className="bg-white dark:bg-slate-900 rounded-3xl max-w-sm w-full p-6 sm:p-8 border border-slate-200 dark:border-slate-800 shadow-2xl relative space-y-4 text-center">
            <div className="w-12 h-12 rounded-2xl bg-rose-50 dark:bg-rose-950/60 text-rose-600 dark:text-rose-400 mx-auto flex items-center justify-center">
              <LogOut className="w-6 h-6" />
            </div>
            <div>
              <h3 className="text-lg font-black text-slate-900 dark:text-white">
                Sign Out Confirmation
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                Are you sure you want to sign out of your Bellevue Foodie account?
              </p>
            </div>
            <div className="flex items-center gap-3 pt-2">
              <button
                type="button"
                onClick={() => setConfirmSignOutModal(false)}
                className="flex-1 py-2.5 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 font-bold text-xs cursor-pointer"
              >
                Stay Logged In
              </button>
              <button
                type="button"
                onClick={() => {
                  setConfirmSignOutModal(false);
                  logout();
                }}
                className="flex-1 py-2.5 rounded-xl bg-rose-600 hover:bg-rose-500 text-white font-bold text-xs shadow-md cursor-pointer"
              >
                Sign Out
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* MODAL 3: CONFIRM RESET PREFERENCES */}
      {/* ========================================================================= */}
      {confirmResetPrefsModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs animate-in fade-in">
          <div className="bg-white dark:bg-slate-900 rounded-3xl max-w-sm w-full p-6 sm:p-8 border border-slate-200 dark:border-slate-800 shadow-2xl relative space-y-4 text-center">
            <div className="w-12 h-12 rounded-2xl bg-amber-50 dark:bg-amber-950/60 text-amber-600 dark:text-amber-400 mx-auto flex items-center justify-center">
              <Sparkles className="w-6 h-6" />
            </div>
            <div>
              <h3 className="text-lg font-black text-slate-900 dark:text-white">
                Reset Taste Profile?
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                This will clear all dietary restrictions and selected favorite cuisines back to default.
              </p>
            </div>
            <div className="flex items-center gap-3 pt-2">
              <button
                type="button"
                onClick={() => setConfirmResetPrefsModal(false)}
                className="flex-1 py-2.5 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 font-bold text-xs cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleResetPreferences}
                className="flex-1 py-2.5 rounded-xl bg-amber-600 hover:bg-amber-500 text-white font-bold text-xs shadow-md cursor-pointer"
              >
                Reset
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
