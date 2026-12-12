import React, { useState, useEffect, useMemo, useRef } from 'react';
import {
  Tag, Plus, Printer, Download, Save, Trash2, Check, X, QrCode, Sparkles,
  Layers, CheckCircle2, AlertCircle, SlidersHorizontal, Upload, RefreshCw,
  UtensilsCrossed, Percent, Calendar, Grid3X3, Mail, ExternalLink, Copy,
  AlignLeft, AlignCenter, Loader2, ChevronRight, Link2, Edit2, Settings
} from 'lucide-react';
import { Truck, MenuItem, TruckPromoCode } from '../../types';
import { useAuth } from '../../firebase';
import { menuItemService } from '../../services/menuItemService';
import { truckService } from '../../services/truckService';
import {
  kitchenLabelService,
  KitchenPrepPreset,
  DEFAULT_KITCHEN_PREP_PRESETS
} from '../../services/kitchenLabelService';
import { qrCodeService, SavedQrPoster } from '../../services/qrCodeService';
import { getProtectedQrUrlError } from '../../utils/qrUrlGuard';
import {
  LABEL_FORMAT_SPECS,
  LabelFormatId,
  LabelTypeId,
  LabelFontFamily,
  LabelTextAlign,
  SmartLabelConfig,
  ALLERGEN_PILLS,
  LabelBadgePreset,
  CUSTOM_BADGE_COLOR_THEMES,
  setRuntimeCustomBadgePresets,
  resolveBadgePreset,
  LABEL_ACCENT_COLORS,
  STORAGE_TEMP_OPTIONS,
  getStarterLabelTemplates,
  resolveLogoDataUrl,
  buildLabelSvg,
  convertSmartLabelToCustomElements,
  formatShortDate,
  unifiedLabelEngine
} from '../../services/unifiedLabelEngine';
import { CustomLabelCanvasEditor } from './CustomLabelCanvasEditor';

export interface KitchenLabelStudioProps {
  truck: Truck;
  trucks?: Truck[];
  onNavigateToQrStudio?: () => void;
  initialView?: 'gallery' | 'editor' | 'designer';
}

interface SheetQueueItem {
  queueId: string;
  label: SmartLabelConfig;
  copies: number;
}

function addDaysIso(baseDateIso: string, days: number): string {
  const base = baseDateIso ? new Date(`${baseDateIso}T12:00:00`) : new Date();
  if (Number.isNaN(base.getTime())) {
    const d = new Date();
    d.setDate(d.getDate() + days);
    return d.toISOString().slice(0, 10);
  }
  base.setDate(base.getDate() + days);
  return base.toISOString().slice(0, 10);
}

function makeDefaultLabel(truck: Truck): SmartLabelConfig {
  const today = new Date().toISOString().slice(0, 10);
  const origin = typeof window !== 'undefined' ? window.location.origin : 'https://communityfoodtrucks.com';
  const menuUrl = `${origin}/trucks/${truck.id}?qr_action=menu#menu`;
  return {
    truckId: truck.id,
    truckName: truck.name,
    name: 'Sliced Deli Turkey',
    labelType: 'prep',
    formatId: 'avery_5160',
    fontFamily: 'sans',
    textAlign: 'left',
    accentColor: '#dc2626',
    showLogo: true,
    showBorder: true,
    logoUrl: truck.logo || truck.profileImage || '',
    itemName: 'Sliced Deli Turkey',
    prepDate: today,
    prepTime: '',
    expDate: addDaysIso(today, 7),
    storageTemp: 'Keep ≤ 38°F (Deli / Cooler)',
    staffInitials: 'JS',
    allergens: ['GF', 'DF'],
    itemSubtitle: 'Freshly made to order with local ingredients',
    priceText: '$12.99',
    wrapDateNote: `Made Fresh ${formatShortDate(today)}`,
    includeQr: false,
    qrHeadline: 'SCAN FOR MENU',
    qrSubtext: 'View daily truck stops, specials & order ahead',
    qrBadgeText: 'SCAN WITH CAMERA',
    qrPresetType: 'menu',
    qrTargetUrl: menuUrl,
    qrScanUrl: menuUrl,
    qrTracked: false,
    promoEyebrow: 'VIP CUSTOMER PERK',
    promoHeadline: '15% OFF NEXT ORDER',
    promoCode: 'FRESH15',
    promoFinePrint: `Valid through ${formatShortDate(addDaysIso(today, 30))} · Show at window`
  };
}

/**
 * Small reusable SVG label thumbnail renderer that automatically resolves the logo data URL.
 */
const LiveLabelSvgCard: React.FC<{
  label: SmartLabelConfig;
  formatId?: LabelFormatId;
  resolvedLogo: string;
  className?: string;
}> = ({ label, formatId, resolvedLogo, className = '' }) => {
  const svgMarkup = useMemo(
    () => buildLabelSvg(label, resolvedLogo, formatId || label.formatId),
    [label, resolvedLogo, formatId]
  );

  return (
    <div
      className={`w-full h-full bg-white overflow-hidden select-none [&>svg]:w-full [&>svg]:h-full [&>svg]:block ${className}`}
      dangerouslySetInnerHTML={{ __html: svgMarkup }}
    />
  );
};

export const KitchenLabelStudio: React.FC<KitchenLabelStudioProps> = ({
  truck,
  trucks = [],
  onNavigateToQrStudio
}) => {
  const { currentUser } = useAuth();
  const [selectedTruckId, setSelectedTruckId] = useState<string>(truck.id);
  const activeTruck = (trucks.length > 0 ? trucks.find((t) => t.id === selectedTruckId) : null) || truck;

  // Main Studio Tabs
  const [studioTab, setStudioTab] = useState<'designer' | 'sheet_mixer' | 'saved'>('designer');

  // Active Label Config
  const [config, setConfig] = useState<SmartLabelConfig>(() => makeDefaultLabel(activeTruck));
  const [resolvedLogoDataUrl, setResolvedLogoDataUrl] = useState<string>('');
  const [logoStatus, setLogoStatus] = useState<'loading' | 'ready' | 'none'>('none');
  const logoFileInputRef = useRef<HTMLInputElement>(null);

  // Saved Labels, Editable Prep Presets, Live Menu & Tracked QR Assets
  const [savedLabels, setSavedLabels] = useState<SmartLabelConfig[]>([]);
  const [loadingSaved, setLoadingSaved] = useState<boolean>(true);
  const [menuItems, setMenuItems] = useState<MenuItem[]>([]);
  const [qrAssets, setQrAssets] = useState<SavedQrPoster[]>([]);
  const [isRegisteringQr, setIsRegisteringQr] = useState<boolean>(false);
  const [qrUrlError, setQrUrlError] = useState<string | null>(null);

  // Editable Quick Kitchen Ingredient Presets
  const [prepPresets, setPrepPresets] = useState<KitchenPrepPreset[]>(DEFAULT_KITCHEN_PREP_PRESETS);
  const [isPresetModalOpen, setIsPresetModalOpen] = useState<boolean>(false);
  const [editingPresetId, setEditingPresetId] = useState<string | null>(null);
  const [presetNameInput, setPresetNameInput] = useState<string>('');
  const [presetDaysInput, setPresetDaysInput] = useState<number>(3);
  const [presetTempInput, setPresetTempInput] = useState<string>(STORAGE_TEMP_OPTIONS[1]);
  const [presetAllergensInput, setPresetAllergensInput] = useState<string[]>(['GF']);

  // Saved Custom Allergens & Freshness Badges
  const [customBadges, setCustomBadges] = useState<LabelBadgePreset[]>([]);
  const [isCustomBadgeModalOpen, setIsCustomBadgeModalOpen] = useState<boolean>(false);
  const [customBadgeLabelInput, setCustomBadgeLabelInput] = useState<string>('');
  const [customBadgePrefixContains, setCustomBadgePrefixContains] = useState<boolean>(true);
  const [customBadgeThemeId, setCustomBadgeThemeId] = useState<string>('allergen_red');
  const [allergenGroupTab, setAllergenGroupTab] = useState<'dietary_freshness' | 'contains_allergen' | 'custom'>('dietary_freshness');

  // Save As New Label / New Template Modal & Gallery Filter
  const [isSaveAsModalOpen, setIsSaveAsModalOpen] = useState<boolean>(false);
  const [saveAsNameInput, setSaveAsNameInput] = useState<string>('');
  const [saveAsTargetMode, setSaveAsTargetMode] = useState<'label' | 'template'>('template');
  const [savedGalleryFilter, setSavedGalleryFilter] = useState<'all' | 'labels' | 'templates'>('all');

  // Live Special Offers Coupon Sync
  const [truckPromoCodes, setTruckPromoCodes] = useState<TruckPromoCode[]>(activeTruck.promoCodes || []);
  const [isSavingCouponToOffers, setIsSavingCouponToOffers] = useState<boolean>(false);

  // Quick Single-Label Print Controls (Partial Sheet & Copies)
  const [startSlot, setStartSlot] = useState<number>(1);
  const [copyCount, setCopyCount] = useState<number>(30);
  const [fillRemaining, setFillRemaining] = useState<boolean>(true);

  // Sheet Mixer Queue & Skipped Slots
  const [sheetQueue, setSheetQueue] = useState<SheetQueueItem[]>([]);
  const [skippedSlots, setSkippedSlots] = useState<Set<number>>(new Set());
  const [addCopiesCount, setAddCopiesCount] = useState<number>(10);

  // Printer Alignment Calibration (saved in localStorage per format)
  const [showCalibration, setShowCalibration] = useState<boolean>(false);
  const [offsetXMm, setOffsetXMm] = useState<number>(() => {
    try {
      return Number(localStorage.getItem('cft_label_offset_x_mm') || '0') || 0;
    } catch {
      return 0;
    }
  });
  const [offsetYMm, setOffsetYMm] = useState<number>(() => {
    try {
      return Number(localStorage.getItem('cft_label_offset_y_mm') || '0') || 0;
    } catch {
      return 0;
    }
  });
  const [showCutGuides, setShowCutGuides] = useState<boolean>(false);

  // Action states
  const [isSaving, setIsSaving] = useState<boolean>(false);
  const [isPrinting, setIsPrinting] = useState<boolean>(false);
  const [isExportingPdf, setIsExportingPdf] = useState<boolean>(false);
  const [showEmailDrawer, setShowEmailDrawer] = useState<boolean>(false);
  const [emailRecipient, setEmailRecipient] = useState<string>(currentUser?.email || '');
  const [isEmailing, setIsEmailing] = useState<boolean>(false);
  const [toast, setToast] = useState<{ type: 'success' | 'error'; message: string } | null>(null);

  const spec = LABEL_FORMAT_SPECS[config.formatId];
  const starterTemplates = useMemo(() => getStarterLabelTemplates(activeTruck.name), [activeTruck.name]);

  const showToast = (type: 'success' | 'error', message: string) => {
    setToast({ type, message });
    setTimeout(() => setToast(null), 4000);
  };

  // Persist printer calibration offsets
  useEffect(() => {
    try {
      localStorage.setItem('cft_label_offset_x_mm', String(offsetXMm));
      localStorage.setItem('cft_label_offset_y_mm', String(offsetYMm));
    } catch {
      // ignore storage quota errors
    }
  }, [offsetXMm, offsetYMm]);

  // Sync active truck changes
  useEffect(() => {
    setConfig((prev) => ({
      ...prev,
      truckId: activeTruck.id,
      truckName: activeTruck.name,
      logoUrl: prev.logoUrl && prev.logoUrl.startsWith('data:image/') ? prev.logoUrl : activeTruck.logo || activeTruck.profileImage || ''
    }));
  }, [activeTruck.id, activeTruck.name, activeTruck.logo, activeTruck.profileImage]);

  // Clamp startSlot & copyCount when format switches between 5160 (30), 5163 (10), and Thermal (1)
  useEffect(() => {
    if (spec.isThermal) {
      setStartSlot(1);
      setCopyCount((prev) => (prev > 10 ? 10 : Math.max(1, prev)));
    } else {
      setStartSlot((prev) => Math.min(spec.perSheet, Math.max(1, prev)));
      if (fillRemaining) {
        setCopyCount(spec.perSheet);
      } else {
        setCopyCount((prev) => Math.min(spec.perSheet, Math.max(1, prev)));
      }
      setSkippedSlots((prev) => {
        const cleaned = new Set<number>();
        prev.forEach((s) => {
          if (s < spec.perSheet) cleaned.add(s);
        });
        return cleaned;
      });
    }
  }, [spec.id, spec.perSheet, spec.isThermal, fillRemaining]);

  // Resolve active logo to guaranteed base64 data URL via same-origin proxy
  useEffect(() => {
    let cancelled = false;
    const raw = config.logoUrl || activeTruck.logo || activeTruck.profileImage || '';
    if (!raw) {
      setResolvedLogoDataUrl('');
      setLogoStatus('none');
      return;
    }
    setLogoStatus('loading');
    resolveLogoDataUrl(raw).then((dataUrl) => {
      if (cancelled) return;
      setResolvedLogoDataUrl(dataUrl);
      setLogoStatus(dataUrl ? 'ready' : 'none');
    });
    return () => {
      cancelled = true;
    };
  }, [config.logoUrl, activeTruck.logo, activeTruck.profileImage]);

  // Subscribe to saved v2 labels for this truck
  useEffect(() => {
    if (!activeTruck.id) return;
    setLoadingSaved(true);
    const unsub = kitchenLabelService.subscribeToSmartLabels(activeTruck.id, (labels) => {
      setSavedLabels(labels);
      setLoadingSaved(false);
    });
    return () => unsub();
  }, [activeTruck.id]);

  // Load live truck menu catalog
  useEffect(() => {
    if (!activeTruck.id) return;
    menuItemService
      .getMenuByTruck(activeTruck.id)
      .then((items) => setMenuItems(items))
      .catch(() => setMenuItems([]));
  }, [activeTruck.id]);

  // Subscribe to Tracked QR Assets from QR Code Studio
  useEffect(() => {
    if (!activeTruck.id) return;
    const unsub = qrCodeService.subscribeToPosters([activeTruck.id], (posters) => {
      setQrAssets(posters);
    });
    return () => unsub();
  }, [activeTruck.id]);

  // Subscribe to per-truck editable Quick Kitchen Ingredient Presets
  useEffect(() => {
    if (!activeTruck.id) return;
    const unsub = kitchenLabelService.subscribeToPrepPresets(activeTruck.id, (list) => {
      setPrepPresets(list);
    });
    return () => unsub();
  }, [activeTruck.id]);

  // Subscribe to per-truck Saved Custom Allergens & Badges
  useEffect(() => {
    if (!activeTruck.id) return;
    const unsub = kitchenLabelService.subscribeToCustomBadges(activeTruck.id, (list) => {
      setCustomBadges(list);
      setRuntimeCustomBadgePresets(list);
    });
    return () => unsub();
  }, [activeTruck.id]);

  const allAvailableBadges = useMemo(
    () => [...customBadges, ...ALLERGEN_PILLS],
    [customBadges]
  );

  // Sync live coupon codes from activeTruck & auto-load ?promoCode= if jumped from Special Offers
  useEffect(() => {
    const codes = Array.isArray(activeTruck.promoCodes) ? activeTruck.promoCodes : [];
    setTruckPromoCodes(codes);

    if (typeof window !== 'undefined') {
      const params = new URLSearchParams(window.location.search);
      const jumpCode = params.get('promoCode');
      if (jumpCode) {
        const matched = codes.find((c) => (c.code || '').toUpperCase() === jumpCode.toUpperCase());
        if (matched) {
          setConfig((prev) => ({
            ...prev,
            labelType: 'promo',
            customMode: false,
            name: `${matched.code} Coupon Label`,
            promoCode: matched.code,
            promoHeadline: matched.headline,
            promoEyebrow: matched.eyebrow || 'VIP CUSTOMER PERK',
            promoFinePrint: matched.finePrint || (matched.expiresAt ? `Valid through ${matched.expiresAt}` : 'Show at window')
          }));
        }
      }
    }
  }, [activeTruck.id, activeTruck.promoCodes]);

  // Cache resolved logo data URLs for saved/queued labels too
  const [extraLogos, setExtraLogos] = useState<Record<string, string>>({});
  useEffect(() => {
    const urls = new Set<string>();
    savedLabels.forEach((l) => {
      if (l.logoUrl) urls.add(l.logoUrl);
    });
    sheetQueue.forEach((q) => {
      if (q.label.logoUrl) urls.add(q.label.logoUrl);
    });
    urls.forEach((u) => {
      if (!extraLogos[u]) {
        resolveLogoDataUrl(u).then((dataUrl) => {
          if (dataUrl) {
            setExtraLogos((prev) => ({ ...prev, [u]: dataUrl }));
          }
        });
      }
    });
  }, [savedLabels, sheetQueue]);

  // =========================================================================
  // HANDLERS: UPDATES, STARTERS, LOGO UPLOAD, QR STUDIO LINKING
  // =========================================================================

  const updateConfig = (patch: Partial<SmartLabelConfig>) => {
    setConfig((prev) => ({ ...prev, ...patch }));
  };

  const handleApplyStarter = (starterId: string) => {
    const found = starterTemplates.find((s) => s.id === starterId);
    if (!found) return;
    const origin = typeof window !== 'undefined' ? window.location.origin : 'https://communityfoodtrucks.com';
    const preset = found.defaults.qrPresetType || 'menu';
    const urls = qrCodeService.buildPosterUrls({
      baseUrl: origin,
      truckId: activeTruck.id,
      presetType: preset,
      isTrackingAsset: false
    });

    setConfig((prev) => ({
      ...prev,
      id: undefined,
      customMode: false,
      customElements: undefined,
      ...found.defaults,
      truckId: activeTruck.id,
      truckName: activeTruck.name,
      qrTargetUrl: found.defaults.qrTargetUrl || urls.destinationUrl,
      qrScanUrl: found.defaults.qrScanUrl || urls.scanUrl,
      qrAssetId: undefined,
      qrAssetTitle: undefined,
      qrTracked: false
    }));
    showToast('success', `Loaded "${found.title}" template.`);
  };

  const handleLogoFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 4 * 1024 * 1024) {
      showToast('error', 'Logo image must be under 4 MB.');
      return;
    }
    const reader = new FileReader();
    reader.onloadend = () => {
      if (typeof reader.result === 'string') {
        updateConfig({ logoUrl: reader.result, showLogo: true });
        showToast('success', 'Custom logo loaded and ready for PDF/Print.');
      }
    };
    reader.readAsDataURL(file);
  };

  const handleSelectExistingQrAsset = (posterId: string, targetElementId?: string) => {
    const asset = qrAssets.find((p) => p.id === posterId);
    if (!asset) return;
    const scanUrl = asset.scanUrl || asset.destinationUrl;
    if (targetElementId && config.customElements) {
      updateConfig({
        qrAssetId: asset.id,
        qrAssetTitle: asset.posterTitle,
        qrTargetUrl: asset.destinationUrl,
        qrScanUrl: scanUrl,
        qrTracked: Boolean(asset.isTrackingAsset),
        customElements: config.customElements.map((el) =>
          el.id === targetElementId ? { ...el, qrUrl: scanUrl } : el
        )
      });
    } else {
      updateConfig({
        includeQr: true,
        qrAssetId: asset.id,
        qrAssetTitle: asset.posterTitle,
        qrPresetType: asset.presetType,
        qrTargetUrl: asset.destinationUrl,
        qrScanUrl: scanUrl,
        qrTracked: Boolean(asset.isTrackingAsset),
        qrHeadline:
          config.labelType === 'qr'
            ? asset.titleText || config.qrHeadline
            : config.qrHeadline,
        qrSubtext:
          config.labelType === 'qr'
            ? asset.subtitleText || config.qrSubtext
            : config.qrSubtext
      });
    }
    showToast('success', `Linked tracked QR asset "${asset.posterTitle}" (${asset.totalScans || 0} scans).`);
  };

  const handleQrPresetChange = (preset: 'menu' | 'review' | 'catering' | 'custom', customUrlOverride?: string) => {
    const origin = typeof window !== 'undefined' ? window.location.origin : 'https://communityfoodtrucks.com';
    setQrUrlError(null);

    if (preset === 'custom') {
      let rawInput = customUrlOverride !== undefined ? customUrlOverride : config.qrTargetUrl;
      // When switching from an internal preset button to Custom Link, clear auto-generated internal URL so user can type cleanly
      if (customUrlOverride === undefined && config.qrPresetType !== 'custom') {
        rawInput = 'https://';
      }
      const trimmed = (rawInput || '').trim();
      const normalized =
        trimmed && !/^https?:\/\//i.test(trimmed) && !trimmed.startsWith('/') && !trimmed.startsWith('mailto:') && !trimmed.startsWith('tel:')
          ? `https://${trimmed}`
          : trimmed;

      const guardErr = trimmed && trimmed !== 'https://' ? getProtectedQrUrlError(normalized) : null;
      setQrUrlError(guardErr);

      const effectiveScan = !guardErr && normalized && normalized !== 'https://' ? normalized : `${origin}/trucks/${activeTruck.id}`;
      updateConfig({
        qrPresetType: 'custom',
        qrTargetUrl: rawInput,
        qrScanUrl: effectiveScan,
        qrAssetId: undefined,
        qrAssetTitle: undefined,
        qrTracked: false,
        ...(config.customElements
          ? {
              customElements: config.customElements.map((el) =>
                el.type === 'qr' ? { ...el, qrUrl: effectiveScan } : el
              )
            }
          : {})
      });
      return;
    }

    const { destinationUrl } = qrCodeService.buildPosterUrls({
      baseUrl: origin,
      truckId: activeTruck.id,
      presetType: preset,
      isTrackingAsset: false
    });
    updateConfig({
      qrPresetType: preset,
      qrTargetUrl: destinationUrl,
      qrScanUrl: destinationUrl,
      qrAssetId: undefined,
      qrAssetTitle: undefined,
      qrTracked: false,
      ...(config.customElements
        ? {
            customElements: config.customElements.map((el) =>
              el.type === 'qr' ? { ...el, qrUrl: destinationUrl } : el
            )
          }
        : {})
    });
  };

  /**
   * Registers the current label QR link inside QR Code Studio (`truck_qr_posters`)
   * so scans from printed sticker labels show up live in QR Code Studio -> Live Scan Analytics!
   */
  const handleRegisterTrackedLabelQr = async (targetElementId?: string) => {
    setIsRegisteringQr(true);
    try {
      const elCustomUrl =
        targetElementId && config.customElements
          ? config.customElements.find((e) => e.id === targetElementId)?.qrUrl
          : undefined;
      const labelTitle =
        config.labelType === 'promo'
          ? `Label Promo: ${config.promoHeadline || config.promoCode || 'Discount'}`
          : config.labelType === 'wrap'
          ? `Label Wrap: ${config.itemName || 'Product'}`
          : `Label QR: ${config.qrHeadline || config.name || 'Sticker'}`;

      const savedPoster = await qrCodeService.savePosterToGallery({
        truckId: activeTruck.id,
        truckName: activeTruck.name,
        ownerId: currentUser?.uid || activeTruck.ownerId || '',
        posterTitle: labelTitle,
        presetType: elCustomUrl ? 'custom' : config.qrPresetType,
        signTemplate: 'mini_card',
        customUrl: elCustomUrl || (config.qrPresetType === 'custom' ? config.qrTargetUrl : undefined),
        titleText: config.qrHeadline || config.promoHeadline || config.itemName,
        subtitleText: config.qrSubtext || config.promoFinePrint || 'Printed Sticker Label',
        fgColor: '#0f172a',
        bgColor: '#ffffff',
        showCenterLogo: false,
        isTrackingAsset: true
      });

      updateConfig({
        includeQr: true,
        qrAssetId: savedPoster.id,
        qrAssetTitle: savedPoster.posterTitle,
        qrTargetUrl: savedPoster.destinationUrl,
        qrScanUrl: savedPoster.scanUrl,
        qrTracked: true,
        ...(targetElementId && config.customElements
          ? {
              customElements: config.customElements.map((el) =>
                el.id === targetElementId ? { ...el, qrUrl: savedPoster.scanUrl } : el
              )
            }
          : {})
      });
      showToast('success', `Tracked QR created & linked to QR Code Studio ("${savedPoster.posterTitle}").`);
    } catch (err: any) {
      showToast('error', err?.message || 'Failed to register tracked QR asset.');
    } finally {
      setIsRegisteringQr(false);
    }
  };

  const handleEnterCustomElementMode = () => {
    if (config.customMode && config.customElements && config.customElements.length > 0) return;
    const converted = convertSmartLabelToCustomElements(config, config.formatId);
    updateConfig({
      customMode: true,
      customDesignWidth: converted.width,
      customDesignHeight: converted.height,
      customElements: converted.elements
    });
    showToast('success', 'Custom Element Designer enabled! Drag, resize, add QR codes & customize font sizes.');
  };

  // =========================================================================
  // SLOT ASSIGNMENT BUILDERS (SINGLE LABEL PARTIAL SHEET OR MIXED SHEET)
  // =========================================================================

  const singleLabelSlotAssignments = useMemo(() => {
    const map = new Map<number, SmartLabelConfig>();
    if (spec.isThermal) {
      map.set(0, config);
      return map;
    }
    const startIdx = Math.max(0, Math.min(spec.perSheet - 1, startSlot - 1));
    const maxSlots = fillRemaining ? spec.perSheet - startIdx : Math.min(copyCount, spec.perSheet - startIdx);
    for (let i = 0; i < maxSlots; i++) {
      map.set(startIdx + i, config);
    }
    return map;
  }, [config, spec.isThermal, spec.perSheet, startSlot, copyCount, fillRemaining]);

  const mixedSheetSlotAssignments = useMemo(() => {
    const map = new Map<number, SmartLabelConfig>();
    if (spec.isThermal) return map;
    const queueSource = sheetQueue.length > 0 ? sheetQueue : [{ queueId: 'current', label: config, copies: spec.perSheet }];
    let slotCursor = 0;

    for (const item of queueSource) {
      let placed = 0;
      while (placed < item.copies && slotCursor < spec.perSheet) {
        if (!skippedSlots.has(slotCursor)) {
          map.set(slotCursor, item.label);
          placed++;
        }
        slotCursor++;
      }
    }
    return map;
  }, [sheetQueue, config, spec.isThermal, spec.perSheet, skippedSlots]);

  const getActivePrintOptions = (useMixer: boolean) => {
    if (spec.isThermal) {
      const thermalJobs =
        useMixer && sheetQueue.length > 0
          ? sheetQueue.map((q) => ({ label: q.label, copies: q.copies }))
          : [{ label: config, copies: Math.max(1, copyCount) }];
      return {
        formatId: config.formatId,
        slotAssignments: new Map<number, SmartLabelConfig>(),
        thermalJobs,
        offsetXMm,
        offsetYMm,
        showCutGuides
      };
    }
    return {
      formatId: config.formatId,
      slotAssignments: useMixer ? mixedSheetSlotAssignments : singleLabelSlotAssignments,
      offsetXMm,
      offsetYMm,
      showCutGuides
    };
  };

  // =========================================================================
  // PRINT, PDF EXPORT, SAVE, QUEUE & EMAIL HANDLERS
  // =========================================================================

  const handlePrintNow = async (useMixer = false) => {
    setIsPrinting(true);
    try {
      await unifiedLabelEngine.printSheetDirect(
        getActivePrintOptions(useMixer),
        useMixer ? `${activeTruck.name} Mixed Label Sheet` : config.name || config.itemName || 'Kitchen Labels'
      );
    } catch (err: any) {
      showToast('error', err?.message || 'Print failed.');
    } finally {
      setIsPrinting(false);
    }
  };

  const handleDownloadPdf = async (useMixer = false) => {
    setIsExportingPdf(true);
    try {
      await unifiedLabelEngine.downloadSheetPdf(
        getActivePrintOptions(useMixer),
        useMixer ? `${activeTruck.name}_mixed_sheet` : config.name || config.itemName || 'kitchen_label'
      );
      showToast('success', `Downloaded calibrated ${spec.name} PDF! Print at 100% Actual Size.`);
    } catch (err: any) {
      showToast('error', err?.message || 'PDF export failed.');
    } finally {
      setIsExportingPdf(false);
    }
  };

  const computeDefaultLabelTitle = (src: SmartLabelConfig = config): string =>
    src.name.trim() ||
    (src.labelType === 'qr'
      ? src.qrHeadline
      : src.labelType === 'promo'
      ? src.promoHeadline
      : src.itemName) ||
    'Custom Label';

  const handleSaveLabel = async (asReusableTemplate = false) => {
    setIsSaving(true);
    try {
      const computedName = computeDefaultLabelTitle(config);
      const savedId = await kitchenLabelService.saveSmartLabel({
        ...config,
        isReusableTemplate: asReusableTemplate ? true : config.isReusableTemplate,
        name: computedName
      });
      setConfig((prev) => ({
        ...prev,
        id: savedId,
        isReusableTemplate: asReusableTemplate ? true : prev.isReusableTemplate,
        name: computedName
      }));
      showToast(
        'success',
        asReusableTemplate
          ? `Updated template "${computedName}"!`
          : `Saved "${computedName}".`
      );
    } catch (err: any) {
      showToast('error', err?.message || 'Failed to save label.');
    } finally {
      setIsSaving(false);
    }
  };

  const handleOpenSaveAsModal = (targetMode: 'label' | 'template') => {
    const baseName = computeDefaultLabelTitle(config);
    const suggestedName = config.id
      ? /\(copy\)|v\d+$/i.test(baseName)
        ? `${baseName} 2`
        : `${baseName} (Copy)`
      : baseName;
    setSaveAsNameInput(suggestedName);
    setSaveAsTargetMode(targetMode);
    setIsSaveAsModalOpen(true);
  };

  const handleConfirmSaveAs = async (e: React.FormEvent) => {
    e.preventDefault();
    const finalName = saveAsNameInput.trim() || `${computeDefaultLabelTitle(config)} (Copy)`;
    const asTemplate = saveAsTargetMode === 'template';
    setIsSaving(true);
    try {
      const freshCopy: SmartLabelConfig = {
        ...config,
        id: undefined,
        createdAt: undefined,
        updatedAt: undefined,
        name: finalName,
        isReusableTemplate: asTemplate
      };
      const newId = await kitchenLabelService.saveSmartLabel(freshCopy);
      setConfig((prev) => ({
        ...prev,
        id: newId,
        name: finalName,
        isReusableTemplate: asTemplate
      }));
      setIsSaveAsModalOpen(false);
      showToast(
        'success',
        asTemplate
          ? `Saved new reusable template "${finalName}" (original kept intact)!`
          : `Saved new label "${finalName}" to Saved Labels gallery!`
      );
    } catch (err: any) {
      showToast('error', err?.message || 'Failed to save copy.');
    } finally {
      setIsSaving(false);
    }
  };

  const handleDuplicateSavedItem = async (item: SmartLabelConfig, forceAsTemplate?: boolean) => {
    const asTemplate = forceAsTemplate !== undefined ? forceAsTemplate : Boolean(item.isReusableTemplate);
    const copyName = `${(item.name || computeDefaultLabelTitle(item)).trim()} (Copy)`;
    try {
      const newId = await kitchenLabelService.saveSmartLabel({
        ...item,
        id: undefined,
        createdAt: undefined,
        updatedAt: undefined,
        name: copyName,
        isReusableTemplate: asTemplate
      });
      setConfig({
        ...item,
        id: newId,
        name: copyName,
        isReusableTemplate: asTemplate
      });
      showToast(
        'success',
        asTemplate
          ? `Created template copy "${copyName}" and loaded it for editing!`
          : `Created label copy "${copyName}" in Saved Labels!`
      );
    } catch (err: any) {
      showToast('error', err?.message || 'Failed to duplicate label.');
    }
  };

  const handleCreateCustomBadge = async (e: React.FormEvent) => {
    e.preventDefault();
    const raw = customBadgeLabelInput.trim().toUpperCase();
    if (!raw) return;
    const finalLabel =
      customBadgePrefixContains && !/^CONTAINS\s*:/i.test(raw)
        ? `CONTAINS: ${raw}`
        : raw;
    if (allAvailableBadges.some((b) => b.id.toUpperCase() === finalLabel || b.label.toUpperCase() === finalLabel)) {
      showToast('error', `"${finalLabel}" already exists in your badges list.`);
      return;
    }
    const theme =
      CUSTOM_BADGE_COLOR_THEMES.find((t) => t.id === customBadgeThemeId) ||
      CUSTOM_BADGE_COLOR_THEMES[0];
    const newBadge: LabelBadgePreset = {
      id: finalLabel,
      label: finalLabel,
      group: 'custom',
      bg: theme.bg,
      fg: theme.fg,
      border: theme.border,
      isCustom: true
    };
    const nextList = [newBadge, ...customBadges];
    setCustomBadges(nextList);
    setRuntimeCustomBadgePresets(nextList);
    setCustomBadgeLabelInput('');
    setAllergenGroupTab('custom');
    try {
      await kitchenLabelService.saveCustomBadges(activeTruck.id, nextList);
      showToast('success', `Saved custom badge "${finalLabel}" for ${activeTruck.name}!`);
    } catch (err: any) {
      showToast('error', err?.message || 'Saved locally, but Firestore sync failed.');
    }
  };

  const handleDeleteCustomBadge = async (badgeId: string) => {
    const nextList = customBadges.filter((b) => b.id !== badgeId);
    setCustomBadges(nextList);
    setRuntimeCustomBadgePresets(nextList);
    try {
      await kitchenLabelService.saveCustomBadges(activeTruck.id, nextList);
      showToast('success', `Removed custom badge "${badgeId}".`);
    } catch {
      // ignore
    }
  };

  // Save/Edit/Delete Quick Kitchen Ingredient Presets
  const handleSavePrepPresetItem = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!presetNameInput.trim()) return;
    const nextItem: KitchenPrepPreset = {
      id: editingPresetId || `prep_${Date.now().toString(36)}`,
      name: presetNameInput.trim(),
      days: Math.max(1, Number(presetDaysInput) || 3),
      temp: presetTempInput,
      allergens: presetAllergensInput
    };
    const nextList = editingPresetId
      ? prepPresets.map((p) => (p.id === editingPresetId ? nextItem : p))
      : [nextItem, ...prepPresets];

    setPrepPresets(nextList);
    setEditingPresetId(null);
    setPresetNameInput('');
    try {
      await kitchenLabelService.savePrepPresets(activeTruck.id, nextList);
      showToast('success', `Saved "${nextItem.name}" to Quick Kitchen Ingredient Presets.`);
    } catch (err: any) {
      showToast('error', err?.message || 'Failed to save preset.');
    }
  };

  const handleDeletePrepPresetItem = async (presetId: string) => {
    const nextList = prepPresets.filter((p) => p.id !== presetId);
    setPrepPresets(nextList);
    try {
      await kitchenLabelService.savePrepPresets(activeTruck.id, nextList);
    } catch {
      // ignore
    }
  };

  const handleResetPrepPresets = async () => {
    setPrepPresets(DEFAULT_KITCHEN_PREP_PRESETS);
    try {
      await kitchenLabelService.savePrepPresets(activeTruck.id, DEFAULT_KITCHEN_PREP_PRESETS);
      showToast('success', 'Restored default kitchen ingredient presets.');
    } catch {
      // ignore
    }
  };

  // Save current Discount/Promo label coupon straight to Special Offers module
  const handlePublishCouponToSpecialOffers = async () => {
    const cleanCode = (config.promoCode || '').trim().toUpperCase().replace(/\s+/g, '');
    if (!cleanCode) {
      showToast('error', 'Enter a discount code first.');
      return;
    }
    setIsSavingCouponToOffers(true);
    try {
      const existing = truckPromoCodes.find((c) => (c.code || '').toUpperCase() === cleanCode);
      const record: TruckPromoCode = {
        id: existing?.id || `promo_${Date.now().toString(36)}`,
        code: cleanCode,
        headline: config.promoHeadline || 'SPECIAL DISCOUNT',
        eyebrow: config.promoEyebrow || 'VIP CUSTOMER PERK',
        finePrint: config.promoFinePrint || 'Show at window',
        discountType: 'percent',
        active: true,
        createdAt: existing?.createdAt || new Date().toISOString()
      };
      const nextCodes = existing
        ? truckPromoCodes.map((c) => (c.id === existing.id ? record : c))
        : [record, ...truckPromoCodes];
      await truckService.updateTruck(activeTruck.id, { promoCodes: nextCodes });
      setTruckPromoCodes(nextCodes);
      showToast('success', `Coupon "${cleanCode}" synced to Special Offers & Promo Banner!`);
    } catch (err: any) {
      showToast('error', err?.message || 'Failed to sync coupon to Special Offers.');
    } finally {
      setIsSavingCouponToOffers(false);
    }
  };

  const handleDeleteSavedLabel = async (id: string) => {
    try {
      await kitchenLabelService.deleteSmartLabel(id);
      if (config.id === id) setConfig((prev) => ({ ...prev, id: undefined }));
      showToast('success', 'Label removed from Saved Labels.');
    } catch (err: any) {
      showToast('error', err?.message || 'Failed to delete label.');
    }
  };

  const handleAddToMixer = (lbl: SmartLabelConfig, copies = addCopiesCount) => {
    const cleanCopies = Math.max(1, Math.min(spec.isThermal ? 50 : spec.perSheet, copies));
    setSheetQueue((prev) => [
      ...prev,
      {
        queueId: `q_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        label: { ...lbl },
        copies: cleanCopies
      }
    ]);
    showToast('success', `Added ${cleanCopies}× "${lbl.name || lbl.itemName || lbl.qrHeadline}" to Sheet Mixer.`);
  };

  const handleEmailPdf = async (useMixer = false) => {
    if (!emailRecipient || !emailRecipient.includes('@')) {
      showToast('error', 'Enter a valid email address.');
      return;
    }
    setIsEmailing(true);
    try {
      const res = await unifiedLabelEngine.emailSheetPdf(
        getActivePrintOptions(useMixer),
        emailRecipient,
        activeTruck.name,
        config.name || config.itemName || 'Kitchen Labels'
      );
      showToast('success', res.message || `Emailed PDF sheet to ${emailRecipient}.`);
      setShowEmailDrawer(false);
    } catch (err: any) {
      showToast('error', err?.message || 'Failed to email label PDF.');
    } finally {
      setIsEmailing(false);
    }
  };

  const toggleAllergen = (id: string) => {
    const exists = config.allergens.includes(id);
    updateConfig({
      allergens: exists ? config.allergens.filter((a) => a !== id) : [...config.allergens, id]
    });
  };

  const toggleSkippedSlot = (slotIndex: number) => {
    setSkippedSlots((prev) => {
      const next = new Set(prev);
      if (next.has(slotIndex)) next.delete(slotIndex);
      else next.add(slotIndex);
      return next;
    });
  };

  const totalQueuedLabels = sheetQueue.reduce((sum, q) => sum + q.copies, 0);

  // Reusable QR Studio Linking Box (used by 'qr', 'wrap', and 'promo' when QR is enabled)
  const renderQrIntegrationPanel = () => (
    <div className="p-4 rounded-xl bg-indigo-50/70 dark:bg-indigo-950/30 border border-indigo-200/80 dark:border-indigo-500/30 space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <QrCode className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />
          <span className="text-xs font-bold text-slate-900 dark:text-white">
            QR Destination &amp; Scan Tracking
          </span>
        </div>
        {config.qrTracked ? (
          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-100 dark:bg-emerald-500/20 text-emerald-700 dark:text-emerald-300 text-[10px] font-bold">
            <CheckCircle2 className="w-3 h-3" />
            <span>Tracked in QR Studio</span>
          </span>
        ) : (
          <span className="text-[10px] font-semibold text-slate-500 dark:text-slate-400">
            Direct link (click Track to log scans)
          </span>
        )}
      </div>

      {/* Pick Existing Tracked QR from QR Code Studio */}
      {qrAssets.length > 0 && (
        <div>
          <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300 mb-1">
            Link Existing Asset from QR Code Studio ({qrAssets.length})
          </label>
          <select
            value={config.qrAssetId || ''}
            onChange={(e) => {
              if (e.target.value) handleSelectExistingQrAsset(e.target.value);
            }}
            className="w-full bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl px-3 py-2 text-xs font-semibold text-slate-900 dark:text-white"
          >
            <option value="">— Pick a saved QR Studio asset (or build new below) —</option>
            {qrAssets.map((a) => (
              <option key={a.id} value={a.id}>
                {a.posterTitle || 'Saved QR Asset'} · {(a.presetType || 'custom').toUpperCase()} ({a.totalScans || 0} scans)
              </option>
            ))}
          </select>
        </div>
      )}

      {/* Or Pick Destination Preset / Custom URL */}
      <div className="space-y-2">
        <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300">
          Or Choose Destination Link
        </label>
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5">
          {[
            { id: 'menu', label: 'Truck Menu' },
            { id: 'review', label: '5-Star Review' },
            { id: 'catering', label: 'Catering Quote' },
            { id: 'custom', label: 'Custom Link' }
          ].map((opt) => (
            <button
              key={opt.id}
              type="button"
              onClick={() => handleQrPresetChange(opt.id as any)}
              className={`py-1.5 px-2 rounded-lg text-[11px] font-bold border transition cursor-pointer ${
                config.qrPresetType === opt.id
                  ? 'bg-indigo-600 text-white border-indigo-600'
                  : 'bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:border-indigo-400'
              }`}
            >
              {opt.label}
            </button>
          ))}
        </div>

        {config.qrPresetType === 'custom' && (
          <div className="space-y-1">
            <input
              type="text"
              value={config.qrTargetUrl}
              onChange={(e) => handleQrPresetChange('custom', e.target.value)}
              placeholder="https://yourwebsite.com/promo"
              className={`w-full bg-white dark:bg-slate-900 border rounded-xl px-3 py-2 text-xs font-mono text-slate-900 dark:text-white focus:outline-none ${
                qrUrlError
                  ? 'border-rose-400 focus:border-rose-500'
                  : 'border-slate-200 dark:border-slate-700 focus:border-indigo-500'
              }`}
            />
            {qrUrlError && <div className="text-[11px] font-semibold text-rose-600 dark:text-rose-400">{qrUrlError}</div>}
          </div>
        )}

        {/* Active Encoded QR URL + Live Test Link */}
        <div className="flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg bg-white/90 dark:bg-slate-900 border border-slate-200/80 dark:border-slate-700 text-[11px]">
          <span className="font-mono text-slate-600 dark:text-slate-300 truncate">
            QR URL: <strong className="text-indigo-700 dark:text-indigo-300">{config.qrScanUrl || config.qrTargetUrl}</strong>
          </span>
          {(config.qrScanUrl || config.qrTargetUrl) && (
            <a
              href={config.qrScanUrl || config.qrTargetUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="text-indigo-600 dark:text-indigo-400 hover:underline font-bold inline-flex items-center gap-0.5 shrink-0"
            >
              <span>Test Link</span>
              <ExternalLink className="w-3 h-3" />
            </a>
          )}
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
          <button
            type="button"
            disabled={isRegisteringQr}
            onClick={() => handleRegisterTrackedLabelQr()}
            className="px-3 py-1.5 bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold rounded-lg transition cursor-pointer inline-flex items-center gap-1.5 disabled:opacity-50 shadow-xs"
          >
            {isRegisteringQr ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Link2 className="w-3.5 h-3.5" />}
            <span>{config.qrTracked ? 'Update Tracked QR Asset' : 'Enable Live Scan Tracking in QR Studio'}</span>
          </button>

          {onNavigateToQrStudio && (
            <button
              type="button"
              onClick={onNavigateToQrStudio}
              className="text-[11px] font-bold text-indigo-600 dark:text-indigo-400 hover:underline inline-flex items-center gap-1 cursor-pointer"
            >
              <span>View Scan Analytics</span>
              <ExternalLink className="w-3 h-3" />
            </button>
          )}
        </div>
      </div>
    </div>
  );

  return (
    <div className="space-y-5 font-sans">
      {/* Feedback Toast */}
      {toast && (
        <div
          className={`p-3.5 rounded-xl border text-xs font-semibold flex items-center justify-between gap-3 ${
            toast.type === 'success'
              ? 'bg-emerald-50 dark:bg-emerald-950/60 border-emerald-200 dark:border-emerald-800 text-emerald-800 dark:text-emerald-200'
              : 'bg-rose-50 dark:bg-rose-950/60 border-rose-200 dark:border-rose-800 text-rose-800 dark:text-rose-200'
          }`}
        >
          <div className="flex items-center gap-2">
            {toast.type === 'success' ? (
              <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
            ) : (
              <AlertCircle className="w-4 h-4 text-rose-600 dark:text-rose-400 shrink-0" />
            )}
            <span>{toast.message}</span>
          </div>
          <button type="button" onClick={() => setToast(null)} className="opacity-70 hover:opacity-100 cursor-pointer">
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Top Studio Header & Format Switcher */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200/90 dark:border-slate-800 rounded-2xl p-5 shadow-xs space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="flex items-start gap-3">
            <div className="p-2.5 rounded-xl bg-indigo-50 dark:bg-indigo-500/15 border border-indigo-200/80 dark:border-indigo-500/30 text-indigo-600 dark:text-indigo-400 shrink-0">
              <Tag className="w-5 h-5" />
            </div>
            <div>
              <h1 className="text-lg sm:text-xl font-extrabold tracking-tight text-slate-900 dark:text-white">
                Kitchen &amp; Marketing Label Studio
              </h1>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                Print calibrated Avery 5160 (30-up), Avery 5163 (10-up), and Thermal Roll labels with guaranteed logos, auto-fitted text, and live QR Studio tracking.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            {trucks.length > 1 && (
              <select
                value={selectedTruckId}
                onChange={(e) => setSelectedTruckId(e.target.value)}
                className="bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl px-3 py-2 text-xs font-bold text-slate-900 dark:text-white cursor-pointer"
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
                className="px-3.5 py-2 bg-slate-100 dark:bg-slate-800 hover:bg-indigo-600 text-slate-700 dark:text-slate-200 hover:text-white font-semibold text-xs rounded-xl transition inline-flex items-center gap-1.5 cursor-pointer"
              >
                <QrCode className="w-3.5 h-3.5" />
                <span>QR Code Studio</span>
                <ChevronRight className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
        </div>

        {/* Paper / Sheet Format Selector Bar */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5 pt-2 border-t border-slate-100 dark:border-slate-800">
          {(['avery_5160', 'avery_5163', 'thermal_2x1', 'thermal_2x2'] as LabelFormatId[]).map((fid) => {
            const s = LABEL_FORMAT_SPECS[fid];
            const active = config.formatId === fid;
            return (
              <button
                key={fid}
                type="button"
                onClick={() => updateConfig({ formatId: fid })}
                className={`p-3 rounded-xl border text-left transition cursor-pointer ${
                  active
                    ? 'bg-indigo-50/90 dark:bg-indigo-500/15 border-indigo-400 dark:border-indigo-500 ring-1 ring-indigo-400/30'
                    : 'bg-slate-50/70 dark:bg-slate-950 border-slate-200 dark:border-slate-800 hover:border-indigo-300'
                }`}
              >
                <div className="flex items-center justify-between gap-1">
                  <span className={`text-xs font-bold ${active ? 'text-indigo-700 dark:text-indigo-300' : 'text-slate-900 dark:text-white'}`}>
                    {s.name}
                  </span>
                  {active && <Check className="w-3.5 h-3.5 text-indigo-600 dark:text-indigo-400 shrink-0" />}
                </div>
                <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">{s.description}</div>
              </button>
            );
          })}
        </div>

        {/* Workspace Mode Tabs */}
        <div className="flex flex-wrap items-center gap-1.5 pt-1">
          {[
            { id: 'designer', label: 'Design Label', icon: Sparkles },
            {
              id: 'sheet_mixer',
              label: `Sheet Mixer & Partial Sheet${totalQueuedLabels > 0 ? ` (${totalQueuedLabels})` : ''}`,
              icon: Grid3X3
            },
            { id: 'saved', label: `Saved Labels (${savedLabels.length})`, icon: Layers }
          ].map((tab) => {
            const Icon = tab.icon;
            const active = studioTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setStudioTab(tab.id as any)}
                className={`px-4 py-2 rounded-xl text-xs font-bold transition cursor-pointer inline-flex items-center gap-1.5 ${
                  active
                    ? 'bg-indigo-600 text-white shadow-xs'
                    : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                <span>{tab.label}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* ===================================================================== */}
      {/* TAB 1: SMART AUTO-LAYOUT LABEL DESIGNER                               */}
      {/* ===================================================================== */}
      {studioTab === 'designer' && (
        <div className="space-y-5">
          {/* 1-Click Starter & Editable Reusable Templates Bar */}
          <div className="bg-white dark:bg-slate-900 border border-slate-200/90 dark:border-slate-800 rounded-2xl p-4 shadow-xs space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs font-bold text-slate-900 dark:text-white flex items-center gap-1.5">
                <Sparkles className="w-3.5 h-3.5 text-indigo-600 dark:text-indigo-400" />
                <span>Reusable &amp; Starter Templates</span>
              </span>
              <span className="text-[11px] text-slate-400">
                Click any template to load — Menu &amp; Ingredient pulldowns stay live!
              </span>
            </div>
            <div className="flex items-center gap-2 overflow-x-auto pb-1">
              {/* User's Saved Reusable Templates First */}
              {savedLabels
                .filter((sl) => sl.isReusableTemplate)
                .map((sl) => (
                  <div
                    key={sl.id}
                    className="px-3 py-2 rounded-xl bg-indigo-50/70 dark:bg-indigo-500/15 border border-indigo-200 dark:border-indigo-500/40 text-left transition shrink-0 max-w-[230px] flex items-center gap-2"
                  >
                    <button
                      type="button"
                      onClick={() => {
                        setConfig({ ...sl });
                        showToast('success', `Loaded custom template "${sl.name}". Menu & ingredient pulldowns are live!`);
                      }}
                      className="min-w-0 flex-1 text-left cursor-pointer"
                    >
                      <div className="flex items-center gap-1">
                        <span className="text-[9px] font-bold uppercase px-1.5 py-0.5 rounded bg-indigo-600 text-white shrink-0">
                          My Template
                        </span>
                        <span className="text-xs font-bold text-slate-900 dark:text-white truncate">{sl.name}</span>
                      </div>
                      <div className="text-[10px] text-slate-500 dark:text-slate-400 truncate mt-0.5">
                        {(sl.labelType || 'label').toUpperCase()} · {LABEL_FORMAT_SPECS[sl.formatId]?.shortName || 'Avery 5160'}
                      </div>
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDuplicateSavedItem(sl, true)}
                      className="p-1 text-slate-400 hover:text-indigo-600 dark:hover:text-indigo-400 cursor-pointer shrink-0"
                      title="Make a Copy of this Template (Save As New)"
                    >
                      <Copy className="w-3 h-3" />
                    </button>
                    <button
                      type="button"
                      onClick={() => sl.id && handleDeleteSavedLabel(sl.id)}
                      className="p-1 text-slate-400 hover:text-rose-600 cursor-pointer shrink-0"
                      title="Delete Custom Template"
                    >
                      <Trash2 className="w-3 h-3" />
                    </button>
                  </div>
                ))}

              {starterTemplates.map((st) => (
                <button
                  key={st.id}
                  type="button"
                  onClick={() => handleApplyStarter(st.id)}
                  className="px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-950 hover:bg-indigo-50 dark:hover:bg-indigo-500/15 border border-slate-200 dark:border-slate-800 hover:border-indigo-300 text-left transition cursor-pointer shrink-0 max-w-[210px]"
                >
                  <div className="text-xs font-bold text-slate-900 dark:text-white truncate">{st.title}</div>
                  <div className="text-[10px] text-slate-500 dark:text-slate-400 truncate mt-0.5">{st.description}</div>
                </button>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
            {/* LEFT: LABEL EDITOR CONTROLS */}
            <div className="lg:col-span-6 bg-white dark:bg-slate-900 border border-slate-200/90 dark:border-slate-800 rounded-2xl p-5 shadow-xs space-y-5">
              {/* 1. Label Type Selector */}
              <div className="space-y-2">
                <label className="text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 block">
                  1. Label Purpose
                </label>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                  {[
                    { id: 'prep', label: 'Food Prep', sub: 'Exp & Safety', icon: Calendar },
                    { id: 'wrap', label: 'Wrap / Item', sub: 'Product Seal', icon: UtensilsCrossed },
                    { id: 'qr', label: 'QR Code', sub: 'Tracked Link', icon: QrCode },
                    { id: 'promo', label: 'Discount', sub: 'Promo Code', icon: Percent }
                  ].map((t) => {
                    const Icon = t.icon;
                    const active = config.labelType === t.id;
                    return (
                      <button
                        key={t.id}
                        type="button"
                        onClick={() =>
                          updateConfig({
                            labelType: t.id as LabelTypeId,
                            customMode: false,
                            includeQr: t.id === 'qr' ? true : config.includeQr
                          })
                        }
                        className={`p-2.5 rounded-xl border text-left transition cursor-pointer ${
                          active
                            ? 'bg-indigo-600 text-white border-indigo-600 shadow-xs'
                            : 'bg-slate-50 dark:bg-slate-950 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-800 hover:border-indigo-300'
                        }`}
                      >
                        <Icon className={`w-4 h-4 mb-1 ${active ? 'text-white' : 'text-indigo-600 dark:text-indigo-400'}`} />
                        <div className="text-xs font-bold leading-tight">{t.label}</div>
                        <div className={`text-[10px] ${active ? 'text-indigo-100' : 'text-slate-400'}`}>{t.sub}</div>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* 2. Dynamic Content Fields by Label Type */}
              {config.labelType === 'prep' && (
                <div className="space-y-4 pt-2 border-t border-slate-100 dark:border-slate-800">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <div className="flex items-center justify-between mb-1">
                        <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                          Quick Kitchen Ingredient Preset
                        </label>
                        <button
                          type="button"
                          onClick={() => setIsPresetModalOpen(true)}
                          className="text-[11px] font-bold text-indigo-600 dark:text-indigo-400 hover:underline inline-flex items-center gap-0.5 cursor-pointer"
                        >
                          <Settings className="w-3 h-3" />
                          <span>Edit Presets</span>
                        </button>
                      </div>
                      <select
                        value=""
                        onChange={(e) => {
                          const found = prepPresets.find((p) => p.id === e.target.value || p.name === e.target.value);
                          if (found) {
                            updateConfig({
                              name: found.name,
                              itemName: found.name,
                              expDate: addDaysIso(config.prepDate, found.days),
                              storageTemp: found.temp,
                              allergens: found.allergens
                            });
                          }
                        }}
                        className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl px-3 py-2 text-xs text-slate-900 dark:text-white"
                      >
                        <option value="">— Pick kitchen prep item ({prepPresets.length}) —</option>
                        {prepPresets.map((p) => (
                          <option key={p.id} value={p.id}>
                            {p.name} (+{p.days}d)
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                        Food / Ingredient Name
                      </label>
                      <input
                        type="text"
                        value={config.itemName}
                        onChange={(e) => updateConfig({ itemName: e.target.value, name: e.target.value })}
                        placeholder="e.g. Sliced Deli Turkey"
                        className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl px-3 py-2 text-xs font-semibold text-slate-900 dark:text-white focus:outline-none focus:border-indigo-500"
                      />
                    </div>
                  </div>

                  {/* Prep & Expiration Dates + 1-click Shelf Life */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                        Prep Date
                      </label>
                      <input
                        type="date"
                        value={config.prepDate}
                        onChange={(e) => updateConfig({ prepDate: e.target.value })}
                        className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl px-3 py-2 text-xs font-mono text-slate-900 dark:text-white"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-rose-600 dark:text-rose-400 mb-1">
                        Expiration / Use By Date
                      </label>
                      <input
                        type="date"
                        value={config.expDate}
                        onChange={(e) => updateConfig({ expDate: e.target.value })}
                        className="w-full bg-rose-50/50 dark:bg-rose-950/30 border border-rose-200 dark:border-rose-500/40 rounded-xl px-3 py-2 text-xs font-mono font-bold text-rose-700 dark:text-rose-300"
                      />
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="text-[11px] font-semibold text-slate-500 mr-1">Shelf Life:</span>
                    {[
                      { label: '+1 Day (24h)', days: 1 },
                      { label: '+3 Days', days: 3 },
                      { label: '+5 Days', days: 5 },
                      { label: '+7 Days (1 Wk)', days: 7 },
                      { label: '+14 Days', days: 14 }
                    ].map((d) => (
                      <button
                        key={d.days}
                        type="button"
                        onClick={() => updateConfig({ expDate: addDaysIso(config.prepDate, d.days) })}
                        className="px-2.5 py-1 rounded-lg bg-slate-100 dark:bg-slate-800 hover:bg-indigo-600 hover:text-white text-slate-700 dark:text-slate-200 text-[11px] font-bold transition cursor-pointer"
                      >
                        {d.label}
                      </button>
                    ))}
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <div className="sm:col-span-2">
                      <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                        Storage Temperature
                      </label>
                      <select
                        value={config.storageTemp}
                        onChange={(e) => updateConfig({ storageTemp: e.target.value })}
                        className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl px-3 py-2 text-xs text-slate-900 dark:text-white"
                      >
                        {STORAGE_TEMP_OPTIONS.map((t) => (
                          <option key={t} value={t}>
                            {t}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                        Staff Initials
                      </label>
                      <input
                        type="text"
                        maxLength={8}
                        value={config.staffInitials}
                        onChange={(e) => updateConfig({ staffInitials: e.target.value })}
                        placeholder="JS"
                        className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl px-3 py-2 text-xs font-mono font-bold uppercase text-slate-900 dark:text-white"
                      />
                    </div>
                  </div>
                </div>
              )}

              {config.labelType === 'wrap' && (
                <div className="space-y-4 pt-2 border-t border-slate-100 dark:border-slate-800">
                  {menuItems.length > 0 && (
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                        Pull Directly From {activeTruck.name} Menu ({menuItems.length} items)
                      </label>
                      <select
                        value=""
                        onChange={(e) => {
                          const found = menuItems.find((m) => m.id === e.target.value);
                          if (found) {
                            updateConfig({
                              name: found.name,
                              itemName: found.name,
                              itemSubtitle: found.description || '',
                              priceText: found.price ? `$${Number(found.price).toFixed(2)}` : ''
                            });
                          }
                        }}
                        className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl px-3 py-2 text-xs text-slate-900 dark:text-white"
                      >
                        <option value="">— Choose from Live Menu Catalog —</option>
                        {menuItems.map((m) => (
                          <option key={m.id} value={m.id}>
                            {m.name} {m.price ? `($${Number(m.price).toFixed(2)})` : ''}
                          </option>
                        ))}
                      </select>
                    </div>
                  )}

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <div className="sm:col-span-2">
                      <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                        Product / Wrap Name
                      </label>
                      <input
                        type="text"
                        value={config.itemName}
                        onChange={(e) => updateConfig({ itemName: e.target.value, name: e.target.value })}
                        placeholder="e.g. Turkey Avocado Wrap"
                        className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl px-3 py-2 text-xs font-semibold text-slate-900 dark:text-white"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                        Price (Optional)
                      </label>
                      <input
                        type="text"
                        value={config.priceText || ''}
                        onChange={(e) => updateConfig({ priceText: e.target.value })}
                        placeholder="$12.50"
                        className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl px-3 py-2 text-xs font-mono text-slate-900 dark:text-white"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                      Ingredients / Short Description
                    </label>
                    <input
                      type="text"
                      value={config.itemSubtitle}
                      onChange={(e) => updateConfig({ itemSubtitle: e.target.value })}
                      placeholder="Roasted turkey, cheddar, avocado, greens & herb aioli"
                      className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl px-3 py-2 text-xs text-slate-900 dark:text-white"
                    />
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 items-center">
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                        Bottom Freshness / Date Note
                      </label>
                      <input
                        type="text"
                        value={config.wrapDateNote || ''}
                        onChange={(e) => updateConfig({ wrapDateNote: e.target.value })}
                        placeholder="Made Fresh Today"
                        className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl px-3 py-2 text-xs font-mono text-slate-900 dark:text-white"
                      />
                    </div>
                    <label className="flex items-center gap-2 text-xs font-semibold text-slate-700 dark:text-slate-300 pt-4 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={config.includeQr}
                        onChange={(e) => updateConfig({ includeQr: e.target.checked })}
                        className="rounded border-slate-300 text-indigo-600"
                      />
                      <span>Add Mini Tracked QR Code on Right</span>
                    </label>
                  </div>

                  {config.includeQr && renderQrIntegrationPanel()}
                </div>
              )}

              {config.labelType === 'qr' && (
                <div className="space-y-4 pt-2 border-t border-slate-100 dark:border-slate-800">
                  {renderQrIntegrationPanel()}

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                        Headline CTA
                      </label>
                      <input
                        type="text"
                        value={config.qrHeadline}
                        onChange={(e) => updateConfig({ qrHeadline: e.target.value, name: e.target.value })}
                        placeholder="SCAN FOR MENU"
                        className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl px-3 py-2 text-xs font-bold text-slate-900 dark:text-white"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                        Footer Pill Badge
                      </label>
                      <input
                        type="text"
                        value={config.qrBadgeText}
                        onChange={(e) => updateConfig({ qrBadgeText: e.target.value })}
                        placeholder="SCAN WITH CAMERA"
                        className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl px-3 py-2 text-xs text-slate-900 dark:text-white"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                      Supporting Text
                    </label>
                    <input
                      type="text"
                      value={config.qrSubtext}
                      onChange={(e) => updateConfig({ qrSubtext: e.target.value })}
                      placeholder="Order ahead, view daily stops & book catering"
                      className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl px-3 py-2 text-xs text-slate-900 dark:text-white"
                    />
                  </div>
                </div>
              )}

              {config.labelType === 'promo' && (
                <div className="space-y-4 pt-2 border-t border-slate-100 dark:border-slate-800">
                  {/* Linked Special Offers Coupon Picker */}
                  <div className="p-3.5 rounded-xl bg-amber-50/70 dark:bg-amber-950/20 border border-amber-200/80 dark:border-amber-500/30 space-y-2.5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="text-xs font-bold text-slate-900 dark:text-white flex items-center gap-1.5">
                        <Percent className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400" />
                        <span>Synced with Special Offers &amp; Promo Banner</span>
                      </span>
                      <button
                        type="button"
                        disabled={isSavingCouponToOffers}
                        onClick={handlePublishCouponToSpecialOffers}
                        className="px-2.5 py-1 bg-amber-600 hover:bg-amber-700 text-white text-[11px] font-bold rounded-lg transition cursor-pointer disabled:opacity-50"
                      >
                        {isSavingCouponToOffers ? 'Syncing...' : 'Save Code to Special Offers'}
                      </button>
                    </div>

                    {truckPromoCodes.length > 0 ? (
                      <select
                        value=""
                        onChange={(e) => {
                          const found = truckPromoCodes.find((c) => c.id === e.target.value);
                          if (found) {
                            updateConfig({
                              name: `${found.code} Coupon Label`,
                              promoCode: found.code,
                              promoHeadline: found.headline,
                              promoEyebrow: found.eyebrow || 'VIP CUSTOMER PERK',
                              promoFinePrint:
                                found.finePrint ||
                                (found.expiresAt ? `Valid through ${found.expiresAt} · Show at window` : 'Show at window')
                            });
                            showToast('success', `Loaded live coupon "${found.code}" from Special Offers.`);
                          }
                        }}
                        className="w-full bg-white dark:bg-slate-900 border border-amber-200 dark:border-amber-500/40 rounded-xl px-3 py-2 text-xs font-semibold text-slate-900 dark:text-white"
                      >
                        <option value="">— Pick Active Coupon from Special Offers ({truckPromoCodes.length}) —</option>
                        {truckPromoCodes.map((c) => (
                          <option key={c.id} value={c.id}>
                            {c.code} · {c.headline} {!c.active ? '(Paused)' : ''}
                          </option>
                        ))}
                      </select>
                    ) : (
                      <p className="text-[11px] text-amber-800 dark:text-amber-300">
                        No coupons saved in Special Offers yet — type one below and click <strong>Save Code to Special Offers</strong> to sync it automatically!
                      </p>
                    )}
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                        Top Eyebrow Text
                      </label>
                      <input
                        type="text"
                        value={config.promoEyebrow}
                        onChange={(e) => updateConfig({ promoEyebrow: e.target.value })}
                        placeholder="VIP CUSTOMER PERK"
                        className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl px-3 py-2 text-xs text-slate-900 dark:text-white"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                        Discount Code
                      </label>
                      <input
                        type="text"
                        value={config.promoCode}
                        onChange={(e) => updateConfig({ promoCode: e.target.value })}
                        placeholder="FRESH15"
                        className="w-full bg-amber-50/70 dark:bg-amber-950/30 border border-amber-300 dark:border-amber-500/40 rounded-xl px-3 py-2 text-xs font-mono font-bold uppercase text-amber-800 dark:text-amber-300"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                      Offer Headline
                    </label>
                    <input
                      type="text"
                      value={config.promoHeadline}
                      onChange={(e) => updateConfig({ promoHeadline: e.target.value, name: e.target.value })}
                      placeholder="15% OFF NEXT ORDER"
                      className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl px-3 py-2 text-xs font-bold text-slate-900 dark:text-white"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                      Expiry / Terms Fine Print
                    </label>
                    <input
                      type="text"
                      value={config.promoFinePrint}
                      onChange={(e) => updateConfig({ promoFinePrint: e.target.value })}
                      placeholder="Valid through 12/31/26 · Show at window"
                      className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl px-3 py-2 text-xs text-slate-900 dark:text-white"
                    />
                  </div>

                  <label className="flex items-center gap-2 text-xs font-semibold text-slate-700 dark:text-slate-300 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={config.includeQr}
                      onChange={(e) => updateConfig({ includeQr: e.target.checked })}
                      className="rounded border-slate-300 text-indigo-600"
                    />
                    <span>Include Tracked QR Code on Discount Sticker</span>
                  </label>

                  {config.includeQr && renderQrIntegrationPanel()}
                </div>
              )}

              {/* Allergen / Status Badges (for prep & wrap) */}
              {(config.labelType === 'prep' || config.labelType === 'wrap') && (
                <div className="space-y-2.5 pt-2.5 border-t border-slate-100 dark:border-slate-800">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                      Allergen &amp; Freshness Badges
                    </label>
                    <button
                      type="button"
                      onClick={() => setIsCustomBadgeModalOpen(true)}
                      className="px-2.5 py-1 rounded-lg bg-amber-50 dark:bg-amber-500/15 hover:bg-amber-500 text-amber-800 dark:text-amber-300 hover:text-slate-950 border border-amber-200 dark:border-amber-500/30 text-[11px] font-bold inline-flex items-center gap-1 transition cursor-pointer"
                    >
                      <Plus className="w-3 h-3" />
                      <span>Custom Allergens ({customBadges.length})</span>
                    </button>
                  </div>

                  {/* Selected Active Badges Summary */}
                  {config.allergens.length > 0 && (
                    <div className="flex flex-wrap items-center gap-1.5 p-2 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200/80 dark:border-slate-800">
                      <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 mr-1">
                        Selected:
                      </span>
                      {config.allergens.map((id) => {
                        const meta = resolveBadgePreset(id, customBadges);
                        return (
                          <button
                            key={id}
                            type="button"
                            onClick={() => toggleAllergen(id)}
                            style={{ backgroundColor: meta.bg, color: meta.fg, borderColor: meta.border }}
                            className="px-2 py-0.5 rounded-md text-[10px] font-extrabold border inline-flex items-center gap-1 cursor-pointer hover:opacity-80"
                            title="Click to remove from label"
                          >
                            <span>{meta.label}</span>
                            <X className="w-2.5 h-2.5" />
                          </button>
                        );
                      })}
                    </div>
                  )}

                  {/* Category Sub-Tabs */}
                  <div className="flex flex-wrap items-center gap-1">
                    {(
                      [
                        { id: 'dietary_freshness', label: 'Freshness & Dietary' },
                        { id: 'contains_allergen', label: 'Allergen Warnings (Contains...)' },
                        { id: 'custom', label: `My Custom (${customBadges.length})` }
                      ] as const
                    ).map((tab) => (
                      <button
                        key={tab.id}
                        type="button"
                        onClick={() => setAllergenGroupTab(tab.id)}
                        className={`px-2.5 py-1 rounded-lg text-[11px] font-bold transition cursor-pointer ${
                          allergenGroupTab === tab.id
                            ? 'bg-slate-900 dark:bg-indigo-600 text-white'
                            : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700'
                        }`}
                      >
                        {tab.label}
                      </button>
                    ))}
                  </div>

                  <div className="flex flex-wrap gap-1.5">
                    {(allergenGroupTab === 'custom'
                      ? customBadges
                      : ALLERGEN_PILLS.filter((p) => p.group === allergenGroupTab)
                    ).map((pill) => {
                      const active = config.allergens.includes(pill.id);
                      return (
                        <button
                          key={pill.id}
                          type="button"
                          onClick={() => toggleAllergen(pill.id)}
                          style={
                            active
                              ? { backgroundColor: pill.fg, color: '#ffffff', borderColor: pill.fg }
                              : { backgroundColor: pill.bg, color: pill.fg, borderColor: pill.border }
                          }
                          className={`px-2.5 py-1 rounded-lg text-[11px] font-extrabold border transition cursor-pointer ${
                            active ? 'ring-2 ring-indigo-500/40 shadow-2xs' : 'hover:opacity-90'
                          }`}
                        >
                          {active ? `✓ ${pill.label}` : pill.label}
                        </button>
                      );
                    })}

                    {allergenGroupTab === 'custom' && customBadges.length === 0 && (
                      <div className="text-xs text-slate-500 py-1 flex items-center gap-2">
                        <span>No custom allergens saved yet.</span>
                        <button
                          type="button"
                          onClick={() => setIsCustomBadgeModalOpen(true)}
                          className="font-bold text-indigo-600 dark:text-indigo-400 hover:underline cursor-pointer"
                        >
                          + Add &amp; Save Custom Allergen →
                        </button>
                      </div>
                    )}
                  </div>
                </div>
              )}

              {/* 3. Style, Logo & Alignment Controls */}
              <div className="space-y-3 pt-3 border-t border-slate-100 dark:border-slate-800">
                <label className="text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 block">
                  Style, Logo &amp; Alignment
                </label>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div>
                    <span className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300 mb-1">Font</span>
                    <div className="grid grid-cols-3 gap-1 bg-slate-100 dark:bg-slate-800 p-1 rounded-xl">
                      {(['sans', 'serif', 'mono'] as LabelFontFamily[]).map((f) => (
                        <button
                          key={f}
                          type="button"
                          onClick={() => updateConfig({ fontFamily: f })}
                          className={`py-1 rounded-lg text-[11px] font-bold capitalize cursor-pointer ${
                            config.fontFamily === f
                              ? 'bg-white dark:bg-slate-900 text-indigo-600 dark:text-indigo-400 shadow-2xs'
                              : 'text-slate-500'
                          }`}
                        >
                          {f}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div>
                    <span className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300 mb-1">Text Align</span>
                    <div className="grid grid-cols-2 gap-1 bg-slate-100 dark:bg-slate-800 p-1 rounded-xl">
                      {([
                        { id: 'left', icon: AlignLeft, label: 'Left' },
                        { id: 'center', icon: AlignCenter, label: 'Center' }
                      ] as const).map((al) => {
                        const Icon = al.icon;
                        return (
                          <button
                            key={al.id}
                            type="button"
                            onClick={() => updateConfig({ textAlign: al.id as LabelTextAlign })}
                            className={`py-1 rounded-lg text-[11px] font-bold inline-flex items-center justify-center gap-1 cursor-pointer ${
                              config.textAlign === al.id
                                ? 'bg-white dark:bg-slate-900 text-indigo-600 dark:text-indigo-400 shadow-2xs'
                                : 'text-slate-500'
                            }`}
                          >
                            <Icon className="w-3 h-3" />
                            <span>{al.label}</span>
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  <div>
                    <span className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300 mb-1">Accent Color</span>
                    <div className="flex items-center gap-1.5 pt-1">
                      {LABEL_ACCENT_COLORS.map((c) => (
                        <button
                          key={c.hex}
                          type="button"
                          title={c.name}
                          onClick={() => updateConfig({ accentColor: c.hex })}
                          className={`w-6 h-6 rounded-full cursor-pointer transition ${
                            config.accentColor === c.hex ? 'ring-2 ring-offset-2 ring-indigo-500 scale-110' : 'opacity-80 hover:opacity-100'
                          }`}
                          style={{ backgroundColor: c.hex }}
                        />
                      ))}
                    </div>
                  </div>
                </div>

                {/* Logo & Border Toggles + Custom Logo Upload */}
                <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                  <div className="flex flex-wrap items-center gap-3 text-xs">
                    <label className="inline-flex items-center gap-1.5 font-semibold text-slate-700 dark:text-slate-300 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={config.showLogo}
                        onChange={(e) => updateConfig({ showLogo: e.target.checked })}
                        className="rounded border-slate-300 text-indigo-600"
                      />
                      <span>Show Logo</span>
                    </label>
                    <label className="inline-flex items-center gap-1.5 font-semibold text-slate-700 dark:text-slate-300 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={config.showBorder}
                        onChange={(e) => updateConfig({ showBorder: e.target.checked })}
                        className="rounded border-slate-300 text-indigo-600"
                      />
                      <span>Crisp Border</span>
                    </label>
                  </div>

                  <div className="flex items-center gap-2">
                    <input
                      ref={logoFileInputRef}
                      type="file"
                      accept="image/png,image/jpeg,image/webp,image/svg+xml"
                      onChange={handleLogoFileUpload}
                      className="hidden"
                    />
                    <button
                      type="button"
                      onClick={() => logoFileInputRef.current?.click()}
                      className="px-2.5 py-1.5 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 text-[11px] font-bold rounded-lg transition inline-flex items-center gap-1 cursor-pointer"
                    >
                      <Upload className="w-3 h-3" />
                      <span>Upload Custom Logo</span>
                    </button>
                  </div>
                </div>
              </div>
            </div>

            {/* RIGHT: STICKY LIVE PREVIEW + INSTANT PRINT / PDF / QUEUE */}
            <div className="lg:col-span-6 lg:sticky lg:top-4 space-y-4">
              <div className="bg-white dark:bg-slate-900 border border-slate-200/90 dark:border-slate-800 rounded-2xl p-5 shadow-xs space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 dark:border-slate-800 pb-3">
                  <div>
                    <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                      {config.customMode ? 'Custom Element Designer (Drag & Resize)' : 'Exact WYSIWYG Print Preview'}
                    </h3>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400">
                      {spec.name} · {spec.labelWidthIn}&quot; × {spec.labelHeightIn}&quot; · Same vector engine for screen, Print &amp; PDF
                    </p>
                  </div>
                  <div className="flex items-center gap-1.5">
                    {!config.customMode && (
                      <button
                        type="button"
                        onClick={handleEnterCustomElementMode}
                        className="px-2.5 py-1 bg-indigo-600 hover:bg-indigo-700 text-white rounded-lg text-[11px] font-bold transition inline-flex items-center gap-1 cursor-pointer shadow-xs"
                      >
                        <Sparkles className="w-3 h-3" />
                        <span>Customize Elements / Fonts</span>
                      </button>
                    )}
                    {config.showLogo && (
                      <span
                        className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                          logoStatus === 'ready'
                            ? 'bg-emerald-50 dark:bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                            : logoStatus === 'loading'
                            ? 'bg-amber-50 text-amber-700'
                            : 'bg-slate-100 dark:bg-slate-800 text-slate-500'
                        }`}
                      >
                        {logoStatus === 'ready'
                          ? 'Logo Embedded ✓'
                          : logoStatus === 'loading'
                          ? 'Loading Logo...'
                          : 'No Logo Set'}
                      </span>
                    )}
                  </div>
                </div>

                {/* Live Proportional SVG Preview OR Interactive Drag & Resize Custom Canvas */}
                {config.customMode ? (
                  <CustomLabelCanvasEditor
                    config={config}
                    resolvedLogo={resolvedLogoDataUrl}
                    qrAssets={qrAssets}
                    isRegisteringQr={isRegisteringQr}
                    customBadges={customBadges}
                    onOpenManageCustomBadges={() => setIsCustomBadgeModalOpen(true)}
                    onChange={updateConfig}
                    onSelectExistingQrAsset={handleSelectExistingQrAsset}
                    onRegisterTrackedQr={handleRegisterTrackedLabelQr}
                    onExitCustomMode={() => updateConfig({ customMode: false })}
                  />
                ) : (
                  <div className="p-6 sm:p-8 rounded-2xl bg-slate-100 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 flex items-center justify-center">
                    <div
                      className="shadow-lg rounded-md overflow-hidden bg-white"
                      style={{
                        width: '100%',
                        maxWidth: config.formatId === 'thermal_2x2' ? '300px' : config.formatId === 'avery_5163' ? '480px' : '460px',
                        aspectRatio: `${spec.labelWidthIn} / ${spec.labelHeightIn}`
                      }}
                    >
                      <LiveLabelSvgCard label={config} resolvedLogo={resolvedLogoDataUrl} />
                    </div>
                  </div>
                )}

                {/* Quick Partial-Sheet / Quantity Controls */}
                <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200/80 dark:border-slate-800 space-y-3">
                  {spec.isThermal ? (
                    <div className="flex items-center justify-between gap-3">
                      <span className="text-xs font-bold text-slate-700 dark:text-slate-300">
                        Thermal Roll Copies to Print
                      </span>
                      <input
                        type="number"
                        min={1}
                        max={100}
                        value={copyCount}
                        onChange={(e) => setCopyCount(Math.max(1, Math.min(100, Number(e.target.value) || 1)))}
                        className="w-20 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg px-2.5 py-1.5 text-xs font-mono font-bold text-center text-slate-900 dark:text-white"
                      />
                    </div>
                  ) : (
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 items-end">
                      <div>
                        <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-400 mb-1">
                          Start at Slot # (Skip Used)
                        </label>
                        <input
                          type="number"
                          min={1}
                          max={spec.perSheet}
                          value={startSlot}
                          onChange={(e) => setStartSlot(Math.max(1, Math.min(spec.perSheet, Number(e.target.value) || 1)))}
                          className="w-full bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg px-2.5 py-1.5 text-xs font-mono font-bold text-slate-900 dark:text-white"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-400 mb-1">
                          Quantity ({singleLabelSlotAssignments.size} printed)
                        </label>
                        <input
                          type="number"
                          min={1}
                          max={spec.perSheet}
                          disabled={fillRemaining}
                          value={fillRemaining ? spec.perSheet - startSlot + 1 : copyCount}
                          onChange={(e) => setCopyCount(Math.max(1, Math.min(spec.perSheet, Number(e.target.value) || 1)))}
                          className="w-full bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg px-2.5 py-1.5 text-xs font-mono font-bold text-slate-900 dark:text-white disabled:opacity-60"
                        />
                      </div>
                      <label className="flex items-center gap-1.5 text-xs font-semibold text-slate-700 dark:text-slate-300 pb-1.5 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={fillRemaining}
                          onChange={(e) => setFillRemaining(e.target.checked)}
                          className="rounded border-slate-300 text-indigo-600"
                        />
                        <span>Fill Rest of Sheet</span>
                      </label>
                    </div>
                  )}

                  {/* Calibration Collapsible Toggle */}
                  <div className="pt-2 border-t border-slate-200/70 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2">
                    <button
                      type="button"
                      onClick={() => setShowCalibration(!showCalibration)}
                      className="text-[11px] font-bold text-indigo-600 dark:text-indigo-400 hover:underline inline-flex items-center gap-1 cursor-pointer"
                    >
                      <SlidersHorizontal className="w-3 h-3" />
                      <span>
                        {showCalibration ? 'Hide Printer Alignment & Cut Guides' : 'Printer Alignment (X/Y mm) & Test Grid'}
                      </span>
                    </button>
                    <span className="text-[10px] text-slate-400">Always print at 100% Actual Size</span>
                  </div>

                  {showCalibration && (
                    <div className="pt-2 space-y-2.5 text-xs">
                      <div className="grid grid-cols-2 gap-2.5">
                        <div>
                          <label className="block text-[10px] font-semibold text-slate-500 mb-0.5">
                            Horizontal Shift (mm, +Right / -Left)
                          </label>
                          <input
                            type="number"
                            step="0.5"
                            min={-10}
                            max={10}
                            value={offsetXMm}
                            onChange={(e) => setOffsetXMm(Number(e.target.value) || 0)}
                            className="w-full bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg px-2.5 py-1 text-xs font-mono"
                          />
                        </div>
                        <div>
                          <label className="block text-[10px] font-semibold text-slate-500 mb-0.5">
                            Vertical Shift (mm, +Down / -Up)
                          </label>
                          <input
                            type="number"
                            step="0.5"
                            min={-10}
                            max={10}
                            value={offsetYMm}
                            onChange={(e) => setOffsetYMm(Number(e.target.value) || 0)}
                            className="w-full bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg px-2.5 py-1 text-xs font-mono"
                          />
                        </div>
                      </div>
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <label className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-slate-700 dark:text-slate-300 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={showCutGuides}
                            onChange={(e) => setShowCutGuides(e.target.checked)}
                            className="rounded border-slate-300 text-indigo-600"
                          />
                          <span>Show Dashed Cut Guides (Plain Paper Test)</span>
                        </label>
                        {!spec.isThermal && (
                          <button
                            type="button"
                            onClick={() =>
                              unifiedLabelEngine.downloadCalibrationSheetPdf(
                                config.formatId as 'avery_5160' | 'avery_5163',
                                offsetXMm,
                                offsetYMm
                              )
                            }
                            className="px-2.5 py-1 bg-white dark:bg-slate-800 hover:bg-indigo-600 hover:text-white text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-slate-700 rounded-lg text-[11px] font-bold cursor-pointer transition"
                          >
                            Download Calibration Test PDF
                          </button>
                        )}
                      </div>
                    </div>
                  )}
                </div>

                {/* Primary Print, PDF, Save & Queue Buttons */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <button
                    type="button"
                    disabled={isPrinting}
                    onClick={() => handlePrintNow(false)}
                    className="py-3 px-4 bg-indigo-600 hover:bg-indigo-700 text-white font-bold text-xs rounded-xl transition flex items-center justify-center gap-2 cursor-pointer shadow-sm disabled:opacity-50"
                  >
                    {isPrinting ? <Loader2 className="w-4 h-4 animate-spin" /> : <Printer className="w-4 h-4" />}
                    <span>
                      {isPrinting
                        ? 'Preparing Print...'
                        : spec.isThermal
                        ? `Print ${copyCount} Thermal Label${copyCount === 1 ? '' : 's'}`
                        : `Print ${singleLabelSlotAssignments.size} Labels (${spec.shortName})`}
                    </span>
                  </button>

                  <button
                    type="button"
                    disabled={isExportingPdf}
                    onClick={() => handleDownloadPdf(false)}
                    className="py-3 px-4 bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs rounded-xl transition flex items-center justify-center gap-2 cursor-pointer shadow-sm disabled:opacity-50"
                  >
                    {isExportingPdf ? <Loader2 className="w-4 h-4 animate-spin" /> : <Download className="w-4 h-4" />}
                    <span>{isExportingPdf ? 'Building 300 DPI PDF...' : `Download PDF (${spec.shortName})`}</span>
                  </button>
                </div>

                {/* Secondary Actions: Add to Sheet Mixer, Save, Email PDF */}
                <div className="flex flex-wrap items-center gap-2 pt-1">
                  <div className="flex items-center bg-slate-100 dark:bg-slate-800 rounded-xl p-1 gap-1 flex-1 min-w-[200px]">
                    <input
                      type="number"
                      min={1}
                      max={spec.isThermal ? 50 : spec.perSheet}
                      value={addCopiesCount}
                      onChange={(e) => setAddCopiesCount(Math.max(1, Number(e.target.value) || 1))}
                      className="w-14 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg px-2 py-1 text-xs font-mono font-bold text-center text-slate-900 dark:text-white"
                      title="Copies to add to Sheet Mixer"
                    />
                    <button
                      type="button"
                      onClick={() => handleAddToMixer(config, addCopiesCount)}
                      className="flex-1 py-1.5 px-2.5 bg-white dark:bg-slate-900 hover:bg-indigo-600 hover:text-white text-slate-800 dark:text-slate-200 rounded-lg text-xs font-bold transition cursor-pointer inline-flex items-center justify-center gap-1 shadow-2xs"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      <span>Add to Sheet Mixer</span>
                    </button>
                  </div>

                  <button
                    type="button"
                    disabled={isSaving}
                    onClick={() => handleSaveLabel(false)}
                    className="px-3.5 py-2 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-200 text-xs font-bold rounded-xl transition inline-flex items-center gap-1.5 cursor-pointer"
                    title={config.id ? `Overwrite existing "${computeDefaultLabelTitle(config)}"` : 'Save label'}
                  >
                    {isSaving ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Save className="w-3.5 h-3.5 text-indigo-600 dark:text-indigo-400" />}
                    <span>{config.id ? 'Save (Update)' : 'Save'}</span>
                  </button>

                  <button
                    type="button"
                    disabled={isSaving}
                    onClick={() => handleOpenSaveAsModal('label')}
                    className="px-3.5 py-2 bg-emerald-50 dark:bg-emerald-500/15 hover:bg-emerald-600 text-emerald-800 dark:text-emerald-300 hover:text-white border border-emerald-200 dark:border-emerald-500/30 text-xs font-bold rounded-xl transition inline-flex items-center gap-1.5 cursor-pointer"
                    title="Save a brand-new copy into Saved Labels without overwriting your current label or template"
                  >
                    <Copy className="w-3.5 h-3.5" />
                    <span>Save As New Label...</span>
                  </button>

                  <button
                    type="button"
                    disabled={isSaving}
                    onClick={() => handleOpenSaveAsModal('template')}
                    className="px-3.5 py-2 bg-indigo-50 dark:bg-indigo-500/15 hover:bg-indigo-600 text-indigo-700 dark:text-indigo-300 hover:text-white border border-indigo-200 dark:border-indigo-500/30 text-xs font-bold rounded-xl transition inline-flex items-center gap-1.5 cursor-pointer"
                    title="Save as a brand-new Reusable Template in your top Templates bar without overwriting existing templates"
                  >
                    <Sparkles className="w-3.5 h-3.5" />
                    <span>Save As New Template...</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setShowEmailDrawer(!showEmailDrawer)}
                    className="px-3.5 py-2 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-200 text-xs font-bold rounded-xl transition inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <Mail className="w-3.5 h-3.5 text-indigo-600 dark:text-indigo-400" />
                    <span>Email PDF</span>
                  </button>
                </div>

                {showEmailDrawer && (
                  <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 flex items-center gap-2">
                    <input
                      type="email"
                      value={emailRecipient}
                      onChange={(e) => setEmailRecipient(e.target.value)}
                      placeholder="staff@example.com"
                      className="flex-1 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg px-3 py-1.5 text-xs text-slate-900 dark:text-white"
                    />
                    <button
                      type="button"
                      disabled={isEmailing}
                      onClick={() => handleEmailPdf(false)}
                      className="px-3.5 py-1.5 bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold rounded-lg cursor-pointer disabled:opacity-50"
                    >
                      {isEmailing ? 'Sending...' : 'Send PDF'}
                    </button>
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ===================================================================== */}
      {/* TAB 2: SHEET MIXER & PARTIAL SHEET SLOT PICKER                        */}
      {/* ===================================================================== */}
      {studioTab === 'sheet_mixer' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
          {/* Left: Queue Management */}
          <div className="lg:col-span-5 bg-white dark:bg-slate-900 border border-slate-200/90 dark:border-slate-800 rounded-2xl p-5 shadow-xs space-y-4">
            <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-3">
              <div>
                <h3 className="text-sm font-bold text-slate-900 dark:text-white">Mixed-Sheet Print Queue</h3>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Combine multiple different labels onto one {spec.name} sheet!
                </p>
              </div>
              {sheetQueue.length > 0 && (
                <button
                  type="button"
                  onClick={() => setSheetQueue([])}
                  className="text-[11px] font-bold text-rose-600 hover:underline cursor-pointer"
                >
                  Clear Queue
                </button>
              )}
            </div>

            {/* Quick Add Current Label */}
            <div className="p-3 rounded-xl bg-indigo-50/70 dark:bg-indigo-950/30 border border-indigo-200/80 dark:border-indigo-500/30 flex items-center justify-between gap-2">
              <div className="min-w-0">
                <div className="text-xs font-bold text-slate-900 dark:text-white truncate">
                  Current: {config.name || config.itemName || config.qrHeadline}
                </div>
                <div className="text-[10px] text-slate-500 uppercase">{config.labelType}</div>
              </div>
              <button
                type="button"
                onClick={() => handleAddToMixer(config, spec.isThermal ? 5 : Math.min(10, spec.perSheet))}
                className="px-3 py-1.5 bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold rounded-lg cursor-pointer shrink-0"
              >
                + Add {spec.isThermal ? 5 : Math.min(10, spec.perSheet)}
              </button>
            </div>

            {sheetQueue.length === 0 ? (
              <div className="p-6 text-center rounded-xl bg-slate-50 dark:bg-slate-950 border border-dashed border-slate-300 dark:border-slate-700 text-xs text-slate-500 space-y-2">
                <p>No mixed labels queued yet.</p>
                <p className="text-[11px]">
                  Add labels from the Designer or Saved Labels to mix e.g. 10 Tomatoes + 10 Deli Turkey + 10 Promo QRs on one 30-up sheet!
                </p>
              </div>
            ) : (
              <div className="space-y-2">
                {sheetQueue.map((item) => (
                  <div
                    key={item.queueId}
                    className="p-3 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 flex items-center justify-between gap-2"
                  >
                    <div className="min-w-0">
                      <div className="text-xs font-bold text-slate-900 dark:text-white truncate">
                        {item.label.name || item.label.itemName || item.label.qrHeadline}
                      </div>
                      <div className="text-[10px] text-slate-500 uppercase">{item.label.labelType}</div>
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <input
                        type="number"
                        min={1}
                        max={spec.isThermal ? 100 : spec.perSheet}
                        value={item.copies}
                        onChange={(e) => {
                          const val = Math.max(1, Number(e.target.value) || 1);
                          setSheetQueue((prev) =>
                            prev.map((q) => (q.queueId === item.queueId ? { ...q, copies: val } : q))
                          );
                        }}
                        className="w-14 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg px-2 py-1 text-xs font-mono font-bold text-center text-slate-900 dark:text-white"
                      />
                      <button
                        type="button"
                        onClick={() => setSheetQueue((prev) => prev.filter((q) => q.queueId !== item.queueId))}
                        className="p-1.5 text-slate-400 hover:text-rose-600 cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}

            {/* Quick Add from Saved Labels */}
            {savedLabels.length > 0 && (
              <div className="space-y-1.5 pt-2 border-t border-slate-100 dark:border-slate-800">
                <span className="text-[11px] font-bold text-slate-500 uppercase">Quick Add Saved Label</span>
                <div className="flex flex-wrap gap-1.5">
                  {savedLabels.slice(0, 8).map((sl) => (
                    <button
                      key={sl.id}
                      type="button"
                      onClick={() => handleAddToMixer(sl, spec.isThermal ? 5 : 5)}
                      className="px-2.5 py-1 bg-slate-100 dark:bg-slate-800 hover:bg-indigo-600 hover:text-white text-slate-700 dark:text-slate-200 text-[11px] font-semibold rounded-lg cursor-pointer transition"
                    >
                      + 5× {sl.name}
                    </button>
                  ))}
                </div>
              </div>
            )}

            {/* Actions */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-2">
              <button
                type="button"
                disabled={isPrinting}
                onClick={() => handlePrintNow(true)}
                className="py-2.5 px-4 bg-indigo-600 hover:bg-indigo-700 text-white font-bold text-xs rounded-xl transition flex items-center justify-center gap-2 cursor-pointer"
              >
                <Printer className="w-4 h-4" />
                <span>Print Mixed Sheet</span>
              </button>
              <button
                type="button"
                disabled={isExportingPdf}
                onClick={() => handleDownloadPdf(true)}
                className="py-2.5 px-4 bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs rounded-xl transition flex items-center justify-center gap-2 cursor-pointer"
              >
                <Download className="w-4 h-4" />
                <span>Download Mixed PDF</span>
              </button>
            </div>
          </div>

          {/* Right: Visual Interactive Partial-Sheet Grid */}
          <div className="lg:col-span-7 bg-white dark:bg-slate-900 border border-slate-200/90 dark:border-slate-800 rounded-2xl p-5 shadow-xs space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 dark:border-slate-800 pb-3">
              <div>
                <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                  Interactive {spec.name} Sheet Preview
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  {spec.isThermal
                    ? 'Thermal rolls print 1 label per page in order of your queue.'
                    : 'Click any sticker slot to mark it as already peeled / skipped so you never waste partial sheets!'}
                </p>
              </div>
              {!spec.isThermal && skippedSlots.size > 0 && (
                <button
                  type="button"
                  onClick={() => setSkippedSlots(new Set())}
                  className="px-2.5 py-1 bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 text-[11px] font-bold rounded-lg cursor-pointer"
                >
                  Reset Skipped ({skippedSlots.size})
                </button>
              )}
            </div>

            {spec.isThermal ? (
              <div className="p-8 text-center rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-xs text-slate-500">
                Thermal mode active ({spec.name}) — {totalQueuedLabels || copyCount} labels queued for sequential roll printing.
              </div>
            ) : (
              <div className="bg-slate-100 dark:bg-slate-950 p-4 rounded-xl border border-slate-200 dark:border-slate-800 overflow-x-auto">
                <div
                  className="bg-white mx-auto shadow-md border border-slate-300 p-4"
                  style={{ maxWidth: '580px' }}
                >
                  <div
                    className="grid gap-1.5"
                    style={{ gridTemplateColumns: `repeat(${spec.cols}, minmax(0, 1fr))` }}
                  >
                    {Array.from({ length: spec.perSheet }).map((_, idx) => {
                      const isSkipped = skippedSlots.has(idx);
                      const assigned = mixedSheetSlotAssignments.get(idx);
                      const resolvedForSlot = assigned?.logoUrl
                        ? extraLogos[assigned.logoUrl] || (assigned.logoUrl === config.logoUrl ? resolvedLogoDataUrl : '')
                        : resolvedLogoDataUrl;

                      return (
                        <button
                          key={idx}
                          type="button"
                          onClick={() => toggleSkippedSlot(idx)}
                          title={isSkipped ? `Slot #${idx + 1} skipped (click to enable)` : `Slot #${idx + 1} (click to skip used sticker)`}
                          className={`relative rounded border transition cursor-pointer overflow-hidden ${
                            isSkipped
                              ? 'bg-slate-200 border-dashed border-slate-400 opacity-55'
                              : assigned
                              ? 'bg-white border-indigo-300 hover:border-rose-400'
                              : 'bg-slate-50 border-dashed border-slate-300 hover:border-slate-400'
                          }`}
                          style={{ aspectRatio: `${spec.labelWidthIn} / ${spec.labelHeightIn}` }}
                        >
                          {isSkipped ? (
                            <span className="text-[10px] font-mono font-bold text-slate-500">SKIP #{idx + 1}</span>
                          ) : assigned ? (
                            <LiveLabelSvgCard label={assigned} formatId={spec.id} resolvedLogo={resolvedForSlot} />
                          ) : (
                            <span className="text-[10px] font-mono text-slate-400">#{idx + 1}</span>
                          )}
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* ===================================================================== */}
      {/* TAB 3: SAVED LABELS GALLERY                                           */}
      {/* ===================================================================== */}
      {studioTab === 'saved' && (
        <div className="space-y-4">
          {loadingSaved ? (
            <div className="p-12 text-center bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl text-xs text-slate-500">
              <Loader2 className="w-6 h-6 animate-spin text-indigo-600 mx-auto mb-2" />
              Loading saved labels...
            </div>
          ) : savedLabels.length === 0 ? (
            <div className="p-12 text-center bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl space-y-3">
              <Tag className="w-8 h-8 text-slate-400 mx-auto" />
              <div className="text-sm font-bold text-slate-900 dark:text-white">No Saved Labels Yet</div>
              <p className="text-xs text-slate-500 max-w-md mx-auto">
                Design any Food Prep, Wrap, Tracked QR, or Discount label in the Designer tab and click Save to keep it ready for 1-click daily reprinting.
              </p>
              <button
                type="button"
                onClick={() => setStudioTab('designer')}
                className="px-4 py-2 bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold rounded-xl cursor-pointer"
              >
                Create Your First Label
              </button>
            </div>
          ) : (
            <div className="space-y-4">
              {/* Filter Bar for Saved Labels vs Reusable Templates */}
              <div className="flex flex-wrap items-center justify-between gap-2 bg-white dark:bg-slate-900 border border-slate-200/90 dark:border-slate-800 rounded-2xl p-3">
                <div className="flex items-center gap-1.5">
                  {(
                    [
                      { id: 'all', label: `All Saved (${savedLabels.length})` },
                      {
                        id: 'labels',
                        label: `Gallery Labels (${savedLabels.filter((s) => !s.isReusableTemplate).length})`
                      },
                      {
                        id: 'templates',
                        label: `Reusable Templates (${savedLabels.filter((s) => s.isReusableTemplate).length})`
                      }
                    ] as const
                  ).map((f) => (
                    <button
                      key={f.id}
                      type="button"
                      onClick={() => setSavedGalleryFilter(f.id)}
                      className={`px-3 py-1.5 rounded-xl text-xs font-bold transition cursor-pointer ${
                        savedGalleryFilter === f.id
                          ? 'bg-indigo-600 text-white shadow-2xs'
                          : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700'
                      }`}
                    >
                      {f.label}
                    </button>
                  ))}
                </div>
                <span className="text-[11px] text-slate-400">
                  Tip: Click Copy on any card to create a new version without overwriting the original.
                </span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                {savedLabels
                  .filter((sl) =>
                    savedGalleryFilter === 'templates'
                      ? Boolean(sl.isReusableTemplate)
                      : savedGalleryFilter === 'labels'
                      ? !sl.isReusableTemplate
                      : true
                  )
                  .map((sl) => {
                const slSpec = LABEL_FORMAT_SPECS[sl.formatId] || LABEL_FORMAT_SPECS.avery_5160;
                const slLogo = sl.logoUrl ? extraLogos[sl.logoUrl] || resolvedLogoDataUrl : '';
                return (
                  <div
                    key={sl.id}
                    className="bg-white dark:bg-slate-900 border border-slate-200/90 dark:border-slate-800 rounded-2xl p-4 shadow-xs flex flex-col justify-between gap-3"
                  >
                    <div className="space-y-2.5">
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <span className="px-2 py-0.5 rounded-full bg-indigo-50 dark:bg-indigo-500/15 text-indigo-700 dark:text-indigo-300 text-[10px] font-bold uppercase">
                            {sl.labelType}
                          </span>
                          {sl.isReusableTemplate && (
                            <span className="px-2 py-0.5 rounded-full bg-emerald-50 dark:bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 text-[10px] font-bold uppercase">
                              Template
                            </span>
                          )}
                          {sl.customMode && (
                            <span className="px-2 py-0.5 rounded-full bg-amber-50 dark:bg-amber-500/15 text-amber-700 dark:text-amber-300 text-[10px] font-bold uppercase">
                              Custom Layout
                            </span>
                          )}
                        </div>
                        <span className="text-[10px] font-mono text-slate-500">{slSpec.shortName}</span>
                      </div>
                      <h4 className="font-bold text-sm text-slate-900 dark:text-white truncate">{sl.name}</h4>
                      <div className="p-3 rounded-xl bg-slate-100 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 flex items-center justify-center">
                        <div
                          className="w-full max-w-[260px] shadow-xs rounded overflow-hidden bg-white"
                          style={{ aspectRatio: `${slSpec.labelWidthIn} / ${slSpec.labelHeightIn}` }}
                        >
                          <LiveLabelSvgCard label={sl} resolvedLogo={slLogo} />
                        </div>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-1.5 pt-2 border-t border-slate-100 dark:border-slate-800">
                      <button
                        type="button"
                        onClick={() => {
                          setConfig({ ...sl });
                          setStudioTab('designer');
                        }}
                        className="flex-1 py-1.5 px-2.5 bg-indigo-50 dark:bg-indigo-500/15 hover:bg-indigo-600 text-indigo-700 dark:text-indigo-300 hover:text-white text-xs font-bold rounded-lg transition cursor-pointer"
                      >
                        Edit / Print
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDuplicateSavedItem(sl, false)}
                        className="py-1.5 px-2.5 bg-emerald-50 dark:bg-emerald-500/15 hover:bg-emerald-600 text-emerald-800 dark:text-emerald-300 hover:text-white text-xs font-bold rounded-lg transition inline-flex items-center gap-1 cursor-pointer"
                        title="Save a duplicate copy in Saved Labels"
                      >
                        <Copy className="w-3 h-3" />
                        <span>Copy</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDuplicateSavedItem(sl, true)}
                        className="py-1.5 px-2 bg-slate-100 dark:bg-slate-800 hover:bg-indigo-600 text-slate-700 dark:text-slate-200 hover:text-white text-xs font-bold rounded-lg transition cursor-pointer"
                        title="Save a copy as a Reusable Template"
                      >
                        + Template
                      </button>
                      <button
                        type="button"
                        onClick={() => handleAddToMixer(sl, slSpec.isThermal ? 5 : 10)}
                        className="py-1.5 px-2 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 text-xs font-bold rounded-lg transition cursor-pointer"
                        title="Add to Sheet Mixer"
                      >
                        + Queue
                      </button>
                      <button
                        type="button"
                        onClick={() => sl.id && handleDeleteSavedLabel(sl.id)}
                        className="p-1.5 text-slate-400 hover:text-rose-600 rounded-lg cursor-pointer"
                        title="Delete Label"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                );
              })}
              </div>
            </div>
          )}
        </div>
      )}

      {/* ===================================================================== */}
      {/* MODAL: MANAGE QUICK KITCHEN INGREDIENT PRESETS                        */}
      {/* ===================================================================== */}
      {isPresetModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl max-w-2xl w-full shadow-2xl overflow-hidden my-auto flex flex-col max-h-[90vh]">
            <div className="p-5 bg-slate-50/90 dark:bg-slate-950 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-3">
              <div>
                <h3 className="text-base font-bold text-slate-900 dark:text-white">
                  Edit Quick Kitchen Ingredient Presets
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Customize your prep list, default shelf-life days, storage temps, and allergen pills for {activeTruck.name}.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setIsPresetModalOpen(false)}
                className="p-1.5 text-slate-400 hover:text-slate-700 dark:hover:text-white rounded-lg hover:bg-slate-200/70 dark:hover:bg-slate-800 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-5 overflow-y-auto space-y-5 flex-1">
              {/* Add / Edit Form */}
              <form
                onSubmit={handleSavePrepPresetItem}
                className="p-4 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 space-y-3"
              >
                <div className="text-xs font-bold text-slate-900 dark:text-white">
                  {editingPresetId ? 'Edit Ingredient Preset' : 'Add New Ingredient Preset'}
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-4 gap-2.5">
                  <div className="sm:col-span-2">
                    <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-400 mb-1">
                      Ingredient Name *
                    </label>
                    <input
                      type="text"
                      required
                      value={presetNameInput}
                      onChange={(e) => setPresetNameInput(e.target.value)}
                      placeholder="e.g. Sliced Pastrami"
                      className="w-full bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl px-3 py-2 text-xs text-slate-900 dark:text-white"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-400 mb-1">
                      Shelf Life (Days)
                    </label>
                    <input
                      type="number"
                      min={1}
                      max={60}
                      value={presetDaysInput}
                      onChange={(e) => setPresetDaysInput(Number(e.target.value) || 3)}
                      className="w-full bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl px-3 py-2 text-xs font-mono text-slate-900 dark:text-white"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-400 mb-1">
                      Storage Temp
                    </label>
                    <select
                      value={presetTempInput}
                      onChange={(e) => setPresetTempInput(e.target.value)}
                      className="w-full bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl px-2.5 py-2 text-xs text-slate-900 dark:text-white"
                    >
                      {STORAGE_TEMP_OPTIONS.map((t) => (
                        <option key={t} value={t}>
                          {t}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                  <div className="flex flex-wrap items-center gap-1">
                    {allAvailableBadges.map((pill) => {
                      const active = presetAllergensInput.includes(pill.id);
                      return (
                        <button
                          key={pill.id}
                          type="button"
                          onClick={() =>
                            setPresetAllergensInput((prev) =>
                              prev.includes(pill.id) ? prev.filter((a) => a !== pill.id) : [...prev, pill.id]
                            )
                          }
                          className={`px-2 py-0.5 rounded-md text-[10px] font-bold border cursor-pointer ${
                            active
                              ? 'bg-indigo-600 text-white border-indigo-600'
                              : 'bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-400 border-slate-200 dark:border-slate-700'
                          }`}
                        >
                          {pill.label}
                        </button>
                      );
                    })}
                  </div>

                  <div className="flex items-center gap-1.5">
                    {editingPresetId && (
                      <button
                        type="button"
                        onClick={() => {
                          setEditingPresetId(null);
                          setPresetNameInput('');
                        }}
                        className="px-3 py-1.5 bg-slate-200 dark:bg-slate-800 text-slate-700 dark:text-slate-300 text-xs font-bold rounded-lg cursor-pointer"
                      >
                        Cancel
                      </button>
                    )}
                    <button
                      type="submit"
                      className="px-3.5 py-1.5 bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold rounded-lg cursor-pointer"
                    >
                      {editingPresetId ? 'Update Preset' : '+ Add Preset'}
                    </button>
                  </div>
                </div>
              </form>

              {/* Current Presets List */}
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-slate-700 dark:text-slate-300">
                    Your Saved Presets ({prepPresets.length})
                  </span>
                  <button
                    type="button"
                    onClick={handleResetPrepPresets}
                    className="text-[11px] font-semibold text-slate-500 hover:text-indigo-600 cursor-pointer"
                  >
                    Restore Defaults
                  </button>
                </div>

                <div className="divide-y divide-slate-100 dark:divide-slate-800 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
                  {prepPresets.map((p) => (
                    <div
                      key={p.id}
                      className="p-3 bg-white dark:bg-slate-900 flex items-center justify-between gap-3 text-xs"
                    >
                      <div className="min-w-0">
                        <div className="font-bold text-slate-900 dark:text-white truncate">{p.name}</div>
                        <div className="text-[11px] text-slate-500 dark:text-slate-400">
                          +{p.days} day{p.days === 1 ? '' : 's'} · {p.temp}
                          {p.allergens.length > 0 ? ` · ${p.allergens.join(', ')}` : ''}
                        </div>
                      </div>
                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          type="button"
                          onClick={() => {
                            setEditingPresetId(p.id);
                            setPresetNameInput(p.name);
                            setPresetDaysInput(p.days);
                            setPresetTempInput(p.temp);
                            setPresetAllergensInput(p.allergens || []);
                          }}
                          className="p-1.5 text-slate-500 hover:text-indigo-600 rounded-lg cursor-pointer"
                          title="Edit Preset"
                        >
                          <Edit2 className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDeletePrepPresetItem(p.id)}
                          className="p-1.5 text-slate-400 hover:text-rose-600 rounded-lg cursor-pointer"
                          title="Delete Preset"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ===================================================================== */}
      {/* MODAL: SAVE AS NEW LABEL OR NEW REUSABLE TEMPLATE                     */}
      {/* ===================================================================== */}
      {isSaveAsModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4">
          <form
            onSubmit={handleConfirmSaveAs}
            className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl max-w-md w-full shadow-2xl overflow-hidden space-y-4 p-5"
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <h3 className="text-base font-bold text-slate-900 dark:text-white">
                  Save As New Copy
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  Creates a brand-new saved version without overwriting your existing label or template.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setIsSaveAsModalOpen(false)}
                className="p-1 text-slate-400 hover:text-slate-700 dark:hover:text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                New Version Name
              </label>
              <input
                type="text"
                required
                autoFocus
                value={saveAsNameInput}
                onChange={(e) => setSaveAsNameInput(e.target.value)}
                placeholder="e.g., Deli Turkey Wrap v2"
                className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-xl px-3.5 py-2.5 text-xs sm:text-sm font-bold text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-indigo-500"
              />
            </div>

            <div className="space-y-1.5">
              <label className="block text-xs font-bold text-slate-700 dark:text-slate-300">
                Where should this new copy be saved?
              </label>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setSaveAsTargetMode('label')}
                  className={`p-3 rounded-xl border text-left transition cursor-pointer ${
                    saveAsTargetMode === 'label'
                      ? 'bg-emerald-50 dark:bg-emerald-500/15 border-emerald-500 text-emerald-900 dark:text-emerald-200 ring-1 ring-emerald-500/40'
                      : 'bg-slate-50 dark:bg-slate-950 border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-300'
                  }`}
                >
                  <div className="text-xs font-extrabold flex items-center gap-1.5">
                    <Tag className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                    <span>New Label in Gallery</span>
                  </div>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-1">
                    Saves to your Saved Labels gallery for daily printing.
                  </p>
                </button>

                <button
                  type="button"
                  onClick={() => setSaveAsTargetMode('template')}
                  className={`p-3 rounded-xl border text-left transition cursor-pointer ${
                    saveAsTargetMode === 'template'
                      ? 'bg-indigo-50 dark:bg-indigo-500/15 border-indigo-500 text-indigo-900 dark:text-indigo-200 ring-1 ring-indigo-500/40'
                      : 'bg-slate-50 dark:bg-slate-950 border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-300'
                  }`}
                >
                  <div className="text-xs font-extrabold flex items-center gap-1.5">
                    <Sparkles className="w-3.5 h-3.5 text-indigo-600 dark:text-indigo-400" />
                    <span>New Reusable Template</span>
                  </div>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-1">
                    Pins to your top Templates bar with live menu pulldowns.
                  </p>
                </button>
              </div>
            </div>

            <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100 dark:border-slate-800">
              <button
                type="button"
                onClick={() => setIsSaveAsModalOpen(false)}
                className="px-3.5 py-2 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 text-xs font-bold cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={isSaving}
                className="px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer shadow-sm disabled:opacity-50"
              >
                {isSaving ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Copy className="w-3.5 h-3.5" />}
                <span>
                  {saveAsTargetMode === 'template' ? 'Save New Template' : 'Save New Label'}
                </span>
              </button>
            </div>
          </form>
        </div>
      )}

      {/* ===================================================================== */}
      {/* MODAL: MANAGE & SAVE CUSTOM ALLERGENS & FRESHNESS BADGES              */}
      {/* ===================================================================== */}
      {isCustomBadgeModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl max-w-lg w-full shadow-2xl overflow-hidden my-auto flex flex-col max-h-[90vh]">
            <div className="p-5 bg-slate-50/90 dark:bg-slate-950 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-3">
              <div>
                <h3 className="text-base font-bold text-slate-900 dark:text-white">
                  Custom Allergens &amp; Freshness Badges
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  Save custom allergens or kitchen tags for {activeTruck.name} — available in both Smart Labels and Custom Element Designer.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setIsCustomBadgeModalOpen(false)}
                className="p-1.5 text-slate-400 hover:text-slate-700 dark:hover:text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-5 overflow-y-auto space-y-5">
              <form onSubmit={handleCreateCustomBadge} className="space-y-3.5 p-4 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800">
                <div>
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                    Allergen or Badge Text
                  </label>
                  <input
                    type="text"
                    required
                    value={customBadgeLabelInput}
                    onChange={(e) => setCustomBadgeLabelInput(e.target.value)}
                    placeholder="e.g., PISTACHIO, CILANTRO, HOUSE AIOLI, BEST IN 48H..."
                    className="w-full bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-xl px-3 py-2 text-xs font-bold text-slate-900 dark:text-white uppercase focus:outline-none focus:ring-2 focus:ring-indigo-500"
                  />
                </div>

                <label className="flex items-center gap-2 text-xs font-semibold text-slate-700 dark:text-slate-300 cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={customBadgePrefixContains}
                    onChange={(e) => setCustomBadgePrefixContains(e.target.checked)}
                    className="rounded border-slate-300 text-indigo-600"
                  />
                  <span>Prefix with &ldquo;CONTAINS:&rdquo; (for allergen warnings)</span>
                </label>

                <div>
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1.5">
                    Badge Color Style
                  </label>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                    {CUSTOM_BADGE_COLOR_THEMES.map((theme) => {
                      const active = customBadgeThemeId === theme.id;
                      return (
                        <button
                          key={theme.id}
                          type="button"
                          onClick={() => setCustomBadgeThemeId(theme.id)}
                          className={`p-2 rounded-lg border text-left flex items-center justify-between gap-2 cursor-pointer transition ${
                            active
                              ? 'ring-2 ring-indigo-500 border-indigo-500 bg-white dark:bg-slate-900'
                              : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 hover:border-slate-300'
                          }`}
                        >
                          <span className="text-[11px] font-semibold text-slate-700 dark:text-slate-200 truncate">
                            {theme.name}
                          </span>
                          <span
                            style={{
                              backgroundColor: theme.bg,
                              color: theme.fg,
                              borderColor: theme.border
                            }}
                            className="px-2 py-0.5 rounded text-[10px] font-extrabold border shrink-0"
                          >
                            SAMPLE
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Live Badge Preview + Save CTA */}
                <div className="flex items-center justify-between gap-3 pt-2 border-t border-slate-200 dark:border-slate-800">
                  <div className="flex items-center gap-2 min-w-0">
                    <span className="text-[11px] font-semibold text-slate-500">Preview:</span>
                    {(() => {
                      const th =
                        CUSTOM_BADGE_COLOR_THEMES.find((t) => t.id === customBadgeThemeId) ||
                        CUSTOM_BADGE_COLOR_THEMES[0];
                      const rawText = (customBadgeLabelInput.trim() || 'SESAME').toUpperCase();
                      const previewText =
                        customBadgePrefixContains && !/^CONTAINS\s*:/i.test(rawText)
                          ? `CONTAINS: ${rawText}`
                          : rawText;
                      return (
                        <span
                          style={{ backgroundColor: th.bg, color: th.fg, borderColor: th.border }}
                          className="px-2.5 py-1 rounded-lg text-[11px] font-extrabold border-2 truncate"
                        >
                          {previewText}
                        </span>
                      );
                    })()}
                  </div>

                  <button
                    type="submit"
                    className="px-3.5 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold shrink-0 cursor-pointer shadow-2xs"
                  >
                    + Save Custom Badge
                  </button>
                </div>
              </form>

              <div className="space-y-2">
                <span className="text-xs font-bold text-slate-700 dark:text-slate-300 block">
                  Saved Custom Allergens &amp; Badges ({customBadges.length})
                </span>
                {customBadges.length === 0 ? (
                  <div className="p-4 rounded-xl border border-dashed border-slate-200 dark:border-slate-800 text-center text-xs text-slate-500">
                    No custom badges saved yet. Create one above to reuse it across all labels and templates.
                  </div>
                ) : (
                  <div className="divide-y divide-slate-100 dark:divide-slate-800 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
                    {customBadges.map((b) => (
                      <div
                        key={b.id}
                        className="p-2.5 px-3 bg-white dark:bg-slate-900 flex items-center justify-between gap-2"
                      >
                        <span
                          style={{ backgroundColor: b.bg, color: b.fg, borderColor: b.border }}
                          className="px-2.5 py-1 rounded-lg text-[11px] font-extrabold border"
                        >
                          {b.label}
                        </span>
                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => {
                              if (!config.allergens.includes(b.id)) {
                                toggleAllergen(b.id);
                              }
                              showToast('success', `Added "${b.label}" to active label.`);
                            }}
                            className="px-2.5 py-1 rounded-lg bg-indigo-50 dark:bg-indigo-500/15 hover:bg-indigo-600 text-indigo-700 dark:text-indigo-300 hover:text-white text-[11px] font-bold transition cursor-pointer"
                          >
                            + Use on Label
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDeleteCustomBadge(b.id)}
                            className="p-1.5 text-slate-400 hover:text-rose-600 rounded-lg cursor-pointer"
                            title="Delete Custom Badge"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
