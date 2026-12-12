import React, { useState, useEffect, useRef } from 'react';
import { 
  QrCode, Download, Printer, RefreshCw, Sparkles, 
  UtensilsCrossed, Star, Calendar, Link2, Palette, 
  CheckCircle2, BarChart2, Layout, FileText, Square, CreditCard,
  ChevronRight, Tag, Mail, MessageSquare,
  Save, AlertCircle, Layers, ExternalLink, Activity, ToggleLeft, ToggleRight,
  Plus, FolderHeart, Zap, MapPin, Compass
} from 'lucide-react';
import { Truck, Location } from '../../types';
import { useAuth } from '../../firebase';
import { qrCodeService, SavedQrPoster, SignageTemplateFormat, QrGeoAttributionMode } from '../../services/qrCodeService';
import { getProtectedQrUrlError } from '../../utils/qrUrlGuard';
import { qrAnalyticsService } from '../../services/qrAnalyticsService';
import { locationService } from '../../services/locationService';
import { QrAnalyticsDashboard } from '../admin/QrAnalyticsDashboard';
import { qrExportService } from '../../services/qrExportService';
import {
  SIGNAGE_FORMAT_SPECS,
  buildSignageSvg,
  rasterizeSignageSvgToPng,
  signageSvgEngine
} from '../../services/signageSvgEngine';
import { resolveLogoDataUrl } from '../../services/unifiedLabelEngine';
import { deliveryService } from '../../services/deliveryService';
import { QrPosterGalleryView } from './QrPosterGalleryView';

export type { SignageTemplateFormat };

export interface EmbeddedQrCodeStudioProps {
  truck: Truck;
  initialTab?: 'signage' | 'gallery' | 'standalone_qr' | 'analytics' | 'labels';
  initialPosterToEdit?: SavedQrPoster | null;
  embeddedInHub?: boolean;
  onConfigSaved?: () => void;
  onNavigateToKitchenLabels?: () => void;
}

export const EmbeddedQrCodeStudio: React.FC<EmbeddedQrCodeStudioProps> = ({
  truck,
  initialTab = 'signage',
  initialPosterToEdit = null,
  embeddedInHub = false,
  onConfigSaved,
  onNavigateToKitchenLabels
}) => {
  const { currentUser } = useAuth();
  const printRef = useRef<HTMLDivElement>(null);
  const standaloneQrRef = useRef<HTMLDivElement>(null);

  // Main Studio Tabs: 'signage' | 'gallery' | 'standalone_qr' | 'analytics'
  const [studioTab, setStudioTab] = useState<'signage' | 'gallery' | 'standalone_qr' | 'analytics'>(
    initialTab === 'labels' ? 'signage' : initialTab
  );

  // Saved posters count for badge
  const [savedPosterCount, setSavedPosterCount] = useState<number>(0);

  // Poster identity & campaign title for Gallery / QR Tracking Asset
  const [activePosterId, setActivePosterId] = useState<string>(
    () => `poster_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`
  );
  const [isEditingExistingPoster, setIsEditingExistingPoster] = useState<boolean>(false);
  const [posterTitle, setPosterTitle] = useState<string>(`${truck.name} - Window Decal`);

  // Real Production Scan Tracking Toggle (per poster asset)
  const [enableTracking, setEnableTracking] = useState<boolean>(true);

  // GPS Coordinate Attribution Mode & Assigned Physical Location
  const [geoMode, setGeoMode] = useState<QrGeoAttributionMode>('auto_all');
  const [assignedLocationId, setAssignedLocationId] = useState<string>('unassigned');
  const [availableLocations, setAvailableLocations] = useState<Location[]>([]);

  // Signage Template format
  const [selectedSignTemplate, setSelectedSignTemplate] = useState<SignageTemplateFormat>('window_decal');

  // Target preset types & banners
  const [presetType, setPresetType] = useState<'menu' | 'review' | 'catering' | 'custom'>('menu');
  const [customUrl, setCustomUrl] = useState('');
  const [titleText, setTitleText] = useState('SCAN FOR LIVE MENU & DEALS!');
  const [subtitleText, setSubtitleText] = useState(`Scan with your phone camera to order or review ${truck.name}`);
  const [promoBadgeText, setPromoBadgeText] = useState('⚡ ORDER AHEAD & SKIP THE LINE');
  
  // Color customization
  const [fgColor, setFgColor] = useState('#0f172a');
  const [bgColor, setBgColor] = useState('#ffffff');

  // Center logo overlay state
  const [showCenterLogo, setShowCenterLogo] = useState(true);
  const [centerLogoUrl, setCenterLogoUrl] = useState(truck.logo || truck.image || '');
  const [logoShape, setLogoShape] = useState<'circle' | 'squircle' | 'square'>('circle');

  // Generated state & feedback
  const [qrDataUrl, setQrDataUrl] = useState<string | null>(null);
  const [resolvedLogoDataUrl, setResolvedLogoDataUrl] = useState<string>('');
  const [showCutGuides, setShowCutGuides] = useState<boolean>(true);
  const [multiUpSheet, setMultiUpSheet] = useState<boolean>(false);
  const [generating, setGenerating] = useState(false);
  const [saving, setSaving] = useState(false);
  const [savingToGallery, setSavingToGallery] = useState(false);
  const [testingScan, setTestingScan] = useState(false);
  const [exporting, setExporting] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; message: string; showGalleryJump?: boolean; showAnalyticsJump?: boolean } | null>(null);

  // Send to Yourself Modal State
  const [showSendModal, setShowSendModal] = useState(false);
  const [sendEmailAddress, setSendEmailAddress] = useState(truck.email || currentUser?.email || '');
  const [sendingEmail, setSendingEmail] = useState(false);

  // Subscribe to saved poster count and load available physical locations
  useEffect(() => {
    const unsub = qrCodeService.subscribeToPosters([truck.id], (posters) => {
      setSavedPosterCount(posters.length);
    });
    locationService.getAllLocations().then((locs) => {
      setAvailableLocations(locs.filter((l) => !l.isArchived));
    }).catch(() => {});
    return () => unsub();
  }, [truck.id]);

  // Resolve truck logo as CORS-free embedded data URL for 100% reliable SVG/PDF/Print export
  useEffect(() => {
    let cancelled = false;
    const rawLogo = (truck.logo || truck.image || '').trim();
    if (!rawLogo) {
      setResolvedLogoDataUrl('');
      return;
    }
    resolveLogoDataUrl(rawLogo).then((dataUrl) => {
      if (!cancelled) setResolvedLogoDataUrl(dataUrl);
    }).catch(() => {
      if (!cancelled) setResolvedLogoDataUrl('');
    });
    return () => {
      cancelled = true;
    };
  }, [truck.logo, truck.image]);

  const signageRenderConfig = React.useMemo(
    () => ({
      format: selectedSignTemplate,
      truckName: truck.name,
      posterTitle,
      titleText,
      subtitleText,
      promoBadgeText,
      fgColor,
      bgColor,
      logoUrl: truck.logo || truck.image || '',
      showLogo: true
    }),
    [selectedSignTemplate, truck.name, truck.logo, truck.image, posterTitle, titleText, subtitleText, promoBadgeText, fgColor, bgColor]
  );

  const liveSignageSvg = React.useMemo(
    () => buildSignageSvg(signageRenderConfig, qrDataUrl || '', resolvedLogoDataUrl),
    [signageRenderConfig, qrDataUrl, resolvedLogoDataUrl]
  );

  const activeSignSpec = SIGNAGE_FORMAT_SPECS[selectedSignTemplate] || SIGNAGE_FORMAT_SPECS.window_decal;

  // Load initialPosterToEdit if passed from parent hub/page
  useEffect(() => {
    if (initialPosterToEdit) {
      handleLoadPosterIntoStudio(initialPosterToEdit);
    }
  }, [initialPosterToEdit]);

  const selectedAssignedLocation = React.useMemo(() => {
    if (!assignedLocationId || assignedLocationId === 'unassigned') return null;
    return availableLocations.find((l) => l.id === assignedLocationId) || null;
  }, [assignedLocationId, availableLocations]);

  // Derive target destination URL & trackable scan URL (includes posterId and GPS attribution params when tracking is enabled)
  const { destinationUrl: rawDestUrl, scanUrl: targetUrl } = React.useMemo(() => {
    return qrCodeService.buildPosterUrls({
      truckId: truck.id,
      posterId: activePosterId,
      posterTitle,
      presetType,
      customUrl,
      geoMode,
      locationId:
        (geoMode === 'assigned_location' || geoMode === 'auto_all') && selectedAssignedLocation
          ? selectedAssignedLocation.id
          : undefined,
      locationName:
        (geoMode === 'assigned_location' || geoMode === 'auto_all') && selectedAssignedLocation
          ? selectedAssignedLocation.name
          : undefined,
      latitude:
        (geoMode === 'assigned_location' || geoMode === 'auto_all') && selectedAssignedLocation
          ? selectedAssignedLocation.latitude
          : undefined,
      longitude:
        (geoMode === 'assigned_location' || geoMode === 'auto_all') && selectedAssignedLocation
          ? selectedAssignedLocation.longitude
          : undefined,
      isTrackingAsset: enableTracking
    });
  }, [truck.id, activePosterId, posterTitle, presetType, customUrl, geoMode, selectedAssignedLocation, enableTracking]);

  // Load saved truck default config on mount (when not editing a specific poster)
  useEffect(() => {
    if (initialPosterToEdit) return;
    const loadSaved = async () => {
      const saved = await qrCodeService.getTruckQrConfig(truck.id);
      if (saved) {
        setPresetType(saved.presetType || 'menu');
        if (saved.targetUrl && saved.presetType === 'custom') setCustomUrl(saved.targetUrl);
        if (saved.customTitle) setTitleText(saved.customTitle);
        if (saved.customSubtitle) setSubtitleText(saved.customSubtitle);
        if (saved.fgColor) setFgColor(saved.fgColor);
        if (saved.bgColor) setBgColor(saved.bgColor);
        if (saved.showCenterLogo !== undefined) setShowCenterLogo(saved.showCenterLogo);
        if (saved.centerLogoUrl) setCenterLogoUrl(saved.centerLogoUrl);
        if (saved.logoShape) setLogoShape(saved.logoShape);
      } else {
        setCenterLogoUrl(truck.logo || truck.image || '');
      }
      setPosterTitle(`${truck.name} - Window Decal`);
      setIsEditingExistingPoster(false);
      setActivePosterId(`poster_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`);
    };
    loadSaved();
  }, [truck.id]);

  // Generate QR Code with center logo overlay
  useEffect(() => {
    let isCancelled = false;
    const generateCode = async () => {
      setGenerating(true);
      try {
        const url = await qrCodeService.generateQrWithLogo(targetUrl, {
          fgColor,
          bgColor,
          logoUrl: showCenterLogo ? centerLogoUrl : undefined,
          logoShape,
          width: 600,
          margin: 2
        });
        if (!isCancelled) {
          setQrDataUrl(url);
        }
      } catch (err) {
        console.error('Failed to generate QR Code:', err);
      } finally {
        if (!isCancelled) setGenerating(false);
      }
    };

    const timer = setTimeout(generateCode, 150);
    return () => {
      isCancelled = true;
      clearTimeout(timer);
    };
  }, [targetUrl, fgColor, bgColor, showCenterLogo, centerLogoUrl, logoShape]);

  // Load a saved poster from the gallery into the Studio for editing
  const handleLoadPosterIntoStudio = (poster: SavedQrPoster) => {
    setActivePosterId(poster.id);
    setIsEditingExistingPoster(true);
    setPosterTitle(poster.posterTitle);
    setSelectedSignTemplate(poster.signTemplate || 'window_decal');
    setPresetType(poster.presetType || 'menu');
    setCustomUrl(poster.customUrl || '');
    setTitleText(poster.titleText || 'SCAN FOR LIVE MENU & DEALS!');
    setSubtitleText(poster.subtitleText || `Scan with your phone camera to order or review ${truck.name}`);
    if (poster.promoBadgeText !== undefined) setPromoBadgeText(poster.promoBadgeText);
    setFgColor(poster.fgColor || '#0f172a');
    setBgColor(poster.bgColor || '#ffffff');
    setShowCenterLogo(poster.showCenterLogo !== false);
    setCenterLogoUrl(poster.centerLogoUrl || truck.logo || truck.image || '');
    setLogoShape(poster.logoShape || 'circle');
    setGeoMode(poster.geoMode || 'auto_all');
    setAssignedLocationId(poster.locationId || 'unassigned');
    setEnableTracking(poster.isTrackingAsset);
    setStudioTab('signage');
    setFeedback({
      type: 'success',
      message: `Loaded "${poster.posterTitle}" into the Signage Studio for editing.`
    });
    setTimeout(() => setFeedback(null), 3500);
  };

  // Start a fresh new poster ID
  const handleStartNewPoster = () => {
    const newId = `poster_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
    setActivePosterId(newId);
    setIsEditingExistingPoster(false);
    const formatNames: Record<SignageTemplateFormat, string> = {
      window_decal: 'Window Decal',
      table_tent: 'Table Tent',
      flyer_poster: 'Full Poster',
      mini_card: 'Mini Card'
    };
    setPosterTitle(`${truck.name} - ${formatNames[selectedSignTemplate]}`);
    setFeedback({
      type: 'success',
      message: 'Ready to save as a brand-new poster campaign in your gallery!'
    });
    setTimeout(() => setFeedback(null), 3000);
  };

  // Save Marketing Poster to the Dedicated QR Poster Gallery (and optionally as a Tracked QR Asset)
  const handleSavePosterToGallery = async (saveAsNewCopy = false) => {
    setSavingToGallery(true);
    try {
      const targetPosterId = saveAsNewCopy
        ? `poster_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`
        : activePosterId;

      const targetPosterTitle = saveAsNewCopy
        ? `${posterTitle.trim() || truck.name} (Variant)`
        : posterTitle.trim() || `${truck.name} Marketing Poster`;

      // Render crisp WYSIWYG SVG signage into PNG preview for gallery thumbnails
      let previewDataUrl = qrDataUrl || '';
      if (studioTab !== 'standalone_qr') {
        try {
          const thumbW = Math.min(1200, activeSignSpec.svgWidth);
          const thumbH = Math.round((thumbW / activeSignSpec.svgWidth) * activeSignSpec.svgHeight);
          previewDataUrl = await rasterizeSignageSvgToPng(liveSignageSvg, thumbW, thumbH);
        } catch (snapErr) {
          console.warn('Could not rasterize SVG signage preview, falling back to QR image:', snapErr);
        }
      } else if (standaloneQrRef.current) {
        try {
          previewDataUrl = await qrExportService.rasterizeElementToScaledImageDataUrl(standaloneQrRef.current, 2);
        } catch (snapErr) {
          console.warn('Could not snapshot standalone QR element, falling back to QR image:', snapErr);
        }
      }

      const savedPoster = await qrCodeService.savePosterToGallery({
        id: targetPosterId,
        truckId: truck.id,
        truckName: truck.name,
        ownerId: currentUser?.uid || truck.ownerId,
        posterTitle: targetPosterTitle,
        presetType,
        signTemplate: selectedSignTemplate,
        customUrl,
        titleText,
        subtitleText,
        promoBadgeText,
        fgColor,
        bgColor,
        showCenterLogo,
        centerLogoUrl,
        logoShape,
        geoMode,
        locationId: selectedAssignedLocation ? selectedAssignedLocation.id : 'unassigned',
        locationName: selectedAssignedLocation
          ? selectedAssignedLocation.name
          : geoMode === 'active_shift'
          ? 'Auto Active Truck Shift'
          : geoMode === 'device_gps'
          ? 'Customer Live GPS Scan'
          : 'Auto Hybrid (GPS / Shift / Venue)',
        latitude: selectedAssignedLocation?.latitude,
        longitude: selectedAssignedLocation?.longitude,
        previewDataUrl,
        qrDataUrl: qrDataUrl || undefined,
        isTrackingAsset: enableTracking
      });

      // Also keep the truck's default QR config synchronized
      await qrCodeService.saveTruckQrConfig({
        truckId: truck.id,
        truckName: truck.name,
        ownerId: currentUser?.uid || truck.ownerId,
        presetType,
        targetUrl: savedPoster.scanUrl,
        customTitle: titleText,
        customSubtitle: subtitleText,
        fgColor,
        bgColor,
        showCenterLogo,
        centerLogoUrl,
        logoShape,
        geoMode,
        locationId: selectedAssignedLocation?.id,
        locationName: selectedAssignedLocation?.name,
        latitude: selectedAssignedLocation?.latitude,
        longitude: selectedAssignedLocation?.longitude
      });

      setActivePosterId(savedPoster.id);
      setPosterTitle(savedPoster.posterTitle);
      setIsEditingExistingPoster(true);

      setFeedback({
        type: 'success',
        message: enableTracking
          ? `Saved "${savedPoster.posterTitle}" to Poster Gallery as an active Tracked QR Asset!`
          : `Saved "${savedPoster.posterTitle}" to Poster Gallery!`,
        showGalleryJump: true
      });

      if (onConfigSaved) onConfigSaved();
    } catch (e) {
      console.error('Failed to save poster to gallery:', e);
      setFeedback({ type: 'error', message: 'Failed to save poster to gallery. Please try again.' });
    } finally {
      setSavingToGallery(false);
    }
  };

  // Save Default Truck Config to Firestore
  const handleSaveConfig = async () => {
    setSaving(true);
    try {
      await handleSavePosterToGallery(false);
    } finally {
      setSaving(false);
    }
  };

  // Trigger a live backend test scan directly from the Studio
  const handleTriggerTestScan = async () => {
    setTestingScan(true);
    try {
      let browserLat: number | undefined;
      let browserLng: number | undefined;
      if ((geoMode === 'device_gps' || geoMode === 'auto_all') && typeof navigator !== 'undefined' && navigator.geolocation) {
        try {
          const pos = await new Promise<GeolocationPosition | null>((resolve) => {
            const t = setTimeout(() => resolve(null), 900);
            navigator.geolocation.getCurrentPosition(
              (p) => { clearTimeout(t); resolve(p); },
              () => { clearTimeout(t); resolve(null); },
              { timeout: 800, maximumAge: 60000 }
            );
          });
          if (pos) {
            browserLat = pos.coords.latitude;
            browserLng = pos.coords.longitude;
          }
        } catch {}
      }

      await qrAnalyticsService.recordScan({
        truckId: truck.id,
        truckName: truck.name,
        posterId: enableTracking ? activePosterId : undefined,
        posterTitle: posterTitle.trim() || `${truck.name} Poster`,
        presetType,
        geoMode,
        locationId: selectedAssignedLocation?.id,
        locationName: selectedAssignedLocation?.name,
        latitude: browserLat ?? selectedAssignedLocation?.latitude,
        longitude: browserLng ?? selectedAssignedLocation?.longitude,
        geoSource: browserLat !== undefined ? 'device_gps' : selectedAssignedLocation ? 'assigned_location' : undefined,
        destinationUrl: rawDestUrl
      });
      setFeedback({
        type: 'success',
        message: `Test scan recorded for "${posterTitle.trim() || truck.name}" using ${
          geoMode === 'active_shift'
            ? 'Active Truck Shift Schedule'
            : geoMode === 'assigned_location'
            ? `Assigned Venue (${selectedAssignedLocation?.name || 'Venue'})`
            : geoMode === 'device_gps'
            ? 'Scanner Device / IP GPS'
            : 'Smart Hybrid (All 3 GPS Modes)'
        }!`,
        showAnalyticsJump: true
      });
    } catch (err) {
      console.error('Failed to trigger test scan:', err);
      setFeedback({
        type: 'error',
        message: 'Failed to record test scan. Please try again.'
      });
    } finally {
      setTestingScan(false);
    }
  };

  // Vector-Exact Iframe Print Signage
  const handlePrint = async () => {
    if (studioTab === 'signage') {
      try {
        await signageSvgEngine.printSignageDirect({
          config: signageRenderConfig,
          qrDataUrl: qrDataUrl || '',
          filenameBase: `${truck.name}_${posterTitle}`,
          showCutGuides,
          multiUp: multiUpSheet
        });
        return;
      } catch (err) {
        console.error('Direct SVG print failed:', err);
      }
    }
    if (standaloneQrRef.current) {
      try {
        const snap = await qrExportService.rasterizeElementToScaledImageDataUrl(standaloneQrRef.current, 3);
        qrExportService.printPosterDataUrl(snap, `${truck.name} - ${posterTitle}`);
        return;
      } catch {
        // Fallback to qrDataUrl or native print
      }
    }
    if (qrDataUrl) {
      qrExportService.printPosterDataUrl(qrDataUrl, `${truck.name} - ${posterTitle}`);
    } else {
      window.print();
    }
  };

  // Export Calibrated US Letter PDF
  const handleExportPdf = async () => {
    setExporting('pdf');
    try {
      const baseName = `${truck.name.toLowerCase().replace(/[^a-z0-9]/g, '_')}_${studioTab === 'standalone_qr' ? 'qr_code' : selectedSignTemplate}`;
      if (studioTab === 'signage') {
        await signageSvgEngine.downloadSignagePdf({
          config: signageRenderConfig,
          qrDataUrl: qrDataUrl || '',
          filenameBase: baseName,
          showCutGuides,
          multiUp: multiUpSheet
        });
      } else {
        await qrExportService.exportToPdf(standaloneQrRef.current, {
          filename: baseName,
          title: titleText,
          truckName: truck.name,
          qrDataUrl: qrDataUrl || undefined,
          layoutType: 'single'
        });
      }
      setFeedback({ type: 'success', message: `Calibrated ${activeSignSpec.shortName} PDF exported!` });
      setTimeout(() => setFeedback(null), 3000);
    } catch (e) {
      console.error('PDF export failed:', e);
      setFeedback({ type: 'error', message: 'Failed to export PDF.' });
    } finally {
      setExporting(null);
    }
  };

  // Export High-Res 300-DPI PNG
  const handleExportPng = async () => {
    setExporting('png');
    try {
      const baseName = `${truck.name.toLowerCase().replace(/[^a-z0-9]/g, '_')}_${studioTab === 'standalone_qr' ? 'qr_code' : selectedSignTemplate}`;
      if (studioTab === 'signage') {
        await signageSvgEngine.downloadSignagePng(signageRenderConfig, qrDataUrl || '', baseName);
      } else {
        await qrExportService.exportToPng(standaloneQrRef.current, qrDataUrl || '', baseName);
      }
      setFeedback({ type: 'success', message: '300-DPI PNG downloaded!' });
      setTimeout(() => setFeedback(null), 3000);
    } catch (e) {
      console.error('PNG export failed:', e);
      setFeedback({ type: 'error', message: 'Failed to export PNG.' });
    } finally {
      setExporting(null);
    }
  };

  // Export Vector SVG
  const handleExportSvg = async () => {
    setExporting('svg');
    try {
      if (studioTab === 'signage') {
        await signageSvgEngine.downloadSignageSvg(
          signageRenderConfig,
          qrDataUrl || '',
          `${truck.name.toLowerCase().replace(/[^a-z0-9]/g, '_')}_${selectedSignTemplate}`
        );
      } else {
        await qrExportService.exportToSvg(
          targetUrl,
          `${truck.name.toLowerCase().replace(/[^a-z0-9]/g, '_')}_vector_qr`,
          fgColor,
          bgColor
        );
      }
      setFeedback({ type: 'success', message: 'Vector SVG downloaded!' });
      setTimeout(() => setFeedback(null), 3000);
    } catch (e) {
      console.error('SVG export failed:', e);
      setFeedback({ type: 'error', message: 'Failed to export SVG.' });
    } finally {
      setExporting(null);
    }
  };

  // Send Email with Brevo Credentials (no native alert)
  const handleSendEmail = async () => {
    if (!sendEmailAddress || !sendEmailAddress.includes('@')) {
      setFeedback({ type: 'error', message: 'Please enter a valid email address.' });
      return;
    }
    setSendingEmail(true);
    try {
      let attachmentDataUrl = qrDataUrl || undefined;
      if (studioTab === 'signage') {
        try {
          const w = Math.min(1200, activeSignSpec.svgWidth);
          const h = Math.round((w / activeSignSpec.svgWidth) * activeSignSpec.svgHeight);
          attachmentDataUrl = await rasterizeSignageSvgToPng(liveSignageSvg, w, h);
        } catch {
          // Fallback to qrDataUrl
        }
      }
      const res = await deliveryService.sendEmail({
        recipientEmail: sendEmailAddress.trim(),
        truckName: truck.name,
        title: titleText,
        targetUrl,
        dataUrl: attachmentDataUrl
      });
      setFeedback({ type: 'success', message: res.message });
      setShowSendModal(false);
      setTimeout(() => setFeedback(null), 4000);
    } catch (e: any) {
      console.error('Failed to send email:', e);
      setFeedback({ type: 'error', message: e?.message || 'Failed to send email.' });
    } finally {
      setSendingEmail(false);
    }
  };

  return (
    <div className="space-y-6">
      
      {/* Studio Navigation & Mode Bar (deduplicated when embedded inside OwnerQrStudioHub) */}
      {embeddedInHub ? (
        <div className="flex flex-wrap items-center justify-between gap-3 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-3 text-slate-900 dark:text-white">
          <div className="flex items-center space-x-2">
            <Sparkles className="w-4 h-4 text-amber-600 dark:text-amber-400" />
            <span className="text-xs font-black uppercase tracking-wider text-slate-800 dark:text-slate-200">
              Designer Mode:
            </span>
          </div>
          <div className="flex flex-wrap items-center bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl p-1 gap-1">
            <button
              type="button"
              onClick={() => setStudioTab('signage')}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold transition cursor-pointer flex items-center space-x-1.5 ${
                studioTab === 'signage'
                  ? 'bg-amber-500 text-slate-950 font-extrabold shadow-sm'
                  : 'text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              <Square className="w-3.5 h-3.5" />
              <span>Printable Signage</span>
            </button>
            <button
              type="button"
              onClick={() => setStudioTab('standalone_qr')}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold transition cursor-pointer flex items-center space-x-1.5 ${
                studioTab === 'standalone_qr'
                  ? 'bg-amber-500 text-slate-950 font-extrabold shadow-sm'
                  : 'text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              <QrCode className="w-3.5 h-3.5" />
              <span>Standalone QR</span>
            </button>
          </div>
        </div>
      ) : (
        <>
          <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-4 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl p-5 shadow-xl text-slate-900 dark:text-white">
            <div className="flex items-center space-x-3">
              <div className="p-3 bg-amber-500/10 text-amber-600 dark:text-amber-400 rounded-2xl border border-amber-500/20">
                <QrCode className="w-6 h-6" />
              </div>
              <div>
                <div className="flex items-center space-x-2">
                  <h2 className="text-xl font-black tracking-tight">
                    QR Codes & Printable Signage Studio
                  </h2>
                  <span className="px-2.5 py-0.5 bg-amber-500/20 text-amber-300 border border-amber-500/30 rounded-full text-[10px] font-black uppercase">
                    Marketing & Signage
                  </span>
                </div>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Generate window signs, table tents, full-page posters, and save them to your Poster Gallery as trackable QR assets.
                </p>
              </div>
            </div>

            {/* Studio Modes */}
            <div className="flex flex-wrap items-center bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-2xl p-1 gap-1 shrink-0">
              <button
                type="button"
                onClick={() => setStudioTab('signage')}
                className={`px-3.5 py-2 rounded-xl text-xs font-bold transition cursor-pointer flex items-center space-x-1.5 ${
                  studioTab === 'signage'
                    ? 'bg-amber-500 text-slate-950 font-extrabold shadow-sm'
                    : 'text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                <Square className="w-3.5 h-3.5" />
                <span>Printable Signage</span>
              </button>

              <button
                type="button"
                onClick={() => setStudioTab('gallery')}
                className={`px-3.5 py-2 rounded-xl text-xs font-bold transition cursor-pointer flex items-center space-x-1.5 ${
                  studioTab === 'gallery'
                    ? 'bg-amber-500 text-slate-950 font-extrabold shadow-sm'
                    : 'text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                <Layers className="w-3.5 h-3.5" />
                <span>Poster Gallery</span>
                <span
                  className={`px-1.5 py-0.2 rounded-full text-[10px] font-black ${
                    studioTab === 'gallery'
                      ? 'bg-slate-50 dark:bg-slate-950 text-amber-600 dark:text-amber-400'
                      : 'bg-amber-500/20 text-amber-300'
                  }`}
                >
                  {savedPosterCount}
                </span>
              </button>

              <button
                type="button"
                onClick={() => setStudioTab('standalone_qr')}
                className={`px-3.5 py-2 rounded-xl text-xs font-bold transition cursor-pointer flex items-center space-x-1.5 ${
                  studioTab === 'standalone_qr'
                    ? 'bg-amber-500 text-slate-950 font-extrabold shadow-sm'
                    : 'text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                <QrCode className="w-3.5 h-3.5" />
                <span>Standalone QR</span>
              </button>

              <button
                type="button"
                onClick={() => setStudioTab('analytics')}
                className={`px-3.5 py-2 rounded-xl text-xs font-bold transition cursor-pointer flex items-center space-x-1.5 ${
                  studioTab === 'analytics'
                    ? 'bg-amber-500 text-slate-950 font-extrabold shadow-sm'
                    : 'text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                <BarChart2 className="w-3.5 h-3.5" />
                <span>Scan Analytics</span>
              </button>
            </div>
          </div>

          {/* Cross-Module Navigation Callout Banner */}
          <div className="bg-slate-50 dark:bg-slate-950 border border-emerald-500/30 rounded-2xl p-3.5 px-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs">
            <div className="flex items-center space-x-2.5">
              <div className="p-1.5 bg-emerald-500/20 text-emerald-400 rounded-lg">
                <Tag className="w-4 h-4" />
              </div>
              <div>
                <span className="font-extrabold text-slate-900 dark:text-white">Looking for Back-of-House Kitchen Labels?</span>
                <p className="text-slate-500 dark:text-slate-400 text-[11px]">
                  Access food prep safety dates, automated shelf-life, and multi-sheet Avery templates in the dedicated Label Studio.
                </p>
              </div>
            </div>

            {onNavigateToKitchenLabels ? (
              <button
                type="button"
                onClick={onNavigateToKitchenLabels}
                className="px-3.5 py-1.5 bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-black rounded-xl transition flex items-center space-x-1 cursor-pointer shrink-0 text-xs shadow-sm"
              >
                <span>Open Kitchen Label Studio</span>
                <ChevronRight className="w-3.5 h-3.5" />
              </button>
            ) : (
              <a
                href="/portal?tab=label_studio"
                className="px-3.5 py-1.5 bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-black rounded-xl transition flex items-center space-x-1 cursor-pointer shrink-0 text-xs shadow-sm"
              >
                <span>Open Kitchen Label Studio</span>
                <ChevronRight className="w-3.5 h-3.5" />
              </a>
            )}
          </div>
        </>
      )}

      {/* Global Feedback Banner */}
      {feedback && (
        <div className={`p-4 rounded-2xl border flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs font-bold ${
          feedback.type === 'success' 
            ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-800 dark:text-emerald-300' 
            : 'bg-rose-500/10 border-rose-500/30 text-rose-800 dark:text-rose-300'
        }`}>
          <div className="flex items-center space-x-3">
            {feedback.type === 'success' ? <CheckCircle2 className="w-5 h-5 shrink-0 text-emerald-400" /> : <AlertCircle className="w-5 h-5 shrink-0 text-rose-400" />}
            <span>{feedback.message}</span>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            {feedback.showGalleryJump && studioTab !== 'gallery' && (
              <button
                type="button"
                onClick={() => {
                  setStudioTab('gallery');
                  setFeedback(null);
                }}
                className="px-3.5 py-1.5 bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-black rounded-xl text-xs transition cursor-pointer shrink-0 flex items-center space-x-1"
              >
                <Layers className="w-3.5 h-3.5" />
                <span>View in Poster Gallery →</span>
              </button>
            )}
            {feedback.showAnalyticsJump && studioTab !== 'analytics' && (
              <button
                type="button"
                onClick={() => {
                  setStudioTab('analytics');
                  setFeedback(null);
                }}
                className="px-3.5 py-1.5 bg-amber-500 hover:bg-amber-400 text-slate-950 font-black rounded-xl text-xs transition cursor-pointer shrink-0 flex items-center space-x-1"
              >
                <BarChart2 className="w-3.5 h-3.5" />
                <span>View Scan Analytics →</span>
              </button>
            )}
          </div>
        </div>
      )}

      {/* REAL PRODUCTION SCAN TRACKING & CAMPAIGN ASSET CONFIG BAR */}
      {(studioTab === 'signage' || studioTab === 'standalone_qr') && (
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl p-4 shadow-xl text-slate-900 dark:text-white flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="flex items-center space-x-3">
            <div className={`p-2.5 rounded-xl border ${enableTracking ? 'bg-emerald-500/20 text-emerald-400 border-emerald-500/30' : 'bg-slate-100 dark:bg-slate-800 text-slate-500 dark:text-slate-400 border-slate-300 dark:border-slate-700'}`}>
              <Activity className="w-5 h-5" />
            </div>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <span className="font-extrabold text-sm text-white">Poster QR Tracking Asset</span>
                {enableTracking ? (
                  <span className="px-2 py-0.5 rounded-full text-[10px] font-black bg-emerald-500/20 text-emerald-800 dark:text-emerald-300 border border-emerald-500/30 flex items-center space-x-1">
                    <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-ping inline-block" />
                    <span>UNIQUE POSTER TRACKING ACTIVE</span>
                  </span>
                ) : (
                  <span className="px-2 py-0.5 rounded-full text-[10px] font-black bg-slate-100 dark:bg-slate-800 text-slate-500 dark:text-slate-400 border border-slate-300 dark:border-slate-700">
                    STATIC LINK (UNTRACKED)
                  </span>
                )}
                {isEditingExistingPoster && (
                  <span className="px-2 py-0.5 rounded-full text-[10px] font-black bg-amber-500/20 text-amber-300 border border-amber-500/30">
                    EDITING SAVED POSTER
                  </span>
                )}
              </div>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                {enableTracking 
                  ? `Scans route through unique asset ID (${activePosterId}) to log individual poster conversions, devices & timestamps.` 
                  : 'Direct destination link without redirect scan tracking.'}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 self-end lg:self-center">
            {isEditingExistingPoster && (
              <button
                type="button"
                onClick={handleStartNewPoster}
                className="px-3 py-1.5 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-200 border border-slate-300 dark:border-slate-700 rounded-xl text-xs font-bold transition flex items-center space-x-1.5 cursor-pointer"
                title="Start a brand-new poster with a fresh tracking ID"
              >
                <Plus className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400" />
                <span>New Poster ID</span>
              </button>
            )}

            {enableTracking && (
              <>
                <button
                  type="button"
                  onClick={handleTriggerTestScan}
                  disabled={testingScan}
                  className="px-3 py-1.5 bg-amber-500/15 hover:bg-amber-500/25 text-amber-300 border border-amber-500/30 rounded-xl text-xs font-black transition flex items-center space-x-1.5 cursor-pointer disabled:opacity-50"
                  title="Log a real backend test scan and increment poster + truck counters immediately"
                >
                  {testingScan ? (
                    <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <Zap className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400" />
                  )}
                  <span>+1 Log Test Scan</span>
                </button>
                <a
                  href={targetUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="px-3 py-1.5 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-amber-600 dark:text-amber-400 border border-amber-500/30 rounded-xl text-xs font-bold transition flex items-center space-x-1.5 cursor-pointer"
                  title="Open the live /qr/scan redirect URL in a new browser tab"
                >
                  <ExternalLink className="w-3.5 h-3.5" />
                  <span>Open Scan URL</span>
                </a>
              </>
            )}

            <button
              type="button"
              onClick={() => setEnableTracking(!enableTracking)}
              className={`px-3.5 py-1.5 rounded-xl text-xs font-black transition cursor-pointer flex items-center space-x-1.5 ${
                enableTracking 
                  ? 'bg-emerald-600 hover:bg-emerald-500 text-white' 
                  : 'bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-300'
              }`}
            >
              {enableTracking ? <ToggleRight className="w-4 h-4" /> : <ToggleLeft className="w-4 h-4" />}
              <span>{enableTracking ? 'Tracked QR Asset: ON' : 'Track QR Asset: OFF'}</span>
            </button>
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* MODE 1: PRINTABLE SIGNAGE STUDIO                                          */}
      {/* ========================================================================= */}
      {studioTab === 'signage' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          
          {/* Sign Controls (col-span-6) */}
          <div className="lg:col-span-6 space-y-5 text-xs text-slate-800 dark:text-slate-200">
            
            {/* Campaign / Poster Title & GPS Attribution Mode Input */}
            <div className="p-4 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl space-y-3 shadow-xl">
              <div className="flex items-center justify-between">
                <label className="text-slate-900 dark:text-slate-100 font-black text-sm uppercase tracking-wider flex items-center space-x-1.5">
                  <FolderHeart className="w-4 h-4 text-amber-600 dark:text-amber-400" />
                  <span>Poster Campaign Name &amp; GPS Mode</span>
                </label>
                <span className="text-[10px] font-mono text-slate-500 dark:text-slate-400">ID: {activePosterId.slice(0, 14)}</span>
              </div>
              <input
                type="text"
                value={posterTitle}
                onChange={(e) => setPosterTitle(e.target.value)}
                placeholder="e.g., Downtown Lunch Window Decal, Summer Catering Table Tent..."
                className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl px-3.5 py-2.5 text-slate-900 dark:text-slate-900 dark:text-white text-xs font-bold focus:outline-none focus:border-amber-500"
              />

              {/* 3-Mode GPS Coordinate Attribution Selector */}
              <div className="pt-2 border-t border-slate-200 dark:border-slate-800/80 space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-extrabold text-amber-600 dark:text-amber-400 uppercase tracking-wider flex items-center space-x-1">
                    <Compass className="w-3.5 h-3.5" />
                    <span>Heat Map GPS Coordinate Resolution Mode:</span>
                  </span>
                </div>
                <div className="grid grid-cols-2 gap-1.5">
                  {[
                    {
                      id: 'auto_all',
                      label: '🌐 Smart Hybrid (All Modes)',
                      desc: 'Device/Foodie GPS → Venue → Shift'
                    },
                    {
                      id: 'device_gps',
                      label: '📡 Ask Device for GPS',
                      desc: 'Prompts phone GPS + IP fallback'
                    },
                    {
                      id: 'saved_foodie_gps',
                      label: '🧑‍🍳 Saved Foodie / Search GPS',
                      desc: 'Reuses Locations GPS search or Foodie hub'
                    },
                    {
                      id: 'active_shift',
                      label: '🚚 Active Truck Shift',
                      desc: 'Uses truck schedule spot today'
                    },
                    {
                      id: 'assigned_location',
                      label: '📌 Assigned Venue',
                      desc: 'Pin poster to a fixed location'
                    }
                  ].map((m) => (
                    <button
                      key={m.id}
                      type="button"
                      onClick={() => setGeoMode(m.id as QrGeoAttributionMode)}
                      className={`p-2 rounded-xl border text-left transition cursor-pointer ${
                        geoMode === m.id
                          ? 'bg-amber-500/15 border-amber-500 text-white'
                          : 'bg-slate-50 dark:bg-slate-950 border-slate-200 dark:border-slate-800 text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-900 dark:text-white'
                      }`}
                    >
                      <div className="font-black text-[11px] text-slate-900 dark:text-white">{m.label}</div>
                      <div className="text-[10px] text-slate-500 dark:text-slate-400 truncate">{m.desc}</div>
                    </button>
                  ))}
                </div>

                {/* Assigned Physical Location Picker (Shown when 'assigned_location' or 'auto_all' is selected) */}
                {(geoMode === 'assigned_location' || geoMode === 'auto_all') && (
                  <div className="pt-1">
                    <label className="block text-[11px] text-slate-700 dark:text-slate-300 font-bold mb-1">
                      {geoMode === 'assigned_location'
                        ? 'Select Pinned Physical Venue for this Poster:'
                        : 'Optional Pinned Venue (Fallback before Active Shift):'}
                    </label>
                    <select
                      value={assignedLocationId}
                      onChange={(e) => setAssignedLocationId(e.target.value)}
                      className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl px-3 py-2 text-slate-900 dark:text-slate-900 dark:text-white text-xs font-bold focus:outline-none focus:border-amber-500"
                    >
                      <option value="unassigned">
                        🚚 Auto-Detect from Truck&apos;s Active Shift Schedule
                      </option>
                      {availableLocations.map((loc) => (
                        <option key={loc.id} value={loc.id}>
                          📍 {loc.name} ({loc.address || loc.zone || 'Bellevue, WA'})
                        </option>
                      ))}
                    </select>
                  </div>
                )}
              </div>
            </div>

            {/* Sign Template Picker */}
            <div className="p-4 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl space-y-3 shadow-xl">
              <label className="block text-slate-900 dark:text-slate-100 font-black text-sm uppercase tracking-wider flex items-center space-x-1.5">
                <Layout className="w-4 h-4 text-amber-600 dark:text-amber-400" />
                <span>1. Select Signage Format</span>
              </label>

              <div className="grid grid-cols-2 gap-2">
                {[
                  { id: 'window_decal', name: 'Window Decal', desc: 'Square 6" x 6" glass decal', icon: Square },
                  { id: 'table_tent', name: 'Foldable Table Tent', desc: 'Dual-panel 4" x 6" stand', icon: Layout },
                  { id: 'flyer_poster', name: 'Full-Page Poster', desc: 'US Letter 8.5" x 11"', icon: FileText },
                  { id: 'mini_card', name: 'Counter Mini Card', desc: '3.5" x 2" insert card', icon: CreditCard }
                ].map((tmpl) => {
                  const Icon = tmpl.icon;
                  const isSelected = selectedSignTemplate === tmpl.id;
                  return (
                    <button
                      key={tmpl.id}
                      type="button"
                      onClick={() => {
                        const nextFormat = tmpl.id as SignageTemplateFormat;
                        setSelectedSignTemplate(nextFormat);
                        if (!isEditingExistingPoster && posterTitle.startsWith(`${truck.name} - `)) {
                          setPosterTitle(`${truck.name} - ${tmpl.name}`);
                        }
                      }}
                      className={`p-3.5 rounded-2xl border text-left transition cursor-pointer flex flex-col justify-between space-y-1 ${
                        isSelected
                          ? 'bg-amber-500/10 border-amber-500/60 text-white ring-2 ring-amber-500/40'
                          : 'bg-slate-50 dark:bg-slate-950 border-slate-200 dark:border-slate-800/80 text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:text-slate-200 hover:border-slate-300 dark:border-slate-700'
                      }`}
                    >
                      <div className="flex items-center justify-between w-full">
                        <span className="font-black text-sm text-slate-900 dark:text-white">{tmpl.name}</span>
                        <Icon className={`w-4 h-4 ${isSelected ? 'text-amber-600 dark:text-amber-400' : 'text-slate-500'}`} />
                      </div>
                      <p className="text-xs text-slate-500 dark:text-slate-400 leading-tight">{tmpl.desc}</p>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Target Action Preset */}
            <div className="p-4 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl space-y-3 shadow-xl">
              <label className="block text-slate-900 dark:text-slate-100 font-black text-sm uppercase tracking-wider flex items-center space-x-1.5">
                <Sparkles className="w-4 h-4 text-amber-600 dark:text-amber-400" />
                <span>2. Scan Destination Preset</span>
              </label>

              <div className="grid grid-cols-2 gap-2">
                {[
                  { key: 'menu', label: 'Live Menu', desc: 'Jumps to Truck Menu section', icon: UtensilsCrossed },
                  { key: 'review', label: 'Leave Review', desc: 'Branded Review Page + Approval', icon: Star },
                  { key: 'catering', label: 'Book Catering', desc: 'Exclusive Truck Catering Form', icon: Calendar },
                  { key: 'custom', label: 'Custom URL', desc: 'Tracks scan & opens link', icon: Link2 },
                ].map((preset) => {
                  const Icon = preset.icon;
                  const isSelected = presetType === preset.key;
                  return (
                    <button
                      key={preset.key}
                      type="button"
                      onClick={() => setPresetType(preset.key as any)}
                      className={`p-3.5 rounded-2xl border text-left transition cursor-pointer flex flex-col justify-between space-y-1 ${
                        isSelected
                          ? 'bg-amber-500/10 border-amber-500 text-white ring-2 ring-amber-500/40'
                          : 'bg-slate-50 dark:bg-slate-950 border-slate-200 dark:border-slate-800 text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-900 dark:text-white'
                      }`}
                    >
                      <div className="flex items-center space-x-2">
                        <Icon className={`w-4 h-4 ${isSelected ? 'text-amber-600 dark:text-amber-400' : 'text-slate-500'}`} />
                        <span className="font-bold text-sm text-slate-900 dark:text-white">{preset.label}</span>
                      </div>
                      <p className="text-xs text-slate-500 dark:text-slate-400">{preset.desc}</p>
                    </button>
                  );
                })}
              </div>

              {presetType === 'custom' && (
                <div className="pt-2 space-y-1.5">
                  <label className="block text-slate-500 dark:text-slate-400 text-xs">Destination Web Address (URL):</label>
                  <input
                    type="text"
                    value={customUrl}
                    onChange={(e) => setCustomUrl(e.target.value)}
                    placeholder="e.g., instagram.com/yourtruck or https://yourfoodtruck.com/specials"
                    className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl px-3 py-2 text-slate-900 dark:text-slate-900 dark:text-white text-xs focus:outline-none focus:border-amber-500"
                  />
                  <div className="flex items-center justify-between text-[11px] text-slate-500 dark:text-slate-400 bg-slate-100 dark:bg-slate-950/80 border border-slate-200 dark:border-slate-800/80 rounded-lg px-2.5 py-1.5">
                    <span className="truncate font-mono text-amber-300">
                      Forwards to: {qrCodeService.normalizeCustomUrl(customUrl, 'Enter URL above')}
                    </span>
                    {customUrl.trim() && !getProtectedQrUrlError(customUrl) && (
                      <a
                        href={qrCodeService.normalizeCustomUrl(customUrl)}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="text-emerald-400 hover:underline font-bold ml-2 shrink-0"
                      >
                        Test Link ↗
                      </a>
                    )}
                  </div>
                  {customUrl.trim() && getProtectedQrUrlError(customUrl) && (
                    <p className="text-[11px] text-rose-400 font-semibold">
                      {getProtectedQrUrlError(customUrl)} QR will fall back to your public truck page.
                    </p>
                  )}
                </div>
              )}
            </div>

            {/* Custom Headlines & Text */}
            <div className="p-4 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl space-y-3 shadow-xl">
              <label className="block text-slate-900 dark:text-slate-100 font-black text-sm uppercase tracking-wider flex items-center space-x-1.5">
                <FileText className="w-4 h-4 text-amber-600 dark:text-amber-400" />
                <span>3. Sign Text & Promo Badges</span>
              </label>

              <div className="space-y-2.5">
                <div>
                  <label className="block text-slate-500 dark:text-slate-400 text-xs mb-1">Headline Text:</label>
                  <input
                    type="text"
                    value={titleText}
                    onChange={(e) => setTitleText(e.target.value)}
                    className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl px-3 py-2 text-slate-900 dark:text-slate-900 dark:text-white text-xs focus:outline-none focus:border-amber-500 font-bold"
                  />
                </div>

                <div>
                  <label className="block text-slate-500 dark:text-slate-400 text-xs mb-1">Instruction Subtitle:</label>
                  <input
                    type="text"
                    value={subtitleText}
                    onChange={(e) => setSubtitleText(e.target.value)}
                    className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl px-3 py-2 text-slate-900 dark:text-slate-900 dark:text-white text-xs focus:outline-none focus:border-amber-500"
                  />
                </div>

                <div>
                  <label className="block text-slate-500 dark:text-slate-400 text-xs mb-1">Highlight Badge:</label>
                  <input
                    type="text"
                    value={promoBadgeText}
                    onChange={(e) => setPromoBadgeText(e.target.value)}
                    className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl px-3 py-2 text-slate-900 dark:text-slate-900 dark:text-white text-xs focus:outline-none focus:border-amber-500"
                  />
                </div>
              </div>
            </div>

            {/* Color & Logo Controls */}
            <div className="p-4 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl space-y-3 shadow-xl">
              <label className="block text-slate-900 dark:text-slate-100 font-black text-sm uppercase tracking-wider flex items-center space-x-1.5">
                <Palette className="w-4 h-4 text-amber-600 dark:text-amber-400" />
                <span>4. Visual Colors & Logo Overlay</span>
              </label>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-slate-500 dark:text-slate-400 text-xs mb-1">QR Code Dark Color:</label>
                  <div className="flex items-center space-x-2">
                    <input
                      type="color"
                      value={fgColor}
                      onChange={(e) => setFgColor(e.target.value)}
                      className="w-8 h-8 rounded-lg border border-slate-300 dark:border-slate-700 cursor-pointer bg-transparent"
                    />
                    <input
                      type="text"
                      value={fgColor}
                      onChange={(e) => setFgColor(e.target.value)}
                      className="flex-1 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg px-2 py-1 text-slate-900 dark:text-slate-900 dark:text-white text-xs font-mono"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-slate-500 dark:text-slate-400 text-xs mb-1">Background Color:</label>
                  <div className="flex items-center space-x-2">
                    <input
                      type="color"
                      value={bgColor}
                      onChange={(e) => setBgColor(e.target.value)}
                      className="w-8 h-8 rounded-lg border border-slate-300 dark:border-slate-700 cursor-pointer bg-transparent"
                    />
                    <input
                      type="text"
                      value={bgColor}
                      onChange={(e) => setBgColor(e.target.value)}
                      className="flex-1 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg px-2 py-1 text-slate-900 dark:text-slate-900 dark:text-white text-xs font-mono"
                    />
                  </div>
                </div>
              </div>

              <div className="pt-2 border-t border-slate-200 dark:border-slate-800 flex items-center justify-between">
                <span className="font-bold text-slate-700 dark:text-slate-300">Center Truck Logo Overlay</span>
                <button
                  type="button"
                  onClick={() => setShowCenterLogo(!showCenterLogo)}
                  className={`px-3 py-1 rounded-xl text-xs font-black transition cursor-pointer ${
                    showCenterLogo ? 'bg-amber-500 text-slate-950' : 'bg-slate-100 dark:bg-slate-800 text-slate-500 dark:text-slate-400'
                  }`}
                >
                  {showCenterLogo ? 'LOGO ON' : 'OFF'}
                </button>
              </div>
            </div>

          </div>

          {/* Sign Preview (col-span-6) */}
          <div className="lg:col-span-6 space-y-4">
            <div className="bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-3xl p-5 shadow-2xl flex flex-col items-center justify-between min-h-[540px] gap-4">
              {/* Top WYSIWYG Dimension & Sheet Controls */}
              <div className="w-full flex flex-wrap items-center justify-between gap-2 text-[11px] border-b border-slate-200 dark:border-slate-800/80 pb-3">
                <div className="flex items-center space-x-2">
                  <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
                  <span className="font-mono font-bold text-slate-700 dark:text-slate-300">
                    WYSIWYG · {activeSignSpec.shortName}
                  </span>
                </div>

                <div className="flex items-center gap-2">
                  {activeSignSpec.id !== 'flyer_poster' && (
                    <label className="flex items-center space-x-1.5 text-slate-700 dark:text-slate-300 font-bold cursor-pointer select-none bg-white dark:bg-slate-900 px-2.5 py-1 rounded-lg border border-slate-200 dark:border-slate-800">
                      <input
                        type="checkbox"
                        checked={showCutGuides}
                        onChange={(e) => setShowCutGuides(e.target.checked)}
                        className="rounded accent-amber-500"
                      />
                      <span>Cut Guides</span>
                    </label>
                  )}

                  {activeSignSpec.supportsMultiUp && (
                    <label className="flex items-center space-x-1.5 text-slate-700 dark:text-slate-300 font-bold cursor-pointer select-none bg-white dark:bg-slate-900 px-2.5 py-1 rounded-lg border border-slate-200 dark:border-slate-800">
                      <input
                        type="checkbox"
                        checked={multiUpSheet}
                        onChange={(e) => setMultiUpSheet(e.target.checked)}
                        className="rounded accent-amber-500"
                      />
                      <span>
                        {(activeSignSpec.multiUpCols || 1) * (activeSignSpec.multiUpRows || 1)}-Up Letter Sheet
                      </span>
                    </label>
                  )}
                </div>
              </div>

              {/* 100% WYSIWYG SVG LIVE SIGNAGE CANVAS */}
              <div className="flex-1 w-full flex items-center justify-center py-2">
                <div
                  ref={printRef}
                  className="w-full bg-white rounded-2xl shadow-2xl overflow-hidden border border-slate-200 dark:border-slate-700/50 [&>svg]:w-full [&>svg]:h-full [&>svg]:block"
                  style={{
                    maxWidth:
                      selectedSignTemplate === 'mini_card'
                        ? '420px'
                        : selectedSignTemplate === 'table_tent'
                        ? '330px'
                        : selectedSignTemplate === 'flyer_poster'
                        ? '360px'
                        : '390px',
                    aspectRatio: `${activeSignSpec.widthIn} / ${activeSignSpec.heightIn}`
                  }}
                  dangerouslySetInnerHTML={{ __html: liveSignageSvg }}
                />
              </div>

              <div className="w-full text-center text-[11px] text-slate-500 dark:text-slate-400 font-mono pt-1 border-t border-slate-200 dark:border-slate-800/80">
                Exact US Letter (8.5&quot; × 11&quot;) Print &amp; PDF Calibration · {activeSignSpec.widthIn}&quot; × {activeSignSpec.heightIn}&quot;
              </div>
            </div>

            {/* Primary Save to Poster Gallery & Print Actions */}
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl p-4 shadow-xl flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => handleSavePosterToGallery(false)}
                  disabled={savingToGallery}
                  className="px-4 py-2.5 bg-amber-500 hover:bg-amber-400 text-slate-950 font-black rounded-xl text-xs transition flex items-center space-x-2 cursor-pointer shadow-md"
                >
                  {savingToGallery ? (
                    <RefreshCw className="w-4 h-4 animate-spin" />
                  ) : (
                    <FolderHeart className="w-4 h-4" />
                  )}
                  <span>
                    {isEditingExistingPoster ? 'Update Saved Poster' : 'Save Poster to Gallery'}
                  </span>
                </button>

                {isEditingExistingPoster && (
                  <button
                    type="button"
                    onClick={() => handleSavePosterToGallery(true)}
                    disabled={savingToGallery}
                    className="px-3.5 py-2.5 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-amber-600 dark:text-amber-400 border border-amber-500/30 font-bold rounded-xl text-xs transition flex items-center space-x-1.5 cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>Save as New Variant</span>
                  </button>
                )}
              </div>

              <button
                type="button"
                onClick={handlePrint}
                className="px-4 py-2.5 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-900 dark:text-white font-bold rounded-xl text-xs transition flex items-center space-x-1.5 cursor-pointer"
              >
                <Printer className="w-4 h-4 text-amber-600 dark:text-amber-400" />
                <span>Print Sign Now</span>
              </button>
            </div>
          </div>

        </div>
      )}

      {/* ========================================================================= */}
      {/* MODE 2: DEDICATED QR POSTER GALLERY & TRACKED ASSETS                      */}
      {/* ========================================================================= */}
      {studioTab === 'gallery' && (
        <QrPosterGalleryView
          truckIds={[truck.id]}
          activeTruckId={truck.id}
          activeTruckName={truck.name}
          onLoadPosterIntoStudio={handleLoadPosterIntoStudio}
          onCreateNewInStudio={() => {
            handleStartNewPoster();
            setStudioTab('signage');
          }}
        />
      )}

      {/* ========================================================================= */}
      {/* MODE 3: STANDALONE QR CODE DESIGNER                                       */}
      {/* ========================================================================= */}
      {studioTab === 'standalone_qr' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <div className="lg:col-span-6 space-y-5 text-xs text-slate-800 dark:text-slate-200">
            <div className="p-5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl space-y-4 shadow-xl">
              <h3 className="text-sm font-black text-white uppercase tracking-wider flex items-center space-x-2">
                <QrCode className="w-4 h-4 text-amber-600 dark:text-amber-400" />
                <span>Standalone QR Code Customizer</span>
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Design clean, high-resolution QR codes without signage framing. Perfect for custom menus, stickers, vehicle wraps, and merchandise.
              </p>

              <div className="space-y-3 pt-2">
                <div>
                  <label className="block text-slate-700 dark:text-slate-300 text-xs font-bold mb-1">QR Asset / Campaign Name:</label>
                  <input
                    type="text"
                    value={posterTitle}
                    onChange={(e) => setPosterTitle(e.target.value)}
                    placeholder="e.g., Vehicle Wrap QR Code"
                    className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl px-3 py-2 text-slate-900 dark:text-slate-900 dark:text-white text-xs font-bold focus:outline-none focus:border-amber-500"
                  />
                </div>

                <div>
                  <label className="block text-slate-700 dark:text-slate-300 text-xs font-bold mb-1">Destination Target:</label>
                  <div className="grid grid-cols-2 gap-2">
                    {[
                      { key: 'menu', label: 'Online Menu' },
                      { key: 'review', label: 'Review Page' },
                      { key: 'catering', label: 'Catering Quote' },
                      { key: 'custom', label: 'Custom URL' },
                    ].map(p => (
                      <button
                        key={p.key}
                        type="button"
                        onClick={() => setPresetType(p.key as any)}
                        className={`p-2.5 rounded-xl text-xs font-bold border transition cursor-pointer ${
                          presetType === p.key
                            ? 'bg-amber-500 text-slate-950 border-amber-400 font-black'
                            : 'bg-slate-50 dark:bg-slate-950 border-slate-200 dark:border-slate-800 text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-900 dark:text-white'
                        }`}
                      >
                        {p.label}
                      </button>
                    ))}
                  </div>
                </div>

                {presetType === 'custom' && (
                  <div className="space-y-1.5">
                    <label className="block text-slate-700 dark:text-slate-300 text-xs font-bold">Custom Destination URL:</label>
                    <input
                      type="text"
                      value={customUrl}
                      onChange={(e) => setCustomUrl(e.target.value)}
                      placeholder="e.g., instagram.com/yourtruck or https://yourbrand.com"
                      className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl px-3 py-2 text-slate-900 dark:text-slate-900 dark:text-white text-xs focus:outline-none focus:border-amber-500"
                    />
                    <p className="text-[10px] font-mono text-amber-300 truncate">
                      Normalized: {qrCodeService.normalizeCustomUrl(customUrl, 'https://...')}
                    </p>
                    {customUrl.trim() && getProtectedQrUrlError(customUrl) && (
                      <p className="text-[10px] text-rose-400 font-semibold">
                        {getProtectedQrUrlError(customUrl)}
                      </p>
                    )}
                  </div>
                )}

                <div className="grid grid-cols-2 gap-3 pt-2">
                  <div>
                    <label className="block text-slate-500 dark:text-slate-400 text-xs mb-1">QR Pattern Color:</label>
                    <input
                      type="color"
                      value={fgColor}
                      onChange={(e) => setFgColor(e.target.value)}
                      className="w-full h-9 rounded-xl border border-slate-300 dark:border-slate-700 bg-transparent cursor-pointer"
                    />
                  </div>
                  <div>
                    <label className="block text-slate-500 dark:text-slate-400 text-xs mb-1">Background Color:</label>
                    <input
                      type="color"
                      value={bgColor}
                      onChange={(e) => setBgColor(e.target.value)}
                      className="w-full h-9 rounded-xl border border-slate-300 dark:border-slate-700 bg-transparent cursor-pointer"
                    />
                  </div>
                </div>

                <div className="p-3 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-2xl space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="font-bold text-slate-900 dark:text-white text-xs">Center Logo Icon</span>
                    <button
                      type="button"
                      onClick={() => setShowCenterLogo(!showCenterLogo)}
                      className={`px-2.5 py-0.5 rounded-full text-[10px] font-black ${
                        showCenterLogo ? 'bg-amber-500 text-slate-950' : 'bg-slate-100 dark:bg-slate-800 text-slate-500 dark:text-slate-400'
                      }`}
                    >
                      {showCenterLogo ? 'ON' : 'OFF'}
                    </button>
                  </div>
                  {showCenterLogo && (
                    <div className="flex items-center space-x-2 pt-1">
                      <span className="text-[11px] text-slate-500 dark:text-slate-400">Shape:</span>
                      {(['circle', 'squircle', 'square'] as const).map(shape => (
                        <button
                          key={shape}
                          type="button"
                          onClick={() => setLogoShape(shape)}
                          className={`px-2.5 py-1 rounded-lg text-[10px] font-bold uppercase transition ${
                            logoShape === shape ? 'bg-amber-500 text-slate-950' : 'bg-white dark:bg-slate-900 text-slate-500 dark:text-slate-400'
                          }`}
                        >
                          {shape}
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            </div>
          </div>

          {/* Standalone Preview & Direct Export Buttons */}
          <div className="lg:col-span-6 space-y-4">
            <div 
              ref={standaloneQrRef}
              className="bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-3xl p-8 shadow-2xl flex flex-col items-center justify-center min-h-[420px] text-center"
            >
              <div className="p-5 bg-white rounded-3xl shadow-2xl border-4 border-slate-200 dark:border-slate-800 inline-block mb-4">
                {generating || !qrDataUrl ? (
                  <div className="w-60 h-60 flex items-center justify-center">
                    <RefreshCw className="w-8 h-8 animate-spin text-amber-500" />
                  </div>
                ) : (
                  <img src={qrDataUrl} alt="Standalone QR" className="w-60 h-60 object-contain mx-auto" />
                )}
              </div>
              <div className="text-slate-900 dark:text-white space-y-1">
                <span className="font-black text-sm uppercase tracking-wide">{truck.name}</span>
                <p className="text-xs font-mono text-amber-600 dark:text-amber-400 break-all max-w-sm px-4">{targetUrl}</p>
              </div>
            </div>

            {/* Direct Export Grid */}
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl p-4 shadow-xl flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={handleExportPng}
                  disabled={Boolean(exporting)}
                  className="px-4 py-2 bg-emerald-600 hover:bg-emerald-500 text-white font-bold rounded-xl text-xs transition flex items-center space-x-1.5 cursor-pointer shadow-sm"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>Download PNG</span>
                </button>

                <button
                  type="button"
                  onClick={handleExportSvg}
                  disabled={Boolean(exporting)}
                  className="px-4 py-2 bg-indigo-600 hover:bg-indigo-500 text-white font-bold rounded-xl text-xs transition flex items-center space-x-1.5 cursor-pointer shadow-sm"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>Download SVG</span>
                </button>

                <button
                  type="button"
                  onClick={handleExportPdf}
                  disabled={Boolean(exporting)}
                  className="px-4 py-2 bg-rose-600 hover:bg-rose-500 text-white font-bold rounded-xl text-xs transition flex items-center space-x-1.5 cursor-pointer shadow-sm"
                >
                  <FileText className="w-3.5 h-3.5" />
                  <span>Download PDF</span>
                </button>
              </div>

              <button
                type="button"
                onClick={handleSaveConfig}
                disabled={saving || savingToGallery}
                className="px-4 py-2 bg-amber-500 hover:bg-amber-400 text-slate-950 font-black rounded-xl text-xs transition flex items-center space-x-1.5 cursor-pointer shadow-md"
              >
                {saving || savingToGallery ? <RefreshCw className="w-3.5 h-3.5 animate-spin" /> : <FolderHeart className="w-3.5 h-3.5" />}
                <span>Save to Poster Gallery</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* MODE 4: SCAN ANALYTICS DASHBOARD                                          */}
      {/* ========================================================================= */}
      {studioTab === 'analytics' && (
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl p-6 shadow-xl">
          <QrAnalyticsDashboard
            truckId={truck.id}
            truckName={truck.name}
            onEditPosterInStudio={handleLoadPosterIntoStudio}
          />
        </div>
      )}

      {/* Global Actions Toolbar (When in Signage mode) */}
      {studioTab === 'signage' && (
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl p-5 shadow-2xl flex flex-wrap items-center justify-between gap-3 text-slate-900 dark:text-white">
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => handleSavePosterToGallery(false)}
              disabled={savingToGallery}
              className="px-5 py-2.5 bg-amber-500 hover:bg-amber-400 text-slate-950 font-black rounded-2xl transition cursor-pointer flex items-center space-x-2 shadow-lg"
            >
              {savingToGallery ? <RefreshCw className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
              <span>{isEditingExistingPoster ? 'Update Poster in Gallery' : 'Save Poster to Gallery'}</span>
            </button>

            <button
              type="button"
              onClick={handlePrint}
              className="px-4 py-2.5 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-900 dark:text-white font-bold rounded-2xl transition cursor-pointer flex items-center space-x-1.5 text-xs"
            >
              <Printer className="w-4 h-4 text-amber-600 dark:text-amber-400" />
              <span>Print Sign (1-Click)</span>
            </button>

            <button
              type="button"
              onClick={() => setStudioTab('gallery')}
              className="px-4 py-2.5 bg-slate-50 dark:bg-slate-950 hover:bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-800 text-slate-800 dark:text-slate-200 font-bold rounded-2xl transition cursor-pointer flex items-center space-x-1.5 text-xs"
            >
              <Layers className="w-4 h-4 text-emerald-400" />
              <span>Open Gallery ({savedPosterCount})</span>
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={handleExportPdf}
              disabled={Boolean(exporting)}
              className="px-3.5 py-2 bg-slate-50 dark:bg-slate-950 hover:bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-800 rounded-xl text-slate-900 dark:text-slate-900 dark:text-slate-900 dark:text-white text-xs font-bold transition cursor-pointer flex items-center space-x-1.5"
            >
              <FileText className="w-3.5 h-3.5 text-rose-400" />
              <span>PDF</span>
            </button>

            <button
              type="button"
              onClick={handleExportPng}
              disabled={Boolean(exporting)}
              className="px-3.5 py-2 bg-slate-50 dark:bg-slate-950 hover:bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-800 rounded-xl text-slate-900 dark:text-slate-900 dark:text-slate-900 dark:text-white text-xs font-bold transition cursor-pointer flex items-center space-x-1.5"
            >
              <Download className="w-3.5 h-3.5 text-emerald-400" />
              <span>PNG</span>
            </button>

            <button
              type="button"
              onClick={handleExportSvg}
              disabled={Boolean(exporting)}
              className="px-3.5 py-2 bg-slate-50 dark:bg-slate-950 hover:bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-800 rounded-xl text-slate-900 dark:text-slate-900 dark:text-slate-900 dark:text-white text-xs font-bold transition cursor-pointer flex items-center space-x-1.5"
            >
              <Download className="w-3.5 h-3.5 text-purple-400" />
              <span>SVG</span>
            </button>

            <button
              type="button"
              onClick={() => setShowSendModal(true)}
              className="px-4 py-2 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-amber-600 dark:text-amber-400 border border-amber-500/30 rounded-xl text-xs font-extrabold transition cursor-pointer flex items-center space-x-1.5"
            >
              <Mail className="w-3.5 h-3.5" />
              <span>Send to Phone / Email</span>
            </button>
          </div>
        </div>
      )}

      {/* SEND TO YOURSELF MODAL */}
      {showSendModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-xs p-4 animate-in fade-in duration-150">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl max-w-md w-full p-6 text-slate-900 dark:text-white space-y-4 shadow-2xl">
            <div className="flex items-center justify-between border-b border-slate-200 dark:border-slate-800 pb-3">
              <div className="flex items-center space-x-2">
                <Mail className="w-5 h-5 text-amber-600 dark:text-amber-400" />
                <h3 className="font-extrabold text-base">Send Signage to Yourself</h3>
              </div>
              <button
                type="button"
                onClick={() => setShowSendModal(false)}
                className="text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white p-1"
              >
                ✕
              </button>
            </div>

            <p className="text-xs text-slate-700 dark:text-slate-300">
              Receive your printable QR graphics and test link directly on your phone or email inbox for convenient home printing.
            </p>

            <div className="p-3 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-2xl space-y-2">
              <label className="text-[10px] font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider block">
                Email Dispatch
              </label>
              <div className="flex items-center space-x-2">
                <input
                  type="email"
                  value={sendEmailAddress}
                  onChange={(e) => setSendEmailAddress(e.target.value)}
                  placeholder="owner@yourtruck.com"
                  className="flex-1 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl px-3 py-2 text-slate-900 dark:text-slate-900 dark:text-white text-xs focus:outline-none focus:border-amber-500"
                />
                <button
                  type="button"
                  onClick={handleSendEmail}
                  disabled={sendingEmail}
                  className="px-4 py-2 bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold rounded-xl text-xs transition cursor-pointer disabled:opacity-50"
                >
                  {sendingEmail ? 'Sending...' : 'Send Email'}
                </button>
              </div>
            </div>

            <div className="p-3 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-2xl space-y-2">
              <label className="text-[10px] font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider block">
                Text to Smartphone (SMS)
              </label>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                Launch your smartphone messaging app with a pre-filled link to your printable signage:
              </p>
              <a
                href={deliveryService.generateSmsUrl(truck.name, targetUrl, titleText)}
                className="w-full py-2.5 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-900 dark:text-white rounded-xl text-xs font-bold flex items-center justify-center space-x-2 transition"
              >
                <MessageSquare className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400" />
                <span>Open in SMS Messenger</span>
              </a>
            </div>

            <div className="pt-2 flex justify-end">
              <button
                type="button"
                onClick={() => setShowSendModal(false)}
                className="px-4 py-2 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-900 dark:text-slate-900 dark:text-white text-xs font-bold rounded-xl transition cursor-pointer"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}

    </div>
  );
};
