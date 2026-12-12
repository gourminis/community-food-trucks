import { useState, useEffect } from 'react';
import { doc, getDoc, setDoc, onSnapshot, serverTimestamp } from 'firebase/firestore';
import { db, auth } from '../firebase';

export interface FoodiePortalFeatureConfig {
  // Beta / Highlighted Features specifically requested
  classifiedsPortalTabEnabled: boolean;
  classifiedsTopNavLinkEnabled: boolean;
  tradingCardsPortalTabEnabled: boolean;
  tradingCardsTruckCheckInEnabled: boolean;

  // Core Foodie Portal Tabs & Widgets
  favoritesTabEnabled: boolean;
  messengerTabEnabled: boolean;
  cateringTabEnabled: boolean;
  reviewsTabEnabled: boolean;
  loyaltyTabEnabled: boolean;
  accountSettingsTabEnabled: boolean;
  alertsPerksTabEnabled: boolean;
  neighborhoodPulseEnabled: boolean;

  // Super Admin Beta Testing Controls
  superAdminBypassDisabledFeatures: boolean;
  showBetaAnnouncementBanner: boolean;
  betaAnnouncementText: string;

  updatedAt?: string;
  updatedBy?: string;
}

export const DEFAULT_FOODIE_PORTAL_CONFIG: FoodiePortalFeatureConfig = {
  classifiedsPortalTabEnabled: false,
  classifiedsTopNavLinkEnabled: false,
  tradingCardsPortalTabEnabled: true,
  tradingCardsTruckCheckInEnabled: true,

  favoritesTabEnabled: true,
  messengerTabEnabled: true,
  cateringTabEnabled: true,
  reviewsTabEnabled: true,
  loyaltyTabEnabled: true,
  accountSettingsTabEnabled: true,
  alertsPerksTabEnabled: true,
  neighborhoodPulseEnabled: true,

  superAdminBypassDisabledFeatures: false,
  showBetaAnnouncementBanner: false,
  betaAnnouncementText: 'Welcome to the Community Food Trucks Hub! New features are rolling out weekly.',
};

const SETTINGS_COLLECTION = 'platformSettings';
// Must match firestore.rules public allowlist: settingId in ['foodie_portal', 'fast_shift_presets', 'general', 'public_portal']
const FOODIE_PORTAL_DOC = 'foodie_portal';
const LEGACY_FOODIE_PORTAL_DOC = 'foodiePortalFeatures';
const LOCAL_STORAGE_KEY = 'cft_foodie_portal_features_v2';
const LEGACY_LOCAL_STORAGE_KEY = 'bellevue_foodie_portal_features_v1';
const CUSTOM_EVENT_NAME = 'foodie-portal-settings-updated';

class FoodiePortalSettingsService {
  getCachedConfig(): FoodiePortalFeatureConfig {
    try {
      if (typeof localStorage !== 'undefined') {
        localStorage.removeItem(LEGACY_LOCAL_STORAGE_KEY);
        const raw = localStorage.getItem(LOCAL_STORAGE_KEY);
        if (raw) {
          const parsed = JSON.parse(raw);
          return { ...DEFAULT_FOODIE_PORTAL_CONFIG, ...parsed };
        }
      }
    } catch (err) {
      // ignore localStorage read errors
    }
    return DEFAULT_FOODIE_PORTAL_CONFIG;
  }

  private setCachedConfig(config: FoodiePortalFeatureConfig) {
    try {
      localStorage.setItem(LOCAL_STORAGE_KEY, JSON.stringify(config));
      if (typeof window !== 'undefined') {
        window.dispatchEvent(new CustomEvent(CUSTOM_EVENT_NAME, { detail: config }));
      }
    } catch (err) {
      // ignore localStorage write errors
    }
  }

  async getConfig(): Promise<FoodiePortalFeatureConfig> {
    try {
      const docRef = doc(db, SETTINGS_COLLECTION, FOODIE_PORTAL_DOC);
      const snap = await getDoc(docRef);
      if (snap.exists()) {
        const data = snap.data() as Partial<FoodiePortalFeatureConfig>;
        const merged: FoodiePortalFeatureConfig = {
          ...DEFAULT_FOODIE_PORTAL_CONFIG,
          ...data,
        };
        this.setCachedConfig(merged);
        return merged;
      }
    } catch (err) {
      console.warn('[FoodiePortalSettingsService] Falling back to cached config:', err);
    }
    return this.getCachedConfig();
  }

  async updateConfig(
    updates: Partial<FoodiePortalFeatureConfig>,
    updatedByEmail?: string
  ): Promise<FoodiePortalFeatureConfig> {
    const current = this.getCachedConfig();
    const nextConfig: FoodiePortalFeatureConfig = {
      ...current,
      ...updates,
      updatedAt: new Date().toISOString(),
      ...(updatedByEmail ? { updatedBy: updatedByEmail } : {}),
    };

    this.setCachedConfig(nextConfig);

    try {
      const docRef = doc(db, SETTINGS_COLLECTION, FOODIE_PORTAL_DOC);
      await setDoc(
        docRef,
        {
          ...nextConfig,
          serverUpdatedAt: serverTimestamp(),
        },
        { merge: true }
      );

      // Keep Navigation CMS main_nav in sync if classifiedsTopNavLinkEnabled was toggled
      if (typeof updates.classifiedsTopNavLinkEnabled === 'boolean') {
        try {
          const navRef = doc(db, 'navigation_config', 'main_nav');
          const navSnap = await getDoc(navRef);
          if (navSnap.exists()) {
            const navData = navSnap.data();
            if (Array.isArray(navData?.navItems)) {
              const hasItem = navData.navItems.some(
                (i: any) => i.id === 'classifieds' || i.href === '/classifieds'
              );
              const updatedNavItems = hasItem
                ? navData.navItems.map((i: any) =>
                    i.id === 'classifieds' || i.href === '/classifieds'
                      ? { ...i, visible: updates.classifiedsTopNavLinkEnabled }
                      : i
                  )
                : [
                    ...navData.navItems,
                    {
                      id: 'classifieds',
                      href: '/classifieds',
                      label: 'Classifieds',
                      shortLabel: 'Classifieds',
                      icon: 'Tag',
                      visible: updates.classifiedsTopNavLinkEnabled,
                    },
                  ];
              await setDoc(
                navRef,
                { navItems: updatedNavItems, updatedAt: serverTimestamp() },
                { merge: true }
              );
            }
          }
        } catch {
          // ignore secondary nav sync errors
        }
      }
    } catch (err) {
      console.error('[FoodiePortalSettingsService] Failed to persist config to Firestore:', err);
      throw err;
    }

    return nextConfig;
  }

  subscribeToConfig(callback: (config: FoodiePortalFeatureConfig) => void): () => void {
    // Immediately emit cached state for zero-flicker rendering
    callback(this.getCachedConfig());

    const handleLocalUpdate = (e: Event) => {
      const customEvent = e as CustomEvent<FoodiePortalFeatureConfig>;
      if (customEvent.detail) {
        callback({ ...DEFAULT_FOODIE_PORTAL_CONFIG, ...customEvent.detail });
      }
    };

    if (typeof window !== 'undefined') {
      window.addEventListener(CUSTOM_EVENT_NAME, handleLocalUpdate);
    }

    const docRef = doc(db, SETTINGS_COLLECTION, FOODIE_PORTAL_DOC);
    const unsubFirestore = onSnapshot(
      docRef,
      (snap) => {
        if (snap.exists()) {
          const data = snap.data() as Partial<FoodiePortalFeatureConfig>;
          const merged: FoodiePortalFeatureConfig = {
            ...DEFAULT_FOODIE_PORTAL_CONFIG,
            ...data,
          };
          try {
            localStorage.setItem(LOCAL_STORAGE_KEY, JSON.stringify(merged));
          } catch {
            // ignore
          }
          callback(merged);
        } else if (auth.currentUser) {
          // One-time migration from legacy 'foodiePortalFeatures' doc (if Super Admin previously saved there)
          getDoc(doc(db, SETTINGS_COLLECTION, LEGACY_FOODIE_PORTAL_DOC))
            .then((legacySnap) => {
              if (legacySnap.exists()) {
                const legacyData = legacySnap.data() as Partial<FoodiePortalFeatureConfig>;
                const migrated: FoodiePortalFeatureConfig = {
                  ...DEFAULT_FOODIE_PORTAL_CONFIG,
                  ...legacyData,
                };
                this.setCachedConfig(migrated);
                callback(migrated);
                setDoc(docRef, { ...migrated, serverUpdatedAt: serverTimestamp() }, { merge: true }).catch(() => {});
              }
            })
            .catch(() => {});
        }
      },
      (err) => {
        console.warn('[FoodiePortalSettingsService] Snapshot listener fallback:', err);
      }
    );

    return () => {
      if (typeof window !== 'undefined') {
        window.removeEventListener(CUSTOM_EVENT_NAME, handleLocalUpdate);
      }
      unsubFirestore();
    };
  }
}

export const foodiePortalSettingsService = new FoodiePortalSettingsService();

export function useFoodiePortalSettings() {
  const [config, setConfig] = useState<FoodiePortalFeatureConfig>(() =>
    foodiePortalSettingsService.getCachedConfig()
  );
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    const unsub = foodiePortalSettingsService.subscribeToConfig((newConfig) => {
      setConfig(newConfig);
    });
    return () => unsub();
  }, []);

  const updateSettings = async (
    updates: Partial<FoodiePortalFeatureConfig>,
    updatedByEmail?: string
  ) => {
    setSaving(true);
    try {
      const updated = await foodiePortalSettingsService.updateConfig(updates, updatedByEmail);
      setConfig(updated);
      return updated;
    } finally {
      setSaving(false);
    }
  };

  return {
    config,
    saving,
    updateSettings,
  };
}
