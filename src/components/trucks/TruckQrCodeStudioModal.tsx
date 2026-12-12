import React, { useState, useEffect, useRef } from 'react';
import { 
  QrCode, X, Download, Printer, Copy, Check, Sparkles, 
  UtensilsCrossed, Star, Calendar, Link2, ExternalLink, 
  RefreshCw, Palette, Layers, Eye, Smartphone, AlertCircle,
  Image as ImageIcon, CheckCircle2, ShieldCheck, Settings
} from 'lucide-react';
import { Truck } from '../../types';
import { qrCodeService, TruckQrConfig } from '../../services/qrCodeService';
import { sanitizePublicQrUrl, getPublicQrOrigin } from '../../utils/qrUrlGuard';
import { qrExportService } from '../../services/qrExportService';

export interface TruckQrCodeStudioModalProps {
  truck: Truck;
  isOpen: boolean;
  onClose: () => void;
  onSaved?: () => void;
}

const COLOR_PRESETS_FG = [
  { label: 'Slate Black', value: '#0f172a' },
  { label: 'Amber Gold', value: '#d97706' },
  { label: 'Emerald Fresh', value: '#059669' },
  { label: 'Crimson Red', value: '#dc2626' },
  { label: 'Royal Navy', value: '#2563eb' },
  { label: 'Deep Purple', value: '#7c3aed' },
  { label: 'Pitch Black', value: '#000000' }
];

const COLOR_PRESETS_BG = [
  { label: 'Pure White', value: '#ffffff' },
  { label: 'Slate Ice', value: '#f8fafc' },
  { label: 'Warm Cream', value: '#fef3c7' },
  { label: 'Mint Tint', value: '#f0fdf4' },
  { label: 'Sky Tint', value: '#eff6ff' },
  { label: 'Lavender', value: '#f3e8ff' }
];

export const TruckQrCodeStudioModal: React.FC<TruckQrCodeStudioModalProps> = ({
  truck,
  isOpen,
  onClose,
  onSaved
}) => {
  const printRef = useRef<HTMLDivElement>(null);
  
  // Preset types
  const [presetType, setPresetType] = useState<'menu' | 'review' | 'catering' | 'custom'>('menu');
  const [customUrl, setCustomUrl] = useState('');
  const [titleText, setTitleText] = useState('SCAN FOR LIVE MENU & DEALS!');
  const [subtitleText, setSubtitleText] = useState(`Scan with your phone camera to order or review ${truck.name}`);
  
  // Color customization
  const [fgColor, setFgColor] = useState('#0f172a');
  const [bgColor, setBgColor] = useState('#ffffff');
  const [frameTheme, setFrameTheme] = useState<'amber' | 'dark' | 'emerald' | 'rose' | 'indigo'>('amber');

  // Center logo overlay state
  const [showCenterLogo, setShowCenterLogo] = useState(true);
  const [centerLogoUrl, setCenterLogoUrl] = useState(truck.logo || truck.image || '');
  const [logoShape, setLogoShape] = useState<'circle' | 'squircle' | 'square'>('circle');

  // Generated state
  const [qrDataUrl, setQrDataUrl] = useState<string>('');
  const [generating, setGenerating] = useState(false);
  const [saving, setSaving] = useState(false);
  const [saveSuccess, setSaveSuccess] = useState(false);
  const [copiedUrl, setCopiedUrl] = useState(false);

  // Derive target URL formatted through /qr/scan for live physical scan tracking
  const baseUrl = getPublicQrOrigin();
  const targetUrl = React.useMemo(() => {
    const scanTrackingPrefix = `${baseUrl}/qr/scan?truckId=${truck.id}&preset=${presetType}`;
    switch (presetType) {
      case 'menu':
        return `${scanTrackingPrefix}&dest=${encodeURIComponent(`${baseUrl}/trucks/${truck.id}?qr_action=menu#menu`)}`;
      case 'review':
        return `${scanTrackingPrefix}&dest=${encodeURIComponent(`${baseUrl}/trucks/${truck.id}/review?source=qr`)}`;
      case 'catering':
        return `${scanTrackingPrefix}&dest=${encodeURIComponent(`${baseUrl}/catering?truck=${truck.id}&source=qr`)}`;
      case 'custom': {
        const dest = sanitizePublicQrUrl(customUrl.trim(), `${baseUrl}/trucks/${truck.id}`).url;
        return `${scanTrackingPrefix}&dest=${encodeURIComponent(dest)}`;
      }
    }
  }, [presetType, customUrl, baseUrl, truck.id]);

  // Load saved config on open
  useEffect(() => {
    if (!isOpen) return;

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
        // Default logo if none set
        setCenterLogoUrl(truck.logo || truck.image || '');
      }
    };

    loadSaved();
  }, [isOpen, truck.id, truck.logo, truck.image]);

  // Update QR Code image whenever targetUrl, colors, or logo options change
  useEffect(() => {
    if (!isOpen || !targetUrl) return;

    let isMounted = true;
    setGenerating(true);

    qrCodeService.generateDataUrl(targetUrl, {
      fgColor,
      bgColor,
      width: 600,
      margin: 2,
      centerLogoUrl,
      showCenterLogo,
      logoShape
    }).then((dataUrl) => {
      if (isMounted) {
        setQrDataUrl(dataUrl);
        setGenerating(false);
      }
    }).catch((err) => {
      console.warn('QR Generation error:', err);
      if (isMounted) setGenerating(false);
    });

    return () => {
      isMounted = false;
    };
  }, [isOpen, targetUrl, fgColor, bgColor, centerLogoUrl, showCenterLogo, logoShape]);

  // Update default titles when preset changes
  const handlePresetSelect = (type: 'menu' | 'review' | 'catering' | 'custom') => {
    setPresetType(type);
    if (type === 'menu') {
      setTitleText('SCAN FOR LIVE MENU & ORDER!');
      setSubtitleText(`Scan with your phone camera to view today's fresh menu at ${truck.name}`);
    } else if (type === 'review') {
      setTitleText('LOVE OUR FOOD? LEAVE A REVIEW!');
      setSubtitleText(`Scan to share your feedback and rate your meal at ${truck.name}`);
    } else if (type === 'catering') {
      setTitleText('BOOK US FOR YOUR NEXT EVENT!');
      setSubtitleText(`Scan to request corporate catering or private event bookings with ${truck.name}`);
    } else {
      setTitleText(`SCAN TO CONNECT WITH ${truck.name.toUpperCase()}`);
      setSubtitleText('Scan code to open custom web link');
    }
  };

  const handleCopyUrl = () => {
    navigator.clipboard.writeText(targetUrl);
    setCopiedUrl(true);
    setTimeout(() => setCopiedUrl(false), 2000);
  };

  const handleDownloadPng = () => {
    if (!qrDataUrl) return;
    const link = document.createElement('a');
    link.download = `${truck.name.toLowerCase().replace(/[^a-z0-9]/g, '_')}_qr_code.png`;
    link.href = qrDataUrl;
    link.click();
  };

  const handlePrintSign = async () => {
    if (printRef.current) {
      try {
        const snap = await qrExportService.rasterizeElementToScaledImageDataUrl(printRef.current, 2);
        qrExportService.printPosterDataUrl(snap, `Print QR Window Sign - ${truck.name}`);
        return;
      } catch {
        // Fallback to QR image
      }
    }
    if (qrDataUrl) {
      qrExportService.printPosterDataUrl(qrDataUrl, `Print QR Window Sign - ${truck.name}`);
    }
  };

  const handleSaveConfig = async () => {
    setSaving(true);
    try {
      let previewDataUrl = qrDataUrl;
      if (printRef.current) {
        try {
          previewDataUrl = await qrExportService.rasterizeElementToScaledImageDataUrl(printRef.current, 2);
        } catch {
          // Fallback to qrDataUrl
        }
      }

      const savedPoster = await qrCodeService.savePosterToGallery({
        truckId: truck.id,
        truckName: truck.name,
        posterTitle: `${truck.name} - Window Sign (${presetType.toUpperCase()})`,
        presetType,
        signTemplate: 'window_decal',
        customUrl,
        titleText,
        subtitleText,
        fgColor,
        bgColor,
        showCenterLogo,
        centerLogoUrl,
        logoShape,
        previewDataUrl,
        qrDataUrl,
        isTrackingAsset: true
      });

      await qrCodeService.saveTruckQrConfig({
        truckId: truck.id,
        truckName: truck.name,
        presetType,
        targetUrl: savedPoster.scanUrl,
        customTitle: titleText,
        customSubtitle: subtitleText,
        fgColor,
        bgColor,
        centerLogoUrl,
        showCenterLogo,
        logoShape
      });
      setSaveSuccess(true);
      if (onSaved) onSaved();
      setTimeout(() => setSaveSuccess(false), 3000);
    } catch (err) {
      console.error('Failed to save QR config:', err);
    } finally {
      setSaving(false);
    }
  };

  if (!isOpen) return null;

  const frameStyles = {
    amber: {
      bg: 'bg-amber-500',
      border: 'border-amber-400',
      text: 'text-amber-400',
      cardBg: 'from-slate-900 via-amber-950/40 to-slate-950'
    },
    dark: {
      bg: 'bg-slate-900',
      border: 'border-slate-700',
      text: 'text-slate-200',
      cardBg: 'from-slate-950 via-slate-900 to-black'
    },
    emerald: {
      bg: 'bg-emerald-500',
      border: 'border-emerald-400',
      text: 'text-emerald-400',
      cardBg: 'from-slate-900 via-emerald-950/40 to-slate-950'
    },
    rose: {
      bg: 'bg-rose-500',
      border: 'border-rose-400',
      text: 'text-rose-400',
      cardBg: 'from-slate-900 via-rose-950/40 to-slate-950'
    },
    indigo: {
      bg: 'bg-indigo-600',
      border: 'border-indigo-400',
      text: 'text-indigo-400',
      cardBg: 'from-slate-900 via-indigo-950/40 to-slate-950'
    }
  }[frameTheme];

  return (
    <div className="fixed inset-0 bg-black/80 backdrop-blur-md z-50 flex items-center justify-center p-4 overflow-y-auto">
      <div className="bg-slate-900 border border-slate-800 rounded-3xl max-w-5xl w-full p-6 sm:p-8 space-y-6 shadow-2xl relative my-8 text-slate-100">
        
        {/* Modal Header */}
        <div className="flex items-center justify-between pb-4 border-b border-slate-800">
          <div className="flex items-center space-x-3">
            <div className="p-2.5 bg-amber-500/10 text-amber-400 rounded-2xl border border-amber-500/20">
              <QrCode className="w-6 h-6" />
            </div>
            <div>
              <div className="flex items-center space-x-2">
                <h2 className="text-xl font-black text-white tracking-tight">
                  Window QR Code Studio
                </h2>
                <span className="px-2.5 py-0.5 bg-amber-500/20 text-amber-300 border border-amber-500/30 rounded-full text-[10px] font-bold uppercase font-mono">
                  {truck.name}
                </span>
              </div>
              <p className="text-xs text-slate-400">
                Generate custom QR codes with center logo overlay & custom brand color palettes
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="p-2 text-slate-400 hover:text-white bg-slate-800 hover:bg-slate-700 rounded-xl transition cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Modal Main Grid (Controls on Left, Sign Live Preview on Right) */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          
          {/* Controls Column */}
          <div className="lg:col-span-6 space-y-5 text-xs max-h-[70vh] overflow-y-auto pr-2">
            
            {/* 1. Target Action Presets */}
            <div className="space-y-2">
              <label className="block text-slate-300 font-extrabold uppercase tracking-wider text-[11px] flex items-center space-x-1.5">
                <Sparkles className="w-3.5 h-3.5 text-amber-400" />
                <span>1. Select Target Link Preset</span>
              </label>

              <div className="grid grid-cols-2 gap-2">
                {[
                  { key: 'menu', label: 'View Live Menu', icon: <UtensilsCrossed className="w-4 h-4 text-amber-400" /> },
                  { key: 'review', label: 'Leave Review', icon: <Star className="w-4 h-4 text-amber-400" /> },
                  { key: 'catering', label: 'Book Catering', icon: <Calendar className="w-4 h-4 text-amber-400" /> },
                  { key: 'custom', label: 'Custom URL Link', icon: <Link2 className="w-4 h-4 text-amber-400" /> },
                ].map((item) => (
                  <button
                    key={item.key}
                    type="button"
                    onClick={() => handlePresetSelect(item.key as any)}
                    className={`p-3 rounded-2xl border text-left transition cursor-pointer flex items-center space-x-2.5 ${
                      presetType === item.key
                        ? 'bg-amber-500/10 border-amber-500 text-white font-extrabold ring-1 ring-amber-500/40'
                        : 'bg-slate-950/80 border-slate-800 text-slate-400 hover:text-white hover:border-slate-700'
                    }`}
                  >
                    {item.icon}
                    <span className="truncate">{item.label}</span>
                  </button>
                ))}
              </div>
            </div>

            {/* Custom URL Input Field if Custom selected */}
            {presetType === 'custom' && (
              <div className="p-3 bg-slate-950 border border-amber-500/40 rounded-2xl space-y-1.5 animate-in fade-in duration-150">
                <label className="block text-amber-400 font-bold text-[11px]">Enter Custom Target Web Link (URL)</label>
                <div className="flex items-center space-x-2">
                  <input
                    type="url"
                    required
                    value={customUrl}
                    onChange={(e) => setCustomUrl(e.target.value)}
                    placeholder="https://yourwebsite.com/menu or social link..."
                    className="w-full bg-slate-900 border border-slate-800 rounded-xl px-3 py-2 text-white focus:outline-none focus:border-amber-500 font-mono text-xs"
                  />
                </div>
              </div>
            )}

            {/* Target URL Preview bar */}
            <div className="p-3 bg-slate-950/90 border border-slate-800 rounded-2xl flex items-center justify-between text-slate-400 font-mono text-[11px] gap-2">
              <span className="truncate min-w-0 flex-1">
                Target: <strong className="text-white">{targetUrl}</strong>
              </span>
              <button
                type="button"
                onClick={handleCopyUrl}
                className="px-2 py-1 bg-slate-800 hover:bg-slate-700 text-slate-300 hover:text-white rounded-lg transition shrink-0 flex items-center space-x-1"
              >
                {copiedUrl ? <Check className="w-3 h-3 text-emerald-400" /> : <Copy className="w-3 h-3" />}
                <span>{copiedUrl ? 'Copied' : 'Copy'}</span>
              </button>
            </div>

            {/* 2. Custom Center Logo Overlay Settings */}
            <div className="space-y-3 pt-3 border-t border-slate-800/80">
              <div className="flex items-center justify-between">
                <label className="block text-slate-300 font-extrabold uppercase tracking-wider text-[11px] flex items-center space-x-1.5">
                  <ImageIcon className="w-3.5 h-3.5 text-amber-400" />
                  <span>2. Center Food Truck Logo Badge</span>
                </label>

                {/* Toggle switch */}
                <button
                  type="button"
                  onClick={() => setShowCenterLogo(!showCenterLogo)}
                  className={`px-2.5 py-1 rounded-full text-[10px] font-extrabold uppercase transition cursor-pointer flex items-center space-x-1 ${
                    showCenterLogo
                      ? 'bg-amber-500 text-slate-950 shadow-md'
                      : 'bg-slate-800 text-slate-400'
                  }`}
                >
                  <Check className={`w-3 h-3 ${showCenterLogo ? 'inline' : 'hidden'}`} />
                  <span>{showCenterLogo ? 'Logo Enabled' : 'Logo Disabled'}</span>
                </button>
              </div>

              {showCenterLogo && (
                <div className="p-3 bg-slate-950 border border-slate-800 rounded-2xl space-y-3 animate-in fade-in duration-150">
                  <div>
                    <label className="block text-slate-400 font-semibold mb-1">Center Logo URL</label>
                    <input
                      type="url"
                      value={centerLogoUrl}
                      onChange={(e) => setCenterLogoUrl(e.target.value)}
                      placeholder="https://..."
                      className="w-full bg-slate-900 border border-slate-800 rounded-xl px-3 py-2 text-white focus:outline-none focus:border-amber-500 text-xs font-mono"
                    />
                  </div>

                  {/* Logo Badge Shape Selector */}
                  <div>
                    <label className="block text-slate-400 font-semibold mb-1">Center Badge Shape</label>
                    <div className="grid grid-cols-3 gap-2">
                      {[
                        { key: 'circle', label: 'Circle' },
                        { key: 'squircle', label: 'Squircle' },
                        { key: 'square', label: 'Square' }
                      ].map((s) => (
                        <button
                          key={s.key}
                          type="button"
                          onClick={() => setLogoShape(s.key as any)}
                          className={`py-1.5 px-2 rounded-xl border text-[10px] font-bold text-center transition cursor-pointer ${
                            logoShape === s.key
                              ? 'bg-amber-500/20 border-amber-500 text-amber-300'
                              : 'bg-slate-900 border-slate-800 text-slate-400 hover:text-white'
                          }`}
                        >
                          {s.label}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>
              )}
            </div>

            {/* 3. Custom QR Code Foreground & Background Colors */}
            <div className="space-y-3 pt-3 border-t border-slate-800/80">
              <label className="block text-slate-300 font-extrabold uppercase tracking-wider text-[11px] flex items-center space-x-1.5">
                <Palette className="w-3.5 h-3.5 text-amber-400" />
                <span>3. Custom QR Code & Tile Colors</span>
              </label>

              {/* Foreground Color Picker */}
              <div className="p-3 bg-slate-950 border border-slate-800 rounded-2xl space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-slate-300 font-bold">QR Modules (Dots) Color</span>
                  <div className="flex items-center space-x-2">
                    <span className="font-mono text-[10px] text-slate-400 uppercase">{fgColor}</span>
                    <input
                      type="color"
                      value={fgColor}
                      onChange={(e) => setFgColor(e.target.value)}
                      className="w-7 h-7 rounded-lg border border-slate-700 bg-transparent cursor-pointer"
                    />
                  </div>
                </div>

                {/* FG Color Presets */}
                <div className="flex flex-wrap gap-1.5 pt-1">
                  {COLOR_PRESETS_FG.map((p) => (
                    <button
                      key={p.value}
                      type="button"
                      onClick={() => setFgColor(p.value)}
                      className={`px-2 py-1 rounded-lg text-[10px] font-bold border transition cursor-pointer flex items-center space-x-1 ${
                        fgColor.toLowerCase() === p.value.toLowerCase()
                          ? 'border-amber-400 bg-slate-800 text-white'
                          : 'border-slate-800 bg-slate-900 text-slate-400 hover:text-white'
                      }`}
                    >
                      <span className="w-2.5 h-2.5 rounded-full border border-black/20" style={{ backgroundColor: p.value }} />
                      <span>{p.label}</span>
                    </button>
                  ))}
                </div>
              </div>

              {/* Background Color Picker */}
              <div className="p-3 bg-slate-950 border border-slate-800 rounded-2xl space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-slate-300 font-bold">QR Tile Background Color</span>
                  <div className="flex items-center space-x-2">
                    <span className="font-mono text-[10px] text-slate-400 uppercase">{bgColor}</span>
                    <input
                      type="color"
                      value={bgColor}
                      onChange={(e) => setBgColor(e.target.value)}
                      className="w-7 h-7 rounded-lg border border-slate-700 bg-transparent cursor-pointer"
                    />
                  </div>
                </div>

                {/* BG Color Presets */}
                <div className="flex flex-wrap gap-1.5 pt-1">
                  {COLOR_PRESETS_BG.map((p) => (
                    <button
                      key={p.value}
                      type="button"
                      onClick={() => setBgColor(p.value)}
                      className={`px-2 py-1 rounded-lg text-[10px] font-bold border transition cursor-pointer flex items-center space-x-1 ${
                        bgColor.toLowerCase() === p.value.toLowerCase()
                          ? 'border-amber-400 bg-slate-800 text-white'
                          : 'border-slate-800 bg-slate-900 text-slate-400 hover:text-white'
                      }`}
                    >
                      <span className="w-2.5 h-2.5 rounded-full border border-black/20" style={{ backgroundColor: p.value }} />
                      <span>{p.label}</span>
                    </button>
                  ))}
                </div>
              </div>
            </div>

            {/* 4. Custom Headlines */}
            <div className="space-y-3 pt-3 border-t border-slate-800/80">
              <label className="block text-slate-300 font-extrabold uppercase tracking-wider text-[11px] flex items-center space-x-1.5">
                <Layers className="w-3.5 h-3.5 text-amber-400" />
                <span>4. Sign Banner & Subtitle</span>
              </label>

              <div>
                <label className="block text-slate-400 font-semibold mb-1">Headline Text</label>
                <input
                  type="text"
                  value={titleText}
                  onChange={(e) => setTitleText(e.target.value)}
                  className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-white focus:outline-none focus:border-amber-500 font-bold"
                />
              </div>

              <div>
                <label className="block text-slate-400 font-semibold mb-1">Instruction Subtitle</label>
                <input
                  type="text"
                  value={subtitleText}
                  onChange={(e) => setSubtitleText(e.target.value)}
                  className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-white focus:outline-none focus:border-amber-500 font-medium"
                />
              </div>
            </div>

            {/* 5. Sign Frame Accent Theme */}
            <div className="space-y-2 pt-3 border-t border-slate-800/80">
              <label className="block text-slate-300 font-extrabold uppercase tracking-wider text-[11px] flex items-center space-x-1.5">
                <Palette className="w-3.5 h-3.5 text-amber-400" />
                <span>5. Outer Window Sign Frame Theme</span>
              </label>

              <div className="flex items-center space-x-2">
                {[
                  { key: 'amber', label: 'Amber', color: 'bg-amber-500' },
                  { key: 'dark', label: 'Dark Slate', color: 'bg-slate-800' },
                  { key: 'emerald', label: 'Fresh Emerald', color: 'bg-emerald-500' },
                  { key: 'rose', label: 'Crimson Rose', color: 'bg-rose-500' },
                  { key: 'indigo', label: 'Royal Indigo', color: 'bg-indigo-600' },
                ].map((t) => (
                  <button
                    key={t.key}
                    type="button"
                    onClick={() => setFrameTheme(t.key as any)}
                    className={`flex-1 py-2 px-1 rounded-xl border text-[10px] font-bold text-center transition cursor-pointer flex flex-col items-center space-y-1 ${
                      frameTheme === t.key
                        ? 'bg-slate-800 border-amber-400 text-white ring-1 ring-amber-400/40'
                        : 'bg-slate-950 border-slate-800 text-slate-400 hover:text-white'
                    }`}
                  >
                    <span className={`w-3.5 h-3.5 rounded-full ${t.color}`} />
                    <span className="truncate">{t.label}</span>
                  </button>
                ))}
              </div>
            </div>

            {/* Action Buttons */}
            <div className="flex flex-wrap items-center gap-2 pt-4 border-t border-slate-800">
              <button
                type="button"
                onClick={handlePrintSign}
                className="flex-1 px-4 py-2.5 bg-amber-500 hover:bg-amber-400 text-slate-950 font-extrabold rounded-2xl transition cursor-pointer flex items-center justify-center space-x-2 shadow-lg"
              >
                <Printer className="w-4 h-4" />
                <span>Print Service Window Sign</span>
              </button>

              <button
                type="button"
                onClick={handleDownloadPng}
                className="px-4 py-2.5 bg-slate-800 hover:bg-slate-700 text-white font-bold rounded-2xl transition cursor-pointer flex items-center space-x-1.5"
              >
                <Download className="w-4 h-4 text-amber-400" />
                <span>Save PNG</span>
              </button>

              <button
                type="button"
                onClick={handleSaveConfig}
                disabled={saving}
                className={`px-4 py-2.5 font-bold rounded-2xl transition cursor-pointer flex items-center space-x-1.5 ${
                  saveSuccess
                    ? 'bg-emerald-600 text-white font-extrabold ring-2 ring-emerald-400'
                    : 'bg-amber-500 hover:bg-amber-400 text-slate-950 font-extrabold shadow-lg'
                }`}
                title="Save config to truck profile & Directory"
              >
                {saving ? (
                  <RefreshCw className="w-4 h-4 animate-spin" />
                ) : saveSuccess ? (
                  <Check className="w-4 h-4 text-white" />
                ) : (
                  <Check className="w-4 h-4" />
                )}
                <span>{saveSuccess ? 'Saved to Directory!' : 'Save Config'}</span>
              </button>
            </div>
          </div>

          {/* Sign Live Preview Column */}
          <div className="lg:col-span-6 flex flex-col items-center justify-center bg-slate-950 border border-slate-800 rounded-3xl p-6 relative overflow-hidden shadow-2xl">
            <div className="text-center pb-3">
              <span className="text-[10px] font-mono uppercase tracking-widest text-slate-400 flex items-center justify-center space-x-1">
                <Eye className="w-3.5 h-3.5 text-amber-400" />
                <span>Window Sign Live Preview</span>
              </span>
            </div>

            {/* Printable Frame Box (Rendered inside ref for print output) */}
            <div
              ref={printRef}
              className={`w-full max-w-sm bg-gradient-to-b ${frameStyles.cardBg} border-2 ${frameStyles.border} rounded-3xl p-6 space-y-5 text-center shadow-2xl relative text-white`}
            >
              {/* Truck Logo / Badge Header */}
              <div className="space-y-1">
                {truck.image || truck.logo ? (
                  <img
                    src={truck.logo || truck.image}
                    alt={truck.name}
                    className="w-16 h-16 rounded-2xl object-cover mx-auto border-2 border-white/20 shadow-md"
                  />
                ) : (
                  <div className="w-16 h-16 rounded-2xl bg-amber-500/20 text-amber-400 border border-amber-500/30 flex items-center justify-center mx-auto text-xl font-black">
                    {truck.name.charAt(0)}
                  </div>
                )}
                <h3 className="text-lg font-black text-white tracking-tight uppercase pt-1">{truck.name}</h3>
                <p className="text-[11px] font-semibold text-slate-300">{truck.cuisine} Cuisine</p>
              </div>

              {/* Headline Title Banner */}
              <div className={`p-2.5 rounded-2xl ${frameStyles.bg} text-slate-950 font-black text-xs uppercase tracking-wide shadow-md`}>
                {titleText}
              </div>

              {/* Generated QR Code Container */}
              <div
                className="p-4 rounded-3xl shadow-inner border border-white/40 max-w-[220px] mx-auto relative group"
                style={{ backgroundColor: bgColor }}
              >
                {generating ? (
                  <div className="w-48 h-48 flex flex-col items-center justify-center text-slate-400 space-y-2">
                    <RefreshCw className="w-6 h-6 animate-spin text-amber-500" />
                    <span className="text-[10px]">Generating QR with Logo...</span>
                  </div>
                ) : qrDataUrl ? (
                  <img
                    src={qrDataUrl}
                    alt="Truck QR Code with Logo"
                    className="w-full h-auto mx-auto rounded-xl"
                  />
                ) : null}
              </div>

              {/* Subtitle / Instructions */}
              <p className="text-xs text-slate-300 leading-snug font-medium max-w-xs mx-auto">
                {subtitleText}
              </p>

              {/* Sign Footer Branding */}
              <div className="pt-2 border-t border-white/10 flex items-center justify-between text-[10px] text-slate-400 font-mono">
                <span>Powered by Bellevue Food Trucks</span>
                <span>Scan with Camera</span>
              </div>
            </div>
          </div>

        </div>
      </div>
    </div>
  );
};
