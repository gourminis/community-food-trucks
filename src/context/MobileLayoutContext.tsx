import React, { createContext, useContext, useState, useEffect, useCallback } from 'react';
import {
  MobileSiteConfig,
  MobilePageKey,
  MobileBlockConfig,
  MobileDevicePresetId,
  MOBILE_DEVICE_SPECS,
  DEFAULT_MOBILE_SITE_CONFIG,
  MOBILE_TEMPLATE_PRESETS,
  mobileBuilderService,
} from '../services/mobileBuilderService';
import { useAuth } from '../firebase';

interface MobileLayoutContextType {
  config: MobileSiteConfig;
  activeDeviceId: MobileDevicePresetId;
  setActiveDeviceId: (id: MobileDevicePresetId) => void;
  showThumbZoneOverlay: boolean;
  setShowThumbZoneOverlay: (val: boolean) => void;
  showTouchTargetInspector: boolean;
  setShowTouchTargetInspector: (val: boolean) => void;
  isSimulatingInBuilder: boolean;
  selectedBlockId: string | null;
  setSelectedBlockId: (id: string | null) => void;
  updateConfigLive: (updater: (prev: MobileSiteConfig) => MobileSiteConfig) => void;
  reorderPageBlocks: (page: MobilePageKey, fromIndex: number, toIndex: number) => void;
  updateBlock: (page: MobilePageKey, blockId: string, patch: Partial<MobileBlockConfig>) => void;
  applyTemplatePreset: (presetId: MobileSiteConfig['activePresetId']) => void;
  toggleMobileTheme: (enabled: boolean) => Promise<void>;
  saveToFirestore: () => Promise<void>;
  resetToDefault: () => Promise<void>;
  isSaving: boolean;
  lastSavedAt: string | null;
  stickyBudgetPercent: number;
}

const MobileLayoutContext = createContext<MobileLayoutContextType | null>(null);

export const MobileLayoutProvider: React.FC<{
  children: React.ReactNode;
  isSimulatingInBuilder?: boolean;
}> = ({ children, isSimulatingInBuilder = false }) => {
  const { currentUser } = useAuth();
  const [config, setConfig] = useState<MobileSiteConfig>(() => mobileBuilderService.getCachedConfig());
  const [activeDeviceId, setActiveDeviceId] = useState<MobileDevicePresetId>(
    () => mobileBuilderService.getCachedConfig().defaultDeviceId || 'iphone_16_pro'
  );
  const [showThumbZoneOverlay, setShowThumbZoneOverlay] = useState(false);
  const [showTouchTargetInspector, setShowTouchTargetInspector] = useState(false);
  const [selectedBlockId, setSelectedBlockId] = useState<string | null>(null);
  const [isSaving, setIsSaving] = useState(false);
  const [lastSavedAt, setLastSavedAt] = useState<string | null>(null);

  useEffect(() => {
    const unsubscribe = mobileBuilderService.subscribeToConfig((liveConfig) => {
      setConfig(liveConfig);
    });
    return () => unsubscribe();
  }, []);

  const updateConfigLive = useCallback((updater: (prev: MobileSiteConfig) => MobileSiteConfig) => {
    setConfig((prev) => {
      const next = updater(prev);
      return next;
    });
  }, []);

  const reorderPageBlocks = useCallback((page: MobilePageKey, fromIndex: number, toIndex: number) => {
    setConfig((prev) => {
      const list = [...(prev.pages[page] || [])];
      if (fromIndex < 0 || fromIndex >= list.length || toIndex < 0 || toIndex >= list.length) {
        return prev;
      }
      const [moved] = list.splice(fromIndex, 1);
      list.splice(toIndex, 0, moved);
      return {
        ...prev,
        activePresetId: 'custom',
        pages: {
          ...prev.pages,
          [page]: list,
        },
      };
    });
  }, []);

  const updateBlock = useCallback(
    (page: MobilePageKey, blockId: string, patch: Partial<MobileBlockConfig>) => {
      setConfig((prev) => {
        const list = (prev.pages[page] || []).map((b) => (b.id === blockId ? { ...b, ...patch } : b));
        return {
          ...prev,
          activePresetId: 'custom',
          pages: {
            ...prev.pages,
            [page]: list,
          },
        };
      });
    },
    []
  );

  const applyTemplatePreset = useCallback((presetId: MobileSiteConfig['activePresetId']) => {
    const preset = MOBILE_TEMPLATE_PRESETS.find((p) => p.id === presetId);
    if (!preset) return;
    setConfig((prev) => preset.apply(prev));
  }, []);

  const toggleMobileTheme = useCallback(
    async (enabled: boolean) => {
      setIsSaving(true);
      try {
        const nextConfig: MobileSiteConfig = {
          ...config,
          mobileThemeEnabled: enabled,
        };
        setConfig(nextConfig);
        const saved = await mobileBuilderService.saveConfig(nextConfig, currentUser?.email || 'Super Admin');
        setConfig(saved);
        setLastSavedAt(new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' }));
      } finally {
        setIsSaving(false);
      }
    },
    [config, currentUser?.email]
  );

  const saveToFirestore = useCallback(async () => {
    setIsSaving(true);
    try {
      const saved = await mobileBuilderService.saveConfig(config, currentUser?.email || 'Super Admin');
      setConfig(saved);
      setLastSavedAt(new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' }));
    } finally {
      setIsSaving(false);
    }
  }, [config, currentUser?.email]);

  const resetToDefault = useCallback(async () => {
    setIsSaving(true);
    try {
      const reset = await mobileBuilderService.resetToFactoryDefault(currentUser?.email || 'Super Admin');
      setConfig(reset);
      setLastSavedAt(new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' }));
    } finally {
      setIsSaving(false);
    }
  }, [currentUser?.email]);

  const deviceSpec = MOBILE_DEVICE_SPECS[activeDeviceId] || MOBILE_DEVICE_SPECS.iphone_16_pro;
  const totalStickyPx =
    (config.globalPhysics.topBarHeightPx || 52) + (config.globalPhysics.bottomNavHeightPx || 60);
  const stickyBudgetPercent = Number(((totalStickyPx / deviceSpec.height) * 100).toFixed(1));

  return (
    <MobileLayoutContext.Provider
      value={{
        config,
        activeDeviceId,
        setActiveDeviceId,
        showThumbZoneOverlay,
        setShowThumbZoneOverlay,
        showTouchTargetInspector,
        setShowTouchTargetInspector,
        isSimulatingInBuilder,
        selectedBlockId,
        setSelectedBlockId,
        updateConfigLive,
        reorderPageBlocks,
        updateBlock,
        applyTemplatePreset,
        toggleMobileTheme,
        saveToFirestore,
        resetToDefault,
        isSaving,
        lastSavedAt,
        stickyBudgetPercent,
      }}
    >
      {children}
    </MobileLayoutContext.Provider>
  );
};

export function useMobileLayout(): MobileLayoutContextType {
  const ctx = useContext(MobileLayoutContext);
  if (!ctx) {
    return {
      config: DEFAULT_MOBILE_SITE_CONFIG,
      activeDeviceId: 'iphone_16_pro',
      setActiveDeviceId: () => {},
      showThumbZoneOverlay: false,
      setShowThumbZoneOverlay: () => {},
      showTouchTargetInspector: false,
      setShowTouchTargetInspector: () => {},
      isSimulatingInBuilder: false,
      selectedBlockId: null,
      setSelectedBlockId: () => {},
      updateConfigLive: () => {},
      reorderPageBlocks: () => {},
      updateBlock: () => {},
      applyTemplatePreset: () => {},
      toggleMobileTheme: async () => {},
      saveToFirestore: async () => {},
      resetToDefault: async () => {},
      isSaving: false,
      lastSavedAt: null,
      stickyBudgetPercent: 13.1,
    };
  }
  return ctx;
}
