import React, { useState, useEffect } from 'react';
import { 
  QrCode, X, Download, Archive, CheckSquare, Square, RefreshCw, 
  Sparkles, Check, FileText, Layers, Palette, Image as ImageIcon,
  UtensilsCrossed, Star, Calendar, Link2, CheckCircle2, AlertCircle, Plus
} from 'lucide-react';
import JSZip from 'jszip';
import { Truck } from '../../types';
import { qrCodeService, TruckQrConfig } from '../../services/qrCodeService';
import { sanitizePublicQrUrl, getPublicQrOrigin } from '../../utils/qrUrlGuard';

export interface BulkQrGeneratorModalProps {
  trucks: Truck[];
  isOpen: boolean;
  onClose: () => void;
  onBatchSaved?: () => void;
}

interface BulkQrItem {
  id: string;
  truckId?: string;
  name: string;
  targetUrl: string;
  logoUrl?: string;
  qrDataUrl?: string;
  status: 'pending' | 'generating' | 'ready' | 'error';
}

export const BulkQrGeneratorModal: React.FC<BulkQrGeneratorModalProps> = ({
  trucks,
  isOpen,
  onClose,
  onBatchSaved
}) => {
  const [inputMode, setInputMode] = useState<'trucks' | 'csv'>('trucks');
  
  // Selection state for Trucks mode
  const [selectedTruckIds, setSelectedTruckIds] = useState<string[]>([]);
  
  // Input state for Custom URLs / CSV mode
  const [csvInput, setCsvInput] = useState<string>(
    `Gourminis Tacos, https://ais-dev-kjd6e7fgaxoqyfyuvvprml-142261416250.us-east1.run.app/trucks/gourminis
Seattle Sliders, https://ais-dev-kjd6e7fgaxoqyfyuvvprml-142261416250.us-east1.run.app/trucks/sliders
Pacific Poke, https://ais-dev-kjd6e7fgaxoqyfyuvvprml-142261416250.us-east1.run.app/trucks/poke`
  );

  // Common batch configurations
  const [presetType, setPresetType] = useState<'menu' | 'review' | 'catering' | 'custom'>('menu');
  const [customHeadline, setCustomHeadline] = useState('SCAN FOR LIVE MENU & DEALS!');
  const [customSubtitle, setCustomSubtitle] = useState('Scan with your phone camera to order or review');
  
  // Color controls
  const [fgColor, setFgColor] = useState('#0f172a');
  const [bgColor, setBgColor] = useState('#ffffff');

  // Center logo controls
  const [showCenterLogo, setShowCenterLogo] = useState(true);
  const [logoShape, setLogoShape] = useState<'circle' | 'squircle' | 'square'>('circle');

  // Generation status
  const [generatedItems, setGeneratedItems] = useState<BulkQrItem[]>([]);
  const [isGenerating, setIsGenerating] = useState(false);
  const [isZipping, setIsZipping] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [saveSuccess, setSaveSuccess] = useState(false);

  // Initialize selected trucks on load
  useEffect(() => {
    if (isOpen && trucks.length > 0 && selectedTruckIds.length === 0) {
      setSelectedTruckIds(trucks.map(t => t.id));
    }
  }, [isOpen, trucks]);

  if (!isOpen) return null;

  const handleSelectAllTrucks = () => {
    if (selectedTruckIds.length === trucks.length) {
      setSelectedTruckIds([]);
    } else {
      setSelectedTruckIds(trucks.map(t => t.id));
    }
  };

  const handleToggleTruck = (id: string) => {
    setSelectedTruckIds(prev => 
      prev.includes(id) ? prev.filter(t => t !== id) : [...prev, id]
    );
  };

  // Build target item list based on active mode
  const buildTargetItems = (): BulkQrItem[] => {
    const baseUrl = getPublicQrOrigin();

    if (inputMode === 'trucks') {
      const selectedTrucks = trucks.filter(t => selectedTruckIds.includes(t.id));
      return selectedTrucks.map(t => {
        let rawDest = `${baseUrl}/trucks/${t.id}?qr_action=menu#menu`;
        if (presetType === 'review') rawDest = `${baseUrl}/trucks/${t.id}/review?source=qr`;
        if (presetType === 'catering') rawDest = `${baseUrl}/catering?truck=${t.id}&source=qr`;

        const trackingUrl = `${baseUrl}/qr/scan?truckId=${t.id}&preset=${presetType}&dest=${encodeURIComponent(rawDest)}`;

        return {
          id: t.id,
          truckId: t.id,
          name: t.name,
          targetUrl: trackingUrl,
          logoUrl: t.logo || t.image || '',
          status: 'pending'
        };
      });
    } else {
      // CSV / Custom URLs mode (strictly sanitized so no QR points to a protected route)
      const lines = csvInput.split('\n').map(l => l.trim()).filter(Boolean);
      return lines.map((line, idx) => {
        const parts = line.split(',');
        let name = `QR Code ${idx + 1}`;
        let url = line;

        if (parts.length >= 2) {
          name = parts[0].trim();
          url = parts.slice(1).join(',').trim();
        }

        if (!url.startsWith('http://') && !url.startsWith('https://')) {
          url = `${baseUrl}/${url.replace(/^\//, '')}`;
        }

        const safeTarget = sanitizePublicQrUrl(url, `${baseUrl}/trucks`).url;

        return {
          id: `custom_${idx}_${Date.now()}`,
          name,
          targetUrl: safeTarget,
          status: 'pending'
        };
      });
    }
  };

  // Run Batch Generation
  const handleGenerateBatch = async () => {
    const itemsToGenerate = buildTargetItems();
    if (itemsToGenerate.length === 0) return;

    setIsGenerating(true);
    setSaveSuccess(false);

    const results: BulkQrItem[] = [];

    for (const item of itemsToGenerate) {
      try {
        const qrDataUrl = await qrCodeService.generateDataUrl(item.targetUrl, {
          fgColor,
          bgColor,
          width: 600,
          margin: 2,
          centerLogoUrl: item.logoUrl,
          showCenterLogo,
          logoShape
        });

        results.push({ ...item, qrDataUrl, status: 'ready' });
      } catch (err) {
        console.warn(`Error generating QR for ${item.name}:`, err);
        results.push({ ...item, status: 'error' });
      }
    }

    setGeneratedItems(results);
    setIsGenerating(false);
  };

  // Download all generated QR codes as a single zipping archive (.zip)
  const handleDownloadAllZip = async () => {
    if (generatedItems.length === 0) return;
    setIsZipping(true);

    try {
      const zip = new JSZip();
      const folder = zip.folder('bellevue_food_truck_qr_codes');

      for (const item of generatedItems) {
        if (item.qrDataUrl) {
          // Extract base64 data from Data URL
          const base64Data = item.qrDataUrl.replace(/^data:image\/png;base64,/, '');
          const filename = `${item.name.toLowerCase().replace(/[^a-z0-9]/g, '_')}_qr.png`;
          folder?.file(filename, base64Data, { base64: true });
        }
      }

      const content = await zip.generateAsync({ type: 'blob' });
      const link = document.createElement('a');
      link.href = URL.createObjectURL(content);
      link.download = `bulk_qr_codes_${new Date().toISOString().split('T')[0]}.zip`;
      link.click();
    } catch (e) {
      console.warn('Error packaging ZIP file:', e);
    } finally {
      setIsZipping(false);
    }
  };

  // Batch save all generated QR configs to Firestore
  const handleBatchSaveToFirestore = async () => {
    if (generatedItems.length === 0) return;
    setIsSaving(true);

    try {
      for (const item of generatedItems) {
        if (item.truckId) {
          await qrCodeService.saveTruckQrConfig({
            truckId: item.truckId,
            truckName: item.name,
            presetType,
            targetUrl: item.targetUrl,
            customTitle: customHeadline,
            customSubtitle: customSubtitle,
            fgColor,
            bgColor,
            centerLogoUrl: item.logoUrl,
            showCenterLogo,
            logoShape
          });
        }
      }
      setSaveSuccess(true);
      if (onBatchSaved) onBatchSaved();
    } catch (e) {
      console.warn('Error batch saving configs:', e);
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 bg-black/80 backdrop-blur-md z-50 flex items-center justify-center p-4 overflow-y-auto">
      <div className="bg-slate-900 border border-slate-800 rounded-3xl max-w-5xl w-full p-6 sm:p-8 space-y-6 shadow-2xl relative my-8 text-slate-100">
        
        {/* Modal Header */}
        <div className="flex items-center justify-between pb-4 border-b border-slate-800">
          <div className="flex items-center space-x-3">
            <div className="p-2.5 bg-amber-500/10 text-amber-400 rounded-2xl border border-amber-500/20">
              <Archive className="w-6 h-6" />
            </div>
            <div>
              <div className="flex items-center space-x-2">
                <h2 className="text-xl font-black text-white tracking-tight">
                  Bulk QR Code Generator Tool
                </h2>
                <span className="px-2.5 py-0.5 bg-amber-500/20 text-amber-300 border border-amber-500/30 rounded-full text-[10px] font-bold uppercase">
                  Batch Tool
                </span>
              </div>
              <p className="text-xs text-slate-400">
                Batch generate, package into a single .ZIP archive, or mass-save QR configs to Firestore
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

        {/* Main 2-Column Grid (Left Inputs & Batch Options, Right Output Preview & ZIP Exporter) */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          
          {/* Column 1: Mode Select & Configuration (col-span-6) */}
          <div className="lg:col-span-6 space-y-5 text-xs max-h-[70vh] overflow-y-auto pr-2">
            
            {/* Input Mode Selector */}
            <div className="flex items-center bg-slate-950 border border-slate-800 rounded-2xl p-1">
              <button
                type="button"
                onClick={() => setInputMode('trucks')}
                className={`flex-1 py-2 px-3 rounded-xl font-bold transition cursor-pointer text-center ${
                  inputMode === 'trucks'
                    ? 'bg-amber-500 text-slate-950 shadow-md'
                    : 'text-slate-400 hover:text-white'
                }`}
              >
                1. Select Food Trucks ({selectedTruckIds.length}/{trucks.length})
              </button>
              <button
                type="button"
                onClick={() => setInputMode('csv')}
                className={`flex-1 py-2 px-3 rounded-xl font-bold transition cursor-pointer text-center ${
                  inputMode === 'csv'
                    ? 'bg-amber-500 text-slate-950 shadow-md'
                    : 'text-slate-400 hover:text-white'
                }`}
              >
                2. Paste CSV / Custom URLs
              </button>
            </div>

            {/* Mode A: Select Food Trucks */}
            {inputMode === 'trucks' && (
              <div className="p-4 bg-slate-950 border border-slate-800 rounded-2xl space-y-3">
                <div className="flex items-center justify-between">
                  <span className="font-extrabold text-white text-xs">Food Truck Fleet Selection</span>
                  <button
                    type="button"
                    onClick={handleSelectAllTrucks}
                    className="text-amber-400 hover:underline font-bold text-[11px] cursor-pointer"
                  >
                    {selectedTruckIds.length === trucks.length ? 'Deselect All' : 'Select All'}
                  </button>
                </div>

                <div className="max-h-44 overflow-y-auto space-y-1.5 pr-1 border-t border-slate-800/80 pt-2">
                  {trucks.map(t => {
                    const isSelected = selectedTruckIds.includes(t.id);
                    return (
                      <div
                        key={t.id}
                        onClick={() => handleToggleTruck(t.id)}
                        className={`p-2 rounded-xl border transition cursor-pointer flex items-center justify-between ${
                          isSelected
                            ? 'bg-amber-500/10 border-amber-500/50 text-white'
                            : 'bg-slate-900 border-slate-800 text-slate-400 hover:text-slate-200'
                        }`}
                      >
                        <div className="flex items-center space-x-2.5 min-w-0">
                          {isSelected ? (
                            <CheckSquare className="w-4 h-4 text-amber-400 shrink-0" />
                          ) : (
                            <Square className="w-4 h-4 text-slate-600 shrink-0" />
                          )}
                          <span className="font-bold truncate text-xs">{t.name}</span>
                        </div>
                        <span className="text-[10px] text-slate-500 font-mono truncate">{t.cuisine}</span>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            {/* Mode B: CSV / Custom URLs Textarea */}
            {inputMode === 'csv' && (
              <div className="p-4 bg-slate-950 border border-slate-800 rounded-2xl space-y-2">
                <label className="block text-white font-extrabold text-xs">
                  Paste Custom List (Format: Name, URL per line)
                </label>
                <textarea
                  rows={5}
                  value={csvInput}
                  onChange={(e) => setCsvInput(e.target.value)}
                  placeholder="Truck Name, https://target-url.com"
                  className="w-full bg-slate-900 border border-slate-800 rounded-xl p-3 text-white font-mono text-xs focus:outline-none focus:border-amber-500"
                />
                <p className="text-[10px] text-slate-400">
                  Example: <code>Sliding Tacos, https://gourminis.com/menu</code>
                </p>
              </div>
            )}

            {/* Preset & Customization Controls */}
            <div className="space-y-3 pt-3 border-t border-slate-800">
              <label className="block text-slate-300 font-extrabold uppercase tracking-wider text-[11px] flex items-center space-x-1.5">
                <Sparkles className="w-3.5 h-3.5 text-amber-400" />
                <span>Batch Action Preset & Branding</span>
              </label>

              <div className="grid grid-cols-2 gap-2">
                {[
                  { key: 'menu', label: 'Live Menu' },
                  { key: 'review', label: 'Leave Review' },
                  { key: 'catering', label: 'Book Catering' },
                  { key: 'custom', label: 'Custom URL' },
                ].map((item) => (
                  <button
                    key={item.key}
                    type="button"
                    onClick={() => setPresetType(item.key as any)}
                    className={`p-2.5 rounded-xl border text-center font-bold transition cursor-pointer ${
                      presetType === item.key
                        ? 'bg-amber-500/10 border-amber-500 text-amber-300'
                        : 'bg-slate-950 border-slate-800 text-slate-400 hover:text-white'
                    }`}
                  >
                    {item.label}
                  </button>
                ))}
              </div>

              {/* Color Pickers */}
              <div className="grid grid-cols-2 gap-3 pt-1">
                <div className="p-2.5 bg-slate-950 border border-slate-800 rounded-xl flex items-center justify-between">
                  <span className="font-bold text-slate-300">QR Dots</span>
                  <input
                    type="color"
                    value={fgColor}
                    onChange={(e) => setFgColor(e.target.value)}
                    className="w-6 h-6 rounded border border-slate-700 bg-transparent cursor-pointer"
                  />
                </div>

                <div className="p-2.5 bg-slate-950 border border-slate-800 rounded-xl flex items-center justify-between">
                  <span className="font-bold text-slate-300">Tile BG</span>
                  <input
                    type="color"
                    value={bgColor}
                    onChange={(e) => setBgColor(e.target.value)}
                    className="w-6 h-6 rounded border border-slate-700 bg-transparent cursor-pointer"
                  />
                </div>
              </div>

              {/* Center Logo Option */}
              <div className="p-2.5 bg-slate-950 border border-slate-800 rounded-xl flex items-center justify-between">
                <span className="font-bold text-slate-300">Center Logo Overlay</span>
                <button
                  type="button"
                  onClick={() => setShowCenterLogo(!showCenterLogo)}
                  className={`px-2 py-0.5 rounded-full text-[10px] font-extrabold uppercase transition ${
                    showCenterLogo ? 'bg-amber-500 text-slate-950' : 'bg-slate-800 text-slate-400'
                  }`}
                >
                  {showCenterLogo ? 'Enabled' : 'Disabled'}
                </button>
              </div>
            </div>

            {/* Run Batch Generation Button */}
            <div className="pt-2">
              <button
                type="button"
                onClick={handleGenerateBatch}
                disabled={isGenerating}
                className="w-full py-3 bg-amber-500 hover:bg-amber-400 text-slate-950 font-extrabold rounded-2xl transition cursor-pointer shadow-xl flex items-center justify-center space-x-2 text-sm"
              >
                {isGenerating ? <RefreshCw className="w-4 h-4 animate-spin" /> : <QrCode className="w-4 h-4" />}
                <span>
                  {isGenerating 
                    ? 'Generating Batch QR Codes...' 
                    : `Generate ${buildTargetItems().length} QR Codes`}
                </span>
              </button>
            </div>

          </div>

          {/* Column 2: Batch Preview & ZIP Exporter (col-span-6) */}
          <div className="lg:col-span-6 bg-slate-950 border border-slate-800 rounded-3xl p-5 space-y-4 flex flex-col justify-between">
            <div className="space-y-3">
              <div className="flex items-center justify-between pb-2 border-b border-slate-800">
                <span className="font-extrabold text-white text-xs flex items-center space-x-1.5">
                  <QrCode className="w-4 h-4 text-amber-400" />
                  <span>Batch Output Preview ({generatedItems.length})</span>
                </span>

                {saveSuccess && (
                  <span className="px-2 py-0.5 bg-emerald-500/20 text-emerald-400 border border-emerald-500/30 rounded-full text-[10px] font-bold flex items-center space-x-1">
                    <CheckCircle2 className="w-3 h-3" />
                    <span>Configs Saved!</span>
                  </span>
                )}
              </div>

              {/* Generated Cards Grid */}
              {generatedItems.length === 0 ? (
                <div className="p-12 text-center text-slate-500 text-xs space-y-2 border-2 border-dashed border-slate-800/80 rounded-2xl">
                  <Archive className="w-8 h-8 mx-auto text-slate-600" />
                  <p>Click "Generate QR Codes" to build your batch preview.</p>
                </div>
              ) : (
                <div className="grid grid-cols-2 gap-3 max-h-[42vh] overflow-y-auto pr-1">
                  {generatedItems.map((item) => (
                    <div
                      key={item.id}
                      className="bg-slate-900 border border-slate-800 rounded-2xl p-3 space-y-2 text-center flex flex-col items-center justify-between"
                    >
                      <span className="font-extrabold text-white text-xs truncate w-full block">
                        {item.name}
                      </span>

                      <div className="bg-white p-2 rounded-xl border border-slate-700 w-24 h-24 flex items-center justify-center">
                        {item.qrDataUrl && item.qrDataUrl.trim() !== '' ? (
                          <img src={item.qrDataUrl} alt={item.name} className="w-full h-auto rounded" />
                        ) : (
                          <RefreshCw className="w-4 h-4 animate-spin text-amber-500" />
                        )}
                      </div>

                      <span className="text-[10px] text-slate-400 font-mono truncate w-full block">
                        {item.targetUrl}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Batch Export Action Bar */}
            {generatedItems.length > 0 && (
              <div className="pt-3 border-t border-slate-800 space-y-2">
                <button
                  type="button"
                  onClick={handleDownloadAllZip}
                  disabled={isZipping}
                  className="w-full py-3 bg-amber-500 hover:bg-amber-400 text-slate-950 font-extrabold rounded-2xl transition cursor-pointer shadow-xl flex items-center justify-center space-x-2 text-xs"
                >
                  {isZipping ? <RefreshCw className="w-4 h-4 animate-spin" /> : <Archive className="w-4 h-4" />}
                  <span>Download All as Zipped Archive (.ZIP)</span>
                </button>

                {inputMode === 'trucks' && (
                  <button
                    type="button"
                    onClick={handleBatchSaveToFirestore}
                    disabled={isSaving}
                    className="w-full py-2.5 bg-slate-800 hover:bg-slate-700 text-slate-200 hover:text-white font-bold rounded-2xl transition cursor-pointer flex items-center justify-center space-x-1.5 text-xs"
                  >
                    {isSaving ? <RefreshCw className="w-3.5 h-3.5 animate-spin" /> : <Check className="w-3.5 h-3.5 text-emerald-400" />}
                    <span>Save Batch Configs to Firestore</span>
                  </button>
                )}
              </div>
            )}
          </div>

        </div>
      </div>
    </div>
  );
};
