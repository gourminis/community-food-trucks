import React, { useState, useEffect, useRef, useCallback } from 'react';
import { 
  QrCode, Image as ImageIcon, Type, Plus, Trash2, Edit3, Move, 
  Check, Save, Mail, Printer, Download, Sparkles, RefreshCw, 
  Tag, ShieldCheck, Clock, CheckCircle2, AlertCircle, Layers, 
  Maximize2, RotateCcw, ChevronDown, UtensilsCrossed, Calendar,
  Shield, CheckSquare, Eye, Lock, FileText, Share2, Flame, AlertTriangle,
  Award, AlignLeft, AlignCenter, AlignRight, Bold
} from 'lucide-react';
import { Truck, MenuItem } from '../../types';
import { menuItemService } from '../../services/menuItemService';
import { labelTemplateService, PresetType, PurposeStyle, CanvasElement, LabelTemplateDoc } from '../../services/labelTemplateService';
import { deliveryService } from '../../services/deliveryService';
import { useDebouncedCallback } from '../../hooks/useDebounce';
import { qrCodeService } from '../../services/qrCodeService';
import { vectorPdfLabelGenerator } from '../../services/vectorPdfLabelGenerator';

interface InteractiveLabelCanvasProps {
  truck: Truck;
  ownerId: string;
  onSaved?: (doc: LabelTemplateDoc) => void;
}

export type ClipartSymbolType = 'gf' | 'df' | 'nf' | 'vegan' | 'halal' | 'thermometer' | 'caution' | 'chef_hat' | 'seal' | 'recycling' | 'flame' | 'clock' | 'shield';

export const CLIPART_LIBRARY: { id: ClipartSymbolType; label: string; badgeText: string; color: string; bgColor: string }[] = [
  { id: 'gf', label: 'Gluten-Free Badge', badgeText: 'GF', color: '#047857', bgColor: '#ecfdf5' },
  { id: 'df', label: 'Dairy-Free Badge', badgeText: 'DF', color: '#0284c7', bgColor: '#f0f9ff' },
  { id: 'nf', label: 'Nut-Free Badge', badgeText: 'NF', color: '#7e22ce', bgColor: '#faf5ff' },
  { id: 'vegan', label: 'Vegan Badge', badgeText: 'VEGAN', color: '#15803d', bgColor: '#f0fdf4' },
  { id: 'halal', label: 'Halal Certified', badgeText: 'HALAL', color: '#b45309', bgColor: '#fffbeb' },
  { id: 'thermometer', label: 'Temp Log (< 41°F)', badgeText: '❄ < 41°F', color: '#0284c7', bgColor: '#e0f2fe' },
  { id: 'caution', label: 'Allergen Warning', badgeText: '⚠ ALLERGEN', color: '#b91c1c', bgColor: '#fef2f2' },
  { id: 'chef_hat', label: 'Fresh Kitchen Prep', badgeText: '👨‍🍳 FRESH', color: '#0f172a', bgColor: '#f8fafc' },
  { id: 'seal', label: 'Tamper Seal', badgeText: '✓ SEALED', color: '#047857', bgColor: '#d1fae5' },
  { id: 'flame', label: 'Keep Hot (> 135°F)', badgeText: '🔥 > 135°F', color: '#c2410c', bgColor: '#fff7ed' },
  { id: 'clock', label: 'Consume Within 2h', badgeText: '⏱ 2h LIMIT', color: '#4338ca', bgColor: '#eef2ff' },
  { id: 'shield', label: 'Health Compliant', badgeText: '🛡 VERIFIED', color: '#047857', bgColor: '#ecfdf5' }
];

export const InteractiveLabelCanvas: React.FC<InteractiveLabelCanvasProps> = ({
  truck,
  ownerId,
  onSaved
}) => {
  // Preset Template Selection
  const [presetType, setPresetType] = useState<PresetType>('food_prep_veggies');
  const [purposeStyle, setPurposeStyle] = useState<PurposeStyle>('food_safety');

  // Menu items for "Menu Item Label - Live Import"
  const [menuItems, setMenuItems] = useState<MenuItem[]>([]);
  const [selectedMenuItemId, setSelectedMenuItemId] = useState<string>('');
  const [loadingMenu, setLoadingMenu] = useState<boolean>(false);

  // System & Expiration Dates
  const [prepDate, setPrepDate] = useState<string>(() => new Date().toISOString().substring(0, 10));
  const [expirationDate, setExpirationDate] = useState<string>(() => {
    const defaultExp = labelTemplateService.calculateAutoExpirationDate(new Date(), 'food_prep_veggies');
    return defaultExp.toISOString().substring(0, 10);
  });
  const [isDateOverridden, setIsDateOverridden] = useState<boolean>(false);

  // Form Fields
  const [foodName, setFoodName] = useState<string>('Sliced Organic Tomatoes');
  const [employeeInitials, setEmployeeInitials] = useState<string>('JS');
  const [tempLog, setTempLog] = useState<string>('38°F (Refrigerated)');
  const [ingredients, setIngredients] = useState<string>('Organic Fresh Tomatoes, Kosher Salt, Sea Salt');
  const [price, setPrice] = useState<number>(12.99);
  const [allergens, setAllergens] = useState({
    glutenFree: true,
    dairyFree: true,
    nutFree: true,
    vegan: true,
    halal: false
  });

  // Dynamic QR Destination URL Field
  const [qrTargetUrl, setQrTargetUrl] = useState<string>(`${window.location.origin}/trucks/${truck.id}`);
  const [qrDataUrl, setQrDataUrl] = useState<string>('');

  // Custom Canvas Elements Layer State
  const [customElements, setCustomElements] = useState<CanvasElement[]>([]);
  const [selectedElementId, setSelectedElementId] = useState<string | null>(null);

  // Canvas Dragging & Snap Alignment Guides State
  const [isDragging, setIsDragging] = useState<boolean>(false);
  const [dragOffset, setDragOffset] = useState<{ x: number; y: number }>({ x: 0, y: 0 });
  const [snapGuides, setSnapGuides] = useState<{ verticalCenter?: boolean; horizontalCenter?: boolean }>({});

  // Canvas Ref
  const canvasRef = useRef<HTMLDivElement>(null);

  // Feedback & Save Loading State
  const [saveStatus, setSaveStatus] = useState<{ type: 'idle' | 'saving' | 'success' | 'error'; message?: string }>({ type: 'idle' });
  const [deleteConfirmId, setDeleteConfirmId] = useState<string | null>(null);

  // Email Dispatch Modal State
  const [showEmailModal, setShowEmailModal] = useState<boolean>(false);
  const [recipientEmail, setRecipientEmail] = useState<string>(truck.email || '');
  const [sendingEmail, setSendingEmail] = useState<boolean>(false);

  // Fetch Live Menu Items when preset is 'menu_item_live_import'
  useEffect(() => {
    async function loadMenu() {
      if (!truck.id) return;
      setLoadingMenu(true);
      try {
        const items = await menuItemService.getMenuByTruck(truck.id);
        setMenuItems(items);
        if (items.length > 0 && !selectedMenuItemId) {
          setSelectedMenuItemId(items[0].id);
          setFoodName(items[0].name);
          setPrice(items[0].price);
          setIngredients(items[0].description || 'Fresh ingredients prepared daily');
        }
      } catch (err) {
        console.warn('Failed to load menu items:', err);
      } finally {
        setLoadingMenu(false);
      }
    }
    loadMenu();
  }, [truck.id]);

  // Handle Menu Item Selection for Live Import
  const handleMenuItemSelect = (itemId: string) => {
    setSelectedMenuItemId(itemId);
    const item = menuItems.find(m => m.id === itemId);
    if (item) {
      setFoodName(item.name);
      setPrice(item.price);
      setIngredients(item.description || 'Fresh ingredients prepared daily');
    }
  };

  // Re-calculate Expiration Date when Preset or Prep Date changes
  useEffect(() => {
    if (!isDateOverridden) {
      const pDate = new Date(prepDate);
      if (!isNaN(pDate.getTime())) {
        const autoExp = labelTemplateService.calculateAutoExpirationDate(pDate, presetType);
        setExpirationDate(autoExp.toISOString().substring(0, 10));
      }
    }
  }, [prepDate, presetType, isDateOverridden]);

  // Update default Food Name based on Preset Selection
  useEffect(() => {
    if (presetType === 'food_prep_veggies') {
      setFoodName('Sliced Organic Tomatoes');
    } else if (presetType === 'food_prep_meats') {
      setFoodName('Marinated Carnitas');
    } else if (presetType === 'food_prep_cheeses') {
      setFoodName('Shredded Monterey Jack');
    } else if (presetType === 'catering_tray') {
      setFoodName('Gourmet Taco Catering Platter');
    } else if (presetType === 'cup_tamper_seal') {
      setFoodName(`${truck.name} - House Beverage`);
    } else if (presetType === 'promo_qr') {
      setFoodName('15% OFF YOUR NEXT ORDER');
    }
  }, [presetType, truck.name]);

  // Generate QR Data URL whenever qrTargetUrl changes
  useEffect(() => {
    let active = true;
    qrCodeService.generateDataUrl(qrTargetUrl, {
      fgColor: '#0f172a',
      bgColor: '#ffffff',
      width: 300,
      showCenterLogo: true,
      centerLogoUrl: truck.logo || truck.image || ''
    }).then(url => {
      if (active) setQrDataUrl(url);
    }).catch(err => {
      console.warn('QR generation error:', err);
    });
    return () => { active = false; };
  }, [qrTargetUrl, truck.logo, truck.image]);

  // Firestore Save Handler
  const performSave = useCallback(async () => {
    setSaveStatus({ type: 'saving', message: 'Saving label to Firestore...' });
    try {
      const docRecord = await labelTemplateService.saveLabelTemplate({
        ownerId,
        truckId: truck.id,
        truckName: truck.name,
        templateName: foodName || 'Label Template',
        presetType,
        purposeStyle,
        canvasWidthPx: 600,
        canvasHeightInches: 2,
        canvasWidthInches: 4,
        aspectRatio: presetType === 'cup_tamper_seal' ? '6:1' : '2:1',
        elements: customElements,
        foodName,
        prepDate,
        expirationDate,
        employeeInitials,
        tempLog,
        ingredients,
        allergens,
        price,
        menuItemId: selectedMenuItemId,
        qrTargetUrl,
        previewDataUrl: qrDataUrl
      });
      setSaveStatus({ type: 'success', message: 'Label template saved successfully!' });
      if (onSaved) onSaved(docRecord);
      setTimeout(() => setSaveStatus({ type: 'idle' }), 3000);
    } catch (err: any) {
      console.error('Error saving label template:', err);
      setSaveStatus({ type: 'error', message: err?.message || 'Failed to save label template.' });
    }
  }, [ownerId, truck.id, truck.name, foodName, presetType, purposeStyle, customElements, prepDate, expirationDate, employeeInitials, tempLog, ingredients, allergens, price, selectedMenuItemId, qrTargetUrl, qrDataUrl, onSaved]);

  // 300ms Input Debounce callback (Rule 1)
  const debouncedSave = useDebouncedCallback(performSave, 300);

  // Form Field Change Wrappers
  const handleFoodNameChange = (val: string) => {
    setFoodName(val);
    debouncedSave.run();
  };

  const handlePrepDateChange = (val: string) => {
    setPrepDate(val);
    debouncedSave.run();
  };

  const handleExpirationDateChange = (val: string) => {
    setExpirationDate(val);
    setIsDateOverridden(true);
    debouncedSave.run();
  };

  const handleInitialsChange = (val: string) => {
    setEmployeeInitials(val);
    debouncedSave.run();
  };

  const handleTempLogChange = (val: string) => {
    setTempLog(val);
    debouncedSave.run();
  };

  const handleIngredientsChange = (val: string) => {
    setIngredients(val);
    debouncedSave.run();
  };

  const handleTargetUrlChange = (val: string) => {
    setQrTargetUrl(val);
    debouncedSave.run();
  };

  // Instant Save Button Click (Rule 1: Exception - flush debounced callback instantly)
  const handleManualSave = () => {
    debouncedSave.flush();
  };

  // ----------------────────────────-------------------------------------------
  // InDesign Vector Canvas Tools: Insert Text, Date Banners, Clipart, Images, QR
  // ----------------────────────────-------------------------------------------
  const handleAddTextElement = () => {
    const newEl: CanvasElement = {
      id: `el_text_${Date.now()}`,
      type: 'text',
      x: 30,
      y: 30,
      width: 180,
      height: 40,
      text: 'Custom Vector Text',
      fontSize: 16,
      fontWeight: 'bold',
      fontFamily: 'sans',
      color: '#0f172a',
      zIndex: customElements.length + 1
    };
    setCustomElements(prev => [...prev, newEl]);
    setSelectedElementId(newEl.id);
  };

  const handleAddDateBannerElement = () => {
    const newEl: CanvasElement = {
      id: `el_date_${Date.now()}`,
      type: 'date_banner',
      x: 20,
      y: 20,
      width: 280,
      height: 50,
      text: `EXP: ${expirationDate}`,
      fontSize: 18,
      fontWeight: '900',
      fontFamily: 'mono',
      color: '#dc2626',
      backgroundColor: '#fef2f2',
      zIndex: customElements.length + 1
    };
    setCustomElements(prev => [...prev, newEl]);
    setSelectedElementId(newEl.id);
  };

  const handleAddClipartElement = (sym: ClipartSymbolType) => {
    const libItem = CLIPART_LIBRARY.find(c => c.id === sym) || CLIPART_LIBRARY[0];
    const newEl: CanvasElement = {
      id: `el_clip_${Date.now()}`,
      type: 'clipart',
      x: 40,
      y: 40,
      width: 100,
      height: 36,
      text: libItem.badgeText,
      clipartIcon: sym,
      fontSize: 12,
      fontWeight: 'bold',
      color: libItem.color,
      backgroundColor: libItem.bgColor,
      zIndex: customElements.length + 1
    };
    setCustomElements(prev => [...prev, newEl]);
    setSelectedElementId(newEl.id);
  };

  const handleAddQrElement = () => {
    const newEl: CanvasElement = {
      id: `el_qr_${Date.now()}`,
      type: 'qr',
      x: 60,
      y: 20,
      width: 80,
      height: 80,
      qrUrl: qrTargetUrl,
      zIndex: customElements.length + 1
    };
    setCustomElements(prev => [...prev, newEl]);
    setSelectedElementId(newEl.id);
  };

  const handleAddImageElement = () => {
    const newEl: CanvasElement = {
      id: `el_img_${Date.now()}`,
      type: 'image',
      x: 20,
      y: 20,
      width: 60,
      height: 60,
      imageUrl: truck.logo || truck.image || '',
      zIndex: customElements.length + 1
    };
    setCustomElements(prev => [...prev, newEl]);
    setSelectedElementId(newEl.id);
  };

  const handleDeleteElement = (id: string) => {
    setCustomElements(prev => prev.filter(el => el.id !== id));
    if (selectedElementId === id) setSelectedElementId(null);
    setDeleteConfirmId(null);
  };

  // Interactive Mouse Drag mechanics with Smart Snap Guides
  const handleMouseDown = (e: React.MouseEvent, elId: string) => {
    if (presetType !== 'custom') return;
    e.stopPropagation();
    setSelectedElementId(elId);
    setIsDragging(true);

    const el = customElements.find(item => item.id === elId);
    if (!el || !canvasRef.current) return;

    const rect = canvasRef.current.getBoundingClientRect();
    setDragOffset({
      x: e.clientX - rect.left - el.x,
      y: e.clientY - rect.top - el.y
    });
  };

  const handleMouseMove = (e: React.MouseEvent) => {
    if (!isDragging || !selectedElementId || !canvasRef.current) return;

    const rect = canvasRef.current.getBoundingClientRect();
    let newX = e.clientX - rect.left - dragOffset.x;
    let newY = e.clientY - rect.top - dragOffset.y;

    newX = Math.max(0, Math.min(newX, rect.width - 60));
    newY = Math.max(0, Math.min(newY, rect.height - 30));

    const centerX = rect.width / 2;
    const centerY = rect.height / 2;
    const guides = { verticalCenter: false, horizontalCenter: false };

    if (Math.abs(newX + 40 - centerX) < 12) {
      newX = centerX - 40;
      guides.verticalCenter = true;
    }
    if (Math.abs(newY + 20 - centerY) < 12) {
      newY = centerY - 20;
      guides.horizontalCenter = true;
    }

    setSnapGuides(guides);

    setCustomElements(prev =>
      prev.map(item => item.id === selectedElementId ? { ...item, x: newX, y: newY } : item)
    );
  };

  const handleMouseUp = () => {
    setIsDragging(false);
    setSnapGuides({});
    debouncedSave.run();
  };

  // Trigger Pure Native Vector PDF Export directly
  const handleExportVectorPdf = () => {
    vectorPdfLabelGenerator.exportVectorSheetPdf({
      truckName: truck.name,
      itemName: foodName,
      preparedBy: employeeInitials,
      prepDateTime: prepDate,
      useByDateTime: expirationDate,
      storageTemp: tempLog,
      allergens,
      headcount: 25,
      promoBadgeText: 'OFFICIAL FOOD PREP LABEL',
      targetUrl: qrTargetUrl,
      labelStyle: presetType === 'catering_tray' ? 'catering_tray' : presetType === 'cup_tamper_seal' ? 'cup_seal' : presetType === 'promo_qr' ? 'promo_qr' : 'food_prep'
    }, {
      filename: `Vector_Labels_${foodName.toLowerCase().replace(/[^a-z0-9]/g, '_')}`,
      templateId: 'sheet_5160',
      showCutLines: false
    });
  };

  // Dispatch Brevo Email
  const handleSendEmailDispatch = async () => {
    if (!recipientEmail || !recipientEmail.includes('@')) {
      alert('Please enter a valid email address.');
      return;
    }
    setSendingEmail(true);
    try {
      const res = await deliveryService.sendEmail({
        recipientEmail,
        truckName: truck.name,
        title: foodName,
        targetUrl: qrTargetUrl,
        dataUrl: qrDataUrl
      });
      setSaveStatus({ type: 'success', message: res.message });
      setShowEmailModal(false);
      setTimeout(() => setSaveStatus({ type: 'idle' }), 3000);
    } catch (err: any) {
      setSaveStatus({ type: 'error', message: 'Failed to send email.' });
    } finally {
      setSendingEmail(false);
    }
  };

  const activeElement = customElements.find(el => el.id === selectedElementId);

  return (
    <div className="space-y-6">
      
      {/* ========================================================================= */}
      {/* 1. LIVE LABEL PREVIEW WINDOW WITH OVERSIZED DATE HIERARCHY                 */}
      {/* ========================================================================= */}
      <div className="bg-slate-900 border-2 border-amber-500/40 rounded-3xl p-6 shadow-2xl space-y-4 text-white">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-800 pb-3">
          <div className="flex items-center space-x-3">
            <div className="p-2.5 bg-amber-500/20 text-amber-400 border border-amber-500/30 rounded-2xl">
              <Eye className="w-5 h-5" />
            </div>
            <div>
              <div className="flex items-center space-x-2">
                <h2 className="text-lg font-black tracking-tight uppercase">
                  Live Canvas Preview & Date Hierarchy
                </h2>
                <span className="px-2.5 py-0.5 bg-amber-500 text-slate-950 font-black rounded-full text-[10px] uppercase">
                  VECTOR PREVIEW
                </span>
              </div>
              <p className="text-xs text-slate-400">
                Oversized, high-contrast EXP dates and prep timestamps formatted for instant commercial kitchen visibility.
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={handleExportVectorPdf}
            className="px-4 py-2 bg-emerald-600 hover:bg-emerald-500 text-white font-black rounded-xl text-xs transition cursor-pointer flex items-center space-x-1.5 shadow-md"
          >
            <Download className="w-4 h-4" />
            <span>Download Pure Vector PDF</span>
          </button>
        </div>

        {/* FULL-WIDTH CANVAS FRAME */}
        <div 
          ref={canvasRef}
          onMouseMove={handleMouseMove}
          onMouseUp={handleMouseUp}
          className="relative w-full min-h-[220px] bg-slate-950 border border-slate-800 rounded-2xl p-6 flex items-center justify-center overflow-hidden shadow-inner select-none"
        >
          {/* Smart Alignment Guides */}
          {snapGuides.verticalCenter && (
            <div className="absolute top-0 bottom-0 left-1/2 w-0.5 bg-cyan-400 z-50 shadow-[0_0_8px_rgba(34,211,238,0.8)]" />
          )}
          {snapGuides.horizontalCenter && (
            <div className="absolute left-0 right-0 top-1/2 h-0.5 bg-cyan-400 z-50 shadow-[0_0_8px_rgba(34,211,238,0.8)]" />
          )}

          {/* DYNAMIC RENDER BY PRESET TYPE WITH OVERSIZED DATE BANNER */}
          {(presetType === 'food_prep_veggies' || presetType === 'food_prep_meats' || presetType === 'food_prep_cheeses') && (
            <div className="w-full max-w-2xl bg-white text-slate-950 p-5 rounded-2xl border-4 border-slate-900 shadow-2xl flex flex-col justify-between space-y-3">
              
              {/* OVERSIZED EXPIRATION & BRAND HEADER BANNER */}
              <div className="flex items-center justify-between bg-slate-100 border-2 border-slate-300 p-2.5 rounded-xl">
                <div className="flex items-center space-x-2">
                  <ShieldCheck className="w-5 h-5 text-emerald-600" />
                  <span className="font-black text-sm uppercase tracking-tight text-slate-900">
                    {truck.name}
                  </span>
                </div>
                
                {/* MASSIVE HIGH-CONTRAST EXP TIMESTAMP BANNER */}
                <div className="bg-rose-600 text-white font-mono font-black text-sm sm:text-base px-3 py-1 rounded-lg shadow-sm border border-rose-700 uppercase tracking-tight">
                  EXP: {expirationDate}
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 items-center">
                <div>
                  <label className="text-[9px] font-black text-slate-500 uppercase tracking-wider block">Food Item Name</label>
                  <div className="text-xl font-black text-slate-950 uppercase truncate leading-tight">
                    {foodName || 'Item Name'}
                  </div>
                  {ingredients && (
                    <div className="text-[10px] text-slate-600 font-medium line-clamp-1 mt-0.5">
                      {ingredients}
                    </div>
                  )}
                </div>

                <div className="bg-slate-50 p-3 rounded-xl border border-slate-200 text-right space-y-1">
                  <div className="flex justify-between text-xs">
                    <span className="text-slate-500 font-bold">Prep Date:</span>
                    <span className="font-mono font-black text-slate-900 text-sm">{prepDate}</span>
                  </div>
                  <div className="flex justify-between text-xs">
                    <span className="text-slate-500 font-bold">Staff Initials:</span>
                    <span className="font-mono font-black text-indigo-700 bg-indigo-50 px-2 py-0.5 rounded">{employeeInitials || 'Staff'}</span>
                  </div>
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between border-t border-slate-200 pt-2 text-xs font-mono">
                <span className="text-slate-700 font-bold">{tempLog}</span>
                <div className="flex items-center space-x-1">
                  {allergens.glutenFree && <span className="px-2 py-0.5 bg-emerald-100 text-emerald-800 rounded font-black text-[10px]">GF</span>}
                  {allergens.dairyFree && <span className="px-2 py-0.5 bg-sky-100 text-sky-800 rounded font-black text-[10px]">DF</span>}
                  {allergens.nutFree && <span className="px-2 py-0.5 bg-purple-100 text-purple-800 rounded font-black text-[10px]">NF</span>}
                  {allergens.vegan && <span className="px-2 py-0.5 bg-green-100 text-green-800 rounded font-black text-[10px]">VEGAN</span>}
                </div>
              </div>
            </div>
          )}

          {/* CATERING TRAY */}
          {presetType === 'catering_tray' && (
            <div className="w-full max-w-2xl bg-white text-slate-950 p-5 rounded-2xl border-4 border-amber-500 shadow-2xl space-y-3">
              <div className="flex items-center justify-between border-b-2 border-slate-900 pb-2">
                <span className="font-black text-sm uppercase tracking-tight text-amber-700">
                  {truck.name} CATERING PLATTER
                </span>
                <span className="bg-rose-600 text-white font-mono font-black text-xs px-2.5 py-0.5 rounded-md">
                  EXP: {expirationDate}
                </span>
              </div>
              <div className="font-black text-xl text-slate-950 uppercase">{foodName}</div>
              <p className="p-2 bg-slate-50 rounded-xl border border-slate-200 text-xs text-slate-800">
                {ingredients}
              </p>
            </div>
          )}

          {/* CUP SEAL */}
          {presetType === 'cup_tamper_seal' && (
            <div className="w-full max-w-3xl bg-amber-500 text-slate-950 p-4 rounded-full border-4 border-slate-950 shadow-2xl flex items-center justify-between space-x-4 overflow-hidden">
              <div className="flex items-center space-x-3 shrink-0">
                {truck.logo && truck.logo.trim() !== '' ? (
                  <img src={truck.logo} alt="Logo" className="w-10 h-10 rounded-full object-cover border-2 border-slate-950" />
                ) : null}
                <span className="font-black text-sm uppercase tracking-tight">{truck.name}</span>
              </div>
              <div className="font-mono font-black text-xs tracking-widest uppercase text-slate-950 px-2">
                • SECURITY SEAL • FRESHLY PREPARED • DO NOT ACCEPT IF BROKEN •
              </div>
              {qrDataUrl && qrDataUrl.trim() !== '' ? (
                <img src={qrDataUrl} alt="QR" className="w-10 h-10 rounded-lg bg-white p-0.5 shrink-0" />
              ) : null}
            </div>
          )}

          {/* CUSTOM INDESIGN CANVAS */}
          {presetType === 'custom' && (
            <div className="w-full h-full min-h-[180px] relative bg-white rounded-xl p-4 text-slate-950">
              {customElements.length === 0 ? (
                <div className="text-center text-slate-500 py-8">
                  <Layers className="w-8 h-8 mx-auto mb-2 opacity-40 text-amber-500" />
                  <p className="font-bold text-xs">Vector Canvas is Empty</p>
                  <p className="text-[10px] text-slate-400 mt-1">Use the InDesign tools below to insert text, date banners, allergen badges, and images.</p>
                </div>
              ) : (
                customElements.map(el => (
                  <div
                    key={el.id}
                    onMouseDown={(e) => handleMouseDown(e, el.id)}
                    style={{
                      position: 'absolute',
                      left: `${el.x}px`,
                      top: `${el.y}px`,
                      zIndex: el.zIndex || 1,
                      cursor: 'move'
                    }}
                    className={`p-1.5 rounded border transition-all ${
                      selectedElementId === el.id ? 'border-amber-500 ring-2 ring-amber-500/50 bg-amber-500/10' : 'border-transparent'
                    }`}
                  >
                    {el.type === 'text' && (
                      <span style={{ fontSize: `${el.fontSize || 14}px`, color: el.color || '#0f172a', fontWeight: el.fontWeight || 'bold' }}>
                        {el.text}
                      </span>
                    )}
                    {el.type === 'date_banner' && (
                      <div className="bg-rose-600 text-white font-mono font-black px-3 py-1 rounded text-xs">
                        {el.text}
                      </div>
                    )}
                    {el.type === 'clipart' && (
                      <div 
                        style={{ backgroundColor: el.backgroundColor || '#ecfdf5', color: el.color || '#047857' }}
                        className="px-2.5 py-1 rounded-md font-black text-xs border border-current shadow-xs"
                      >
                        {el.text}
                      </div>
                    )}
                    {el.type === 'qr' && Boolean(qrDataUrl?.trim()) && (
                      <img src={qrDataUrl || undefined} alt="QR" style={{ width: `${el.width}px`, height: `${el.height}px` }} />
                    )}
                    {el.type === 'image' && Boolean((el.imageUrl || truck.logo)?.trim()) && (
                      <img src={el.imageUrl || truck.logo || undefined} alt="Img" style={{ width: `${el.width}px`, height: `${el.height}px` }} className="object-cover rounded" />
                    )}
                  </div>
                ))
              )}
            </div>
          )}

        </div>

        {/* FEEDBACK STATUS BANNER */}
        {saveStatus.message && (
          <div className={`p-3 rounded-2xl text-xs font-bold flex items-center space-x-2 ${
            saveStatus.type === 'saving' ? 'bg-amber-500/20 text-amber-300 border border-amber-500/30' :
            saveStatus.type === 'success' ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/30' :
            'bg-rose-500/20 text-rose-300 border border-rose-500/30'
          }`}>
            {saveStatus.type === 'saving' && <RefreshCw className="w-4 h-4 animate-spin text-amber-400" />}
            {saveStatus.type === 'success' && <CheckCircle2 className="w-4 h-4 text-emerald-400" />}
            {saveStatus.type === 'error' && <AlertCircle className="w-4 h-4 text-rose-400" />}
            <span>{saveStatus.message}</span>
          </div>
        )}
      </div>

      {/* ========================================================================= */}
      {/* 2. INDESIGN VECTOR EDITOR TOOLBAR & CLIPART LIBRARY                       */}
      {/* ========================================================================= */}
      <div className="bg-slate-900 border-2 border-indigo-500/40 rounded-3xl p-6 text-white space-y-4 shadow-xl">
        <div className="flex items-center justify-between border-b border-slate-800 pb-3">
          <div className="flex items-center space-x-2">
            <Layers className="w-5 h-5 text-indigo-400" />
            <h3 className="font-extrabold text-base">InDesign Vector Layout Toolbar & Clipart</h3>
          </div>
          <span className="text-xs text-indigo-300 font-mono">Layers: {customElements.length}</span>
        </div>

        {/* Insert Element Buttons */}
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handleAddTextElement}
            className="px-3.5 py-2 bg-indigo-600 hover:bg-indigo-500 text-white font-bold rounded-xl text-xs transition cursor-pointer flex items-center space-x-1.5"
          >
            <Type className="w-4 h-4" />
            <span>Add Text Box</span>
          </button>

          <button
            type="button"
            onClick={handleAddDateBannerElement}
            className="px-3.5 py-2 bg-rose-600 hover:bg-rose-500 text-white font-black rounded-xl text-xs transition cursor-pointer flex items-center space-x-1.5 shadow-md"
          >
            <Clock className="w-4 h-4" />
            <span>Add Oversized EXP Date Banner</span>
          </button>

          <button
            type="button"
            onClick={handleAddQrElement}
            className="px-3.5 py-2 bg-slate-800 hover:bg-slate-700 text-amber-400 font-bold rounded-xl text-xs transition cursor-pointer flex items-center space-x-1.5"
          >
            <QrCode className="w-4 h-4" />
            <span>Add Vector QR</span>
          </button>

          <button
            type="button"
            onClick={handleAddImageElement}
            className="px-3.5 py-2 bg-slate-800 hover:bg-slate-700 text-sky-400 font-bold rounded-xl text-xs transition cursor-pointer flex items-center space-x-1.5"
          >
            <ImageIcon className="w-4 h-4" />
            <span>Add Logo / Image</span>
          </button>
        </div>

        {/* Vector Clipart & Allergen Badge Palette */}
        <div className="p-4 bg-slate-950 border border-slate-800 rounded-2xl space-y-2">
          <label className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block flex items-center space-x-1.5">
            <Award className="w-4 h-4 text-emerald-400" />
            <span>1-Click Allergen Badges & Safety Clipart Symbols</span>
          </label>
          <div className="flex flex-wrap items-center gap-2 pt-1">
            {CLIPART_LIBRARY.map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => handleAddClipartElement(item.id)}
                style={{ color: item.color, backgroundColor: item.bgColor }}
                className="px-3 py-1.5 rounded-lg text-xs font-black border border-current hover:scale-105 transition cursor-pointer shadow-xs"
              >
                + {item.badgeText} ({item.label})
              </button>
            ))}
          </div>
        </div>

        {/* Properties Inspector Panel for Selected Element */}
        {selectedElementId && activeElement && (
          <div className="p-4 bg-slate-950 border border-indigo-500/30 rounded-2xl space-y-3">
            <div className="flex items-center justify-between text-xs font-bold text-indigo-400 border-b border-slate-800 pb-2">
              <span>Active Layer Inspector ({selectedElementId})</span>
              
              {/* Sandbox-Safe 2-Step Confirmation for Layer Delete (Rule 5) */}
              {deleteConfirmId === selectedElementId ? (
                <div className="flex items-center space-x-2">
                  <span className="text-rose-400 text-[10px]">Confirm deletion?</span>
                  <button
                    type="button"
                    onClick={() => handleDeleteElement(selectedElementId)}
                    className="px-2 py-1 bg-rose-600 hover:bg-rose-500 text-white text-[10px] font-black rounded"
                  >
                    Confirm Delete
                  </button>
                  <button
                    type="button"
                    onClick={() => setDeleteConfirmId(null)}
                    className="px-2 py-1 bg-slate-800 text-slate-300 text-[10px] rounded"
                  >
                    Cancel
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => setDeleteConfirmId(selectedElementId)}
                  className="text-rose-400 hover:text-rose-300 text-xs flex items-center space-x-1 cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>Delete Layer</span>
                </button>
              )}
            </div>

            {activeElement.type === 'text' && (
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div className="sm:col-span-2">
                  <label className="text-[10px] font-bold text-slate-400 uppercase block mb-1">Text Content</label>
                  <input
                    type="text"
                    value={activeElement.text || ''}
                    onChange={(e) => {
                      const val = e.target.value;
                      setCustomElements(prev => prev.map(el => el.id === selectedElementId ? { ...el, text: val } : el));
                      debouncedSave.run();
                    }}
                    className="w-full bg-slate-900 border border-slate-800 rounded-xl px-3 py-2 text-white text-xs"
                  />
                </div>

                <div>
                  <label className="text-[10px] font-bold text-slate-400 uppercase block mb-1">Font Size (px)</label>
                  <input
                    type="number"
                    value={activeElement.fontSize || 14}
                    onChange={(e) => {
                      const val = Number(e.target.value);
                      setCustomElements(prev => prev.map(el => el.id === selectedElementId ? { ...el, fontSize: val } : el));
                      debouncedSave.run();
                    }}
                    className="w-full bg-slate-900 border border-slate-800 rounded-xl px-3 py-2 text-white text-xs font-mono"
                  />
                </div>
              </div>
            )}
          </div>
        )}
      </div>

      {/* ========================================================================= */}
      {/* 3. STRUCTURED INPUTS & DEBOUNCED FORM FIELDS                              */}
      {/* ========================================================================= */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        
        {/* LEFT COLUMN: FOOD DETAILS */}
        <div className="bg-slate-900 border border-slate-800 rounded-3xl p-6 text-white space-y-4 shadow-xl">
          <div className="flex items-center space-x-2 border-b border-slate-800 pb-3">
            <Edit3 className="w-5 h-5 text-amber-400" />
            <h3 className="font-extrabold text-base">Food Item & Kitchen Details</h3>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="text-[10px] font-bold text-slate-300 uppercase block mb-1">Food / Item Name</label>
              <input
                type="text"
                value={foodName}
                onChange={(e) => handleFoodNameChange(e.target.value)}
                className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-white text-xs font-bold focus:outline-none focus:border-amber-500"
              />
            </div>

            <div>
              <label className="text-[10px] font-bold text-slate-300 uppercase block mb-1">Staff Initials</label>
              <input
                type="text"
                value={employeeInitials}
                onChange={(e) => handleInitialsChange(e.target.value)}
                className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-white text-xs font-bold focus:outline-none focus:border-amber-500 uppercase"
              />
            </div>
          </div>

          <div>
            <label className="text-[10px] font-bold text-slate-300 uppercase block mb-1">Temperature Log</label>
            <input
              type="text"
              value={tempLog}
              onChange={(e) => handleTempLogChange(e.target.value)}
              className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-white text-xs focus:outline-none focus:border-amber-500"
            />
          </div>

          <div>
            <label className="text-[10px] font-bold text-slate-300 uppercase block mb-1">Detailed Ingredient List</label>
            <textarea
              value={ingredients}
              rows={2}
              onChange={(e) => handleIngredientsChange(e.target.value)}
              className="w-full bg-slate-950 border border-slate-800 rounded-xl p-3 text-white text-xs focus:outline-none focus:border-amber-500"
            />
          </div>
        </div>

        {/* RIGHT COLUMN: OVERSIZED EXPIRATION DATE & SYSTEM TIMESTAMPS */}
        <div className="bg-slate-900 border border-slate-800 rounded-3xl p-6 text-white space-y-4 shadow-xl">
          <div className="flex items-center space-x-2 border-b border-slate-800 pb-3">
            <Clock className="w-5 h-5 text-rose-400" />
            <h3 className="font-extrabold text-base">Oversized Health Code Timestamps</h3>
          </div>

          <div className="p-4 bg-slate-950 border border-rose-500/30 rounded-2xl space-y-3">
            <div>
              <label className="text-[10px] font-bold text-slate-400 uppercase block mb-1">Prep Date (System Captured)</label>
              <input
                type="date"
                value={prepDate}
                onChange={(e) => handlePrepDateChange(e.target.value)}
                className="w-full bg-slate-900 border border-slate-800 rounded-xl px-3 py-2 text-white text-xs font-mono focus:outline-none focus:border-amber-500 cursor-pointer"
              />
            </div>

            <div>
              <label className="text-[10px] font-bold text-rose-400 uppercase block mb-1">Use By / Expiration Date (Large Type)</label>
              <input
                type="date"
                value={expirationDate}
                onChange={(e) => handleExpirationDateChange(e.target.value)}
                className="w-full bg-slate-900 border border-rose-500/50 rounded-xl px-3 py-2 text-rose-300 text-sm font-mono font-black focus:outline-none focus:border-rose-400 cursor-pointer"
              />
            </div>
          </div>
        </div>

      </div>

      {/* ========================================================================= */}
      {/* 4. ACTIONS & BREVO EMAIL DISPATCH BAR                                     */}
      {/* ========================================================================= */}
      <div className="bg-slate-900 border border-slate-800 rounded-3xl p-5 shadow-2xl flex flex-wrap items-center justify-between gap-3 text-white">
        <div className="flex flex-wrap items-center gap-2">
          {/* Instant Save (Flushes Debounce) */}
          <button
            type="button"
            onClick={handleManualSave}
            className="px-5 py-3 bg-amber-500 hover:bg-amber-400 text-slate-950 font-black rounded-2xl transition cursor-pointer flex items-center space-x-2 shadow-lg hover:scale-102"
          >
            <Save className="w-4 h-4" />
            <span>Save Label Template to Firestore</span>
          </button>

          {/* Super Crisp Print (1-Click) */}
          <button
            type="button"
            onClick={async () => {
              try {
                const { kitchenLabelPrintService } = await import('../../services/kitchenLabelPrintService');
                await kitchenLabelPrintService.printLabels({
                  id: 'canvas_print',
                  ownerId: '',
                  truckId: truck.id,
                  truckName: truck.name,
                  labelTitle: foodName || 'Kitchen Label',
                  labelStyle: presetType === 'catering_tray' ? 'catering_tray' : presetType === 'cup_tamper_seal' ? 'cup_seal' : presetType === 'promo_qr' ? 'promo_qr' : 'food_prep',
                  averyTemplateId: 'sheet_5160',
                  itemName: foodName || 'Food Item',
                  preparedBy: employeeInitials,
                  shelfLifeHours: 48,
                  prepDateTime: prepDate,
                  useByDateTime: expirationDate,
                  storageTemp: tempLog,
                  allergens,
                  createdAt: new Date().toISOString(),
                  updatedAt: new Date().toISOString()
                }, truck, {
                  showCutLines: true,
                  qrTargetUrl
                });
              } catch (e) {
                window.print();
              }
            }}
            className="px-4 py-3 bg-emerald-600 hover:bg-emerald-500 text-white font-black rounded-2xl transition cursor-pointer flex items-center space-x-2 text-xs shadow-md"
          >
            <Printer className="w-4 h-4 text-emerald-200" />
            <span>Super Crisp Print (1-Click)</span>
          </button>

          {/* Download Vector PDF */}
          <button
            type="button"
            onClick={handleExportVectorPdf}
            className="px-4 py-3 bg-slate-800 hover:bg-slate-700 text-amber-400 border border-slate-700 font-black rounded-2xl transition cursor-pointer flex items-center space-x-2 text-xs shadow-md"
          >
            <Download className="w-4 h-4" />
            <span>Download Vector PDF</span>
          </button>

          {/* Master Brevo Email Dispatch Trigger */}
          <button
            type="button"
            onClick={() => setShowEmailModal(true)}
            className="px-4 py-3 bg-indigo-600 hover:bg-indigo-500 text-white font-black rounded-2xl transition cursor-pointer flex items-center space-x-2 text-xs shadow-md"
          >
            <Mail className="w-4 h-4 text-indigo-200" />
            <span>Dispatch via Master Brevo Email</span>
          </button>
        </div>
      </div>

      {/* BREVO EMAIL DISPATCH MODAL */}
      {showEmailModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-xs p-4 animate-in fade-in duration-150">
          <div className="bg-slate-900 border border-slate-800 rounded-3xl max-w-md w-full p-6 text-white space-y-4 shadow-2xl">
            <div className="flex items-center justify-between border-b border-slate-800 pb-3">
              <div className="flex items-center space-x-2">
                <Mail className="w-5 h-5 text-indigo-400" />
                <h3 className="font-extrabold text-base">Brevo Master Email Dispatch</h3>
              </div>
              <button
                type="button"
                onClick={() => setShowEmailModal(false)}
                className="text-slate-400 hover:text-white p-1 cursor-pointer"
              >
                ✕
              </button>
            </div>

            <p className="text-xs text-slate-300 leading-relaxed">
              Dispatch this compliance label directly through our centralized Brevo transactional email configuration.
            </p>

            <div className="space-y-1.5">
              <label className="text-xs font-bold text-slate-400 uppercase block">Recipient Email Address</label>
              <input
                type="email"
                value={recipientEmail}
                onChange={(e) => setRecipientEmail(e.target.value)}
                placeholder="staff@foodtruck.com"
                className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-white text-xs focus:outline-none focus:border-amber-500"
              />
            </div>

            <div className="pt-2 flex justify-end space-x-2">
              <button
                type="button"
                onClick={() => setShowEmailModal(false)}
                className="px-4 py-2 bg-slate-800 hover:bg-slate-700 text-white text-xs font-bold rounded-xl cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleSendEmailDispatch}
                disabled={sendingEmail}
                className="px-5 py-2 bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-black rounded-xl cursor-pointer disabled:opacity-50"
              >
                {sendingEmail ? 'Sending via Brevo...' : 'Send Label Email'}
              </button>
            </div>
          </div>
        </div>
      )}

    </div>
  );
};
