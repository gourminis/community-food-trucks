import React, { useState, useEffect, useMemo, useRef } from 'react';
import {
  FileSpreadsheet,
  Printer,
  Download,
  FileText,
  Image as ImageIcon,
  Save,
  Copy,
  Plus,
  Trash2,
  ChevronUp,
  ChevronDown,
  Upload,
  Sparkles,
  CheckCircle2,
  AlertCircle,
  Utensils,
  Building2,
  Truck as TruckIcon,
  QrCode,
  Tag,
  Mail,
  X,
  FolderOpen,
  LayoutTemplate,
  Columns2,
  Rows3,
  Eye,
  EyeOff,
  Check,
  Database
} from 'lucide-react';
import { Truck, MenuItem } from '../../types';
import { useAuth } from '../../firebase';
import { menuItemService } from '../../services/menuItemService';
import { qrCodeService, SavedQrPoster } from '../../services/qrCodeService';
import { deliveryService } from '../../services/deliveryService';
import { kitchenLabelService } from '../../services/kitchenLabelService';
import {
  LabelBadgePreset,
  CUSTOM_BADGE_COLOR_THEMES,
  setRuntimeCustomBadgePresets
} from '../../services/unifiedLabelEngine';
import {
  CustomSignConfig,
  CustomSignCategory,
  CustomSignMenuItem,
  CustomSignPaperSize,
  CustomSignOrientation,
  CustomSignTemplateId,
  SignColorPaletteId,
  ResolvedSignAssets,
  SIGN_PAPER_SPECS,
  STUDIO_TEMPLATES,
  SIGN_COLOR_PALETTES,
  QUICK_CATEGORY_SUGGESTIONS,
  SIGN_DIETARY_TAG_OPTIONS,
  SIGN_ALLERGEN_OPTIONS,
  getSignPhysicalDimensions,
  normalizeTemplateId,
  resolveSignPalette,
  resolveSignAssets,
  customSignEngine
} from '../../services/customSignEngine';
import { CustomSignRenderer } from './CustomSignRenderer';
import {
  BUILT_IN_SIGN_PRESETS,
  buildSignCategoriesFromDatabaseMenu,
  compressLogoPreserveAlpha,
  customSignService
} from '../../services/customSignService';

export interface CustomSignStudioProps {
  truck: Truck;
  trucks?: Truck[];
  onNavigateToQrStudio?: () => void;
  onNavigateToKitchenLabels?: () => void;
}

/**
 * Live Scaled Designer Miniature Preview Card for the Saved Signs & Templates Gallery
 */
const SavedSignThumbnail: React.FC<{ sign: CustomSignConfig }> = ({ sign }) => {
  const [assets, setAssets] = useState<ResolvedSignAssets>({});
  const dims = useMemo(
    () => getSignPhysicalDimensions(sign.paperSize, sign.orientation),
    [sign.paperSize, sign.orientation]
  );

  useEffect(() => {
    let active = true;
    resolveSignAssets(sign)
      .then((res) => {
        if (active) setAssets(res);
      })
      .catch(() => {
        if (active) setAssets({});
      });
    return () => {
      active = false;
    };
  }, [sign]);

  const maxH = 180;
  const maxW = 260;
  const scale = Math.min(maxW / dims.canvasWidth, maxH / dims.canvasHeight);

  return (
    <div className="w-full h-48 bg-slate-200/70 dark:bg-slate-900 rounded-xl p-2.5 flex items-center justify-center overflow-hidden border border-slate-200 dark:border-slate-800">
      <div
        className="bg-white shadow-md rounded-xs overflow-hidden ring-1 ring-slate-300 dark:ring-slate-700 shrink-0"
        style={{
          width: Math.round(dims.canvasWidth * scale),
          height: Math.round(dims.canvasHeight * scale)
        }}
      >
        <div
          style={{
            width: dims.canvasWidth,
            height: dims.canvasHeight,
            transform: `scale(${scale})`,
            transformOrigin: 'top left',
            pointerEvents: 'none'
          }}
        >
          <CustomSignRenderer config={sign} assets={assets} />
        </div>
      </div>
    </div>
  );
};

/**
 * Tiny architectural wireframe icon showing each studio template's distinct layout geometry
 */
const TemplateWireframeIcon: React.FC<{
  templateId: CustomSignTemplateId;
  primary: string;
  accent: string;
}> = ({ templateId, primary, accent }) => {
  if (templateId === 'split_editorial') {
    return (
      <div className="w-10 h-12 rounded-md border border-slate-300 dark:border-slate-700 overflow-hidden flex shrink-0 bg-white">
        <div className="w-[36%] h-full flex flex-col items-center justify-center gap-1 p-1" style={{ backgroundColor: primary }}>
          <div className="w-2.5 h-2.5 rounded-full bg-white/90" />
          <div className="w-2.5 h-2.5 rounded-full" style={{ backgroundColor: accent }} />
        </div>
        <div className="flex-1 p-1 flex flex-col gap-1">
          <div className="h-1 w-full rounded-full" style={{ backgroundColor: accent }} />
          <div className="h-1 w-4/5 rounded-full bg-slate-300" />
          <div className="h-1 w-3/5 rounded-full bg-slate-200" />
          <div className="h-1 w-full rounded-full bg-slate-300 mt-1" />
        </div>
      </div>
    );
  }
  if (templateId === 'street_marquee') {
    return (
      <div className="w-10 h-12 rounded-md border border-slate-300 dark:border-slate-700 overflow-hidden flex flex-col shrink-0 bg-[#FCFBF9]">
        <div className="h-[42%] w-full relative" style={{ backgroundColor: primary }}>
          <div
            className="absolute bottom-0 left-0 right-0 h-1.5"
            style={{ backgroundColor: accent, clipPath: 'polygon(0 70%, 100% 0, 100% 100%, 0 100%)' }}
          />
        </div>
        <div className="flex-1 p-1 flex flex-col gap-1">
          <div className="h-1.5 w-3/5 rounded-xs" style={{ backgroundColor: accent }} />
          <div className="h-1 w-full rounded-full bg-slate-300" />
          <div className="h-1 w-4/5 rounded-full bg-slate-200" />
        </div>
      </div>
    );
  }
  if (templateId === 'sunlit_cards') {
    return (
      <div className="w-10 h-12 rounded-md border border-slate-300 dark:border-slate-700 overflow-hidden flex flex-col shrink-0 bg-[#F3F0EA]">
        <div className="h-[34%] w-full rounded-b-[45%]" style={{ backgroundColor: primary }} />
        <div className="flex-1 p-1 flex flex-col gap-1">
          <div className="bg-white rounded-xs flex-1 border-t-2 p-0.5 shadow-2xs" style={{ borderTopColor: accent }} />
          <div className="bg-white rounded-xs flex-1 border-t-2 p-0.5 shadow-2xs" style={{ borderTopColor: accent }} />
        </div>
      </div>
    );
  }
  if (templateId === 'gala_botanical') {
    return (
      <div className="w-10 h-12 rounded-md border border-slate-300 dark:border-slate-700 overflow-hidden p-1 shrink-0 bg-[#FDFBF7]">
        <div
          className="w-full h-full rounded-t-full border flex flex-col items-center justify-center gap-1 p-1"
          style={{ borderColor: accent }}
        >
          <div className="w-3 h-1 rounded-full" style={{ backgroundColor: accent }} />
          <div className="w-5 h-1 rounded-full bg-slate-400" />
          <div className="w-4 h-1 rounded-full bg-slate-300" />
        </div>
      </div>
    );
  }
  if (templateId === 'craft_chalkboard') {
    return (
      <div className="w-10 h-12 rounded-md border border-slate-700 overflow-hidden p-1.5 shrink-0 bg-[#141519] flex flex-col items-center gap-1">
        <div className="w-3.5 h-2 rounded-xs bg-white/90" />
        <div className="w-6 h-1 rounded-full" style={{ backgroundColor: accent }} />
        <div className="w-full h-0.5 bg-white/30 mt-0.5" />
        <div className="w-5 h-1 rounded-full bg-white/50" />
      </div>
    );
  }
  return (
    <div className="w-10 h-12 rounded-md border border-slate-300 dark:border-slate-700 overflow-hidden flex flex-col shrink-0 bg-[#FAF7F2]">
      <div className="h-1 w-full" style={{ backgroundColor: accent }} />
      <div className="flex-1 p-1.5 flex flex-col items-center gap-1">
        <div className="w-3.5 h-2 rounded-xs" style={{ backgroundColor: primary }} />
        <div className="w-5 h-0.5" style={{ backgroundColor: accent }} />
        <div className="w-full h-1 rounded-full bg-slate-300 mt-0.5" />
        <div className="w-4/5 h-1 rounded-full bg-slate-200" />
      </div>
    </div>
  );
};

export const CustomSignStudio: React.FC<CustomSignStudioProps> = ({
  truck,
  trucks = [],
  onNavigateToQrStudio,
  onNavigateToKitchenLabels
}) => {
  const { currentUser } = useAuth();

  const [selectedTruckId, setSelectedTruckId] = useState<string>(truck.id);
  const activeTruck = useMemo(
    () => (trucks.length > 0 ? trucks.find((t) => t.id === selectedTruckId) : null) || truck,
    [trucks, selectedTruckId, truck]
  );

  const [studioTab, setStudioTab] = useState<'designer' | 'saved'>('designer');
  const [savedFilter, setSavedFilter] = useState<'all' | 'signs' | 'templates'>('all');

  // Database Menu & QR Studio assets
  const [menuItems, setMenuItems] = useState<MenuItem[]>([]);
  const [loadingMenu, setLoadingMenu] = useState<boolean>(false);
  const [qrAssets, setQrAssets] = useState<SavedQrPoster[]>([]);
  const [savedSigns, setSavedSigns] = useState<CustomSignConfig[]>([]);
  const [customBadges, setCustomBadges] = useState<LabelBadgePreset[]>([]);
  const [isRegisteringQr, setIsRegisteringQr] = useState<boolean>(false);

  // Active sign configuration
  const [config, setConfig] = useState<CustomSignConfig>(() =>
    BUILT_IN_SIGN_PRESETS[0].build(truck, [])
  );
  const hasInitializedMenuRef = useRef<string>('');

  // Multi-select database dish drawer per category
  const [openDbPickerCatId, setOpenDbPickerCatId] = useState<string | null>(null);
  const [dbPickerSearch, setDbPickerSearch] = useState<string>('');
  const [dbPickerSelectedIds, setDbPickerSelectedIds] = useState<string[]>([]);

  // Custom category name input
  const [customCategoryInput, setCustomCategoryInput] = useState<string>('');

  // File upload refs
  const clientLogoInputRef = useRef<HTMLInputElement>(null);
  const truckLogoInputRef = useRef<HTMLInputElement>(null);
  const heroPhotoInputRef = useRef<HTMLInputElement>(null);

  // Live Resolved Assets, Responsive Preview Scale & Unscaled 1:1 Export Nodes
  const [resolvedAssets, setResolvedAssets] = useState<ResolvedSignAssets>({});
  const previewWrapRef = useRef<HTMLDivElement>(null);
  const [previewWidthPx, setPreviewWidthPx] = useState<number>(420);
  const exportNodeRef = useRef<HTMLDivElement>(null);
  const galleryExportNodeRef = useRef<HTMLDivElement>(null);
  const [galleryExportJob, setGalleryExportJob] = useState<{
    sign: CustomSignConfig;
    assets: ResolvedSignAssets;
    mode: 'pdf' | 'print';
  } | null>(null);

  const [isExporting, setIsExporting] = useState<boolean>(false);
  const [isSaving, setIsSaving] = useState<boolean>(false);
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; message: string } | null>(
    null
  );

  // Save As Modal
  const [isSaveAsModalOpen, setIsSaveAsModalOpen] = useState<boolean>(false);
  const [saveAsName, setSaveAsName] = useState<string>('');
  const [saveAsIsTemplate, setSaveAsIsTemplate] = useState<boolean>(false);

  // Email Proof Modal
  const [isEmailModalOpen, setIsEmailModalOpen] = useState<boolean>(false);
  const [emailRecipient, setEmailRecipient] = useState<string>(currentUser?.email || '');
  const [isSendingEmail, setIsSendingEmail] = useState<boolean>(false);

  // Allergen Quick-Expand & Custom Allergens Manager Modal (Saved Per Truck)
  const [expandedAllergenItemIds, setExpandedAllergenItemIds] = useState<Record<string, boolean>>(
    {}
  );
  const [isAllergenModalOpen, setIsAllergenModalOpen] = useState<boolean>(false);
  const [allergenTargetDish, setAllergenTargetDish] = useState<{
    catId: string;
    itemId: string;
  } | null>(null);
  const [editingAllergenId, setEditingAllergenId] = useState<string | null>(null);
  const [customAllergenLabel, setCustomAllergenLabel] = useState<string>('');
  const [customAllergenThemeId, setCustomAllergenThemeId] = useState<string>('caution_orange');
  const [customAllergenAddContains, setCustomAllergenAddContains] = useState<boolean>(false);
  const [isSavingCustomAllergen, setIsSavingCustomAllergen] = useState<boolean>(false);

  const notify = (type: 'success' | 'error', message: string) => {
    setFeedback({ type, message });
    setTimeout(() => {
      setFeedback((prev) => (prev?.message === message ? null : prev));
    }, 4500);
  };

  const updateConfig = (patch: Partial<CustomSignConfig>) => {
    setConfig((prev) => ({ ...prev, ...patch }));
  };

  // Load live database menu items for active truck
  useEffect(() => {
    if (!activeTruck.id) return;
    let cancelled = false;
    setLoadingMenu(true);
    menuItemService
      .getMenuByTruck(activeTruck.id)
      .then((items) => {
        if (cancelled) return;
        setMenuItems(items);
        // On first load for this truck, if still on sample items and no saved sign is open, hydrate with real database menu!
        if (hasInitializedMenuRef.current !== activeTruck.id) {
          hasInitializedMenuRef.current = activeTruck.id;
          setConfig((prev) => {
            if (prev.id && prev.truckId === activeTruck.id) return prev;
            return {
              ...BUILT_IN_SIGN_PRESETS[0].build(activeTruck, items),
              truckLogoUrl: activeTruck.logo || activeTruck.profileImage || ''
            };
          });
        }
      })
      .catch(() => {
        if (!cancelled) setMenuItems([]);
      })
      .finally(() => {
        if (!cancelled) setLoadingMenu(false);
      });

    return () => {
      cancelled = true;
    };
  }, [activeTruck]);

  // Subscribe to saved QR Code Studio links
  useEffect(() => {
    if (!activeTruck.id) return;
    const unsub = qrCodeService.subscribeToPosters([activeTruck.id], (posters) => {
      setQrAssets(posters);
    });
    return () => unsub();
  }, [activeTruck.id]);

  // Subscribe to saved Custom Allergens & Freshness Badges from Kitchen Label Studio
  useEffect(() => {
    if (!activeTruck.id) return;
    const unsub = kitchenLabelService.subscribeToCustomBadges(activeTruck.id, (badges) => {
      setCustomBadges(badges);
      setRuntimeCustomBadgePresets(badges);
    });
    return () => unsub();
  }, [activeTruck.id]);

  // Subscribe to saved signs & templates
  useEffect(() => {
    if (!activeTruck.id) return;
    const unsub = customSignService.subscribeToSigns(
      activeTruck.id,
      currentUser?.uid,
      (list) => setSavedSigns(list)
    );
    return () => unsub();
  }, [activeTruck.id, currentUser?.uid]);

  // Resolve logos, hero photo & QR data URLs whenever asset inputs change
  useEffect(() => {
    let active = true;
    resolveSignAssets(config)
      .then((assets) => {
        if (active) setResolvedAssets(assets);
      })
      .catch(() => {
        if (active) setResolvedAssets({});
      });
    return () => {
      active = false;
    };
  }, [
    config.showTruckLogo,
    config.truckLogoUrl,
    config.showClientLogo,
    config.clientLogoUrl,
    config.showHeroPhoto,
    config.heroPhotoUrl,
    config.showQrCode,
    config.qrUrl
  ]);

  // Measure live preview pane width smoothly for pixel-accurate CSS scaling
  useEffect(() => {
    const el = previewWrapRef.current;
    if (!el) return;
    const measure = () => {
      const w = el.clientWidth;
      if (w > 120) setPreviewWidthPx(Math.min(480, w - 24));
    };
    measure();
    if (typeof ResizeObserver !== 'undefined') {
      const obs = new ResizeObserver(measure);
      obs.observe(el);
      return () => obs.disconnect();
    }
    return undefined;
  }, [studioTab]);

  // Handle 1-click PDF / Print directly from the Saved Signs & Templates Gallery
  useEffect(() => {
    if (!galleryExportJob) return;
    let cancelled = false;
    const run = async () => {
      await new Promise((r) => setTimeout(r, 120));
      if (cancelled || !galleryExportNodeRef.current) return;
      try {
        if (galleryExportJob.mode === 'pdf') {
          await customSignEngine.downloadSignPdf(
            galleryExportNodeRef.current,
            galleryExportJob.sign
          );
          notify('success', `Downloaded calibrated PDF for "${galleryExportJob.sign.signName}"!`);
        } else {
          await customSignEngine.printSignDirect(
            galleryExportNodeRef.current,
            galleryExportJob.sign
          );
        }
      } catch (err: any) {
        notify('error', err?.message || 'Gallery sign export failed.');
      } finally {
        if (!cancelled) {
          setGalleryExportJob(null);
          setIsExporting(false);
        }
      }
    };
    run();
    return () => {
      cancelled = true;
    };
  }, [galleryExportJob]);

  // Distinct categories present in the truck's live Firestore menu catalog
  const databaseCategories = useMemo(() => {
    const map = new Map<string, MenuItem[]>();
    for (const item of menuItems) {
      const cat = (item.category || 'Uncategorized').trim() || 'Uncategorized';
      if (!map.has(cat)) map.set(cat, []);
      map.get(cat)!.push(item);
    }
    return Array.from(map.entries());
  }, [menuItems]);

  const savedTemplates = useMemo(
    () => savedSigns.filter((s) => s.isTemplate),
    [savedSigns]
  );

  const filteredSavedSigns = useMemo(() => {
    if (savedFilter === 'templates') return savedSigns.filter((s) => s.isTemplate);
    if (savedFilter === 'signs') return savedSigns.filter((s) => !s.isTemplate);
    return savedSigns;
  }, [savedSigns, savedFilter]);

  const dims = useMemo(
    () => getSignPhysicalDimensions(config.paperSize, config.orientation),
    [config.paperSize, config.orientation]
  );

  const totalItemsOnSign = useMemo(
    () => config.categories.reduce((sum, c) => sum + (c.items?.length || 0), 0),
    [config.categories]
  );

  // ==========================================================================
  // LOGO UPLOAD HANDLERS
  // ==========================================================================
  const handleLogoFileUpload = async (
    e: React.ChangeEvent<HTMLInputElement>,
    target: 'client' | 'truck' | 'hero'
  ) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      const dataUrl = await compressLogoPreserveAlpha(file, target === 'hero' ? 960 : 620);
      if (target === 'client') {
        updateConfig({
          showClientLogo: true,
          clientLogoUrl: dataUrl
        });
        notify('success', 'Client logo added to sign (transparent edges preserved).');
      } else if (target === 'hero') {
        updateConfig({
          showHeroPhoto: true,
          heroPhotoUrl: dataUrl
        });
        notify('success', 'Hero backdrop photo added to sign header!');
      } else {
        updateConfig({
          showTruckLogo: true,
          truckLogoUrl: dataUrl
        });
        notify('success', 'Custom truck logo applied to sign.');
      }
    } catch (err: any) {
      notify('error', err?.message || 'Could not process image.');
    }
  };

  // ==========================================================================
  // CATEGORY & MENU DATABASE ITEM HANDLERS
  // ==========================================================================
  const addCategory = (title: string, initialItems: CustomSignMenuItem[] = []) => {
    const clean = title.trim();
    if (!clean) return;
    const newCat: CustomSignCategory = {
      id: `cat_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      title: clean,
      subtitle: '',
      items: initialItems
    };
    updateConfig({
      categories: [...config.categories, newCat]
    });
  };

  const handleImportAllFromDatabase = () => {
    if (menuItems.length === 0) {
      notify('error', 'No dishes found in your Menu Catalog yet. Add dishes in Menu Catalog or add custom items below.');
      return;
    }
    const grouped = buildSignCategoriesFromDatabaseMenu(menuItems, 10, 20);
    updateConfig({ categories: grouped });
    notify('success', `Imported ${menuItems.length} dishes across ${grouped.length} categories from your live menu!`);
  };

  const handleImportDatabaseCategory = (dbCategoryName: string) => {
    if (!dbCategoryName) return;
    const found = databaseCategories.find(([c]) => c === dbCategoryName);
    if (!found) return;
    const [catTitle, items] = found;
    const mapped: CustomSignMenuItem[] = items.map((m, i) => ({
      id: `item_${Date.now()}_${i}_${Math.random().toString(36).slice(2, 5)}`,
      sourceMenuItemId: m.id,
      name: m.name,
      description: m.description || '',
      price: m.price,
      dietaryTags: []
    }));
    addCategory(catTitle, mapped);
    notify('success', `Added "${catTitle}" with ${mapped.length} dishes from your menu database.`);
  };

  const updateCategory = (catId: string, patch: Partial<CustomSignCategory>) => {
    updateConfig({
      categories: config.categories.map((c) => (c.id === catId ? { ...c, ...patch } : c))
    });
  };

  const moveCategory = (index: number, direction: -1 | 1) => {
    const target = index + direction;
    if (target < 0 || target >= config.categories.length) return;
    const copy = [...config.categories];
    const [moved] = copy.splice(index, 1);
    copy.splice(target, 0, moved);
    updateConfig({ categories: copy });
  };

  const removeCategory = (catId: string) => {
    updateConfig({
      categories: config.categories.filter((c) => c.id !== catId)
    });
  };

  const addDatabaseDishToCategory = (catId: string, menuItem: MenuItem) => {
    const newItem: CustomSignMenuItem = {
      id: `item_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      sourceMenuItemId: menuItem.id,
      name: menuItem.name,
      description: menuItem.description || '',
      price: menuItem.price,
      dietaryTags: []
    };
    updateConfig({
      categories: config.categories.map((c) =>
        c.id === catId ? { ...c, items: [...c.items, newItem] } : c
      )
    });
  };

  const addBatchDatabaseDishesToCategory = (catId: string) => {
    if (dbPickerSelectedIds.length === 0) return;
    const chosen = menuItems.filter((m) => dbPickerSelectedIds.includes(m.id));
    const newItems: CustomSignMenuItem[] = chosen.map((m, idx) => ({
      id: `item_${Date.now()}_${idx}_${Math.random().toString(36).slice(2, 5)}`,
      sourceMenuItemId: m.id,
      name: m.name,
      description: m.description || '',
      price: m.price,
      dietaryTags: []
    }));
    updateConfig({
      categories: config.categories.map((c) =>
        c.id === catId ? { ...c, items: [...c.items, ...newItems] } : c
      )
    });
    setDbPickerSelectedIds([]);
    setOpenDbPickerCatId(null);
    notify('success', `Pulled ${newItems.length} dish${newItems.length === 1 ? '' : 'es'} & descriptions into category.`);
  };

  const addCustomDishToCategory = (catId: string) => {
    const newItem: CustomSignMenuItem = {
      id: `item_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      name: 'New Menu Item',
      description: 'Freshly prepared with house-made ingredients.',
      price: config.showPrices ? 12 : '',
      dietaryTags: []
    };
    updateConfig({
      categories: config.categories.map((c) =>
        c.id === catId ? { ...c, items: [...c.items, newItem] } : c
      )
    });
  };

  const updateDish = (catId: string, itemId: string, patch: Partial<CustomSignMenuItem>) => {
    updateConfig({
      categories: config.categories.map((c) =>
        c.id === catId
          ? {
              ...c,
              items: c.items.map((it) => (it.id === itemId ? { ...it, ...patch } : it))
            }
          : c
      )
    });
  };

  const toggleDishTag = (catId: string, item: CustomSignMenuItem, tagCode: string) => {
    const current = item.dietaryTags || [];
    const exists = current.includes(tagCode);
    const next = exists ? current.filter((t) => t !== tagCode) : [...current, tagCode];
    updateDish(catId, item.id, { dietaryTags: next });
  };

  const toggleDishAllergen = (catId: string, item: CustomSignMenuItem, allergenId: string) => {
    const current = item.allergens || [];
    const exists = current.includes(allergenId);
    const next = exists ? current.filter((a) => a !== allergenId) : [...current, allergenId];
    updateDish(catId, item.id, { allergens: next });
  };

  const openCustomAllergenManager = (targetDish?: { catId: string; itemId: string }) => {
    setAllergenTargetDish(targetDish || null);
    setEditingAllergenId(null);
    setCustomAllergenLabel('');
    setCustomAllergenThemeId('caution_orange');
    setCustomAllergenAddContains(false);
    setIsAllergenModalOpen(true);
  };

  const handleSaveCustomAllergen = async (e: React.FormEvent) => {
    e.preventDefault();
    const raw = customAllergenLabel.trim();
    if (!raw) return;

    const finalLabel =
      customAllergenAddContains && !/^contains\b/i.test(raw) ? `Contains: ${raw}` : raw;
    const theme =
      CUSTOM_BADGE_COLOR_THEMES.find((t) => t.id === customAllergenThemeId) ||
      CUSTOM_BADGE_COLOR_THEMES[1];

    const badgeRecord: LabelBadgePreset = {
      id: editingAllergenId || finalLabel,
      label: finalLabel,
      group: 'contains_allergen',
      bg: theme.bg,
      fg: theme.fg,
      border: theme.border,
      isCustom: true
    };

    const nextList = editingAllergenId
      ? customBadges.map((b) => (b.id === editingAllergenId ? badgeRecord : b))
      : [
          badgeRecord,
          ...customBadges.filter(
            (b) => b.id.toLowerCase() !== badgeRecord.id.toLowerCase()
          )
        ];

    setIsSavingCustomAllergen(true);
    setCustomBadges(nextList);
    setRuntimeCustomBadgePresets(nextList);

    // If opened directly from a specific dish, automatically toggle the new custom allergen onto that dish!
    if (allergenTargetDish && !editingAllergenId) {
      updateConfig({
        showAllergens: true,
        categories: config.categories.map((c) => {
          if (c.id !== allergenTargetDish.catId) return c;
          return {
            ...c,
            items: c.items.map((it) => {
              if (it.id !== allergenTargetDish.itemId) return it;
              const prev = it.allergens || [];
              return prev.includes(badgeRecord.id)
                ? it
                : { ...it, allergens: [...prev, badgeRecord.id] };
            })
          };
        })
      });
    }

    try {
      await kitchenLabelService.saveCustomBadges(activeTruck.id, nextList);
      setCustomAllergenLabel('');
      setEditingAllergenId(null);
      notify(
        'success',
        `Saved "${finalLabel}" to your custom allergens for future signs & kitchen labels!`
      );
    } catch (err: any) {
      notify('error', err?.message || 'Saved locally, but Firestore sync failed.');
    } finally {
      setIsSavingCustomAllergen(false);
    }
  };

  const handleDeleteCustomAllergen = async (badgeId: string) => {
    const nextList = customBadges.filter((b) => b.id !== badgeId);
    setCustomBadges(nextList);
    setRuntimeCustomBadgePresets(nextList);
    try {
      await kitchenLabelService.saveCustomBadges(activeTruck.id, nextList);
      notify('success', `Removed custom allergen "${badgeId}".`);
    } catch {
      // ignore
    }
  };

  const moveDish = (catId: string, index: number, direction: -1 | 1) => {
    updateConfig({
      categories: config.categories.map((c) => {
        if (c.id !== catId) return c;
        const target = index + direction;
        if (target < 0 || target >= c.items.length) return c;
        const copy = [...c.items];
        const [moved] = copy.splice(index, 1);
        copy.splice(target, 0, moved);
        return { ...c, items: copy };
      })
    });
  };

  const removeDish = (catId: string, itemId: string) => {
    updateConfig({
      categories: config.categories.map((c) =>
        c.id === catId ? { ...c, items: c.items.filter((it) => it.id !== itemId) } : c
      )
    });
  };

  // ==========================================================================
  // SAVE, SAVE AS & DUPLICATE HANDLERS
  // ==========================================================================
  const handleDirectSave = async () => {
    if (!currentUser?.uid) {
      notify('error', 'Please sign in to save custom signs.');
      return;
    }
    setIsSaving(true);
    try {
      const saved = await customSignService.saveSign(
        {
          ...config,
          truckId: activeTruck.id,
          truckName: activeTruck.name,
          signName: (config.signName || config.headlineText || 'Custom Sign').trim()
        },
        currentUser.uid
      );
      setConfig(saved);
      notify(
        'success',
        config.id
          ? `Updated "${saved.signName}"!`
          : `Saved "${saved.signName}" to your Sign Gallery!`
      );
    } catch (err: any) {
      notify('error', err?.message || 'Failed to save sign.');
    } finally {
      setIsSaving(false);
    }
  };

  const openSaveAsModal = (asTemplate: boolean) => {
    const baseName = (config.signName || config.headlineText || `${activeTruck.name} Sign`).trim();
    setSaveAsIsTemplate(asTemplate);
    setSaveAsName(
      config.id ? `${baseName} (${asTemplate ? 'Template' : 'Copy'})` : baseName
    );
    setIsSaveAsModalOpen(true);
  };

  const handleConfirmSaveAs = async () => {
    if (!currentUser?.uid) {
      notify('error', 'Please sign in to save custom signs.');
      return;
    }
    const cleanName = saveAsName.trim();
    if (!cleanName) return;

    setIsSaving(true);
    try {
      const newCopy = await customSignService.saveSign(
        {
          ...config,
          id: undefined,
          createdAt: undefined,
          truckId: activeTruck.id,
          truckName: activeTruck.name,
          signName: cleanName,
          isTemplate: saveAsIsTemplate
        },
        currentUser.uid
      );
      setConfig(newCopy);
      setIsSaveAsModalOpen(false);
      notify(
        'success',
        saveAsIsTemplate
          ? `Saved "${cleanName}" as a new Reusable Sign Template!`
          : `Saved "${cleanName}" as a new Sign in your gallery!`
      );
    } catch (err: any) {
      notify('error', err?.message || 'Failed to save sign copy.');
    } finally {
      setIsSaving(false);
    }
  };

  const handleDuplicateSign = async (item: CustomSignConfig, forceTemplate?: boolean) => {
    if (!currentUser?.uid) return;
    const isTpl = forceTemplate !== undefined ? forceTemplate : Boolean(item.isTemplate);
    const copyName = `${item.signName || item.headlineText} (${isTpl ? 'Template Copy' : 'Copy'})`;
    try {
      const duplicated = await customSignService.saveSign(
        {
          ...item,
          id: undefined,
          createdAt: undefined,
          signName: copyName,
          isTemplate: isTpl
        },
        currentUser.uid
      );
      setConfig(duplicated);
      setStudioTab('designer');
      notify('success', `Created & opened "${copyName}"!`);
    } catch (err: any) {
      notify('error', err?.message || 'Could not duplicate sign.');
    }
  };

  const handleDeleteSavedSign = async (item: CustomSignConfig) => {
    if (!item.id) return;
    try {
      await customSignService.deleteSign(item.id, activeTruck.id);
      if (config.id === item.id) {
        updateConfig({ id: undefined });
      }
      notify('success', `Deleted "${item.signName}".`);
    } catch (err: any) {
      notify('error', err?.message || 'Could not delete sign.');
    }
  };

  /**
   * Registers the sign's QR link inside QR Code Studio (`truck_qr_posters`) so scans from
   * printed 8.5x11, Legal, or 11x17 signs are tracked in real time!
   */
  const handleRegisterSignQrInStudio = async () => {
    setIsRegisteringQr(true);
    try {
      const preset = config.qrPresetType || 'menu';
      const customTarget =
        preset === 'custom'
          ? (config.qrDestinationUrl || config.qrUrl || '').trim()
          : undefined;
      const savedPoster = await qrCodeService.savePosterToGallery({
        truckId: activeTruck.id,
        truckName: activeTruck.name,
        ownerId: currentUser?.uid || activeTruck.ownerId || '',
        posterTitle: `Sign QR: ${config.signName || config.headlineText || activeTruck.name}`,
        presetType: preset,
        signTemplate: 'flyer_poster',
        customUrl: customTarget,
        titleText: config.qrCaption || config.headlineText || activeTruck.name,
        subtitleText: `${SIGN_PAPER_SPECS[config.paperSize].shortLabel} Custom Sign`,
        fgColor: '#0f172a',
        bgColor: '#ffffff',
        showCenterLogo: false,
        isTrackingAsset: true
      });

      updateConfig({
        showQrCode: true,
        qrTracked: true,
        qrAssetId: savedPoster.id,
        qrAssetTitle: savedPoster.posterTitle,
        qrDestinationUrl: savedPoster.destinationUrl,
        qrUrl: savedPoster.scanUrl
      });
      notify(
        'success',
        `Tracked QR created & linked to QR Code Studio ("${savedPoster.posterTitle}")!`
      );
    } catch (err: any) {
      notify('error', err?.message || 'Could not register tracked QR in QR Studio.');
    } finally {
      setIsRegisteringQr(false);
    }
  };

  const applyQrPresetDestination = (preset: 'menu' | 'review' | 'catering' | 'custom') => {
    const origin = typeof window !== 'undefined' ? window.location.origin : '';
    let dest = config.qrDestinationUrl || config.qrUrl || `${origin}/truck/${activeTruck.id}`;
    let caption = config.qrCaption || 'Scan for Live Menu';

    if (preset === 'menu') {
      dest = `${origin}/truck/${activeTruck.id}`;
      caption = 'Scan for Full Live Menu';
    } else if (preset === 'review') {
      dest =
        activeTruck.googleReviewsUrl ||
        `${origin}/truck/${activeTruck.id}/review`;
      caption = 'Love Our Food? Leave a Quick Review!';
    } else if (preset === 'catering') {
      dest = `${origin}/catering?truckId=${activeTruck.id}`;
      caption = 'Scan to Book Us for Catering';
    }

    updateConfig({
      showQrCode: true,
      qrPresetType: preset,
      qrDestinationUrl: dest,
      qrUrl: dest,
      qrCaption: caption,
      qrTracked: false,
      qrAssetId: undefined,
      qrAssetTitle: undefined
    });
  };

  // ==========================================================================
  // PRINT, PDF, PNG, SVG & EMAIL DISPATCH HANDLERS (1:1 HTML-TO-IMAGE ENGINE)
  // ==========================================================================
  const handleTriggerGalleryExport = async (
    item: CustomSignConfig,
    mode: 'pdf' | 'print'
  ) => {
    setIsExporting(true);
    try {
      const assets = await resolveSignAssets(item);
      setGalleryExportJob({ sign: item, assets, mode });
    } catch (err: any) {
      setIsExporting(false);
      notify('error', err?.message || 'Could not prepare sign for export.');
    }
  };

  const handleExportPdf = async () => {
    if (!exportNodeRef.current) return;
    setIsExporting(true);
    try {
      await customSignEngine.downloadSignPdf(exportNodeRef.current, config);
      notify(
        'success',
        `Downloaded calibrated ${SIGN_PAPER_SPECS[config.paperSize].shortLabel} (${config.orientation}) PDF with embedded studio fonts!`
      );
    } catch (err: any) {
      notify('error', err?.message || 'PDF export failed.');
    } finally {
      setIsExporting(false);
    }
  };

  const handlePrintDirect = async () => {
    if (!exportNodeRef.current) return;
    setIsExporting(true);
    try {
      await customSignEngine.printSignDirect(exportNodeRef.current, config);
    } catch (err: any) {
      notify('error', err?.message || 'Print dialog failed to open.');
    } finally {
      setIsExporting(false);
    }
  };

  const handleExportPng = async () => {
    if (!exportNodeRef.current) return;
    setIsExporting(true);
    try {
      await customSignEngine.downloadSignPng(exportNodeRef.current, config);
      notify('success', 'Downloaded high-resolution PNG sign image!');
    } catch (err: any) {
      notify('error', err?.message || 'PNG export failed.');
    } finally {
      setIsExporting(false);
    }
  };

  const handleExportSvg = async () => {
    if (!exportNodeRef.current) return;
    setIsExporting(true);
    try {
      await customSignEngine.downloadSignSvg(exportNodeRef.current, config);
      notify('success', 'Downloaded vector SVG sign file!');
    } catch (err: any) {
      notify('error', err?.message || 'SVG export failed.');
    } finally {
      setIsExporting(false);
    }
  };

  const handleSendSignEmail = async () => {
    const to = emailRecipient.trim();
    if (!to || !exportNodeRef.current) return;
    setIsSendingEmail(true);
    try {
      const dataUrl = await customSignEngine.renderSignEmailProofPng(
        exportNodeRef.current,
        config
      );
      const targetUrl =
        config.qrUrl?.trim() ||
        (typeof window !== 'undefined' ? `${window.location.origin}/truck/${activeTruck.id}` : '');
      const res = await deliveryService.sendEmail({
        recipientEmail: to,
        truckName: activeTruck.name,
        title: `${config.signName || config.headlineText} (${SIGN_PAPER_SPECS[config.paperSize].shortLabel})`,
        targetUrl,
        dataUrl
      });
      setIsEmailModalOpen(false);
      notify('success', res.message || `Sign emailed to ${to}!`);
    } catch (err: any) {
      notify('error', err?.message || 'Could not send sign email.');
    } finally {
      setIsSendingEmail(false);
    }
  };

  const activeTemplateId = normalizeTemplateId(config.themeId);
  const activePalette = resolveSignPalette(config);
  const livePreviewScale = Math.min(1, previewWidthPx / dims.canvasWidth);

  return (
    <div className="space-y-5">
      {/* Hidden File Inputs for Client & Truck Logos */}
      <input
        ref={clientLogoInputRef}
        type="file"
        accept="image/png,image/jpeg,image/webp,image/svg+xml"
        className="hidden"
        onChange={(e) => handleLogoFileUpload(e, 'client')}
      />
      <input
        ref={truckLogoInputRef}
        type="file"
        accept="image/png,image/jpeg,image/webp,image/svg+xml"
        className="hidden"
        onChange={(e) => handleLogoFileUpload(e, 'truck')}
      />
      <input
        ref={heroPhotoInputRef}
        type="file"
        accept="image/png,image/jpeg,image/webp"
        className="hidden"
        onChange={(e) => handleLogoFileUpload(e, 'hero')}
      />

      {/* Top Studio Header Banner */}
      <div className="bg-gradient-to-r from-indigo-50/90 via-white to-amber-50/70 dark:from-slate-900 dark:via-indigo-950/40 dark:to-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl p-5 sm:p-6 shadow-xs flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="flex items-start sm:items-center gap-4">
          <div className="p-3.5 rounded-2xl bg-indigo-600 text-white shadow-md shrink-0">
            <FileSpreadsheet className="w-7 h-7" />
          </div>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-xl sm:text-2xl font-black tracking-tight text-slate-900 dark:text-white">
                Custom Menu &amp; Private Event Sign Studio
              </h2>
              <span className="px-2.5 py-0.5 rounded-full text-[10px] font-black uppercase tracking-wider bg-indigo-100 dark:bg-indigo-500/20 text-indigo-700 dark:text-indigo-300 border border-indigo-200 dark:border-indigo-500/30">
                8.5×11 • Legal • 11×17
              </span>
            </div>
            <p className="text-xs text-slate-600 dark:text-slate-400 mt-1 max-w-2xl">
              Design print-calibrated menu boards, co-branded private event signs (Truck Logo × Client Logo), and daily specials pulled directly from your live Menu Catalog.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          {trucks.length > 1 && (
            <select
              value={selectedTruckId}
              onChange={(e) => setSelectedTruckId(e.target.value)}
              className="bg-white dark:bg-slate-900 text-slate-900 dark:text-white font-bold text-xs rounded-xl px-3 py-2 border border-slate-200 dark:border-slate-700 shadow-2xs"
            >
              {trucks.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.name}
                </option>
              ))}
            </select>
          )}

          {onNavigateToQrStudio && (
            <button
              type="button"
              onClick={onNavigateToQrStudio}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs font-bold text-slate-700 dark:text-slate-200 hover:border-amber-400 transition"
            >
              <QrCode className="w-3.5 h-3.5 text-amber-500" />
              <span>QR Studio</span>
            </button>
          )}

          {onNavigateToKitchenLabels && (
            <button
              type="button"
              onClick={onNavigateToKitchenLabels}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs font-bold text-slate-700 dark:text-slate-200 hover:border-emerald-400 transition"
            >
              <Tag className="w-3.5 h-3.5 text-emerald-500" />
              <span>Label Studio</span>
            </button>
          )}
        </div>
      </div>

      {/* Feedback Banner */}
      {feedback && (
        <div
          className={`flex items-center justify-between gap-3 px-4 py-3 rounded-2xl border text-xs font-bold ${
            feedback.type === 'success'
              ? 'bg-emerald-50 dark:bg-emerald-950/50 border-emerald-200 dark:border-emerald-800 text-emerald-800 dark:text-emerald-200'
              : 'bg-rose-50 dark:bg-rose-950/50 border-rose-200 dark:border-rose-800 text-rose-800 dark:text-rose-200'
          }`}
        >
          <div className="flex items-center gap-2">
            {feedback.type === 'success' ? (
              <CheckCircle2 className="w-4 h-4 shrink-0" />
            ) : (
              <AlertCircle className="w-4 h-4 shrink-0" />
            )}
            <span>{feedback.message}</span>
          </div>
          <button type="button" onClick={() => setFeedback(null)} className="opacity-70 hover:opacity-100">
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Designer vs Saved Gallery Navigation Tabs */}
      <div className="flex flex-wrap items-center justify-between gap-3 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-2">
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => setStudioTab('designer')}
            className={`inline-flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-extrabold transition ${
              studioTab === 'designer'
                ? 'bg-indigo-600 text-white shadow-xs'
                : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
            }`}
          >
            <LayoutTemplate className="w-4 h-4" />
            <span>Sign Designer</span>
          </button>
          <button
            type="button"
            onClick={() => setStudioTab('saved')}
            className={`inline-flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-extrabold transition ${
              studioTab === 'saved'
                ? 'bg-indigo-600 text-white shadow-xs'
                : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
            }`}
          >
            <FolderOpen className="w-4 h-4" />
            <span>Saved Signs &amp; Templates ({savedSigns.length})</span>
          </button>
        </div>

        <div className="flex items-center gap-2 pr-1">
          <span className="text-[11px] font-bold text-slate-500 dark:text-slate-400">
            Live Menu Database:{' '}
            <strong className="text-slate-800 dark:text-slate-200">
              {loadingMenu ? 'Loading...' : `${menuItems.length} dishes`}
            </strong>
          </span>
        </div>
      </div>

      {studioTab === 'saved' ? (
        /* ====================================================================
           SAVED SIGNS & REUSABLE TEMPLATES GALLERY
           ==================================================================== */
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl p-6 space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className="text-lg font-black text-slate-900 dark:text-white">
                Saved Signs &amp; Reusable Templates
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Open any saved menu sign or private event template, or click Copy to spin up a new event version without overwriting the original.
              </p>
            </div>
            <div className="flex items-center gap-1.5 bg-slate-100 dark:bg-slate-800 p-1 rounded-xl">
              {(
                [
                  { id: 'all', label: `All (${savedSigns.length})` },
                  {
                    id: 'signs',
                    label: `Signs (${savedSigns.filter((s) => !s.isTemplate).length})`
                  },
                  { id: 'templates', label: `Templates (${savedTemplates.length})` }
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setSavedFilter(tab.id)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-bold transition ${
                    savedFilter === tab.id
                      ? 'bg-white dark:bg-slate-900 text-indigo-600 dark:text-indigo-400 shadow-2xs'
                      : 'text-slate-600 dark:text-slate-400'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>
          </div>

          {filteredSavedSigns.length === 0 ? (
            <div className="text-center py-14 border-2 border-dashed border-slate-200 dark:border-slate-800 rounded-2xl">
              <FileSpreadsheet className="w-10 h-10 text-slate-300 dark:text-slate-700 mx-auto mb-2" />
              <p className="text-sm font-bold text-slate-700 dark:text-slate-300">
                No saved signs or templates yet
              </p>
              <p className="text-xs text-slate-500 mt-1 mb-4">
                Design a menu board or private event sign and click Save or Save As Template.
              </p>
              <button
                type="button"
                onClick={() => setStudioTab('designer')}
                className="px-4 py-2 rounded-xl bg-indigo-600 text-white text-xs font-bold hover:bg-indigo-700 transition"
              >
                Open Sign Designer
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
              {filteredSavedSigns.map((item) => {
                const spec = SIGN_PAPER_SPECS[item.paperSize] || SIGN_PAPER_SPECS.letter;
                const itemCount = (item.categories || []).reduce(
                  (acc, c) => acc + (c.items?.length || 0),
                  0
                );
                return (
                  <div
                    key={item.id}
                    className="border border-slate-200 dark:border-slate-800 rounded-2xl p-4 bg-slate-50/50 dark:bg-slate-950/40 flex flex-col justify-between gap-3.5 hover:border-indigo-400 transition"
                  >
                    <SavedSignThumbnail sign={item} />

                    <div className="space-y-1.5">
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span
                              className={`px-2 py-0.5 rounded-full text-[10px] font-black uppercase ${
                                item.isTemplate
                                  ? 'bg-amber-100 text-amber-800 dark:bg-amber-500/20 dark:text-amber-300'
                                  : 'bg-indigo-100 text-indigo-700 dark:bg-indigo-500/20 dark:text-indigo-300'
                              }`}
                            >
                              {item.isTemplate ? 'Template' : 'Saved Sign'}
                            </span>
                            <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-slate-200/80 dark:bg-slate-800 text-slate-700 dark:text-slate-300">
                              {spec.shortLabel} • {item.orientation}
                            </span>
                            {item.showQrCode && (
                              <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-100 dark:bg-emerald-500/20 text-emerald-700 dark:text-emerald-300">
                                QR
                              </span>
                            )}
                          </div>
                          <h4 className="text-sm font-black text-slate-900 dark:text-white mt-1.5">
                            {item.signName || item.headlineText}
                          </h4>
                        </div>
                        <button
                          type="button"
                          onClick={() => handleDeleteSavedSign(item)}
                          title="Delete"
                          className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40 transition"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>

                      <p className="text-xs text-slate-600 dark:text-slate-400 line-clamp-1">
                        {item.headlineText}
                        {item.clientName ? ` • Client: ${item.clientName}` : ''}
                      </p>
                      <p className="text-[11px] font-semibold text-slate-500">
                        {item.categories?.length || 0} categories • {itemCount} menu items •{' '}
                        {item.showPrices ? 'Prices Shown' : 'Prices Hidden'}
                      </p>
                    </div>

                    <div className="flex flex-wrap items-center gap-1.5 pt-2 border-t border-slate-200/70 dark:border-slate-800">
                      <button
                        type="button"
                        onClick={() => {
                          setConfig(item);
                          setStudioTab('designer');
                        }}
                        className="flex-1 px-3 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold transition"
                      >
                        Edit / Print
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDuplicateSign(item, false)}
                        className="inline-flex items-center gap-1 px-2.5 py-2 rounded-xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs font-bold text-slate-700 dark:text-slate-200 hover:border-indigo-400 transition"
                        title="Duplicate as a new sign without overwriting"
                      >
                        <Copy className="w-3.5 h-3.5" />
                        <span>Copy</span>
                      </button>
                      {!item.isTemplate && (
                        <button
                          type="button"
                          onClick={() => handleDuplicateSign(item, true)}
                          className="inline-flex items-center gap-1 px-2.5 py-2 rounded-xl bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-700 text-xs font-bold text-amber-800 dark:text-amber-300 hover:border-amber-400 transition"
                          title="Save a copy to your Reusable Sign Templates bar"
                        >
                          <LayoutTemplate className="w-3.5 h-3.5" />
                          <span>+ Template</span>
                        </button>
                      )}
                      <button
                        type="button"
                        disabled={isExporting}
                        onClick={() => handleTriggerGalleryExport(item, 'pdf')}
                        className="p-2 rounded-xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-emerald-700 dark:text-emerald-400 hover:border-emerald-400 transition"
                        title="Download Calibrated PDF"
                      >
                        <FileText className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        disabled={isExporting}
                        onClick={() => handleTriggerGalleryExport(item, 'print')}
                        className="p-2 rounded-xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:border-indigo-400 transition"
                        title="Print Sign"
                      >
                        <Printer className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      ) : (
        /* ====================================================================
           MAIN SIGN DESIGNER WORKSPACE
           ==================================================================== */
        <>
          {/* Starter Presets & Saved Reusable Templates Strip */}
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Sparkles className="w-4 h-4 text-amber-500" />
                <span className="text-xs font-extrabold uppercase tracking-wider text-slate-700 dark:text-slate-200">
                  Quick-Start Sign Layouts &amp; Reusable Templates
                </span>
              </div>
              {config.id && (
                <span className="text-[11px] font-bold text-indigo-600 dark:text-indigo-400">
                  Editing: {config.signName}
                </span>
              )}
            </div>

            <div className="flex flex-wrap gap-2">
              {BUILT_IN_SIGN_PRESETS.map((preset) => (
                <button
                  key={preset.id}
                  type="button"
                  onClick={() => {
                    const next = preset.build(activeTruck, menuItems);
                    setConfig(next);
                    notify('success', `Loaded "${preset.label}" starter layout.`);
                  }}
                  className="group text-left px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/50 hover:border-indigo-400 hover:bg-indigo-50/40 dark:hover:bg-indigo-950/30 transition"
                >
                  <div className="flex items-center gap-2">
                    <span className="text-xs font-extrabold text-slate-900 dark:text-white group-hover:text-indigo-600 dark:group-hover:text-indigo-400">
                      {preset.label}
                    </span>
                    <span className="px-1.5 py-0.5 rounded text-[9px] font-black bg-amber-100 dark:bg-amber-500/20 text-amber-800 dark:text-amber-300">
                      {preset.badge}
                    </span>
                  </div>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5 max-w-[230px] truncate">
                    {preset.description}
                  </p>
                </button>
              ))}

              {savedTemplates.map((tpl) => (
                <div
                  key={tpl.id}
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-amber-300/80 dark:border-amber-700 bg-amber-50/60 dark:bg-amber-950/30"
                >
                  <button
                    type="button"
                    onClick={() => setConfig(tpl)}
                    className="text-left"
                    title="Load Reusable Template"
                  >
                    <div className="text-xs font-extrabold text-slate-900 dark:text-white">
                      {tpl.signName}
                    </div>
                    <div className="text-[10px] font-bold text-amber-700 dark:text-amber-300">
                      Saved Template • {SIGN_PAPER_SPECS[tpl.paperSize]?.shortLabel}
                    </div>
                  </button>
                  <button
                    type="button"
                    onClick={() => handleDuplicateSign(tpl, false)}
                    title="Make a new event sign copy from this template"
                    className="p-1.5 rounded-lg bg-white dark:bg-slate-800 border border-amber-200 dark:border-amber-700 text-amber-700 dark:text-amber-300 hover:bg-amber-100 transition"
                  >
                    <Copy className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => handleDeleteSavedSign(tpl)}
                    title="Remove Template"
                    className="p-1 rounded-lg text-slate-400 hover:text-rose-600 transition"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
              ))}
            </div>
          </div>

          {/* 2-Column Workspace: Left Controls (7 cols) + Right Live Preview (5 cols) */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            {/* LEFT EDITOR CONTROLS */}
            <div className="lg:col-span-7 space-y-5">
              {/* SECTION 1: PAPER SIZE, ORIENTATION & VISUAL THEME */}
              <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl p-5 space-y-4">
                <div className="flex items-center justify-between">
                  <h3 className="text-sm font-black uppercase tracking-wider text-slate-900 dark:text-white">
                    1. Paper Size, Columns &amp; Theme
                  </h3>
                  <span className="text-xs font-bold text-indigo-600 dark:text-indigo-400">
                    {dims.widthIn}&quot; × {dims.heightIn}&quot; ({config.orientation})
                  </span>
                </div>

                {/* 3 Paper Sizes: 8.5x11, Legal 8.5x14, Tabloid 11x17 */}
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                  {(Object.keys(SIGN_PAPER_SPECS) as CustomSignPaperSize[]).map((sizeKey) => {
                    const spec = SIGN_PAPER_SPECS[sizeKey];
                    const active = config.paperSize === sizeKey;
                    return (
                      <button
                        key={sizeKey}
                        type="button"
                        onClick={() => updateConfig({ paperSize: sizeKey })}
                        className={`text-left p-3 rounded-2xl border transition ${
                          active
                            ? 'border-indigo-600 bg-indigo-50/70 dark:bg-indigo-950/40 ring-2 ring-indigo-500/30'
                            : 'border-slate-200 dark:border-slate-800 hover:border-slate-300 dark:hover:border-slate-700'
                        }`}
                      >
                        <div className="flex items-center justify-between">
                          <span className="text-sm font-black text-slate-900 dark:text-white">
                            {spec.shortLabel}
                          </span>
                          <span className="text-[10px] font-extrabold uppercase px-2 py-0.5 rounded-full bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300">
                            {sizeKey === 'letter'
                              ? 'Letter'
                              : sizeKey === 'legal'
                              ? 'Legal'
                              : 'Tabloid'}
                          </span>
                        </div>
                        <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-1 line-clamp-2">
                          {spec.description}
                        </p>
                      </button>
                    );
                  })}
                </div>

                {/* Orientation, Columns & Font Scale Row */}
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-1">
                  <div>
                    <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-400 mb-1">
                      Orientation
                    </label>
                    <div className="grid grid-cols-2 gap-1.5 bg-slate-100 dark:bg-slate-800 p-1 rounded-xl">
                      {(['portrait', 'landscape'] as CustomSignOrientation[]).map((ori) => (
                        <button
                          key={ori}
                          type="button"
                          onClick={() => updateConfig({ orientation: ori })}
                          className={`py-1.5 rounded-lg text-xs font-bold capitalize transition ${
                            config.orientation === ori
                              ? 'bg-white dark:bg-slate-900 text-indigo-600 dark:text-indigo-400 shadow-2xs'
                              : 'text-slate-600 dark:text-slate-400'
                          }`}
                        >
                          {ori}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div>
                    <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-400 mb-1">
                      Menu Columns
                    </label>
                    <div className="grid grid-cols-2 gap-1.5 bg-slate-100 dark:bg-slate-800 p-1 rounded-xl">
                      <button
                        type="button"
                        onClick={() => updateConfig({ columns: 1 })}
                        className={`inline-flex items-center justify-center gap-1 py-1.5 rounded-lg text-xs font-bold transition ${
                          config.columns === 1
                            ? 'bg-white dark:bg-slate-900 text-indigo-600 dark:text-indigo-400 shadow-2xs'
                            : 'text-slate-600 dark:text-slate-400'
                        }`}
                      >
                        <Rows3 className="w-3.5 h-3.5" />
                        <span>1 Col</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => updateConfig({ columns: 2 })}
                        className={`inline-flex items-center justify-center gap-1 py-1.5 rounded-lg text-xs font-bold transition ${
                          config.columns === 2
                            ? 'bg-white dark:bg-slate-900 text-indigo-600 dark:text-indigo-400 shadow-2xs'
                            : 'text-slate-600 dark:text-slate-400'
                        }`}
                      >
                        <Columns2 className="w-3.5 h-3.5" />
                        <span>2 Cols</span>
                      </button>
                    </div>
                  </div>

                  <div>
                    <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-400 mb-1">
                      Menu Text Size
                    </label>
                    <div className="grid grid-cols-4 gap-1 bg-slate-100 dark:bg-slate-800 p-1 rounded-xl">
                      {(
                        [
                          { id: 'compact', label: 'Sm' },
                          { id: 'balanced', label: 'Med' },
                          { id: 'large', label: 'Large' },
                          { id: 'xlarge', label: 'XL' }
                        ] as const
                      ).map((sc) => (
                        <button
                          key={sc.id}
                          type="button"
                          onClick={() => updateConfig({ fontScale: sc.id })}
                          className={`py-1.5 rounded-lg text-[11px] font-extrabold transition ${
                            config.fontScale === sc.id
                              ? 'bg-white dark:bg-slate-900 text-indigo-600 dark:text-indigo-400 shadow-2xs'
                              : 'text-slate-600 dark:text-slate-400'
                          }`}
                        >
                          {sc.label}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>

                {/* 6 Architectural Designer Templates */}
                <div className="pt-2 border-t border-slate-100 dark:border-slate-800 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <label className="text-[11px] font-black uppercase tracking-wider text-slate-700 dark:text-slate-300">
                      Studio Layout Architecture (6 Designer Templates)
                    </label>
                    <div className="flex items-center gap-3">
                      <label className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-600 dark:text-slate-300 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={Boolean(config.showHeroPhoto)}
                          onChange={(e) =>
                            updateConfig({
                              showHeroPhoto: e.target.checked,
                              heroPhotoUrl:
                                config.heroPhotoUrl ||
                                activeTruck.truckPhoto ||
                                activeTruck.foodPhotos?.[0] ||
                                ''
                            })
                          }
                          className="rounded border-slate-300 text-indigo-600"
                        />
                        <span>Header Photo Backdrop</span>
                      </label>
                      {config.showHeroPhoto && (
                        <button
                          type="button"
                          onClick={() => heroPhotoInputRef.current?.click()}
                          className="text-[11px] font-bold text-indigo-600 dark:text-indigo-400 hover:underline"
                        >
                          Upload Photo
                        </button>
                      )}
                      <label className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-600 dark:text-slate-300 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={config.showBorderFrame !== false}
                          onChange={(e) => updateConfig({ showBorderFrame: e.target.checked })}
                          className="rounded border-slate-300 text-indigo-600"
                        />
                        <span>Accent Frame</span>
                      </label>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-2.5">
                    {(Object.keys(STUDIO_TEMPLATES) as CustomSignTemplateId[]).map((tplKey) => {
                      const tpl = STUDIO_TEMPLATES[tplKey];
                      const active = activeTemplateId === tplKey;
                      const previewPal =
                        active ? activePalette : SIGN_COLOR_PALETTES[tpl.defaultPalette];
                      return (
                        <button
                          key={tplKey}
                          type="button"
                          onClick={() =>
                            updateConfig({
                              themeId: tplKey,
                              paletteId: config.paletteId || tpl.defaultPalette
                            })
                          }
                          className={`p-2.5 rounded-2xl border text-left flex items-center gap-2.5 transition ${
                            active
                              ? 'border-indigo-600 ring-2 ring-indigo-500/30 bg-indigo-50/60 dark:bg-indigo-950/40'
                              : 'border-slate-200 dark:border-slate-800 hover:border-slate-300 dark:hover:border-slate-700'
                          }`}
                        >
                          <TemplateWireframeIcon
                            templateId={tplKey}
                            primary={previewPal.primary}
                            accent={previewPal.accent}
                          />
                          <div className="min-w-0 flex-1">
                            <div className="text-xs font-black text-slate-900 dark:text-white leading-tight truncate">
                              {tpl.name}
                            </div>
                            <div className="text-[10px] font-bold text-indigo-600 dark:text-indigo-400 mt-0.5">
                              {tpl.vibe}
                            </div>
                            <div className="text-[10px] text-slate-500 dark:text-slate-400 truncate">
                              {tpl.fontDisplayLabel}
                            </div>
                          </div>
                        </button>
                      );
                    })}
                  </div>

                  {/* Curated Hospitality Color Palettes + Custom Client Brand Accent */}
                  <div className="space-y-1.5 pt-1">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <label className="text-[11px] font-bold text-slate-600 dark:text-slate-400">
                        Curated Color Palette
                      </label>
                      <div className="flex items-center gap-1.5">
                        <span className="text-[11px] font-semibold text-slate-500">
                          Custom Client Accent:
                        </span>
                        <input
                          type="color"
                          value={config.customAccentColor || activePalette.accent}
                          onChange={(e) => updateConfig({ customAccentColor: e.target.value })}
                          className="w-6 h-6 rounded cursor-pointer border border-slate-300"
                          title="Match any corporate client or wedding brand color"
                        />
                        {config.customAccentColor && (
                          <button
                            type="button"
                            onClick={() => updateConfig({ customAccentColor: '' })}
                            className="text-[10px] font-bold text-slate-500 hover:text-indigo-600"
                          >
                            Reset
                          </button>
                        )}
                      </div>
                    </div>

                    <div className="flex flex-wrap gap-1.5">
                      {(Object.keys(SIGN_COLOR_PALETTES) as SignColorPaletteId[]).map((palId) => {
                        const pal = SIGN_COLOR_PALETTES[palId];
                        const isSelected = activePalette.id === palId && !config.customAccentColor;
                        return (
                          <button
                            key={palId}
                            type="button"
                            onClick={() =>
                              updateConfig({ paletteId: palId, customAccentColor: '' })
                            }
                            className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl border text-[11px] font-bold transition ${
                              isSelected
                                ? 'border-indigo-600 bg-indigo-50/70 dark:bg-indigo-950/40 text-indigo-800 dark:text-indigo-200 ring-1 ring-indigo-500/30'
                                : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-300 hover:border-slate-300'
                            }`}
                          >
                            <span
                              className="w-3.5 h-3.5 rounded-full border border-black/15"
                              style={{ backgroundColor: pal.primary }}
                            />
                            <span
                              className="w-3.5 h-3.5 rounded-full border border-black/15 -ml-2"
                              style={{ backgroundColor: pal.accent }}
                            />
                            <span>{pal.name}</span>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                </div>
              </div>

              {/* SECTION 2: TRUCK LOGO & CLIENT LOGO CO-BRANDING */}
              <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl p-5 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h3 className="text-sm font-black uppercase tracking-wider text-slate-900 dark:text-white">
                    2. Truck Logo &amp; Client Logo Co-Branding
                  </h3>
                  <span className="text-[11px] font-semibold text-slate-500">
                    Supports transparent PNG, SVG, JPG &amp; WebP
                  </span>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {/* Truck Logo Card */}
                  <div className="p-4 rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-950/40 space-y-3">
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-2">
                        <TruckIcon className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />
                        <span className="text-xs font-extrabold text-slate-900 dark:text-white">
                          Truck Logo
                        </span>
                      </div>
                      <label className="inline-flex items-center gap-1.5 text-xs font-bold text-slate-700 dark:text-slate-300 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={config.showTruckLogo}
                          onChange={(e) => updateConfig({ showTruckLogo: e.target.checked })}
                          className="rounded border-slate-300 text-indigo-600"
                        />
                        <span>Show</span>
                      </label>
                    </div>

                    <div className="flex items-center gap-3">
                      <div className="w-14 h-14 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 flex items-center justify-center overflow-hidden shrink-0">
                        {config.truckLogoUrl ? (
                          <img
                            src={config.truckLogoUrl}
                            alt="Truck Logo"
                            className="w-full h-full object-contain p-1"
                          />
                        ) : (
                          <ImageIcon className="w-5 h-5 text-slate-300" />
                        )}
                      </div>
                      <div className="flex-1 space-y-1.5">
                        <button
                          type="button"
                          onClick={() => truckLogoInputRef.current?.click()}
                          className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs font-bold text-slate-700 dark:text-slate-200 hover:border-indigo-400 transition"
                        >
                          <Upload className="w-3.5 h-3.5" />
                          <span>Upload Custom Logo</span>
                        </button>
                        {(activeTruck.logo || activeTruck.profileImage) &&
                          config.truckLogoUrl !== (activeTruck.logo || activeTruck.profileImage) && (
                            <button
                              type="button"
                              onClick={() =>
                                updateConfig({
                                  truckLogoUrl: activeTruck.logo || activeTruck.profileImage || '',
                                  showTruckLogo: true
                                })
                              }
                              className="text-[11px] font-bold text-indigo-600 hover:underline"
                            >
                              Reset to Profile Logo
                            </button>
                          )}
                      </div>
                    </div>
                  </div>

                  {/* Client / Event Partner Logo Card */}
                  <div className="p-4 rounded-2xl border border-amber-200/80 dark:border-amber-800/60 bg-amber-50/40 dark:bg-amber-950/20 space-y-3">
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-2">
                        <Building2 className="w-4 h-4 text-amber-600 dark:text-amber-400" />
                        <span className="text-xs font-extrabold text-slate-900 dark:text-white">
                          Client / Event Logo
                        </span>
                      </div>
                      <label className="inline-flex items-center gap-1.5 text-xs font-bold text-slate-700 dark:text-slate-300 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={config.showClientLogo}
                          onChange={(e) => updateConfig({ showClientLogo: e.target.checked })}
                          className="rounded border-slate-300 text-amber-600"
                        />
                        <span>Show</span>
                      </label>
                    </div>

                    <div className="flex items-center gap-3">
                      <div className="w-14 h-14 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 flex items-center justify-center overflow-hidden shrink-0">
                        {config.clientLogoUrl ? (
                          <img
                            src={config.clientLogoUrl}
                            alt="Client Logo"
                            className="w-full h-full object-contain p-1"
                          />
                        ) : (
                          <Building2 className="w-5 h-5 text-slate-300" />
                        )}
                      </div>
                      <div className="flex-1 space-y-1.5">
                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => clientLogoInputRef.current?.click()}
                            className="flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-xl bg-amber-500 hover:bg-amber-600 text-slate-950 text-xs font-extrabold transition"
                          >
                            <Upload className="w-3.5 h-3.5" />
                            <span>Upload Client Logo</span>
                          </button>
                          {config.clientLogoUrl && (
                            <button
                              type="button"
                              onClick={() =>
                                updateConfig({ clientLogoUrl: '', showClientLogo: false })
                              }
                              className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600"
                              title="Remove Client Logo"
                            >
                              <X className="w-4 h-4" />
                            </button>
                          )}
                        </div>
                        <input
                          type="text"
                          value={config.clientName || ''}
                          onChange={(e) => updateConfig({ clientName: e.target.value })}
                          placeholder="Client / Host Name (e.g. Microsoft)"
                          className="w-full px-2.5 py-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs text-slate-900 dark:text-white"
                        />
                      </div>
                    </div>

                    <input
                      type="url"
                      value={
                        config.clientLogoUrl?.startsWith('data:')
                          ? ''
                          : config.clientLogoUrl || ''
                      }
                      onChange={(e) =>
                        updateConfig({
                          clientLogoUrl: e.target.value,
                          showClientLogo: Boolean(e.target.value.trim())
                        })
                      }
                      placeholder="Or paste client logo image URL (https://...)"
                      className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-[11px] text-slate-700 dark:text-slate-300"
                    />
                  </div>
                </div>

                {/* Logo Shape, Co-Branding Arrangement & Size */}
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-2 border-t border-slate-100 dark:border-slate-800">
                  <div>
                    <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-400 mb-1">
                      Logo Shape
                    </label>
                    <select
                      value={config.logoFrameStyle}
                      onChange={(e) =>
                        updateConfig({ logoFrameStyle: e.target.value as any })
                      }
                      className="w-full px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs font-bold text-slate-800 dark:text-slate-200"
                    >
                      <option value="contain_clean">Full Uncropped Fit</option>
                      <option value="rounded_card">Rounded White Badge</option>
                      <option value="circle">Circular Emblem</option>
                    </select>
                  </div>

                  <div>
                    <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-400 mb-1">
                      Header Placement
                    </label>
                    <select
                      value={config.coBrandingLayout}
                      onChange={(e) =>
                        updateConfig({ coBrandingLayout: e.target.value as any })
                      }
                      className="w-full px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs font-bold text-slate-800 dark:text-slate-200"
                    >
                      <option value="side_by_side">Centered Lockup (Truck × Client)</option>
                      <option value="split_corners">Split Left &amp; Right Corners</option>
                    </select>
                  </div>

                  <div>
                    <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-400 mb-1">
                      Logo Size ({Math.round((config.logoScale || 1.2) * 100)}%)
                    </label>
                    <input
                      type="range"
                      min="0.7"
                      max="1.65"
                      step="0.05"
                      value={config.logoScale || 1.2}
                      onChange={(e) => updateConfig({ logoScale: Number(e.target.value) })}
                      className="w-full accent-indigo-600 mt-1.5"
                    />
                  </div>
                </div>
              </div>

              {/* SECTION 3: SIGN HEADLINE, EVENT DETAILS & FOOTER / QR */}
              <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl p-5 space-y-3.5">
                <h3 className="text-sm font-black uppercase tracking-wider text-slate-900 dark:text-white">
                  3. Sign Headline, Private Event Welcome &amp; Footer
                </h3>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-400 mb-1">
                      Internal Sign Name (for Gallery)
                    </label>
                    <input
                      type="text"
                      value={config.signName}
                      onChange={(e) => updateConfig({ signName: e.target.value })}
                      placeholder="e.g. Microsoft Campus Private Lunch"
                      className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs font-bold text-slate-900 dark:text-white"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-400 mb-1">
                      Top Eyebrow Badge (Optional)
                    </label>
                    <input
                      type="text"
                      value={config.eyebrowText}
                      onChange={(e) => updateConfig({ eyebrowText: e.target.value })}
                      placeholder="e.g. PRIVATE CATERING MENU"
                      className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs font-bold text-slate-900 dark:text-white"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-400 mb-1">
                      Main Sign Headline
                    </label>
                    <input
                      type="text"
                      value={config.headlineText}
                      onChange={(e) => updateConfig({ headlineText: e.target.value })}
                      placeholder="e.g. Gourminis or Welcome Team!"
                      className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs font-bold text-slate-900 dark:text-white"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-400 mb-1">
                      Subtitle / Date / Tagline
                    </label>
                    <input
                      type="text"
                      value={config.subheadlineText}
                      onChange={(e) => updateConfig({ subheadlineText: e.target.value })}
                      placeholder="e.g. Grilled Sandwiches • Salads • House Soups"
                      className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs text-slate-900 dark:text-white"
                    />
                  </div>
                </div>

                <div>
                  <div className="flex flex-wrap items-center justify-between gap-2 mb-1">
                    <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-400">
                      Event Welcome / Special Promo Callout Box (Optional)
                    </label>
                    {Array.isArray(activeTruck.promoCodes) && activeTruck.promoCodes.length > 0 && (
                      <select
                        value=""
                        onChange={(e) => {
                          const found = activeTruck.promoCodes?.find((p) => p.id === e.target.value);
                          if (found) {
                            updateConfig({
                              announcementBody: `${found.headline || 'Special Offer'} — Use Promo Code "${found.code}"${
                                found.finePrint ? ` (${found.finePrint})` : ''
                              }`
                            });
                          }
                        }}
                        className="px-2 py-1 rounded-lg border border-amber-300 dark:border-amber-700 bg-amber-50 dark:bg-amber-950/40 text-[10px] font-bold text-amber-900 dark:text-amber-300"
                      >
                        <option value="">+ Pull Active Coupon from Special Offers...</option>
                        {activeTruck.promoCodes.map((p) => (
                          <option key={p.id} value={p.id}>
                            {p.code} — {p.headline}
                          </option>
                        ))}
                      </select>
                    )}
                  </div>
                  <textarea
                    rows={2}
                    value={config.announcementBody || ''}
                    onChange={(e) => updateConfig({ announcementBody: e.target.value })}
                    placeholder="Leave blank for standard menu boards, or add a private event note (e.g. 'Complimentary lunch hosted by Acme Corp — pick any sandwich & side!')"
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs text-slate-900 dark:text-white"
                  />
                </div>

                <div>
                  <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-400 mb-1">
                    Footer Note (Allergy / Website / Hours)
                  </label>
                  <input
                    type="text"
                    value={config.footerText}
                    onChange={(e) => updateConfig({ footerText: e.target.value })}
                    placeholder="Please notify crew of any allergies."
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs text-slate-900 dark:text-white"
                  />
                </div>
              </div>

              {/* SECTION 4: QR CODE & LIVE SCAN ANALYTICS INTEGRATION (LIKE LABEL STUDIO) */}
              <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl p-5 space-y-3.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <QrCode className="w-4 h-4 text-amber-500" />
                    <h3 className="text-sm font-black uppercase tracking-wider text-slate-900 dark:text-white">
                      4. QR Code &amp; Tracked Scan Link
                    </h3>
                  </div>

                  <div className="flex items-center gap-3">
                    {config.showQrCode && config.qrTracked && (
                      <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-emerald-100 dark:bg-emerald-500/20 text-emerald-700 dark:text-emerald-300 text-[10px] font-black">
                        <CheckCircle2 className="w-3 h-3" />
                        <span>Tracked in QR Studio</span>
                      </span>
                    )}
                    <label className="inline-flex items-center gap-1.5 text-xs font-extrabold text-slate-800 dark:text-slate-200 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={config.showQrCode}
                        onChange={(e) => updateConfig({ showQrCode: e.target.checked })}
                        className="rounded border-slate-300 text-indigo-600"
                      />
                      <span>Include QR Code on Sign</span>
                    </label>
                  </div>
                </div>

                {config.showQrCode && (
                  <div className="p-4 rounded-2xl bg-indigo-50/60 dark:bg-indigo-950/30 border border-indigo-200/80 dark:border-indigo-800/60 space-y-3">
                    {/* Quick Destination Presets */}
                    <div>
                      <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-300 mb-1.5">
                        Quick QR Destination Preset:
                      </label>
                      <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5">
                        {(
                          [
                            { id: 'menu', label: 'Live Menu' },
                            { id: 'review', label: 'Customer Reviews' },
                            { id: 'catering', label: 'Catering Form' },
                            { id: 'custom', label: 'Custom Link' }
                          ] as const
                        ).map((p) => (
                          <button
                            key={p.id}
                            type="button"
                            onClick={() => applyQrPresetDestination(p.id)}
                            className={`py-1.5 px-2.5 rounded-xl text-xs font-bold border transition ${
                              (config.qrPresetType || 'menu') === p.id
                                ? 'bg-indigo-600 text-white border-indigo-600'
                                : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300'
                            }`}
                          >
                            {p.label}
                          </button>
                        ))}
                      </div>
                    </div>

                    {/* Link Existing Tracked QR from QR Code Studio */}
                    {qrAssets.length > 0 && (
                      <div>
                        <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-300 mb-1">
                          Or Link Existing Tracked QR Asset from QR Code Studio ({qrAssets.length}):
                        </label>
                        <select
                          value={config.qrAssetId || ''}
                          onChange={(e) => {
                            const found = qrAssets.find((q) => q.id === e.target.value);
                            if (found) {
                              updateConfig({
                                showQrCode: true,
                                qrAssetId: found.id,
                                qrAssetTitle: found.posterTitle,
                                qrUrl: found.scanUrl || found.destinationUrl,
                                qrDestinationUrl: found.destinationUrl,
                                qrCaption: found.posterTitle || 'Scan for Live Menu',
                                qrTracked: true
                              });
                            }
                          }}
                          className="w-full px-3 py-2 rounded-xl border border-amber-300 dark:border-amber-700 bg-white dark:bg-slate-900 text-xs font-bold text-slate-800 dark:text-slate-200"
                        >
                          <option value="">— Select Saved QR Studio Asset —</option>
                          {qrAssets.map((q) => (
                            <option key={q.id} value={q.id}>
                              {q.posterTitle} ({q.totalScans || 0} scans) — {q.destinationUrl || q.scanUrl}
                            </option>
                          ))}
                        </select>
                      </div>
                    )}

                    {/* Target URL & Caption + 1-Click Track in QR Studio */}
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                      <div>
                        <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-300 mb-1">
                          QR Target Link
                        </label>
                        <input
                          type="text"
                          value={config.qrDestinationUrl || config.qrUrl || ''}
                          onChange={(e) =>
                            updateConfig({
                              qrPresetType: 'custom',
                              qrDestinationUrl: e.target.value,
                              qrUrl: e.target.value,
                              qrTracked: false,
                              qrAssetId: undefined
                            })
                          }
                          placeholder="https://..."
                          className="w-full px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs text-slate-900 dark:text-white"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-300 mb-1">
                          QR Call-to-Action Caption
                        </label>
                        <input
                          type="text"
                          value={config.qrCaption || ''}
                          onChange={(e) => updateConfig({ qrCaption: e.target.value })}
                          placeholder="Scan for Live Menu & Allergens"
                          className="w-full px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs text-slate-900 dark:text-white"
                        />
                      </div>
                    </div>

                    {/* Placement, Size & Register Tracked Asset Button */}
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 pt-1 items-end">
                      <div>
                        <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-300 mb-1">
                          QR Placement on Sign
                        </label>
                        <select
                          value={config.qrPlacement || 'footer_right'}
                          onChange={(e) =>
                            updateConfig({ qrPlacement: e.target.value as any })
                          }
                          className="w-full px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-bold text-slate-800 dark:text-slate-200"
                        >
                          <option value="footer_right">Footer Right Corner</option>
                          <option value="footer_center">Footer Centered</option>
                          <option value="spotlight_body">Center Spotlight Card</option>
                        </select>
                      </div>

                      <div>
                        <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-300 mb-1">
                          QR Size
                        </label>
                        <select
                          value={config.qrSize || 'standard'}
                          onChange={(e) => updateConfig({ qrSize: e.target.value as any })}
                          className="w-full px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-bold text-slate-800 dark:text-slate-200"
                        >
                          <option value="compact">Compact</option>
                          <option value="standard">Standard</option>
                          <option value="large">Large Scan Target</option>
                        </select>
                      </div>

                      <button
                        type="button"
                        disabled={isRegisteringQr}
                        onClick={handleRegisterSignQrInStudio}
                        className="inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl bg-amber-500 hover:bg-amber-600 text-slate-950 text-xs font-black transition disabled:opacity-45"
                        title="Registers this QR code in QR Code Studio so every customer scan is tracked in real time!"
                      >
                        <QrCode className="w-3.5 h-3.5" />
                        <span>
                          {isRegisteringQr
                            ? 'Linking...'
                            : config.qrTracked
                            ? 'Re-Sync Tracked QR'
                            : 'Track Scans in QR Studio'}
                        </span>
                      </button>
                    </div>
                  </div>
                )}
              </div>

              {/* SECTION 5: MENU CATEGORIES & LIVE DATABASE DISH PICKER */}
              <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl p-5 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <h3 className="text-sm font-black uppercase tracking-wider text-slate-900 dark:text-white">
                      5. Menu Categories &amp; Database Dishes
                    </h3>
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      Add categories (e.g. Grilled Sandwiches, Salads, Soup) and pull dishes &amp; descriptions straight from your database.
                    </p>
                  </div>

                  {/* Global Show Prices / Show Descriptions / Show Allergens Toggles */}
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => updateConfig({ showPrices: !config.showPrices })}
                      className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-extrabold border transition ${
                        config.showPrices
                          ? 'bg-emerald-50 dark:bg-emerald-950/40 border-emerald-300 dark:border-emerald-700 text-emerald-800 dark:text-emerald-300'
                          : 'bg-slate-100 dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-400'
                      }`}
                      title="Turn off prices for hosted Private Event / Corporate Catering signs"
                    >
                      {config.showPrices ? (
                        <Eye className="w-3.5 h-3.5" />
                      ) : (
                        <EyeOff className="w-3.5 h-3.5" />
                      )}
                      <span>{config.showPrices ? 'Prices Shown' : 'Prices Hidden (Hosted)'}</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => updateConfig({ showDescriptions: !config.showDescriptions })}
                      className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-extrabold border transition ${
                        config.showDescriptions
                          ? 'bg-indigo-50 dark:bg-indigo-950/40 border-indigo-300 dark:border-indigo-700 text-indigo-800 dark:text-indigo-300'
                          : 'bg-slate-100 dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-400'
                      }`}
                    >
                      <span>{config.showDescriptions ? 'Descriptions On' : 'Descriptions Off'}</span>
                    </button>

                    <button
                      type="button"
                      onClick={() =>
                        updateConfig({ showAllergens: config.showAllergens === false ? true : false })
                      }
                      className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-extrabold border transition ${
                        config.showAllergens !== false
                          ? 'bg-amber-50 dark:bg-amber-950/40 border-amber-300 dark:border-amber-700 text-amber-800 dark:text-amber-300'
                          : 'bg-slate-100 dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-400'
                      }`}
                    >
                      <span>{config.showAllergens !== false ? 'Allergens On' : 'Allergens Off'}</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => openCustomAllergenManager()}
                      className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl text-xs font-extrabold border border-orange-300 dark:border-orange-700 bg-orange-50 dark:bg-orange-950/40 text-orange-800 dark:text-orange-300 hover:bg-orange-100 transition"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      <span>
                        Custom Allergens{customBadges.length > 0 ? ` (${customBadges.length})` : ''}
                      </span>
                    </button>
                  </div>
                </div>

                {/* Allergen Prefix Display Control */}
                {config.showAllergens !== false && (
                  <div className="flex flex-wrap items-center justify-between gap-2 px-3.5 py-2 rounded-xl bg-amber-50/60 dark:bg-amber-950/20 border border-amber-200/70 dark:border-amber-800/50 text-[11px]">
                    <span className="font-bold text-amber-900 dark:text-amber-300">
                      Allergen Label Prefix on Sign:
                    </span>
                    <div className="flex items-center gap-1.5">
                      {(
                        [
                          { val: 'Contains:', label: '"Contains:"' },
                          { val: 'Allergens:', label: '"Allergens:"' },
                          { val: '', label: 'Pills Only' }
                        ] as const
                      ).map((opt) => {
                        const currentPrefix =
                          config.allergenPrefix !== undefined ? config.allergenPrefix : 'Contains:';
                        const active = currentPrefix === opt.val;
                        return (
                          <button
                            key={opt.label}
                            type="button"
                            onClick={() => updateConfig({ allergenPrefix: opt.val })}
                            className={`px-2.5 py-1 rounded-lg font-extrabold transition ${
                              active
                                ? 'bg-amber-500 text-slate-950 shadow-2xs'
                                : 'bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 border border-amber-200 dark:border-slate-700'
                            }`}
                          >
                            {opt.label}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}

                {/* Meal Options Tagline Banner (Displayed Right Above 01 Grilled Sandwiches / Menu Categories) */}
                <div className="p-3.5 rounded-2xl bg-amber-50/70 dark:bg-amber-950/25 border border-amber-200/80 dark:border-amber-800/60 space-y-2">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <label className="text-xs font-extrabold text-slate-900 dark:text-white">
                      Meal Options Tagline (Displayed Above First Menu Category)
                    </label>
                    <div className="flex flex-wrap items-center gap-1">
                      {[
                        'Choose 2 Items',
                        'Choose 1 Entrée + 1 Side',
                        'Choose Any 1 Item',
                        'Choose 3 Items'
                      ].map((presetTagline) => (
                        <button
                          key={presetTagline}
                          type="button"
                          onClick={() => updateConfig({ mealOptionsTagline: presetTagline })}
                          className={`px-2 py-0.5 rounded-lg text-[10px] font-extrabold border transition ${
                            config.mealOptionsTagline === presetTagline
                              ? 'bg-amber-500 text-slate-950 border-amber-500'
                              : 'bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-300 border-amber-200 dark:border-slate-700 hover:border-amber-400'
                          }`}
                        >
                          {presetTagline}
                        </button>
                      ))}
                      {config.mealOptionsTagline && (
                        <button
                          type="button"
                          onClick={() => updateConfig({ mealOptionsTagline: '' })}
                          className="px-2 py-0.5 rounded-lg text-[10px] font-bold text-slate-500 hover:text-rose-600"
                        >
                          Clear
                        </button>
                      )}
                    </div>
                  </div>
                  <input
                    type="text"
                    value={config.mealOptionsTagline || ''}
                    onChange={(e) => updateConfig({ mealOptionsTagline: e.target.value })}
                    placeholder="e.g. Choose 2 Items (leave blank if not needed)"
                    className="w-full px-3 py-2 rounded-xl border border-amber-300/80 dark:border-amber-700 bg-white dark:bg-slate-900 text-xs font-bold text-slate-900 dark:text-white"
                  />
                </div>

                {/* Live Database Bulk Import Bar */}
                <div className="p-3.5 rounded-2xl bg-indigo-50/70 dark:bg-indigo-950/30 border border-indigo-200/80 dark:border-indigo-800/60 flex flex-wrap items-center justify-between gap-2.5">
                  <div className="flex items-center gap-2">
                    <Database className="w-4 h-4 text-indigo-600 dark:text-indigo-400 shrink-0" />
                    <span className="text-xs font-bold text-slate-800 dark:text-slate-200">
                      {activeTruck.name} Database:{' '}
                      <span className="text-indigo-600 dark:text-indigo-400 font-black">
                        {menuItems.length} Menu Items
                      </span>
                    </span>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    {databaseCategories.length > 0 && (
                      <select
                        value=""
                        onChange={(e) => handleImportDatabaseCategory(e.target.value)}
                        className="px-3 py-1.5 rounded-xl bg-white dark:bg-slate-900 border border-indigo-200 dark:border-indigo-700 text-xs font-bold text-slate-800 dark:text-slate-200"
                      >
                        <option value="">+ Import Category from Database...</option>
                        {databaseCategories.map(([catName, list]) => (
                          <option key={catName} value={catName}>
                            {catName} ({list.length} items)
                          </option>
                        ))}
                      </select>
                    )}

                    <button
                      type="button"
                      onClick={handleImportAllFromDatabase}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-extrabold transition"
                    >
                      <Utensils className="w-3.5 h-3.5" />
                      <span>Load Entire Live Menu</span>
                    </button>
                  </div>
                </div>

                {/* Quick-Add Category Chips (Grilled Sandwiches, Salads, Soup, etc.) + Custom Input */}
                <div className="space-y-2">
                  <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-400">
                    Quick-Add Category Section:
                  </label>
                  <div className="flex flex-wrap gap-1.5">
                    {QUICK_CATEGORY_SUGGESTIONS.map((catName) => (
                      <button
                        key={catName}
                        type="button"
                        onClick={() => addCategory(catName)}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-slate-100 dark:bg-slate-800 hover:bg-indigo-600 text-slate-700 dark:text-slate-200 hover:text-white text-[11px] font-bold transition"
                      >
                        <Plus className="w-3 h-3" />
                        <span>{catName}</span>
                      </button>
                    ))}
                  </div>

                  <div className="flex items-center gap-2 pt-1">
                    <input
                      type="text"
                      value={customCategoryInput}
                      onChange={(e) => setCustomCategoryInput(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' && customCategoryInput.trim()) {
                          e.preventDefault();
                          addCategory(customCategoryInput);
                          setCustomCategoryInput('');
                        }
                      }}
                      placeholder="Or type any custom category (e.g. Panini Press, Hot Pressed Wraps, Late Night Bites)..."
                      className="flex-1 px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs text-slate-900 dark:text-white"
                    />
                    <button
                      type="button"
                      onClick={() => {
                        if (!customCategoryInput.trim()) return;
                        addCategory(customCategoryInput);
                        setCustomCategoryInput('');
                      }}
                      className="inline-flex items-center gap-1 px-3.5 py-2 rounded-xl bg-slate-900 dark:bg-indigo-600 text-white text-xs font-extrabold hover:opacity-90 transition shrink-0"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      <span>Add Category</span>
                    </button>
                  </div>
                </div>

                {/* Category Cards List */}
                <div className="space-y-4 pt-2">
                  {config.categories.length === 0 && (
                    <div className="p-6 text-center rounded-2xl border-2 border-dashed border-slate-200 dark:border-slate-800 text-xs text-slate-500">
                      No menu categories on this sign yet — click a category chip above (like{' '}
                      <strong>+ Grilled Sandwiches</strong>, <strong>+ Salads</strong>, or{' '}
                      <strong>+ Soup</strong>) or leave empty for a pure announcement sign.
                    </div>
                  )}

                  {config.categories.map((cat, catIdx) => {
                    const isPickerOpen = openDbPickerCatId === cat.id;
                    const filteredDbMenu = menuItems.filter((m) => {
                      if (!dbPickerSearch.trim()) return true;
                      const q = dbPickerSearch.toLowerCase();
                      return (
                        m.name.toLowerCase().includes(q) ||
                        (m.description || '').toLowerCase().includes(q) ||
                        (m.category || '').toLowerCase().includes(q)
                      );
                    });

                    return (
                      <div
                        key={cat.id}
                        className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-950/40 p-4 space-y-3"
                      >
                        {/* Category Header Controls */}
                        <div className="flex flex-wrap items-center gap-2">
                          <input
                            type="text"
                            value={cat.title}
                            onChange={(e) => updateCategory(cat.id, { title: e.target.value })}
                            placeholder="Category Title (e.g. Grilled Sandwiches)"
                            className="flex-1 min-w-[180px] px-3 py-1.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm font-black text-slate-900 dark:text-white"
                          />
                          <input
                            type="text"
                            value={cat.subtitle || ''}
                            onChange={(e) => updateCategory(cat.id, { subtitle: e.target.value })}
                            placeholder="Category note (optional)"
                            className="flex-1 min-w-[160px] px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs text-slate-700 dark:text-slate-300"
                          />

                          <div className="flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => moveCategory(catIdx, -1)}
                              disabled={catIdx === 0}
                              className="p-1.5 rounded-lg bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 disabled:opacity-35"
                              title="Move Category Up"
                            >
                              <ChevronUp className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => moveCategory(catIdx, 1)}
                              disabled={catIdx === config.categories.length - 1}
                              className="p-1.5 rounded-lg bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 disabled:opacity-35"
                              title="Move Category Down"
                            >
                              <ChevronDown className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => removeCategory(cat.id)}
                              className="p-1.5 rounded-lg bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-rose-600 hover:bg-rose-50"
                              title="Remove Category"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </div>

                        {/* Pull From Database Dropdown + Multi-Pick Button + Custom Dish Button */}
                        <div className="flex flex-wrap items-center gap-2">
                          {menuItems.length > 0 && (
                            <>
                              <select
                                value=""
                                onChange={(e) => {
                                  const found = menuItems.find((m) => m.id === e.target.value);
                                  if (found) {
                                    addDatabaseDishToCategory(cat.id, found);
                                  }
                                }}
                                className="flex-1 min-w-[210px] px-3 py-1.5 rounded-xl border border-indigo-300 dark:border-indigo-700 bg-white dark:bg-slate-900 text-xs font-bold text-slate-800 dark:text-slate-200"
                              >
                                <option value="">
                                  + Quick-Pull Dish &amp; Description from Database...
                                </option>
                                {menuItems.map((m) => (
                                  <option key={m.id} value={m.id}>
                                    {m.name}
                                    {m.category ? ` [${m.category}]` : ''}
                                    {m.price ? ` — $${Number(m.price).toFixed(2)}` : ''}
                                  </option>
                                ))}
                              </select>

                              <button
                                type="button"
                                onClick={() => {
                                  if (isPickerOpen) {
                                    setOpenDbPickerCatId(null);
                                  } else {
                                    setOpenDbPickerCatId(cat.id);
                                    setDbPickerSelectedIds([]);
                                    setDbPickerSearch('');
                                  }
                                }}
                                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-extrabold border transition ${
                                  isPickerOpen
                                    ? 'bg-indigo-600 text-white border-indigo-600'
                                    : 'bg-white dark:bg-slate-800 border-indigo-200 dark:border-indigo-700 text-indigo-700 dark:text-indigo-300 hover:bg-indigo-50'
                                }`}
                              >
                                <Database className="w-3.5 h-3.5" />
                                <span>Multi-Pick Dishes</span>
                              </button>
                            </>
                          )}

                          <button
                            type="button"
                            onClick={() => addCustomDishToCategory(cat.id)}
                            className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs font-bold text-slate-700 dark:text-slate-200 hover:border-slate-400 transition"
                          >
                            <Plus className="w-3.5 h-3.5" />
                            <span>Custom Dish</span>
                          </button>
                        </div>

                        {/* Multi-Select Database Dish Drawer */}
                        {isPickerOpen && (
                          <div className="p-3.5 rounded-2xl bg-white dark:bg-slate-900 border-2 border-indigo-400/70 space-y-2.5 shadow-md">
                            <div className="flex items-center justify-between gap-2">
                              <span className="text-xs font-black text-indigo-700 dark:text-indigo-300">
                                Check Dishes to Pull into &ldquo;{cat.title}&rdquo; (Includes Description &amp; Price)
                              </span>
                              <button
                                type="button"
                                onClick={() => setOpenDbPickerCatId(null)}
                                className="text-slate-400 hover:text-slate-600"
                              >
                                <X className="w-4 h-4" />
                              </button>
                            </div>

                            <input
                              type="text"
                              value={dbPickerSearch}
                              onChange={(e) => setDbPickerSearch(e.target.value)}
                              placeholder="Search dishes by name, ingredient, or category..."
                              className="w-full px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs"
                            />

                            <div className="max-h-52 overflow-y-auto divide-y divide-slate-100 dark:divide-slate-800">
                              {filteredDbMenu.map((m) => {
                                const checked = dbPickerSelectedIds.includes(m.id);
                                return (
                                  <label
                                    key={m.id}
                                    className="flex items-start gap-2.5 py-2 px-1.5 hover:bg-slate-50 dark:hover:bg-slate-800/60 rounded-lg cursor-pointer"
                                  >
                                    <input
                                      type="checkbox"
                                      checked={checked}
                                      onChange={() =>
                                        setDbPickerSelectedIds((prev) =>
                                          checked
                                            ? prev.filter((id) => id !== m.id)
                                            : [...prev, m.id]
                                        )
                                      }
                                      className="mt-0.5 rounded border-slate-300 text-indigo-600"
                                    />
                                    <div className="flex-1 min-w-0">
                                      <div className="flex items-center justify-between gap-2">
                                        <span className="text-xs font-extrabold text-slate-900 dark:text-white">
                                          {m.name}
                                        </span>
                                        <span className="text-[11px] font-bold text-amber-600 dark:text-amber-400 shrink-0">
                                          {m.price ? `$${Number(m.price).toFixed(2)}` : ''}
                                        </span>
                                      </div>
                                      {m.description && (
                                        <p className="text-[11px] text-slate-500 dark:text-slate-400 line-clamp-1">
                                          {m.description}
                                        </p>
                                      )}
                                    </div>
                                  </label>
                                );
                              })}
                            </div>

                            <div className="flex items-center justify-end gap-2 pt-1">
                              <button
                                type="button"
                                onClick={() => setOpenDbPickerCatId(null)}
                                className="px-3 py-1.5 rounded-xl text-xs font-bold text-slate-600"
                              >
                                Cancel
                              </button>
                              <button
                                type="button"
                                disabled={dbPickerSelectedIds.length === 0}
                                onClick={() => addBatchDatabaseDishesToCategory(cat.id)}
                                className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 disabled:opacity-40 text-white text-xs font-extrabold"
                              >
                                <Check className="w-3.5 h-3.5" />
                                <span>
                                  Add {dbPickerSelectedIds.length} Selected Dish
                                  {dbPickerSelectedIds.length === 1 ? '' : 'es'}
                                </span>
                              </button>
                            </div>
                          </div>
                        )}

                        {/* Dishes inside this Category */}
                        <div className="space-y-2.5">
                          {cat.items.map((item, itemIdx) => (
                            <div
                              key={item.id}
                              className="p-3 rounded-xl bg-white dark:bg-slate-900 border border-slate-200/90 dark:border-slate-800 space-y-2"
                            >
                              <div className="flex items-center gap-2">
                                <input
                                  type="text"
                                  value={item.name}
                                  onChange={(e) =>
                                    updateDish(cat.id, item.id, { name: e.target.value })
                                  }
                                  placeholder="Dish Name"
                                  className="flex-1 px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs font-extrabold text-slate-900 dark:text-white"
                                />
                                {config.showPrices && (
                                  <input
                                    type="text"
                                    value={item.price ?? ''}
                                    onChange={(e) =>
                                      updateDish(cat.id, item.id, { price: e.target.value })
                                    }
                                    placeholder="$ Price"
                                    className="w-20 px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs font-bold text-right text-slate-900 dark:text-white"
                                  />
                                )}
                                <button
                                  type="button"
                                  onClick={() => moveDish(cat.id, itemIdx, -1)}
                                  disabled={itemIdx === 0}
                                  className="p-1 text-slate-400 hover:text-slate-700 disabled:opacity-30"
                                  title="Move Up"
                                >
                                  <ChevronUp className="w-3.5 h-3.5" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => moveDish(cat.id, itemIdx, 1)}
                                  disabled={itemIdx === cat.items.length - 1}
                                  className="p-1 text-slate-400 hover:text-slate-700 disabled:opacity-30"
                                  title="Move Down"
                                >
                                  <ChevronDown className="w-3.5 h-3.5" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => removeDish(cat.id, item.id)}
                                  className="p-1 text-slate-400 hover:text-rose-600"
                                  title="Remove Dish"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              </div>

                              {config.showDescriptions && (
                                <textarea
                                  rows={2}
                                  value={item.description}
                                  onChange={(e) =>
                                    updateDish(cat.id, item.id, { description: e.target.value })
                                  }
                                  placeholder="Item description (ingredients, bread, dressing, sides)..."
                                  className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-[11px] text-slate-700 dark:text-slate-300"
                                />
                              )}

                              {/* Dietary / Feature Pills Toggle Row */}
                              <div className="flex flex-wrap items-center gap-1">
                                <span className="text-[10px] font-bold text-slate-400 mr-1">
                                  Tags:
                                </span>
                                {SIGN_DIETARY_TAG_OPTIONS.map((tag) => {
                                  const active = (item.dietaryTags || []).includes(tag.code);
                                  return (
                                    <button
                                      key={tag.code}
                                      type="button"
                                      onClick={() => toggleDishTag(cat.id, item, tag.code)}
                                      className={`px-2 py-0.5 rounded-full text-[10px] font-extrabold transition ${
                                        active
                                          ? 'ring-2 ring-indigo-500 shadow-2xs'
                                          : 'opacity-55 hover:opacity-100'
                                      }`}
                                      style={{ backgroundColor: tag.bg, color: tag.fg }}
                                    >
                                      {tag.code}
                                    </button>
                                  );
                                })}
                              </div>

                              {/* Allergen Warning Pills Toggle Row (Wheat, Tree Nuts, Milk, Soybean Oil, Eggs, Dairy + Custom Saved) */}
                              <div className="flex flex-wrap items-center gap-1 pt-1 border-t border-slate-100 dark:border-slate-800/80">
                                <span className="text-[10px] font-extrabold text-amber-700 dark:text-amber-400 mr-1">
                                  Allergens:
                                </span>
                                {SIGN_ALLERGEN_OPTIONS.filter(
                                  (a) =>
                                    a.primary ||
                                    expandedAllergenItemIds[item.id] ||
                                    (item.allergens || []).includes(a.id)
                                ).map((alg) => {
                                  const active = (item.allergens || []).includes(alg.id);
                                  return (
                                    <button
                                      key={alg.id}
                                      type="button"
                                      onClick={() => toggleDishAllergen(cat.id, item, alg.id)}
                                      className={`px-2 py-0.5 rounded-md text-[10px] font-extrabold transition ${
                                        active
                                          ? 'ring-2 ring-amber-600 shadow-2xs opacity-100'
                                          : 'opacity-55 hover:opacity-100'
                                      }`}
                                      style={{
                                        backgroundColor: alg.bg,
                                        color: alg.fg,
                                        border: `1px solid ${alg.border}`
                                      }}
                                    >
                                      {active ? '✓ ' : ''}
                                      {alg.label}
                                    </button>
                                  );
                                })}

                                {/* Saved Custom Allergens */}
                                {customBadges.map((cb) => {
                                  const active = (item.allergens || []).includes(cb.id);
                                  return (
                                    <button
                                      key={cb.id}
                                      type="button"
                                      onClick={() => toggleDishAllergen(cat.id, item, cb.id)}
                                      className={`px-2 py-0.5 rounded-md text-[10px] font-extrabold transition ${
                                        active
                                          ? 'ring-2 ring-amber-600 shadow-2xs opacity-100'
                                          : 'opacity-65 hover:opacity-100'
                                      }`}
                                      style={{
                                        backgroundColor: cb.bg,
                                        color: cb.fg,
                                        border: `1px solid ${cb.border}`
                                      }}
                                      title="Custom Saved Allergen"
                                    >
                                      {active ? '✓ ' : ''}
                                      {cb.label}
                                    </button>
                                  );
                                })}

                                <button
                                  type="button"
                                  onClick={() =>
                                    setExpandedAllergenItemIds((prev) => ({
                                      ...prev,
                                      [item.id]: !prev[item.id]
                                    }))
                                  }
                                  className="px-2 py-0.5 rounded-md text-[10px] font-bold bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200 transition"
                                >
                                  {expandedAllergenItemIds[item.id] ? 'Less' : '+ More'}
                                </button>

                                <button
                                  type="button"
                                  onClick={() =>
                                    openCustomAllergenManager({ catId: cat.id, itemId: item.id })
                                  }
                                  className="inline-flex items-center gap-0.5 px-2 py-0.5 rounded-md text-[10px] font-extrabold bg-orange-100 dark:bg-orange-950/50 text-orange-800 dark:text-orange-300 border border-orange-300 dark:border-orange-700 hover:bg-orange-200 transition"
                                  title="Add & save a new custom allergen for future use"
                                >
                                  <Plus className="w-2.5 h-2.5" />
                                  <span>Custom</span>
                                </button>
                              </div>
                            </div>
                          ))}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>

            {/* RIGHT LIVE WYSIWYG PREVIEW, SAVE & CALIBRATED PRINT/PDF PANEL */}
            <div className="lg:col-span-5 lg:sticky lg:top-4 space-y-4">
              <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl p-5 space-y-4 shadow-sm">
                {/* Preview Header Info */}
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h3 className="text-sm font-black text-slate-900 dark:text-white">
                      Live Print-Calibrated Sign Preview
                    </h3>
                    <p className="text-[11px] font-semibold text-slate-500">
                      {SIGN_PAPER_SPECS[config.paperSize].name} •{' '}
                      <span className="capitalize">{config.orientation}</span> •{' '}
                      {config.categories.length} Categories • {totalItemsOnSign} Dishes
                    </p>
                  </div>
                  <span className="px-2.5 py-1 rounded-full text-[10px] font-black bg-emerald-100 dark:bg-emerald-500/20 text-emerald-800 dark:text-emerald-300">
                    100% WYSIWYG
                  </span>
                </div>

                {/* Scaled Paper Canvas (True Live Google Fonts & High-End Studio CSS) */}
                <div
                  ref={previewWrapRef}
                  className="bg-slate-100 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-2xl p-3 flex items-center justify-center overflow-hidden"
                >
                  <div
                    className="shadow-2xl rounded-xs overflow-hidden bg-white ring-1 ring-slate-300 dark:ring-slate-700 shrink-0"
                    style={{
                      width: Math.round(dims.canvasWidth * livePreviewScale),
                      height: Math.round(dims.canvasHeight * livePreviewScale)
                    }}
                  >
                    <div
                      style={{
                        width: dims.canvasWidth,
                        height: dims.canvasHeight,
                        transform: `scale(${livePreviewScale})`,
                        transformOrigin: 'top left',
                        pointerEvents: 'none'
                      }}
                    >
                      <CustomSignRenderer config={config} assets={resolvedAssets} />
                    </div>
                  </div>
                </div>

                {/* Save / Save As New Sign / Save As Template Row */}
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 pt-1">
                  <button
                    type="button"
                    disabled={isSaving}
                    onClick={handleDirectSave}
                    className="inline-flex items-center justify-center gap-1.5 px-3 py-2.5 rounded-xl bg-slate-900 dark:bg-white text-white dark:text-slate-900 text-xs font-extrabold hover:opacity-90 transition"
                  >
                    <Save className="w-3.5 h-3.5" />
                    <span>{config.id ? 'Save (Update)' : 'Save Sign'}</span>
                  </button>

                  <button
                    type="button"
                    disabled={isSaving}
                    onClick={() => openSaveAsModal(false)}
                    className="inline-flex items-center justify-center gap-1.5 px-3 py-2.5 rounded-xl bg-indigo-50 dark:bg-indigo-950/50 border border-indigo-200 dark:border-indigo-700 text-indigo-700 dark:text-indigo-300 text-xs font-extrabold hover:bg-indigo-100 transition"
                  >
                    <Copy className="w-3.5 h-3.5" />
                    <span>Save As New Sign...</span>
                  </button>

                  <button
                    type="button"
                    disabled={isSaving}
                    onClick={() => openSaveAsModal(true)}
                    className="inline-flex items-center justify-center gap-1.5 px-3 py-2.5 rounded-xl bg-amber-50 dark:bg-amber-950/40 border border-amber-300 dark:border-amber-700 text-amber-800 dark:text-amber-300 text-xs font-extrabold hover:bg-amber-100 transition"
                  >
                    <LayoutTemplate className="w-3.5 h-3.5" />
                    <span>Save As Template...</span>
                  </button>
                </div>

                {/* Primary Print & Calibrated PDF Actions */}
                <div className="grid grid-cols-2 gap-2.5 pt-1 border-t border-slate-100 dark:border-slate-800">
                  <button
                    type="button"
                    disabled={isExporting}
                    onClick={handlePrintDirect}
                    className="inline-flex items-center justify-center gap-2 px-4 py-3 rounded-2xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-black shadow-sm transition"
                  >
                    <Printer className="w-4 h-4" />
                    <span>Print {SIGN_PAPER_SPECS[config.paperSize].shortLabel}</span>
                  </button>

                  <button
                    type="button"
                    disabled={isExporting}
                    onClick={handleExportPdf}
                    className="inline-flex items-center justify-center gap-2 px-4 py-3 rounded-2xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-black shadow-sm transition"
                  >
                    <FileText className="w-4 h-4" />
                    <span>Download PDF</span>
                  </button>
                </div>

                {/* Secondary PNG, SVG & Email Sign Proof Actions */}
                <div className="grid grid-cols-3 gap-2">
                  <button
                    type="button"
                    disabled={isExporting}
                    onClick={handleExportPng}
                    className="inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-200 text-xs font-bold transition"
                  >
                    <Download className="w-3.5 h-3.5 text-emerald-600" />
                    <span>PNG</span>
                  </button>

                  <button
                    type="button"
                    disabled={isExporting}
                    onClick={handleExportSvg}
                    className="inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-200 text-xs font-bold transition"
                  >
                    <Download className="w-3.5 h-3.5 text-purple-600" />
                    <span>Vector SVG</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setEmailRecipient(currentUser?.email || '');
                      setIsEmailModalOpen(true);
                    }}
                    className="inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-200 text-xs font-bold transition"
                  >
                    <Mail className="w-3.5 h-3.5 text-indigo-600" />
                    <span>Email Proof</span>
                  </button>
                </div>
              </div>
            </div>
          </div>
        </>
      )}

      {/* ======================================================================
          SAVE AS NEW SIGN / REUSABLE TEMPLATE MODAL
         ====================================================================== */}
      {isSaveAsModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl max-w-md w-full p-6 space-y-4 shadow-2xl">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-black text-slate-900 dark:text-white">
                {saveAsIsTemplate ? 'Save As New Reusable Template' : 'Save As New Sign Copy'}
              </h3>
              <button
                type="button"
                onClick={() => setIsSaveAsModalOpen(false)}
                className="text-slate-400 hover:text-slate-600"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <p className="text-xs text-slate-600 dark:text-slate-400">
              Creates a brand-new record in your gallery without overwriting any existing sign or template.
            </p>

            <div>
              <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                New Sign / Template Name
              </label>
              <input
                type="text"
                value={saveAsName}
                onChange={(e) => setSaveAsName(e.target.value)}
                autoFocus
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm font-bold text-slate-900 dark:text-white"
              />
            </div>

            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => setSaveAsIsTemplate(false)}
                className={`p-3 rounded-xl border text-left transition ${
                  !saveAsIsTemplate
                    ? 'border-indigo-600 bg-indigo-50/70 dark:bg-indigo-950/40'
                    : 'border-slate-200 dark:border-slate-800'
                }`}
              >
                <div className="text-xs font-extrabold text-slate-900 dark:text-white">
                  Saved Gallery Sign
                </div>
                <div className="text-[11px] text-slate-500 mt-0.5">
                  For a specific event or menu version
                </div>
              </button>

              <button
                type="button"
                onClick={() => setSaveAsIsTemplate(true)}
                className={`p-3 rounded-xl border text-left transition ${
                  saveAsIsTemplate
                    ? 'border-amber-500 bg-amber-50/70 dark:bg-amber-950/40'
                    : 'border-slate-200 dark:border-slate-800'
                }`}
              >
                <div className="text-xs font-extrabold text-slate-900 dark:text-white">
                  Reusable Template
                </div>
                <div className="text-[11px] text-slate-500 mt-0.5">
                  Pinned to top bar for future events
                </div>
              </button>
            </div>

            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setIsSaveAsModalOpen(false)}
                className="px-4 py-2 rounded-xl text-xs font-bold text-slate-600 dark:text-slate-300"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={!saveAsName.trim() || isSaving}
                onClick={handleConfirmSaveAs}
                className="px-5 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-extrabold disabled:opacity-40"
              >
                {isSaving ? 'Saving...' : 'Create New Copy'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ======================================================================
          EMAIL SIGN PROOF MODAL
         ====================================================================== */}
      {isEmailModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl max-w-md w-full p-6 space-y-4 shadow-2xl">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-black text-slate-900 dark:text-white">
                Email Sign Proof
              </h3>
              <button
                type="button"
                onClick={() => setIsEmailModalOpen(false)}
                className="text-slate-400 hover:text-slate-600"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <p className="text-xs text-slate-600 dark:text-slate-400">
              Send a high-resolution proof of this {SIGN_PAPER_SPECS[config.paperSize].shortLabel}{' '}
              sign to yourself, an event planner/client for approval, or your print shop.
            </p>
            <div>
              <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                Recipient Email
              </label>
              <input
                type="email"
                value={emailRecipient}
                onChange={(e) => setEmailRecipient(e.target.value)}
                placeholder="client@company.com"
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm text-slate-900 dark:text-white"
              />
            </div>
            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setIsEmailModalOpen(false)}
                className="px-4 py-2 rounded-xl text-xs font-bold text-slate-600 dark:text-slate-300"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={!emailRecipient.trim() || isSendingEmail}
                onClick={handleSendSignEmail}
                className="inline-flex items-center gap-1.5 px-5 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-extrabold disabled:opacity-40"
              >
                <Mail className="w-3.5 h-3.5" />
                <span>{isSendingEmail ? 'Sending...' : 'Send Sign Email'}</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ======================================================================
          CUSTOM ALLERGENS MANAGER MODAL (SAVED PER TRUCK FOR FUTURE USE)
         ====================================================================== */}
      {isAllergenModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl max-w-lg w-full p-6 space-y-5 shadow-2xl max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="text-base font-black text-slate-900 dark:text-white">
                  Custom Allergen Buttons ({activeTruck.name})
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Save custom allergens once — they automatically appear on every sign &amp; kitchen label for future use.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setIsAllergenModalOpen(false)}
                className="text-slate-400 hover:text-slate-600"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSaveCustomAllergen} className="space-y-3.5 p-4 rounded-2xl bg-slate-50 dark:bg-slate-950/50 border border-slate-200 dark:border-slate-800">
              <div>
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                  {editingAllergenId ? 'Edit Allergen Label' : 'New Allergen Name'}
                </label>
                <input
                  type="text"
                  value={customAllergenLabel}
                  onChange={(e) => setCustomAllergenLabel(e.target.value)}
                  placeholder="e.g. Mustard, Pine Nuts, Garlic, Coconut, Sulfites..."
                  autoFocus
                  className="w-full px-3.5 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm font-bold text-slate-900 dark:text-white"
                />
              </div>

              <div>
                <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-400 mb-1.5">
                  Badge Color Theme
                </label>
                <div className="flex flex-wrap gap-1.5">
                  {CUSTOM_BADGE_COLOR_THEMES.map((t) => (
                    <button
                      key={t.id}
                      type="button"
                      onClick={() => setCustomAllergenThemeId(t.id)}
                      className={`px-2.5 py-1 rounded-lg text-[11px] font-extrabold transition ${
                        customAllergenThemeId === t.id
                          ? 'ring-2 ring-indigo-600 shadow-xs'
                          : 'opacity-70 hover:opacity-100'
                      }`}
                      style={{
                        backgroundColor: t.bg,
                        color: t.fg,
                        border: `1px solid ${t.border}`
                      }}
                    >
                      {t.name.split(' ')[0]}
                    </button>
                  ))}
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                <label className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-600 dark:text-slate-300 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={customAllergenAddContains}
                    onChange={(e) => setCustomAllergenAddContains(e.target.checked)}
                    className="rounded border-slate-300 text-indigo-600"
                  />
                  <span>Prefix pill with &ldquo;Contains:&rdquo;</span>
                </label>

                {customAllergenLabel.trim() && (() => {
                  const previewTheme =
                    CUSTOM_BADGE_COLOR_THEMES.find((t) => t.id === customAllergenThemeId) ||
                    CUSTOM_BADGE_COLOR_THEMES[1];
                  const previewText =
                    customAllergenAddContains && !/^contains\b/i.test(customAllergenLabel.trim())
                      ? `Contains: ${customAllergenLabel.trim()}`
                      : customAllergenLabel.trim();
                  return (
                    <span
                      className="px-2.5 py-0.5 rounded-md text-xs font-extrabold"
                      style={{
                        backgroundColor: previewTheme.bg,
                        color: previewTheme.fg,
                        border: `1px solid ${previewTheme.border}`
                      }}
                    >
                      {previewText}
                    </span>
                  );
                })()}
              </div>

              <div className="flex items-center justify-end gap-2 pt-1">
                {editingAllergenId && (
                  <button
                    type="button"
                    onClick={() => {
                      setEditingAllergenId(null);
                      setCustomAllergenLabel('');
                    }}
                    className="px-3 py-2 rounded-xl text-xs font-bold text-slate-600 dark:text-slate-300"
                  >
                    Cancel Edit
                  </button>
                )}
                <button
                  type="submit"
                  disabled={!customAllergenLabel.trim() || isSavingCustomAllergen}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-extrabold disabled:opacity-40"
                >
                  <Save className="w-3.5 h-3.5" />
                  <span>
                    {editingAllergenId
                      ? 'Update Custom Allergen'
                      : allergenTargetDish
                      ? 'Save & Add to Dish'
                      : 'Save Custom Allergen'}
                  </span>
                </button>
              </div>
            </form>

            {/* Saved Custom Allergens List */}
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <h4 className="text-xs font-black uppercase tracking-wider text-slate-700 dark:text-slate-300">
                  Saved Custom Allergens ({customBadges.length})
                </h4>
              </div>

              {customBadges.length === 0 ? (
                <p className="text-xs text-slate-500 py-4 text-center border border-dashed border-slate-200 dark:border-slate-800 rounded-2xl">
                  No custom allergens saved yet. Add one above (built-in buttons already include Wheat, Tree Nuts, Milk, Soybean Oil, Eggs &amp; Dairy).
                </p>
              ) : (
                <div className="space-y-1.5 max-h-52 overflow-y-auto pr-1">
                  {customBadges.map((cb) => (
                    <div
                      key={cb.id}
                      className="flex items-center justify-between gap-2 p-2.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950/40"
                    >
                      <span
                        className="px-2.5 py-0.5 rounded-md text-xs font-extrabold"
                        style={{
                          backgroundColor: cb.bg,
                          color: cb.fg,
                          border: `1px solid ${cb.border}`
                        }}
                      >
                        {cb.label}
                      </span>

                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => {
                            setEditingAllergenId(cb.id);
                            setCustomAllergenLabel(cb.label);
                            const matchedTheme = CUSTOM_BADGE_COLOR_THEMES.find(
                              (t) => t.bg === cb.bg && t.fg === cb.fg
                            );
                            if (matchedTheme) setCustomAllergenThemeId(matchedTheme.id);
                          }}
                          className="px-2.5 py-1 rounded-lg bg-slate-100 dark:bg-slate-800 text-[11px] font-bold text-slate-700 dark:text-slate-200 hover:bg-indigo-100"
                        >
                          Edit
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDeleteCustomAllergen(cb.id)}
                          className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40"
                          title="Delete Custom Allergen"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="flex justify-end pt-1">
              <button
                type="button"
                onClick={() => setIsAllergenModalOpen(false)}
                className="px-4 py-2 rounded-xl bg-slate-900 dark:bg-white text-white dark:text-slate-900 text-xs font-extrabold"
              >
                Done
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Off-Screen Unscaled 1:1 Studio Canvas for Razor-Sharp 240+ DPI PDF / PNG / Print Capture */}
      <div
        aria-hidden="true"
        style={{
          position: 'fixed',
          left: -100000,
          top: 0,
          pointerEvents: 'none',
          zIndex: -1
        }}
      >
        <CustomSignRenderer
          innerRef={exportNodeRef}
          config={config}
          assets={resolvedAssets}
        />
        {galleryExportJob && (
          <CustomSignRenderer
            innerRef={galleryExportNodeRef}
            config={galleryExportJob.sign}
            assets={galleryExportJob.assets}
          />
        )}
      </div>
    </div>
  );
};
