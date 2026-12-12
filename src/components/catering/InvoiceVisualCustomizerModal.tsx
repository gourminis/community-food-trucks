import React, { useState, useEffect, useRef } from 'react';
import { 
  Palette, 
  X, 
  Save, 
  Printer, 
  Sparkles, 
  Check, 
  Upload, 
  Image as ImageIcon, 
  ShieldCheck, 
  FileText, 
  DollarSign, 
  Clock, 
  Award,
  Layers,
  Settings,
  Eye,
  Code,
  Copy,
  Download,
  RotateCcw,
  ZoomIn,
  ZoomOut,
  Maximize2,
  Trash2,
  AlertCircle,
  HelpCircle,
  QrCode,
  CheckCircle2,
  Sliders,
  Type,
  CreditCard,
  Building2,
  Phone,
  Mail,
  Globe
} from 'lucide-react';
import { InvoiceCustomizerConfig, CateringInvoice } from '../../types';
import { cateringService } from '../../services/cateringService';
import { pdfInvoiceGenerator } from '../../services/pdfInvoiceGenerator';
import { truckService } from '../../services/truckService';
import { getTruckLogoImage } from '../../utils/defaultImages';

interface InvoiceVisualCustomizerModalProps {
  isOpen: boolean;
  onClose: () => void;
  truckId: string;
  truckName: string;
  sampleInvoice?: CateringInvoice | null;
  onSaved?: (newConfig: InvoiceCustomizerConfig) => void;
}

const PRESET_COLOR_PALETTES = [
  { name: 'Navy & Amber Gold (Bellevue Tech)', primary: '#0F172A', accent: '#F59E0B', bg: '#FFFFFF' },
  { name: 'Seattle Emerald & Ochre (Northwest)', primary: '#064E3B', accent: '#D97706', bg: '#FDFBF7' },
  { name: 'Midnight Charcoal & Crimson', primary: '#18181B', accent: '#DC2626', bg: '#FFFFFF' },
  { name: 'Pacific Indigo & Royal Blue', primary: '#1E1B4B', accent: '#4F46E5', bg: '#F8FAFC' },
  { name: 'Warm Artisan Espresso & Caramel', primary: '#292524', accent: '#CA8A04', bg: '#FAF8F5' },
  { name: 'Terracotta Sunset & Sunburst', primary: '#7C2D12', accent: '#EA580C', bg: '#FFFBF5' },
  { name: 'Nordic Slate & Minimal Monochrome', primary: '#09090B', accent: '#71717A', bg: '#FFFFFF' }
];

const SAMPLE_CORPORATE_INVOICE: CateringInvoice = {
  id: 'sample-inv-corp',
  invoiceNumber: 'INV-2026-8821',
  requestId: 'req-sample-corp',
  bidId: 'bid-sample-corp',
  truckId: 'truck-1',
  truckName: 'El Camión Street Tacos',
  clientName: 'Sarah Jenkins (Microsoft Corp)',
  clientEmail: 'sjenkins@microsoft.example.com',
  clientPhone: '(425) 555-0192',
  eventAddress: '15010 NE 36th St, Building 92, Redmond, WA',
  eventDate: '2026-05-15',
  headcount: 120,
  lineItems: [
    { title: 'Signature Street Taco Buffet (Carnitas, Asada, Citrus Pollo)', price: 1920, category: 'entree', description: 'Fresh corn tortillas, chopped cilantro, diced sweet onions, lime wedges, artisan salsa bar.' },
    { title: 'Charro Beans & Fire-Roasted Street Corn Esquites', price: 480, category: 'side', description: 'Warm pinto beans with bacon, cotija cheese, cilantro lime crema.' },
    { title: 'Artisanal Hibiscus Jamaica & Cinnamon Horchata Bar', price: 240, category: 'drink', description: 'Chilled natural refreshments served in compostable cups.' },
    { title: 'Dedicated Dual-Window Expediting & Service Station', price: 150, category: 'service', description: 'Guaranteed 90 guests / hour throughput with dedicated staging crew.' }
  ],
  subtotalAmount: 2790,
  taxRatePct: 10.1,
  taxAmount: 281.79,
  totalAmount: 3071.79,
  depositDueAmount: 767.95,
  depositDueDate: '2026-05-01',
  balanceDueAmount: 2303.84,
  balanceDueDate: '2026-05-15',
  status: 'ISSUED',
  paymentTermsNotes: 'Bellevue Food Truck Collective catering terms. 25% non-refundable deposit reserves the date and truck staging.',
  createdAt: new Date().toISOString(),
  updatedAt: new Date().toISOString(),
};

const SAMPLE_WEDDING_INVOICE: CateringInvoice = {
  id: 'sample-inv-wedding',
  invoiceNumber: 'INV-2026-9042',
  requestId: 'req-sample-wedding',
  bidId: 'bid-sample-wedding',
  truckId: 'truck-1',
  truckName: 'El Camión Street Tacos',
  clientName: 'Marcus & Jessica Vance',
  clientEmail: 'jessicavance.weddings@example.com',
  clientPhone: '(206) 555-8841',
  eventAddress: 'Bellevue Botanical Garden, 12300 Main St, Bellevue, WA',
  eventDate: '2026-07-18',
  headcount: 175,
  lineItems: [
    { title: 'Grand Baja Seafood & Prime Carne Asada Tacos', price: 3500, category: 'entree', description: 'Beer-battered rockfish, flame-grilled flank steak, pickled red cabbage, avocado lime drizzle.' },
    { title: 'Loaded Chips, Guacamole & Trio of Salsas Bar', price: 700, category: 'side', description: 'Freshly smashed Hass avocados, house-made tortilla chips, roasted habanero.' },
    { title: 'Midnight Cinnamon Churros with Dulce de Leche', price: 525, category: 'dessert', description: 'Warm fried pastry dusted with Mexican cinnamon sugar and warm caramel dip.' },
    { title: 'Full-Service Tray Pass & Onsite Cleanup Haul-Away', price: 350, category: 'service', description: 'Two dedicated service staff and complete compostable waste management.' }
  ],
  subtotalAmount: 5075,
  taxRatePct: 10.1,
  taxAmount: 512.58,
  totalAmount: 5587.58,
  depositDueAmount: 1396.90,
  depositDueDate: '2026-06-18',
  balanceDueAmount: 4190.68,
  balanceDueDate: '2026-07-18',
  status: 'ISSUED',
  paymentTermsNotes: 'Custom wedding catering agreement. 25% date-hold deposit with final balance payable on event date.',
  createdAt: new Date().toISOString(),
  updatedAt: new Date().toISOString(),
};

export const InvoiceVisualCustomizerModal: React.FC<InvoiceVisualCustomizerModalProps> = ({
  isOpen,
  onClose,
  truckId,
  truckName,
  sampleInvoice,
  onSaved
}) => {
  const [config, setConfig] = useState<InvoiceCustomizerConfig>(() => ({
    ...cateringService.getDefaultInvoiceConfig(truckId),
    theme: {
      ...cateringService.getDefaultInvoiceConfig(truckId).theme,
      backgroundColor: '#FFFFFF',
      headerStyle: 'modern_split',
      showWatermark: false,
      watermarkText: 'OFFICIAL ESTIMATE'
    },
    branding: {
      ...cateringService.getDefaultInvoiceConfig(truckId).branding,
      logoPosition: 'LEFT',
      logoHeight: 64,
      logoShape: 'rounded',
      website: 'www.bellevuefoodtrucks.org',
      jurisdictionNote: 'King County Public Health & Bellevue Fire Dept. Permitted'
    },
    layout: {
      ...cateringService.getDefaultInvoiceConfig(truckId).layout,
      tableHeaderStyle: 'filled',
      showQrPaymentBadge: true,
      qrPaymentNote: 'Scan to pay invoice deposit securely via credit card or ACH'
    }
  }));

  const [loading, setLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);
  const [saveToast, setSaveToast] = useState(false);
  const [activeTab, setActiveTab] = useState<'branding' | 'colors' | 'layout' | 'terms' | 'json'>('branding');
  const [zoomLevel, setZoomLevel] = useState<number>(100);
  const [selectedSample, setSelectedSample] = useState<'corporate' | 'wedding'>('corporate');
  const [copiedJson, setCopiedJson] = useState(false);
  const [jsonInput, setJsonInput] = useState('');
  const [jsonError, setJsonError] = useState<string | null>(null);
  const [jsonSuccess, setJsonSuccess] = useState<string | null>(null);
  const [testPdfStatus, setTestPdfStatus] = useState<{ message: string; type: 'info' | 'success' | 'error' } | null>(null);
  const [truckProfileLogo, setTruckProfileLogo] = useState<string | null>(null);
  const [confirmReset, setConfirmReset] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const previewCanvasRef = useRef<HTMLDivElement>(null);

  // Load existing config on mount
  useEffect(() => {
    if (!isOpen) return;
    const fetchConfig = async () => {
      setLoading(true);
      try {
        const saved = await cateringService.getInvoiceTemplateConfig(truckId);
        let profileLogo = '';
        try {
          const truckData = await truckService.getTruckById(truckId);
          profileLogo = truckData ? getTruckLogoImage(truckData) : '';
          setTruckProfileLogo(profileLogo);
        } catch (e) {
          console.warn('Could not load truck profile logo:', e);
        }

        const effectiveLogoUrl = saved.branding?.logoUrl || profileLogo;

        setConfig(prev => ({
          ...prev,
          ...saved,
          theme: {
            ...prev.theme,
            ...saved.theme,
            backgroundColor: saved.theme.backgroundColor || '#FFFFFF',
            headerStyle: saved.theme.headerStyle || 'modern_split'
          },
          branding: {
            ...prev.branding,
            ...saved.branding,
            logoUrl: effectiveLogoUrl,
            showLogo: saved.branding?.showLogo ?? true,
            logoPosition: saved.branding?.logoPosition || 'LEFT',
            logoHeight: saved.branding?.logoHeight || 64,
            logoShape: saved.branding?.logoShape || 'rounded'
          },
          layout: {
            ...prev.layout,
            ...saved.layout,
            tableHeaderStyle: saved.layout.tableHeaderStyle || 'filled',
            showQrPaymentBadge: saved.layout.showQrPaymentBadge ?? true
          }
        }));
      } catch (err) {
        console.error('Failed to load invoice template config:', err);
      } finally {
        setLoading(false);
      }
    };
    fetchConfig();
  }, [isOpen, truckId]);

  // Keep JSON string synchronized when viewing JSON tab
  useEffect(() => {
    setJsonInput(JSON.stringify(config, null, 2));
  }, [config]);

  // Handle ESC key to dismiss modal
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && isOpen) {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const baseSampleInvoice: CateringInvoice = sampleInvoice || (selectedSample === 'corporate' ? SAMPLE_CORPORATE_INVOICE : SAMPLE_WEDDING_INVOICE);
  const currentPreviewInvoice: CateringInvoice = {
    ...baseSampleInvoice,
    truckName: truckName || baseSampleInvoice.truckName || 'Food Truck Catering',
    truckId: truckId || baseSampleInvoice.truckId || 'truck-1',
  };

  // Handle Logo Upload via FileReader -> Base64
  const handleLogoUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (!file.type.startsWith('image/')) {
      alert('Please upload an image file (PNG, JPG, or SVG).');
      return;
    }

    if (file.size > 2 * 1024 * 1024) {
      alert('Logo image is too large. Please select an image under 2MB.');
      return;
    }

    const reader = new FileReader();
    reader.onload = (event) => {
      const base64 = event.target?.result as string;
      setConfig(prev => ({
        ...prev,
        branding: {
          ...prev.branding,
          showLogo: true,
          logoUrl: base64
        }
      }));
    };
    reader.readAsDataURL(file);
  };

  const handleRemoveLogo = () => {
    setConfig(prev => ({
      ...prev,
      branding: {
        ...prev.branding,
        logoUrl: ''
      }
    }));
    if (fileInputRef.current) {
      fileInputRef.current.value = '';
    }
  };

  const handleSaveConfig = async () => {
    setIsSaving(true);
    try {
      const saved = await cateringService.saveInvoiceTemplateConfig(config);
      setSaveToast(true);
      setTimeout(() => setSaveToast(false), 2500);
      onSaved?.(saved);
    } catch (err) {
      console.error('Failed to save config:', err);
      alert('Failed to save invoice customizer settings.');
    } finally {
      setIsSaving(false);
    }
  };

  const handleCopyJson = () => {
    const jsonStr = JSON.stringify(config, null, 2);
    navigator.clipboard.writeText(jsonStr);
    setCopiedJson(true);
    setTimeout(() => setCopiedJson(false), 2000);
  };

  const handleDownloadJson = () => {
    const jsonStr = JSON.stringify(config, null, 2);
    const blob = new Blob([jsonStr], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `invoice-style-config-${truckId || 'truck'}.json`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  const handleDownloadPdf = async () => {
    try {
      await pdfInvoiceGenerator.downloadPDF(currentPreviewInvoice, config, previewCanvasRef.current);
    } catch (err) {
      console.error('Error generating PDF:', err);
    }
  };

  const handleTestPdfGeneration = async () => {
    setTestPdfStatus({ message: 'Sending static HTML string payload to generation engine...', type: 'info' });
    try {
      const res = await pdfInvoiceGenerator.downloadTestHtmlPDF();
      if (res.success) {
        setTestPdfStatus({
          message: `✅ Test PDF Generated (${res.mode}): Static HTML rendered & exported smoothly. CSS/Export pipeline verified!`,
          type: 'success'
        });
      } else {
        setTestPdfStatus({
          message: `❌ Generation Engine Error: ${res.message}`,
          type: 'error'
        });
      }
    } catch (err: any) {
      setTestPdfStatus({
        message: `❌ Test Failed: ${err?.message || 'Error executing test PDF engine download.'}`,
        type: 'error'
      });
    }
    setTimeout(() => setTestPdfStatus(null), 6000);
  };

  const handleApplyJson = () => {
    setJsonError(null);
    setJsonSuccess(null);
    try {
      const parsed = JSON.parse(jsonInput);
      if (!parsed.theme || !parsed.branding || !parsed.layout || !parsed.paymentTerms) {
        throw new Error('Invalid schema: Missing required top-level keys (theme, branding, layout, paymentTerms).');
      }
      setConfig({
        ...parsed,
        truckId: truckId || parsed.truckId || 'truck-1',
        updatedAt: new Date().toISOString()
      });
      setJsonSuccess('JSON configuration successfully applied to canvas!');
      setTimeout(() => setJsonSuccess(null), 3000);
    } catch (err: any) {
      setJsonError(err.message || 'Malformed JSON string.');
    }
  };

  const handleResetDefaults = () => {
    if (!confirmReset) {
      setConfirmReset(true);
      setTimeout(() => setConfirmReset(false), 4000);
      return;
    }
    setConfig({
      ...cateringService.getDefaultInvoiceConfig(truckId),
      theme: {
        ...cateringService.getDefaultInvoiceConfig(truckId).theme,
        backgroundColor: '#FFFFFF',
        headerStyle: 'modern_split'
      },
      branding: {
        ...cateringService.getDefaultInvoiceConfig(truckId).branding,
        logoPosition: 'LEFT',
        logoHeight: 64,
        logoShape: 'rounded'
      },
      layout: {
        ...cateringService.getDefaultInvoiceConfig(truckId).layout,
        tableHeaderStyle: 'filled',
        showQrPaymentBadge: true
      }
    });
    setConfirmReset(false);
    setJsonSuccess('Template reset to factory defaults.');
    setTimeout(() => setJsonSuccess(null), 3000);
  };

  const handlePrint = () => {
    try {
      pdfInvoiceGenerator.printDocument(currentPreviewInvoice, config, previewCanvasRef.current);
    } catch (err) {
      console.error('Failed to trigger print:', err);
      window.print();
    }
  };

  return (
    <div 
      className="fixed inset-0 z-50 flex items-center justify-center p-2 sm:p-4 bg-slate-950/85 backdrop-blur-md animate-in fade-in duration-200"
      onClick={onClose}
    >
      <div 
        className="bg-neutral-900 rounded-3xl max-w-7xl w-full h-[95vh] shadow-2xl border border-neutral-800 flex flex-col overflow-hidden text-neutral-100"
        onClick={e => e.stopPropagation()}
      >
        
        {/* Top Studio Control Bar */}
        <div className="sticky top-0 z-20 bg-neutral-950 px-5 py-3.5 border-b border-neutral-800 flex flex-wrap items-center justify-between gap-3 shrink-0 shadow-md">
          <div className="flex items-center gap-3">
            <div className="p-2.5 bg-amber-400 text-neutral-950 rounded-2xl shadow-sm">
              <Palette className="w-5 h-5" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <span className="text-[10px] font-black uppercase px-2 py-0.5 rounded-full bg-amber-400 text-neutral-950">
                  Visual Canvas Engine
                </span>
                <span className="text-xs text-neutral-400">Client Invoice Styler & JSON Generator</span>
              </div>
              <h2 className="text-base font-black text-white mt-0.5">
                {truckName || 'Food Truck'} • Invoice Customizer
              </h2>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {/* Sample Selector */}
            <div className="hidden sm:flex items-center bg-neutral-900 border border-neutral-800 rounded-xl p-0.5 text-xs">
              <button
                type="button"
                onClick={() => setSelectedSample('corporate')}
                className={`px-2.5 py-1 rounded-lg font-bold transition-all ${
                  selectedSample === 'corporate' ? 'bg-neutral-800 text-amber-400 shadow-xs' : 'text-neutral-400 hover:text-white'
                }`}
              >
                Corporate Sample
              </button>
              <button
                type="button"
                onClick={() => setSelectedSample('wedding')}
                className={`px-2.5 py-1 rounded-lg font-bold transition-all ${
                  selectedSample === 'wedding' ? 'bg-neutral-800 text-amber-400 shadow-xs' : 'text-neutral-400 hover:text-white'
                }`}
              >
                Wedding Sample
              </button>
            </div>

            {/* Test PDF Generation (Diagnostic HTML String Payload) */}
            <button
              onClick={handleTestPdfGeneration}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-orange-600 hover:bg-orange-500 text-white rounded-xl text-xs font-bold shadow-xs transition-colors border border-orange-500/30"
              title="Send a basic static HTML string payload to the PDF generation engine to determine if the issue lies with complex CSS layout rendering or the network buffering of file exports"
            >
              <FileText className="w-4 h-4 text-orange-200" />
              <span className="hidden sm:inline">Test PDF Generation</span>
            </button>

            {/* Download PDF Test */}
            <button
              onClick={handleDownloadPdf}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-emerald-700 hover:bg-emerald-600 text-white rounded-xl text-xs font-bold shadow-xs transition-colors"
              title="Download sample invoice as branded vector PDF"
            >
              <Download className="w-4 h-4 text-emerald-200" />
              <span className="hidden md:inline">Download Sample PDF</span>
            </button>

            {/* Print Test */}
            <button
              onClick={handlePrint}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-neutral-900 hover:bg-neutral-800 text-neutral-200 rounded-xl text-xs font-bold border border-neutral-700 transition-colors"
            >
              <Printer className="w-4 h-4 text-neutral-400" />
              <span className="hidden md:inline">Print / Preview</span>
            </button>

            {/* Save Preset Button */}
            <button
              onClick={handleSaveConfig}
              disabled={isSaving}
              className="inline-flex items-center gap-1.5 px-5 py-2 bg-amber-400 hover:bg-amber-300 text-neutral-950 rounded-xl text-xs font-black shadow-md transition-all active:scale-95 disabled:opacity-50"
            >
              {saveToast ? (
                <>
                  <Check className="w-4 h-4 text-emerald-950" />
                  <span>Preset Saved!</span>
                </>
              ) : isSaving ? (
                <span>Saving...</span>
              ) : (
                <>
                  <Save className="w-4 h-4" />
                  <span>Save Branding Preset</span>
                </>
              )}
            </button>

            {/* Close */}
            <button
              onClick={onClose}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-neutral-800 hover:bg-red-600 text-neutral-200 hover:text-white rounded-xl text-xs font-extrabold border border-neutral-700 transition-all ml-1 active:scale-95 shadow-xs"
              title="Close customizer window (Esc)"
              aria-label="Close customizer"
            >
              <X className="w-4 h-4" />
              <span>Close</span>
            </button>
          </div>
        </div>

        {/* Diagnostic Status Feedback Banner */}
        {testPdfStatus && (
          <div className={`px-6 py-2.5 text-xs font-bold flex items-center justify-between shrink-0 transition-all ${
            testPdfStatus.type === 'success'
              ? 'bg-emerald-950 text-emerald-200 border-b border-emerald-700'
              : testPdfStatus.type === 'error'
              ? 'bg-rose-950 text-rose-200 border-b border-rose-700'
              : 'bg-amber-950 text-amber-200 border-b border-amber-700 animate-pulse'
          }`}>
            <div className="flex items-center gap-2">
              <span className="font-mono uppercase text-[10px] px-2 py-0.5 rounded bg-black/40 border border-white/10">
                PDF Diagnostic Engine
              </span>
              <span>{testPdfStatus.message}</span>
            </div>
            <button onClick={() => setTestPdfStatus(null)} className="text-white/70 hover:text-white p-1">
              <X className="w-4 h-4" />
            </button>
          </div>
        )}

        {/* Studio Workspace: Left Controls Sidebar (38%) + Right Visual Canvas (62%) */}
        <div className="flex-1 flex flex-col lg:flex-row overflow-hidden">
          
          {/* LEFT: Controls Panel */}
          <div className="w-full lg:w-[420px] xl:w-[460px] border-r border-neutral-800 bg-neutral-900 flex flex-col shrink-0 overflow-hidden">
            
            {/* Tab Navigation */}
            <div className="flex border-b border-neutral-800 bg-neutral-950/80 p-1.5 text-xs font-bold overflow-x-auto gap-1">
              <button
                onClick={() => setActiveTab('branding')}
                className={`flex items-center gap-1.5 px-3 py-2 rounded-xl transition-all whitespace-nowrap ${
                  activeTab === 'branding' ? 'bg-neutral-800 text-amber-400 shadow-xs' : 'text-neutral-400 hover:text-white hover:bg-neutral-900'
                }`}
              >
                <ImageIcon className="w-3.5 h-3.5" />
                <span>Logo & Identity</span>
              </button>
              <button
                onClick={() => setActiveTab('colors')}
                className={`flex items-center gap-1.5 px-3 py-2 rounded-xl transition-all whitespace-nowrap ${
                  activeTab === 'colors' ? 'bg-neutral-800 text-amber-400 shadow-xs' : 'text-neutral-400 hover:text-white hover:bg-neutral-900'
                }`}
              >
                <Palette className="w-3.5 h-3.5" />
                <span>Colors & Style</span>
              </button>
              <button
                onClick={() => setActiveTab('layout')}
                className={`flex items-center gap-1.5 px-3 py-2 rounded-xl transition-all whitespace-nowrap ${
                  activeTab === 'layout' ? 'bg-neutral-800 text-amber-400 shadow-xs' : 'text-neutral-400 hover:text-white hover:bg-neutral-900'
                }`}
              >
                <Layers className="w-3.5 h-3.5" />
                <span>Layout & Table</span>
              </button>
              <button
                onClick={() => setActiveTab('terms')}
                className={`flex items-center gap-1.5 px-3 py-2 rounded-xl transition-all whitespace-nowrap ${
                  activeTab === 'terms' ? 'bg-neutral-800 text-amber-400 shadow-xs' : 'text-neutral-400 hover:text-white hover:bg-neutral-900'
                }`}
              >
                <CreditCard className="w-3.5 h-3.5" />
                <span>Terms & Deposit</span>
              </button>
              <button
                onClick={() => setActiveTab('json')}
                className={`flex items-center gap-1.5 px-3 py-2 rounded-xl transition-all whitespace-nowrap ${
                  activeTab === 'json' ? 'bg-amber-400 text-neutral-950 font-black shadow-xs' : 'text-amber-400/80 hover:text-amber-300 hover:bg-neutral-900'
                }`}
              >
                <Code className="w-3.5 h-3.5" />
                <span>JSON Config</span>
              </button>
            </div>

            {/* Scrollable Configuration Controls */}
            <div className="p-5 space-y-6 overflow-y-auto flex-1 text-xs">
              
              {/* TAB 1: LOGO & BRAND IDENTITY */}
              {activeTab === 'branding' && (
                <div className="space-y-5">
                  <div>
                    <div className="flex items-center justify-between mb-2">
                      <label className="text-[11px] font-black uppercase tracking-wider text-neutral-300">
                        Truck Brand Logo Upload
                      </label>
                      {config.branding.logoUrl && (
                        <button
                          type="button"
                          onClick={handleRemoveLogo}
                          className="text-[10px] text-rose-400 hover:text-rose-300 flex items-center gap-1 font-bold"
                        >
                          <Trash2 className="w-3 h-3" />
                          <span>Remove Logo</span>
                        </button>
                      )}
                    </div>

                    {/* Logo Dropzone & Preview */}
                    <div 
                      onClick={() => fileInputRef.current?.click()}
                      className="border-2 border-dashed border-neutral-700 hover:border-amber-400/80 bg-neutral-950/60 rounded-2xl p-4 text-center cursor-pointer transition-all group relative overflow-hidden"
                    >
                      <input
                        ref={fileInputRef}
                        type="file"
                        accept="image/png, image/jpeg, image/webp, image/svg+xml"
                        onChange={handleLogoUpload}
                        className="hidden"
                      />

                      {config.branding.logoUrl ? (
                        <div className="flex items-center justify-center gap-4 py-1">
                          <img
                            src={config.branding.logoUrl}
                            alt="Brand Logo Preview"
                            className={`max-h-16 max-w-[140px] object-contain ${
                              config.branding.logoShape === 'circle'
                                ? 'rounded-full'
                                : config.branding.logoShape === 'badge'
                                ? 'p-1.5 bg-white rounded-xl shadow-xs'
                                : 'rounded-lg'
                            }`}
                          />
                          <div className="text-left">
                            <p className="font-bold text-neutral-200">Custom Logo Loaded</p>
                            <p className="text-[10px] text-neutral-500">Click to change or replace file</p>
                          </div>
                        </div>
                      ) : (
                        <div className="py-2 space-y-2">
                          <div className="w-10 h-10 bg-neutral-800 text-amber-400 rounded-full flex items-center justify-center mx-auto group-hover:scale-110 transition-transform">
                            <Upload className="w-5 h-5" />
                          </div>
                          <div>
                            <p className="font-bold text-neutral-200">Upload Food Truck Logo</p>
                            <p className="text-[10px] text-neutral-500 mt-0.5">
                              PNG, SVG, or JPG (max 2MB, transparent recommended)
                            </p>
                          </div>
                        </div>
                      )}
                    </div>

                    {truckProfileLogo && config.branding.logoUrl !== truckProfileLogo && (
                      <div className="mt-2 flex justify-end">
                        <button
                          type="button"
                          onClick={() => {
                            setConfig(prev => ({
                              ...prev,
                              branding: {
                                ...prev.branding,
                                logoUrl: truckProfileLogo,
                                showLogo: true
                              }
                            }));
                          }}
                          className="text-[11px] text-amber-400 hover:text-amber-300 font-bold flex items-center gap-1.5 cursor-pointer bg-neutral-900 hover:bg-neutral-800 border border-neutral-700 px-3 py-1.5 rounded-xl transition-all shadow-2xs"
                        >
                          <RotateCcw className="w-3.5 h-3.5" />
                          <span>Reset to Truck Profile Logo</span>
                        </button>
                      </div>
                    )}
                  </div>

                  {/* Logo Options */}
                  {config.branding.logoUrl && (
                    <div className="grid grid-cols-2 gap-3 p-3.5 bg-neutral-950/60 rounded-2xl border border-neutral-800">
                      <div>
                        <label className="block text-[10px] font-bold uppercase text-neutral-400 mb-1.5">
                          Logo Position
                        </label>
                        <select
                          value={config.branding.logoPosition}
                          onChange={(e) => setConfig({
                            ...config,
                            branding: { ...config.branding, logoPosition: e.target.value as any }
                          })}
                          className="w-full p-2 bg-neutral-900 border border-neutral-700 rounded-xl font-bold text-white text-xs focus:ring-1 focus:ring-amber-400 focus:outline-none"
                        >
                          <option value="LEFT">Header Left</option>
                          <option value="RIGHT">Header Right</option>
                          <option value="CENTER">Centered</option>
                          <option value="BANNER">Top Banner</option>
                        </select>
                      </div>

                      <div>
                        <label className="block text-[10px] font-bold uppercase text-neutral-400 mb-1.5">
                          Logo Frame Style
                        </label>
                        <select
                          value={config.branding.logoShape || 'rounded'}
                          onChange={(e) => setConfig({
                            ...config,
                            branding: { ...config.branding, logoShape: e.target.value as any }
                          })}
                          className="w-full p-2 bg-neutral-900 border border-neutral-700 rounded-xl font-bold text-white text-xs focus:ring-1 focus:ring-amber-400 focus:outline-none"
                        >
                          <option value="rounded">Rounded Border</option>
                          <option value="badge">White Padded Badge</option>
                          <option value="circle">Circular Emblem</option>
                          <option value="square">Clean Square</option>
                        </select>
                      </div>

                      <div className="col-span-2">
                        <div className="flex justify-between text-[10px] font-bold text-neutral-400 mb-1">
                          <span>Logo Display Height</span>
                          <span className="text-amber-400">{config.branding.logoHeight || 64}px</span>
                        </div>
                        <input
                          type="range"
                          min="40"
                          max="110"
                          value={config.branding.logoHeight || 64}
                          onChange={(e) => setConfig({
                            ...config,
                            branding: { ...config.branding, logoHeight: Number(e.target.value) }
                          })}
                          className="w-full accent-amber-400"
                        />
                      </div>
                    </div>
                  )}

                  {/* Permit & Verification Badge Toggle */}
                  <label className="flex items-center gap-3 bg-neutral-950/60 p-3.5 rounded-2xl border border-neutral-800 cursor-pointer hover:border-neutral-700 transition-colors">
                    <input
                      type="checkbox"
                      checked={config.branding.displayCollectiveBadge}
                      onChange={(e) => setConfig({
                        ...config,
                        branding: { ...config.branding, displayCollectiveBadge: e.target.checked }
                      })}
                      className="rounded text-amber-500 focus:ring-amber-400 h-4 w-4 bg-neutral-800 border-neutral-700"
                    />
                    <div>
                      <span className="font-bold text-neutral-200 block flex items-center gap-1.5">
                        <ShieldCheck className="w-3.5 h-3.5 text-emerald-400" />
                        <span>Display Permit Verification Badge</span>
                      </span>
                      <span className="text-[10px] text-neutral-400">
                        Shows Health & Fire permit compliance seal
                      </span>
                    </div>
                  </label>

                  {/* Business Details & Tagline */}
                  <div className="space-y-3 pt-2 border-t border-neutral-800">
                    <div>
                      <label className="block text-[10px] font-black uppercase text-neutral-400 mb-1">
                        Contractor Tagline / Specialization
                      </label>
                      <input
                        type="text"
                        value={config.branding.tagline || ''}
                        onChange={(e) => setConfig({
                          ...config,
                          branding: { ...config.branding, tagline: e.target.value }
                        })}
                        placeholder="e.g. Authentic Wood-Fired Catering & Mobile Kitchen"
                        className="w-full p-2.5 bg-neutral-950 border border-neutral-700 rounded-xl text-white text-xs placeholder:text-neutral-600 focus:ring-1 focus:ring-amber-400 focus:outline-none"
                      />
                    </div>

                    <div className="grid grid-cols-2 gap-3">
                      <div>
                        <label className="block text-[10px] font-black uppercase text-neutral-400 mb-1">
                          Direct Phone
                        </label>
                        <input
                          type="text"
                          value={config.branding.contactPhone || ''}
                          onChange={(e) => setConfig({
                            ...config,
                            branding: { ...config.branding, contactPhone: e.target.value }
                          })}
                          placeholder="(425) 555-0198"
                          className="w-full p-2.5 bg-neutral-950 border border-neutral-700 rounded-xl text-white text-xs placeholder:text-neutral-600 focus:ring-1 focus:ring-amber-400 focus:outline-none"
                        />
                      </div>

                      <div>
                        <label className="block text-[10px] font-black uppercase text-neutral-400 mb-1">
                          Direct Email
                        </label>
                        <input
                          type="text"
                          value={config.branding.contactEmail || ''}
                          onChange={(e) => setConfig({
                            ...config,
                            branding: { ...config.branding, contactEmail: e.target.value }
                          })}
                          placeholder="catering@foodtruck.com"
                          className="w-full p-2.5 bg-neutral-950 border border-neutral-700 rounded-xl text-white text-xs placeholder:text-neutral-600 focus:ring-1 focus:ring-amber-400 focus:outline-none"
                        />
                      </div>
                    </div>

                    <div>
                      <label className="block text-[10px] font-black uppercase text-neutral-400 mb-1">
                        Website / Digital Portfolio
                      </label>
                      <input
                        type="text"
                        value={config.branding.website || ''}
                        onChange={(e) => setConfig({
                          ...config,
                          branding: { ...config.branding, website: e.target.value }
                        })}
                        placeholder="www.elcamiontacos.com"
                        className="w-full p-2.5 bg-neutral-950 border border-neutral-700 rounded-xl text-white text-xs placeholder:text-neutral-600 focus:ring-1 focus:ring-amber-400 focus:outline-none"
                      />
                    </div>
                  </div>
                </div>
              )}

              {/* TAB 2: COLORS & STYLING */}
              {activeTab === 'colors' && (
                <div className="space-y-5">
                  {/* Preset Swatches */}
                  <div>
                    <label className="block text-[11px] font-black uppercase tracking-wider text-neutral-300 mb-2.5">
                      Curated Brand Palettes
                    </label>
                    <div className="space-y-2">
                      {PRESET_COLOR_PALETTES.map((p) => {
                        const isCurrent = config.theme.primaryColor.toLowerCase() === p.primary.toLowerCase() && 
                                          config.theme.accentColor.toLowerCase() === p.accent.toLowerCase();
                        return (
                          <button
                            key={p.name}
                            type="button"
                            onClick={() => setConfig({
                              ...config,
                              theme: { 
                                ...config.theme, 
                                primaryColor: p.primary, 
                                accentColor: p.accent,
                                backgroundColor: p.bg 
                              }
                            })}
                            className={`w-full p-2.5 rounded-2xl border text-left flex items-center justify-between transition-all ${
                              isCurrent 
                                ? 'bg-neutral-800 border-amber-400 shadow-md ring-1 ring-amber-400' 
                                : 'bg-neutral-950/70 border-neutral-800 hover:bg-neutral-800/80 hover:border-neutral-700'
                            }`}
                          >
                            <span className="font-bold text-neutral-200 text-xs">{p.name}</span>
                            <div className="flex items-center gap-2">
                              <span className="w-5 h-5 rounded-full border border-neutral-700 shadow-xs" style={{ backgroundColor: p.primary }} />
                              <span className="w-5 h-5 rounded-full border border-neutral-700 shadow-xs" style={{ backgroundColor: p.accent }} />
                            </div>
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {/* Custom Hex Color Pickers */}
                  <div className="p-4 bg-neutral-950/70 rounded-2xl border border-neutral-800 space-y-4">
                    <label className="block text-[10px] font-black uppercase tracking-wider text-neutral-400">
                      Custom Color Palette
                    </label>

                    <div className="grid grid-cols-2 gap-3">
                      <div>
                        <label className="block text-[10px] font-bold text-neutral-400 mb-1">
                          Primary Dark
                        </label>
                        <div className="flex items-center gap-2 bg-neutral-900 p-1.5 rounded-xl border border-neutral-700">
                          <input
                            type="color"
                            value={config.theme.primaryColor}
                            onChange={(e) => setConfig({
                              ...config,
                              theme: { ...config.theme, primaryColor: e.target.value }
                            })}
                            className="w-8 h-8 rounded-lg cursor-pointer border-0 bg-transparent p-0"
                          />
                          <input
                            type="text"
                            value={config.theme.primaryColor}
                            onChange={(e) => setConfig({
                              ...config,
                              theme: { ...config.theme, primaryColor: e.target.value }
                            })}
                            className="w-full font-mono text-xs bg-transparent text-white focus:outline-none uppercase"
                          />
                        </div>
                      </div>

                      <div>
                        <label className="block text-[10px] font-bold text-neutral-400 mb-1">
                          Accent Highlight
                        </label>
                        <div className="flex items-center gap-2 bg-neutral-900 p-1.5 rounded-xl border border-neutral-700">
                          <input
                            type="color"
                            value={config.theme.accentColor}
                            onChange={(e) => setConfig({
                              ...config,
                              theme: { ...config.theme, accentColor: e.target.value }
                            })}
                            className="w-8 h-8 rounded-lg cursor-pointer border-0 bg-transparent p-0"
                          />
                          <input
                            type="text"
                            value={config.theme.accentColor}
                            onChange={(e) => setConfig({
                              ...config,
                              theme: { ...config.theme, accentColor: e.target.value }
                            })}
                            className="w-full font-mono text-xs bg-transparent text-white focus:outline-none uppercase"
                          />
                        </div>
                      </div>
                    </div>
                  </div>

                  {/* Header Style & Typography */}
                  <div className="grid grid-cols-2 gap-3 pt-2">
                    <div>
                      <label className="block text-[10px] font-black uppercase text-neutral-400 mb-1">
                        Header Layout Style
                      </label>
                      <select
                        value={config.theme.headerStyle || 'modern_split'}
                        onChange={(e) => setConfig({
                          ...config,
                          theme: { ...config.theme, headerStyle: e.target.value as any }
                        })}
                        className="w-full p-2.5 bg-neutral-950 border border-neutral-700 rounded-xl text-white text-xs font-bold focus:ring-1 focus:ring-amber-400 focus:outline-none"
                      >
                        <option value="modern_split">Modern Split</option>
                        <option value="gradient_banner">Gradient Banner</option>
                        <option value="classic_formal">Classic Formal</option>
                        <option value="minimalist">Minimalist Line</option>
                      </select>
                    </div>

                    <div>
                      <label className="block text-[10px] font-black uppercase text-neutral-400 mb-1">
                        Typography Pairing
                      </label>
                      <select
                        value={config.theme.fontFamily}
                        onChange={(e) => setConfig({
                          ...config,
                          theme: { ...config.theme, fontFamily: e.target.value as any }
                        })}
                        className="w-full p-2.5 bg-neutral-950 border border-neutral-700 rounded-xl text-white text-xs font-bold focus:ring-1 focus:ring-amber-400 focus:outline-none"
                      >
                        <option value="sans">Modern Geometric Sans</option>
                        <option value="serif">Editorial Luxury Serif</option>
                        <option value="mono">Technical Clean Mono</option>
                      </select>
                    </div>
                  </div>

                  {/* Watermark Options */}
                  <div className="p-3.5 bg-neutral-950/70 rounded-2xl border border-neutral-800 space-y-2">
                    <label className="flex items-center gap-2 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={config.theme.showWatermark ?? false}
                        onChange={(e) => setConfig({
                          ...config,
                          theme: { ...config.theme, showWatermark: e.target.checked }
                        })}
                        className="rounded text-amber-500 focus:ring-amber-400 h-4 w-4 bg-neutral-800 border-neutral-700"
                      />
                      <span className="font-bold text-neutral-200 text-xs">Display Diagonal Watermark</span>
                    </label>

                    {config.theme.showWatermark && (
                      <input
                        type="text"
                        value={config.theme.watermarkText || 'OFFICIAL ESTIMATE'}
                        onChange={(e) => setConfig({
                          ...config,
                          theme: { ...config.theme, watermarkText: e.target.value }
                        })}
                        placeholder="e.g. OFFICIAL ESTIMATE, CONFIRMED"
                        className="w-full p-2 bg-neutral-900 border border-neutral-700 rounded-xl text-white text-xs font-mono uppercase focus:ring-1 focus:ring-amber-400 focus:outline-none"
                      />
                    )}
                  </div>
                </div>
              )}

              {/* TAB 3: LAYOUT & TABLE */}
              {activeTab === 'layout' && (
                <div className="space-y-4">
                  <label className="block text-[11px] font-black uppercase tracking-wider text-neutral-300 mb-1">
                    Invoice Modules & Table Display
                  </label>

                  <div className="space-y-2.5">
                    <label className="flex items-center gap-3 bg-neutral-950/60 p-3.5 rounded-2xl border border-neutral-800 cursor-pointer hover:border-neutral-700 transition-colors">
                      <input
                        type="checkbox"
                        checked={config.layout.showItemDescriptions}
                        onChange={(e) => setConfig({
                          ...config,
                          layout: { ...config.layout, showItemDescriptions: e.target.checked }
                        })}
                        className="rounded text-amber-500 focus:ring-amber-400 h-4 w-4 bg-neutral-800 border-neutral-700"
                      />
                      <div>
                        <span className="font-bold text-neutral-200 block">Item Descriptions</span>
                        <span className="text-[10px] text-neutral-400">Display detailed ingredient lists and notes under menu items</span>
                      </div>
                    </label>

                    <label className="flex items-center gap-3 bg-neutral-950/60 p-3.5 rounded-2xl border border-neutral-800 cursor-pointer hover:border-neutral-700 transition-colors">
                      <input
                        type="checkbox"
                        checked={config.layout.showCategoryTags}
                        onChange={(e) => setConfig({
                          ...config,
                          layout: { ...config.layout, showCategoryTags: e.target.checked }
                        })}
                        className="rounded text-amber-500 focus:ring-amber-400 h-4 w-4 bg-neutral-800 border-neutral-700"
                      />
                      <div>
                        <span className="font-bold text-neutral-200 block">Course Category Tags</span>
                        <span className="text-[10px] text-neutral-400">Highlight Entrees, Sides, Beverages, and Logistics lines</span>
                      </div>
                    </label>

                    <label className="flex items-center gap-3 bg-neutral-950/60 p-3.5 rounded-2xl border border-neutral-800 cursor-pointer hover:border-neutral-700 transition-colors">
                      <input
                        type="checkbox"
                        checked={config.layout.showServingSpeedGuarantee}
                        onChange={(e) => setConfig({
                          ...config,
                          layout: { ...config.layout, showServingSpeedGuarantee: e.target.checked }
                        })}
                        className="rounded text-amber-500 focus:ring-amber-400 h-4 w-4 bg-neutral-800 border-neutral-700"
                      />
                      <div>
                        <span className="font-bold text-neutral-200 block">Throughput Speed Guarantee</span>
                        <span className="text-[10px] text-neutral-400">Display verified serving throughput rate banner (e.g. 90 guests / hr)</span>
                      </div>
                    </label>

                    <label className="flex items-center gap-3 bg-neutral-950/60 p-3.5 rounded-2xl border border-neutral-800 cursor-pointer hover:border-neutral-700 transition-colors">
                      <input
                        type="checkbox"
                        checked={config.layout.showDepositMilestoneBox}
                        onChange={(e) => setConfig({
                          ...config,
                          layout: { ...config.layout, showDepositMilestoneBox: e.target.checked }
                        })}
                        className="rounded text-amber-500 focus:ring-amber-400 h-4 w-4 bg-neutral-800 border-neutral-700"
                      />
                      <div>
                        <span className="font-bold text-neutral-200 block">Milestone Deposit Breakdown Box</span>
                        <span className="text-[10px] text-neutral-400">Visual callout highlighting required deposit vs event-day balance</span>
                      </div>
                    </label>

                    <label className="flex items-center gap-3 bg-neutral-950/60 p-3.5 rounded-2xl border border-neutral-800 cursor-pointer hover:border-neutral-700 transition-colors">
                      <input
                        type="checkbox"
                        checked={config.layout.showQrPaymentBadge ?? true}
                        onChange={(e) => setConfig({
                          ...config,
                          layout: { ...config.layout, showQrPaymentBadge: e.target.checked }
                        })}
                        className="rounded text-amber-500 focus:ring-amber-400 h-4 w-4 bg-neutral-800 border-neutral-700"
                      />
                      <div>
                        <span className="font-bold text-neutral-200 block">Digital Payment QR Callout</span>
                        <span className="text-[10px] text-neutral-400">Displays secure scan-to-pay badge for client mobile checkouts</span>
                      </div>
                    </label>
                  </div>

                  <div>
                    <label className="block text-[10px] font-black uppercase text-neutral-400 mb-1">
                      Custom Footer Compliance & Waste Hauling Note
                    </label>
                    <textarea
                      rows={3}
                      value={config.layout.customFooterNote || ''}
                      onChange={(e) => setConfig({
                        ...config,
                        layout: { ...config.layout, customFooterNote: e.target.value }
                      })}
                      placeholder="e.g. All services include compostable utensils, 45-min staging buffer, and certified clean cleanup."
                      className="w-full p-2.5 bg-neutral-950 border border-neutral-700 rounded-xl text-white text-xs placeholder:text-neutral-600 focus:ring-1 focus:ring-amber-400 focus:outline-none resize-none"
                    />
                  </div>
                </div>
              )}

              {/* TAB 4: TERMS & DEPOSIT */}
              {activeTab === 'terms' && (
                <div className="space-y-5">
                  <div className="p-4 bg-neutral-950/60 rounded-2xl border border-neutral-800 space-y-4">
                    <label className="flex items-center justify-between gap-3 p-3 bg-neutral-900 rounded-xl border border-neutral-700 cursor-pointer hover:border-amber-400/60 transition-colors">
                      <div>
                        <span className="font-bold text-neutral-100 block text-xs">
                          Collect 100% Upfront (Full Payment Required)
                        </span>
                        <span className="text-[10px] text-neutral-400">
                          Requires 100% of contract total upon acceptance ($0.00 balance on event day)
                        </span>
                      </div>
                      <input
                        type="checkbox"
                        checked={Boolean(config.paymentTerms.collect100PercentUpfront || config.paymentTerms.depositPercentage === 100)}
                        onChange={(e) => {
                          const checked = e.target.checked;
                          setConfig({
                            ...config,
                            paymentTerms: {
                              ...config.paymentTerms,
                              collect100PercentUpfront: checked,
                              depositPercentage: checked ? 100 : (config.paymentTerms.depositPercentage === 100 ? 25 : config.paymentTerms.depositPercentage),
                            },
                          });
                        }}
                        className="rounded text-amber-500 focus:ring-amber-400 h-4 w-4 bg-neutral-800 border-neutral-700"
                      />
                    </label>

                    <div>
                      <div className="flex justify-between items-center mb-1">
                        <label className="text-[11px] font-black uppercase tracking-wider text-neutral-300">
                          Standard Deposit Percentage
                        </label>
                        <span className="font-black text-amber-400 text-sm">{config.paymentTerms.depositPercentage}%</span>
                      </div>
                      <input
                        type="range"
                        min="10"
                        max="100"
                        step="5"
                        value={config.paymentTerms.depositPercentage}
                        onChange={(e) => {
                          const pct = Number(e.target.value);
                          setConfig({
                            ...config,
                            paymentTerms: {
                              ...config.paymentTerms,
                              depositPercentage: pct,
                              collect100PercentUpfront: pct === 100,
                            },
                          });
                        }}
                        className="w-full accent-amber-400"
                      />
                      <div className="flex justify-between text-[10px] text-neutral-500 font-mono">
                        <span>10% Light Hold</span>
                        <span>25% Standard</span>
                        <span>50% Split</span>
                        <span>100% Upfront</span>
                      </div>
                    </div>

                    <div>
                      <label className="block text-[10px] font-black uppercase text-neutral-400 mb-1">
                        Deposit Due Timeline
                      </label>
                      <select
                        value={config.paymentTerms.depositDueDaysBefore || 14}
                        onChange={(e) => setConfig({
                          ...config,
                          paymentTerms: { ...config.paymentTerms, depositDueDaysBefore: Number(e.target.value) }
                        })}
                        className="w-full p-2.5 bg-neutral-900 border border-neutral-700 rounded-xl text-white text-xs font-bold focus:ring-1 focus:ring-amber-400 focus:outline-none"
                      >
                        <option value={7}>Due within 7 days of invoice issuance</option>
                        <option value={14}>Due 14 days before event date</option>
                        <option value={30}>Due 30 days before event date</option>
                        <option value={1}>Due immediately upon contract signing</option>
                      </select>
                    </div>
                  </div>

                  <div>
                    <label className="block text-[10px] font-black uppercase text-neutral-400 mb-1">
                      Standard Deposit Terms & Conditions (Default for {truckName || 'Truck'})
                    </label>
                    <textarea
                      rows={4}
                      value={config.paymentTerms.depositTermsAndConditions || config.paymentTerms.cancellationPolicy || ''}
                      onChange={(e) => setConfig({
                        ...config,
                        paymentTerms: {
                          ...config.paymentTerms,
                          depositTermsAndConditions: e.target.value,
                          cancellationPolicy: e.target.value,
                        }
                      })}
                      placeholder="Enter default deposit terms, 100% upfront conditions, and cancellation timeframe for this truck..."
                      className="w-full p-2.5 bg-neutral-950 border border-neutral-700 rounded-xl text-white text-xs placeholder:text-neutral-600 focus:ring-1 focus:ring-amber-400 focus:outline-none resize-none"
                    />
                  </div>

                  <div>
                    <label className="block text-[10px] font-black uppercase text-neutral-400 mb-1">
                      Accepted Payment Methods
                    </label>
                    <div className="space-y-1.5">
                      {['Corporate Credit Card (Visa, MC, Amex)', 'Corporate ACH / Direct Wire', 'Company Check', 'Online Stripe Link', 'Venmo / Zelle Business'].map((method) => {
                        const isChecked = config.paymentTerms.acceptedPaymentMethods.includes(method);
                        return (
                          <label key={method} className="flex items-center gap-2 bg-neutral-950/60 p-2.5 rounded-xl border border-neutral-800 cursor-pointer">
                            <input
                              type="checkbox"
                              checked={isChecked}
                              onChange={(e) => {
                                const current = config.paymentTerms.acceptedPaymentMethods;
                                const updated = e.target.checked ? [...current, method] : current.filter(m => m !== method);
                                setConfig({
                                  ...config,
                                  paymentTerms: { ...config.paymentTerms, acceptedPaymentMethods: updated }
                                });
                              }}
                              className="rounded text-amber-500 focus:ring-amber-400 h-3.5 w-3.5 bg-neutral-800 border-neutral-700"
                            />
                            <span className="text-xs text-neutral-200">{method}</span>
                          </label>
                        );
                      })}
                    </div>
                  </div>
                </div>
              )}

              {/* TAB 5: JSON CONFIG ENGINE */}
              {activeTab === 'json' && (
                <div className="space-y-4">
                  <div className="flex items-center justify-between">
                    <div>
                      <h4 className="font-bold text-amber-400 text-xs">Generated JSON Configuration Object</h4>
                      <p className="text-[10px] text-neutral-400">
                        Live payload used by the billing engine to render client invoices
                      </p>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={handleCopyJson}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 bg-neutral-800 hover:bg-neutral-700 text-neutral-200 rounded-lg text-xs font-bold transition-colors"
                      >
                        {copiedJson ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
                        <span>{copiedJson ? 'Copied!' : 'Copy JSON'}</span>
                      </button>
                      <button
                        type="button"
                        onClick={handleDownloadJson}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 bg-neutral-800 hover:bg-neutral-700 text-neutral-200 rounded-lg text-xs font-bold transition-colors"
                        title="Download JSON Config file"
                      >
                        <Download className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>

                  {jsonError && (
                    <div className="p-3 bg-rose-950/80 border border-rose-800 rounded-xl text-xs text-rose-200 flex items-start gap-2">
                      <AlertCircle className="w-4 h-4 text-rose-400 shrink-0 mt-0.5" />
                      <span>{jsonError}</span>
                    </div>
                  )}

                  {jsonSuccess && (
                    <div className="p-3 bg-emerald-950/80 border border-emerald-800 rounded-xl text-xs text-emerald-200 flex items-start gap-2">
                      <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
                      <span>{jsonSuccess}</span>
                    </div>
                  )}

                  {/* Editable Syntax Textarea */}
                  <div className="relative">
                    <textarea
                      rows={14}
                      value={jsonInput}
                      onChange={(e) => setJsonInput(e.target.value)}
                      className="w-full p-3 font-mono text-[11px] bg-neutral-950 border border-neutral-800 rounded-2xl text-emerald-400 focus:ring-1 focus:ring-amber-400 focus:outline-none resize-none leading-relaxed"
                      spellCheck={false}
                    />
                  </div>

                  <div className="flex items-center justify-between pt-1">
                    <button
                      type="button"
                      onClick={handleResetDefaults}
                      className={`text-[10px] flex items-center gap-1 font-bold px-2 py-1 rounded transition-colors ${
                        confirmReset ? 'bg-red-900/80 text-white font-black' : 'text-neutral-400 hover:text-white'
                      }`}
                    >
                      <RotateCcw className="w-3 h-3" />
                      <span>{confirmReset ? 'Click again to confirm reset' : 'Reset Factory Defaults'}</span>
                    </button>

                    <button
                      type="button"
                      onClick={handleApplyJson}
                      className="px-4 py-2 bg-amber-400 hover:bg-amber-300 text-neutral-950 rounded-xl text-xs font-black transition-all shadow-sm"
                    >
                      Apply JSON to Canvas
                    </button>
                  </div>

                  {/* Engine Diagnostics Card */}
                  <div className="mt-6 p-4 bg-neutral-950 border border-neutral-800 rounded-2xl space-y-3">
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-2">
                        <div className="p-1.5 bg-orange-500/20 text-orange-400 rounded-lg">
                          <FileText className="w-4 h-4" />
                        </div>
                        <div>
                          <h5 className="font-bold text-xs text-neutral-200">PDF Engine Diagnostic Test</h5>
                          <p className="text-[10px] text-neutral-400">Isolate CSS layout rendering from file export buffering</p>
                        </div>
                      </div>
                    </div>
                    <p className="text-[11px] text-neutral-400 leading-relaxed">
                      Send a basic static HTML string payload directly to the PDF generation engine to test if export failures stem from complex CSS layout structures or network file export buffering.
                    </p>
                    <button
                      type="button"
                      onClick={handleTestPdfGeneration}
                      className="w-full flex items-center justify-center gap-2 py-2 bg-orange-600 hover:bg-orange-500 text-white rounded-xl text-xs font-bold transition-all shadow-xs"
                    >
                      <FileText className="w-4 h-4 text-orange-200" />
                      <span>Run Test PDF Generation Payload</span>
                    </button>
                  </div>
                </div>
              )}
            </div>

            {/* Bottom Controls Footer */}
            <div className="p-3 bg-neutral-950 border-t border-neutral-800 flex items-center justify-between text-[11px] text-neutral-400">
              <span className="flex items-center gap-1">
                <Sliders className="w-3.5 h-3.5 text-amber-400" />
                <span>Live Rendering Synced</span>
              </span>
              <button
                type="button"
                onClick={() => setActiveTab('json')}
                className="text-amber-400 hover:underline font-mono font-bold"
              >
                Inspect Raw JSON
              </button>
            </div>
          </div>

          {/* RIGHT: Real-Time Vector Invoice Canvas */}
          <div className="flex-1 bg-neutral-950/90 p-4 sm:p-8 overflow-y-auto flex flex-col items-center justify-start relative">
            
            {/* Canvas Toolbar Floating Controls */}
            <div className="sticky top-0 z-10 mb-4 bg-neutral-900/90 backdrop-blur-md border border-neutral-800 rounded-2xl px-4 py-2 flex items-center gap-4 text-xs shadow-lg">
              <span className="text-[10px] uppercase font-black text-neutral-400 flex items-center gap-1.5">
                <Eye className="w-3.5 h-3.5 text-amber-400" />
                <span>8.5" × 11" Canvas</span>
              </span>

              <div className="h-4 w-px bg-neutral-800" />

              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => setZoomLevel(prev => Math.max(75, prev - 10))}
                  className="p-1 hover:bg-neutral-800 text-neutral-300 hover:text-white rounded-lg transition-colors"
                  title="Zoom Out"
                >
                  <ZoomOut className="w-3.5 h-3.5" />
                </button>
                <span className="font-mono font-bold text-neutral-300 w-12 text-center text-2xs">
                  {zoomLevel}%
                </span>
                <button
                  type="button"
                  onClick={() => setZoomLevel(prev => Math.min(130, prev + 10))}
                  className="p-1 hover:bg-neutral-800 text-neutral-300 hover:text-white rounded-lg transition-colors"
                  title="Zoom In"
                >
                  <ZoomIn className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => setZoomLevel(100)}
                  className="px-2 py-0.5 bg-neutral-800 hover:bg-neutral-700 text-neutral-300 rounded text-3xs font-mono font-bold ml-1"
                >
                  Reset
                </button>
              </div>
            </div>

            {/* Printable 8.5" x 11" Paper Canvas Wrapper */}
            <div
              style={{
                transform: `scale(${zoomLevel / 100})`,
                transformOrigin: 'top center',
                transition: 'transform 0.15s ease-out'
              }}
              className="w-full max-w-2xl"
            >
              <div 
                ref={previewCanvasRef}
                id="printable-invoice-canvas"
                className="rounded-2xl shadow-2xl w-full p-8 sm:p-10 border border-neutral-300 relative text-neutral-900 transition-colors"
                style={{
                  backgroundColor: config.theme.backgroundColor || '#FFFFFF',
                  fontFamily: config.theme.fontFamily === 'serif' ? 'Georgia, serif' : config.theme.fontFamily === 'mono' ? 'monospace' : 'inherit'
                }}
              >
                {/* Optional Diagonal Watermark */}
                {config.theme.showWatermark && (
                  <div className="absolute inset-0 flex items-center justify-center pointer-events-none overflow-hidden z-0 select-none">
                    <span 
                      className="text-6xl sm:text-7xl font-black uppercase -rotate-45 tracking-widest text-neutral-900/5 whitespace-nowrap"
                    >
                      {config.theme.watermarkText || 'OFFICIAL ESTIMATE'}
                    </span>
                  </div>
                )}

                {/* Top Accent Stripe / Gradient Banner */}
                {config.theme.headerStyle === 'gradient_banner' ? (
                  <div 
                    className="h-4 w-full rounded-t-xl -mt-8 -mx-8 sm:-mt-10 sm:-mx-10 mb-6"
                    style={{ 
                      background: `linear-gradient(90deg, ${config.theme.primaryColor} 0%, ${config.theme.accentColor} 100%)` 
                    }}
                  />
                ) : (
                  <div 
                    className="h-2.5 w-full rounded-t-xl -mt-8 -mx-8 sm:-mt-10 sm:-mx-10 mb-6"
                    style={{ backgroundColor: config.theme.accentColor }}
                  />
                )}

                {/* Top Full-Width Logo Banner if selected */}
                {config.branding.showLogo && config.branding.logoUrl && config.branding.logoPosition === 'BANNER' && (
                  <div className="mb-6 pb-4 border-b border-neutral-200 text-center">
                    <img
                      src={config.branding.logoUrl}
                      alt="Brand Header Banner"
                      style={{ maxHeight: `${config.branding.logoHeight || 64}px` }}
                      className="mx-auto object-contain"
                    />
                  </div>
                )}

                {/* Invoice Header */}
                <div className={`flex justify-between items-start border-b border-neutral-200 pb-6 mb-6 ${
                  config.branding.logoPosition === 'CENTER' ? 'flex-col sm:flex-row gap-4 items-center text-center sm:text-left' : ''
                }`}>
                  <div className="space-y-1">
                    {/* Left or Header Logo */}
                    {config.branding.showLogo && config.branding.logoUrl && config.branding.logoPosition === 'LEFT' && (
                      <div className="mb-3">
                        <img
                          src={config.branding.logoUrl}
                          alt="Brand Logo"
                          style={{ maxHeight: `${config.branding.logoHeight || 64}px` }}
                          className={`object-contain ${
                            config.branding.logoShape === 'circle'
                              ? 'rounded-full border border-neutral-200'
                              : config.branding.logoShape === 'badge'
                              ? 'p-2 bg-white rounded-xl shadow-xs border border-neutral-200'
                              : 'rounded-lg'
                          }`}
                        />
                      </div>
                    )}

                    <div className="flex items-center gap-2 flex-wrap">
                      <h1 
                        className="text-2xl font-black tracking-tight"
                        style={{ color: config.theme.primaryColor }}
                      >
                        {truckName}
                      </h1>
                      {config.branding.displayCollectiveBadge && (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-black bg-neutral-100 text-neutral-800 border border-neutral-200 shadow-2xs">
                          <ShieldCheck className="w-3 h-3 text-emerald-600" />
                          <span>Permitted & Insured Mobile Caterer</span>
                        </span>
                      )}
                    </div>

                    {config.branding.tagline && (
                      <p className="text-xs text-neutral-600 font-semibold">
                        {config.branding.tagline}
                      </p>
                    )}

                    <div className="text-[11px] text-neutral-500 pt-1 space-y-0.5">
                      {config.branding.contactPhone && (
                        <p className="flex items-center gap-1">
                          <Phone className="w-3 h-3 text-neutral-400" />
                          <span>{config.branding.contactPhone}</span>
                        </p>
                      )}
                      {config.branding.contactEmail && (
                        <p className="flex items-center gap-1">
                          <Mail className="w-3 h-3 text-neutral-400" />
                          <span>{config.branding.contactEmail}</span>
                        </p>
                      )}
                      {config.branding.website && (
                        <p className="flex items-center gap-1">
                          <Globe className="w-3 h-3 text-neutral-400" />
                          <span>{config.branding.website}</span>
                        </p>
                      )}
                      <p className="text-[10px] text-neutral-400">
                        {config.branding.jurisdictionNote || 'King County Public Health & Bellevue Fire Permitted'}
                      </p>
                    </div>
                  </div>

                  <div className="text-right shrink-0">
                    {/* Right Logo if selected */}
                    {config.branding.showLogo && config.branding.logoUrl && config.branding.logoPosition === 'RIGHT' && (
                      <div className="mb-2 flex justify-end">
                        <img
                          src={config.branding.logoUrl}
                          alt="Brand Logo"
                          style={{ maxHeight: `${config.branding.logoHeight || 64}px` }}
                          className={`object-contain ${
                            config.branding.logoShape === 'circle'
                              ? 'rounded-full border border-neutral-200'
                              : config.branding.logoShape === 'badge'
                              ? 'p-2 bg-white rounded-xl shadow-xs border border-neutral-200'
                              : 'rounded-lg'
                          }`}
                        />
                      </div>
                    )}

                    <span 
                      className="text-xs font-black uppercase tracking-widest px-3 py-1 rounded-lg text-white inline-block shadow-xs"
                      style={{ backgroundColor: config.theme.primaryColor }}
                    >
                      CATERING INVOICE
                    </span>
                    <p className="text-sm font-black text-neutral-900 mt-2 font-mono">{currentPreviewInvoice.invoiceNumber}</p>
                    <p className="text-[11px] text-neutral-500 mt-0.5">Event Date: {currentPreviewInvoice.eventDate}</p>
                    <span className="inline-block mt-2 px-2.5 py-0.5 rounded-md bg-emerald-100 text-emerald-800 text-[10px] font-black uppercase tracking-wider">
                      Contract Issued
                    </span>
                  </div>
                </div>

                {/* Verified Serving Speed Throughput Guarantee */}
                {config.layout.showServingSpeedGuarantee && (
                  <div 
                    className="p-3 rounded-xl mb-6 flex items-center justify-between text-xs font-bold border"
                    style={{ 
                      backgroundColor: `${config.theme.accentColor}12`, 
                      borderColor: `${config.theme.accentColor}40`,
                      color: config.theme.primaryColor 
                    }}
                  >
                    <div className="flex items-center gap-2">
                      <Award className="w-4 h-4 text-amber-600 shrink-0" />
                      <span>Speed Guarantee: Serving Throughput Capacity Rate</span>
                    </div>
                    <span className="px-2 py-0.5 rounded bg-white font-mono text-[11px] font-black shadow-2xs">
                      90 Guests / Hour Verified
                    </span>
                  </div>
                )}

                {/* Bill To / Event Logistics Grid */}
                <div className="grid grid-cols-2 gap-4 p-4 rounded-xl bg-neutral-50 border border-neutral-200/80 text-xs mb-6">
                  <div>
                    <p className="text-[10px] font-black uppercase tracking-wider text-neutral-400">Billed To (Event Host):</p>
                    <p className="font-bold text-neutral-900 mt-0.5 text-sm">{currentPreviewInvoice.clientName}</p>
                    <p className="text-neutral-500 text-xs">{currentPreviewInvoice.clientEmail}</p>
                    {currentPreviewInvoice.clientPhone && <p className="text-neutral-500 text-xs">{currentPreviewInvoice.clientPhone}</p>}
                  </div>
                  <div>
                    <p className="text-[10px] font-black uppercase tracking-wider text-neutral-400">Event Location & Headcount:</p>
                    <p className="font-bold text-neutral-900 mt-0.5 text-xs flex items-center gap-1">
                      <Building2 className="w-3.5 h-3.5 text-neutral-400 shrink-0" />
                      <span>{currentPreviewInvoice.eventAddress}</span>
                    </p>
                    <p className="text-neutral-700 text-xs font-bold mt-1">
                      👥 {currentPreviewInvoice.headcount} Confirmed Guests
                    </p>
                  </div>
                </div>

                {/* Line Items Table */}
                <div className="mb-6">
                  <table className="w-full text-left text-xs">
                    <thead>
                      <tr 
                        className="text-[11px] font-black uppercase tracking-wider border-b-2"
                        style={{ 
                          borderColor: config.theme.primaryColor, 
                          color: config.theme.primaryColor,
                          backgroundColor: config.layout.tableHeaderStyle === 'filled' ? `${config.theme.primaryColor}10` : 'transparent'
                        }}
                      >
                        <th className="py-2.5 px-2">Item & Description</th>
                        {config.layout.showCategoryTags && <th className="py-2.5 px-2 w-24">Course</th>}
                        <th className="py-2.5 px-2 text-right w-28">Amount</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-neutral-100 text-neutral-700">
                      {currentPreviewInvoice.lineItems.map((item, idx) => (
                        <tr key={idx} className="hover:bg-neutral-50/50 transition-colors">
                          <td className="py-3 px-2">
                            <p className="font-bold text-neutral-900 text-xs">{item.title}</p>
                            {config.layout.showItemDescriptions && item.description && (
                              <p className="text-[11px] text-neutral-500 mt-0.5 leading-relaxed">{item.description}</p>
                            )}
                          </td>
                          {config.layout.showCategoryTags && (
                            <td className="py-3 px-2">
                              <span 
                                className="text-[10px] uppercase font-black px-2 py-0.5 rounded-md border"
                                style={{
                                  backgroundColor: `${config.theme.accentColor}15`,
                                  borderColor: `${config.theme.accentColor}30`,
                                  color: config.theme.primaryColor
                                }}
                              >
                                {item.category || 'menu'}
                              </span>
                            </td>
                          )}
                          <td className="py-3 px-2 text-right font-black text-neutral-900 text-xs">
                            ${item.price.toLocaleString()}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>

                {/* Totals Summary */}
                <div className="flex justify-end mb-6">
                  <div className="w-72 space-y-2 text-xs text-neutral-600 bg-neutral-50 p-4 rounded-xl border border-neutral-200">
                    <div className="flex justify-between">
                      <span>Catering Subtotal:</span>
                      <span className="font-bold text-neutral-900">${currentPreviewInvoice.subtotalAmount.toLocaleString()}</span>
                    </div>
                    <div className="flex justify-between">
                      <span>WA Combined Sales Tax ({currentPreviewInvoice.taxRatePct}%):</span>
                      <span className="font-bold text-neutral-900">${currentPreviewInvoice.taxAmount.toLocaleString()}</span>
                    </div>
                    <div 
                      className="flex justify-between pt-2.5 border-t text-sm font-black"
                      style={{ color: config.theme.primaryColor, borderColor: config.theme.primaryColor }}
                    >
                      <span>Total Contract Amount:</span>
                      <span>${currentPreviewInvoice.totalAmount.toLocaleString()}</span>
                    </div>
                  </div>
                </div>

                {/* Deposit Milestone Box */}
                {config.layout.showDepositMilestoneBox && (
                  <div 
                    className="p-4 rounded-xl border text-xs mb-6 grid grid-cols-2 gap-4"
                    style={{ 
                      backgroundColor: `${config.theme.accentColor}15`, 
                      borderColor: `${config.theme.accentColor}50` 
                    }}
                  >
                    <div>
                      <span className="text-[10px] font-black uppercase text-neutral-700 block">
                        1. Required Hold Deposit ({config.paymentTerms.depositPercentage}%):
                      </span>
                      <p className="text-lg font-black text-neutral-900 mt-0.5">
                        ${currentPreviewInvoice.depositDueAmount.toLocaleString()}
                      </p>
                      <p className="text-[10px] text-neutral-600 mt-0.5">
                        Due {config.paymentTerms.depositDueDaysBefore || 14} days before event to lock date
                      </p>
                    </div>
                    <div>
                      <span className="text-[10px] font-black uppercase text-neutral-700 block">
                        2. Remaining Balance Due:
                      </span>
                      <p className="text-lg font-black text-neutral-900 mt-0.5">
                        ${currentPreviewInvoice.balanceDueAmount.toLocaleString()}
                      </p>
                      <p className="text-[10px] text-neutral-600 mt-0.5">
                        Due upon truck arrival at event site
                      </p>
                    </div>
                  </div>
                )}

                {/* Digital Payment QR Badge */}
                {config.layout.showQrPaymentBadge && (
                  <div className="p-3 bg-neutral-100/80 rounded-xl border border-neutral-200 mb-6 flex items-center justify-between gap-3 text-xs">
                    <div className="flex items-center gap-3">
                      <div className="p-2 bg-white rounded-lg border border-neutral-200 shadow-2xs">
                        <QrCode className="w-6 h-6 text-neutral-900" />
                      </div>
                      <div>
                        <p className="font-bold text-neutral-900">Direct Digital Payment Remittance</p>
                        <p className="text-[10px] text-neutral-500">
                          {config.layout.qrPaymentNote || 'Scan with smartphone camera to pay deposit securely online'}
                        </p>
                      </div>
                    </div>
                    <span className="px-2 py-1 bg-white rounded-lg border border-neutral-200 text-[10px] font-black uppercase text-neutral-700">
                      Instant Receipt
                    </span>
                  </div>
                )}

                {/* Custom Footer Notes & Compliance */}
                <div className="border-t border-neutral-200 pt-4 text-[10px] text-neutral-500 space-y-1.5 leading-relaxed">
                  <p><strong>Accepted Payment Methods:</strong> {config.paymentTerms.acceptedPaymentMethods.join(', ')}</p>
                  <p><strong>Cancellation Policy:</strong> {config.paymentTerms.cancellationPolicy}</p>
                  {config.layout.customFooterNote && (
                    <p className="text-neutral-600 italic bg-neutral-50 p-2 rounded-lg border border-neutral-100">
                      {config.layout.customFooterNote}
                    </p>
                  )}
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

export default InvoiceVisualCustomizerModal;
