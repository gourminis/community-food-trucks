import React, { useState, useEffect } from 'react';
import { 
  Plus, Search, Filter, Zap, Share2, Eye, Calendar, MapPin, Users, 
  DollarSign, CheckCircle2, XCircle, Clock, Trash2, ArrowRight, LayoutGrid, 
  List, Calculator, ExternalLink, RefreshCw, AlertCircle, ChevronDown, Check,
  Archive, Sparkles, TrendingUp, Send, MessageSquare, Edit3, Building, ShieldCheck, X,
  QrCode, Lock, ChevronLeft, ChevronRight, FileText, Copy, CreditCard
} from 'lucide-react';
import { ManualLead, ManualQuote, ManualLeadStatus, CateringDispatch, CateringInvoice } from '../../types';
import { cateringService } from '../../services/cateringService';
import { QuickLogLeadModal } from './QuickLogLeadModal';
import { RapidQuoteCompilerModal } from './RapidQuoteCompilerModal';
import { QuoteSharingModal } from './QuoteSharingModal';
import { PublicQuotePortalModal } from './PublicQuotePortalModal';
import { SavedPackagesCRUDManager } from './SavedPackagesCRUDManager';
import { CateringInvoiceModal } from './CateringInvoiceModal';

interface ManualLeadsPipelineTabProps {
  truckId: string;
  onlyQrLeads?: boolean;
  onOpenCommitmentCalendar?: () => void;
  onPipelineUpdated?: () => void;
}

type PipelineSourceFilter = 'ALL_UNIFIED' | 'MANUAL_ONLY' | 'MARKETPLACE_ONLY' | 'QR_ONLY';
type StageFilter = 'ALL' | 'NEW_LEAD' | 'QUOTE_SENT' | 'REVIEWS' | 'WON' | 'ARCHIVED';

export function ManualLeadsPipelineTab({ truckId, onlyQrLeads = false, onOpenCommitmentCalendar, onPipelineUpdated }: ManualLeadsPipelineTabProps) {
  const [leads, setLeads] = useState<ManualLead[]>([]);
  const [quotes, setQuotes] = useState<ManualQuote[]>([]);
  const [invoices, setInvoices] = useState<CateringInvoice[]>([]);
  const [dispatches, setDispatches] = useState<CateringDispatch[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');
  const [viewMode, setViewMode] = useState<'KANBAN' | 'LIST' | 'CALENDAR'>('KANBAN');
  const [calendarMonth, setCalendarMonth] = useState<Date>(new Date());
  const [hoveredCalendarLeadId, setHoveredCalendarLeadId] = useState<string | null>(null);
  const hoverCloseTimeoutRef = React.useRef<ReturnType<typeof setTimeout> | null>(null);

  const handleLeadMouseEnter = (leadId: string) => {
    if (hoverCloseTimeoutRef.current) {
      clearTimeout(hoverCloseTimeoutRef.current);
      hoverCloseTimeoutRef.current = null;
    }
    setHoveredCalendarLeadId(leadId);
  };

  const handleLeadMouseLeave = () => {
    if (hoverCloseTimeoutRef.current) {
      clearTimeout(hoverCloseTimeoutRef.current);
    }
    hoverCloseTimeoutRef.current = setTimeout(() => {
      setHoveredCalendarLeadId(null);
    }, 140);
  };
  
  // High-Density Pipeline Filters
  const [sourceFilter, setSourceFilter] = useState<PipelineSourceFilter>('MANUAL_ONLY');
  const [stageFilter, setStageFilter] = useState<StageFilter>('ALL');

  // Modal & Note States
  const [showQuickLogModal, setShowQuickLogModal] = useState(false);
  const [showPackageCRUDModal, setShowPackageCRUDModal] = useState(false);
  const [compilerTargetLead, setCompilerTargetLead] = useState<ManualLead | null>(null);
  const [sharingTargetQuote, setSharingTargetQuote] = useState<ManualQuote | null>(null);
  const [previewUuid, setPreviewUuid] = useState<string | null>(null);
  const [editingNoteLeadId, setEditingNoteLeadId] = useState<string | null>(null);
  const [tempNoteText, setTempNoteText] = useState('');
  const [successToastQuote, setSuccessToastQuote] = useState<ManualQuote | null>(null);
  const [leadToDeleteId, setLeadToDeleteId] = useState<string | null>(null);

  // Unified Invoice & Square Sync States
  const [activeInvoiceModal, setActiveInvoiceModal] = useState<CateringInvoice | null>(null);
  const [openingInvoiceQuoteId, setOpeningInvoiceQuoteId] = useState<string | null>(null);
  const [sendingSquareQuoteId, setSendingSquareQuoteId] = useState<string | null>(null);
  const [squareActionToast, setSquareActionToast] = useState<{
    type: 'success' | 'error';
    message: string;
    paymentUrl?: string;
    squareInvoiceId?: string;
  } | null>(null);
  const [copiedSquareQuoteId, setCopiedSquareQuoteId] = useState<string | null>(null);

  const loadPipelineData = async () => {
    setLoading(true);
    try {
      const [fetchedLeads, fetchedQuotes, fetchedDispatches, fetchedInvoices] = await Promise.all([
        cateringService.getManualLeadsForTruck(truckId),
        cateringService.getManualQuotesForTruck(truckId),
        cateringService.getDispatchesForTruck(truckId),
        cateringService.getInvoicesForTruck(truckId),
      ]);
      setLeads(fetchedLeads);
      setQuotes(fetchedQuotes);
      setDispatches(fetchedDispatches);
      setInvoices(fetchedInvoices);

      // Reconcile unpaid Square invoices on load without user delay
      cateringService.reconcileUnpaidSquareInvoices(truckId).then(res => {
        if (res && res.invoices && res.invoices.length > 0) {
          setInvoices(prev => {
            const map = new Map(prev.map(i => [i.id, i]));
            res.invoices.forEach(r => map.set(r.id, r));
            return Array.from(map.values());
          });
        }
      }).catch(err => console.warn('Square status reconciliation skipped:', err));
    } catch (err) {
      console.error('Failed to load manual leads and quotes:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (truckId) {
      loadPipelineData();
    }
  }, [truckId]);

  const handleLeadCreated = (createdLead: ManualLead, openCompiler: boolean) => {
    setLeads(prev => [createdLead, ...prev]);
    if (openCompiler) {
      setCompilerTargetLead(createdLead);
    }
    onPipelineUpdated?.();
  };

  const handleQuoteGenerated = async (createdQuote: ManualQuote) => {
    setQuotes(prev => [createdQuote, ...prev.filter(q => q.id !== createdQuote.id)]);
    setLeads(prev => prev.map(l => l.id === createdQuote.leadId ? { ...l, status: 'QUOTE_SENT' } : l));
    setSharingTargetQuote(createdQuote);
    setSuccessToastQuote(createdQuote);
    onPipelineUpdated?.();

    // Also keep any existing local invoice/estimate record in sync with the newly compiled quote
    const matchedLead = leads.find(l => l.id === createdQuote.leadId);
    const existingInv = matchedLead ? getInvoiceForLeadQuote(matchedLead.id, createdQuote.id) : undefined;
    if (matchedLead && existingInv) {
      try {
        const syncedInv = await cateringService.getOrCreateInvoiceForManualQuote(matchedLead, createdQuote);
        setInvoices(prev => [syncedInv, ...prev.filter(i => i.id !== syncedInv.id)]);
      } catch (e) {
        // non-fatal
      }
    }
  };

  const handleUpdateStatus = async (leadId: string, newStatus: ManualLeadStatus) => {
    setLeads(prev => prev.map(l => l.id === leadId ? { ...l, status: newStatus } : l));
    try {
      await cateringService.updateLeadStatus(leadId, newStatus);
      // If moved to WON and a quote exists, upgrade the local invoice record to Official Invoice mode (without auto-triggering Square)
      if (newStatus === 'WON') {
        const targetLead = leads.find(l => l.id === leadId);
        const targetQuote = quotes.find(q => q.leadId === leadId);
        if (targetLead && targetQuote) {
          const officialInv = await cateringService.getOrCreateInvoiceForManualQuote(
            { ...targetLead, status: 'WON' },
            targetQuote,
            { forceOfficialInvoice: true }
          );
          setInvoices(prev => [officialInv, ...prev.filter(i => i.id !== officialInv.id)]);
        }
      }
      onPipelineUpdated?.();
    } catch (err: any) {
      console.error('Failed to update lead status:', err);
      setSquareActionToast({
        type: 'error',
        message: `Failed to update status: ${err?.message || 'Database error'}`,
      });
    }
  };

  const handleSaveNote = async (leadId: string) => {
    const noteToSave = tempNoteText;
    setLeads(prev => prev.map(l => l.id === leadId ? { ...l, internalNotes: noteToSave } : l));
    setEditingNoteLeadId(null);
    try {
      await cateringService.updateManualLeadNotes(leadId, noteToSave);
      onPipelineUpdated?.();
    } catch (err: any) {
      console.error('Failed to save internal note:', err);
      setSquareActionToast({
        type: 'error',
        message: `Failed to save note: ${err?.message || 'Database error'}`,
      });
    }
  };

  const confirmDeleteLead = async () => {
    if (!leadToDeleteId) return;
    const targetId = leadToDeleteId;
    setLeadToDeleteId(null);

    const removedQuoteIds = new Set(
      quotes.filter(q => q.leadId === targetId || q.id === targetId).map(q => q.id)
    );
    setLeads(prev => prev.filter(l => l.id !== targetId));
    setQuotes(prev => prev.filter(q => q.leadId !== targetId && q.id !== targetId));
    setInvoices(prev =>
      prev.filter(
        inv =>
          inv.requestId !== targetId &&
          !(inv.bidId && removedQuoteIds.has(inv.bidId)) &&
          !(inv.id && removedQuoteIds.has(inv.id.replace(/^inv-mq-/, '')))
      )
    );

    try {
      await cateringService.deleteManualLead(targetId);
      onPipelineUpdated?.();
    } catch (err: any) {
      console.error('Failed to delete manual lead:', err);
      setSquareActionToast({
        type: 'error',
        message: `Failed to delete lead: ${err?.message || 'Database error'}`,
      });
    }
  };

  const handleDeleteLead = (leadId: string) => {
    setLeadToDeleteId(leadId);
  };

  const getQuoteForLead = (leadId: string): ManualQuote | undefined => {
    return quotes.find(q => q.leadId === leadId);
  };

  const getInvoiceForLeadQuote = (leadId: string, quoteId?: string): CateringInvoice | undefined => {
    return invoices.find(
      inv =>
        (quoteId && (inv.bidId === quoteId || inv.id === `inv-mq-${quoteId}`)) ||
        inv.requestId === leadId
    );
  };

  const handleOpenInvoiceOrEstimate = async (lead: ManualLead, quote: ManualQuote) => {
    setOpeningInvoiceQuoteId(quote.id);
    try {
      const existingInv = getInvoiceForLeadQuote(lead.id, quote.id);
      if (existingInv && !(existingInv as any)._isUnsavedDraft) {
        setActiveInvoiceModal(existingInv);
        return;
      }
      const isOfficial = lead.status === 'WON' || quote.status === 'ACCEPTED' || Boolean((quote as any).isSentToSquare) || Boolean((quote as any).squareInvoiceId) || Boolean((quote as any).externalInvoiceId);
      const inv = await cateringService.getOrCreateInvoiceForManualQuote(lead, quote, {
        forceOfficialInvoice: isOfficial,
        persistImmediately: false,
      });
      if (!(inv as any)._isUnsavedDraft) {
        setInvoices(prev => [inv, ...prev.filter(i => i.id !== inv.id)]);
      }
      setActiveInvoiceModal(inv);
    } catch (err: any) {
      console.error('Failed to open manual quote invoice/estimate:', err);
      setSquareActionToast({
        type: 'error',
        message: `Could not open invoice/estimate: ${err?.message || 'Error'}`,
      });
    } finally {
      setOpeningInvoiceQuoteId(null);
    }
  };

  const handleSendToSquareInvoice = async (lead: ManualLead, quote: ManualQuote) => {
    setSendingSquareQuoteId(quote.id);
    try {
      const inv = await cateringService.getOrCreateInvoiceForManualQuote(lead, quote, {
        forceOfficialInvoice: true,
      });
      const { invoice: syncedInv, syncResult } = await cateringService.transferInvoiceToSquare(
        inv,
        undefined,
        { forceResync: true }
      );
      setInvoices(prev => [syncedInv, ...prev.filter(i => i.id !== syncedInv.id)]);
      setQuotes(prev =>
        prev.map(q =>
          q.id === quote.id
            ? {
                ...q,
                isSentToSquare: true,
                squareInvoiceId: syncResult.squareInvoiceId || (syncedInv as any).squareInvoiceId || q.squareInvoiceId,
                squarePaymentUrl: syncedInv.externalPaymentUrl || syncResult.paymentUrl || q.squarePaymentUrl,
                externalPaymentUrl: syncedInv.externalPaymentUrl || syncResult.paymentUrl || q.externalPaymentUrl,
              }
            : q
        )
      );
      setSquareActionToast({
        type: 'success',
        message: `Square Invoice (${syncResult.squareInvoiceId}) & Payment Link generated for ${syncedInv.clientName}!`,
        paymentUrl: syncedInv.externalPaymentUrl || syncResult.paymentUrl,
        squareInvoiceId: syncResult.squareInvoiceId,
      });
    } catch (err: any) {
      console.error('Failed to send manual quote to Square Invoice:', err);
      setSquareActionToast({
        type: 'error',
        message: `Square Invoice error: ${err?.message || 'Could not transfer to Square'}`,
      });
    } finally {
      setSendingSquareQuoteId(null);
    }
  };

  const handleInvoiceUpdatedFromModal = (updatedInv: CateringInvoice) => {
    setActiveInvoiceModal(updatedInv);
    if (!(updatedInv as any)._isUnsavedDraft) {
      setInvoices(prev => [updatedInv, ...prev.filter(i => i.id !== updatedInv.id)]);
    }
    // Sync local leads & quotes state with any edited details from the modal
    setQuotes(prev =>
      prev.map(q =>
        q.id === updatedInv.bidId || q.leadId === updatedInv.requestId
          ? {
              ...q,
              clientName: updatedInv.clientName || q.clientName,
              clientEmail: updatedInv.clientEmail || q.clientEmail,
              clientPhone: updatedInv.clientPhone || q.clientPhone,
              eventLocation: updatedInv.eventAddress || q.eventLocation,
              eventDate: updatedInv.eventDate || q.eventDate,
              guestCount: updatedInv.headcount || q.guestCount,
              taxRatePct: updatedInv.taxRatePct,
              taxJurisdictionName: updatedInv.taxJurisdictionName || q.taxJurisdictionName,
              taxJurisdictionCode: updatedInv.taxJurisdictionCode || q.taxJurisdictionCode,
              taxAmount: updatedInv.taxAmount,
              totalAmount: updatedInv.totalAmount,
              isSentToSquare: updatedInv.isSentToSquare || Boolean(updatedInv.erpSync?.square?.externalInvoiceId || (updatedInv as any).squareInvoiceId || updatedInv.externalPaymentUrl) || q.isSentToSquare,
              squareInvoiceId: updatedInv.erpSync?.square?.externalInvoiceId || (updatedInv as any).squareInvoiceId || updatedInv.externalInvoiceId || q.squareInvoiceId,
              squarePaymentUrl: updatedInv.squarePaymentUrl || updatedInv.externalPaymentUrl || updatedInv.erpSync?.square?.paymentUrl || q.squarePaymentUrl,
              externalPaymentUrl: updatedInv.externalPaymentUrl || updatedInv.squarePaymentUrl || updatedInv.erpSync?.square?.paymentUrl || q.externalPaymentUrl,
              paymentStatus: updatedInv.paymentStatus || q.paymentStatus,
              tags: updatedInv.tags || q.tags,
            }
          : q
      )
    );
    setLeads(prev =>
      prev.map(l =>
        l.id === updatedInv.requestId
          ? {
              ...l,
              clientName: updatedInv.clientName || l.clientName,
              clientEmail: updatedInv.clientEmail || l.clientEmail,
              clientPhone: updatedInv.clientPhone || l.clientPhone,
              eventLocation: updatedInv.eventAddress || l.eventLocation,
              eventDate: updatedInv.eventDate || l.eventDate,
              guestCount: updatedInv.headcount || l.guestCount,
              taxRatePct: updatedInv.taxRatePct,
              jurisdictionName: updatedInv.taxJurisdictionName || l.jurisdictionName,
              locationCode: updatedInv.taxJurisdictionCode || l.locationCode,
            }
          : l
      )
    );
  };

  // KPI Calculations
  const activeLeads = leads.filter(l => l.status !== 'ARCHIVED' && l.status !== 'LOST');
  const totalLeadsCount = leads.length;

  const totalPipelineValue = quotes
    .filter(q => q.status !== 'DECLINED' && q.status !== 'ARCHIVED')
    .reduce((sum, q) => sum + q.totalAmount, 0);

  const wonLeads = leads.filter(l => l.status === 'WON');
  const wonCount = wonLeads.length;
  const winRatePct = totalLeadsCount > 0 ? Math.round((wonCount / totalLeadsCount) * 100) : 0;
  
  const avgDealValue = quotes.length > 0 
    ? Math.round(quotes.reduce((sum, q) => sum + q.totalAmount, 0) / quotes.length) 
    : 0;

  // Filtered Leads
  const filteredLeads = leads.filter(lead => {
    // QR-only filter
    if (onlyQrLeads && lead.leadSource !== 'qr_scan') return false;

    // Stage Filter
    if (stageFilter === 'NEW_LEAD' && lead.status !== 'NEW_LEAD') return false;
    if (stageFilter === 'QUOTE_SENT' && lead.status !== 'QUOTE_SENT' && lead.status !== 'QUOTED') return false;
    if (stageFilter === 'REVIEWS' && lead.status !== 'REVIEWS') return false;
    if (stageFilter === 'WON' && lead.status !== 'WON') return false;
    if (stageFilter === 'ARCHIVED' && lead.status !== 'ARCHIVED' && lead.status !== 'LOST') return false;

    // Search query
    if (!searchQuery.trim()) return true;
    const q = searchQuery.toLowerCase();
    return (
      lead.clientName.toLowerCase().includes(q) ||
      lead.clientEmail.toLowerCase().includes(q) ||
      lead.eventLocation.toLowerCase().includes(q) ||
      lead.eventType.toLowerCase().includes(q) ||
      (lead.internalNotes && lead.internalNotes.toLowerCase().includes(q))
    );
  });

  // Helper to categorize lead statuses into the 5 primary columns
  const columnNew = filteredLeads.filter(l => l.status === 'NEW_LEAD');
  const columnSent = filteredLeads.filter(l => l.status === 'QUOTE_SENT' || l.status === 'QUOTED');
  const columnReviews = filteredLeads.filter(l => l.status === 'REVIEWS');
  const columnWon = filteredLeads.filter(l => l.status === 'WON');
  const columnArchived = filteredLeads.filter(l => l.status === 'ARCHIVED' || l.status === 'LOST');

  return (
    <div className="space-y-6">
      {/* Top Banner & Action Controls */}
      <div className={`p-5 rounded-2xl shadow-lg border flex flex-col md:flex-row items-start md:items-center justify-between gap-4 ${
        onlyQrLeads
          ? 'bg-gradient-to-r from-slate-950 via-slate-900 to-amber-950 text-white border-amber-500/40'
          : 'bg-slate-900 text-white border-slate-800'
      }`}>
        <div>
          <div className="flex items-center gap-2">
            <h3 className="text-lg font-black tracking-tight flex items-center gap-2">
              {onlyQrLeads ? (
                <>
                  <Lock className="w-5 h-5 text-emerald-400" />
                  <span>Private QR Code Catering Leads</span>
                </>
              ) : (
                <span>Manual CRM Pipeline Dashboard</span>
              )}
            </h3>
            <span className={`px-2.5 py-0.5 text-[10px] font-black rounded-full uppercase tracking-wide ${
              onlyQrLeads ? 'bg-emerald-500 text-slate-950' : 'bg-amber-500 text-slate-950'
            }`}>
              {onlyQrLeads ? '100% Truck Exclusive' : 'High Density'}
            </span>
          </div>
          <p className="text-xs text-slate-300 mt-0.5">
            {onlyQrLeads
              ? 'Leads captured exclusively when customers scan your Book Catering QR posters. These leads are never shared with competing food trucks.'
              : 'Track phone, email & DM bids across Quote Sent, Client Reviews, Won Bookings & Archives.'}
          </p>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            onClick={() => setShowPackageCRUDModal(true)}
            className="px-3.5 py-2.5 bg-slate-800 hover:bg-slate-700 text-amber-400 font-bold text-xs rounded-xl shadow-md transition-all flex items-center gap-1.5 cursor-pointer border border-slate-700"
          >
            <span>📦 Manage Menu Packages</span>
          </button>
          <button
            onClick={() => setShowQuickLogModal(true)}
            className="px-4 py-2.5 bg-amber-500 hover:bg-amber-400 text-slate-950 font-black text-xs rounded-xl shadow-md transition-all flex items-center gap-1.5 cursor-pointer"
          >
            <Zap className="w-4 h-4 fill-slate-950 text-slate-950" />
            <span>+ Quick-Log Phone/DM Inquiry</span>
          </button>
        </div>
      </div>

      {/* KPI Stats Grid */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
        <div className="p-4 bg-white border border-slate-200 rounded-2xl shadow-2xs">
          <div className="flex items-center justify-between text-slate-400">
            <p className="text-[10px] font-bold uppercase tracking-wider">Active Pipeline Value</p>
            <DollarSign className="w-4 h-4 text-amber-500" />
          </div>
          <p className="text-2xl font-black text-slate-950 mt-1">${totalPipelineValue.toLocaleString()}</p>
          <p className="text-[10px] text-slate-500 font-medium mt-0.5">{activeLeads.length} active opportunities</p>
        </div>

        <div className="p-4 bg-white border border-slate-200 rounded-2xl shadow-2xs">
          <div className="flex items-center justify-between text-slate-400">
            <p className="text-[10px] font-bold uppercase tracking-wider">Quotes Dispatched</p>
            <Send className="w-4 h-4 text-blue-500" />
          </div>
          <p className="text-2xl font-black text-slate-950 mt-1">{quotes.length}</p>
          <p className="text-[10px] text-slate-500 font-medium mt-0.5">Total compiled proposals</p>
        </div>

        <div className="p-4 bg-white border border-slate-200 rounded-2xl shadow-2xs">
          <div className="flex items-center justify-between text-slate-400">
            <p className="text-[10px] font-bold uppercase tracking-wider">Proposal Win Rate</p>
            <TrendingUp className="w-4 h-4 text-emerald-500" />
          </div>
          <p className="text-2xl font-black text-emerald-600 mt-1">{winRatePct}%</p>
          <p className="text-[10px] text-slate-500 font-medium mt-0.5">{wonCount} confirmed bookings</p>
        </div>

        <div className="p-4 bg-white border border-slate-200 rounded-2xl shadow-2xs">
          <div className="flex items-center justify-between text-slate-400">
            <p className="text-[10px] font-bold uppercase tracking-wider">Avg Deal Size</p>
            <Calculator className="w-4 h-4 text-indigo-500" />
          </div>
          <p className="text-2xl font-black text-slate-950 mt-1">${avgDealValue.toLocaleString()}</p>
          <p className="text-[10px] text-slate-500 font-medium mt-0.5">Per catering proposal</p>
        </div>
      </div>

      {/* Stage Filters & View Controls */}
      <div className="space-y-3 p-3 bg-white border border-slate-200 rounded-2xl shadow-2xs">
        <div className="flex flex-col lg:flex-row items-stretch lg:items-center justify-between gap-3">
          {/* Source Toggle */}
          <div className="flex items-center bg-slate-100 p-1 rounded-xl border border-slate-200 shrink-0">
            <button
              onClick={() => setSourceFilter('MANUAL_ONLY')}
              className={`px-3 py-1.5 text-xs font-bold rounded-lg transition-all flex items-center gap-1.5 ${
                sourceFilter === 'MANUAL_ONLY' ? 'bg-amber-500 text-slate-950 font-black shadow-2xs' : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <Zap className="w-3.5 h-3.5 fill-slate-950" />
              <span>Manual Leads ({leads.length})</span>
            </button>

            <button
              onClick={() => setSourceFilter('MARKETPLACE_ONLY')}
              className={`px-3 py-1.5 text-xs font-bold rounded-lg transition-all flex items-center gap-1.5 ${
                sourceFilter === 'MARKETPLACE_ONLY' ? 'bg-slate-900 text-white shadow-2xs' : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <Sparkles className="w-3.5 h-3.5 text-amber-400" />
              <span>Marketplace RFPs ({dispatches.length})</span>
            </button>

            <button
              onClick={() => setSourceFilter('ALL_UNIFIED')}
              className={`px-3 py-1.5 text-xs font-bold rounded-lg transition-all flex items-center gap-1.5 ${
                sourceFilter === 'ALL_UNIFIED' ? 'bg-slate-900 text-white shadow-2xs' : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <Building className="w-3.5 h-3.5 text-indigo-400" />
              <span>Unified All-Source ({leads.length + dispatches.length})</span>
            </button>
          </div>

          {/* Search Box */}
          <div className="relative flex-1 max-w-md">
            <input
              type="text"
              placeholder="Search by client, email, city, or event notes..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full pl-8 pr-3 py-1.5 bg-slate-50 border border-slate-200 rounded-xl text-xs font-medium text-slate-900 focus:bg-white focus:outline-none focus:ring-2 focus:ring-amber-500"
            />
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-2.5" />
          </div>

          {/* View Mode Toggle */}
          <div className="flex items-center gap-2 justify-end shrink-0">
            <button
              onClick={loadPipelineData}
              className="p-1.5 text-slate-500 hover:text-slate-900 bg-slate-50 border border-slate-200 rounded-xl"
              title="Refresh pipeline"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            </button>

            <div className="flex items-center bg-slate-100 p-0.5 rounded-xl border border-slate-200">
              <button
                onClick={() => setViewMode('KANBAN')}
                className={`px-3 py-1 text-xs font-bold rounded-lg transition-all flex items-center gap-1 cursor-pointer ${
                  viewMode === 'KANBAN' ? 'bg-white text-slate-900 shadow-2xs' : 'text-slate-500 hover:text-slate-800'
                }`}
              >
                <LayoutGrid className="w-3.5 h-3.5" />
                <span>Kanban</span>
              </button>

              <button
                onClick={() => setViewMode('LIST')}
                className={`px-3 py-1 text-xs font-bold rounded-lg transition-all flex items-center gap-1 cursor-pointer ${
                  viewMode === 'LIST' ? 'bg-white text-slate-900 shadow-2xs' : 'text-slate-500 hover:text-slate-800'
                }`}
              >
                <List className="w-3.5 h-3.5" />
                <span>Table</span>
              </button>

              <button
                onClick={() => setViewMode('CALENDAR')}
                className={`px-3 py-1 text-xs font-bold rounded-lg transition-all flex items-center gap-1 cursor-pointer ${
                  viewMode === 'CALENDAR' ? 'bg-white text-slate-900 shadow-2xs' : 'text-slate-500 hover:text-slate-800'
                }`}
              >
                <Calendar className="w-3.5 h-3.5 text-amber-600" />
                <span>Monthly Calendar</span>
              </button>
            </div>
          </div>
        </div>

        {/* Stage Filter Pill Row */}
        <div className="flex items-center gap-1.5 overflow-x-auto pt-2 border-t border-slate-100 text-xs">
          <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider mr-1">Stage Filter:</span>
          
          <button
            onClick={() => setStageFilter('ALL')}
            className={`px-2.5 py-1 rounded-lg font-bold transition-all ${
              stageFilter === 'ALL' ? 'bg-slate-900 text-white' : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
            }`}
          >
            All Leads ({leads.length})
          </button>

          <button
            onClick={() => setStageFilter('NEW_LEAD')}
            className={`px-2.5 py-1 rounded-lg font-bold transition-all flex items-center gap-1 ${
              stageFilter === 'NEW_LEAD' ? 'bg-blue-600 text-white' : 'bg-blue-50 text-blue-700 hover:bg-blue-100'
            }`}
          >
            <span className="w-1.5 h-1.5 rounded-full bg-blue-500"></span>
            Inbound ({leads.filter(l => l.status === 'NEW_LEAD').length})
          </button>

          <button
            onClick={() => setStageFilter('QUOTE_SENT')}
            className={`px-2.5 py-1 rounded-lg font-bold transition-all flex items-center gap-1 ${
              stageFilter === 'QUOTE_SENT' ? 'bg-amber-500 text-slate-950 font-black' : 'bg-amber-50 text-amber-900 hover:bg-amber-100'
            }`}
          >
            <span className="w-1.5 h-1.5 rounded-full bg-amber-500"></span>
            Quote Sent ({leads.filter(l => l.status === 'QUOTE_SENT' || l.status === 'QUOTED').length})
          </button>

          <button
            onClick={() => setStageFilter('REVIEWS')}
            className={`px-2.5 py-1 rounded-lg font-bold transition-all flex items-center gap-1 ${
              stageFilter === 'REVIEWS' ? 'bg-purple-600 text-white' : 'bg-purple-50 text-purple-800 hover:bg-purple-100'
            }`}
          >
            <span className="w-1.5 h-1.5 rounded-full bg-purple-500"></span>
            Client Reviews ({leads.filter(l => l.status === 'REVIEWS').length})
          </button>

          <button
            onClick={() => setStageFilter('WON')}
            className={`px-2.5 py-1 rounded-lg font-bold transition-all flex items-center gap-1 ${
              stageFilter === 'WON' ? 'bg-emerald-600 text-white' : 'bg-emerald-50 text-emerald-800 hover:bg-emerald-100'
            }`}
          >
            <span className="w-1.5 h-1.5 rounded-full bg-emerald-500"></span>
            Won & Booked ({leads.filter(l => l.status === 'WON').length})
          </button>

          <button
            onClick={() => setStageFilter('ARCHIVED')}
            className={`px-2.5 py-1 rounded-lg font-bold transition-all flex items-center gap-1 ${
              stageFilter === 'ARCHIVED' ? 'bg-slate-700 text-white' : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
            }`}
          >
            <Archive className="w-3 h-3 text-slate-400" />
            Archived ({leads.filter(l => l.status === 'ARCHIVED' || l.status === 'LOST').length})
          </button>
        </div>
      </div>

      {/* Main Kanban Pipeline Matrix */}
      {viewMode === 'KANBAN' ? (
        <div className="grid grid-cols-1 md:grid-cols-5 gap-3.5">
          {/* Column 1: INBOUND LEADS */}
          <div className="bg-slate-100/70 p-3 rounded-2xl border border-slate-200/80 space-y-3">
            <div className="flex items-center justify-between px-1">
              <span className="text-xs font-bold text-slate-700 uppercase tracking-wider flex items-center gap-1.5">
                <span className="w-2 h-2 rounded-full bg-blue-500"></span>
                Inbound Leads
              </span>
              <span className="px-2 py-0.5 text-[10px] font-bold bg-slate-200 text-slate-700 rounded-full">
                {columnNew.length}
              </span>
            </div>

            <div className="space-y-3">
              {columnNew.map(lead => {
                const q = getQuoteForLead(lead.id);
                return (
                  <LeadCard
                    key={lead.id}
                    lead={lead}
                    quote={q}
                    invoice={getInvoiceForLeadQuote(lead.id, q?.id)}
                    isOpeningInvoice={Boolean(q && openingInvoiceQuoteId === q.id)}
                    isSendingSquare={Boolean(q && sendingSquareQuoteId === q.id)}
                    isCopiedSquare={Boolean(q && copiedSquareQuoteId === q.id)}
                    onUpdateStatus={(st) => handleUpdateStatus(lead.id, st)}
                    onCompile={() => setCompilerTargetLead(lead)}
                    onShare={(quoteObj) => setSharingTargetQuote(quoteObj)}
                    onPreview={(uuid) => setPreviewUuid(uuid)}
                    onOpenInvoice={(quoteObj) => handleOpenInvoiceOrEstimate(lead, quoteObj)}
                    onSendToSquare={(quoteObj) => handleSendToSquareInvoice(lead, quoteObj)}
                    onCopySquareLink={(quoteId, url) => {
                      navigator.clipboard.writeText(url);
                      setCopiedSquareQuoteId(quoteId);
                      setTimeout(() => setCopiedSquareQuoteId(null), 2000);
                    }}
                    onEditNote={() => { setEditingNoteLeadId(lead.id); setTempNoteText(lead.internalNotes || ''); }}
                    onDelete={() => handleDeleteLead(lead.id)}
                  />
                );
              })}
            </div>
          </div>

          {/* Column 2: QUOTE SENT */}
          <div className="bg-amber-50/50 p-3 rounded-2xl border border-amber-200/60 space-y-3">
            <div className="flex items-center justify-between px-1">
              <span className="text-xs font-bold text-amber-900 uppercase tracking-wider flex items-center gap-1.5">
                <span className="w-2 h-2 rounded-full bg-amber-500"></span>
                Quote Sent
              </span>
              <span className="px-2 py-0.5 text-[10px] font-bold bg-amber-200/80 text-amber-900 rounded-full">
                {columnSent.length}
              </span>
            </div>

            <div className="space-y-3">
              {columnSent.map(lead => {
                const q = getQuoteForLead(lead.id);
                return (
                  <LeadCard
                    key={lead.id}
                    lead={lead}
                    quote={q}
                    invoice={getInvoiceForLeadQuote(lead.id, q?.id)}
                    isOpeningInvoice={Boolean(q && openingInvoiceQuoteId === q.id)}
                    isSendingSquare={Boolean(q && sendingSquareQuoteId === q.id)}
                    isCopiedSquare={Boolean(q && copiedSquareQuoteId === q.id)}
                    onUpdateStatus={(st) => handleUpdateStatus(lead.id, st)}
                    onCompile={() => setCompilerTargetLead(lead)}
                    onShare={(quoteObj) => setSharingTargetQuote(quoteObj)}
                    onPreview={(uuid) => setPreviewUuid(uuid)}
                    onOpenInvoice={(quoteObj) => handleOpenInvoiceOrEstimate(lead, quoteObj)}
                    onSendToSquare={(quoteObj) => handleSendToSquareInvoice(lead, quoteObj)}
                    onCopySquareLink={(quoteId, url) => {
                      navigator.clipboard.writeText(url);
                      setCopiedSquareQuoteId(quoteId);
                      setTimeout(() => setCopiedSquareQuoteId(null), 2000);
                    }}
                    onEditNote={() => { setEditingNoteLeadId(lead.id); setTempNoteText(lead.internalNotes || ''); }}
                    onDelete={() => handleDeleteLead(lead.id)}
                  />
                );
              })}
            </div>
          </div>

          {/* Column 3: CLIENT REVIEWS */}
          <div className="bg-purple-50/40 p-3 rounded-2xl border border-purple-200/60 space-y-3">
            <div className="flex items-center justify-between px-1">
              <span className="text-xs font-bold text-purple-900 uppercase tracking-wider flex items-center gap-1.5">
                <span className="w-2 h-2 rounded-full bg-purple-500"></span>
                Client Reviews
              </span>
              <span className="px-2 py-0.5 text-[10px] font-bold bg-purple-200/80 text-purple-900 rounded-full">
                {columnReviews.length}
              </span>
            </div>

            <div className="space-y-3">
              {columnReviews.map(lead => {
                const q = getQuoteForLead(lead.id);
                return (
                  <LeadCard
                    key={lead.id}
                    lead={lead}
                    quote={q}
                    invoice={getInvoiceForLeadQuote(lead.id, q?.id)}
                    isOpeningInvoice={Boolean(q && openingInvoiceQuoteId === q.id)}
                    isSendingSquare={Boolean(q && sendingSquareQuoteId === q.id)}
                    isCopiedSquare={Boolean(q && copiedSquareQuoteId === q.id)}
                    onUpdateStatus={(st) => handleUpdateStatus(lead.id, st)}
                    onCompile={() => setCompilerTargetLead(lead)}
                    onShare={(quoteObj) => setSharingTargetQuote(quoteObj)}
                    onPreview={(uuid) => setPreviewUuid(uuid)}
                    onOpenInvoice={(quoteObj) => handleOpenInvoiceOrEstimate(lead, quoteObj)}
                    onSendToSquare={(quoteObj) => handleSendToSquareInvoice(lead, quoteObj)}
                    onCopySquareLink={(quoteId, url) => {
                      navigator.clipboard.writeText(url);
                      setCopiedSquareQuoteId(quoteId);
                      setTimeout(() => setCopiedSquareQuoteId(null), 2000);
                    }}
                    onEditNote={() => { setEditingNoteLeadId(lead.id); setTempNoteText(lead.internalNotes || ''); }}
                    onDelete={() => handleDeleteLead(lead.id)}
                  />
                );
              })}
            </div>
          </div>

          {/* Column 4: WON & BOOKED */}
          <div className="bg-emerald-50/50 p-3 rounded-2xl border border-emerald-200/60 space-y-3">
            <div className="flex items-center justify-between px-1">
              <span className="text-xs font-bold text-emerald-900 uppercase tracking-wider flex items-center gap-1.5">
                <span className="w-2 h-2 rounded-full bg-emerald-500"></span>
                Won & Booked
              </span>
              <span className="px-2 py-0.5 text-[10px] font-bold bg-emerald-200/80 text-emerald-900 rounded-full">
                {columnWon.length}
              </span>
            </div>

            <div className="space-y-3">
              {columnWon.map(lead => {
                const q = getQuoteForLead(lead.id);
                return (
                  <LeadCard
                    key={lead.id}
                    lead={lead}
                    quote={q}
                    invoice={getInvoiceForLeadQuote(lead.id, q?.id)}
                    isOpeningInvoice={Boolean(q && openingInvoiceQuoteId === q.id)}
                    isSendingSquare={Boolean(q && sendingSquareQuoteId === q.id)}
                    isCopiedSquare={Boolean(q && copiedSquareQuoteId === q.id)}
                    onUpdateStatus={(st) => handleUpdateStatus(lead.id, st)}
                    onCompile={() => setCompilerTargetLead(lead)}
                    onShare={(quoteObj) => setSharingTargetQuote(quoteObj)}
                    onPreview={(uuid) => setPreviewUuid(uuid)}
                    onOpenInvoice={(quoteObj) => handleOpenInvoiceOrEstimate(lead, quoteObj)}
                    onSendToSquare={(quoteObj) => handleSendToSquareInvoice(lead, quoteObj)}
                    onCopySquareLink={(quoteId, url) => {
                      navigator.clipboard.writeText(url);
                      setCopiedSquareQuoteId(quoteId);
                      setTimeout(() => setCopiedSquareQuoteId(null), 2000);
                    }}
                    onEditNote={() => { setEditingNoteLeadId(lead.id); setTempNoteText(lead.internalNotes || ''); }}
                    onDelete={() => handleDeleteLead(lead.id)}
                  />
                );
              })}
            </div>
          </div>

          {/* Column 5: ARCHIVED / LOST */}
          <div className="bg-slate-200/50 p-3 rounded-2xl border border-slate-300/60 space-y-3">
            <div className="flex items-center justify-between px-1">
              <span className="text-xs font-bold text-slate-700 uppercase tracking-wider flex items-center gap-1.5">
                <Archive className="w-3.5 h-3.5 text-slate-500" />
                Archived
              </span>
              <span className="px-2 py-0.5 text-[10px] font-bold bg-slate-300/80 text-slate-700 rounded-full">
                {columnArchived.length}
              </span>
            </div>

            <div className="space-y-3">
              {columnArchived.map(lead => {
                const q = getQuoteForLead(lead.id);
                return (
                  <LeadCard
                    key={lead.id}
                    lead={lead}
                    quote={q}
                    invoice={getInvoiceForLeadQuote(lead.id, q?.id)}
                    isOpeningInvoice={Boolean(q && openingInvoiceQuoteId === q.id)}
                    isSendingSquare={Boolean(q && sendingSquareQuoteId === q.id)}
                    isCopiedSquare={Boolean(q && copiedSquareQuoteId === q.id)}
                    onUpdateStatus={(st) => handleUpdateStatus(lead.id, st)}
                    onCompile={() => setCompilerTargetLead(lead)}
                    onShare={(quoteObj) => setSharingTargetQuote(quoteObj)}
                    onPreview={(uuid) => setPreviewUuid(uuid)}
                    onOpenInvoice={(quoteObj) => handleOpenInvoiceOrEstimate(lead, quoteObj)}
                    onSendToSquare={(quoteObj) => handleSendToSquareInvoice(lead, quoteObj)}
                    onCopySquareLink={(quoteId, url) => {
                      navigator.clipboard.writeText(url);
                      setCopiedSquareQuoteId(quoteId);
                      setTimeout(() => setCopiedSquareQuoteId(null), 2000);
                    }}
                    onEditNote={() => { setEditingNoteLeadId(lead.id); setTempNoteText(lead.internalNotes || ''); }}
                    onDelete={() => handleDeleteLead(lead.id)}
                  />
                );
              })}
            </div>
          </div>
        </div>
      ) : viewMode === 'LIST' ? (
        /* High Density Table View */
        <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden shadow-2xs">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="bg-slate-900 text-white font-bold uppercase tracking-wider text-[10px]">
                  <th className="p-3">Client & Contact</th>
                  <th className="p-3">Event Date & Location</th>
                  <th className="p-3">Headcount & Type</th>
                  <th className="p-3">Pipeline Stage</th>
                  <th className="p-3">Proposal Total & Square Status</th>
                  <th className="p-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredLeads.map(lead => {
                  const quote = getQuoteForLead(lead.id);
                  const invoice = getInvoiceForLeadQuote(lead.id, quote?.id);
                  const squareSync = invoice?.erpSync?.square;
                  const extSqId = String(squareSync?.externalInvoiceId || (invoice as any)?.externalInvoiceId || '').trim();
                  const rawPayUrl = String(invoice?.externalPaymentUrl || squareSync?.paymentUrl || '').trim();
                  const simMatch = rawPayUrl.match(/\/pay-invoice\/(inv_[a-zA-Z0-9_\-]+)/);
                  const normalizedPayUrl = extSqId.startsWith('inv_')
                    ? `/api/square/pay-invoice/${encodeURIComponent(extSqId)}`
                    : simMatch && simMatch[1]
                    ? `/api/square/pay-invoice/${encodeURIComponent(simMatch[1])}`
                    : rawPayUrl;
                  const squarePayUrl = normalizedPayUrl.startsWith('/') && typeof window !== 'undefined'
                    ? `${window.location.origin}${normalizedPayUrl}`
                    : normalizedPayUrl;
                  const isOfficial = lead.status === 'WON' || quote?.status === 'ACCEPTED' || Boolean(extSqId);
                  return (
                    <tr key={lead.id} className="hover:bg-slate-50 transition-colors">
                      <td className="p-3">
                        <p className="font-bold text-slate-900">{lead.clientName}</p>
                        <p className="text-[10px] text-slate-500">{lead.clientEmail} • {lead.clientPhone}</p>
                      </td>
                      <td className="p-3 font-medium text-slate-800">
                        <p className="font-bold">{lead.eventDate}</p>
                        <p className="text-[10px] text-slate-500">{lead.eventLocation}</p>
                      </td>
                      <td className="p-3 font-medium text-slate-800">
                        <p className="font-bold">{lead.guestCount} guests</p>
                        <p className="text-[10px] text-slate-500">{lead.eventType}</p>
                      </td>
                      <td className="p-3">
                        <select
                          value={lead.status}
                          onChange={(e) => handleUpdateStatus(lead.id, e.target.value as ManualLeadStatus)}
                          className={`px-2 py-1 text-[10px] font-black rounded-lg border cursor-pointer focus:ring-2 focus:ring-amber-500 ${
                            lead.status === 'WON'
                              ? 'bg-emerald-100 border-emerald-300 text-emerald-900'
                              : lead.status === 'QUOTE_SENT' || lead.status === 'QUOTED'
                              ? 'bg-amber-100 border-amber-300 text-amber-950'
                              : lead.status === 'REVIEWS'
                              ? 'bg-purple-100 border-purple-300 text-purple-950'
                              : lead.status === 'ARCHIVED' || lead.status === 'LOST'
                              ? 'bg-slate-200 border-slate-300 text-slate-700'
                              : 'bg-blue-100 border-blue-300 text-blue-900'
                          }`}
                        >
                          <option value="NEW_LEAD">Inbound Inquiry</option>
                          <option value="QUOTE_SENT">Quote Sent</option>
                          <option value="REVIEWS">Client Reviews</option>
                          <option value="WON">Won & Booked</option>
                          <option value="ARCHIVED">Archived / Lost</option>
                        </select>
                      </td>
                      <td className="p-3 font-mono tabular-nums">
                        {quote ? (
                          <div className="space-y-1">
                            <p className="font-black text-slate-900">${quote.totalAmount.toFixed(2)}</p>
                            {squareSync?.externalInvoiceId || invoice?.isSentToSquare ? (
                              <div className="flex flex-wrap items-center gap-1.5">
                                <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[9px] font-bold bg-indigo-50 text-indigo-700 border border-indigo-200">
                                  <CreditCard className="w-2.5 h-2.5 text-indigo-600" />
                                  Sent To Square
                                </span>
                                {invoice?.status === 'PAID_IN_FULL' || invoice?.status === 'paid' ? (
                                  <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[9px] font-bold bg-emerald-100 text-emerald-800 border border-emerald-300">
                                    <CheckCircle2 className="w-2.5 h-2.5 text-emerald-600" />
                                    Paid in Full
                                  </span>
                                ) : invoice?.status === 'DEPOSIT_PAID' ? (
                                  <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[9px] font-bold bg-teal-100 text-teal-800 border border-teal-300">
                                    <CheckCircle2 className="w-2.5 h-2.5 text-teal-600" />
                                    Deposit Paid
                                  </span>
                                ) : (
                                  <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[9px] font-bold bg-amber-100 text-amber-900 border border-amber-300">
                                    <Clock className="w-2.5 h-2.5 text-amber-600" />
                                    Pending Payment
                                  </span>
                                )}
                                {squarePayUrl && (
                                  <button
                                    type="button"
                                    onClick={() => {
                                      navigator.clipboard.writeText(squarePayUrl);
                                      setCopiedSquareQuoteId(quote.id);
                                      setTimeout(() => setCopiedSquareQuoteId(null), 2000);
                                    }}
                                    className="text-[10px] font-sans font-bold text-indigo-600 hover:text-indigo-800 underline cursor-pointer"
                                    title="Copy Square Payment Link"
                                  >
                                    {copiedSquareQuoteId === quote.id ? 'Copied!' : 'Copy Link'}
                                  </button>
                                )}
                              </div>
                            ) : (
                              <span className="text-[10px] font-sans text-slate-400">Not sent to Square</span>
                            )}
                          </div>
                        ) : (
                          <span className="text-slate-400">--</span>
                        )}
                      </td>
                      <td className="p-3 text-right">
                        <div className="flex flex-wrap items-center justify-end gap-1.5">
                          <button
                            onClick={() => setCompilerTargetLead(lead)}
                            className="px-2.5 py-1 bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold text-[11px] rounded-lg transition-all cursor-pointer"
                          >
                            {quote ? 'Edit Quote' : 'Compile Quote'}
                          </button>
                          {quote && (
                            <>
                              <button
                                onClick={() => handleOpenInvoiceOrEstimate(lead, quote)}
                                disabled={openingInvoiceQuoteId === quote.id}
                                className={`px-2.5 py-1 font-bold text-[11px] rounded-lg transition-all inline-flex items-center gap-1 cursor-pointer disabled:opacity-75 disabled:cursor-wait ${
                                  isOfficial
                                    ? 'bg-emerald-600 hover:bg-emerald-500 text-white'
                                    : 'bg-slate-900 hover:bg-slate-800 text-amber-400'
                                }`}
                                title="Open Official Invoice & Estimate Window (Customize Branding, WA DOR Tax & PDF)"
                              >
                                {openingInvoiceQuoteId === quote.id ? (
                                  <RefreshCw className="w-3 h-3 animate-spin" />
                                ) : (
                                  <FileText className="w-3 h-3" />
                                )}
                                <span>
                                  {openingInvoiceQuoteId === quote.id
                                    ? 'Processing...'
                                    : invoice
                                    ? squareSync?.externalInvoiceId
                                      ? 'View Invoice · Square'
                                      : 'View Invoice'
                                    : isOfficial
                                    ? 'Create Invoice'
                                    : 'Create Invoice / Estimate'}
                                </span>
                              </button>
                              <button
                                onClick={() => handleSendToSquareInvoice(lead, quote)}
                                disabled={sendingSquareQuoteId === quote.id}
                                className="px-2.5 py-1 bg-indigo-600 hover:bg-indigo-500 disabled:opacity-50 text-white font-bold text-[11px] rounded-lg transition-all inline-flex items-center gap-1 cursor-pointer"
                                title="Generate Square Invoice & Client Payment Link"
                              >
                                {sendingSquareQuoteId === quote.id ? (
                                  <RefreshCw className="w-3 h-3 animate-spin" />
                                ) : (
                                  <Send className="w-3 h-3" />
                                )}
                                <span>
                                  {squareSync?.externalInvoiceId ? 'Re-Sync Square' : 'Send to Square Invoice'}
                                </span>
                              </button>
                              <button
                                onClick={() => setSharingTargetQuote(quote)}
                                className="p-1.5 text-slate-600 hover:text-slate-900 bg-slate-100 hover:bg-slate-200 rounded-lg cursor-pointer"
                                title="Share Quote Link"
                              >
                                <Share2 className="w-3.5 h-3.5" />
                              </button>
                            </>
                          )}
                          <button
                            onClick={() => handleDeleteLead(lead.id)}
                            className="p-1.5 text-slate-300 hover:text-rose-600 rounded-lg cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      ) : null}

      {viewMode === 'CALENDAR' && (() => {
        const year = calendarMonth.getFullYear();
        const month = calendarMonth.getMonth();
        const firstDayOfWeek = new Date(year, month, 1).getDay();
        const daysInMonth = new Date(year, month + 1, 0).getDate();
        const prevMonthDays = new Date(year, month, 0).getDate();
        const todayIso = new Date().toISOString().split('T')[0];

        const formatIso = (d: Date) => {
          const y = d.getFullYear();
          const m = String(d.getMonth() + 1).padStart(2, '0');
          const day = String(d.getDate()).padStart(2, '0');
          return `${y}-${m}-${day}`;
        };

        const parseLeadIso = (dateStr?: string) => {
          if (!dateStr) return null;
          if (/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) return dateStr;
          const d = new Date(dateStr);
          if (isNaN(d.getTime())) return dateStr.split('T')[0] || null;
          return formatIso(d);
        };

        const cells: Array<{ isoDate: string; dayNumber: number; isCurrentMonth: boolean; isToday: boolean }> = [];
        for (let i = firstDayOfWeek - 1; i >= 0; i--) {
          const d = new Date(year, month - 1, prevMonthDays - i);
          cells.push({ isoDate: formatIso(d), dayNumber: d.getDate(), isCurrentMonth: false, isToday: false });
        }
        for (let day = 1; day <= daysInMonth; day++) {
          const d = new Date(year, month, day);
          const iso = formatIso(d);
          cells.push({ isoDate: iso, dayNumber: day, isCurrentMonth: true, isToday: iso === todayIso });
        }
        const totalCells = cells.length > 35 ? 42 : 35;
        const rem = totalCells - cells.length;
        for (let i = 1; i <= rem; i++) {
          const d = new Date(year, month + 1, i);
          cells.push({ isoDate: formatIso(d), dayNumber: d.getDate(), isCurrentMonth: false, isToday: false });
        }

        const activeCalendarLeads = filteredLeads.filter(l => l.status !== 'ARCHIVED' && l.status !== 'LOST');
        const monthPrefix = `${year}-${String(month + 1).padStart(2, '0')}`;
        const monthLeads = activeCalendarLeads.filter(l => (parseLeadIso(l.eventDate) || '').startsWith(monthPrefix));
        const monthAccepted = monthLeads.filter(l => l.status === 'WON' || getQuoteForLead(l.id)?.status === 'ACCEPTED');
        const monthPending = monthLeads.filter(l => l.status !== 'WON' && getQuoteForLead(l.id)?.status !== 'ACCEPTED');

        return (
          <div className="bg-white border border-slate-200 rounded-2xl shadow-2xs relative">
            <div className="p-4 border-b border-slate-200 bg-slate-50 rounded-t-2xl flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <div className="flex items-center bg-white border border-slate-200 rounded-xl p-1">
                  <button
                    type="button"
                    onClick={() => setCalendarMonth(prev => new Date(prev.getFullYear(), prev.getMonth() - 1, 1))}
                    className="p-1.5 hover:bg-slate-100 text-slate-700 rounded-lg cursor-pointer"
                  >
                    <ChevronLeft className="w-4 h-4" />
                  </button>
                  <span className="text-sm font-extrabold text-slate-900 px-3 min-w-[140px] text-center">
                    {calendarMonth.toLocaleDateString('en-US', { month: 'long', year: 'numeric' })}
                  </span>
                  <button
                    type="button"
                    onClick={() => setCalendarMonth(prev => new Date(prev.getFullYear(), prev.getMonth() + 1, 1))}
                    className="p-1.5 hover:bg-slate-100 text-slate-700 rounded-lg cursor-pointer"
                  >
                    <ChevronRight className="w-4 h-4" />
                  </button>
                </div>
                <button
                  type="button"
                  onClick={() => setCalendarMonth(new Date())}
                  className="px-3 py-1.5 text-xs font-bold text-slate-700 bg-white hover:bg-slate-100 border border-slate-200 rounded-xl cursor-pointer"
                >
                  Today
                </button>
              </div>

              <div className="flex flex-wrap items-center gap-2.5 text-xs tabular-nums">
                <span className="px-2.5 py-1 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-900 font-bold">
                  {monthAccepted.length} Accepted
                </span>
                <span className="px-2.5 py-1 rounded-lg bg-amber-50 border border-amber-200 text-amber-950 font-bold">
                  {monthPending.length} Pending
                </span>
                {onOpenCommitmentCalendar && (
                  <button
                    type="button"
                    onClick={onOpenCommitmentCalendar}
                    className="px-3 py-1.5 bg-slate-900 hover:bg-slate-800 text-white font-bold rounded-xl transition-colors cursor-pointer"
                  >
                    Open Full Unified Commitment Calendar
                  </button>
                )}
              </div>
            </div>

            <div className="grid grid-cols-7 border-b border-slate-200 bg-slate-100 text-center font-bold text-xs text-slate-600 uppercase tracking-wider py-2">
              <div>Sun</div>
              <div>Mon</div>
              <div>Tue</div>
              <div>Wed</div>
              <div>Thu</div>
              <div>Fri</div>
              <div>Sat</div>
            </div>

            <div className="grid grid-cols-7 auto-rows-fr divide-x divide-y divide-slate-200 bg-slate-200 rounded-b-2xl">
              {cells.map((cell, idx) => {
                const dayLeads = activeCalendarLeads.filter(l => parseLeadIso(l.eventDate) === cell.isoDate);
                const hasHoveredChild = dayLeads.some(l => l.id === hoveredCalendarLeadId);
                const colIndex = idx % 7;
                const rowIndex = Math.floor(idx / 7);
                const tooltipHorizontalClass =
                  colIndex <= 1
                    ? 'left-0'
                    : colIndex >= 5
                    ? 'right-0'
                    : 'left-1/2 -translate-x-1/2';
                const tooltipVerticalClass =
                  rowIndex === 0
                    ? 'top-full mt-2'
                    : 'bottom-full mb-2';

                return (
                  <div
                    key={`${cell.isoDate}-${idx}`}
                    className={`min-h-[130px] p-2 flex flex-col justify-between relative ${
                      hasHoveredChild ? 'z-40' : 'z-0'
                    } ${
                      !cell.isCurrentMonth
                        ? 'bg-slate-50/70 text-slate-400'
                        : cell.isToday
                        ? 'bg-amber-50/40 ring-1 ring-inset ring-amber-400'
                        : 'bg-white'
                    }`}
                  >
                    <div>
                      <div className="flex items-center justify-between mb-1.5">
                        <span
                          className={`text-xs font-extrabold rounded-full w-6 h-6 flex items-center justify-center tabular-nums ${
                            cell.isToday
                              ? 'bg-amber-500 text-slate-950'
                              : cell.isCurrentMonth
                              ? 'text-slate-800'
                              : 'text-slate-400'
                          }`}
                        >
                          {cell.dayNumber}
                        </span>
                        {dayLeads.length > 0 && (
                          <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-slate-100 text-slate-800 tabular-nums">
                            {dayLeads.reduce((s, l) => s + (l.guestCount || 0), 0)}p
                          </span>
                        )}
                      </div>

                      <div className="space-y-1.5">
                        {dayLeads.map(lead => {
                          const quote = getQuoteForLead(lead.id);
                          const isAccepted = lead.status === 'WON' || quote?.status === 'ACCEPTED';
                          const isHovered = hoveredCalendarLeadId === lead.id;
                          const eventTotal = quote?.totalAmount || lead.budgetEstimate || (lead.guestCount || 0) * 22;
                          const statusDetailLabel = isAccepted
                            ? 'Accepted & Booked'
                            : lead.status === 'REVIEWS'
                            ? 'Client Reviewing Quote'
                            : lead.status === 'QUOTE_SENT' || lead.status === 'QUOTED'
                            ? 'Quote Sent (Pending)'
                            : 'Inbound Inquiry (Pending)';

                          return (
                            <div
                              key={lead.id}
                              onMouseEnter={() => handleLeadMouseEnter(lead.id)}
                              onMouseLeave={handleLeadMouseLeave}
                              onClick={() => setCompilerTargetLead(lead)}
                              className={`relative p-1.5 rounded-lg border text-[11px] cursor-pointer transition-all hover:shadow-xs ${
                                isAccepted
                                  ? 'bg-emerald-50 border-emerald-300 text-slate-900 hover:border-emerald-400'
                                  : 'bg-amber-50/80 border-amber-300 text-slate-900 hover:border-amber-400'
                              }`}
                            >
                              <div className="flex items-center justify-between gap-1">
                                <span className="font-bold truncate">{lead.clientName}</span>
                                <span className={`text-[9px] font-black px-1 rounded uppercase shrink-0 ${
                                  isAccepted ? 'bg-emerald-200 text-emerald-950' : 'bg-amber-200 text-amber-950'
                                }`}>
                                  {isAccepted ? 'Accepted' : 'Pending'}
                                </span>
                              </div>
                              <div className="flex items-center justify-between text-[10px] text-slate-600 mt-0.5 tabular-nums">
                                <span>{lead.guestCount} guests</span>
                                <span className="font-bold text-slate-900">
                                  ${eventTotal.toLocaleString()}
                                </span>
                              </div>

                              {/* Interactive Hover Tooltip */}
                              {isHovered && (
                                <div
                                  role="tooltip"
                                  onMouseEnter={() => handleLeadMouseEnter(lead.id)}
                                  onMouseLeave={handleLeadMouseLeave}
                                  onClick={(e) => e.stopPropagation()}
                                  className={`absolute ${tooltipVerticalClass} ${tooltipHorizontalClass} w-72 bg-slate-900 text-white rounded-2xl p-3.5 shadow-2xl border border-slate-700 z-50 text-left cursor-default animate-in fade-in zoom-in-95 duration-150`}
                                >
                                  <div className="flex items-center justify-between gap-2 pb-2 border-b border-slate-800">
                                    <span
                                      className={`inline-flex items-center gap-1.5 px-2 py-0.5 rounded-md text-[10px] font-black uppercase ${
                                        isAccepted
                                          ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-400/40'
                                          : 'bg-amber-500/20 text-amber-300 border border-amber-400/40'
                                      }`}
                                    >
                                      <span className={`w-1.5 h-1.5 rounded-full ${isAccepted ? 'bg-emerald-400' : 'bg-amber-400'}`} />
                                      {statusDetailLabel}
                                    </span>
                                    <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-slate-800 text-slate-300">
                                      {lead.leadSource === 'qr_scan' ? 'QR Lead' : 'Direct Lead'}
                                    </span>
                                  </div>

                                  <div className="mt-2">
                                    <h5 className="text-xs font-extrabold text-white leading-snug">
                                      {lead.clientName} — {lead.eventType || 'Catering Event'}
                                    </h5>
                                    {(lead.clientEmail || lead.clientPhone) && (
                                      <p className="text-[10px] text-slate-300 mt-0.5 truncate">
                                        {[lead.clientEmail, lead.clientPhone].filter(Boolean).join(' · ')}
                                      </p>
                                    )}
                                  </div>

                                  <div className="mt-2.5 space-y-1.5 bg-slate-950/70 rounded-xl p-2.5 border border-slate-800 text-[11px] tabular-nums">
                                    <div className="flex items-start gap-2 text-slate-200">
                                      <MapPin className="w-3.5 h-3.5 text-rose-400 shrink-0 mt-0.5" />
                                      <span className="font-semibold text-white leading-tight">
                                        {lead.eventLocation || 'Location TBD'}
                                      </span>
                                    </div>
                                    <div className="flex items-center gap-2 text-slate-200">
                                      <Clock className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                                      <span>
                                        {lead.eventDate} {lead.serviceTimeWindow ? `· ${lead.serviceTimeWindow}` : ''}
                                      </span>
                                    </div>
                                    <div className="flex items-center justify-between pt-1.5 border-t border-slate-800">
                                      <span className="flex items-center gap-1 text-slate-200 font-semibold">
                                        <Users className="w-3.5 h-3.5 text-indigo-400 shrink-0" />
                                        {lead.guestCount} Guests
                                      </span>
                                      <span className="font-mono font-black text-emerald-400 text-xs">
                                        ${eventTotal.toLocaleString()}
                                      </span>
                                    </div>
                                  </div>

                                  <div className="mt-2.5 pt-2 border-t border-slate-800 flex flex-wrap items-center justify-end gap-1.5">
                                    {quote && (
                                      <>
                                        <button
                                          type="button"
                                          disabled={openingInvoiceQuoteId === quote.id}
                                          onClick={(e) => {
                                            e.stopPropagation();
                                            setHoveredCalendarLeadId(null);
                                            handleOpenInvoiceOrEstimate(lead, quote);
                                          }}
                                          className="px-2.5 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-500 disabled:opacity-75 disabled:cursor-wait text-white text-[10px] font-bold transition-colors cursor-pointer flex items-center gap-1"
                                        >
                                          {openingInvoiceQuoteId === quote.id ? (
                                            <RefreshCw className="w-3 h-3 animate-spin" />
                                          ) : (
                                            <FileText className="w-3 h-3" />
                                          )}
                                          <span>{openingInvoiceQuoteId === quote.id ? 'Processing...' : isAccepted ? 'Invoice' : 'Estimate'}</span>
                                        </button>
                                        <button
                                          type="button"
                                          onClick={(e) => {
                                            e.stopPropagation();
                                            setHoveredCalendarLeadId(null);
                                            setSharingTargetQuote(quote);
                                          }}
                                          className="px-2.5 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-white text-[10px] font-bold transition-colors cursor-pointer"
                                        >
                                          Share Quote
                                        </button>
                                      </>
                                    )}
                                    <button
                                      type="button"
                                      onClick={(e) => {
                                        e.stopPropagation();
                                        setHoveredCalendarLeadId(null);
                                        setCompilerTargetLead(lead);
                                      }}
                                      className="px-2.5 py-1 rounded-lg bg-amber-400 hover:bg-amber-300 text-slate-950 text-[10px] font-black transition-colors cursor-pointer"
                                    >
                                      {quote ? 'Edit Quote' : 'Compile Quote'}
                                    </button>
                                  </div>
                                </div>
                              )}
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        );
      })()}

      {/* Edit Note Modal */}
      {editingNoteLeadId && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/50 backdrop-blur-xs">
          <div className="bg-white rounded-2xl shadow-xl border border-slate-200 w-full max-w-md p-5 space-y-4">
            <h4 className="font-bold text-sm text-slate-900 flex items-center gap-2">
              <Edit3 className="w-4 h-4 text-amber-500" />
              <span>Internal Lead Notes & Client Call Log</span>
            </h4>
            <textarea
              rows={4}
              value={tempNoteText}
              onChange={(e) => setTempNoteText(e.target.value)}
              placeholder="Record call notes, budget constraints, dietary requests..."
              className="w-full p-3 bg-slate-50 border border-slate-200 rounded-xl text-xs font-medium focus:bg-white focus:ring-2 focus:ring-amber-500"
            />
            <div className="flex items-center justify-end gap-2">
              <button
                onClick={() => setEditingNoteLeadId(null)}
                className="px-3 py-1.5 text-xs font-semibold text-slate-600 hover:text-slate-900"
              >
                Cancel
              </button>
              <button
                onClick={() => handleSaveNote(editingNoteLeadId)}
                className="px-4 py-1.5 bg-slate-900 text-white font-bold text-xs rounded-xl hover:bg-slate-800"
              >
                Save Notes
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modals */}
      <QuickLogLeadModal
        truckId={truckId}
        isOpen={showQuickLogModal}
        onClose={() => setShowQuickLogModal(false)}
        onLeadCreated={handleLeadCreated}
      />

      {compilerTargetLead && (
        <RapidQuoteCompilerModal
          truckId={truckId}
          lead={compilerTargetLead}
          isOpen={!!compilerTargetLead}
          onClose={() => setCompilerTargetLead(null)}
          onQuoteGenerated={handleQuoteGenerated}
        />
      )}

      {sharingTargetQuote && (
        <QuoteSharingModal
          quote={sharingTargetQuote}
          isOpen={!!sharingTargetQuote}
          onClose={() => setSharingTargetQuote(null)}
          onOpenClientPortal={(uuid) => setPreviewUuid(uuid)}
        />
      )}

      {previewUuid && (
        <PublicQuotePortalModal
          quoteUuid={previewUuid}
          isOpen={!!previewUuid}
          onClose={() => {
            setPreviewUuid(null);
            loadPipelineData();
          }}
        />
      )}

      {activeInvoiceModal && (
        <CateringInvoiceModal
          invoice={activeInvoiceModal}
          isOpen={!!activeInvoiceModal}
          onClose={() => setActiveInvoiceModal(null)}
          viewerRole="OWNER"
          allowCustomize={true}
          onInvoiceUpdated={handleInvoiceUpdatedFromModal}
        />
      )}

      {showPackageCRUDModal && (
        <SavedPackagesCRUDManager
          isOpen={showPackageCRUDModal}
          onClose={() => {
            setShowPackageCRUDModal(false);
            loadPipelineData();
          }}
          truckId={truckId}
        />
      )}

      {/* Visual Two-Step Delete Lead Confirmation Modal */}
      {leadToDeleteId && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs animate-fadeIn">
          <div className="bg-white rounded-2xl shadow-2xl border border-rose-100 max-w-sm w-full p-5 space-y-4">
            <div className="flex items-center gap-3">
              <div className="p-2.5 bg-rose-100 text-rose-600 rounded-xl">
                <Trash2 className="w-5 h-5" />
              </div>
              <div>
                <h4 className="font-bold text-sm text-slate-900">Delete Lead Record?</h4>
                <p className="text-2xs text-slate-500">This action will remove the lead and any attached drafts.</p>
              </div>
            </div>
            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                onClick={() => setLeadToDeleteId(null)}
                className="px-3.5 py-2 text-xs font-semibold text-slate-600 hover:text-slate-900 rounded-xl"
              >
                Cancel
              </button>
              <button
                onClick={confirmDeleteLead}
                className="px-4 py-2 bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold rounded-xl transition-all shadow-xs"
              >
                Confirm Delete
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Floating Square Invoice Transfer Toast */}
      {squareActionToast && (
        <div
          className={`fixed bottom-6 left-6 z-50 animate-slideUp max-w-md w-full p-4 rounded-2xl shadow-2xl border flex items-center justify-between gap-3 ${
            squareActionToast.type === 'error'
              ? 'bg-rose-950 text-white border-rose-500/40'
              : 'bg-slate-950 text-white border-emerald-500/40'
          }`}
        >
          <div className="flex items-center gap-3 min-w-0">
            <div
              className={`p-2 rounded-xl shrink-0 ${
                squareActionToast.type === 'error' ? 'bg-rose-500 text-white' : 'bg-emerald-500 text-slate-950'
              }`}
            >
              {squareActionToast.type === 'error' ? <AlertCircle className="w-5 h-5" /> : <CheckCircle2 className="w-5 h-5" />}
            </div>
            <div className="min-w-0">
              <p className="text-xs font-bold text-white leading-snug">{squareActionToast.message}</p>
              {squareActionToast.paymentUrl && (
                <a
                  href={squareActionToast.paymentUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="text-[11px] text-emerald-400 hover:underline inline-flex items-center gap-1 mt-0.5"
                >
                  <span>Open Square Payment Link</span>
                  <ExternalLink className="w-3 h-3" />
                </a>
              )}
            </div>
          </div>
          <button
            onClick={() => setSquareActionToast(null)}
            className="p-1 text-slate-400 hover:text-white rounded-lg shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Floating Quote Compilation Success Toast with View Quote Action */}
      {successToastQuote && (
        <div className="fixed bottom-6 right-6 z-50 animate-slideUp max-w-md w-full bg-slate-950 text-white p-4 rounded-2xl shadow-2xl border border-amber-500/40 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <div className="p-2 bg-emerald-500 text-slate-950 rounded-xl shrink-0">
              <CheckCircle2 className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <p className="text-xs font-bold text-white truncate">
                Quote Generated: ${successToastQuote.totalAmount.toFixed(2)}
              </p>
              <p className="text-[11px] text-amber-400/90 truncate">
                For {successToastQuote.clientName} ({successToastQuote.guestCount} guests)
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              onClick={() => {
                setPreviewUuid(successToastQuote.publicUuid);
                setSuccessToastQuote(null);
              }}
              className="px-3 py-1.5 bg-amber-500 hover:bg-amber-400 text-slate-950 font-black text-xs rounded-xl transition-all flex items-center gap-1.5 shadow-sm cursor-pointer"
            >
              <ExternalLink className="w-3.5 h-3.5" />
              <span>View Quote</span>
            </button>
            <button
              onClick={() => setSuccessToastQuote(null)}
              className="p-1 text-slate-400 hover:text-white rounded-lg"
              title="Dismiss notification"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

// Single High-Density Kanban Lead Card Component
function LeadCard({
  lead,
  quote,
  invoice,
  isOpeningInvoice,
  isSendingSquare,
  isCopiedSquare,
  onUpdateStatus,
  onCompile,
  onShare,
  onPreview,
  onOpenInvoice,
  onSendToSquare,
  onCopySquareLink,
  onEditNote,
  onDelete,
}: {
  lead: ManualLead;
  quote?: ManualQuote;
  invoice?: CateringInvoice;
  isOpeningInvoice?: boolean;
  isSendingSquare?: boolean;
  isCopiedSquare?: boolean;
  onUpdateStatus: (newStatus: ManualLeadStatus) => void;
  onCompile: () => void;
  onShare: (quote: ManualQuote) => void;
  onPreview: (uuid: string) => void;
  onOpenInvoice: (quote: ManualQuote) => void;
  onSendToSquare: (quote: ManualQuote) => void;
  onCopySquareLink: (quoteId: string, url: string) => void;
  onEditNote: () => void;
  onDelete: () => void;
}) {
  const squareSync = invoice?.erpSync?.square;
  const extSqId = String(squareSync?.externalInvoiceId || (invoice as any)?.externalInvoiceId || '').trim();
  const rawPayUrl = String(invoice?.externalPaymentUrl || squareSync?.paymentUrl || '').trim();
  const simMatch = rawPayUrl.match(/\/pay-invoice\/(inv_[a-zA-Z0-9_\-]+)/);
  const normalizedPayUrl = extSqId.startsWith('inv_')
    ? `/api/square/pay-invoice/${encodeURIComponent(extSqId)}`
    : simMatch && simMatch[1]
    ? `/api/square/pay-invoice/${encodeURIComponent(simMatch[1])}`
    : rawPayUrl;
  const squarePayUrl = normalizedPayUrl.startsWith('/') && typeof window !== 'undefined'
    ? `${window.location.origin}${normalizedPayUrl}`
    : normalizedPayUrl;
  const isOfficial = lead.status === 'WON' || quote?.status === 'ACCEPTED' || Boolean(extSqId);

  return (
    <div className="bg-white p-3.5 rounded-xl border border-slate-200 shadow-2xs hover:shadow-md transition-all space-y-3 group">
      {/* Card Header & Stage Dropdown */}
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0 flex-1">
          <h4 className="font-bold text-xs text-slate-900 leading-tight truncate">{lead.clientName}</h4>
          <p className="text-[10px] text-slate-500 truncate">{lead.clientEmail}</p>
        </div>
        
        <button onClick={onDelete} className="text-slate-300 hover:text-rose-500 p-0.5 opacity-0 group-hover:opacity-100 transition-opacity cursor-pointer">
          <Trash2 className="w-3.5 h-3.5" />
        </button>
      </div>

      {/* Stage Switcher Pill */}
      <div className="flex items-center justify-between">
        <select
          value={lead.status}
          onChange={(e) => onUpdateStatus(e.target.value as ManualLeadStatus)}
          className={`px-2 py-0.5 text-[10px] font-black rounded-lg border cursor-pointer focus:ring-2 focus:ring-amber-500 ${
            lead.status === 'WON'
              ? 'bg-emerald-100 border-emerald-300 text-emerald-900'
              : lead.status === 'QUOTE_SENT' || lead.status === 'QUOTED'
              ? 'bg-amber-100 border-amber-300 text-amber-950'
              : lead.status === 'REVIEWS'
              ? 'bg-purple-100 border-purple-300 text-purple-950'
              : lead.status === 'ARCHIVED' || lead.status === 'LOST'
              ? 'bg-slate-200 border-slate-300 text-slate-700'
              : 'bg-blue-100 border-blue-300 text-blue-900'
          }`}
        >
          <option value="NEW_LEAD">Inbound Lead</option>
          <option value="QUOTE_SENT">Quote Sent</option>
          <option value="REVIEWS">Client Reviews</option>
          <option value="WON">Won & Booked</option>
          <option value="ARCHIVED">Archived / Lost</option>
        </select>

        <button
          onClick={onEditNote}
          className="p-1 text-slate-400 hover:text-slate-700 hover:bg-slate-100 rounded-md transition-colors cursor-pointer"
          title="Edit call log / notes"
        >
          <Edit3 className="w-3 h-3" />
        </button>
      </div>

      {/* Event Details Grid */}
      <div className="space-y-1 text-[11px] text-slate-700">
        <div className="flex items-center gap-1.5">
          <Calendar className="w-3.5 h-3.5 text-amber-500 shrink-0" />
          <span className="font-bold">{lead.eventDate}</span>
          <span className="text-[10px] text-slate-400 font-medium">• {lead.eventType}</span>
        </div>

        <div className="flex items-center gap-1.5">
          <MapPin className="w-3.5 h-3.5 text-amber-500 shrink-0" />
          <span className="truncate">{lead.eventLocation}</span>
        </div>

        <div className="flex items-center gap-1.5">
          <Users className="w-3.5 h-3.5 text-amber-500 shrink-0" />
          <span className="font-semibold">{lead.guestCount} Guests</span>
        </div>
      </div>

      {/* Internal Notes Preview */}
      {lead.internalNotes ? (
        <p className="p-2 bg-slate-50 rounded-lg text-[10px] text-slate-600 border border-slate-100 italic line-clamp-2">
          "{lead.internalNotes}"
        </p>
      ) : (
        <button
          onClick={onEditNote}
          className="text-[10px] text-slate-400 hover:text-slate-600 italic underline cursor-pointer"
        >
          + Add internal call notes
        </button>
      )}

      {/* Quote Status / Amount & Unified RFP-Style Invoice + Square Controls */}
      {quote ? (
        <div className="p-2.5 bg-amber-50/80 border border-amber-200/80 rounded-xl space-y-2">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-[9px] font-bold text-amber-900 uppercase tracking-wide">
                {isOfficial ? 'Booked Total' : 'Compiled Quote'}
              </p>
              <p className="text-sm font-black text-slate-950 font-mono tabular-nums">${quote.totalAmount.toFixed(2)}</p>
            </div>
            <div className="flex items-center gap-1">
              {quote.publicUuid && (
                <button
                  onClick={() => onPreview(quote.publicUuid)}
                  className="p-1 text-slate-500 hover:text-slate-900 bg-white border border-slate-200 rounded-lg cursor-pointer"
                  title="Preview Interactive Client Proposal"
                >
                  <Eye className="w-3.5 h-3.5" />
                </button>
              )}
              <button
                onClick={() => onShare(quote)}
                className="p-1 text-slate-600 hover:text-slate-950 bg-white border border-slate-200 rounded-lg cursor-pointer"
                title="Share Quote Link via Email / SMS"
              >
                <Share2 className="w-3.5 h-3.5" />
              </button>
              <button
                onClick={onCompile}
                className="px-2 py-1 bg-slate-900 hover:bg-slate-800 text-amber-400 font-bold text-[10px] rounded-lg transition-all cursor-pointer"
                title="Recalculate or Edit Quote"
              >
                Edit
              </button>
            </div>
          </div>

          {/* Square Sync Status Pill if Sent to Square: Dual Badges */}
          {(squareSync?.externalInvoiceId || invoice?.isSentToSquare) && (
            <div className="px-2 py-1 bg-indigo-50/70 border border-indigo-200 rounded-lg flex flex-col gap-1 text-[10px]">
              <div className="flex items-center justify-between gap-1.5">
                <span className="font-extrabold uppercase tracking-wider text-indigo-900 truncate flex items-center gap-1 text-[9px]">
                  <CreditCard className="w-2.5 h-2.5 text-indigo-600 shrink-0" />
                  <span>Sent To Square {squareSync?.externalInvoiceId ? `(${squareSync.externalInvoiceId})` : ''}</span>
                </span>
                {squarePayUrl && (
                  <button
                    type="button"
                    onClick={() => onCopySquareLink(quote.id, squarePayUrl)}
                    className="text-[9px] font-black text-indigo-900 bg-white hover:bg-indigo-50 px-1.5 py-0.5 rounded border border-indigo-200 shrink-0 flex items-center gap-0.5 cursor-pointer"
                    title="Copy Square Payment Link"
                  >
                    {isCopiedSquare ? <Check className="w-2.5 h-2.5 text-emerald-600" /> : <Copy className="w-2.5 h-2.5" />}
                    <span>{isCopiedSquare ? 'Copied' : 'Pay Link'}</span>
                  </button>
                )}
              </div>
              <div className="flex items-center justify-between">
                <span className="text-slate-500 font-medium text-[9px]">Status:</span>
                {invoice?.status === 'PAID_IN_FULL' || invoice?.status === 'paid' ? (
                  <span className="inline-flex items-center gap-1 font-bold text-emerald-700 bg-emerald-100/90 px-1.5 py-0.5 rounded text-[9px]">
                    <CheckCircle2 className="w-2.5 h-2.5" /> Paid in Full
                  </span>
                ) : invoice?.status === 'DEPOSIT_PAID' ? (
                  <span className="inline-flex items-center gap-1 font-bold text-teal-700 bg-teal-100/90 px-1.5 py-0.5 rounded text-[9px]">
                    <CheckCircle2 className="w-2.5 h-2.5" /> Deposit Paid
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1 font-bold text-amber-900 bg-amber-100/90 px-1.5 py-0.5 rounded text-[9px]">
                    <Clock className="w-2.5 h-2.5 text-amber-600" /> Pending Payment
                  </span>
                )}
              </div>
            </div>
          )}

          {/* Unified RFP-Style Invoice/Estimate & Square Action Buttons */}
          <div className="grid grid-cols-1 gap-1.5 pt-1 border-t border-amber-200/60">
            <button
              type="button"
              onClick={() => onOpenInvoice(quote)}
              disabled={isOpeningInvoice}
              className={`w-full py-1.5 px-2.5 font-black text-[10px] rounded-lg transition-all flex items-center justify-center gap-1.5 shadow-2xs cursor-pointer disabled:opacity-75 disabled:cursor-wait ${
                isOfficial
                  ? 'bg-emerald-600 hover:bg-emerald-500 text-white'
                  : 'bg-amber-400 hover:bg-amber-300 text-slate-950'
              }`}
              title="Open Official Invoice & Estimate Window (Branding, WA DOR Tax & PDF)"
            >
              {isOpeningInvoice ? (
                <RefreshCw className="w-3 h-3 animate-spin shrink-0" />
              ) : (
                <FileText className="w-3 h-3 shrink-0" />
              )}
              <span>
                {isOpeningInvoice
                  ? 'Processing...'
                  : invoice
                  ? squareSync?.externalInvoiceId
                    ? 'View Invoice · Square'
                    : 'View Invoice'
                  : isOfficial
                  ? 'Create Invoice'
                  : 'Create Invoice / Estimate'}
              </span>
            </button>

            <button
              type="button"
              onClick={() => onSendToSquare(quote)}
              disabled={isSendingSquare}
              className="w-full py-1.5 px-2.5 bg-indigo-600 hover:bg-indigo-500 disabled:opacity-50 text-white font-bold text-[10px] rounded-lg transition-all flex items-center justify-center gap-1.5 shadow-2xs cursor-pointer"
              title="Generate Square Invoice & Client Payment Link"
            >
              {isSendingSquare ? (
                <>
                  <RefreshCw className="w-3 h-3 animate-spin shrink-0" />
                  <span>Sending to Square...</span>
                </>
              ) : (
                <>
                  <Send className="w-3 h-3 shrink-0" />
                  <span>{squareSync?.externalInvoiceId ? 'Re-Sync Square Invoice' : 'Send to Square Invoice'}</span>
                </>
              )}
            </button>
          </div>
        </div>
      ) : (
        <button
          onClick={onCompile}
          className="w-full py-2 bg-slate-900 hover:bg-slate-800 text-amber-400 font-black text-xs rounded-xl transition-all shadow-2xs flex items-center justify-center gap-1.5 cursor-pointer"
        >
          <Calculator className="w-3.5 h-3.5 text-amber-400" />
          <span>Compile Rapid Quote</span>
        </button>
      )}
    </div>
  );
}
