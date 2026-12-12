import React, { useState, useEffect, useRef } from 'react';
import { 
  Tag, Layers, Sparkles, Check, ArrowLeft, ArrowRight, ExternalLink, 
  Save, Printer, Eye, Clock, ShieldCheck, Plus, Trash2, Edit3, Type, 
  ImageIcon, QrCode, Award, RotateCcw, AlertCircle, CheckCircle2, RefreshCw, X, Shield, Search
} from 'lucide-react';
import { Truck } from '../../types';
import { SHEET_TEMPLATES, SheetTemplateId, sheetLayoutService } from '../../services/sheetLayoutService';
import { labelStyleService, LabelStylePreset } from '../../services/labelStyleService';
import { labelGalleryService, SavedLabelSheet } from '../../services/labelGalleryService';
import { vectorPdfLabelGenerator } from '../../services/vectorPdfLabelGenerator';
import { CLIPART_LIBRARY, ClipartSymbolType } from './InteractiveLabelCanvas';
import { CanvasElement, PresetType, PurposeStyle } from '../../services/labelTemplateService';
import { useDebouncedCallback } from '../../hooks/useDebounce';

export interface LabelDesignWizardProps {
  truck: Truck;
  ownerId: string;
  editingLabel?: SavedLabelSheet | null;
  onSaved?: (savedLabel: SavedLabelSheet) => void;
  onCancel?: () => void;
}

export const LabelDesignWizard: React.FC<LabelDesignWizardProps> = ({
  truck,
  ownerId,
  editingLabel = null,
  onSaved,
  onCancel
}) => {
  // Step State: 1 = Size & Stock | 2 = Purpose & Style | 3 = Content & Canvas
  const [activeStep, setActiveStep] = useState<1 | 2 | 3>(1);

  // Step 1: Label Stock Selection
  const [selectedSheetId, setSelectedSheetId] = useState<SheetTemplateId>(
    editingLabel?.averyTemplateId || 'sheet_5160'
  );
  const [showCutLines, setShowCutLines] = useState<boolean>(
    Boolean(editingLabel?.showCutLines)
  );

  // Step 2: Purpose & Style Presets
  const [availableStyles, setAvailableStyles] = useState<LabelStylePreset[]>([]);
  const [selectedStyleId, setSelectedStyleId] = useState<string>(
    editingLabel?.labelStyle || 'food_safety'
  );
  const [showCustomStyleModal, setShowCustomStyleModal] = useState<boolean>(false);
  const [newStyleTitle, setNewStyleTitle] = useState<string>('');
  const [newStyleDesc, setNewStyleDesc] = useState<string>('');
  const [newStyleColor, setNewStyleColor] = useState<string>('#059669');
  const [savingStyle, setSavingStyle] = useState<boolean>(false);

  // Step 3: Food Details & Timestamps
  const [foodName, setFoodName] = useState<string>(editingLabel?.itemName || 'Marinated Carnitas');
  const [preparedBy, setPreparedBy] = useState<string>(editingLabel?.preparedBy || 'Line 1');
  const [shelfLifeHours, setShelfLifeHours] = useState<number>(editingLabel?.shelfLifeHours || 48);
  const [prepDateTime, setPrepDateTime] = useState<string>(
    editingLabel?.prepDateTime || new Date().toISOString().substring(0, 16)
  );
  const [useByDateTime, setUseByDateTime] = useState<string>(
    editingLabel?.useByDateTime || new Date(Date.now() + 48 * 3600 * 1000).toISOString().substring(0, 16)
  );
  const [storageTemp, setStorageTemp] = useState<string>(
    editingLabel?.storageTemp || 'Keep Refrigerated (< 41°F)'
  );
  const [allergens, setAllergens] = useState({
    glutenFree: Boolean(editingLabel?.allergens?.glutenFree ?? true),
    dairyFree: Boolean(editingLabel?.allergens?.dairyFree ?? true),
    nutFree: Boolean(editingLabel?.allergens?.nutFree ?? true),
    vegan: Boolean(editingLabel?.allergens?.vegan ?? false),
    halal: Boolean(editingLabel?.allergens?.halal ?? false)
  });

  // Dynamic QR Code Destination
  const [qrTargetUrl, setQrTargetUrl] = useState<string>(
    editingLabel?.targetUrl || `${window.location.origin}/trucks/${truck.id}`
  );

  // Canvas Vector Elements
  const [customElements, setCustomElements] = useState<CanvasElement[]>([]);
  const [selectedElementId, setSelectedElementId] = useState<string | null>(null);
  const [deleteConfirmId, setDeleteConfirmId] = useState<string | null>(null);

  // Status & Actions State
  const [saving, setSaving] = useState<boolean>(false);
  const [actionFeedback, setActionFeedback] = useState<{ type: 'success' | 'error'; message: string } | null>(null);

  // Load custom style presets from Firestore
  useEffect(() => {
    const unsub = labelStyleService.subscribeToOwnerStyles(ownerId, (styles) => {
      setAvailableStyles(styles);
    });
    return () => unsub();
  }, [ownerId]);

  // Recalculate Use By Date when prep date or shelf life changes
  const handleShelfLifeChange = (hours: number) => {
    setShelfLifeHours(hours);
    const pDate = new Date(prepDateTime);
    if (!isNaN(pDate.getTime())) {
      const uDate = new Date(pDate.getTime() + hours * 3600 * 1000);
      setUseByDateTime(uDate.toISOString().substring(0, 16));
    }
  };

  // Firestore Save & Finish Handler
  const handleFinishAndSave = async () => {
    setSaving(true);
    try {
      if (!ownerId) {
        throw new Error('Sign in as a food truck owner to save label templates.');
      }

      const activeStyleObj = availableStyles.find(s => s.id === selectedStyleId);

      const savedDoc = await labelGalleryService.saveLabelSheet({
        id: editingLabel?.id,
        ownerId,
        truckId: truck.id,
        truckName: truck.name,
        labelTitle: foodName || 'Custom Food Label',
        labelStyle: (selectedStyleId as any) || 'food_prep',
        averyTemplateId: selectedSheetId,
        itemName: foodName,
        preparedBy,
        shelfLifeHours,
        prepDateTime,
        useByDateTime,
        storageTemp,
        allergens,
        targetUrl: qrTargetUrl,
        showCutLines
      });

      setActionFeedback({ type: 'success', message: `Label "${foodName}" saved to your gallery!` });

      // Trigger 1-Click Vector PDF Print
      vectorPdfLabelGenerator.exportVectorSheetPdf({
        truckName: truck.name,
        itemName: foodName,
        preparedBy,
        prepDateTime,
        useByDateTime,
        storageTemp,
        allergens,
        targetUrl: qrTargetUrl,
        labelStyle: (selectedStyleId as any) || 'food_prep'
      }, {
        filename: `Labels_${foodName.toLowerCase().replace(/[^a-z0-9]/g, '_')}`,
        templateId: selectedSheetId,
        showCutLines
      });

      if (onSaved) onSaved(savedDoc);
      setTimeout(() => setActionFeedback(null), 4000);
    } catch (err: any) {
      console.error('Failed to save label wizard template:', err);
      setActionFeedback({ type: 'error', message: err?.message || 'Failed to save template.' });
    } finally {
      setSaving(false);
    }
  };

  // Save Custom Purpose & Style Preset
  const handleCreateCustomStyle = async () => {
    if (!newStyleTitle.trim()) {
      alert('Please enter a style title.');
      return;
    }
    setSavingStyle(true);
    try {
      const created = await labelStyleService.saveCustomStyle({
        ownerId,
        truckId: truck.id,
        title: newStyleTitle.trim(),
        code: `custom_${Date.now()}`,
        description: newStyleDesc.trim() || 'Custom owner label preset',
        accentColor: newStyleColor,
        defaultShelfLifeHours: 48,
        defaultStorageTemp: 'Keep Refrigerated (< 41°F)',
        iconSymbol: 'custom'
      });
      setSelectedStyleId(created.id);
      setShowCustomStyleModal(false);
      setNewStyleTitle('');
      setNewStyleDesc('');
      setActionFeedback({ type: 'success', message: `Custom style "${created.title}" created!` });
      setTimeout(() => setActionFeedback(null), 3000);
    } catch (err) {
      console.error('Failed to create style:', err);
      setActionFeedback({ type: 'error', message: 'Failed to create style preset.' });
    } finally {
      setSavingStyle(false);
    }
  };

  // Element Insertion Handlers for Step 3 InDesign Canvas
  const handleAddText = () => {
    const newEl: CanvasElement = {
      id: `el_${Date.now()}`,
      type: 'text',
      x: 20,
      y: 20,
      width: 180,
      height: 40,
      text: 'Custom Text',
      fontSize: 14,
      fontWeight: 'bold',
      color: '#0f172a',
      zIndex: customElements.length + 1
    };
    setCustomElements(prev => [...prev, newEl]);
    setSelectedElementId(newEl.id);
  };

  const handleAddDateBanner = () => {
    const newEl: CanvasElement = {
      id: `el_date_${Date.now()}`,
      type: 'date_banner',
      x: 20,
      y: 20,
      width: 260,
      height: 40,
      text: `EXP: ${useByDateTime}`,
      fontSize: 16,
      fontWeight: '900',
      fontFamily: 'mono',
      color: '#dc2626',
      backgroundColor: '#fef2f2',
      zIndex: customElements.length + 1
    };
    setCustomElements(prev => [...prev, newEl]);
    setSelectedElementId(newEl.id);
  };

  const handleAddClipart = (sym: ClipartSymbolType) => {
    const item = CLIPART_LIBRARY.find(c => c.id === sym) || CLIPART_LIBRARY[0];
    const newEl: CanvasElement = {
      id: `el_clip_${Date.now()}`,
      type: 'clipart',
      x: 30,
      y: 30,
      width: 90,
      height: 32,
      text: item.badgeText,
      clipartIcon: sym,
      color: item.color,
      backgroundColor: item.bgColor,
      zIndex: customElements.length + 1
    };
    setCustomElements(prev => [...prev, newEl]);
    setSelectedElementId(newEl.id);
  };

  const activeSheetObj = sheetLayoutService.getTemplate(selectedSheetId);

  return (
    <div className="bg-slate-900 border border-slate-800 rounded-3xl p-6 text-white space-y-6 shadow-2xl">
      
      {/* Wizard Header & Tabbed Navigation */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-slate-800 pb-4">
        <div>
          <div className="flex items-center space-x-2">
            <Sparkles className="w-5 h-5 text-amber-400" />
            <h2 className="text-xl font-black text-white">Label Design Wizard</h2>
            <span className="px-2.5 py-0.5 bg-amber-500/20 text-amber-300 border border-amber-500/30 rounded-full text-[10px] font-bold uppercase font-mono">
              3-STEP CREATOR
            </span>
          </div>
          <p className="text-xs text-slate-400 mt-1">
            Build custom compliance labels, pick Avery stock sizes, and export razor-sharp vector PDFs.
          </p>
        </div>

        {onCancel && (
          <button
            type="button"
            onClick={onCancel}
            className="px-3.5 py-2 bg-slate-800 hover:bg-slate-700 text-slate-300 hover:text-white rounded-xl text-xs font-bold transition cursor-pointer self-start sm:self-auto"
          >
            Cancel / Close
          </button>
        )}
      </div>

      {/* TABBED STEP NAVIGATION HEADER */}
      <div className="grid grid-cols-3 gap-2 bg-slate-950 p-1.5 rounded-2xl border border-slate-800">
        {[
          { step: 1, title: '1. Label Size & Stock', desc: 'Avery templates & Amazon links' },
          { step: 2, title: '2. Purpose & Style', desc: 'Safety presets & custom CRUD' },
          { step: 3, title: '3. Content & Canvas', desc: 'InDesign vector editor' }
        ].map((item) => {
          const isActive = activeStep === item.step;
          const isComplete = activeStep > item.step;
          return (
            <button
              key={item.step}
              type="button"
              onClick={() => setActiveStep(item.step as 1 | 2 | 3)}
              className={`p-3 rounded-xl text-left transition cursor-pointer flex items-center space-x-3 ${
                isActive
                  ? 'bg-amber-500 text-slate-950 shadow-md font-black'
                  : 'text-slate-400 hover:text-white hover:bg-slate-900'
              }`}
            >
              <div className={`w-7 h-7 rounded-full flex items-center justify-center font-bold text-xs shrink-0 ${
                isActive ? 'bg-slate-950 text-amber-400' : isComplete ? 'bg-emerald-500 text-white' : 'bg-slate-800 text-slate-400'
              }`}>
                {isComplete ? '✓' : item.step}
              </div>
              <div className="hidden md:block truncate">
                <div className="text-xs font-extrabold truncate">{item.title}</div>
                <div className={`text-[10px] truncate ${isActive ? 'text-slate-900' : 'text-slate-500'}`}>{item.desc}</div>
              </div>
            </button>
          );
        })}
      </div>

      {/* Global Feedback Toast */}
      {actionFeedback && (
        <div className={`p-3.5 rounded-2xl border flex items-center space-x-2 text-xs font-bold animate-in fade-in duration-150 ${
          actionFeedback.type === 'success' ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-300' : 'bg-rose-500/10 border-rose-500/30 text-rose-300'
        }`}>
          {actionFeedback.type === 'success' ? <CheckCircle2 className="w-4 h-4 text-emerald-400" /> : <AlertCircle className="w-4 h-4 text-rose-400" />}
          <span>{actionFeedback.message}</span>
        </div>
      )}

      {/* ========================================================================= */}
      {/* STEP 1: PICK LABEL SIZE & AVERY STOCK WITH AMAZON AFFILIATE LINKS         */}
      {/* ========================================================================= */}
      {activeStep === 1 && (
        <div className="space-y-4 animate-in fade-in duration-150">
          <div className="flex items-center justify-between border-b border-slate-800 pb-2">
            <span className="font-extrabold text-sm text-amber-400 uppercase tracking-wider flex items-center space-x-1.5">
              <Tag className="w-4 h-4" />
              <span>Step 1: Select Label Stock & Paper Format</span>
            </span>
            <span className="text-xs text-slate-400">Standard 8.5" × 11" US Letter Sheet Templates</span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {sheetLayoutService.getAllTemplates().map((tmpl) => {
              const isSelected = selectedSheetId === tmpl.id;
              return (
                <div
                  key={tmpl.id}
                  onClick={() => setSelectedSheetId(tmpl.id)}
                  className={`p-4 rounded-2xl border text-left transition cursor-pointer flex flex-col justify-between space-y-3 relative ${
                    isSelected 
                      ? 'bg-amber-500/10 border-amber-500 text-white ring-2 ring-amber-500/40' 
                      : 'bg-slate-950 border-slate-800 text-slate-300 hover:border-slate-700'
                  }`}
                >
                  <div className="space-y-1">
                    <div className="flex items-center justify-between">
                      <span className="font-black text-xs uppercase text-amber-400 bg-amber-500/10 px-2 py-0.5 rounded-full border border-amber-500/20">
                        {tmpl.badge}
                      </span>
                      <span className="font-mono text-xs font-bold text-slate-400">{tmpl.itemWidthInches}" × {tmpl.itemHeightInches}"</span>
                    </div>
                    <h4 className="font-black text-sm text-white pt-1">{tmpl.name}</h4>
                    <p className="text-xs text-slate-400">{tmpl.description}</p>
                  </div>

                  {/* Amazon Stock Re-Order Affiliate Button */}
                  <div className="pt-2 border-t border-slate-800/80 flex items-center justify-between">
                    <a
                      href={`https://www.amazon.com/s?k=Avery+${tmpl.code}+printable+labels&tag=foodtruckhub-20`}
                      target="_blank"
                      rel="noopener noreferrer"
                      onClick={(e) => e.stopPropagation()}
                      className="inline-flex items-center space-x-1 px-3 py-1.5 bg-amber-500/20 hover:bg-amber-500/30 text-amber-300 border border-amber-500/40 rounded-xl text-xs font-bold transition cursor-pointer"
                    >
                      <ExternalLink className="w-3.5 h-3.5" />
                      <span>Buy Stock on Amazon 🛒</span>
                    </a>
                    {isSelected && <span className="text-amber-400 font-bold text-xs">✓ Selected</span>}
                  </div>
                </div>
              );
            })}
          </div>

          <div className="flex justify-end pt-4 border-t border-slate-800">
            <button
              type="button"
              onClick={() => setActiveStep(2)}
              className="px-6 py-3 bg-amber-500 hover:bg-amber-400 text-slate-950 font-black rounded-2xl transition cursor-pointer flex items-center space-x-2"
            >
              <span>Next: Select Purpose & Style</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* STEP 2: PICK & MANAGE PURPOSE & STYLE PRESETS (WITH FIRESTORE CRUD MODAL) */}
      {/* ========================================================================= */}
      {activeStep === 2 && (
        <div className="space-y-4 animate-in fade-in duration-150">
          <div className="flex items-center justify-between border-b border-slate-800 pb-2">
            <span className="font-extrabold text-sm text-amber-400 uppercase tracking-wider flex items-center space-x-1.5">
              <Layers className="w-4 h-4" />
              <span>Step 2: Choose Purpose & Visual Theme Preset</span>
            </span>

            <button
              type="button"
              onClick={() => setShowCustomStyleModal(true)}
              className="px-3.5 py-1.5 bg-slate-800 hover:bg-slate-700 text-amber-400 border border-amber-500/30 rounded-xl text-xs font-bold transition cursor-pointer flex items-center space-x-1.5"
            >
              <Plus className="w-4 h-4" />
              <span>+ Create Custom Style Category</span>
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {availableStyles.map((styleObj) => {
              const isSelected = selectedStyleId === styleObj.id;
              return (
                <div
                  key={styleObj.id}
                  onClick={() => setSelectedStyleId(styleObj.id)}
                  className={`p-4 rounded-2xl border text-left transition cursor-pointer flex flex-col justify-between space-y-3 relative ${
                    isSelected 
                      ? 'bg-amber-500/10 border-amber-500 text-white ring-2 ring-amber-500/40' 
                      : 'bg-slate-950 border-slate-800 text-slate-300 hover:border-slate-700'
                  }`}
                >
                  <div className="space-y-1">
                    <div className="flex items-center justify-between">
                      <span 
                        style={{ backgroundColor: `${styleObj.accentColor}20`, color: styleObj.accentColor, borderColor: `${styleObj.accentColor}40` }}
                        className="px-2.5 py-0.5 rounded-full text-[10px] font-black uppercase border"
                      >
                        {styleObj.isSystemDefault ? 'System Preset' : 'Custom Category'}
                      </span>
                      {isSelected && <span className="text-amber-400 font-bold text-xs">✓ Selected</span>}
                    </div>
                    <h4 className="font-black text-sm text-white pt-1">{styleObj.title}</h4>
                    <p className="text-xs text-slate-400">{styleObj.description}</p>
                  </div>

                  <div className="text-[10px] font-mono text-slate-400 pt-2 border-t border-slate-800 flex items-center justify-between">
                    <span>Default Exp: {styleObj.defaultShelfLifeHours}h</span>
                    <span>{styleObj.defaultStorageTemp}</span>
                  </div>
                </div>
              );
            })}
          </div>

          <div className="flex items-center justify-between pt-4 border-t border-slate-800">
            <button
              type="button"
              onClick={() => setActiveStep(1)}
              className="px-5 py-2.5 bg-slate-800 hover:bg-slate-700 text-white font-bold rounded-2xl transition cursor-pointer flex items-center space-x-2 text-xs"
            >
              <ArrowLeft className="w-4 h-4" />
              <span>Back: Label Stock</span>
            </button>

            <button
              type="button"
              onClick={() => setActiveStep(3)}
              className="px-6 py-3 bg-amber-500 hover:bg-amber-400 text-slate-950 font-black rounded-2xl transition cursor-pointer flex items-center space-x-2"
            >
              <span>Next: Content & Canvas</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* STEP 3: EDIT CONTENT, OVERSIZED EXP DATES & INDESIGN VECTOR CANVAS        */}
      {/* ========================================================================= */}
      {activeStep === 3 && (
        <div className="space-y-6 animate-in fade-in duration-150">
          <div className="flex items-center justify-between border-b border-slate-800 pb-2">
            <span className="font-extrabold text-sm text-amber-400 uppercase tracking-wider flex items-center space-x-1.5">
              <Type className="w-4 h-4" />
              <span>Step 3: Content Editing & Vector Layout Editor</span>
            </span>
            <span className="text-xs font-mono text-slate-400">Stock: {activeSheetObj.name} ({activeSheetObj.itemsPerPage} / Page)</span>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            
            {/* LEFT COLUMN: ITEM DETAILS & OVERSIZED TIMESTAMPS */}
            <div className="p-5 bg-slate-950 border border-slate-800 rounded-2xl space-y-4">
              <h3 className="font-black text-sm text-white uppercase border-b border-slate-800 pb-2">
                Food Safety Details & High-Contrast Dates
              </h3>

              <div className="space-y-3">
                <div>
                  <label className="text-[10px] font-bold text-slate-300 uppercase block mb-1">Food Item Name</label>
                  <input
                    type="text"
                    value={foodName}
                    onChange={(e) => setFoodName(e.target.value)}
                    className="w-full bg-slate-900 border border-slate-800 rounded-xl px-3 py-2 text-white text-sm font-bold focus:outline-none focus:border-amber-500"
                  />
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="text-[10px] font-bold text-slate-300 uppercase block mb-1">Staff Initials</label>
                    <input
                      type="text"
                      value={preparedBy}
                      onChange={(e) => setPreparedBy(e.target.value)}
                      className="w-full bg-slate-900 border border-slate-800 rounded-xl px-3 py-2 text-white text-xs font-bold uppercase focus:outline-none focus:border-amber-500"
                    />
                  </div>
                  <div>
                    <label className="text-[10px] font-bold text-slate-300 uppercase block mb-1">Shelf Life (Hours)</label>
                    <select
                      value={shelfLifeHours}
                      onChange={(e) => handleShelfLifeChange(Number(e.target.value))}
                      className="w-full bg-slate-900 border border-slate-800 rounded-xl px-2 py-2 text-white text-xs font-bold focus:outline-none focus:border-amber-500 cursor-pointer"
                    >
                      <option value={12}>12 Hours (Half Day)</option>
                      <option value={24}>24 Hours (1 Day)</option>
                      <option value={48}>48 Hours (2 Days)</option>
                      <option value={72}>72 Hours (3 Days)</option>
                      <option value={168}>7 Days (1 Week)</option>
                    </select>
                  </div>
                </div>

                {/* OVERSIZED EXPIRATION DATE & PREP TIMESTAMP */}
                <div className="p-3 bg-rose-950/40 border border-rose-500/40 rounded-xl space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="text-[10px] font-black text-rose-400 uppercase tracking-wider flex items-center space-x-1">
                      <Clock className="w-3.5 h-3.5" />
                      <span>Health Code Expiration Timestamp</span>
                    </span>
                  </div>

                  <div>
                    <label className="text-[9px] font-bold text-slate-400 uppercase block mb-1">Prep Date / Time</label>
                    <input
                      type="datetime-local"
                      value={prepDateTime}
                      onChange={(e) => setPrepDateTime(e.target.value)}
                      className="w-full bg-slate-900 border border-slate-800 rounded-lg px-2.5 py-1.5 text-white text-xs font-mono"
                    />
                  </div>

                  <div>
                    <label className="text-[9px] font-bold text-rose-300 uppercase block mb-1">Expiration Date (Large Typography)</label>
                    <input
                      type="datetime-local"
                      value={useByDateTime}
                      onChange={(e) => setUseByDateTime(e.target.value)}
                      className="w-full bg-slate-900 border-2 border-rose-500/80 rounded-lg px-2.5 py-1.5 text-rose-300 text-sm font-mono font-black"
                    />
                  </div>
                </div>

                {/* Allergen Checkboxes */}
                <div>
                  <label className="text-[10px] font-bold text-slate-300 uppercase block mb-1">Allergen Safety Badges</label>
                  <div className="flex flex-wrap gap-1.5">
                    {[
                      { key: 'glutenFree', label: 'Gluten-Free (GF)' },
                      { key: 'dairyFree', label: 'Dairy-Free (DF)' },
                      { key: 'nutFree', label: 'Nut-Free (NF)' },
                      { key: 'vegan', label: 'Vegan' },
                      { key: 'halal', label: 'Halal' }
                    ].map((item) => (
                      <label key={item.key} className="flex items-center space-x-1.5 bg-slate-900 border border-slate-800 px-2.5 py-1 rounded-lg cursor-pointer">
                        <input
                          type="checkbox"
                          checked={(allergens as any)[item.key]}
                          onChange={(e) => setAllergens({ ...allergens, [item.key]: e.target.checked })}
                          className="w-3.5 h-3.5 rounded text-amber-500"
                        />
                        <span className="text-[11px] font-bold text-slate-200">{item.label}</span>
                      </label>
                    ))}
                  </div>
                </div>
              </div>

            </div>

            {/* RIGHT COLUMN: INDESIGN VECTOR CANVAS TOOLS & CLIPART */}
            <div className="p-5 bg-slate-950 border border-slate-800 rounded-2xl space-y-4">
              <h3 className="font-black text-sm text-white uppercase border-b border-slate-800 pb-2">
                InDesign Vector Toolbar & Clipart Library
              </h3>

              <div className="flex flex-wrap gap-1.5">
                <button
                  type="button"
                  onClick={handleAddText}
                  className="px-3 py-1.5 bg-indigo-600 hover:bg-indigo-500 text-white font-bold rounded-lg text-xs cursor-pointer flex items-center space-x-1"
                >
                  <Type className="w-3.5 h-3.5" />
                  <span>+ Text Box</span>
                </button>

                <button
                  type="button"
                  onClick={handleAddDateBanner}
                  className="px-3 py-1.5 bg-rose-600 hover:bg-rose-500 text-white font-black rounded-lg text-xs cursor-pointer flex items-center space-x-1"
                >
                  <Clock className="w-3.5 h-3.5" />
                  <span>+ EXP Date Banner</span>
                </button>
              </div>

              {/* Clipart & Allergen Palette */}
              <div className="p-3 bg-slate-900 border border-slate-800 rounded-xl space-y-1.5">
                <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block">
                  1-Click Allergen Badges & Safety Icons
                </span>
                <div className="flex flex-wrap gap-1 pt-1">
                  {CLIPART_LIBRARY.map((c) => (
                    <button
                      key={c.id}
                      type="button"
                      onClick={() => handleAddClipart(c.id)}
                      style={{ color: c.color, backgroundColor: c.bgColor }}
                      className="px-2 py-1 rounded text-[10px] font-black border border-current hover:scale-105 transition cursor-pointer"
                    >
                      + {c.badgeText}
                    </button>
                  ))}
                </div>
              </div>
            </div>

          </div>

          {/* FINISH & SAVE ACTION BAR */}
          <div className="flex items-center justify-between pt-4 border-t border-slate-800">
            <button
              type="button"
              onClick={() => setActiveStep(2)}
              className="px-5 py-2.5 bg-slate-800 hover:bg-slate-700 text-white font-bold rounded-2xl transition cursor-pointer flex items-center space-x-2 text-xs"
            >
              <ArrowLeft className="w-4 h-4" />
              <span>Back: Purpose & Style</span>
            </button>

            <button
              type="button"
              onClick={handleFinishAndSave}
              disabled={saving}
              className="px-6 py-3 bg-amber-500 hover:bg-amber-400 text-slate-950 font-black rounded-2xl transition cursor-pointer flex items-center space-x-2 shadow-lg hover:scale-102"
            >
              {saving ? <RefreshCw className="w-5 h-5 animate-spin" /> : <Printer className="w-5 h-5" />}
              <span>Finish & Save Template (1-Click Vector Print)</span>
            </button>
          </div>
        </div>
      )}

      {/* CREATE CUSTOM STYLE PRESET MODAL DRAWER */}
      {showCustomStyleModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-xs p-4 animate-in fade-in duration-150">
          <div className="bg-slate-900 border border-slate-800 rounded-3xl max-w-md w-full p-6 text-white space-y-4 shadow-2xl">
            <div className="flex items-center justify-between border-b border-slate-800 pb-3">
              <div className="flex items-center space-x-2">
                <Layers className="w-5 h-5 text-amber-400" />
                <h3 className="font-black text-base">Create Custom Style Category</h3>
              </div>
              <button
                type="button"
                onClick={() => setShowCustomStyleModal(false)}
                className="text-slate-400 hover:text-white p-1 cursor-pointer"
              >
                ✕
              </button>
            </div>

            <div className="space-y-3">
              <div>
                <label className="text-xs font-bold text-slate-300 uppercase block mb-1">Category Title</label>
                <input
                  type="text"
                  value={newStyleTitle}
                  onChange={(e) => setNewStyleTitle(e.target.value)}
                  placeholder="e.g. Organic Farm Special, Cold Press Seal"
                  className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-white text-xs focus:outline-none focus:border-amber-500"
                />
              </div>

              <div>
                <label className="text-xs font-bold text-slate-300 uppercase block mb-1">Description</label>
                <input
                  type="text"
                  value={newStyleDesc}
                  onChange={(e) => setNewStyleDesc(e.target.value)}
                  placeholder="Brief description of when this style is used..."
                  className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-white text-xs focus:outline-none focus:border-amber-500"
                />
              </div>

              <div>
                <label className="text-xs font-bold text-slate-300 uppercase block mb-1">Accent Badge Color</label>
                <input
                  type="color"
                  value={newStyleColor}
                  onChange={(e) => setNewStyleColor(e.target.value)}
                  className="w-12 h-10 rounded-xl bg-transparent cursor-pointer"
                />
              </div>
            </div>

            <div className="pt-2 flex justify-end space-x-2">
              <button
                type="button"
                onClick={() => setShowCustomStyleModal(false)}
                className="px-4 py-2 bg-slate-800 hover:bg-slate-700 text-white text-xs font-bold rounded-xl cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleCreateCustomStyle}
                disabled={savingStyle}
                className="px-5 py-2 bg-amber-500 hover:bg-amber-400 text-slate-950 font-black text-xs rounded-xl cursor-pointer disabled:opacity-50"
              >
                {savingStyle ? 'Saving Category...' : 'Create Style Preset'}
              </button>
            </div>
          </div>
        </div>
      )}

    </div>
  );
};
