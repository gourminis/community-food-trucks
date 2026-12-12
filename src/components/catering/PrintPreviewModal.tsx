import React, { useState, useEffect } from 'react';
import { createPortal } from 'react-dom';
import QRCode from 'qrcode';
import { 
  X, Download, Eye, FileText, CheckCircle2, 
  MapPin, Calendar, Users, Utensils, Info, AlertTriangle, 
  Clock, Sparkles, Award, ShieldAlert, History,
  DownloadCloud, RefreshCw, Printer, QrCode
} from 'lucide-react';
import { CateringRequest, CateringBid, CateringChangeOrder } from '../../types';
import { pdfEventBriefGenerator } from '../../services/pdfEventBriefGenerator';

interface PrintPreviewModalProps {
  isOpen: boolean;
  onClose: () => void;
  request: CateringRequest;
  bids: CateringBid[];
  changeOrders: CateringChangeOrder[];
  onDownloadPdf: () => void;
}

const EVENT_TYPE_LABELS: Record<string, string> = {
  private_catering: 'Private Catering Event',
  PRIVATE_CATERING: 'Private Catering Event',
  public_street_food: 'Public Street Food Service',
  PUBLIC_EVENT: 'Public Community Event',
  corporate_lunch: 'Corporate Lunch Catering',
  CORPORATE_LUNCH: 'Corporate Lunch Catering',
  wedding_reception: 'Wedding & Private Reception',
  WEDDING_RECEPTION: 'Wedding & Private Reception',
  private_party: 'Private Celebration & Party',
  festival_fair: 'Festival & Community Fair',
  brewery_pop_up: 'Brewery / Venue Pop-Up',
  office_park: 'Office Park Daily Service',
  school_campus: 'School & Campus Event',
};

const STATUS_LABELS: Record<string, string> = {
  PENDING: 'Pending Dispatch',
  DISPATCHED: 'Dispatched to Network',
  BIDDING_OPEN: 'Open for Proposals',
  AWARDED: 'Contract Awarded',
  CLOSED: 'Completed & Closed',
  CANCELLED: 'Cancelled',
  cancelled: 'Cancelled',
  cancelled_with_fee: 'Cancelled (Fee Applied)',
  cancellation_pending: 'Cancellation Pending',
  cancellation_request: 'Cancellation Requested',
  cancellation_requested: 'Cancellation Requested',
  active: 'Active Event',
};

const BUDGET_TYPE_LABELS: Record<string, string> = {
  PER_PERSON: 'Per-Guest Rate',
  TOTAL: 'Flat Event Budget',
  NO_BUDGET: 'Custom / Open Quote',
};

const REASON_CODE_LABELS: Record<string, string> = {
  HEADCOUNT_ADJUSTMENT: 'Headcount Adjustment',
  LOGISTICS_GENERATOR_FEE: 'Generator & Power Logistics',
  MENU_UPGRADE_ADDON: 'Menu Upgrade / Add-On',
  DIETARY_SUBSTITUTION: 'Dietary Substitution',
  EXTENDED_SERVICE_HOURS: 'Extended Service Hours',
  VENUE_SURCHARGE: 'Venue Access Surcharge',
  OTHER: 'Contract Scope Amendment',
};

function formatHumanLabel(raw?: string | null, fallback = 'Not Specified'): string {
  if (!raw || !raw.trim()) return fallback;
  const trimmed = raw.trim();
  if (EVENT_TYPE_LABELS[trimmed]) return EVENT_TYPE_LABELS[trimmed];
  if (STATUS_LABELS[trimmed]) return STATUS_LABELS[trimmed];
  if (BUDGET_TYPE_LABELS[trimmed]) return BUDGET_TYPE_LABELS[trimmed];
  if (REASON_CODE_LABELS[trimmed]) return REASON_CODE_LABELS[trimmed];

  const lower = trimmed.toLowerCase();
  if (EVENT_TYPE_LABELS[lower]) return EVENT_TYPE_LABELS[lower];

  // If string contains underscores or is all-caps/all-lowercase, convert to clean Title Case
  if (trimmed.includes('_') || trimmed === trimmed.toUpperCase() || trimmed === trimmed.toLowerCase()) {
    return trimmed
      .replace(/[_-]+/g, ' ')
      .toLowerCase()
      .replace(/\b\w/g, (char) => char.toUpperCase());
  }

  return trimmed;
}

function formatTime12Hour(timePart?: string): string {
  if (!timePart) return '';
  const cleaned = timePart.trim();
  // Match HH:mm or HH:mm:ss
  const match = cleaned.match(/^(\d{1,2}):(\d{2})/);
  if (!match) return cleaned;
  let hours = parseInt(match[1], 10);
  const minutes = match[2];
  if (isNaN(hours)) return cleaned;
  const period = hours >= 12 ? 'PM' : 'AM';
  hours = hours % 12 || 12;
  return `${hours}:${minutes} ${period}`;
}

function formatEventDateAndWindow(
  serviceStartTime?: string,
  serviceEndTime?: string,
  eventDate?: string
): { dateDisplay: string; timeWindowDisplay: string } {
  let rawDatePart = eventDate || '';
  let startTimePart = '';
  let endTimePart = '';

  if (serviceStartTime) {
    if (serviceStartTime.includes('T')) {
      const [d, t] = serviceStartTime.split('T');
      if (!rawDatePart) rawDatePart = d;
      startTimePart = t;
    } else {
      startTimePart = serviceStartTime;
    }
  }

  if (serviceEndTime) {
    if (serviceEndTime.includes('T')) {
      const [d, t] = serviceEndTime.split('T');
      if (!rawDatePart) rawDatePart = d;
      endTimePart = t;
    } else {
      endTimePart = serviceEndTime;
    }
  }

  let dateDisplay = 'Date TBD';
  if (rawDatePart) {
    const parsed = new Date(rawDatePart.includes('T') ? rawDatePart : `${rawDatePart}T12:00:00`);
    if (!isNaN(parsed.getTime())) {
      dateDisplay = parsed.toLocaleDateString('en-US', {
        weekday: 'short',
        month: 'short',
        day: 'numeric',
        year: 'numeric',
      });
    } else {
      dateDisplay = rawDatePart;
    }
  }

  const formattedStart = formatTime12Hour(startTimePart);
  const formattedEnd = formatTime12Hour(endTimePart);

  let timeWindowDisplay = 'Schedule Window TBD';
  if (formattedStart && formattedEnd) {
    timeWindowDisplay = `${formattedStart} – ${formattedEnd}`;
  } else if (formattedStart) {
    timeWindowDisplay = `Starts at ${formattedStart}`;
  } else if (formattedEnd) {
    timeWindowDisplay = `Until ${formattedEnd}`;
  }

  return { dateDisplay, timeWindowDisplay };
}

function formatReferenceCode(rawId?: string | null): string {
  if (!rawId || !rawId.trim()) return 'RFP-000000';
  const trimmed = rawId.trim();
  // Strip redundant internal database prefixes (e.g., "cat-req-", "catering_req_", "rfp-", "req-")
  // so we never cut off the unique identifier or display "RFP-CAT-REQ-"
  const stripped = trimmed.replace(/^(?:catering[-_]?request[-_]?|cat[-_]?req[-_]?|rfp[-_]?|req[-_]?)/i, '');
  const coreId = (stripped || trimmed).toUpperCase();
  return `RFP-${coreId}`;
}

export function PrintPreviewModal({
  isOpen,
  onClose,
  request,
  bids,
  changeOrders,
  onDownloadPdf
}: PrintPreviewModalProps) {
  const [viewMode, setViewMode] = useState<'desktop' | 'print'>('print');
  const [mounted, setMounted] = useState(false);
  const [localBriefUrl, setLocalBriefUrl] = useState<string | null>(request.eventBriefPdfUrl || null);
  const [qrCodeDataUrl, setQrCodeDataUrl] = useState<string | null>(null);

  const awardedTruckId = (request as any).awardedTruckId || (request as any).selectedTruckId;
  const publicQrPath = awardedTruckId ? `/trucks/${encodeURIComponent(awardedTruckId)}` : '/catering';
  const cateringBriefPageUrl = typeof window !== 'undefined'
    ? `${window.location.origin}${publicQrPath}`
    : `https://bellevuefoodtrucks.com${publicQrPath}`;

  useEffect(() => {
    setMounted(true);
    return () => setMounted(false);
  }, []);

  useEffect(() => {
    let isActive = true;
    QRCode.toDataURL(cateringBriefPageUrl, {
      width: 240,
      margin: 1,
      errorCorrectionLevel: 'M',
      color: {
        dark: '#0f172a',
        light: '#ffffff',
      },
    })
      .then((dataUrl) => {
        if (isActive) {
          setQrCodeDataUrl(dataUrl);
        }
      })
      .catch((err) => {
        console.error('Failed to generate Catering Brief QR code:', err);
      });

    return () => {
      isActive = false;
    };
  }, [cateringBriefPageUrl]);

  useEffect(() => {
    if (request.eventBriefPdfUrl) {
      setLocalBriefUrl(request.eventBriefPdfUrl);
      return;
    }

    const timer = setTimeout(() => {
      try {
        const briefElement = document.getElementById('printable-event-brief-container');
        const innerHtml = briefElement ? briefElement.innerHTML : '';
        const blob = new Blob([`
          <!DOCTYPE html>
          <html>
            <head>
              <meta charset="utf-8">
              <title>Event Brief - ${request.id}</title>
              <style>
                body { 
                  font-family: system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif; 
                  color: #000000; 
                  background-color: #ffffff;
                  padding: 40px; 
                  margin: 0;
                  line-height: 1.5;
                }
                h1, h2, h3, h4 { margin-top: 0; color: #000000; }
                table { width: 100%; border-collapse: collapse; margin: 20px 0; }
                th, td { border: 1px solid #000000; padding: 10px; text-align: left; font-size: 11px; }
                th { background-color: #f1f5f9; font-weight: bold; }
                .text-right { text-align: right; }
                .uppercase { text-transform: uppercase; }
              </style>
            </head>
            <body>
              <div style="max-width: 800px; margin: 0 auto;">
                ${innerHtml || '<h1>Catering Event Brief</h1><p>Event brief synchronization complete.</p>'}
              </div>
            </body>
          </html>
        `], { type: 'text/html' });
        
        const objectUrl = URL.createObjectURL(blob);
        setLocalBriefUrl(objectUrl);
      } catch (err) {
        console.error('Failed to compile local brief fallback link:', err);
      }
    }, 1200);

    return () => {
      clearTimeout(timer);
    };
  }, [request, qrCodeDataUrl]);

  if (!isOpen) return null;
  if (!mounted) return null;

  const isAwarded = request.status === 'AWARDED';
  const winningBid = isAwarded ? bids.find(b => b.id === request.awardedBidId || b.status === 'SELECTED') : null;
  const approvedCOs = changeOrders.filter(co => co.requestId === request.id);

  const eventCategoryLabel = formatHumanLabel(request.eventType, 'Private Catering Event');
  const eventHeadline = request.eventTitle && request.eventTitle.trim()
    ? formatHumanLabel(request.eventTitle)
    : eventCategoryLabel;
  const statusLabel = formatHumanLabel(request.status, 'Pending Review');
  const budgetFormatLabel = formatHumanLabel(request.budgetType, 'Custom Quote');

  const headcount = Number(request.headcount) || 0;
  const rawBudgetAmount = Number(request.budgetAmount || request.target_budget) || 0;
  const totalBudgetAmount = request.budgetType === 'PER_PERSON'
    ? rawBudgetAmount * (headcount || 1)
    : rawBudgetAmount;
  const perPersonBudgetAmount = request.budgetType === 'PER_PERSON'
    ? rawBudgetAmount
    : headcount > 0
      ? Math.round((rawBudgetAmount / headcount) * 100) / 100
      : 0;

  const { dateDisplay, timeWindowDisplay } = formatEventDateAndWindow(
    request.serviceStartTime,
    request.serviceEndTime,
    request.eventDate
  );

  const referenceCode = formatReferenceCode(request.id);
  const generatedDateDisplay = new Date().toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });

  const handleExecuteDownloadPdf = (e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    onDownloadPdf();
  };

  return createPortal(
    <div 
      id="print-preview-modal-overlay" 
      className="fixed inset-0 z-50 overflow-y-auto bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4 sm:p-6 md:p-10 print:absolute print:inset-0 print:bg-white print:p-0 print:m-0 print:overflow-visible print:h-auto"
    >
      <div 
        className="bg-slate-100 rounded-3xl w-full max-w-5xl shadow-2xl flex flex-col overflow-hidden max-h-[90vh] border border-slate-200 print:absolute print:inset-0 print:bg-white print:border-none print:shadow-none print:w-full print:max-w-full print:h-auto print:max-h-none print:overflow-visible"
        id="print-preview-modal-container"
      >
        {/* Modal Header & Toolbar */}
        <div className="bg-white border-b border-slate-200 px-6 py-4 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 print:hidden">
          <div>
            <h3 className="text-sm font-bold text-slate-800 flex items-center gap-1.5 uppercase tracking-wider">
              <Eye className="h-4 w-4 text-indigo-600" />
              <span>Interactive Print & Export Preview</span>
            </h3>
            <p className="text-xs text-slate-500 font-medium">
              Simulate how your Event Brief renders on standard physical letter paper.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {/* Toggle View Mode Switcher */}
            <div className="bg-slate-100 p-1 rounded-xl border border-slate-200 flex items-center gap-1">
              <button
                type="button"
                onClick={() => setViewMode('desktop')}
                className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all flex items-center gap-1.5 cursor-pointer border-none ${
                  viewMode === 'desktop'
                    ? 'bg-white text-slate-900 shadow-2xs'
                    : 'text-slate-500 hover:text-slate-800'
                }`}
              >
                <Sparkles className="h-3.5 w-3.5" />
                <span>Executive Theme</span>
              </button>
              <button
                type="button"
                onClick={() => setViewMode('print')}
                className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all flex items-center gap-1.5 cursor-pointer border-none ${
                  viewMode === 'print'
                    ? 'bg-white text-slate-900 shadow-2xs'
                    : 'text-slate-500 hover:text-slate-800'
                }`}
              >
                <FileText className="h-3.5 w-3.5" />
                <span>Monochrome Print</span>
              </button>
            </div>

            <div className="w-px h-6 bg-slate-200 hidden sm:block"></div>

            {/* Print & PDF Actions */}
            {localBriefUrl ? (
              <button
                type="button"
                onClick={() => {
                  pdfEventBriefGenerator.printEventBriefPDF(request, bids, changeOrders);
                }}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-slate-800 hover:bg-slate-900 border border-slate-700 text-white rounded-xl text-xs font-bold transition-all cursor-pointer shadow-3xs"
              >
                <Printer className="h-4 w-4 text-slate-200" />
                <span>Print Event Brief</span>
              </button>
            ) : (
              <button
                type="button"
                disabled
                className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-slate-100 border border-slate-200 text-slate-400 rounded-xl text-xs font-bold cursor-not-allowed shadow-3xs animate-pulse"
              >
                <RefreshCw className="h-3.5 w-3.5 animate-spin text-slate-400" />
                <span>Syncing Event Brief URL...</span>
              </button>
            )}

            <button
              type="button"
              onClick={handleExecuteDownloadPdf}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl text-xs font-bold transition-all cursor-pointer border-none shadow-3xs"
            >
              <Download className="h-4 w-4 text-indigo-100" />
              <span>Download PDF</span>
            </button>

            <button
              type="button"
              onClick={onClose}
              className="p-2 text-slate-400 hover:text-slate-600 hover:bg-slate-100 rounded-xl transition-all cursor-pointer border-none bg-transparent"
              title="Close Preview"
            >
              <X className="h-5 w-5" />
            </button>
          </div>
        </div>

        {/* Modal Scrollable Workspace simulating physical tabletop */}
        <div className="flex-1 overflow-y-auto p-4 sm:p-8 md:p-10 bg-slate-200/80 flex flex-col items-center print:bg-white print:p-0 print:m-0 print:overflow-visible">
          
          {/* Top Document Metadata Strip (Hidden on print) */}
          <div className="w-full max-w-[816px] mb-3 flex flex-wrap items-center justify-between gap-2 text-[11px] font-semibold text-slate-500 px-1 print:hidden">
            <span className="flex items-center gap-1.5">
              <FileText className="h-3.5 w-3.5 text-slate-400" />
              <span>US Letter Specification (8.5&quot; × 11&quot;) · Official Catering Brief</span>
            </span>
            <span
              className="font-mono text-slate-700 bg-white/90 px-3 py-1 rounded-md border border-slate-300/90 shadow-2xs tracking-wide whitespace-nowrap select-all"
              title={`Full System ID: ${request.id}`}
            >
              Ref: {referenceCode}
            </span>
          </div>

          {/* Simulated Physical Letter Sheet */}
          <div 
            id="printable-event-brief-container"
            className={`w-full max-w-[816px] min-h-[1056px] bg-white border transition-all duration-300 flex flex-col justify-between p-8 sm:p-12 print:border-none print:shadow-none print:p-0 print:m-0 print:w-full print:max-w-full ${
              viewMode === 'print' 
                ? 'font-serif text-neutral-900 border-neutral-400 print-friendly-styles'
                : 'font-sans text-slate-800 border-slate-300'
            }`}
            style={{ 
              aspectRatio: '8.5 / 11',
              boxShadow: '0 20px 40px -15px rgba(15, 23, 42, 0.18), 0 0 1px 1px rgba(15, 23, 42, 0.06)'
            }}
          >
            {/* Upper & Middle Sheet Content */}
            <div className="space-y-6">

              {/* SECTION 1: EXECUTIVE MASTHEAD */}
              {viewMode === 'desktop' ? (
                <div className="bg-slate-900 text-white p-6 rounded-2xl relative overflow-hidden border-l-4 border-amber-500 flex flex-col sm:flex-row sm:justify-between sm:items-center gap-4">
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-[10px] font-black uppercase text-amber-400 tracking-[0.18em]">
                        Bellevue Food Truck Network
                      </span>
                      <span className="text-slate-600">•</span>
                      <span className="text-[11px] font-mono font-bold text-slate-200 bg-slate-800 px-2 py-0.5 rounded border border-slate-700 select-all">
                        {referenceCode}
                      </span>
                    </div>
                    <h1 className="text-xl sm:text-2xl font-black tracking-tight text-white">
                      CATERING EVENT BRIEF &amp; DISPATCH DOSSIER
                    </h1>
                    <p className="text-[11px] text-slate-400 font-medium">
                      Official Event Specifications, Site Logistics &amp; Vendor Proposal Schedule
                    </p>
                  </div>
                  <div className="flex items-center gap-3 shrink-0">
                    <div className="sm:text-right text-xs bg-slate-800/90 border border-slate-700/80 rounded-xl px-4 py-2.5 space-y-1">
                      <div className="flex sm:justify-end items-center gap-1.5">
                        <span className="text-[10px] uppercase tracking-wider text-slate-400 font-semibold">Ref ID:</span>
                        <span className="font-mono font-bold text-white text-[11px] select-all">{referenceCode}</span>
                      </div>
                      <div className="flex sm:justify-end items-center gap-1.5">
                        <span className="text-[10px] uppercase tracking-wider text-slate-400 font-semibold">Issued:</span>
                        <span className="font-bold text-slate-200 text-[11px]">{generatedDateDisplay}</span>
                      </div>
                      <div className="flex sm:justify-end items-center gap-1.5">
                        <span className="text-[10px] uppercase tracking-wider text-slate-400 font-semibold">Status:</span>
                        <span className="text-amber-400 font-extrabold uppercase text-[11px]">{statusLabel}</span>
                      </div>
                    </div>

                    {/* Scannable QR Code to Live Catering Brief */}
                    <a
                      href={cateringBriefPageUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      title="Scan or click to open the live Catering Brief page"
                      className="flex flex-col items-center justify-center bg-white p-1.5 rounded-xl border border-slate-700 shadow-sm hover:ring-2 hover:ring-amber-400 transition-all shrink-0 group"
                    >
                      {qrCodeDataUrl ? (
                        <img
                          src={qrCodeDataUrl}
                          alt="Scan to open Catering Brief page"
                          className="w-16 h-16 object-contain block"
                        />
                      ) : (
                        <div className="w-16 h-16 flex items-center justify-center bg-slate-100 text-slate-400 rounded">
                          <QrCode className="w-6 h-6 animate-pulse" />
                        </div>
                      )}
                      <span className="text-[8px] font-black uppercase tracking-wider text-slate-900 mt-1 group-hover:text-indigo-600">
                        Scan Brief
                      </span>
                    </a>
                  </div>
                </div>
              ) : (
                <div className="border-b-2 border-neutral-900 pb-5 flex flex-col sm:flex-row sm:justify-between sm:items-end gap-4">
                  <div className="space-y-1">
                    <p className="text-[10px] uppercase tracking-[0.2em] text-neutral-500 font-bold font-sans">
                      Bellevue Food Truck Network · Official Dispatch Record
                    </p>
                    <h1 className="text-2xl font-bold tracking-tight text-neutral-950">
                      CATERING EVENT BRIEF
                    </h1>
                    <p className="text-xs text-neutral-600 italic">
                      Event Specifications, Operational Logistics &amp; Proposal Register
                    </p>
                  </div>
                  <div className="flex items-stretch gap-2.5 shrink-0 font-sans">
                    <div className="sm:text-right text-xs text-neutral-800 border border-neutral-900 px-3.5 py-2 space-y-0.5 bg-neutral-50/60 flex flex-col justify-center">
                      <p className="whitespace-nowrap">
                        <span className="font-semibold text-neutral-500 uppercase text-[10px] mr-1">Ref ID:</span>
                        <strong className="font-mono text-[11px] tracking-wide text-neutral-950 select-all">{referenceCode}</strong>
                      </p>
                      <p className="whitespace-nowrap">
                        <span className="font-semibold text-neutral-500 uppercase text-[10px] mr-1">Issued:</span>
                        <strong>{generatedDateDisplay}</strong>
                      </p>
                      <p className="whitespace-nowrap">
                        <span className="font-semibold text-neutral-500 uppercase text-[10px] mr-1">Status:</span>
                        <strong className="uppercase">{statusLabel}</strong>
                      </p>
                    </div>

                    {/* Scannable QR Code to Live Catering Brief (Print Mode) */}
                    <a
                      href={cateringBriefPageUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      title="Scan or click to open the live Catering Brief page"
                      className="flex flex-col items-center justify-center bg-white px-2 py-1.5 border border-neutral-900 shrink-0 hover:bg-neutral-50 transition-colors"
                    >
                      {qrCodeDataUrl ? (
                        <img
                          src={qrCodeDataUrl}
                          alt="Scan to open Catering Brief page"
                          className="w-15 h-15 object-contain block"
                        />
                      ) : (
                        <div className="w-15 h-15 flex items-center justify-center bg-neutral-100 text-neutral-400">
                          <QrCode className="w-6 h-6" />
                        </div>
                      )}
                      <span className="text-[8px] font-bold uppercase tracking-wider text-neutral-900 mt-0.5">
                        Scan Brief
                      </span>
                    </a>
                  </div>
                </div>
              )}

              {/* SECTION 2: EVENT IDENTITY & CLIENT ORGANIZER SUMMARY */}
              <div className={`p-5 rounded-xl border ${
                viewMode === 'print'
                  ? 'border-neutral-300 bg-white'
                  : 'border-slate-200 bg-slate-50/70'
              }`}>
                <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4">
                  <div className="space-y-1.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className={`px-2.5 py-0.5 rounded-md text-[10px] font-bold uppercase tracking-wider ${
                        viewMode === 'print'
                          ? 'border border-neutral-800 text-neutral-900 bg-neutral-100 font-sans'
                          : 'bg-indigo-50 text-indigo-700 border border-indigo-200/80'
                      }`}>
                        {eventCategoryLabel}
                      </span>
                      <span className={`px-2.5 py-0.5 rounded-md text-[10px] font-bold uppercase tracking-wider ${
                        viewMode === 'print'
                          ? 'border border-neutral-400 text-neutral-700 font-sans'
                          : request.status === 'AWARDED'
                          ? 'bg-purple-100 text-purple-800 border border-purple-200'
                          : request.status === 'BIDDING_OPEN'
                          ? 'bg-emerald-100 text-emerald-800 border border-emerald-200'
                          : 'bg-amber-100 text-amber-800 border border-amber-200'
                      }`}>
                        {statusLabel}
                      </span>
                    </div>

                    <h2 className={`text-xl sm:text-2xl font-black tracking-tight ${
                      viewMode === 'print' ? 'font-serif text-neutral-950' : 'text-slate-900'
                    }`}>
                      {eventHeadline}
                    </h2>

                    {request.customEventDescription && (
                      <p className="text-xs text-slate-600 leading-relaxed max-w-xl">
                        {request.customEventDescription}
                      </p>
                    )}
                  </div>

                  {/* Client Contact Box */}
                  <div className={`sm:text-right text-xs p-3.5 rounded-lg border shrink-0 min-w-[220px] ${
                    viewMode === 'print'
                      ? 'border-neutral-300 bg-neutral-50/40 font-sans'
                      : 'border-slate-200/90 bg-white shadow-2xs'
                  }`}>
                    <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 block mb-1">
                      Client &amp; Primary Organizer
                    </span>
                    <p className="font-extrabold text-sm text-slate-900">
                      {request.clientName || 'Authorized Event Organizer'}
                    </p>
                    {request.clientEmail && (
                      <p className="text-slate-600 font-medium text-[11px] mt-0.5">
                        {request.clientEmail}
                      </p>
                    )}
                    {request.clientPhone && (
                      <p className="text-slate-500 font-medium text-[11px]">
                        Tel: {request.clientPhone}
                      </p>
                    )}
                  </div>
                </div>
              </div>

              {/* SECTION 3: EXECUTIVE KPI METRICS STRIP */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                <div className={`p-3.5 rounded-xl border ${
                  viewMode === 'print'
                    ? 'border-neutral-400 bg-white font-sans'
                    : 'border-slate-200 bg-white shadow-2xs'
                }`}>
                  <div className="flex items-center gap-1.5 text-slate-400 mb-1">
                    <Users className="h-3.5 w-3.5 text-slate-500" />
                    <span className="text-[10px] uppercase font-bold tracking-wider text-slate-500">
                      Guest Count
                    </span>
                  </div>
                  <p className="text-base font-black text-slate-900">
                    {headcount > 0 ? `${headcount.toLocaleString()} Guests` : 'TBD'}
                  </p>
                  <span className="text-[10px] text-slate-500 font-medium block mt-0.5">
                    Estimated attendance
                  </span>
                </div>

                <div className={`p-3.5 rounded-xl border ${
                  viewMode === 'print'
                    ? 'border-neutral-400 bg-white font-sans'
                    : 'border-slate-200 bg-white shadow-2xs'
                }`}>
                  <div className="flex items-center gap-1.5 text-slate-400 mb-1">
                    <Award className="h-3.5 w-3.5 text-slate-500" />
                    <span className="text-[10px] uppercase font-bold tracking-wider text-slate-500">
                      Target Budget
                    </span>
                  </div>
                  <p className="text-base font-black text-slate-900">
                    {totalBudgetAmount > 0 ? `$${totalBudgetAmount.toLocaleString()}` : 'Open Quote'}
                  </p>
                  <span className="text-[10px] text-slate-500 font-medium block mt-0.5">
                    {perPersonBudgetAmount > 0 ? `~$${perPersonBudgetAmount.toLocaleString()} per guest` : 'Flexible pricing'}
                  </span>
                </div>

                <div className={`p-3.5 rounded-xl border ${
                  viewMode === 'print'
                    ? 'border-neutral-400 bg-white font-sans'
                    : 'border-slate-200 bg-white shadow-2xs'
                }`}>
                  <div className="flex items-center gap-1.5 text-slate-400 mb-1">
                    <FileText className="h-3.5 w-3.5 text-slate-500" />
                    <span className="text-[10px] uppercase font-bold tracking-wider text-slate-500">
                      Pricing Model
                    </span>
                  </div>
                  <p className="text-sm font-extrabold text-slate-900">
                    {budgetFormatLabel}
                  </p>
                  <span className="text-[10px] text-slate-500 font-medium block mt-0.5">
                    {request.min_trucks_required || request.targetTruckCount || 1} Mobile Kitchen(s)
                  </span>
                </div>

                <div className={`p-3.5 rounded-xl border ${
                  viewMode === 'print'
                    ? 'border-neutral-400 bg-white font-sans'
                    : 'border-slate-200 bg-white shadow-2xs'
                }`}>
                  <div className="flex items-center gap-1.5 text-slate-400 mb-1">
                    <Utensils className="h-3.5 w-3.5 text-slate-500" />
                    <span className="text-[10px] uppercase font-bold tracking-wider text-slate-500">
                      Beverage Scope
                    </span>
                  </div>
                  <p className="text-sm font-extrabold text-slate-900">
                    {request.drinksNeeded ? 'Drinks Included' : 'Food Service Only'}
                  </p>
                  <span className="text-[10px] text-slate-500 font-medium block mt-0.5">
                    {request.drinksNeeded ? 'Beverages requested' : 'No beverages needed'}
                  </span>
                </div>
              </div>

              {/* SECTION 4: OPERATIONAL LOGISTICS & DISPATCH SCHEDULE */}
              <div className="space-y-2.5">
                <div className={`flex items-center justify-between border-b pb-1.5 ${
                  viewMode === 'print' ? 'border-neutral-900' : 'border-slate-200'
                }`}>
                  <h3 className={`text-xs font-black uppercase tracking-wider flex items-center gap-1.5 ${
                    viewMode === 'print' ? 'text-neutral-950 font-sans' : 'text-slate-800'
                  }`}>
                    <MapPin className="h-3.5 w-3.5 text-indigo-600 print:text-black" />
                    <span>Operational Logistics &amp; Dispatch Schedule</span>
                  </h3>
                  <span className="text-[10px] font-semibold text-slate-400 uppercase tracking-wider font-sans">
                    Site &amp; Service Specifications
                  </span>
                </div>

                <div className={`grid grid-cols-1 sm:grid-cols-2 gap-4 p-4 rounded-xl border text-xs ${
                  viewMode === 'print'
                    ? 'border-neutral-300 bg-white font-sans'
                    : 'border-slate-200 bg-white'
                }`}>
                  <div className="space-y-1">
                    <span className="font-bold text-slate-400 block uppercase tracking-wider text-[10px] flex items-center gap-1">
                      <MapPin className="h-3 w-3 text-slate-400" />
                      Venue &amp; Dispatch Location
                    </span>
                    <p className="text-slate-900 font-bold text-xs leading-snug">
                      {request.locationName ? `${request.locationName} — ` : ''}
                      {request.eventAddress || 'Address pending confirmation'}
                    </p>
                    {(request.venueCity || request.venueState || request.venueZip) && (
                      <p className="text-[11px] text-slate-500">
                        {[request.venueCity, request.venueState, request.venueZip].filter(Boolean).join(', ')}
                      </p>
                    )}
                  </div>

                  <div className="space-y-1">
                    <span className="font-bold text-slate-400 block uppercase tracking-wider text-[10px] flex items-center gap-1">
                      <Calendar className="h-3 w-3 text-slate-400" />
                      Event Date &amp; Service Window
                    </span>
                    <p className="text-slate-900 font-bold text-xs">
                      {dateDisplay}
                    </p>
                    <p className="text-[11px] text-slate-600 font-medium flex items-center gap-1">
                      <Clock className="h-3 w-3 text-slate-400" />
                      <span>{timeWindowDisplay}</span>
                    </p>
                  </div>

                  <div className="space-y-1.5 sm:col-span-2 pt-2 border-t border-slate-100">
                    <span className="font-bold text-slate-400 block uppercase tracking-wider text-[10px]">
                      Dietary Accommodations &amp; Menu Preferences
                    </span>
                    {request.dietaryPreferences && request.dietaryPreferences.length > 0 ? (
                      <div className="flex flex-wrap gap-1.5">
                        {request.dietaryPreferences.map((pref, idx) => (
                          <span
                            key={idx}
                            className={`px-2.5 py-0.5 rounded-md text-[11px] font-semibold ${
                              viewMode === 'print'
                                ? 'border border-neutral-400 text-neutral-800 bg-neutral-50'
                                : 'bg-slate-100 text-slate-700 border border-slate-200'
                            }`}
                          >
                            {formatHumanLabel(pref)}
                          </span>
                        ))}
                      </div>
                    ) : (
                      <p className="text-slate-600 font-medium text-xs">
                        Standard Open Menu — No restrictive dietary requirements specified.
                      </p>
                    )}
                  </div>
                </div>
              </div>

              {/* SECTION 5: SPECIAL INSTRUCTIONS */}
              {request.specialRequests && request.specialRequests.trim() && (
                <div className={`p-4 rounded-xl border text-xs ${
                  viewMode === 'print'
                    ? 'border-neutral-900 bg-neutral-50/50 text-neutral-950 font-sans'
                    : 'border-amber-300/80 bg-amber-50/70 text-amber-950'
                }`}>
                  <div className="flex items-center gap-1.5 mb-1">
                    <Info className="h-3.5 w-3.5 text-amber-600 print:text-black shrink-0" />
                    <strong className="font-black uppercase tracking-wider text-[10px]">
                      Special Event Instructions &amp; On-Site Directives
                    </strong>
                  </div>
                  <p className="leading-relaxed text-xs pl-5">{request.specialRequests}</p>
                </div>
              )}

              {/* SECTION 6: AWARDED VENDOR SECTION (If contract secured) */}
              {isAwarded && winningBid && (
                <div className={`p-5 rounded-xl border ${
                  viewMode === 'print'
                    ? 'border-2 border-neutral-900 bg-white text-neutral-950 font-sans'
                    : 'border-2 border-purple-400 bg-purple-50/40 text-slate-900'
                }`}>
                  <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
                    <div className="space-y-1">
                      <span className={`text-[10px] font-black uppercase tracking-wider inline-flex items-center gap-1 ${
                        viewMode === 'print' ? 'text-neutral-950' : 'text-purple-700'
                      }`}>
                        <CheckCircle2 className="h-3.5 w-3.5" />
                        <span>Contract Awarded &amp; Locked-In Vendor Partner</span>
                      </span>
                      <h4 className="text-lg font-black text-slate-900">{winningBid.truckName}</h4>
                      <p className="text-xs text-slate-600 font-medium">
                        Cuisine Specialty: <strong>{winningBid.vendorCuisine || 'Certified Mobile Kitchen'}</strong>
                        {winningBid.selectedPackageTierName ? ` • Selected Package: ${winningBid.selectedPackageTierName}` : ''}
                      </p>
                    </div>
                    <div className="sm:text-right bg-white px-4 py-2.5 rounded-lg border border-purple-200/80 print:border-neutral-400">
                      <span className="text-[10px] uppercase font-bold text-slate-400 block tracking-wider">
                        Contracted Subtotal
                      </span>
                      <strong className="text-xl font-black text-slate-900">
                        ${(winningBid.totalBidAmount || 0).toLocaleString()}
                      </strong>
                      {winningBid.perPersonRate ? (
                        <span className="text-[10px] text-slate-500 font-semibold block">
                          ${winningBid.perPersonRate.toLocaleString()} / guest
                        </span>
                      ) : null}
                    </div>
                  </div>
                  <p className="text-[11px] text-slate-500 mt-3 pt-2.5 border-t border-purple-200/60 print:border-neutral-200">
                    <strong>Dispatch Arrival Guarantee:</strong> Assigned mobile kitchen is scheduled to arrive on-site at least 45 minutes prior to service start time for staging, safety check, and prep.
                  </p>
                </div>
              )}

              {/* SECTION 7: CHANGE ORDERS / CONTRACT MODIFICATIONS */}
              {isAwarded && approvedCOs.length > 0 && (
                <div className="space-y-2">
                  <div className={`flex items-center justify-between border-b pb-1.5 ${
                    viewMode === 'print' ? 'border-neutral-900' : 'border-slate-200'
                  }`}>
                    <h4 className={`text-xs font-black uppercase tracking-wider ${
                      viewMode === 'print' ? 'text-neutral-950 font-sans' : 'text-slate-800'
                    }`}>
                      Approved Change Orders &amp; Contract Amendments
                    </h4>
                  </div>
                  <div className="overflow-x-auto rounded-lg border border-slate-200 print:border-neutral-400 font-sans">
                    <table className="w-full text-left text-xs border-collapse">
                      <thead>
                        <tr className={`border-b ${viewMode === 'print' ? 'border-neutral-900 bg-neutral-100' : 'border-slate-200 bg-slate-50'}`}>
                          <th className="py-2 px-3 font-bold uppercase text-[10px] text-slate-600">Amendment</th>
                          <th className="py-2 px-3 font-bold uppercase text-[10px] text-slate-600">Scope Description</th>
                          <th className="py-2 px-3 font-bold uppercase text-[10px] text-slate-600 text-right">Net Delta</th>
                          <th className="py-2 px-3 font-bold uppercase text-[10px] text-slate-600 text-right">Revised Total</th>
                          <th className="py-2 px-3 font-bold uppercase text-[10px] text-slate-600 text-right">Status</th>
                        </tr>
                      </thead>
                      <tbody>
                        {approvedCOs.map(co => (
                          <tr key={co.id} className="border-b border-slate-100 last:border-none">
                            <td className="py-2 px-3 font-bold text-slate-900">CO #{co.changeOrderNumber}</td>
                            <td className="py-2 px-3 text-slate-600">
                              {co.explanationNotes || formatHumanLabel(co.reasonCode, 'Scope Adjustment')}
                            </td>
                            <td className="py-2 px-3 text-right font-semibold text-slate-800">
                              {(co.deltaAmount || 0) >= 0
                                ? `+$${(co.deltaAmount || 0).toLocaleString()}`
                                : `-$${Math.abs(co.deltaAmount || 0).toLocaleString()}`}
                            </td>
                            <td className="py-2 px-3 text-right font-extrabold text-slate-900">
                              ${(co.adjustedContractTotal || 0).toLocaleString()}
                            </td>
                            <td className="py-2 px-3 text-right text-[10px] font-bold uppercase text-emerald-700">
                              {co.status === 'CLIENT_APPROVED' ? 'Approved' : formatHumanLabel(co.status)}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}

              {/* SECTION 8: DETAILED BID COMPARISON POOL */}
              <div className="space-y-2.5">
                <div className={`flex items-center justify-between border-b pb-1.5 ${
                  viewMode === 'print' ? 'border-neutral-900' : 'border-slate-200'
                }`}>
                  <h4 className={`text-xs font-black uppercase tracking-wider ${
                    viewMode === 'print' ? 'text-neutral-950 font-sans' : 'text-slate-800'
                  }`}>
                    Submitted Food Truck Proposals ({bids.length})
                  </h4>
                  <span className="text-[10px] font-semibold text-slate-400 uppercase tracking-wider font-sans">
                    Vendor Comparison Schedule
                  </span>
                </div>

                {bids.length === 0 ? (
                  <div className={`p-4 rounded-xl border text-xs flex items-center justify-between ${
                    viewMode === 'print'
                      ? 'border-neutral-300 bg-neutral-50/40 text-neutral-700 font-sans'
                      : 'border-slate-200 bg-slate-50/60 text-slate-600'
                  }`}>
                    <div>
                      <p className="font-bold text-slate-800">Awaiting Vendor Proposals</p>
                      <p className="text-[11px] text-slate-500 mt-0.5">
                        This catering brief has been registered. As certified food trucks submit proposals, their itemized rates will populate here automatically.
                      </p>
                    </div>
                    <span className="px-2.5 py-1 rounded-md text-[10px] font-bold uppercase tracking-wider bg-white border border-slate-200 text-slate-600 shrink-0 ml-4">
                      {statusLabel}
                    </span>
                  </div>
                ) : (
                  <div className="overflow-x-auto rounded-lg border border-slate-200 print:border-neutral-400 font-sans">
                    <table className="w-full text-left text-xs border-collapse">
                      <thead>
                        <tr className={`border-b ${viewMode === 'print' ? 'border-neutral-900 bg-neutral-100' : 'border-slate-200 bg-slate-50'}`}>
                          <th className="py-2 px-3 font-bold uppercase text-[10px] text-slate-600">Food Truck Vendor</th>
                          <th className="py-2 px-3 font-bold uppercase text-[10px] text-slate-600">Cuisine Profile</th>
                          <th className="py-2 px-3 font-bold uppercase text-[10px] text-slate-600 text-right">Proposed Total</th>
                          <th className="py-2 px-3 font-bold uppercase text-[10px] text-slate-600 text-right">Service Speed</th>
                          <th className="py-2 px-3 font-bold uppercase text-[10px] text-slate-600 text-right">Proposal Status</th>
                        </tr>
                      </thead>
                      <tbody>
                        {bids.map(bid => {
                          const isSelected = bid.status === 'SELECTED' || request.awardedBidId === bid.id;
                          return (
                            <tr
                              key={bid.id}
                              className={`border-b last:border-none ${
                                viewMode === 'print' ? 'border-neutral-200' : 'border-slate-100'
                              } ${isSelected ? 'bg-purple-50/40 font-semibold' : ''}`}
                            >
                              <td className="py-2.5 px-3 font-bold text-slate-900">
                                {bid.truckName}
                              </td>
                              <td className="py-2.5 px-3 text-slate-600">
                                {formatHumanLabel(bid.vendorCuisine, 'Mobile Kitchen')}
                              </td>
                              <td className="py-2.5 px-3 text-right font-extrabold text-slate-900">
                                ${(bid.totalBidAmount || 0).toLocaleString()}
                                {bid.perPersonRate ? (
                                  <span className="text-[10px] font-medium text-slate-500 block">
                                    ${bid.perPersonRate.toLocaleString()} / guest
                                  </span>
                                ) : null}
                              </td>
                              <td className="py-2.5 px-3 text-right text-slate-600 font-medium">
                                {bid.servingsPerHourRate ? `${bid.servingsPerHourRate} guests/hr` : 'Standard'}
                              </td>
                              <td className="py-2.5 px-3 text-right uppercase text-[10px]">
                                <span className={`px-2 py-0.5 rounded font-bold ${
                                  isSelected
                                    ? 'bg-purple-100 text-purple-800 print:border print:border-neutral-900'
                                    : isAwarded
                                    ? 'text-slate-400'
                                    : 'bg-emerald-50 text-emerald-700'
                                }`}>
                                  {isSelected ? 'Awarded' : isAwarded ? 'Not Selected' : 'Active Proposal'}
                                </span>
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>

            </div>

            {/* SECTION 9: OFFICIAL SIGN-OFF & COMPLIANCE FOOTER */}
            <div className="pt-6 border-t border-slate-200 print:border-neutral-400 mt-8 font-sans space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-6 text-[11px] text-slate-600">
                <div className="border-b border-slate-300 print:border-neutral-500 pb-1.5 flex justify-between items-end">
                  <span className="text-[10px] uppercase font-bold tracking-wider text-slate-400">
                    Client / Authorized Signature
                  </span>
                  <span className="text-[10px] text-slate-400 italic">Sign or Approve Digitally</span>
                </div>
                <div className="border-b border-slate-300 print:border-neutral-500 pb-1.5 flex justify-between items-end">
                  <span className="text-[10px] uppercase font-bold tracking-wider text-slate-400">
                    Date of Authorization
                  </span>
                  <span className="text-[10px] text-slate-500 font-mono">{generatedDateDisplay}</span>
                </div>
              </div>

              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-[10px] text-slate-400">
                <p>
                  &copy; {new Date().getFullYear()} Community Food Trucks. Official Event Brief generated by Community Food Trucks. All contracted services are subject to verified vendor insurance, health permits, and municipal fire safety compliance.
                </p>
                <span className="font-mono font-semibold text-slate-500 shrink-0">
                  Doc Ref: {referenceCode} · Page 1 of 1
                </span>
              </div>
            </div>
          </div>

        </div>

        {/* Modal Footer Controls */}
        <div className="bg-white border-t border-slate-200 px-6 py-4 flex items-center justify-between print:hidden">
          <p className="text-[11px] text-slate-500">
            Select <strong className="text-slate-700">Print Event Brief</strong> or <strong className="text-slate-700">Download PDF</strong> to export a high-resolution vector copy.
          </p>
          <button
            onClick={onClose}
            className="px-5 py-2 bg-slate-800 hover:bg-slate-700 text-white rounded-xl text-xs font-bold transition-all cursor-pointer border-none shadow-3xs"
          >
            Close Print Preview
          </button>
        </div>
      </div>
    </div>,
    document.body
  );
}
