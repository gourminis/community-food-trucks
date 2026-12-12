import React, { useState, useEffect, useRef } from 'react';
import { 
  DollarSign, Utensils, Users, MapPin, Calendar, Clock, 
  CheckCircle2, AlertCircle, Plus, Trash2, ShieldCheck, 
  Sparkles, Award, Send, RefreshCw, ChevronLeft, ChevronRight, X, 
  HelpCircle, Coffee, HeartHandshake, Zap, FileText,
  Bookmark, Package, MessageSquare, Printer, Eye, Save,
  SlidersHorizontal, Check, Lock, Palette, Edit3, History, Search, LayoutGrid, List, PlusCircle,
  AlertTriangle, XCircle, EyeOff, RotateCcw, QrCode, TrendingUp, Truck, CreditCard,
  CalendarDays, ArrowUpRight, Layers, MoreHorizontal
} from 'lucide-react';
import { useSearchParams } from 'react-router-dom';
import { useAuth } from '../../firebase';
import { cateringService, isPublicEventRequest, DEFAULT_PUBLIC_EVENT_GUARANTEE_TERMS } from '../../services/cateringService';
import { truckService } from '../../services/truckService';
import { taxService } from '../../services/taxService';
import { scheduleService } from '../../services/scheduleService';
import { locationService } from '../../services/locationService';
import { dashboardLayoutService, CateringViewMode } from '../../services/dashboardLayoutService';
import { 
  CateringRequest, 
  CateringBid, 
  CateringLineItem, 
  Truck as TruckType,
  CateringMenuPackage,
  CateringInvoice,
  CateringChangeOrder,
  AddOnItem,
  QuotePackageOption,
  Schedule,
  Location,
  ManualLead,
  ManualQuote
} from '../../types';
import { CateringInvoiceModal } from '../catering/CateringInvoiceModal';
import { CateringRFPMessagingDrawer } from '../catering/CateringRFPMessagingDrawer';
import { AutoRFPInquiryPromptModal } from '../catering/AutoRFPInquiryPromptModal';
import { RFPInquiryMessagingModal } from '../catering/RFPInquiryMessagingModal';
import { ClarificationRequestModal } from '../catering/ClarificationRequestModal';
import { CateringRequestDetail } from '../catering/CateringRequestDetail';
import { SavedPackagesCRUDManager } from '../catering/SavedPackagesCRUDManager';
import { ChangeOrderModal } from '../catering/ChangeOrderModal';
import { InvoiceVisualCustomizerModal } from '../catering/InvoiceVisualCustomizerModal';
import { OwnerNotificationCenter } from './OwnerNotificationCenter';
import { ManualLeadsPipelineTab } from '../catering/ManualLeadsPipelineTab';
import { OwnerEventCardCancellationUI } from './OwnerEventCardCancellationUI';
import { CateringCancellationReviewModal } from '../catering/CateringCancellationReviewModal';
import { RunOfShowModal } from '../catering/RunOfShowModal';
import { CalendarQuickAddModal, QuickAddMode } from './CalendarQuickAddModal';
import { CalendarDateRangePicker, CalendarDateRange, formatDateRangeLabel } from './CalendarDateRangePicker';
import { GoogleCalendarQuickButton } from './GoogleCalendarSyncPanel';

interface OwnerCateringBiddingTabProps {
  truckId?: string;
  ownerId?: string;
  trucks?: TruckType[];
  onSelectTruck?: (truckId: string) => void;
  initialSelectedRequestId?: string;
  initialOpenCancellationModal?: boolean;
  standaloneCalendarMode?: boolean;
  onNavigateToBookSpots?: () => void;
  onNavigateToCateringPipeline?: (mode?: 'MARKETPLACE' | 'MANUAL_CRM' | 'QR_LEADS') => void;
  onNavigateToBriefing?: (locationId?: string, bookingId?: string) => void;
}

const DEFAULT_LINE_ITEMS: CateringLineItem[] = [];

type FilterTab = 'ALL' | 'CANCELLATION_PENDING' | 'NEEDS_ATTENTION' | 'DRAFT' | 'SUBMITTED' | 'AWARDED' | 'LOST' | 'DECLINED';

export function OwnerCateringBiddingTab({ 
  truckId, 
  ownerId,
  trucks: propTrucks,
  onSelectTruck,
  initialSelectedRequestId,
  initialOpenCancellationModal,
  standaloneCalendarMode = false,
  onNavigateToBookSpots,
  onNavigateToCateringPipeline,
  onNavigateToBriefing
}: OwnerCateringBiddingTabProps) {
  const [searchParams, setSearchParams] = useSearchParams();
  const [dispatchedItems, setDispatchedItems] = useState<{ 
    request: CateringRequest; 
    existingBid?: CateringBid;
    fleetBids?: CateringBid[];
    matchedTruckIds?: string[];
    isDirectForTruck?: boolean;
    stateByTruckId?: Record<string, {
      existingBid?: CateringBid;
      computedState: 'NEEDS_ATTENTION' | 'DRAFT' | 'SUBMITTED' | 'AWARDED' | 'LOST' | 'CLOSED';
    }>;
    computedState: 'NEEDS_ATTENTION' | 'DRAFT' | 'SUBMITTED' | 'AWARDED' | 'LOST' | 'CLOSED';
  }[]>([]);
  const [myTrucks, setMyTrucks] = useState<TruckType[]>(propTrucks || []);
  const [packages, setPackages] = useState<CateringMenuPackage[]>([]);
  const [packagesByTruckMap, setPackagesByTruckMap] = useState<Record<string, CateringMenuPackage[]>>({});
  const [changeOrdersMap, setChangeOrdersMap] = useState<Record<string, CateringChangeOrder[]>>({});
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState<FilterTab>('ALL');
  const [portalMode, setPortalMode] = useState<'MARKETPLACE' | 'MANUAL_CRM' | 'QR_LEADS'>(() => {
    if (standaloneCalendarMode) return 'MARKETPLACE';
    const paramMode = searchParams.get('portalMode');
    if (paramMode === 'MANUAL_CRM' || paramMode === 'QR_LEADS') return paramMode;
    return 'MARKETPLACE';
  });

  const { currentUser } = useAuth();
  const effectiveUserId = ownerId || currentUser?.uid || '';
  const hasUserSelectedDensityRef = React.useRef(false);

  // Scalability & High-Density Controls
  const [eventTypeFilter, setEventTypeFilter] = useState<'ALL_TYPES' | 'PUBLIC_EVENT' | 'PRIVATE_CATERING'>('ALL_TYPES');
  const [sortOrder, setSortOrder] = useState<'DATE_ASC' | 'DATE_DESC' | 'BUDGET_DESC' | 'HEADCOUNT_DESC'>('DATE_ASC');
  const [searchQuery, setSearchQuery] = useState('');
  const [densityMode, setDensityMode] = useState<CateringViewMode>(() => {
    if (standaloneCalendarMode) return 'CALENDAR';
    if (effectiveUserId) {
      const cached = dashboardLayoutService.getCachedCateringViewMode(effectiveUserId);
      if (cached) return cached;
    }
    return 'GRID';
  });
  const [lastListDensityMode, setLastListDensityMode] = useState<'GRID' | 'DENSE_ROWS'>(() => {
    if (effectiveUserId) {
      const cachedList = dashboardLayoutService.getCachedCateringListViewMode(effectiveUserId);
      if (cachedList) return cachedList;
    }
    return 'GRID';
  });

  const handleSelectDensityMode = React.useCallback((mode: CateringViewMode) => {
    hasUserSelectedDensityRef.current = true;
    setDensityMode(mode);
    if (mode === 'GRID' || mode === 'DENSE_ROWS') {
      setLastListDensityMode(mode);
    }
    if (!standaloneCalendarMode && effectiveUserId) {
      dashboardLayoutService.saveUserCateringViewMode(effectiveUserId, mode).catch((err) => {
        console.warn('Could not sync catering view preference to Firestore:', err);
        setFeedback({
          type: 'error',
          message: 'Saved your view locally, but could not sync it to your account in the cloud.'
        });
        setTimeout(() => setFeedback(null), 4000);
      });
    }
  }, [effectiveUserId, standaloneCalendarMode]);

  useEffect(() => {
    if (standaloneCalendarMode) {
      setDensityMode('CALENDAR');
      return;
    }
    if (!effectiveUserId) return;

    let cancelled = false;
    hasUserSelectedDensityRef.current = false;

    const cachedView = dashboardLayoutService.getCachedCateringViewMode(effectiveUserId);
    const cachedList = dashboardLayoutService.getCachedCateringListViewMode(effectiveUserId);
    setDensityMode(cachedView ?? 'GRID');
    setLastListDensityMode(cachedList ?? (cachedView && cachedView !== 'CALENDAR' ? cachedView : 'GRID'));

    dashboardLayoutService.getUserCateringViewPreferences(effectiveUserId)
      .then((prefs) => {
        if (cancelled || hasUserSelectedDensityRef.current) return;
        if (prefs.viewMode) {
          setDensityMode(prefs.viewMode);
        }
        if (prefs.lastListViewMode) {
          setLastListDensityMode(prefs.lastListViewMode);
        }
      })
      .catch((err) => {
        console.warn('Could not load persisted catering view preference:', err);
      });

    return () => {
      cancelled = true;
    };
  }, [effectiveUserId, standaloneCalendarMode]);
  const [calendarMonthDate, setCalendarMonthDate] = useState<Date>(new Date());
  const [calendarDateRange, setCalendarDateRange] = useState<CalendarDateRange | null>(null);
  const [calendarRangeDisplayMode, setCalendarRangeDisplayMode] = useState<'GRID' | 'LIST'>('GRID');
  const [showStreetShiftsOverlay, setShowStreetShiftsOverlay] = useState<boolean>(true);
  const [showAllTrucksSchedule, setShowAllTrucksSchedule] = useState<boolean>(false);
  const [showBookedCaterings, setShowBookedCaterings] = useState<boolean>(true);
  const [showPendingBidRfps, setShowPendingBidRfps] = useState<boolean>(true);
  const calendarCommitmentFilter: 'ALL' | 'ACCEPTED' | 'PENDING' | 'NONE' =
    showBookedCaterings && showPendingBidRfps
      ? 'ALL'
      : showBookedCaterings
      ? 'ACCEPTED'
      : showPendingBidRfps
      ? 'PENDING'
      : 'NONE';
  const setCalendarCommitmentFilter = (mode: 'ALL' | 'ACCEPTED' | 'PENDING') => {
    if (mode === 'ALL') {
      setShowBookedCaterings(true);
      setShowPendingBidRfps(true);
    } else if (mode === 'ACCEPTED') {
      setShowBookedCaterings(true);
      setShowPendingBidRfps(false);
    } else {
      setShowBookedCaterings(false);
      setShowPendingBidRfps(true);
    }
  };
  const [includeManualLeadsOnCalendar, setIncludeManualLeadsOnCalendar] = useState<boolean>(true);
  const [selectedCalendarIsoDate, setSelectedCalendarIsoDate] = useState<string | null>(null);
  const [quickAddTarget, setQuickAddTarget] = useState<{ isoDate: string; mode: QuickAddMode } | null>(null);
  const [hoveredCalendarEventId, setHoveredCalendarEventId] = useState<string | null>(null);
  const hoverCloseTimeoutRef = React.useRef<ReturnType<typeof setTimeout> | null>(null);
  const [monthlyTargetCapacity, setMonthlyTargetCapacity] = useState<number>(12);
  const [hasAutoAlignedCalendarMonth, setHasAutoAlignedCalendarMonth] = useState<boolean>(false);
  const [manualLeads, setManualLeads] = useState<ManualLead[]>([]);
  const [manualQuotes, setManualQuotes] = useState<ManualQuote[]>([]);
  const [truckSchedules, setTruckSchedules] = useState<Schedule[]>([]);
  const [locationsMap, setLocationsMap] = useState<Record<string, Location>>({});
  const [invoicesMap, setInvoicesMap] = useState<Record<string, CateringInvoice>>({});
  const [isReconcilingSquareBatch, setIsReconcilingSquareBatch] = useState<boolean>(false);
  const [runOfShowInvoice, setRunOfShowInvoice] = useState<CateringInvoice | null>(null);

  const handleCalendarEventMouseEnter = (eventId: string) => {
    if (hoverCloseTimeoutRef.current) {
      clearTimeout(hoverCloseTimeoutRef.current);
      hoverCloseTimeoutRef.current = null;
    }
    setHoveredCalendarEventId(eventId);
  };

  const handleCalendarEventMouseLeave = () => {
    if (hoverCloseTimeoutRef.current) {
      clearTimeout(hoverCloseTimeoutRef.current);
    }
    hoverCloseTimeoutRef.current = setTimeout(() => {
      setHoveredCalendarEventId(null);
    }, 140);
  };
  const [currentPage, setCurrentPage] = useState(1);
  const [pageSize, setPageSize] = useState(12);

  // Proposal modal state
  const [activeRequestForBid, setActiveRequestForBid] = useState<CateringRequest | null>(null);
  const [activeExistingBid, setActiveExistingBid] = useState<CateringBid | null>(null);
  const [selectedTruckId, setSelectedTruckId] = useState<string>('');
  const [bidEventAddress, setBidEventAddress] = useState<string>('');
  const [bidTaxResolution, setBidTaxResolution] = useState<any>(null);
  const [taxResolving, setTaxResolving] = useState(false);
  const [lineItems, setLineItems] = useState<CateringLineItem[]>(DEFAULT_LINE_ITEMS);
  const [servingsPerHour, setServingsPerHour] = useState<number>(85);
  const [depositPct, setDepositPct] = useState<number>(25);
  const [proposalNotes, setProposalNotes] = useState('');
  const [dietaryCovered, setDietaryCovered] = useState<string[]>(['Gluten-Free Options', 'Vegetarian Options']);
  const [selectedPackageId, setSelectedPackageId] = useState<string>('');
  const [optionalAddOns, setOptionalAddOns] = useState<AddOnItem[]>([]);
  const [packageOptions, setPackageOptions] = useState<QuotePackageOption[]>([]);
  const [activeTierId, setActiveTierId] = useState<string>('');
  const [tierPresetToAddId, setTierPresetToAddId] = useState<string>('');
  const [publicResponseMode, setPublicResponseMode] = useState<'APPLY_TO_ATTEND' | 'MINIMUM_GUARANTEE'>('APPLY_TO_ATTEND');
  const [publicMinGuarantee, setPublicMinGuarantee] = useState<number>(1500);
  const [publicDepositHold, setPublicDepositHold] = useState<number>(1500);
  const [publicGuaranteeTerms, setPublicGuaranteeTerms] = useState<string>(DEFAULT_PUBLIC_EVENT_GUARANTEE_TERMS);
  const [packageModalInitialFilter, setPackageModalInitialFilter] = useState<'ALL' | 'PRIVATE_CATERING' | 'PUBLIC_EVENT'>('ALL');
  const [submittingBid, setSubmittingBid] = useState(false);
  const [savingDraft, setSavingDraft] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; message: string } | null>(null);

  // Auto RFP Inquiry Prompt Modal
  const [autoPromptRequest, setAutoPromptRequest] = useState<CateringRequest | null>(null);

  // Dedicated RFP Inquiry Clarification Modal
  const [inquiryModalRequest, setInquiryModalRequest] = useState<CateringRequest | null>(null);

  // Focused Catering Request Detail View
  const [selectedDetailItem, setSelectedDetailItem] = useState<{
    request: CateringRequest;
    existingBid?: CateringBid;
    computedState: any;
  } | null>(null);

  // Message statistics per request
  const [messageStatsMap, setMessageStatsMap] = useState<Record<string, { total: number; unread: number }>>({});

  // Package CRUD Manager Modal
  const [showPackageCRUDModal, setShowPackageCRUDModal] = useState(false);

  // Change Order Modal State
  const [changeOrderTarget, setChangeOrderTarget] = useState<{ request: CateringRequest; bid: CateringBid } | null>(null);

  // Visual Invoice Customizer Modal State
  const [showInvoiceCustomizer, setShowInvoiceCustomizer] = useState(false);

  // RFP Messaging Drawer State
  const [messagingReq, setMessagingReq] = useState<CateringRequest | null>(null);

  // Invoice Modal State
  const [viewInvoice, setViewInvoice] = useState<CateringInvoice | null>(null);
  const [loadingInvoice, setLoadingInvoice] = useState(false);
  const [showHeaderToolsMenu, setShowHeaderToolsMenu] = useState(false);
  const [loadingInvoiceId, setLoadingInvoiceId] = useState<string | null>(null);

  // Cancellation Review Modal State
  const [cancellationReviewTarget, setCancellationReviewTarget] = useState<{ request: CateringRequest; bid?: CateringBid } | null>(null);

  // RFP Permanent Deletion State & Handler
  const [deleteConfirmReqId, setDeleteConfirmReqId] = useState<string | null>(null);
  const [deletingReqId, setDeletingReqId] = useState<string | null>(null);

  const handleDeleteRfp = async (reqId: string) => {
    if (!reqId) return;
    setDeletingReqId(reqId);

    // Optimistically update local state immediately so RFP disappears from UI without a page refresh
    setDispatchedItems(prev => prev.filter(item => item.request.id !== reqId));
    setDeleteConfirmReqId(null);

    if (selectedDetailItem && selectedDetailItem.request.id === reqId) {
      setSelectedDetailItem(null); // Return to list view if detail panel is open
    }

    try {
      await cateringService.deleteCateringRequest(reqId);
      setFeedback({ type: 'success', message: 'RFP permanently deleted from platform.' });
      setTimeout(() => setFeedback(null), 3000);
    } catch (err: any) {
      console.error('Failed to delete RFP from Owner Portal:', err);
      setFeedback({ type: 'error', message: 'Failed to delete RFP: ' + (err.message || 'Error') });
      // Re-sync with backend if failure occurs
      await loadData();
    } finally {
      setDeletingReqId(null);
    }
  };

  // Cancel Event Bid State & Handler (Removes RFP & Bid from this Food Truck Owner's Pipeline)
  const [cancelBidTarget, setCancelBidTarget] = useState<{ requestId: string; bidId?: string; eventTitle?: string } | null>(null);
  const [isCancellingBid, setIsCancellingBid] = useState(false);

  const handleConfirmCancelEventBid = async () => {
    if (!cancelBidTarget) return;
    const targetTruck = myTrucks.find(t => t.id === selectedTruckId) || myTrucks[0];
    const activeTruckId = targetTruck?.id || truckId || 'truck-1';
    const { requestId, bidId } = cancelBidTarget;
    setIsCancellingBid(true);

    // Optimistically remove from owner's RFP pipeline
    setDispatchedItems(prev => prev.filter(item => item.request.id !== requestId));
    if (selectedDetailItem && selectedDetailItem.request.id === requestId) {
      setSelectedDetailItem(null);
    }
    setCancelBidTarget(null);

    try {
      await cateringService.cancelEventBidForTruck(requestId, activeTruckId, bidId);
      setFeedback({
        type: 'success',
        message: 'Event bid cancelled and removed from your food truck RFP pipeline.',
      });
      setTimeout(() => setFeedback(null), 4000);
    } catch (err: any) {
      console.error('Failed to cancel event bid:', err);
      setFeedback({
        type: 'error',
        message: 'Failed to cancel event bid: ' + (err.message || 'Error'),
      });
      await loadData();
    } finally {
      setIsCancellingBid(false);
    }
  };

  // Owner Override: Accept Bid on Client's Behalf & Issue Official Invoice
  const [overrideInvoiceTarget, setOverrideInvoiceTarget] = useState<{ request: CateringRequest; bid: CateringBid } | null>(null);
  const [overrideSelectedTierId, setOverrideSelectedTierId] = useState<string>('');
  const [overrideSelectedAddOnIds, setOverrideSelectedAddOnIds] = useState<string[]>([]);
  const [isOverridingInvoice, setIsOverridingInvoice] = useState(false);

  const openOwnerOverrideModal = (req: CateringRequest, bid: CateringBid) => {
    setOverrideSelectedTierId(bid.selectedPackageOptionId || (bid.packageOptions?.[0]?.id ?? ''));
    setOverrideSelectedAddOnIds(Array.isArray(bid.selectedAddOnIds) ? [...bid.selectedAddOnIds] : []);
    setOverrideInvoiceTarget({ request: req, bid });
  };

  const handleConfirmOwnerOverrideInvoice = async () => {
    if (!overrideInvoiceTarget) return;
    setIsOverridingInvoice(true);
    try {
      const { invoice } = await cateringService.ownerOverrideAcceptAndCreateInvoice(
        overrideInvoiceTarget.request.id,
        overrideInvoiceTarget.bid.id,
        {
          selectedPackageOptionId: overrideSelectedTierId || undefined,
          selectedAddOnIds: overrideSelectedAddOnIds,
        }
      );
      setInvoicesMap(prev => ({
        ...prev,
        [overrideInvoiceTarget.request.id]: invoice,
        [overrideInvoiceTarget.bid.id]: invoice,
        [invoice.id]: invoice,
      }));
      setOverrideInvoiceTarget(null);
      await loadData();
      setViewInvoice(invoice);
      setFeedback({
        type: 'success',
        message: 'Bid accepted via Owner Override & Official Invoice created! Client can now view and print it in their Catering Vault.',
      });
      setTimeout(() => setFeedback(null), 5000);
    } catch (err: any) {
      console.error('Owner override failed:', err);
      setFeedback({
        type: 'error',
        message: 'Failed to override and issue invoice: ' + (err.message || 'Error'),
      });
    } finally {
      setIsOverridingInvoice(false);
    }
  };

  // RFP Decline / Pass / Hide State & Handlers
  const [declineConfirmReqId, setDeclineConfirmReqId] = useState<string | null>(null);
  const [declineReasonText, setDeclineReasonText] = useState('');
  const [decliningReqId, setDecliningReqId] = useState<string | null>(null);

  const handleDeclineRfp = async (reqId: string, reason?: string) => {
    const targetTruck = myTrucks.find(t => t.id === selectedTruckId) || myTrucks[0];
    const activeTruckId = targetTruck?.id || truckId || 'truck-1';
    if (!reqId || !activeTruckId) return;

    setDecliningReqId(reqId);

    setDispatchedItems(prev => prev.map(item => {
      if (item.request.id === reqId) {
        const currentDeclined = new Set(item.request.declinedTruckIds || []);
        currentDeclined.add(activeTruckId);
        const currentDeclinedTrucks = item.request.declinedTrucks || [];
        return {
          ...item,
          request: {
            ...item.request,
            declinedTruckIds: Array.from(currentDeclined),
            declinedTrucks: [
              ...currentDeclinedTrucks.filter(t => t.truckId !== activeTruckId),
              {
                truckId: activeTruckId,
                truckName: targetTruck?.name || 'Food Truck',
                declinedAt: new Date().toISOString(),
                reason: reason || 'Vendor opted out / passed'
              }
            ]
          }
        };
      }
      return item;
    }));

    setDeclineConfirmReqId(null);
    setDeclineReasonText('');

    if (selectedDetailItem && selectedDetailItem.request.id === reqId) {
      setSelectedDetailItem(null);
    }

    try {
      await cateringService.declineRequestForTruck(
        reqId,
        activeTruckId,
        targetTruck?.name || 'Food Truck',
        reason || 'Vendor opted out / passed'
      );
      setFeedback({ type: 'success', message: 'RFP passed and moved to Declined / Passed tab.' });
      setTimeout(() => setFeedback(null), 3000);
    } catch (err: any) {
      console.error('Failed to decline RFP:', err);
      setFeedback({ type: 'error', message: 'Failed to decline RFP: ' + (err.message || 'Error') });
      await loadData();
    } finally {
      setDecliningReqId(null);
    }
  };

  const handleHideRfp = async (reqId: string) => {
    const targetTruck = myTrucks.find(t => t.id === selectedTruckId) || myTrucks[0];
    const activeTruckId = targetTruck?.id || truckId || 'truck-1';
    if (!reqId || !activeTruckId) return;

    setDispatchedItems(prev => prev.map(item => {
      if (item.request.id === reqId) {
        const currentHidden = new Set(item.request.hiddenTruckIds || []);
        currentHidden.add(activeTruckId);
        return {
          ...item,
          request: {
            ...item.request,
            hiddenTruckIds: Array.from(currentHidden)
          }
        };
      }
      return item;
    }));

    if (selectedDetailItem && selectedDetailItem.request.id === reqId) {
      setSelectedDetailItem(null);
    }

    try {
      await cateringService.hideRequestForTruck(reqId, activeTruckId);
      setFeedback({ type: 'success', message: 'RFP archived and hidden from workspace.' });
      setTimeout(() => setFeedback(null), 3000);
    } catch (err: any) {
      console.error('Failed to hide RFP:', err);
      await loadData();
    }
  };

  const handleReopenRfp = async (reqId: string) => {
    const targetTruck = myTrucks.find(t => t.id === selectedTruckId) || myTrucks[0];
    const activeTruckId = targetTruck?.id || truckId || 'truck-1';
    if (!reqId || !activeTruckId) return;

    setDispatchedItems(prev => prev.map(item => {
      if (item.request.id === reqId) {
        return {
          ...item,
          request: {
            ...item.request,
            declinedTruckIds: (item.request.declinedTruckIds || []).filter(id => id !== activeTruckId),
            hiddenTruckIds: (item.request.hiddenTruckIds || []).filter(id => id !== activeTruckId),
            declinedTrucks: (item.request.declinedTrucks || []).filter(t => t.truckId !== activeTruckId)
          }
        };
      }
      return item;
    }));

    try {
      await cateringService.reopenRequestForTruck(reqId, activeTruckId);
      setFeedback({ type: 'success', message: 'RFP restored to Open Opportunities.' });
      setTimeout(() => setFeedback(null), 3000);
    } catch (err: any) {
      console.error('Failed to reopen RFP:', err);
      await loadData();
    }
  };

  const loadData = async (overrideTruckId?: string) => {
    setLoading(true);
    try {
      let trucks: TruckType[] = propTrucks && propTrucks.length > 0 ? [...propTrucks] : [];
      if (trucks.length === 0 && ownerId) {
        trucks = await truckService.getTrucksByOwner(ownerId);
      }
      if (trucks.length === 0 && truckId) {
        const singleTruck = await truckService.getTruckById(truckId);
        if (singleTruck) trucks = [singleTruck];
      }
      if (trucks.length === 0 && !ownerId && !truckId) {
        trucks = await truckService.getAllTrucks();
      }

      setMyTrucks(trucks);
      const targetTruckId =
        overrideTruckId ||
        selectedTruckId ||
        truckId ||
        (trucks.length > 0 ? trucks[0].id : undefined) ||
        'truck-1';
      if (selectedTruckId !== targetTruckId) {
        setSelectedTruckId(targetTruckId);
      }

      const truckIdsToLoadPackages = Array.from(new Set([targetTruckId, ...trucks.map(t => t.id)].filter(Boolean)));
      const [list, pkgsByTruck, allScheds, allLocs, manualLeadsByTruck, manualQuotesByTruck, invoicesByTruck] = await Promise.all([
        cateringService.getDispatchedRequestsForTruck(targetTruckId, truckIdsToLoadPackages),
        Promise.all(truckIdsToLoadPackages.map(id => cateringService.getPackagesForTruck(id).catch(() => [] as CateringMenuPackage[]))),
        scheduleService.getAllSchedules().catch(() => [] as Schedule[]),
        locationService.getAllLocations().catch(() => [] as Location[]),
        Promise.all(truckIdsToLoadPackages.map(id => cateringService.getManualLeadsForTruck(id).catch(() => [] as ManualLead[]))),
        Promise.all(truckIdsToLoadPackages.map(id => cateringService.getManualQuotesForTruck(id).catch(() => [] as ManualQuote[]))),
        Promise.all(truckIdsToLoadPackages.map(id => cateringService.getInvoicesForTruck(id).catch(() => [] as CateringInvoice[]))),
      ]);

      const nextPkgMap: Record<string, CateringMenuPackage[]> = {};
      truckIdsToLoadPackages.forEach((tid, idx) => {
        const rawList = pkgsByTruck[idx] || [];
        const dedup = new Map<string, CateringMenuPackage>();
        rawList.forEach(p => dedup.set(p.id, cateringService.normalizeMenuPackagePricing(p)));
        nextPkgMap[tid] = Array.from(dedup.values());
      });
      setPackagesByTruckMap(nextPkgMap);

      const dedupManualLeads = new Map<string, ManualLead>();
      truckIdsToLoadPackages.forEach((tid, idx) => {
        (manualLeadsByTruck[idx] || []).forEach(lead => {
          dedupManualLeads.set(lead.id, { ...lead, truckId: lead.truckId || tid });
        });
      });

      const dedupManualQuotes = new Map<string, ManualQuote>();
      truckIdsToLoadPackages.forEach((tid, idx) => {
        (manualQuotesByTruck[idx] || []).forEach(q => {
          dedupManualQuotes.set(q.id, { ...q, truckId: q.truckId || tid });
        });
      });

      const activeTruckPackages = nextPkgMap[targetTruckId] || [];

      setDispatchedItems(list);
      setPackages(activeTruckPackages);
      setManualLeads(Array.from(dedupManualLeads.values()));
      setManualQuotes(Array.from(dedupManualQuotes.values()));
      const ownerTruckIds = new Set(trucks.map(t => t.id));
      if (targetTruckId) ownerTruckIds.add(targetTruckId);
      setTruckSchedules(
        allScheds.filter(s => ownerTruckIds.has(s.truckId) && s.status !== 'rejected' && s.status !== 'cancelled')
      );
      const locDict: Record<string, Location> = {};
      allLocs.forEach(l => { locDict[l.id] = l; });
      setLocationsMap(locDict);

      const invMap: Record<string, CateringInvoice> = {};
      invoicesByTruck.flat().forEach(inv => {
        if ((inv as any)._isUnsavedDraft) return;
        if (inv.requestId) invMap[inv.requestId] = inv;
        if (inv.bidId) invMap[inv.bidId] = inv;
        if (inv.id) invMap[inv.id] = inv;
      });

      // Ensure any request in the dispatched list that has a persisted invoice by requestId or bidId is also mapped
      await Promise.all(
        list.map(async (item) => {
          if (!invMap[item.request.id]) {
            try {
              let foundInv = await cateringService.getInvoiceByRequestId(item.request.id);
              if (!foundInv && item.existingBid?.id) {
                foundInv = await cateringService.getInvoiceByManualQuoteId(item.existingBid.id, item.request.id);
              }
              if (foundInv && !(foundInv as any)._isUnsavedDraft) {
                if (foundInv.requestId) invMap[foundInv.requestId] = foundInv;
                if (foundInv.bidId) invMap[foundInv.bidId] = foundInv;
                if (foundInv.id) invMap[foundInv.id] = foundInv;
              }
            } catch {
              // ignore
            }
          }
        })
      );
      setInvoicesMap(prev => ({
        ...prev,
        ...invMap,
      }));

      // Load change orders and message statistics for requests
      const ordersMap: Record<string, CateringChangeOrder[]> = {};
      const msgStats: Record<string, { total: number; unread: number }> = {};

      await Promise.all(
        list.map(async (item) => {
          if (item.existingBid?.id) {
            try {
              const cos = await cateringService.getChangeOrdersForBid(item.existingBid.id);
              if (cos.length > 0) {
                ordersMap[item.existingBid.id] = cos;
              }
            } catch (e) {
              // ignore
            }
          }

          try {
            const msgs = await cateringService.getMessagesForRequest(item.request.id);
            const unread = msgs.filter(m => m.senderType === 'CLIENT' && !m.isRead).length;
            msgStats[item.request.id] = { total: msgs.length, unread };
          } catch (e) {
            // ignore
          }
        })
      );
      setChangeOrdersMap(ordersMap);
      setMessageStatsMap(msgStats);
    } catch (err: any) {
      console.error('Failed to load owner catering opportunities:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (truckId && truckId !== selectedTruckId) {
      setSelectedTruckId(truckId);
      setShowAllTrucksSchedule(false);
      loadData(truckId);
    } else {
      loadData();
    }

    // Real-time listener for deleted or updated RFPs from Foodie Hub
    const unsubscribe = cateringService.subscribeToRequests((liveRequests) => {
      const liveIdSet = new Set(liveRequests.map(r => r.id));
      setDispatchedItems(prev => prev.filter(item => liveIdSet.has(item.request.id)));
    });

    return () => {
      unsubscribe();
    };
  }, [truckId, ownerId]);

  const handleSelectActiveTruck = async (nextTruckId: string) => {
    if (!nextTruckId) return;
    setShowAllTrucksSchedule(false);
    setSelectedTruckId(nextTruckId);
    if (onSelectTruck) {
      onSelectTruck(nextTruckId);
    }
    await loadData(nextTruckId);
  };

  // Deep-link auto-selection effect for cancellation reviews, calendar RFP click-throughs & notifications
  const targetRequestId = initialSelectedRequestId || searchParams.get('requestId') || searchParams.get('cancellationRequestId');
  const targetCancellationFlag = initialOpenCancellationModal || searchParams.get('openCancellation') === 'true' || searchParams.get('cancellation') === 'true';
  const targetOpenProposalFlag = searchParams.get('openProposal') === 'true';
  const handledDeepLinkKeyRef = useRef<string | null>(null);

  const clearDeepLinkParams = () => {
    const next = new URLSearchParams(searchParams);
    let mutated = false;
    ['requestId', 'cancellationRequestId', 'cancellation', 'openCancellation', 'openProposal'].forEach((key) => {
      if (next.has(key)) {
        next.delete(key);
        mutated = true;
      }
    });
    if (mutated) {
      setSearchParams(next, { replace: true });
    }
  };

  useEffect(() => {
    if (!targetRequestId) {
      handledDeepLinkKeyRef.current = null;
      return;
    }
    if (dispatchedItems.length === 0) return;
    const deepLinkKey = `${targetRequestId}:${targetCancellationFlag}:${targetOpenProposalFlag}`;
    if (handledDeepLinkKeyRef.current === deepLinkKey) return;

    const target = dispatchedItems.find(i => i.request.id === targetRequestId);
    if (target) {
      handledDeepLinkKeyRef.current = deepLinkKey;
      const isPendingCancel =
        target.request.status === 'cancellation_pending' ||
        String(target.request.status || '').toUpperCase() === 'CANCELLATION_REQUESTED';
      if (isPendingCancel || targetCancellationFlag) {
        if (isPendingCancel) {
          setActiveTab('CANCELLATION_PENDING');
          setCancellationReviewTarget({ request: target.request, bid: target.existingBid });
        }
      }
      setSelectedDetailItem(target);
      if (targetOpenProposalFlag && !isPendingCancel) {
        openBidEditor(target.request, target.existingBid);
      }
      // Consume one-shot modal trigger flags from URL so subsequent data reloads never re-open the drawer
      if (targetCancellationFlag || targetOpenProposalFlag) {
        const next = new URLSearchParams(searchParams);
        next.delete('cancellation');
        next.delete('openCancellation');
        next.delete('openProposal');
        setSearchParams(next, { replace: true });
      }
    }
  }, [targetRequestId, dispatchedItems, targetCancellationFlag, targetOpenProposalFlag]);

  const resolveNormalizedPackageItems = (pkg: CateringMenuPackage): { items: CateringLineItem[]; baseRate: number } => {
    const normalized = cateringService.normalizeMenuPackagePricing(pkg);
    const clonedItems = normalized.lineItems.map(li => ({
      ...li,
      price: Number(li.price ?? li.unitPrice) || 0,
      unitPrice: Number(li.price ?? li.unitPrice) || 0,
    }));
    const baseRate =
      Number(normalized.basePricePerPerson) ||
      clonedItems.reduce((acc, item) => acc + (Number(item.price) || 0), 0);
    return { items: clonedItems, baseRate };
  };

  const reconcileTierWithSavedPackages = (tier: QuotePackageOption, availablePackages: CateringMenuPackage[]): QuotePackageOption => {
    const matchedPkg = availablePackages.find(
      p =>
        (tier.packageId && p.id === tier.packageId) ||
        (tier.packageName && p.packageName.trim().toLowerCase() === tier.packageName.trim().toLowerCase())
    );
    if (!matchedPkg) return tier;
    const { items, baseRate } = resolveNormalizedPackageItems(matchedPkg);
    return {
      ...tier,
      packageId: matchedPkg.id,
      packageName: matchedPkg.packageName,
      description: tier.description || matchedPkg.description || items.map(li => li.title).join(', '),
      basePricePerPerson: baseRate,
      lineItems: items,
      optionalAddOns: tier.optionalAddOns && tier.optionalAddOns.length > 0 ? tier.optionalAddOns : (matchedPkg.optionalAddOns || []),
    };
  };

  const hydrateProposalStateForTruck = async (
    req: CateringRequest,
    targetTruckId: string,
    existingBidForTruck?: CateringBid | null
  ) => {
    setSelectedTruckId(targetTruckId);
    let truckPkgs = packagesByTruckMap[targetTruckId];
    if (!truckPkgs) {
      truckPkgs = await cateringService.getPackagesForTruck(targetTruckId).catch(() => []);
      setPackagesByTruckMap(prev => ({ ...prev, [targetTruckId]: truckPkgs }));
    }
    setPackages(truckPkgs);

    const truckObj = myTrucks.find(t => t.id === targetTruckId) || (await truckService.getTruckById(targetTruckId).catch(() => undefined));
    const truckExtrasAsAddOns: AddOnItem[] = (truckObj?.cateringPresetConfig?.extrasPresets || []).map((ex, idx) => ({
      id: ex.id || `preset-add-${idx}`,
      name: ex.name,
      pricePerUnit: Number(ex.unit_price ?? ex.pricePerUnit) || 0,
      unitLabel: ex.unitLabel || (ex.calculation_type === 'flat_fee' ? 'flat fee' : 'per person'),
      calculation_type: ex.calculation_type || 'per_guest',
      category: (ex.category || 'Side') as AddOnItem['category'],
      inclusionMode: 'OPTIONAL_UPSELL',
    }));

    setActiveExistingBid(existingBidForTruck || null);
    setBidEventAddress(existingBidForTruck?.eventAddress || req.eventAddress || 'Bellevue, WA');
    const isPubEvent = isPublicEventRequest(req);
    const publicPkgs = truckPkgs.filter(p => p.packageType === 'PUBLIC_EVENT');
    const privatePkgs = truckPkgs.filter(p => p.packageType !== 'PUBLIC_EVENT');

    if (existingBidForTruck) {
      const isExistingBidLocked = cateringService.isBidImmutable(existingBidForTruck) || req.status === 'AWARDED';
      setServingsPerHour(existingBidForTruck.servingsPerHourRate || 85);
      setDepositPct(existingBidForTruck.depositRequiredPct || 25);
      setProposalNotes(existingBidForTruck.proposalNotes || '');
      setDietaryCovered(existingBidForTruck.dietaryAccommodations || []);
      setOptionalAddOns(existingBidForTruck.optionalAddOns || truckExtrasAsAddOns);
      if (isPubEvent || existingBidForTruck.proposalType === 'PUBLIC_EVENT' || existingBidForTruck.publicEventResponseMode) {
        const hydratedMode: 'APPLY_TO_ATTEND' | 'MINIMUM_GUARANTEE' =
          existingBidForTruck.publicEventResponseMode ||
          (Number(existingBidForTruck.totalBidAmount) === 0 ? 'APPLY_TO_ATTEND' : 'MINIMUM_GUARANTEE');
        const hydratedGuar =
          Number(existingBidForTruck.minimumGuaranteeAmount ?? existingBidForTruck.totalBidAmount) || 1500;
        const hydratedHold =
          Number(
            existingBidForTruck.depositHoldAmount ??
              existingBidForTruck.minimumGuaranteeAmount ??
              existingBidForTruck.totalBidAmount
          ) || hydratedGuar;
        setPublicResponseMode(hydratedMode);
        setPublicMinGuarantee(hydratedGuar > 0 ? hydratedGuar : 1500);
        setPublicDepositHold(hydratedHold > 0 ? hydratedHold : 1500);
        setPublicGuaranteeTerms(existingBidForTruck.guaranteeTerms || DEFAULT_PUBLIC_EVENT_GUARANTEE_TERMS);
      }
      if (existingBidForTruck.packageOptions && existingBidForTruck.packageOptions.length > 0) {
        const hydratedOptions = existingBidForTruck.packageOptions.map(opt =>
          isExistingBidLocked ? opt : reconcileTierWithSavedPackages(opt, truckPkgs)
        );
        setPackageOptions(hydratedOptions);
        const defTier = hydratedOptions.find(o => o.id === existingBidForTruck.selectedPackageOptionId) || hydratedOptions[0];
        setActiveTierId(defTier.id);
        setSelectedPackageId(defTier.packageId || '');
        setLineItems((defTier.lineItems || existingBidForTruck.lineItems).map(li => ({ ...li })));
      } else {
        const initTierId = `bid-tier-${Date.now()}`;
        const initRate = existingBidForTruck.lineItems.reduce((acc, li) => acc + (Number(li.price) || 0), 0);
        const rawTier: QuotePackageOption = {
          id: initTierId,
          tierName: existingBidForTruck.selectedPackageTierName || 'Option 1 — Standard Tier',
          packageName: 'Primary Catering Package',
          description: existingBidForTruck.lineItems.map(li => li.title).filter(Boolean).join(', '),
          basePricePerPerson: initRate,
          lineItems: existingBidForTruck.lineItems,
          optionalAddOns: existingBidForTruck.optionalAddOns || [],
          isRecommended: true,
        };
        const hydratedTier = isExistingBidLocked ? rawTier : reconcileTierWithSavedPackages(rawTier, truckPkgs);
        setPackageOptions([hydratedTier]);
        setActiveTierId(initTierId);
        setSelectedPackageId(hydratedTier.packageId || '');
        setLineItems(hydratedTier.lineItems.map(li => ({ ...li })));
      }
    } else if (isPubEvent) {
      const initTierId = `bid-tier-${Date.now()}`;
      const firstPublicPkg = publicPkgs[0] || truckPkgs[0];
      setPublicResponseMode('APPLY_TO_ATTEND');
      if (firstPublicPkg) {
        const { items: clonedItems, baseRate: computedRate } = resolveNormalizedPackageItems(firstPublicPkg);
        const guarAmt = Number(firstPublicPkg.minimumGuaranteeAmount) || 1500;
        const holdAmt = Number(firstPublicPkg.depositHoldAmount ?? guarAmt) || guarAmt;
        setSelectedPackageId(firstPublicPkg.id);
        setLineItems(clonedItems);
        setServingsPerHour(firstPublicPkg.estimatedServingRatePerHour || 95);
        setDepositPct(100);
        setPublicMinGuarantee(guarAmt);
        setPublicDepositHold(holdAmt);
        setPublicGuaranteeTerms(firstPublicPkg.guaranteeRefundPolicy || DEFAULT_PUBLIC_EVENT_GUARANTEE_TERMS);
        setDietaryCovered(firstPublicPkg.dietaryFlags?.length ? firstPublicPkg.dietaryFlags : (req.dietaryPreferences || []));
        setProposalNotes(
          `${truckObj?.name || 'Our food truck'} would love to serve at ${req.eventTitle || 'your public event'}! Attached is our walk-up event menu "${firstPublicPkg.packageName}".`
        );
        setOptionalAddOns([]);
        setPackageOptions([{
          id: initTierId,
          packageId: firstPublicPkg.id,
          tierName: 'Public Event Walk-Up Menu',
          packageName: firstPublicPkg.packageName,
          description: firstPublicPkg.description || clonedItems.map(li => li.title).join(', '),
          basePricePerPerson: computedRate,
          minimumGuaranteeAmount: guarAmt,
          depositHoldAmount: holdAmt,
          guaranteeRefundPolicy: firstPublicPkg.guaranteeRefundPolicy || DEFAULT_PUBLIC_EVENT_GUARANTEE_TERMS,
          lineItems: clonedItems,
          optionalAddOns: [],
          isRecommended: true,
        }]);
        setActiveTierId(initTierId);
      } else {
        setSelectedPackageId('');
        const defaultPublicItems: CateringLineItem[] = [
          { title: 'Signature Gourmet Entree', price: 15, unitPrice: 15, category: 'entree', description: 'Served hot at the walk-up window' },
          { title: 'House Specialty Side', price: 6, unitPrice: 6, category: 'side', description: 'Available a la carte' },
        ];
        setLineItems(defaultPublicItems);
        setServingsPerHour(95);
        setDepositPct(100);
        setPublicMinGuarantee(1500);
        setPublicDepositHold(1500);
        setPublicGuaranteeTerms(DEFAULT_PUBLIC_EVENT_GUARANTEE_TERMS);
        setDietaryCovered(req.dietaryPreferences || []);
        setProposalNotes(
          `${truckObj?.name || 'Our food truck'} is excited to serve at ${req.eventTitle || 'your public event'}! We are fully permitted, insured, and ready for high-volume walk-up service.`
        );
        setOptionalAddOns([]);
        setPackageOptions([{
          id: initTierId,
          tierName: 'Public Event Walk-Up Menu',
          packageName: 'Public Event Menu',
          description: '',
          basePricePerPerson: 15,
          lineItems: defaultPublicItems,
          optionalAddOns: [],
          isRecommended: true,
        }]);
        setActiveTierId(initTierId);
      }
    } else {
      const initTierId = `bid-tier-${Date.now()}`;
      const firstSavedPkg = privatePkgs[0] || truckPkgs[0];
      if (firstSavedPkg) {
        const { items: clonedItems, baseRate: computedRate } = resolveNormalizedPackageItems(firstSavedPkg);
        let pkgAddOns: AddOnItem[] = [];
        if (firstSavedPkg.optionalAddOns && firstSavedPkg.optionalAddOns.length > 0) {
          pkgAddOns = [...firstSavedPkg.optionalAddOns];
        } else if (Array.isArray(firstSavedPkg.addon_items)) {
          pkgAddOns = [...firstSavedPkg.addon_items];
        } else if (firstSavedPkg.addon_items) {
          const { sides = [], drinks = [], desserts = [], equipment = [] } = firstSavedPkg.addon_items as any;
          pkgAddOns = [...sides, ...drinks, ...desserts, ...equipment];
        }
        const mergedAddOnsMap = new Map<string, AddOnItem>();
        pkgAddOns.forEach(a => mergedAddOnsMap.set(a.id || a.name, {
          ...a,
          inclusionMode: a.inclusionMode || (a.isDefaultIncluded ? 'INCLUDED' : 'OPTIONAL_UPSELL'),
        }));
        truckExtrasAsAddOns.forEach(a => {
          const k = a.id || a.name;
          if (!mergedAddOnsMap.has(k)) mergedAddOnsMap.set(k, a);
        });

        setSelectedPackageId(firstSavedPkg.id);
        setLineItems(clonedItems);
        setServingsPerHour(firstSavedPkg.estimatedServingRatePerHour || 85);
        setDepositPct(firstSavedPkg.depositPercentage || 25);
        setDietaryCovered(firstSavedPkg.dietaryFlags?.length ? firstSavedPkg.dietaryFlags : (req.dietaryPreferences || []));
        setProposalNotes(
          `Proposal from ${truckObj?.name || 'our food truck'} featuring "${firstSavedPkg.packageName}": ${firstSavedPkg.description || `Fresh catering for ${req.headcount} guests.`}`
        );
        setOptionalAddOns(Array.from(mergedAddOnsMap.values()));
        setPackageOptions([{
          id: initTierId,
          packageId: firstSavedPkg.id,
          tierName: 'Option 1 — Recommended Tier',
          packageName: firstSavedPkg.packageName,
          description: firstSavedPkg.description || clonedItems.map(li => li.title).join(', '),
          basePricePerPerson: computedRate,
          lineItems: clonedItems,
          optionalAddOns: Array.from(mergedAddOnsMap.values()),
          isRecommended: true,
        }]);
        setActiveTierId(initTierId);
      } else {
        setSelectedPackageId('');
        setLineItems(DEFAULT_LINE_ITEMS);
        setServingsPerHour(85);
        setDepositPct(25);
        setProposalNotes(`We are excited to cater your ${req.eventType} with ${truckObj?.name || 'our food truck'}! Our team is King County health-permitted and equipped to serve all ${req.headcount} guests efficiently.`);
        setDietaryCovered(req.dietaryPreferences || []);
        setOptionalAddOns(truckExtrasAsAddOns);
        setPackageOptions([{
          id: initTierId,
          tierName: 'Option 1 — Recommended Tier',
          packageName: 'Custom Catering Package',
          description: '',
          basePricePerPerson: 0,
          lineItems: DEFAULT_LINE_ITEMS,
          optionalAddOns: truckExtrasAsAddOns,
          isRecommended: true,
        }]);
        setActiveTierId(initTierId);
      }
    }
  };

  const openBidEditor = (req: CateringRequest, existingBid?: CateringBid, overrideTruckId?: string) => {
    setActiveRequestForBid(req);
    const resolvedTruckId =
      overrideTruckId ||
      existingBid?.truckId ||
      selectedTruckId ||
      truckId ||
      (myTrucks.length > 0 ? myTrucks[0].id : 'truck-1');

    // Check if there is an existing bid specifically for resolvedTruckId
    const itemMatch = dispatchedItems.find(i => i.request.id === req.id);
    const bidForTargetTruck =
      existingBid && existingBid.truckId === resolvedTruckId
        ? existingBid
        : itemMatch?.fleetBids?.find(b => b.truckId === resolvedTruckId) ||
          (itemMatch?.existingBid?.truckId === resolvedTruckId ? itemMatch.existingBid : undefined);

    hydrateProposalStateForTruck(req, resolvedTruckId, bidForTargetTruck);
  };

  const handleProposalTruckChange = async (newTruckId: string) => {
    if (!activeRequestForBid || !newTruckId) return;
    const itemMatch = dispatchedItems.find(i => i.request.id === activeRequestForBid.id);
    let bidForTargetTruck = itemMatch?.fleetBids?.find(b => b.truckId === newTruckId);
    if (!bidForTargetTruck) {
      const allReqBids = await cateringService.getBidsForRequest(activeRequestForBid.id).catch(() => []);
      bidForTargetTruck = allReqBids.find(b => b.truckId === newTruckId && b.status !== 'WITHDRAWN');
    }
    await hydrateProposalStateForTruck(activeRequestForBid, newTruckId, bidForTargetTruck);
  };

  // Reconcile active proposal tiers when saved packages finish loading or are updated in Manage Saved Packages
  useEffect(() => {
    if (!activeRequestForBid || packages.length === 0) return;
    const isLocked = (activeExistingBid && cateringService.isBidImmutable(activeExistingBid)) || activeRequestForBid.status === 'AWARDED';
    if (isLocked) return;

    setPackageOptions(prev => {
      let changed = false;
      const next = prev.map(opt => {
        const reconciled = reconcileTierWithSavedPackages(opt, packages);
        if (reconciled !== opt) {
          changed = true;
        }
        return reconciled;
      });
      if (changed) {
        const currentActive = next.find(o => o.id === activeTierId) || next[0];
        if (currentActive) {
          setLineItems(currentActive.lineItems.map(li => ({ ...li })));
          if (currentActive.packageId) setSelectedPackageId(currentActive.packageId);
        }
      }
      return changed ? next : prev;
    });
  }, [packages, activeRequestForBid?.id]);

  // Sync lineItems edits back into the active package tier option
  const syncLineItemsToActiveTier = (updatedItems: CateringLineItem[]) => {
    setLineItems(updatedItems);
    const computedPerGuest = updatedItems.reduce((acc, item) => acc + (Number(item.price) || 0), 0);
    setPackageOptions(prev => prev.map(opt => {
      if (opt.id !== activeTierId) return opt;
      return {
        ...opt,
        lineItems: updatedItems,
        basePricePerPerson: computedPerGuest,
        description: opt.description || updatedItems.map(li => li.title).filter(Boolean).join(', '),
      };
    }));
  };

  const handleApplyPackagePreset = (pkgId: string) => {
    setSelectedPackageId(pkgId);
    const selectedPkg = packages.find(p => p.id === pkgId);
    if (!selectedPkg) return;

    const { items: clonedItems, baseRate: computedRate } = resolveNormalizedPackageItems(selectedPkg);
    setLineItems(clonedItems);
    setServingsPerHour(selectedPkg.estimatedServingRatePerHour || 85);
    setDepositPct(selectedPkg.depositPercentage || 25);
    setDietaryCovered(selectedPkg.dietaryFlags || []);

    if (activeRequestForBid && isPublicEventRequest(activeRequestForBid)) {
      const guarAmt = Number(selectedPkg.minimumGuaranteeAmount) || publicMinGuarantee || 1500;
      const holdAmt = Number(selectedPkg.depositHoldAmount ?? guarAmt) || guarAmt;
      setPublicMinGuarantee(guarAmt);
      setPublicDepositHold(holdAmt);
      if (selectedPkg.guaranteeRefundPolicy) {
        setPublicGuaranteeTerms(selectedPkg.guaranteeRefundPolicy);
      }
      setProposalNotes(
        `Featuring our public event walk-up menu "${selectedPkg.packageName}": ${selectedPkg.description || 'Freshly prepared to order at the truck window.'}`
      );
      const pubTierId = activeTierId || `bid-tier-${Date.now()}`;
      setActiveTierId(pubTierId);
      setPackageOptions([{
        id: pubTierId,
        packageId: selectedPkg.id,
        tierName: 'Public Event Walk-Up Menu',
        packageName: selectedPkg.packageName,
        description: selectedPkg.description || clonedItems.map(li => li.title).join(', '),
        basePricePerPerson: computedRate,
        minimumGuaranteeAmount: guarAmt,
        depositHoldAmount: holdAmt,
        guaranteeRefundPolicy: selectedPkg.guaranteeRefundPolicy || DEFAULT_PUBLIC_EVENT_GUARANTEE_TERMS,
        lineItems: clonedItems,
        optionalAddOns: [],
        isRecommended: true,
      }]);
      return;
    }

    setProposalNotes(`Featuring our preset package "${selectedPkg.packageName}": ${selectedPkg.description}`);

    setPackageOptions(prev => {
      if (prev.length === 0) {
        const newId = `bid-tier-${Date.now()}`;
        setActiveTierId(newId);
        return [{
          id: newId,
          packageId: selectedPkg.id,
          tierName: 'Option 1 — Recommended Tier',
          packageName: selectedPkg.packageName,
          description: selectedPkg.description || clonedItems.map(li => li.title).join(', '),
          basePricePerPerson: computedRate,
          lineItems: clonedItems,
          optionalAddOns: selectedPkg.optionalAddOns || [],
          isRecommended: true,
        }];
      }
      return prev.map(opt => opt.id === activeTierId ? {
        ...opt,
        packageId: selectedPkg.id,
        packageName: selectedPkg.packageName,
        description: selectedPkg.description || clonedItems.map(li => li.title).join(', '),
        basePricePerPerson: computedRate,
        lineItems: clonedItems,
        optionalAddOns: selectedPkg.optionalAddOns || [],
      } : opt);
    });

    // Resolve package optional add-ons from flat or nested structure
    let pkgAddOns: AddOnItem[] = [];
    if (selectedPkg.optionalAddOns && selectedPkg.optionalAddOns.length > 0) {
      pkgAddOns = [...selectedPkg.optionalAddOns];
    } else if (Array.isArray(selectedPkg.addon_items)) {
      pkgAddOns = [...selectedPkg.addon_items];
    } else if (selectedPkg.addon_items) {
      const { sides = [], drinks = [], desserts = [], equipment = [] } = selectedPkg.addon_items as any;
      pkgAddOns = [...sides, ...drinks, ...desserts, ...equipment];
    }

    // Safe Sub-State Merging Pattern: preserves customized states while bringing in new templates
    setOptionalAddOns(prev => {
      const mergedMap = new Map<string, AddOnItem>();
      
      pkgAddOns.forEach(item => {
        const key = item.id || item.name;
        mergedMap.set(key, {
          ...item,
          inclusionMode: item.inclusionMode || (item.isDefaultIncluded ? 'INCLUDED' : 'OPTIONAL_UPSELL'),
        });
      });

      prev.forEach(existingItem => {
        const key = existingItem.id || existingItem.name;
        mergedMap.set(key, { ...existingItem });
      });

      return Array.from(mergedMap.values());
    });
  };

  const handleAddBidPackageTier = (pkgIdToAttach?: string) => {
    const sourcePkg = pkgIdToAttach ? packages.find(p => p.id === pkgIdToAttach) : undefined;
    const nextNum = packageOptions.length + 1;
    const defaultTierLabels = ['Silver Tier', 'Gold Tier', 'Platinum VIP Tier', `Option ${nextNum}`];
    const defaultTierName = defaultTierLabels[packageOptions.length] || `Option ${nextNum}`;
    const newTierId = `bid-tier-${Date.now()}-${Math.random().toString(36).substring(2, 5)}`;

    const normalizedSource = sourcePkg ? resolveNormalizedPackageItems(sourcePkg) : null;
    const clonedItems: CateringLineItem[] = normalizedSource
      ? normalizedSource.items
      : [{ title: `Custom Tier ${nextNum} Entree`, price: 18, unitPrice: 18, category: 'entree', description: 'Customize course details' }];

    const computedRate = normalizedSource
      ? normalizedSource.baseRate
      : (clonedItems.reduce((acc, li) => acc + (Number(li.price) || 0), 0) || 18);

    const newTier: QuotePackageOption = {
      id: newTierId,
      packageId: sourcePkg?.id,
      tierName: defaultTierName,
      packageName: sourcePkg ? sourcePkg.packageName : `Package Option ${nextNum}`,
      description: sourcePkg?.description || clonedItems.map(li => li.title).join(', '),
      basePricePerPerson: computedRate,
      lineItems: clonedItems,
      optionalAddOns: sourcePkg?.optionalAddOns || [],
      isRecommended: packageOptions.length === 0,
    };

    setPackageOptions(prev => [...prev, newTier]);
    setActiveTierId(newTierId);
    setSelectedPackageId(sourcePkg?.id || '');
    setLineItems(clonedItems);

    if (sourcePkg?.optionalAddOns && sourcePkg.optionalAddOns.length > 0) {
      setOptionalAddOns(prev => {
        const mergedMap = new Map<string, AddOnItem>();
        prev.forEach(item => mergedMap.set(item.id || item.name, item));
        sourcePkg.optionalAddOns!.forEach(item => {
          const key = item.id || item.name;
          if (!mergedMap.has(key)) {
            mergedMap.set(key, {
              ...item,
              inclusionMode: item.inclusionMode || (item.isDefaultIncluded ? 'INCLUDED' : 'OPTIONAL_UPSELL'),
            });
          }
        });
        return Array.from(mergedMap.values());
      });
    }
    setTierPresetToAddId('');
  };

  const handleSelectBidTier = (tierId: string) => {
    const found = packageOptions.find(opt => opt.id === tierId);
    if (!found) return;
    setActiveTierId(tierId);
    setSelectedPackageId(found.packageId || '');
    setLineItems((found.lineItems || []).map(li => ({ ...li })));
  };

  const handleUpdateBidTierField = (tierId: string, updates: Partial<QuotePackageOption>) => {
    setPackageOptions(prev => prev.map(opt => {
      if (opt.id !== tierId) {
        if (updates.isRecommended) return { ...opt, isRecommended: false };
        return opt;
      }
      return { ...opt, ...updates };
    }));
  };

  const handleRemoveBidTier = (tierId: string) => {
    if (packageOptions.length <= 1) return;
    const remaining = packageOptions.filter(opt => opt.id !== tierId);
    if (!remaining.some(r => r.isRecommended)) {
      remaining[0].isRecommended = true;
    }
    setPackageOptions(remaining);
    const nextActive = remaining.find(r => r.isRecommended) || remaining[0];
    setActiveTierId(nextActive.id);
    setSelectedPackageId(nextActive.packageId || '');
    setLineItems(nextActive.lineItems || []);
  };

  const handleAddLineItem = () => {
    const updated: CateringLineItem[] = [
      ...lineItems,
      { title: '', price: 5, category: 'entree', description: '' }
    ];
    syncLineItemsToActiveTier(updated);
  };

  const handleRemoveLineItem = (index: number) => {
    const updated = lineItems.filter((_, i) => i !== index);
    syncLineItemsToActiveTier(updated);
  };

  const handleUpdateLineItem = (index: number, field: keyof CateringLineItem, value: any) => {
    const updated = [...lineItems];
    updated[index] = { ...updated[index], [field]: value };
    syncLineItemsToActiveTier(updated);
  };

  const handleAddOptionalAddOn = () => {
    setOptionalAddOns([
      ...optionalAddOns,
      {
        id: `addon-${Date.now()}`,
        name: '',
        pricePerUnit: 5.0,
        unitLabel: 'per person',
        calculation_type: 'per_guest',
        category: 'Side',
        inclusionMode: 'OPTIONAL_UPSELL',
      }
    ]);
  };

  const handleUpdateOptionalAddOn = (index: number, field: keyof AddOnItem, value: any) => {
    const updated = [...optionalAddOns];
    updated[index] = { ...updated[index], [field]: value };
    if (field === 'unitLabel') {
      updated[index].calculation_type = String(value).toLowerCase().includes('flat') ? 'flat_fee' : 'per_guest';
    }
    setOptionalAddOns(updated);
  };

  const handleRemoveOptionalAddOn = (index: number) => {
    setOptionalAddOns(optionalAddOns.filter((_, i) => i !== index));
  };

  // Financial calculations (includes active tier line items + any Pre-Included add-ons)
  const headcountForCalc = Math.max(1, Number(activeRequestForBid?.headcount) || 1);
  const activeTierForCalc = packageOptions.find(opt => opt.id === activeTierId) || packageOptions[0];
  const rawLineItemsSum = lineItems.reduce((acc, item) => acc + (Number(item.price ?? item.unitPrice) || 0), 0);
  const baseLineItemsPerGuest = rawLineItemsSum > 0 ? rawLineItemsSum : Number(activeTierForCalc?.basePricePerPerson || 0);
  const preIncludedAddOnsTotal = optionalAddOns
    .filter(ao => ao.inclusionMode === 'INCLUDED' || ao.isDefaultIncluded)
    .reduce((acc, ao) => {
      const uPrice = Number(ao.pricePerUnit) || 0;
      const isFlat = ao.calculation_type === 'flat_fee' || (ao.unitLabel || '').toLowerCase().includes('flat');
      return acc + (isFlat ? uPrice : uPrice * headcountForCalc);
    }, 0);
  const calculatedEventTotal = activeRequestForBid
    ? (baseLineItemsPerGuest * headcountForCalc) + preIncludedAddOnsTotal
    : 0;
  const perGuestTotal = activeRequestForBid ? Number((calculatedEventTotal / headcountForCalc).toFixed(2)) : baseLineItemsPerGuest;

  // Real-time sales tax dynamic resolution for proposal builder
  const refreshBidTaxRate = async (addressOverride?: string) => {
    if (!activeRequestForBid) return;
    setTaxResolving(true);
    try {
      const addr = addressOverride !== undefined ? addressOverride : (bidEventAddress || activeRequestForBid.eventAddress || 'Washington, US');
      const res = await taxService.resolveSalesTaxRate(addr, calculatedEventTotal);
      setBidTaxResolution(res);
    } catch (err) {
      console.warn('Bid tax resolution error:', err);
    } finally {
      setTaxResolving(false);
    }
  };

  useEffect(() => {
    if (!activeRequestForBid) return;
    refreshBidTaxRate();
  }, [bidEventAddress, calculatedEventTotal, activeRequestForBid]);

  const isBidLocked = activeExistingBid ? cateringService.isBidImmutable(activeExistingBid) : false;

  const handleSaveBid = async (isDraft: boolean) => {
    if (!activeRequestForBid) return;

    if (isBidLocked) {
      setFeedback({ type: 'error', message: 'This bid is locked and awarded. Submit a Change Order to request contract modifications.' });
      return;
    }

    const truck = myTrucks.find(t => t.id === selectedTruckId) || myTrucks[0] || {
      id: 'truck-1',
      name: 'El Camión Street Tacos',
      cuisine: 'Mexican Street Food',
      ownerId: 'owner-taco-1',
      image: 'https://images.unsplash.com/photo-1565299585323-38d6b0865b47?w=150&auto=format&fit=crop&q=80'
    };

    if (isDraft) setSavingDraft(true);
    else setSubmittingBid(true);

    const isPubEventReq = isPublicEventRequest(activeRequestForBid);
    const isApplyFree = isPubEventReq && publicResponseMode === 'APPLY_TO_ATTEND';
    const resolvedMinGuarantee = isPubEventReq
      ? isApplyFree
        ? 0
        : Math.max(0, Number(publicMinGuarantee) || 0)
      : undefined;
    const resolvedDepositHold = isPubEventReq
      ? isApplyFree
        ? 0
        : Math.max(0, Number(publicDepositHold) || resolvedMinGuarantee || 0)
      : undefined;

    const taxRatePct = isPubEventReq ? 0 : (bidTaxResolution?.combinedRatePct ?? 10.3);
    const taxAmount = isPubEventReq ? 0 : Number(((calculatedEventTotal * taxRatePct) / 100).toFixed(2));
    const syncedOptions = isPubEventReq
      ? [{
          id: activeTierId || `pub-tier-${Date.now()}`,
          packageId: selectedPackageId || undefined,
          tierName: isApplyFree
            ? 'Apply to Attend ($0 Host Cost)'
            : `Minimum Sales Guarantee ($${(resolvedMinGuarantee || 0).toLocaleString()})`,
          packageName:
            packages.find(p => p.id === selectedPackageId)?.packageName ||
            packageOptions[0]?.packageName ||
            'Public Event Walk-Up Menu',
          description: isApplyFree
            ? 'Walk-up window service at no cost to event host ($0). Guests pay individually at the window.'
            : (publicGuaranteeTerms.trim() || DEFAULT_PUBLIC_EVENT_GUARANTEE_TERMS),
          basePricePerPerson: 0,
          minimumGuaranteeAmount: resolvedMinGuarantee,
          depositHoldAmount: resolvedDepositHold,
          guaranteeRefundPolicy: publicGuaranteeTerms.trim() || DEFAULT_PUBLIC_EVENT_GUARANTEE_TERMS,
          lineItems,
          optionalAddOns: [],
          isRecommended: true,
        }]
      : packageOptions.map(opt =>
          opt.id === activeTierId
            ? { ...opt, lineItems, basePricePerPerson: baseLineItemsPerGuest }
            : opt
        );
    const defaultTier = syncedOptions.find(opt => opt.isRecommended) || syncedOptions[0];
    const finalBidTotal = isPubEventReq ? (resolvedMinGuarantee || 0) : calculatedEventTotal;
    const finalPerGuestRate = isPubEventReq ? 0 : perGuestTotal;
    const finalDepositPct = isPubEventReq
      ? isApplyFree
        ? 0
        : resolvedMinGuarantee && resolvedMinGuarantee > 0
        ? Math.min(100, Math.max(10, Math.round(((resolvedDepositHold || 0) / resolvedMinGuarantee) * 100)))
        : 100
      : depositPct;

    try {
      await cateringService.submitOrUpdateBid({
        requestId: activeRequestForBid.id,
        truckId: truck.id,
        truckName: truck.name,
        vendorOwnerId: ownerId || truck.ownerId || truck.id || 'vendor-owner',
        vendorCuisine: truck.cuisine,
        vendorRating: 4.9,
        vendorLogo: truck.logo || truck.image || 'https://images.unsplash.com/photo-1565299585323-38d6b0865b47?w=150&auto=format&fit=crop&q=80',
        eventAddress: bidEventAddress.trim() || activeRequestForBid.eventAddress,
        proposalType: isPubEventReq ? 'PUBLIC_EVENT' : 'PRIVATE_CATERING',
        ...(isPubEventReq
          ? {
              publicEventResponseMode: publicResponseMode,
              minimumGuaranteeAmount: resolvedMinGuarantee,
              depositHoldAmount: resolvedDepositHold,
              guaranteeTerms: isApplyFree
                ? 'Apply to Attend at no cost to host ($0). Guests purchase directly at the food truck window.'
                : (publicGuaranteeTerms.trim() || DEFAULT_PUBLIC_EVENT_GUARANTEE_TERMS),
            }
          : {}),
        totalBidAmount: finalBidTotal,
        perPersonRate: finalPerGuestRate,
        taxRatePct,
        taxAmount,
        taxJurisdictionName: bidTaxResolution?.jurisdictionName,
        taxJurisdictionCode: bidTaxResolution?.taxCode,
        depositRequiredPct: finalDepositPct,
        servingsPerHourRate: servingsPerHour,
        lineItems: defaultTier?.lineItems || lineItems,
        optionalAddOns: isPubEventReq ? [] : optionalAddOns,
        packageOptions: syncedOptions,
        selectedPackageOptionId: defaultTier?.id,
        selectedPackageTierName: defaultTier?.tierName,
        proposalNotes,
        dietaryAccommodations: dietaryCovered,
      }, isDraft);

      setFeedback({ 
        type: 'success', 
        message: isDraft 
          ? `Draft proposal saved for ${activeRequestForBid.eventType}. You can finish and submit anytime.` 
          : `Official proposal successfully submitted to ${activeRequestForBid.clientName}!` 
      });
      setActiveRequestForBid(null);
      await loadData();
    } catch (err: any) {
      console.error('Bid submission failed:', err);
      setFeedback({ type: 'error', message: 'Failed to process proposal: ' + (err.message || 'Error') });
    } finally {
      setSubmittingBid(false);
      setSavingDraft(false);
      setTimeout(() => setFeedback(null), 5000);
    }
  };

  const handleViewInvoice = async (requestId: string) => {
    if (loadingInvoice) return;
    const item = dispatchedItems.find(i => i.request.id === requestId);
    const isItemAwarded =
      item?.computedState === 'AWARDED' ||
      item?.request.status === 'AWARDED' ||
      Boolean(item?.request.awardedBidId);

    let cachedInv: CateringInvoice | null =
      invoicesMap[requestId] ||
      (item?.existingBid?.id ? invoicesMap[item.existingBid.id] : null) ||
      null;

    const hasOfficialOwnerInvoice = Boolean(
      (item?.request as any)?.invoiceCreatedByOwner ||
      (item?.request as any)?.ownerVerifiedEvent ||
      (cachedInv &&
        ((cachedInv as any).invoiceCreatedByOwner ||
          cachedInv.isSentToSquare ||
          cachedInv.erpSync?.square?.externalInvoiceId))
    );

    // Gate invoice creation: if client has NOT accepted the bid yet and no owner override has occurred,
    // prompt the owner with the Override modal instead of creating an invoice prematurely.
    if (!isItemAwarded && !hasOfficialOwnerInvoice) {
      if (item?.request && item?.existingBid) {
        openOwnerOverrideModal(item.request, item.existingBid);
      } else {
        setFeedback({
          type: 'error',
          message: 'You must submit a proposal first, and the client must accept the bid (or use Owner Override) before creating an invoice.',
        });
      }
      return;
    }

    setLoadingInvoice(true);
    setLoadingInvoiceId(requestId);
    try {
      let inv: CateringInvoice | null = cachedInv;

      if (!inv) {
        inv = await cateringService.getInvoiceByRequestId(requestId);
      }
      if (!inv && item?.existingBid?.id) {
        inv = await cateringService.getInvoiceByManualQuoteId(item.existingBid.id, requestId);
      }

      if (item?.request) {
        const currentTruck = myTrucks.find(t => t.id === (selectedTruckId || truckId)) || myTrucks[0];
        const fallbackTruckId = currentTruck?.id || selectedTruckId || truckId || 'truck-1';
        const fallbackTruckName = currentTruck?.name || 'Food Truck Vendor';
        const headcount = Math.max(1, Number(item.request.headcount) || 50);
        const rawBudget = Number(item.request.budgetAmount) || 0;
        const perGuest =
          item.request.budgetType === 'PER_PERSON' && rawBudget > 0
            ? rawBudget
            : rawBudget > 0
            ? Number((rawBudget / headcount).toFixed(2))
            : 20;
        const nowIso = new Date().toISOString();
        const bidToUse: CateringBid = item.existingBid || {
          id: item.request.awardedBidId || `bid-auto-${item.request.id}`,
          requestId: item.request.id,
          truckId: fallbackTruckId,
          truckName: fallbackTruckName,
          vendorOwnerId: ownerId || currentTruck?.ownerId || fallbackTruckId,
          vendorCuisine: currentTruck?.cuisine || 'Street Food',
          vendorRating: 4.9,
          vendorLogo: currentTruck?.logo || currentTruck?.image || '',
          eventAddress: item.request.eventAddress,
          totalBidAmount: Number((headcount * perGuest).toFixed(2)),
          perPersonRate: perGuest,
          taxRatePct: 10.3,
          taxAmount: Number(((headcount * perGuest * 10.3) / 100).toFixed(2)),
          depositRequiredPct: 25,
          servingsPerHourRate: 85,
          lineItems: [
            {
              title: `${item.request.eventType || 'Catering'} Service`,
              price: perGuest,
              unitPrice: perGuest,
              category: 'entree',
              description: `Catering service for ${headcount} guests`,
            },
          ],
          proposalNotes: item.request.specialRequests || '',
          dietaryAccommodations: item.request.dietaryPreferences || [],
          status: 'SELECTED',
          createdAt: nowIso,
          updatedAt: nowIso,
        };

        // Food truck owner is verifying the accepted catering event and creating/opening the official invoice
        inv = await cateringService.verifyAndCreateOfficialInvoiceForBid(item.request, bidToUse);

        // Update local request state so UI immediately reflects ownerVerifiedEvent & invoiceCreatedByOwner
        setDispatchedItems(prev =>
          prev.map(di =>
            di.request.id === requestId
              ? {
                  ...di,
                  request: {
                    ...di.request,
                    ownerVerifiedEvent: true,
                    invoiceCreatedByOwner: true,
                  } as any,
                }
              : di
          )
        );
      }

      if (inv) {
        setInvoicesMap(prev => ({
          ...prev,
          ...(inv!.requestId ? { [inv!.requestId]: inv! } : { [requestId]: inv! }),
          ...(inv!.bidId ? { [inv!.bidId]: inv! } : {}),
          [inv!.id]: inv!,
        }));
        setViewInvoice(inv);
      } else {
        setFeedback({ type: 'error', message: 'Invoice record could not be generated yet. Please create or submit a proposal first.' });
      }
    } catch (err) {
      console.error('Failed to fetch or generate invoice:', err);
    } finally {
      setLoadingInvoice(false);
      setLoadingInvoiceId(null);
    }
  };

  const handleViewManualQuoteInvoice = async (lead: ManualLead, quote: ManualQuote) => {
    if (loadingInvoice) return;
    setLoadingInvoice(true);
    setLoadingInvoiceId(quote.id);
    try {
      const existingInv = invoicesMap[quote.id] || invoicesMap[lead.id];
      if (existingInv && !(existingInv as any)._isUnsavedDraft) {
        setViewInvoice(existingInv);
        return;
      }
      const isOfficial = lead.status === 'WON' || quote.status === 'ACCEPTED' || Boolean((quote as any).isSentToSquare) || Boolean((quote as any).squareInvoiceId) || Boolean((quote as any).externalInvoiceId);
      const inv = await cateringService.getOrCreateInvoiceForManualQuote(lead, quote, {
        forceOfficialInvoice: isOfficial,
        persistImmediately: false,
      });
      if (!(inv as any)._isUnsavedDraft) {
        setInvoicesMap(prev => ({
          ...prev,
          ...(inv.requestId ? { [inv.requestId]: inv } : {}),
          ...(inv.bidId ? { [inv.bidId]: inv } : {}),
          [inv.id]: inv,
        }));
      }
      setViewInvoice(inv);
    } catch (err) {
      console.error('Failed to open manual quote invoice:', err);
      setFeedback({ type: 'error', message: 'Failed to open invoice or estimate for this manual quote.' });
    } finally {
      setLoadingInvoice(false);
      setLoadingInvoiceId(null);
    }
  };

  const handleReconcileSquareStatus = async () => {
    setIsReconcilingSquareBatch(true);
    try {
      const targetTruckId = selectedTruckId || truckId || (myTrucks.length > 0 ? myTrucks[0].id : 'truck-1');
      const res = await cateringService.reconcileUnpaidSquareInvoices(targetTruckId);
      if (res.checkedCount > 0) {
        setFeedback({
          type: 'success',
          message: `Square Sync: Checked ${res.checkedCount} unpaid invoice(s). ${res.updatedCount} marked settled!`
        });
      } else {
        setFeedback({
          type: 'success',
          message: 'All Square invoices are up-to-date. No unpaid invoices pending sync.'
        });
      }
      await loadData();
    } catch (err: any) {
      console.error('Square reconcile error:', err);
      setFeedback({ type: 'error', message: 'Failed to reconcile Square payments. Please try again.' });
    } finally {
      setIsReconcilingSquareBatch(false);
      setTimeout(() => setFeedback(null), 5000);
    }
  };

  // Auto-check unpaid Square invoices on opening the Catering & Bids page
  useEffect(() => {
    const targetTruckId = selectedTruckId || truckId || (myTrucks.length > 0 ? myTrucks[0].id : 'truck-1');
    if (targetTruckId) {
      cateringService.reconcileUnpaidSquareInvoices(targetTruckId)
        .then(res => {
          if (res.updatedCount > 0) {
            loadData();
          }
        })
        .catch(() => {});
    }
  }, [selectedTruckId, truckId, myTrucks.length]);

  // Helper formatters for high-density scannability
  const parseCity = (address?: string) => {
    if (!address) return 'Bellevue, WA';
    const parts = address.split(',');
    if (parts.length >= 2) return parts[parts.length - 2].trim() + ', WA';
    return address;
  };

  const formatEventDate = (timeStr?: string) => {
    if (!timeStr) return 'Date TBD';
    try {
      const d = new Date(timeStr);
      if (isNaN(d.getTime())) return timeStr.split('T')[0];
      return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
    } catch {
      return timeStr.split('T')[0] || 'TBD';
    }
  };

  const formatTimeWindow = (startStr?: string, endStr?: string) => {
    if (!startStr) return 'Flexible Slot';
    try {
      const start = new Date(startStr);
      const end = endStr ? new Date(endStr) : null;
      if (isNaN(start.getTime())) return 'Scheduled Slot';
      const startFmt = start.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' });
      const endFmt = end && !isNaN(end.getTime()) ? end.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' }) : '';
      const diffHours = end && !isNaN(end.getTime()) ? Math.round((end.getTime() - start.getTime()) / (1000 * 3600)) : 3;
      return `${startFmt}${endFmt ? ` – ${endFmt}` : ''} (${diffHours} hrs)`;
    } catch {
      return 'Scheduled Slot';
    }
  };

  const resolveEventCategory = (req: CateringRequest): 'PUBLIC_EVENT' | 'PRIVATE_CATERING' => {
    if (req.eventType === 'private_catering' || req.eventTypeCategory === 'PRIVATE_CATERING') return 'PRIVATE_CATERING';
    if (req.eventType === 'public_street_food' || req.eventTypeCategory === 'PUBLIC_EVENT') return 'PUBLIC_EVENT';
    const typeLower = (req.eventTitle || req.eventType || '').toLowerCase();
    if (typeLower.includes('wedding') || typeLower.includes('party') || typeLower.includes('birthday') || typeLower.includes('gala') || typeLower.includes('private') || typeLower.includes('anniversary')) {
      return 'PRIVATE_CATERING';
    }
    return 'PRIVATE_CATERING';
  };

  const activeTruckId = selectedTruckId || truckId || (myTrucks.length > 0 ? myTrucks[0].id : 'truck-1');
  const isViewingAllTrucks = showAllTrucksSchedule && myTrucks.length > 1;

  const trucksById = React.useMemo(() => {
    const map: Record<string, TruckType> = {};
    myTrucks.forEach(t => {
      map[t.id] = t;
    });
    return map;
  }, [myTrucks]);

  const getTruckColorTheme = (tid?: string) => {
    const idx = myTrucks.findIndex(t => t.id === tid);
    const palette = [
      {
        pill: 'bg-amber-100 text-amber-950 border-amber-300',
        dot: 'bg-amber-500',
        darkPill: 'bg-amber-500/20 text-amber-300 border-amber-400/40',
      },
      {
        pill: 'bg-sky-100 text-sky-950 border-sky-300',
        dot: 'bg-sky-500',
        darkPill: 'bg-sky-500/20 text-sky-300 border-sky-400/40',
      },
      {
        pill: 'bg-violet-100 text-violet-950 border-violet-300',
        dot: 'bg-violet-500',
        darkPill: 'bg-violet-500/20 text-violet-300 border-violet-400/40',
      },
      {
        pill: 'bg-rose-100 text-rose-950 border-rose-300',
        dot: 'bg-rose-500',
        darkPill: 'bg-rose-500/20 text-rose-300 border-rose-400/40',
      },
    ];
    return palette[(idx >= 0 ? idx : 0) % palette.length];
  };

  // Strict Truck Isolation: when viewing a single truck, NEVER include another truck's bookings, shifts, leads, or RFPs
  const scopedTruckSchedules = isViewingAllTrucks
    ? truckSchedules
    : truckSchedules.filter(s => s.truckId === activeTruckId);

  const scopedManualLeads = isViewingAllTrucks
    ? manualLeads
    : manualLeads.filter(l => l.truckId === activeTruckId);

  const scopedManualQuotes = isViewingAllTrucks
    ? manualQuotes
    : manualQuotes.filter(q => q.truckId === activeTruckId);

  const scopedDispatchedItems = isViewingAllTrucks
    ? dispatchedItems
    : dispatchedItems.filter(item => {
        if (Array.isArray(item.matchedTruckIds)) {
          return item.matchedTruckIds.includes(activeTruckId);
        }
        return item.isDirectForTruck !== false;
      });

  const isPendingCancellationRequest = (status?: string | null): boolean => {
    const normalized = String(status || '').toLowerCase();
    return normalized === 'cancellation_pending' || normalized === 'cancellation_requested';
  };

  // Pipeline: Status Filter -> Category Filter -> Search Query -> Sorting
  const filteredItems = scopedDispatchedItems.filter(item => {
    const isDeclinedForMe = !isViewingAllTrucks && activeTruckId
      ? (item.request.declinedTruckIds || []).includes(activeTruckId)
      : false;
    const isHiddenForMe = !isViewingAllTrucks && activeTruckId
      ? (item.request.hiddenTruckIds || []).includes(activeTruckId)
      : false;

    // Filter out hidden items completely from all active feeds
    if (isHiddenForMe) return false;

    // 1. Status Filter
    if (activeTab === 'DECLINED') {
      if (!isDeclinedForMe) return false;
    } else {
      // For all non-DECLINED tabs, hide declined RFPs
      if (isDeclinedForMe) return false;

      if (activeTab === 'CANCELLATION_PENDING') {
        if (!isPendingCancellationRequest(item.request.status)) return false;
      } else if (activeTab !== 'ALL' && item.computedState !== activeTab) {
        return false;
      }
    }

    // 2. Event Type Category Filter
    const category = resolveEventCategory(item.request);
    if (eventTypeFilter !== 'ALL_TYPES' && category !== eventTypeFilter) return false;

    // 3. Search Query Filter
    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase();
      const matchClient = item.request.clientName.toLowerCase().includes(q);
      const matchType = item.request.eventType.toLowerCase().includes(q);
      const matchAddress = item.request.eventAddress.toLowerCase().includes(q);
      if (!matchClient && !matchType && !matchAddress) return false;
    }

    return true;
  });

  // Strict sorting (Chronological Event Date ascending by default)
  const sortedItems = [...filteredItems].sort((a, b) => {
    if (sortOrder === 'DATE_ASC') {
      const timeA = a.request.serviceStartTime ? new Date(a.request.serviceStartTime).getTime() : 0;
      const timeB = b.request.serviceStartTime ? new Date(b.request.serviceStartTime).getTime() : 0;
      return timeA - timeB;
    } else if (sortOrder === 'DATE_DESC') {
      const timeA = a.request.serviceStartTime ? new Date(a.request.serviceStartTime).getTime() : 0;
      const timeB = b.request.serviceStartTime ? new Date(b.request.serviceStartTime).getTime() : 0;
      return timeB - timeA;
    } else if (sortOrder === 'BUDGET_DESC') {
      return b.request.budgetAmount - a.request.budgetAmount;
    } else if (sortOrder === 'HEADCOUNT_DESC') {
      return b.request.headcount - a.request.headcount;
    }
    return 0;
  });

  // Pagination Chunking
  const totalPages = Math.ceil(sortedItems.length / pageSize) || 1;
  const paginatedItems = sortedItems.slice((currentPage - 1) * pageSize, currentPage * pageSize);

  // Helpers for Monthly Calendar View inside Catering & Bids Tab
  const getLocalIsoDateStr = (d: Date = new Date()): string => {
    const year = d.getFullYear();
    const month = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    return `${year}-${month}-${day}`;
  };

  const parseEventIsoDate = (dateStr?: string | null): string | null => {
    if (!dateStr) return null;
    if (/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) return dateStr;
    const parsed = new Date(dateStr);
    if (isNaN(parsed.getTime())) {
      return dateStr.split('T')[0] || null;
    }
    return getLocalIsoDateStr(parsed);
  };

  const parseTimeToMins = (timeStr?: string, fallbackMins: number = 660): number => {
    if (!timeStr) return fallbackMins;
    let t = timeStr;
    if (t.includes('T')) {
      const d = new Date(t);
      if (!isNaN(d.getTime())) {
        return d.getHours() * 60 + d.getMinutes();
      }
      t = t.split('T')[1].substring(0, 5);
    }
    const parts = t.split(':');
    if (parts.length < 2) return fallbackMins;
    const h = parseInt(parts[0], 10);
    const m = parseInt(parts[1], 10);
    if (isNaN(h)) return fallbackMins;
    return h * 60 + (isNaN(m) ? 0 : m);
  };

  const formatShortTime12h = (timeStr?: string): string => {
    if (!timeStr) return '';
    let t = timeStr;
    if (t.includes('T')) {
      const d = new Date(t);
      if (!isNaN(d.getTime())) {
        return d.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' });
      }
      t = t.split('T')[1].substring(0, 5);
    }
    const [hStr, mStr] = t.split(':');
    let h = parseInt(hStr, 10);
    if (isNaN(h)) return timeStr;
    const ampm = h >= 12 ? 'PM' : 'AM';
    h = h % 12 || 12;
    return `${h}:${mStr || '00'} ${ampm}`;
  };

  const cateringCalendarMatrix = (() => {
    const year = calendarMonthDate.getFullYear();
    const month = calendarMonthDate.getMonth();
    const firstDayOfMonth = new Date(year, month, 1);
    const lastDayOfMonth = new Date(year, month + 1, 0);
    const startingDayOfWeek = firstDayOfMonth.getDay();
    const totalDaysInMonth = lastDayOfMonth.getDate();
    const todayIso = getLocalIsoDateStr();

    const matrix: Array<{
      dateObj: Date;
      isoDate: string;
      dayNumber: number;
      isCurrentMonth: boolean;
      isToday: boolean;
      isPast: boolean;
    }> = [];

    const prevMonthLastDay = new Date(year, month, 0).getDate();
    for (let i = startingDayOfWeek - 1; i >= 0; i--) {
      const d = new Date(year, month - 1, prevMonthLastDay - i);
      const iso = getLocalIsoDateStr(d);
      matrix.push({
        dateObj: d,
        isoDate: iso,
        dayNumber: d.getDate(),
        isCurrentMonth: false,
        isToday: false,
        isPast: iso < todayIso
      });
    }

    for (let day = 1; day <= totalDaysInMonth; day++) {
      const d = new Date(year, month, day);
      const iso = getLocalIsoDateStr(d);
      matrix.push({
        dateObj: d,
        isoDate: iso,
        dayNumber: day,
        isCurrentMonth: true,
        isToday: iso === todayIso,
        isPast: iso < todayIso
      });
    }

    const totalCells = matrix.length > 35 ? 42 : 35;
    const remaining = totalCells - matrix.length;
    for (let i = 1; i <= remaining; i++) {
      const d = new Date(year, month + 1, i);
      const iso = getLocalIsoDateStr(d);
      matrix.push({
        dateObj: d,
        isoDate: iso,
        dayNumber: d.getDate(),
        isCurrentMonth: false,
        isToday: false,
        isPast: iso < todayIso
      });
    }

    return matrix;
  })();

  const checkItemConflictWithSchedule = (req: CateringRequest, isoDate: string): { hasConflict: boolean; summary?: string } => {
    const rfpStart = parseTimeToMins(req.serviceStartTime, 11 * 60);
    const rfpEnd = parseTimeToMins(req.serviceEndTime, rfpStart + 180);

    // Only compare against the currently active truck's shifts
    const dayShifts = truckSchedules.filter(s => s.date === isoDate && s.truckId === activeTruckId);
    for (const s of dayShifts) {
      const sStart = parseTimeToMins(s.startTime, 10 * 60);
      const sEnd = parseTimeToMins(s.endTime, 14 * 60);
      if (rfpStart < sEnd && rfpEnd > sStart) {
        const locName = locationsMap[s.locationId]?.name || s.eventName || 'Booked Street Shift';
        return {
          hasConflict: true,
          summary: `Overlaps with ${locName} (${formatShortTime12h(s.startTime)} – ${formatShortTime12h(s.endTime)})`
        };
      }
    }

    const otherAwarded = dispatchedItems.filter(item => {
      const truckState = item.stateByTruckId?.[activeTruckId];
      const stateForTruck = truckState ? truckState.computedState : (item.isDirectForTruck !== false ? item.computedState : 'LOST');
      return (
        stateForTruck === 'AWARDED' &&
        item.request.id !== req.id &&
        parseEventIsoDate(item.request.serviceStartTime || item.request.serviceEndTime || (item.request as any).eventDate) === isoDate
      );
    });
    for (const aw of otherAwarded) {
      const aStart = parseTimeToMins(aw.request.serviceStartTime, 11 * 60);
      const aEnd = parseTimeToMins(aw.request.serviceEndTime, aStart + 180);
      if (rfpStart < aEnd && rfpEnd > aStart) {
        return {
          hasConflict: true,
          summary: `Overlaps with awarded catering: ${aw.request.eventTitle || aw.request.eventType}`
        };
      }
    }

    return { hasConflict: false };
  };

  // Unified Catering Commitment Calendar Events (Marketplace RFPs + Manual CRM Leads + Private QR Leads)
  interface UnifiedCalendarCateringEvent {
    id: string;
    source: 'MARKETPLACE_RFP' | 'MANUAL_CRM' | 'QR_LEAD';
    commitmentState: 'ACCEPTED' | 'PENDING';
    subStatusLabel: string;
    badgeLabel: string;
    isoDate: string;
    title: string;
    clientName: string;
    clientContact?: string;
    cityLabel: string;
    fullAddress: string;
    headcount: number;
    amount: number;
    perPersonRate?: number;
    packageTierName?: string;
    dietarySummary?: string;
    startTimeStr: string;
    endTimeStr: string;
    category: 'PUBLIC_EVENT' | 'PRIVATE_CATERING';
    hasCancellationRequest?: boolean;
    truckId?: string;
    truckIds?: string[];
    truckName?: string;
    rawRfpItem?: {
      request: CateringRequest;
      existingBid?: CateringBid;
      computedState: 'NEEDS_ATTENTION' | 'DRAFT' | 'SUBMITTED' | 'AWARDED' | 'LOST' | 'CLOSED';
    };
    rawManualLead?: {
      lead: ManualLead;
      quote?: ManualQuote;
    };
  }

  const todayIsoStr = getLocalIsoDateStr();
  const isDateRangeActive = Boolean(calendarDateRange?.startDate && calendarDateRange?.endDate);
  const viewedMonthKey = `${calendarMonthDate.getFullYear()}-${String(calendarMonthDate.getMonth() + 1).padStart(2, '0')}`;
  const isViewingPastDates = Boolean(
    (isDateRangeActive && calendarDateRange!.startDate < todayIsoStr) ||
    viewedMonthKey < todayIsoStr.slice(0, 7)
  );

  const handleCalendarDateRangeChange = (nextRange: CalendarDateRange | null) => {
    setCalendarDateRange(nextRange);
    setSelectedCalendarIsoDate(null);
    if (nextRange?.startDate) {
      setHasAutoAlignedCalendarMonth(true);
      const startMonthKey = nextRange.startDate.slice(0, 7);
      const endMonthKey = (nextRange.endDate || nextRange.startDate).slice(0, 7);
      const currentKey = `${calendarMonthDate.getFullYear()}-${String(calendarMonthDate.getMonth() + 1).padStart(2, '0')}`;
      if (currentKey < startMonthKey || currentKey > endMonthKey) {
        const [y, m] = nextRange.startDate.split('-').map(Number);
        if (!isNaN(y) && !isNaN(m)) {
          setCalendarMonthDate(new Date(y, m - 1, 1));
        }
      }
    } else {
      setCalendarRangeDisplayMode('GRID');
    }
  };

  const allCalendarCateringEvents: UnifiedCalendarCateringEvent[] = (() => {
    const events: UnifiedCalendarCateringEvent[] = [];

    const pushRfpEvent = (
      item: (typeof dispatchedItems)[number],
      opts: {
        eventId: string;
        existingBid?: CateringBid;
        computedState: 'NEEDS_ATTENTION' | 'DRAFT' | 'SUBMITTED' | 'AWARDED' | 'LOST' | 'CLOSED';
        truckId?: string;
        truckIds?: string[];
        truckName?: string;
        isoDate: string;
        category: 'PUBLIC_EVENT' | 'PRIVATE_CATERING';
      }
    ) => {
      const { request: req } = item;
      const { existingBid, computedState, isoDate, category } = opts;
      const isAccepted = computedState === 'AWARDED';
      const isSubmitted = computedState === 'SUBMITTED';
      const isDraft = computedState === 'DRAFT';
      const isPastClosed = computedState === 'CLOSED';
      const isCancelPending = req.status === 'cancellation_pending';

      const headcount = Number(req.headcount) || 0;
      const estBudget =
        req.budgetType === 'PER_PERSON'
          ? (Number(req.budgetAmount) || 0) * Math.max(1, headcount)
          : Number(req.budgetAmount) || 0;
      const amount = Number(existingBid?.totalBidAmount) || estBudget;

      events.push({
        id: opts.eventId,
        source: 'MARKETPLACE_RFP',
        commitmentState: isAccepted ? 'ACCEPTED' : 'PENDING',
        subStatusLabel: isCancelPending
          ? 'Cancellation Requested'
          : isAccepted
          ? 'Accepted & Confirmed'
          : isPastClosed
          ? 'Past RFP / Historical Lead'
          : isSubmitted
          ? 'Bid Submitted (Pending)'
          : isDraft
          ? 'Draft Proposal (Pending)'
          : 'Open RFP (Pending Bid)',
        badgeLabel: isCancelPending
          ? 'Cancel Req'
          : isAccepted
          ? 'Accepted'
          : isPastClosed
          ? 'Past RFP'
          : isSubmitted
          ? 'Pending Bid'
          : isDraft
          ? 'Draft Bid'
          : 'Open RFP',
        isoDate,
        title: req.eventTitle || (req.eventType === 'private_catering' ? 'Private Catering' : req.eventType || 'Catering Event'),
        clientName: req.clientName || 'Event Host',
        clientContact: req.clientEmail || (req as any).clientPhone || undefined,
        cityLabel: parseCity(req.eventAddress),
        fullAddress: req.eventAddress || 'Bellevue, WA',
        headcount,
        amount,
        perPersonRate: Number(existingBid?.perPersonRate) || (headcount > 0 ? Math.round((amount / headcount) * 100) / 100 : undefined),
        packageTierName: existingBid?.selectedPackageTierName || undefined,
        dietarySummary:
          (existingBid?.dietaryAccommodations && existingBid.dietaryAccommodations.length > 0
            ? existingBid.dietaryAccommodations.join(', ')
            : (req as any).dietaryNotes) || undefined,
        startTimeStr: req.serviceStartTime || '11:30',
        endTimeStr: req.serviceEndTime || '14:30',
        category,
        hasCancellationRequest: isCancelPending,
        truckId: opts.truckId,
        truckIds: opts.truckIds,
        truckName: opts.truckName,
        rawRfpItem: {
          request: req,
          existingBid,
          computedState,
        },
      });
    };

    // 1. Active Pending & Accepted Marketplace RFPs (strictly isolated per truck unless Both/All Trucks toggle is enabled)
    for (const item of scopedDispatchedItems) {
      const { request: req } = item;
      if (req.status === 'CANCELLED' || req.status === 'cancelled' || req.status === 'cancelled_with_fee') continue;

      const rawDate = req.serviceStartTime || req.serviceEndTime || (req as any).eventDate;
      const isoDate = parseEventIsoDate(rawDate);
      if (!isoDate) continue;

      if (isDateRangeActive && (isoDate < calendarDateRange!.startDate || isoDate > calendarDateRange!.endDate)) {
        continue;
      }

      const category = resolveEventCategory(req);
      if (eventTypeFilter !== 'ALL_TYPES' && category !== eventTypeFilter) continue;

      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        const matchClient = (req.clientName || '').toLowerCase().includes(q);
        const matchType = (req.eventTitle || req.eventType || '').toLowerCase().includes(q);
        const matchAddress = (req.eventAddress || '').toLowerCase().includes(q);
        if (!matchClient && !matchType && !matchAddress) continue;
      }

      if (!isViewingAllTrucks) {
        // Strict single-truck mode: only include if this exact truck is actively assigned/bidding/awarded
        const isDeclinedForMe = activeTruckId ? (req.declinedTruckIds || []).includes(activeTruckId) : false;
        const isHiddenForMe = activeTruckId ? (req.hiddenTruckIds || []).includes(activeTruckId) : false;
        if (isHiddenForMe || isDeclinedForMe) continue;

        const perTruckState = item.stateByTruckId?.[activeTruckId];
        const computedState = perTruckState ? perTruckState.computedState : item.computedState;
        const existingBid = perTruckState ? perTruckState.existingBid : (item.existingBid?.truckId === activeTruckId ? item.existingBid : undefined);

        if (computedState === 'LOST') continue;
        if (computedState === 'CLOSED' && !isViewingPastDates) continue;

        pushRfpEvent(item, {
          eventId: `rfp-${req.id}-${activeTruckId}`,
          existingBid,
          computedState,
          truckId: activeTruckId,
          truckIds: [activeTruckId],
          truckName: trucksById[activeTruckId]?.name || 'Food Truck',
          isoDate,
          category,
        });
      } else {
        // Combined multi-truck view: determine which owned trucks have an active commitment or open dispatch on this RFP
        const candidateTruckIds = Array.isArray(item.matchedTruckIds) && item.matchedTruckIds.length > 0
          ? item.matchedTruckIds
          : [activeTruckId];

        const activeTruckEntries = candidateTruckIds
          .map(tid => {
            const isDeclined = (req.declinedTruckIds || []).includes(tid);
            const isHidden = (req.hiddenTruckIds || []).includes(tid);
            if (isDeclined || isHidden) return null;
            const st = item.stateByTruckId?.[tid] || (tid === activeTruckId ? { existingBid: item.existingBid, computedState: item.computedState } : undefined);
            if (!st || st.computedState === 'LOST') return null;
            if (st.computedState === 'CLOSED' && !isViewingPastDates) return null;
            return {
              tid,
              truckName: trucksById[tid]?.name || 'Food Truck',
              existingBid: st.existingBid,
              computedState: st.computedState,
            };
          })
          .filter((entry): entry is NonNullable<typeof entry> => Boolean(entry));

        if (activeTruckEntries.length === 0) continue;

        const awardedEntries = activeTruckEntries.filter(e => e.computedState === 'AWARDED');
        const biddingEntries = activeTruckEntries.filter(e => e.computedState === 'SUBMITTED' || e.computedState === 'DRAFT');

        if (awardedEntries.length > 0) {
          for (const entry of awardedEntries) {
            pushRfpEvent(item, {
              eventId: `rfp-${req.id}-${entry.tid}`,
              existingBid: entry.existingBid,
              computedState: entry.computedState,
              truckId: entry.tid,
              truckIds: [entry.tid],
              truckName: entry.truckName,
              isoDate,
              category,
            });
          }
        } else if (biddingEntries.length > 0) {
          for (const entry of biddingEntries) {
            pushRfpEvent(item, {
              eventId: `rfp-${req.id}-${entry.tid}`,
              existingBid: entry.existingBid,
              computedState: entry.computedState,
              truckId: entry.tid,
              truckIds: [entry.tid],
              truckName: entry.truckName,
              isoDate,
              category,
            });
          }
        } else {
          // Open RFP dispatched to one or more trucks with no bids yet — show once to avoid double-counting KPIs
          const first = activeTruckEntries[0];
          const allTids = activeTruckEntries.map(e => e.tid);
          const combinedLabel =
            activeTruckEntries.length === 1
              ? first.truckName
              : myTrucks.length === 2 && activeTruckEntries.length === 2
              ? 'Both Trucks'
              : `${activeTruckEntries.length} Trucks`;
          pushRfpEvent(item, {
            eventId: `rfp-${req.id}`,
            existingBid: undefined,
            computedState: first.computedState,
            truckId: activeTruckEntries.length === 1 ? first.tid : undefined,
            truckIds: allTids,
            truckName: combinedLabel,
            isoDate,
            category,
          });
        }
      }
    }

    // 2. Active Pending & Accepted Manual CRM & Private QR Leads (strictly scoped by truck unless Both/All Trucks is enabled)
    if (includeManualLeadsOnCalendar) {
      for (const lead of scopedManualLeads) {
        if (lead.status === 'LOST' || lead.status === 'ARCHIVED') continue;
        const isoDate = parseEventIsoDate(lead.eventDate);
        if (!isoDate) continue;
        if (isDateRangeActive && (isoDate < calendarDateRange!.startDate || isoDate > calendarDateRange!.endDate)) {
          continue;
        }

        const linkedQuote = scopedManualQuotes.find(q => q.leadId === lead.id && q.status !== 'DECLINED' && q.status !== 'ARCHIVED');
        const isAccepted = lead.status === 'WON' || linkedQuote?.status === 'ACCEPTED';
        const category: 'PUBLIC_EVENT' | 'PRIVATE_CATERING' =
          (lead.eventType || '').toUpperCase().includes('PUBLIC') ? 'PUBLIC_EVENT' : 'PRIVATE_CATERING';

        if (eventTypeFilter !== 'ALL_TYPES' && category !== eventTypeFilter) continue;

        if (searchQuery.trim()) {
          const q = searchQuery.toLowerCase();
          const matchClient = (lead.clientName || '').toLowerCase().includes(q);
          const matchType = (lead.eventType || '').toLowerCase().includes(q);
          const matchAddress = (lead.eventLocation || '').toLowerCase().includes(q);
          if (!matchClient && !matchType && !matchAddress) continue;
        }

        const headcount = Number(lead.guestCount) || 0;
        const amount = Number(linkedQuote?.totalAmount) || Number(lead.budgetEstimate) || headcount * 22;
        const isQr = lead.leadSource === 'qr_scan';
        const resolvedLeadTruckId = lead.truckId || activeTruckId;

        events.push({
          id: `lead-${lead.id}`,
          source: isQr ? 'QR_LEAD' : 'MANUAL_CRM',
          commitmentState: isAccepted ? 'ACCEPTED' : 'PENDING',
          subStatusLabel: isAccepted
            ? 'Accepted & Booked (Direct)'
            : lead.status === 'REVIEWS'
            ? 'Client Reviewing Quote (Pending)'
            : lead.status === 'QUOTE_SENT' || lead.status === 'QUOTED'
            ? 'Quote Sent (Pending)'
            : 'Inbound Lead (Pending Quote)',
          badgeLabel: isAccepted
            ? 'Accepted'
            : lead.status === 'REVIEWS'
            ? 'In Review'
            : lead.status === 'QUOTE_SENT' || lead.status === 'QUOTED'
            ? 'Quote Sent'
            : 'Pending Lead',
          isoDate,
          title: `${lead.clientName} — ${lead.eventType || 'Catering'}`,
          clientName: lead.clientName,
          clientContact: [lead.clientEmail, lead.clientPhone].filter(Boolean).join(' · ') || undefined,
          cityLabel: parseCity(lead.eventLocation),
          fullAddress: lead.eventLocation || 'Seattle Metro, WA',
          headcount,
          amount,
          perPersonRate: headcount > 0 ? Math.round((amount / headcount) * 100) / 100 : undefined,
          packageTierName: (linkedQuote as any)?.selectedPackageTierName || undefined,
          dietarySummary: lead.internalNotes || undefined,
          startTimeStr: lead.serviceTimeWindow?.split('-')[0]?.trim() || '12:00',
          endTimeStr: lead.serviceTimeWindow?.split('-')[1]?.trim() || '15:00',
          category,
          truckId: resolvedLeadTruckId,
          truckIds: resolvedLeadTruckId ? [resolvedLeadTruckId] : undefined,
          truckName: trucksById[resolvedLeadTruckId]?.name || 'Food Truck',
          rawManualLead: { lead, quote: linkedQuote },
        });
      }
    }

    return events.sort((a, b) => {
      if (a.isoDate !== b.isoDate) return a.isoDate.localeCompare(b.isoDate);
      if (a.commitmentState !== b.commitmentState) return a.commitmentState === 'ACCEPTED' ? -1 : 1;
      return parseTimeToMins(a.startTimeStr) - parseTimeToMins(b.startTimeStr);
    });
  })();

  const bookedCateringsCount = allCalendarCateringEvents.filter(ev => ev.commitmentState === 'ACCEPTED').length;
  const pendingBidRfpsCount = allCalendarCateringEvents.filter(ev => ev.commitmentState === 'PENDING').length;

  const filteredCalendarEvents = allCalendarCateringEvents.filter(ev => {
    if (ev.commitmentState === 'ACCEPTED') return showBookedCaterings;
    return showPendingBidRfps;
  });

  const filteredTruckSchedules = scopedTruckSchedules.filter(shift => {
    if (isDateRangeActive && shift.date) {
      if (shift.date < calendarDateRange!.startDate || shift.date > calendarDateRange!.endDate) {
        return false;
      }
    }
    if (!searchQuery.trim()) return true;
    const q = searchQuery.toLowerCase();
    const locObj = locationsMap[shift.locationId];
    const locName = (locObj?.name || shift.eventName || '').toLowerCase();
    const locAddr = (locObj?.address || (shift as any).address || '').toLowerCase();
    const trkName = (trucksById[shift.truckId]?.name || '').toLowerCase();
    return locName.includes(q) || locAddr.includes(q) || trkName.includes(q);
  });

  // Group months that have catering events or booked parking spots for quick-jump navigation
  const monthsWithCalendarEvents = (() => {
    const map = new Map<string, { year: number; month: number; key: string; label: string; accepted: number; pending: number; shifts: number; total: number }>();
    const touchMonth = (isoDate?: string) => {
      if (!isoDate) return null;
      const parts = isoDate.split('-');
      if (parts.length < 2) return null;
      const y = parseInt(parts[0], 10);
      const m = parseInt(parts[1], 10) - 1;
      if (isNaN(y) || isNaN(m)) return null;
      const key = `${y}-${String(m + 1).padStart(2, '0')}`;
      if (!map.has(key)) {
        map.set(key, {
          year: y,
          month: m,
          key,
          label: new Date(y, m, 1).toLocaleDateString('en-US', { month: 'short', year: 'numeric' }),
          accepted: 0,
          pending: 0,
          shifts: 0,
          total: 0,
        });
      }
      return map.get(key)!;
    };

    for (const ev of filteredCalendarEvents) {
      const entry = touchMonth(ev.isoDate);
      if (!entry) continue;
      if (ev.commitmentState === 'ACCEPTED') entry.accepted += 1;
      else entry.pending += 1;
      entry.total += 1;
    }

    if (showStreetShiftsOverlay) {
      for (const shift of filteredTruckSchedules) {
        const entry = touchMonth(shift.date);
        if (!entry) continue;
        entry.shifts += 1;
        entry.total += 1;
      }
    }

    return Array.from(map.values()).sort((a, b) => a.key.localeCompare(b.key));
  })();

  // Auto-align calendar month on initial load if current month has 0 events/spots and another month has active activity
  useEffect(() => {
    if (hasAutoAlignedCalendarMonth || (allCalendarCateringEvents.length === 0 && scopedTruckSchedules.length === 0)) return;
    const currentKey = `${calendarMonthDate.getFullYear()}-${String(calendarMonthDate.getMonth() + 1).padStart(2, '0')}`;
    const hasEventsInCurrentMonth =
      allCalendarCateringEvents.some(ev => ev.isoDate.startsWith(currentKey)) ||
      (showStreetShiftsOverlay && scopedTruckSchedules.some(s => (s.date || '').startsWith(currentKey)));
    if (!hasEventsInCurrentMonth && monthsWithCalendarEvents.length > 0) {
      const todayKey = getLocalIsoDateStr().slice(0, 7);
      const nextUpcoming = monthsWithCalendarEvents.find(m => m.key >= todayKey) || monthsWithCalendarEvents[monthsWithCalendarEvents.length - 1];
      if (nextUpcoming) {
        setCalendarMonthDate(new Date(nextUpcoming.year, nextUpcoming.month, 1));
      }
    }
    setHasAutoAlignedCalendarMonth(true);
  }, [allCalendarCateringEvents.length, scopedTruckSchedules.length, hasAutoAlignedCalendarMonth]);

  // Compute Monthly (or Selected Date Range) Commitment Load Summary
  const currentMonthPrefix = `${calendarMonthDate.getFullYear()}-${String(calendarMonthDate.getMonth() + 1).padStart(2, '0')}`;
  const monthAllEvents = isDateRangeActive
    ? allCalendarCateringEvents
    : allCalendarCateringEvents.filter(ev => ev.isoDate.startsWith(currentMonthPrefix));
  const monthAcceptedEvents = monthAllEvents.filter(ev => ev.commitmentState === 'ACCEPTED');
  const monthPendingEvents = monthAllEvents.filter(ev => ev.commitmentState === 'PENDING');
  const monthStreetShifts = isDateRangeActive
    ? filteredTruckSchedules
    : filteredTruckSchedules.filter(s => (s.date || '').startsWith(currentMonthPrefix));
  const monthStreetShiftDaysCount = new Set(monthStreetShifts.map(s => s.date)).size;

  const monthAcceptedRevenue = monthAcceptedEvents.reduce((sum, ev) => sum + (ev.amount || 0), 0);
  const monthPendingRevenue = monthPendingEvents.reduce((sum, ev) => sum + (ev.amount || 0), 0);
  const monthAcceptedGuests = monthAcceptedEvents.reduce((sum, ev) => sum + (ev.headcount || 0), 0);
  const monthPendingGuests = monthPendingEvents.reduce((sum, ev) => sum + (ev.headcount || 0), 0);

  const monthEventsByDate = (() => {
    const map: Record<string, UnifiedCalendarCateringEvent[]> = {};
    for (const ev of monthAllEvents) {
      if (!map[ev.isoDate]) map[ev.isoDate] = [];
      map[ev.isoDate].push(ev);
    }
    return map;
  })();

  const monthActiveDaysCount = Object.keys(monthEventsByDate).length;
  const monthCommittedDaysCount = Object.values(monthEventsByDate).filter(list => list.some(e => e.commitmentState === 'ACCEPTED')).length;
  const monthPeakDaysCount = Object.values(monthEventsByDate).filter(
    list => list.length >= 2 || list.reduce((s, e) => s + e.headcount, 0) >= 150
  ).length;

  const checkUnifiedEventConflict = (ev: UnifiedCalendarCateringEvent, dayEvents: UnifiedCalendarCateringEvent[]): { hasConflict: boolean; summary?: string } => {
    const evStart = parseTimeToMins(ev.startTimeStr, 11 * 60);
    const evEnd = parseTimeToMins(ev.endTimeStr, evStart + 180);

    // Check against booked street shifts for the SAME truck only
    const dayShifts = scopedTruckSchedules.filter(s => {
      if (s.date !== ev.isoDate) return false;
      if (ev.truckId && s.truckId) return ev.truckId === s.truckId;
      if (ev.truckIds && ev.truckIds.length > 0 && s.truckId) return ev.truckIds.includes(s.truckId);
      return true;
    });
    for (const s of dayShifts) {
      const sStart = parseTimeToMins(s.startTime, 10 * 60);
      const sEnd = parseTimeToMins(s.endTime, 14 * 60);
      if (evStart < sEnd && evEnd > sStart) {
        const locName = locationsMap[s.locationId]?.name || s.eventName || 'Booked Street Shift';
        const truckPrefix = isViewingAllTrucks && s.truckId && trucksById[s.truckId]?.name ? `${trucksById[s.truckId].name}: ` : '';
        return {
          hasConflict: true,
          summary: `${truckPrefix}Overlaps with street shift at ${locName} (${formatShortTime12h(s.startTime)} – ${formatShortTime12h(s.endTime)})`
        };
      }
    }

    // Check against other accepted catering events on the same day for the SAME truck only
    for (const other of dayEvents) {
      if (other.id === ev.id) continue;
      if (other.commitmentState !== 'ACCEPTED' && ev.commitmentState !== 'ACCEPTED') continue;
      // Never flag two different trucks operating concurrently as a schedule conflict
      if (ev.truckId && other.truckId && ev.truckId !== other.truckId) continue;
      const oStart = parseTimeToMins(other.startTimeStr, 11 * 60);
      const oEnd = parseTimeToMins(other.endTimeStr, oStart + 180);
      if (evStart < oEnd && evEnd > oStart) {
        return {
          hasConflict: true,
          summary: `Overlaps with ${other.commitmentState === 'ACCEPTED' ? 'accepted' : 'pending'} event: ${other.title}`
        };
      }
    }

    return { hasConflict: false };
  };

  const monthConflictDaysCount = Object.entries(monthEventsByDate).filter(([, list]) =>
    list.some(ev => checkUnifiedEventConflict(ev, list).hasConflict)
  ).length;

  const acceptedCapacityPct = Math.min(100, Math.round((monthAcceptedEvents.length / Math.max(1, monthlyTargetCapacity)) * 100));
  const pendingCapacityPct = Math.min(100 - acceptedCapacityPct, Math.round((monthPendingEvents.length / Math.max(1, monthlyTargetCapacity)) * 100));
  const combinedCapacityPct = Math.min(100, Math.round(((monthAcceptedEvents.length + monthPendingEvents.length) / Math.max(1, monthlyTargetCapacity)) * 100));

  const countForTab = (tab: FilterTab) => {
    return scopedDispatchedItems.filter(i => {
      const isDeclined = !isViewingAllTrucks && activeTruckId ? (i.request.declinedTruckIds || []).includes(activeTruckId) : false;
      const isHidden = !isViewingAllTrucks && activeTruckId ? (i.request.hiddenTruckIds || []).includes(activeTruckId) : false;
      if (isHidden) return false;

      if (tab === 'DECLINED') return isDeclined;
      if (isDeclined) return false;

      if (tab === 'ALL') return true;
      if (tab === 'CANCELLATION_PENDING') return isPendingCancellationRequest(i.request.status);
      return i.computedState === tab;
    }).length;
  };

  const countForCategory = (cat: 'ALL_TYPES' | 'PUBLIC_EVENT' | 'PRIVATE_CATERING') => {
    const activeScoped = scopedDispatchedItems.filter(i => {
      if (!isViewingAllTrucks && activeTruckId) {
        if ((i.request.hiddenTruckIds || []).includes(activeTruckId)) return false;
        if ((i.request.declinedTruckIds || []).includes(activeTruckId)) return false;
        const perTruckState = i.stateByTruckId?.[activeTruckId]?.computedState || i.computedState;
        if (standaloneCalendarMode && (perTruckState === 'LOST' || perTruckState === 'CLOSED')) return false;
      }
      return true;
    });
    if (cat === 'ALL_TYPES') return activeScoped.length;
    return activeScoped.filter(i => resolveEventCategory(i.request) === cat).length;
  };

  const currentTruckId = activeTruckId;
  const currentTruckName = myTrucks.find(t => t.id === currentTruckId)?.name || 'Food Truck Chef & Staff';

  const handleCreateDemoCancellation = async () => {
    setLoading(true);
    try {
      const demoId = `demo-cancel-${Date.now().toString().slice(-4)}`;
      const targetTruckId = currentTruckId || 'truck-1';
      
      const newRequest = {
        id: demoId,
        clientName: "Jane Doe (Demo Host)",
        clientEmail: "jane.doe@example.com",
        eventType: "private_catering",
        eventTitle: "Gourmet Garden Gala (Demo Cancel)",
        eventDate: new Date(Date.now() + 10 * 24 * 3600 * 1000).toISOString().split('T')[0],
        serviceStartTime: new Date(Date.now() + 10 * 24 * 3600 * 1000).toISOString(),
        serviceEndTime: new Date(Date.now() + 10 * 24 * 3600 * 1000 + 3 * 3600 * 1000).toISOString(),
        eventAddress: "1200 Westlake Ave N, Seattle, WA",
        headcount: 150,
        budgetType: "TOTAL",
        budgetAmount: 4500,
        status: "cancellation_pending" as any,
        cancellationReason: "Sudden venue schedule conflict. Highly regretful!",
        cancellationRequestedAt: new Date().toISOString(),
        assigned_vendor_ids: [targetTruckId],
        vendors_approved: [],
        vendors_fee_approved: [],
        vendors_denied: [],
        owner_reason_notes: {}
      } as unknown as CateringRequest;

      const newBid = {
        id: `bid-cancel-${demoId}`,
        requestId: demoId,
        truckId: targetTruckId,
        truckName: currentTruckName || "Gourminis Truck",
        totalBidAmount: 4500,
        status: "SELECTED",
        createdAt: new Date().toISOString(),
        lineItems: [
          { title: "Standard Premium Package Catering", price: 4500, category: "entree", description: "All-inclusive buffet setup" }
        ],
        servingsPerHourRate: 80,
        depositRequiredPct: 50,
        dietaryFlags: ["Gluten-Free", "Vegan"],
        notes: "Won bid on Gourminis contract"
      } as unknown as CateringBid;

      await cateringService.saveRequestDirectly(newRequest);
      await cateringService.saveBidDirectly(newBid);

      setFeedback({ type: 'success', message: `Seeded live Cancellation: ${demoId}! Select the "🚨 Cancellations" tab & click "Review Cancel" to trigger the drawer.` });
      await loadData();
    } catch (err: any) {
      console.error(err);
      setFeedback({ type: 'error', message: `Seeding failed: ${err.message || err}` });
    } finally {
      setLoading(false);
    }
  };

  const handleOpenDirectLeadPipeline = (source: 'MANUAL_CRM' | 'QR_LEAD') => {
    const targetMode = source === 'QR_LEAD' ? 'QR_LEADS' : 'MANUAL_CRM';
    if (standaloneCalendarMode && onNavigateToCateringPipeline) {
      onNavigateToCateringPipeline(targetMode);
    } else {
      setPortalMode(targetMode);
    }
  };

  return (
    <div className="space-y-6">
      {/* Header Banner */}
      {standaloneCalendarMode ? (
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 shadow-xs">
          <div className="min-w-0">
            <div className="flex items-center gap-2 text-xs font-semibold text-indigo-700 dark:text-indigo-400">
              <CalendarDays className="h-4 w-4 text-indigo-600 dark:text-indigo-400 shrink-0" />
              <span>Owner Operations Hub</span>
              <span aria-hidden="true">·</span>
              <span className="text-slate-500 dark:text-slate-400">Monthly Schedule &amp; Commitment Load</span>
            </div>
            <h2 className="text-xl sm:text-2xl font-black text-slate-900 dark:text-white tracking-tight mt-1">
              Monthly Calendar
            </h2>
            <p className="text-xs text-slate-600 dark:text-slate-400 mt-1 max-w-2xl">
              Unified month-at-a-glance schedule for catering RFPs, manual &amp; QR leads, and booked street parking spots with automatic time-overlap detection.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            {onNavigateToBookSpots && (
              <button
                type="button"
                onClick={onNavigateToBookSpots}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl text-xs font-bold transition-colors whitespace-nowrap shrink-0 cursor-pointer shadow-xs"
              >
                <MapPin className="h-3.5 w-3.5" />
                <span>Book Parking Spot</span>
              </button>
            )}

            {onNavigateToCateringPipeline && (
              <button
                type="button"
                onClick={() => onNavigateToCateringPipeline('MARKETPLACE')}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-100 border border-slate-200 dark:border-slate-700 rounded-xl text-xs font-bold transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <ArrowUpRight className="h-3.5 w-3.5 text-amber-600 dark:text-amber-400" />
                <span>Open Catering Pipeline</span>
              </button>
            )}

            <GoogleCalendarQuickButton
              ownerId={effectiveUserId}
              trucks={myTrucks}
              activeTruckId={currentTruckId}
              variant="compact"
            />

            <button
              type="button"
              onClick={() => loadData()}
              disabled={loading}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-white hover:bg-slate-50 dark:bg-slate-900 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-slate-700 rounded-xl text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-50"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
              <span>{loading ? 'Syncing...' : 'Refresh'}</span>
            </button>
          </div>
        </div>
      ) : !(selectedDetailItem && portalMode === 'MARKETPLACE') ? (
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 pb-5 border-b border-slate-200 dark:border-slate-800">
          <div className="min-w-0">
            <h2 className="text-2xl font-bold text-slate-900 dark:text-white tracking-tight">
              Catering Requests
            </h2>
            <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">
              Review incoming event requests and send price quotes.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            <button
              type="button"
              onClick={() => setShowPackageCRUDModal(true)}
              className="inline-flex items-center gap-2 px-4 py-2 min-h-[40px] bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-800 dark:text-slate-100 rounded-xl text-sm font-medium border border-slate-200 dark:border-slate-700 transition-colors cursor-pointer whitespace-nowrap"
            >
              <Package className="h-4 w-4 text-slate-500 dark:text-slate-400" />
              <span>Menu Packages</span>
            </button>

            <button
              type="button"
              onClick={() => loadData()}
              disabled={loading}
              className="inline-flex items-center gap-2 px-3.5 py-2 min-h-[40px] bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 rounded-xl text-sm font-medium border border-slate-200 dark:border-slate-700 transition-colors cursor-pointer whitespace-nowrap disabled:opacity-50"
            >
              <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} />
              <span>Refresh</span>
            </button>

            <div className="relative">
              <button
                type="button"
                onClick={() => setShowHeaderToolsMenu(prev => !prev)}
                aria-expanded={showHeaderToolsMenu}
                className="inline-flex items-center gap-1.5 px-3 py-2 min-h-[40px] bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 rounded-xl text-sm font-medium border border-slate-200 dark:border-slate-700 transition-colors cursor-pointer whitespace-nowrap"
              >
                <MoreHorizontal className="h-4 w-4" />
                <span>Tools</span>
              </button>

              {showHeaderToolsMenu && (
                <>
                  <div
                    className="fixed inset-0 z-20"
                    onClick={() => setShowHeaderToolsMenu(false)}
                    aria-hidden="true"
                  />
                  <div className="absolute right-0 mt-2 w-64 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 shadow-lg p-2 space-y-1 z-30">
                  <button
                    type="button"
                    onClick={() => {
                      setShowHeaderToolsMenu(false);
                      setShowInvoiceCustomizer(true);
                    }}
                    className="w-full px-3 py-2 text-left text-sm text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 rounded-lg flex items-center gap-2.5 cursor-pointer"
                  >
                    <Palette className="h-4 w-4 text-slate-500 shrink-0" />
                    <span>Invoice Branding</span>
                  </button>

                  <div className="px-1 py-1">
                    <GoogleCalendarQuickButton
                      ownerId={effectiveUserId}
                      trucks={myTrucks}
                      activeTruckId={currentTruckId}
                      variant="compact"
                    />
                  </div>

                  <div className="px-1 py-1">
                    <OwnerNotificationCenter
                      truckId={currentTruckId || activeTruckId}
                      onSelectRequest={(reqId) => {
                        setShowHeaderToolsMenu(false);
                        const item = dispatchedItems.find(i => i.request.id === reqId);
                        if (item) {
                          setSelectedDetailItem(item);
                        } else {
                          loadData();
                        }
                      }}
                      onSelectCancellation={(reqId) => {
                        setShowHeaderToolsMenu(false);
                        const item = dispatchedItems.find(i => i.request.id === reqId);
                        if (item) {
                          setActiveTab('CANCELLATION_PENDING');
                          setSelectedDetailItem(item);
                          setCancellationReviewTarget({
                            request: item.request,
                            bid: item.existingBid,
                          });
                        } else {
                          loadData();
                        }
                      }}
                      onSelectAwardedInvoice={(reqId) => {
                        setShowHeaderToolsMenu(false);
                        handleViewInvoice(reqId);
                      }}
                      onSelectNotification={(notif) => {
                        setShowHeaderToolsMenu(false);
                        if (notif.requestId) {
                          const item = dispatchedItems.find(i => i.request.id === notif.requestId);
                          if (notif.type === 'cancellation_request') {
                            setActiveTab('CANCELLATION_PENDING');
                            if (item) {
                              setCancellationReviewTarget({
                                request: item.request,
                                bid: item.existingBid,
                              });
                            }
                          } else if (item) {
                            setSelectedDetailItem(item);
                          }
                        }
                      }}
                    />
                  </div>

                  <div className="border-t border-slate-100 dark:border-slate-800 pt-1 mt-1">
                    <button
                      type="button"
                      onClick={() => {
                        setShowHeaderToolsMenu(false);
                        handleCreateDemoCancellation();
                      }}
                      disabled={loading}
                      className="w-full px-3 py-2 text-left text-xs text-slate-500 dark:text-slate-400 hover:bg-slate-50 dark:hover:bg-slate-800 rounded-lg flex items-center gap-2 cursor-pointer"
                    >
                      <AlertTriangle className="h-3.5 w-3.5 text-rose-500 shrink-0" />
                      <span>Test Cancellation Demo</span>
                    </button>
                  </div>
                </div>
                </>
              )}
            </div>
          </div>
        </div>
      ) : null}

      {/* Clean Single-Row Truck Switcher (Hidden when viewing a single request) */}
      {myTrucks.length > 0 && !(selectedDetailItem && portalMode === 'MARKETPLACE') && (
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-3">
            <span className="text-sm font-medium text-slate-500 dark:text-slate-400">
              {standaloneCalendarMode ? 'Truck:' : 'Showing truck:'}
            </span>

            {myTrucks.length > 1 ? (
              <div className="inline-flex flex-wrap items-center gap-1 p-1 bg-slate-100 dark:bg-slate-800/80 rounded-xl border border-slate-200/80 dark:border-slate-700/80">
                {myTrucks.map(t => {
                  const isSelected = !isViewingAllTrucks && t.id === currentTruckId;
                  return (
                    <button
                      key={t.id}
                      type="button"
                      onClick={() => handleSelectActiveTruck(t.id)}
                      className={`px-3.5 py-1.5 min-h-[36px] rounded-lg text-sm transition-colors cursor-pointer whitespace-nowrap ${
                        isSelected
                          ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white font-semibold shadow-2xs'
                          : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white font-medium'
                      }`}
                    >
                      {t.name}
                    </button>
                  );
                })}

                <button
                  type="button"
                  role="switch"
                  aria-checked={isViewingAllTrucks}
                  onClick={() => setShowAllTrucksSchedule(prev => !prev)}
                  className={`px-3.5 py-1.5 min-h-[36px] rounded-lg text-sm transition-colors cursor-pointer whitespace-nowrap ${
                    isViewingAllTrucks
                      ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white font-semibold shadow-2xs'
                      : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white font-medium'
                  }`}
                >
                  {myTrucks.length === 2 ? 'Both Trucks' : `All Trucks (${myTrucks.length})`}
                </button>
              </div>
            ) : (
              <span className="text-sm font-semibold text-slate-900 dark:text-white">
                {currentTruckName}
              </span>
            )}
          </div>
        </div>
      )}

      {/* Clean Underline Mode Tabs (Hidden when viewing a single request) */}
      {!standaloneCalendarMode && !(selectedDetailItem && portalMode === 'MARKETPLACE') && (
        <nav
          aria-label="Catering views"
          className="flex items-center gap-6 border-b border-slate-200 dark:border-slate-800 overflow-x-auto no-scrollbar"
        >
          <button
            type="button"
            onClick={() => {
              setPortalMode('MARKETPLACE');
              if (densityMode === 'CALENDAR') handleSelectDensityMode(lastListDensityMode);
              setSelectedDetailItem(null);
            }}
            className={`pb-3 pt-1 text-sm whitespace-nowrap shrink-0 border-b-2 transition-colors cursor-pointer ${
              portalMode === 'MARKETPLACE' && densityMode !== 'CALENDAR'
                ? 'border-slate-900 dark:border-white text-slate-900 dark:text-white font-semibold'
                : 'border-transparent text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200 font-medium'
            }`}
          >
            Event Requests <span className="tabular-nums opacity-75">({scopedDispatchedItems.length})</span>
          </button>

          <button
            type="button"
            onClick={() => {
              setPortalMode('MARKETPLACE');
              handleSelectDensityMode('CALENDAR');
              setSelectedDetailItem(null);
            }}
            className={`pb-3 pt-1 text-sm whitespace-nowrap shrink-0 border-b-2 transition-colors cursor-pointer ${
              portalMode === 'MARKETPLACE' && densityMode === 'CALENDAR'
                ? 'border-slate-900 dark:border-white text-slate-900 dark:text-white font-semibold'
                : 'border-transparent text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200 font-medium'
            }`}
          >
            Calendar <span className="tabular-nums opacity-75">({allCalendarCateringEvents.length})</span>
          </button>

          <button
            type="button"
            onClick={() => { setPortalMode('MANUAL_CRM'); setSelectedDetailItem(null); }}
            className={`pb-3 pt-1 text-sm whitespace-nowrap shrink-0 border-b-2 transition-colors cursor-pointer ${
              portalMode === 'MANUAL_CRM'
                ? 'border-slate-900 dark:border-white text-slate-900 dark:text-white font-semibold'
                : 'border-transparent text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200 font-medium'
            }`}
          >
            Phone &amp; Email Leads
          </button>

          <button
            type="button"
            onClick={() => { setPortalMode('QR_LEADS'); setSelectedDetailItem(null); }}
            className={`pb-3 pt-1 text-sm whitespace-nowrap shrink-0 border-b-2 transition-colors cursor-pointer ${
              portalMode === 'QR_LEADS'
                ? 'border-slate-900 dark:border-white text-slate-900 dark:text-white font-semibold'
                : 'border-transparent text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200 font-medium'
            }`}
          >
            QR Leads
          </button>
        </nav>
      )}

      {/* Conditional View Rendering */}
      {portalMode === 'QR_LEADS' ? (
        <ManualLeadsPipelineTab
          truckId={currentTruckId}
          onlyQrLeads={true}
          onOpenCommitmentCalendar={() => {
            setPortalMode('MARKETPLACE');
            handleSelectDensityMode('CALENDAR');
          }}
          onPipelineUpdated={() => {
            if (currentTruckId) {
              Promise.all([
                cateringService.getManualLeadsForTruck(currentTruckId),
                cateringService.getManualQuotesForTruck(currentTruckId),
              ]).then(([freshLeads, freshQuotes]) => {
                setManualLeads(freshLeads);
                setManualQuotes(freshQuotes);
              }).catch(() => {});
            }
          }}
        />
      ) : portalMode === 'MANUAL_CRM' ? (
        <ManualLeadsPipelineTab
          truckId={currentTruckId}
          onlyQrLeads={false}
          onOpenCommitmentCalendar={() => {
            setPortalMode('MARKETPLACE');
            handleSelectDensityMode('CALENDAR');
          }}
          onPipelineUpdated={() => {
            if (currentTruckId) {
              Promise.all([
                cateringService.getManualLeadsForTruck(currentTruckId),
                cateringService.getManualQuotesForTruck(currentTruckId),
              ]).then(([freshLeads, freshQuotes]) => {
                setManualLeads(freshLeads);
                setManualQuotes(freshQuotes);
              }).catch(() => {});
            }
          }}
        />
      ) : selectedDetailItem ? (
        <CateringRequestDetail
          request={selectedDetailItem.request}
          existingBid={selectedDetailItem.existingBid}
          existingInvoice={
            invoicesMap[selectedDetailItem.request.id] ||
            (selectedDetailItem.existingBid?.id ? invoicesMap[selectedDetailItem.existingBid.id] : null) ||
            null
          }
          truckId={currentTruckId}
          truckName={currentTruckName}
          computedState={selectedDetailItem.computedState}
          changeOrders={(selectedDetailItem.existingBid?.id && changeOrdersMap[selectedDetailItem.existingBid.id]) || []}
          onBack={() => {
            setSelectedDetailItem(null);
            clearDeepLinkParams();
          }}
          onOpenProposalBuilder={(req, bid) => openBidEditor(req, bid)}
          onViewInvoice={(reqId) => handleViewInvoice(reqId)}
          onOverrideAcceptAndCreateInvoice={(req, bid) => openOwnerOverrideModal(req, bid)}
          onCancelEventBid={(reqId, bidId) =>
            setCancelBidTarget({
              requestId: reqId,
              bidId,
              eventTitle: selectedDetailItem.request.eventTitle || selectedDetailItem.request.eventType,
            })
          }
          isLoadingInvoice={loadingInvoice && loadingInvoiceId === selectedDetailItem.request.id}
          onRequestChangeOrder={(req, bid) => setChangeOrderTarget({ request: req, bid })}
          onOpenCancellationReview={(req, bid) => setCancellationReviewTarget({ request: req, bid })}
          onCancellationUpdated={() => {
            loadData();
            setSelectedDetailItem(null);
          }}
          onDeleteRfp={(reqId) => setDeleteConfirmReqId(reqId)}
        />
      ) : (
        <>
          {/* High-Visibility Urgent Banner for Pending Host Cancellation Requests */}
          {(() => {
            const pendingCancellations = scopedDispatchedItems.filter(
              (item) =>
                isPendingCancellationRequest(item.request.status) &&
                !(!isViewingAllTrucks && activeTruckId && (item.request.hiddenTruckIds || []).includes(activeTruckId))
            );
            if (pendingCancellations.length === 0) return null;
            return (
              <div className="bg-rose-50 border-2 border-rose-300 rounded-2xl p-4 sm:p-5 shadow-xs space-y-3">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <div className="flex items-center gap-2.5">
                    <div className="p-2 bg-rose-600 text-white rounded-xl shrink-0">
                      <AlertTriangle className="w-4 h-4" />
                    </div>
                    <div>
                      <h3 className="text-sm font-black text-rose-950 uppercase tracking-wide">
                        Action Required: {pendingCancellations.length} Pending Event Cancellation Request{pendingCancellations.length > 1 ? 's' : ''}
                      </h3>
                      <p className="text-xs text-rose-800">
                        A host requested to cancel an event. Review the notice and approve a waiver, apply a cancellation fee, or decline.
                      </p>
                    </div>
                  </div>
                  {!standaloneCalendarMode && activeTab !== 'CANCELLATION_PENDING' && (
                    <button
                      type="button"
                      onClick={() => {
                        setActiveTab('CANCELLATION_PENDING');
                        setCurrentPage(1);
                      }}
                      className="px-3 py-1.5 bg-white hover:bg-rose-100 text-rose-800 border border-rose-300 rounded-xl text-xs font-bold whitespace-nowrap cursor-pointer"
                    >
                      Filter Cancellations Tab
                    </button>
                  )}
                </div>

                <div className="space-y-2">
                  {pendingCancellations.map((item) => (
                    <div
                      key={item.request.id}
                      className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-white border border-rose-200 rounded-xl px-4 py-3"
                    >
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-bold text-sm text-neutral-950 truncate">
                            {item.request.eventTitle || item.request.eventType || 'Catering Event'}
                          </span>
                          <span className="text-xs text-neutral-500">
                            • Host: {item.request.clientName}
                          </span>
                          {(item.request.eventDate || item.request.serviceStartTime) && (
                            <span className="text-xs font-mono text-neutral-500">
                              • {(item.request.eventDate || item.request.serviceStartTime || '').split('T')[0]}
                            </span>
                          )}
                        </div>
                        {item.request.cancellationReason && (
                          <p className="text-xs text-rose-700 italic mt-0.5 line-clamp-1">
                            Reason: &ldquo;{item.request.cancellationReason}&rdquo;
                          </p>
                        )}
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        <button
                          type="button"
                          onClick={() => setSelectedDetailItem(item)}
                          className="px-3 py-1.5 bg-neutral-100 hover:bg-neutral-200 text-neutral-800 rounded-lg text-xs font-bold cursor-pointer"
                        >
                          View Event
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            setCancellationReviewTarget({
                              request: item.request,
                              bid: item.existingBid,
                            })
                          }
                          className="px-3.5 py-1.5 bg-rose-600 hover:bg-rose-700 text-white rounded-lg text-xs font-black shadow-xs cursor-pointer"
                        >
                          Review &amp; Cancel Event
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            );
          })()}

          {/* Category Tabs & Search / Filter Controls Bar */}
          <div className="space-y-3 bg-white border border-neutral-200 rounded-2xl p-4 shadow-2xs">
            {/* Top Row: Event Type Classification & Search */}
            <div className="flex flex-col md:flex-row items-stretch md:items-center justify-between gap-3">
              {/* Event Type Filter Pills */}
              <div className="flex items-center gap-1.5 overflow-x-auto pb-1 md:pb-0 text-xs font-semibold">
                <span className="text-[10px] font-bold uppercase tracking-wider text-neutral-400 mr-1 shrink-0">Event Category:</span>
                {(['ALL_TYPES', 'PUBLIC_EVENT', 'PRIVATE_CATERING'] as const).map(cat => {
                  const count = countForCategory(cat);
                  const labels = {
                    ALL_TYPES: 'All Event Types',
                    PUBLIC_EVENT: '🎪 Public Events & Markets',
                    PRIVATE_CATERING: '🥂 Private Catering & Galas'
                  };
                  return (
                    <button
                      key={cat}
                      onClick={() => { setEventTypeFilter(cat); setCurrentPage(1); }}
                      className={`flex items-center gap-1.5 px-3 py-1.5 rounded-xl transition-all whitespace-nowrap border ${
                        eventTypeFilter === cat
                          ? 'bg-amber-500 text-neutral-950 font-black border-amber-500 shadow-2xs'
                          : 'bg-neutral-50 text-neutral-700 border-neutral-200 hover:bg-neutral-100'
                      }`}
                    >
                      <span>{labels[cat]}</span>
                      <span className={`px-1.5 py-0.2 text-[10px] rounded-full font-mono ${
                        eventTypeFilter === cat ? 'bg-neutral-950 text-white' : 'bg-neutral-200 text-neutral-700'
                      }`}>
                        {count}
                      </span>
                    </button>
                  );
                })}
              </div>

              {/* Search Bar */}
              <div className="relative min-w-[240px]">
                <input
                  type="text"
                  placeholder={standaloneCalendarMode ? 'Filter by client, city, venue, or street spot...' : 'Filter by city, client, or event...'}
                  value={searchQuery}
                  onChange={e => { setSearchQuery(e.target.value); setCurrentPage(1); }}
                  className="w-full pl-8 pr-3 py-1.5 bg-neutral-50 border border-neutral-200 rounded-xl text-xs text-neutral-900 focus:bg-white focus:outline-none focus:ring-2 focus:ring-indigo-500"
                />
                <Search className="w-3.5 h-3.5 text-neutral-400 absolute left-2.5 top-2.5" />
                {searchQuery && (
                  <button onClick={() => setSearchQuery('')} className="absolute right-2.5 top-2 text-neutral-400 hover:text-neutral-600 cursor-pointer">
                    <X className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
            </div>

            {/* Bottom Row: Status Flow Tabs, Sorting & Density View Switcher (decoupled rows prevent 1440px overflow) */}
            {!standaloneCalendarMode && (
            <div className="flex flex-col gap-3 pt-3 border-t border-neutral-100 min-w-0">
              {/* Status Tabs */}
              <div className="flex flex-wrap items-center gap-1.5 text-xs font-semibold min-w-0">
                {(['ALL', 'NEEDS_ATTENTION', 'DRAFT', 'SUBMITTED', 'AWARDED', 'DECLINED', 'CANCELLATION_PENDING', 'LOST'] as FilterTab[]).map(tab => {
                  const count = countForTab(tab);
                  const labels: Record<FilterTab, string> = {
                    ALL: 'All Active RFPs',
                    NEEDS_ATTENTION: 'Needs Action',
                    DRAFT: 'Drafts',
                    SUBMITTED: 'Submitted',
                    AWARDED: 'Won & Booked',
                    DECLINED: '🚫 Declined / Passed',
                    CANCELLATION_PENDING: '🚨 Cancellations',
                    LOST: 'Archived/Lost'
                  };

                  return (
                    <button
                      key={tab}
                      onClick={() => { setActiveTab(tab); setCurrentPage(1); }}
                      className={`flex items-center gap-1.5 px-3 py-1 rounded-lg transition-all whitespace-nowrap text-xs ${
                        activeTab === tab
                          ? tab === 'CANCELLATION_PENDING'
                            ? 'bg-rose-700 text-white font-black'
                            : 'bg-neutral-900 text-white font-bold'
                          : tab === 'CANCELLATION_PENDING' && count > 0
                          ? 'text-rose-700 bg-rose-50 hover:bg-rose-100 font-bold border border-rose-200'
                          : 'text-neutral-600 hover:bg-neutral-100'
                      }`}
                    >
                      <span>{labels[tab]}</span>
                      <span className={`px-1.5 py-0.2 text-[10px] rounded-full font-mono ${
                        activeTab === tab 
                          ? tab === 'CANCELLATION_PENDING' ? 'bg-white text-rose-900 font-black' : 'bg-amber-400 text-neutral-950 font-bold' 
                          : tab === 'CANCELLATION_PENDING' && count > 0 ? 'bg-rose-200 text-rose-900 font-bold' : 'bg-neutral-200 text-neutral-700'
                      }`}>
                        {count}
                      </span>
                    </button>
                  );
                })}
              </div>

              {/* Sorting & Density Switcher */}
              <div className="flex items-center gap-2.5 shrink-0 justify-end">
                {/* Sort Order Selector */}
                <div className="flex items-center gap-1 text-xs">
                  <SlidersHorizontal className="w-3.5 h-3.5 text-neutral-400" />
                  <select
                    value={sortOrder}
                    onChange={e => setSortOrder(e.target.value as any)}
                    className="bg-neutral-50 border border-neutral-200 rounded-lg px-2.5 py-1 text-xs font-semibold text-neutral-800 focus:outline-none focus:ring-2 focus:ring-amber-500 cursor-pointer"
                  >
                    <option value="DATE_ASC">📅 Event Date (Earliest First)</option>
                    <option value="DATE_DESC">📅 Event Date (Latest First)</option>
                    <option value="BUDGET_DESC">💰 Highest Budget First</option>
                    <option value="HEADCOUNT_DESC">👥 Largest Guest Count First</option>
                  </select>
                </div>

                {/* Refresh Square Status Button */}
                <button
                  type="button"
                  onClick={handleReconcileSquareStatus}
                  disabled={isReconcilingSquareBatch}
                  className="flex items-center gap-1.5 px-3 py-1 bg-white hover:bg-slate-50 text-slate-800 border border-slate-300 rounded-lg text-xs font-bold transition-all shadow-2xs cursor-pointer disabled:opacity-50"
                  title="Check live payment status for unpaid Square invoices"
                >
                  <RefreshCw className={`w-3.5 h-3.5 text-indigo-600 ${isReconcilingSquareBatch ? 'animate-spin' : ''}`} />
                  <span className="hidden sm:inline">{isReconcilingSquareBatch ? 'Checking Square...' : 'Refresh Square Status'}</span>
                </button>

                {/* Density View Toggle */}
                <div className="flex items-center bg-neutral-100 p-0.5 rounded-lg border border-neutral-200">
                  <button
                    onClick={() => handleSelectDensityMode('GRID')}
                    className={`px-2 py-1 text-xs font-bold rounded-md transition-all flex items-center gap-1 cursor-pointer ${
                      densityMode === 'GRID' ? 'bg-white text-neutral-900 shadow-2xs' : 'text-neutral-500 hover:text-neutral-800'
                    }`}
                    title="Expanded Grid Card View (Saved automatically as your preferred view)"
                  >
                    <LayoutGrid className="w-3.5 h-3.5" />
                    <span className="hidden sm:inline">Grid</span>
                  </button>
                  <button
                    onClick={() => handleSelectDensityMode('DENSE_ROWS')}
                    className={`px-2 py-1 text-xs font-bold rounded-md transition-all flex items-center gap-1 cursor-pointer ${
                      densityMode === 'DENSE_ROWS' ? 'bg-white text-neutral-900 shadow-2xs' : 'text-neutral-500 hover:text-neutral-800'
                    }`}
                    title="Compact High-Density Table View (Saved automatically as your preferred view)"
                  >
                    <List className="w-3.5 h-3.5" />
                    <span className="hidden sm:inline">Dense Rows</span>
                  </button>
                  <button
                    onClick={() => handleSelectDensityMode('CALENDAR')}
                    className={`px-3 py-1 text-xs font-extrabold rounded-md transition-all flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0 border ${
                      densityMode === 'CALENDAR'
                        ? 'bg-indigo-600 text-white border-indigo-600 shadow-sm ring-2 ring-indigo-500/25'
                        : 'bg-indigo-50 text-indigo-800 border-indigo-200 hover:bg-indigo-100 hover:border-indigo-300'
                    }`}
                    title="Monthly Calendar View of Catering RFPs, Leads & Booked Parking Spots (Saved automatically as your preferred view)"
                  >
                    <Calendar className={`w-3.5 h-3.5 shrink-0 ${densityMode === 'CALENDAR' ? 'text-amber-300' : 'text-indigo-600'}`} />
                    <span className="hidden sm:inline">Monthly Calendar</span>
                  </button>
                </div>
              </div>
            </div>
            )}
          </div>

          {/* Feedback Banner */}
          {feedback && (
            <div className={`p-4 rounded-2xl text-xs font-semibold flex items-center gap-3 animate-in fade-in ${
              feedback.type === 'success' 
                ? 'bg-emerald-50 text-emerald-800 border border-emerald-200' 
                : 'bg-rose-50 text-rose-800 border border-rose-200'
            }`}>
              {feedback.type === 'success' ? <CheckCircle2 className="h-4 w-4 text-emerald-600 shrink-0" /> : <AlertCircle className="h-4 w-4 text-rose-600 shrink-0" />}
              <span>{feedback.message}</span>
            </div>
          )}

          {/* Opportunities Display Area */}
          {densityMode === 'CALENDAR' ? (
            /* MONTHLY CALENDAR & COMMITMENT LOAD VIEW FOR PENDING AND ACCEPTED CATERING EVENTS */
            <div className="space-y-4">
              {/* Monthly Commitment Load Summary & Capacity Meter */}
              <div className="bg-white border border-neutral-200 rounded-2xl p-5 shadow-xs space-y-4">
                <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 pb-4 border-b border-neutral-100">
                  <div>
                    <div className="flex flex-wrap items-center gap-2 text-xs font-bold text-indigo-700">
                      <Calendar className="w-4 h-4 text-indigo-600" />
                      <span>{isDateRangeActive ? 'Date Range Commitment Load' : 'Monthly Catering Commitment Load'}</span>
                      <span aria-hidden="true">·</span>
                      <span className="text-neutral-900 font-extrabold">
                        {isDateRangeActive
                          ? formatDateRangeLabel(calendarDateRange)
                          : calendarMonthDate.toLocaleDateString('en-US', { month: 'long', year: 'numeric' })}
                      </span>
                      {isDateRangeActive && calendarDateRange?.presetLabel && (
                        <span className="px-2 py-0.5 rounded-md text-[10px] font-black uppercase bg-indigo-100 text-indigo-800 border border-indigo-200">
                          {calendarDateRange.presetLabel}
                        </span>
                      )}
                      <span aria-hidden="true">·</span>
                      <span className={`px-2 py-0.5 rounded-md text-[11px] font-extrabold border ${
                        isViewingAllTrucks
                          ? 'bg-indigo-50 text-indigo-800 border-indigo-200'
                          : 'bg-amber-50 text-amber-900 border-amber-200'
                      }`}>
                        {isViewingAllTrucks
                          ? myTrucks.length === 2
                            ? `Both Trucks (${myTrucks.map(t => t.name).join(' + ')})`
                            : `All ${myTrucks.length} Trucks`
                          : `${currentTruckName} Only`}
                      </span>
                    </div>
                    <h3 className="text-base font-black text-neutral-900 mt-1">
                      Pending & Accepted Catering Schedule Overview
                    </h3>
                    <p className="text-xs text-neutral-500 mt-0.5">
                      {isViewingAllTrucks
                        ? 'Combined multi-truck view showing confirmed commitments, pending bids, and booked street spots across your fleet.'
                        : `Isolated schedule showing exclusively ${currentTruckName} bookings, street spots, and catering commitments.`}
                    </p>
                  </div>

                  {/* Commitment Status Segmented Filter */}
                  <div className="flex flex-wrap items-center gap-2">
                    <div className="flex items-center bg-neutral-100 p-1 rounded-xl border border-neutral-200">
                      <button
                        type="button"
                        onClick={() => setCalendarCommitmentFilter('ALL')}
                        className={`px-3 py-1.5 text-xs font-bold rounded-lg transition-all whitespace-nowrap cursor-pointer ${
                          calendarCommitmentFilter === 'ALL'
                            ? 'bg-neutral-900 text-white shadow-2xs'
                            : 'text-neutral-600 hover:text-neutral-900'
                        }`}
                      >
                        All Pending & Accepted ({monthAllEvents.length})
                      </button>
                      <button
                        type="button"
                        onClick={() => setCalendarCommitmentFilter('ACCEPTED')}
                        className={`px-3 py-1.5 text-xs font-bold rounded-lg transition-all whitespace-nowrap cursor-pointer flex items-center gap-1.5 ${
                          calendarCommitmentFilter === 'ACCEPTED'
                            ? 'bg-emerald-600 text-white shadow-2xs'
                            : 'text-neutral-600 hover:text-neutral-900'
                        }`}
                      >
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        <span>Accepted ({monthAcceptedEvents.length})</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => setCalendarCommitmentFilter('PENDING')}
                        className={`px-3 py-1.5 text-xs font-bold rounded-lg transition-all whitespace-nowrap cursor-pointer flex items-center gap-1.5 ${
                          calendarCommitmentFilter === 'PENDING'
                            ? 'bg-amber-500 text-neutral-950 font-black shadow-2xs'
                            : 'text-neutral-600 hover:text-neutral-900'
                        }`}
                      >
                        <Clock className="w-3.5 h-3.5" />
                        <span>Pending ({monthPendingEvents.length})</span>
                      </button>
                    </div>
                  </div>
                </div>

                {/* 4-Column Commitment Load KPI Strip */}
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                  {/* Card 1: Accepted / Confirmed Load */}
                  <div className="p-3.5 rounded-xl bg-emerald-50/50 border border-emerald-200 flex flex-col justify-between">
                    <div className="flex items-center justify-between text-xs text-emerald-900 font-bold">
                      <span>Accepted Commitments</span>
                      <Award className="w-4 h-4 text-emerald-600 shrink-0" />
                    </div>
                    <div className="mt-2 flex items-baseline justify-between font-mono tabular-nums">
                      <span className="text-2xl font-black text-emerald-950">
                        {monthAcceptedEvents.length} {monthAcceptedEvents.length === 1 ? 'Event' : 'Events'}
                      </span>
                      <span className="text-sm font-extrabold text-emerald-700">
                        ${monthAcceptedRevenue.toLocaleString()}
                      </span>
                    </div>
                    <div className="mt-1.5 text-[11px] text-emerald-800 flex items-center gap-1.5 tabular-nums">
                      <span>{monthAcceptedGuests.toLocaleString()} confirmed guests</span>
                      <span aria-hidden="true">·</span>
                      <span>{monthCommittedDaysCount} booked {monthCommittedDaysCount === 1 ? 'day' : 'days'}</span>
                    </div>
                  </div>

                  {/* Card 2: Pending Catering Load */}
                  <div className="p-3.5 rounded-xl bg-amber-50/60 border border-amber-200 flex flex-col justify-between">
                    <div className="flex items-center justify-between text-xs text-amber-950 font-bold">
                      <span>Pending Bids & RFPs</span>
                      <Clock className="w-4 h-4 text-amber-600 shrink-0" />
                    </div>
                    <div className="mt-2 flex items-baseline justify-between font-mono tabular-nums">
                      <span className="text-2xl font-black text-neutral-900">
                        {monthPendingEvents.length} {monthPendingEvents.length === 1 ? 'Event' : 'Events'}
                      </span>
                      <span className="text-sm font-extrabold text-amber-800">
                        ${monthPendingRevenue.toLocaleString()}
                      </span>
                    </div>
                    <div className="mt-1.5 text-[11px] text-amber-900 flex items-center gap-1.5 tabular-nums">
                      <span>{monthPendingGuests.toLocaleString()} potential guests</span>
                      <span aria-hidden="true">·</span>
                      <span>Awaiting client award</span>
                    </div>
                  </div>

                  {/* Card 3: Booked Parking Spots & Combined Load */}
                  <div className="p-3.5 rounded-xl bg-indigo-50/50 border border-indigo-200 flex flex-col justify-between">
                    <div className="flex items-center justify-between text-xs text-indigo-950 font-bold">
                      <span>{standaloneCalendarMode ? 'Booked Parking Spots' : 'Combined Monthly Load'}</span>
                      {standaloneCalendarMode ? (
                        <MapPin className="w-4 h-4 text-indigo-600 shrink-0" />
                      ) : (
                        <TrendingUp className="w-4 h-4 text-indigo-600 shrink-0" />
                      )}
                    </div>
                    {standaloneCalendarMode ? (
                      <>
                        <div className="mt-2 flex items-baseline justify-between font-mono tabular-nums">
                          <span className="text-2xl font-black text-indigo-950">
                            {monthStreetShifts.length} {monthStreetShifts.length === 1 ? 'Spot' : 'Spots'}
                          </span>
                          <span className="text-sm font-extrabold text-indigo-700">
                            {(monthAcceptedGuests + monthPendingGuests).toLocaleString()} Guests
                          </span>
                        </div>
                        <div className="mt-1.5 text-[11px] text-indigo-900 flex items-center justify-between gap-1.5 tabular-nums">
                          <span>
                            {monthStreetShiftDaysCount} street {monthStreetShiftDaysCount === 1 ? 'day' : 'days'} · ${(monthAcceptedRevenue + monthPendingRevenue).toLocaleString()} total
                          </span>
                          {onNavigateToBookSpots && (
                            <button
                              type="button"
                              onClick={onNavigateToBookSpots}
                              className="font-bold text-indigo-700 hover:text-indigo-900 underline underline-offset-2 whitespace-nowrap shrink-0 cursor-pointer"
                            >
                              Book Spot
                            </button>
                          )}
                        </div>
                      </>
                    ) : (
                      <>
                        <div className="mt-2 flex items-baseline justify-between font-mono tabular-nums">
                          <span className="text-2xl font-black text-neutral-900">
                            {(monthAcceptedGuests + monthPendingGuests).toLocaleString()} Guests
                          </span>
                          <span className="text-sm font-extrabold text-indigo-700">
                            ${(monthAcceptedRevenue + monthPendingRevenue).toLocaleString()}
                          </span>
                        </div>
                        <div className="mt-1.5 text-[11px] text-neutral-600 flex items-center gap-1.5 tabular-nums">
                          <span>{monthActiveDaysCount} active event {monthActiveDaysCount === 1 ? 'day' : 'days'}</span>
                          <span aria-hidden="true">·</span>
                          <span>{monthStreetShifts.length} street {monthStreetShifts.length === 1 ? 'spot' : 'spots'}</span>
                        </div>
                      </>
                    )}
                  </div>

                  {/* Card 4: Capacity & Conflict Radar */}
                  <div className="p-3.5 rounded-xl bg-neutral-50 border border-neutral-200 flex flex-col justify-between">
                    <div className="flex items-center justify-between text-xs text-neutral-700 font-bold">
                      <span>Peak Load & Conflicts</span>
                      <ShieldCheck className={`w-4 h-4 shrink-0 ${monthConflictDaysCount > 0 ? 'text-rose-600' : 'text-emerald-600'}`} />
                    </div>
                    <div className="mt-2 flex items-baseline justify-between font-mono tabular-nums">
                      <span className={`text-2xl font-black ${monthConflictDaysCount > 0 ? 'text-rose-700' : 'text-neutral-900'}`}>
                        {monthConflictDaysCount} {monthConflictDaysCount === 1 ? 'Conflict' : 'Conflicts'}
                      </span>
                      <span className="text-xs font-bold text-neutral-600">
                        {monthPeakDaysCount} Peak {monthPeakDaysCount === 1 ? 'Day' : 'Days'}
                      </span>
                    </div>
                    <div className="mt-1.5 flex items-center justify-between text-[11px] text-neutral-600">
                      <span>Monthly Target:</span>
                      <select
                        value={monthlyTargetCapacity}
                        onChange={e => setMonthlyTargetCapacity(Number(e.target.value) || 12)}
                        className="bg-white border border-neutral-300 rounded px-1.5 py-0.5 text-[11px] font-bold text-neutral-900 font-mono tabular-nums cursor-pointer"
                      >
                        <option value={8}>8 events/mo</option>
                        <option value={12}>12 events/mo</option>
                        <option value={16}>16 events/mo</option>
                        <option value={20}>20 events/mo</option>
                        <option value={25}>25 events/mo</option>
                      </select>
                    </div>
                  </div>
                </div>

                {/* Visual Commitment Load Utilization Bar */}
                <div className="pt-1 space-y-1.5">
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                    <div className="flex items-center gap-2 font-semibold text-neutral-700">
                      <span>Monthly Commitment Utilization:</span>
                      <span className="font-mono font-bold text-neutral-900 tabular-nums">
                        {monthAcceptedEvents.length} Confirmed + {monthPendingEvents.length} Pending / {monthlyTargetCapacity} Target Events ({combinedCapacityPct}%)
                      </span>
                    </div>
                    <div className="flex items-center gap-4 text-[11px] font-medium text-neutral-600 tabular-nums">
                      <span>Confirmed Load: <strong className="text-emerald-700">{acceptedCapacityPct}%</strong></span>
                      <span aria-hidden="true">·</span>
                      <span>Pending Pipeline: <strong className="text-amber-700">{pendingCapacityPct}%</strong></span>
                    </div>
                  </div>
                  <div className="w-full h-2.5 bg-neutral-100 rounded-full overflow-hidden flex border border-neutral-200">
                    <div
                      className="h-full bg-emerald-600 transition-all duration-300"
                      style={{ width: `${acceptedCapacityPct}%` }}
                      title={`Accepted Commitments: ${monthAcceptedEvents.length} events (${acceptedCapacityPct}%)`}
                    />
                    <div
                      className="h-full bg-amber-400 transition-all duration-300"
                      style={{ width: `${pendingCapacityPct}%` }}
                      title={`Pending Bids & RFPs: ${monthPendingEvents.length} events (${pendingCapacityPct}%)`}
                    />
                  </div>
                </div>
              </div>

              {/* Calendar Grid Container */}
              <div className="bg-white border border-neutral-200 rounded-2xl shadow-xs relative">
                {/* Calendar Navigation & Overlay Controls */}
                <div className="p-4 border-b border-neutral-200 bg-neutral-50/70 rounded-t-2xl flex flex-col xl:flex-row xl:items-center justify-between gap-3">
                  <div className="flex flex-wrap items-center gap-2">
                    <div className="flex items-center bg-white border border-neutral-200 rounded-xl p-1">
                      <button
                        type="button"
                        onClick={() => {
                          setCalendarMonthDate(prev => new Date(prev.getFullYear(), prev.getMonth() - 1, 1));
                          setSelectedCalendarIsoDate(null);
                        }}
                        className="p-1.5 hover:bg-neutral-100 text-neutral-700 rounded-lg transition-colors cursor-pointer"
                        title="Previous Month"
                      >
                        <ChevronLeft className="w-4 h-4" />
                      </button>
                      <span className="text-sm font-extrabold text-neutral-900 px-3 min-w-[145px] text-center">
                        {calendarMonthDate.toLocaleDateString('en-US', { month: 'long', year: 'numeric' })}
                      </span>
                      <button
                        type="button"
                        onClick={() => {
                          setCalendarMonthDate(prev => new Date(prev.getFullYear(), prev.getMonth() + 1, 1));
                          setSelectedCalendarIsoDate(null);
                        }}
                        className="p-1.5 hover:bg-neutral-100 text-neutral-700 rounded-lg transition-colors cursor-pointer"
                        title="Next Month"
                      >
                        <ChevronRight className="w-4 h-4" />
                      </button>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        setCalendarMonthDate(new Date());
                        setSelectedCalendarIsoDate(getLocalIsoDateStr());
                      }}
                      className="px-3 py-1.5 text-xs font-bold text-neutral-700 bg-white hover:bg-neutral-100 border border-neutral-200 rounded-xl transition-colors cursor-pointer"
                    >
                      Today
                    </button>

                    {/* Past & Future Month Date Range Filter Picker */}
                    <CalendarDateRangePicker
                      value={calendarDateRange}
                      onChange={handleCalendarDateRangeChange}
                      placeholder="Filter Date Range"
                    />

                    {/* Quick-Jump Month Buttons for Months with Active Events */}
                    {monthsWithCalendarEvents.length > 0 && (
                      <div className="flex items-center gap-1.5 pl-1 overflow-x-auto">
                        <span className="text-[11px] font-semibold text-neutral-500 whitespace-nowrap">
                          {isDateRangeActive ? 'Months in Range:' : 'Active Months:'}
                        </span>
                        {monthsWithCalendarEvents.slice(0, 6).map(mInfo => {
                          const isCurrentViewed = mInfo.key === currentMonthPrefix;
                          return (
                            <button
                              key={mInfo.key}
                              type="button"
                              onClick={() => {
                                setCalendarMonthDate(new Date(mInfo.year, mInfo.month, 1));
                                setCalendarRangeDisplayMode('GRID');
                                setSelectedCalendarIsoDate(null);
                              }}
                              className={`px-2.5 py-1 rounded-lg text-xs font-bold transition-colors whitespace-nowrap cursor-pointer tabular-nums border ${
                                isCurrentViewed
                                  ? 'bg-neutral-900 text-white border-neutral-900'
                                  : 'bg-white text-neutral-700 border-neutral-200 hover:bg-neutral-100'
                              }`}
                            >
                              {mInfo.label} ({mInfo.total})
                            </button>
                          );
                        })}
                      </div>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center gap-2.5 text-xs">
                    {myTrucks.length > 1 && (
                      <label
                        className={`flex items-center gap-1.5 cursor-pointer border px-3 py-1.5 rounded-xl font-bold transition-colors ${
                          isViewingAllTrucks
                            ? 'bg-indigo-600 border-indigo-600 text-white shadow-2xs'
                            : 'bg-white border-neutral-200 text-neutral-700 hover:bg-neutral-50'
                        }`}
                      >
                        <input
                          type="checkbox"
                          checked={isViewingAllTrucks}
                          onChange={e => setShowAllTrucksSchedule(e.target.checked)}
                          className="rounded text-indigo-600 focus:ring-indigo-500 h-3.5 w-3.5"
                        />
                        <span>{myTrucks.length === 2 ? 'Show Both Trucks' : `Show All Trucks (${myTrucks.length})`}</span>
                      </label>
                    )}

                    <label className="flex items-center gap-1.5 cursor-pointer bg-white border border-neutral-200 px-3 py-1.5 rounded-xl font-semibold text-neutral-700 hover:bg-neutral-50 transition-colors">
                      <input
                        type="checkbox"
                        checked={includeManualLeadsOnCalendar}
                        onChange={e => setIncludeManualLeadsOnCalendar(e.target.checked)}
                        className="rounded text-amber-600 focus:ring-amber-500 h-3.5 w-3.5"
                      />
                      <span>Include Direct & QR Leads ({scopedManualLeads.filter(l => l.status !== 'LOST' && l.status !== 'ARCHIVED').length})</span>
                    </label>

                    <label
                      className={`flex items-center gap-1.5 cursor-pointer border px-3 py-1.5 rounded-xl font-semibold transition-colors ${
                        showBookedCaterings
                          ? 'bg-emerald-50/80 border-emerald-200 text-emerald-900 hover:bg-emerald-50'
                          : 'bg-white border-neutral-200 text-neutral-500 hover:bg-neutral-50'
                      }`}
                    >
                      <input
                        type="checkbox"
                        checked={showBookedCaterings}
                        onChange={e => setShowBookedCaterings(e.target.checked)}
                        className="rounded text-emerald-600 focus:ring-emerald-500 h-3.5 w-3.5"
                      />
                      <span>Booked Caterings ({bookedCateringsCount})</span>
                    </label>

                    <label
                      className={`flex items-center gap-1.5 cursor-pointer border px-3 py-1.5 rounded-xl font-semibold transition-colors ${
                        showPendingBidRfps
                          ? 'bg-amber-50/80 border-amber-200 text-amber-950 hover:bg-amber-50'
                          : 'bg-white border-neutral-200 text-neutral-500 hover:bg-neutral-50'
                      }`}
                    >
                      <input
                        type="checkbox"
                        checked={showPendingBidRfps}
                        onChange={e => setShowPendingBidRfps(e.target.checked)}
                        className="rounded text-amber-600 focus:ring-amber-500 h-3.5 w-3.5"
                      />
                      <span>Pending/Bid RFP ({pendingBidRfpsCount})</span>
                    </label>

                    <label className="flex items-center gap-1.5 cursor-pointer bg-white border border-neutral-200 px-3 py-1.5 rounded-xl font-semibold text-neutral-700 hover:bg-neutral-50 transition-colors">
                      <input
                        type="checkbox"
                        checked={showStreetShiftsOverlay}
                        onChange={e => setShowStreetShiftsOverlay(e.target.checked)}
                        className="rounded text-indigo-600 focus:ring-indigo-500 h-3.5 w-3.5"
                      />
                      <span>Booked Parking Spots ({filteredTruckSchedules.length})</span>
                    </label>

                    <div className="flex items-center gap-2 text-[11px] font-semibold text-neutral-600 bg-white border border-neutral-200 px-3 py-1.5 rounded-xl">
                      <span className="text-emerald-700 font-bold">■ Accepted</span>
                      <span aria-hidden="true">·</span>
                      <span className="text-amber-700 font-bold">■ Pending Bid/RFP</span>
                      <span aria-hidden="true">·</span>
                      <span className="text-indigo-700 font-bold">■ Booked Spot</span>
                    </div>
                  </div>
                </div>

                {/* Active Date Range Summary Strip & Grid/List View Toggle */}
                {isDateRangeActive && (
                  <div className="px-4 py-2.5 bg-indigo-50/80 border-b border-indigo-200/80 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 text-xs">
                    <div className="flex flex-wrap items-center gap-2 text-indigo-950">
                      <span className="font-black text-indigo-700 uppercase tracking-wider text-[10px] px-2 py-0.5 rounded-md bg-white border border-indigo-200">
                        Active Range
                      </span>
                      <span className="font-extrabold">{formatDateRangeLabel(calendarDateRange)}</span>
                      <span aria-hidden="true" className="text-indigo-300">·</span>
                      <span className="font-semibold text-indigo-800 tabular-nums">
                        {filteredCalendarEvents.length} {filteredCalendarEvents.length === 1 ? 'Catering Event/Lead' : 'Catering Events & Leads'}
                        {showStreetShiftsOverlay ? ` · ${filteredTruckSchedules.length} Booked ${filteredTruckSchedules.length === 1 ? 'Spot' : 'Spots'}` : ''}
                      </span>
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      <div className="inline-flex items-center bg-white border border-indigo-200 rounded-lg p-0.5">
                        <button
                          type="button"
                          onClick={() => setCalendarRangeDisplayMode('GRID')}
                          className={`px-2.5 py-1 rounded-md text-[11px] font-bold transition-colors cursor-pointer flex items-center gap-1 ${
                            calendarRangeDisplayMode === 'GRID'
                              ? 'bg-indigo-600 text-white'
                              : 'text-neutral-600 hover:text-neutral-900'
                          }`}
                        >
                          <LayoutGrid className="w-3 h-3" />
                          <span>Month Grid</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => setCalendarRangeDisplayMode('LIST')}
                          className={`px-2.5 py-1 rounded-md text-[11px] font-bold transition-colors cursor-pointer flex items-center gap-1 ${
                            calendarRangeDisplayMode === 'LIST'
                              ? 'bg-indigo-600 text-white'
                              : 'text-neutral-600 hover:text-neutral-900'
                          }`}
                        >
                          <List className="w-3 h-3" />
                          <span>Range Timeline ({filteredCalendarEvents.length + (showStreetShiftsOverlay ? filteredTruckSchedules.length : 0)})</span>
                        </button>
                      </div>

                      <button
                        type="button"
                        onClick={() => handleCalendarDateRangeChange(null)}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-white hover:bg-rose-50 text-indigo-700 hover:text-rose-700 border border-indigo-200 hover:border-rose-200 text-[11px] font-bold transition-colors cursor-pointer"
                      >
                        <X className="w-3 h-3" />
                        <span>Clear</span>
                      </button>
                    </div>
                  </div>
                )}

                {isDateRangeActive && calendarRangeDisplayMode === 'LIST' ? (
                  /* Chronological Multi-Month Date Range Timeline View */
                  <div className="p-4 space-y-3 rounded-b-2xl bg-white">
                    {filteredCalendarEvents.length === 0 && (!showStreetShiftsOverlay || filteredTruckSchedules.length === 0) ? (
                      <div className="py-10 text-center space-y-2">
                        <p className="text-sm font-bold text-neutral-700">
                          No bookings, parking spots, or leads found between {formatDateRangeLabel(calendarDateRange)}.
                        </p>
                        <p className="text-xs text-neutral-500">
                          Try expanding the date range, switching to Show Both Trucks, or clearing the range filter.
                        </p>
                      </div>
                    ) : (
                      (() => {
                        type TimelineEntry =
                          | { kind: 'EVENT'; isoDate: string; sortTime: number; ev: UnifiedCalendarCateringEvent }
                          | { kind: 'SHIFT'; isoDate: string; sortTime: number; shift: Schedule };
                        const combined: TimelineEntry[] = [
                          ...filteredCalendarEvents.map(ev => ({
                            kind: 'EVENT' as const,
                            isoDate: ev.isoDate,
                            sortTime: parseTimeToMins(ev.startTimeStr),
                            ev
                          })),
                          ...(showStreetShiftsOverlay
                            ? filteredTruckSchedules.map(shift => ({
                                kind: 'SHIFT' as const,
                                isoDate: shift.date || '',
                                sortTime: parseTimeToMins(shift.startTime),
                                shift
                              }))
                            : [])
                        ].sort((a, b) => (a.isoDate !== b.isoDate ? a.isoDate.localeCompare(b.isoDate) : a.sortTime - b.sortTime));

                        return (
                          <div className="divide-y divide-neutral-100 border border-neutral-200 rounded-xl overflow-hidden">
                            {combined.map((row) => {
                              if (row.kind === 'SHIFT') {
                                const { shift } = row;
                                const locObj = locationsMap[shift.locationId];
                                const locName = locObj?.name || shift.eventName || 'Booked Parking Spot';
                                const shiftTruckName = trucksById[shift.truckId]?.name;
                                const shiftTruckTheme = getTruckColorTheme(shift.truckId);
                                return (
                                  <div
                                    key={`range-shift-${shift.id}`}
                                    className="p-3.5 hover:bg-indigo-50/40 transition-colors flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                                  >
                                    <div className="flex items-start gap-3 min-w-0">
                                      <div className="px-2.5 py-1.5 rounded-lg bg-indigo-50 border border-indigo-200 text-center shrink-0 min-w-[82px]">
                                        <div className="text-[10px] font-black uppercase text-indigo-700">
                                          {new Date(shift.date + 'T12:00:00').toLocaleDateString('en-US', { month: 'short', year: '2-digit' })}
                                        </div>
                                        <div className="text-sm font-black text-indigo-950 tabular-nums">
                                          {new Date(shift.date + 'T12:00:00').getDate()}
                                        </div>
                                      </div>
                                      <div className="min-w-0">
                                        <div className="flex flex-wrap items-center gap-1.5">
                                          <span className="px-2 py-0.5 rounded text-[10px] font-black uppercase bg-indigo-100 text-indigo-800">
                                            Booked Spot
                                          </span>
                                          {isViewingAllTrucks && shiftTruckName && (
                                            <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-black border ${shiftTruckTheme.pill}`}>
                                              <span className={`w-1.5 h-1.5 rounded-full ${shiftTruckTheme.dot}`} />
                                              <span>{shiftTruckName}</span>
                                            </span>
                                          )}
                                          <span className="text-xs font-extrabold text-neutral-900 truncate">{locName}</span>
                                        </div>
                                        <div className="text-xs text-neutral-500 mt-1 flex flex-wrap items-center gap-2 tabular-nums">
                                          <span>{formatShortTime12h(shift.startTime)} – {formatShortTime12h(shift.endTime)}</span>
                                          <span aria-hidden="true">·</span>
                                          <span className="truncate">{locObj?.address || (shift as any).address || 'Scheduled Route Location'}</span>
                                        </div>
                                      </div>
                                    </div>

                                    <button
                                      type="button"
                                      onClick={() => {
                                        const [y, m] = (shift.date || '').split('-').map(Number);
                                        if (!isNaN(y) && !isNaN(m)) {
                                          setCalendarMonthDate(new Date(y, m - 1, 1));
                                        }
                                        setSelectedCalendarIsoDate(shift.date);
                                        setCalendarRangeDisplayMode('GRID');
                                      }}
                                      className="px-3 py-1.5 rounded-lg bg-neutral-100 hover:bg-indigo-600 text-neutral-700 hover:text-white text-xs font-bold transition-colors cursor-pointer whitespace-nowrap shrink-0"
                                    >
                                      View on Calendar
                                    </button>
                                  </div>
                                );
                              }

                              const { ev } = row;
                              const isAccepted = ev.commitmentState === 'ACCEPTED';
                              const evTruckTheme = getTruckColorTheme(ev.truckId);
                              return (
                                <div
                                  key={`range-ev-${ev.id}`}
                                  onClick={() => {
                                    if (ev.rawRfpItem) {
                                      setSelectedDetailItem(ev.rawRfpItem);
                                    } else if (ev.rawManualLead) {
                                      handleOpenDirectLeadPipeline(ev.source === 'QR_LEAD' ? 'QR_LEAD' : 'MANUAL_CRM');
                                    }
                                  }}
                                  className="p-3.5 hover:bg-neutral-50 transition-colors flex flex-col sm:flex-row sm:items-center justify-between gap-3 cursor-pointer"
                                >
                                  <div className="flex items-start gap-3 min-w-0">
                                    <div className={`px-2.5 py-1.5 rounded-lg border text-center shrink-0 min-w-[82px] ${
                                      isAccepted ? 'bg-emerald-50 border-emerald-200' : 'bg-amber-50 border-amber-200'
                                    }`}>
                                      <div className={`text-[10px] font-black uppercase ${isAccepted ? 'text-emerald-700' : 'text-amber-800'}`}>
                                        {new Date(ev.isoDate + 'T12:00:00').toLocaleDateString('en-US', { month: 'short', year: '2-digit' })}
                                      </div>
                                      <div className="text-sm font-black text-neutral-900 tabular-nums">
                                        {new Date(ev.isoDate + 'T12:00:00').getDate()}
                                      </div>
                                    </div>
                                    <div className="min-w-0">
                                      <div className="flex flex-wrap items-center gap-1.5">
                                        <span className={`px-2 py-0.5 rounded text-[10px] font-black uppercase ${
                                          isAccepted ? 'bg-emerald-100 text-emerald-900' : 'bg-amber-100 text-amber-950'
                                        }`}>
                                          {ev.badgeLabel}
                                        </span>
                                        {isViewingAllTrucks && ev.truckName && (
                                          <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-black border ${
                                            ev.truckId ? evTruckTheme.pill : 'bg-indigo-100 text-indigo-950 border-indigo-300'
                                          }`}>
                                            <span className={`w-1.5 h-1.5 rounded-full ${ev.truckId ? evTruckTheme.dot : 'bg-indigo-500'}`} />
                                            <span>{ev.truckName}</span>
                                          </span>
                                        )}
                                        <span className="text-xs font-extrabold text-neutral-900 truncate">{ev.title}</span>
                                      </div>
                                      <div className="text-xs text-neutral-500 mt-1 flex flex-wrap items-center gap-2 tabular-nums">
                                        <span>{ev.clientName}</span>
                                        <span aria-hidden="true">·</span>
                                        <span>{formatShortTime12h(ev.startTimeStr)} – {formatShortTime12h(ev.endTimeStr)}</span>
                                        <span aria-hidden="true">·</span>
                                        <span>{ev.headcount} Guests</span>
                                        <span aria-hidden="true">·</span>
                                        <span className="truncate">{ev.cityLabel}</span>
                                      </div>
                                    </div>
                                  </div>

                                  <div className="flex items-center gap-3 shrink-0">
                                    <span className="font-mono font-black text-sm text-neutral-900 tabular-nums">
                                      ${(ev.amount || 0).toLocaleString()}
                                    </span>
                                    <button
                                      type="button"
                                      onClick={(e) => {
                                        e.stopPropagation();
                                        const [y, m] = ev.isoDate.split('-').map(Number);
                                        if (!isNaN(y) && !isNaN(m)) {
                                          setCalendarMonthDate(new Date(y, m - 1, 1));
                                        }
                                        setSelectedCalendarIsoDate(ev.isoDate);
                                        setCalendarRangeDisplayMode('GRID');
                                      }}
                                      className="px-3 py-1.5 rounded-lg bg-neutral-100 hover:bg-neutral-900 text-neutral-700 hover:text-white text-xs font-bold transition-colors cursor-pointer whitespace-nowrap"
                                    >
                                      Calendar
                                    </button>
                                  </div>
                                </div>
                              );
                            })}
                          </div>
                        );
                      })()
                    )}
                  </div>
                ) : (
                  <>
                {/* Days of Week Header */}
                <div className="grid grid-cols-7 border-b border-neutral-200 bg-neutral-100/80 text-center font-bold text-xs text-neutral-600 uppercase tracking-wider py-2.5">
                  <div>Sun</div>
                  <div>Mon</div>
                  <div>Tue</div>
                  <div>Wed</div>
                  <div>Thu</div>
                  <div>Fri</div>
                  <div>Sat</div>
                </div>

                {/* Monthly Grid Cells */}
                <div className="grid grid-cols-7 auto-rows-fr divide-x divide-y divide-neutral-200 bg-neutral-200 rounded-b-2xl">
                  {cateringCalendarMatrix.map((dayItem, idx) => {
                    const isOutsideDateRange = Boolean(
                      isDateRangeActive &&
                      (dayItem.isoDate < calendarDateRange!.startDate || dayItem.isoDate > calendarDateRange!.endDate)
                    );
                    const dayEvents = filteredCalendarEvents.filter(ev => ev.isoDate === dayItem.isoDate);
                    const dayAllUnfiltered = allCalendarCateringEvents.filter(ev => ev.isoDate === dayItem.isoDate);
                    const dayAcceptedCount = dayEvents.filter(ev => ev.commitmentState === 'ACCEPTED').length;
                    const dayPendingCount = dayEvents.filter(ev => ev.commitmentState === 'PENDING').length;
                    const dayTotalGuests = dayEvents.reduce((sum, ev) => sum + (ev.headcount || 0), 0);
                    const dayShifts = showStreetShiftsOverlay
                      ? filteredTruckSchedules.filter(s => s.date === dayItem.isoDate)
                      : [];
                    const isSelectedDay = selectedCalendarIsoDate === dayItem.isoDate;
                    const hasDayConflict = dayEvents.some(ev => checkUnifiedEventConflict(ev, dayAllUnfiltered).hasConflict);
                    const hasHoveredChild =
                      dayEvents.some(ev => ev.id === hoveredCalendarEventId) ||
                      dayShifts.some(s => `shift-${s.id}` === hoveredCalendarEventId);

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

                    const isEmptyDay = dayEvents.length === 0 && dayShifts.length === 0;

                    return (
                      <div
                        key={`${dayItem.isoDate}-${idx}`}
                        onClick={() => {
                          if (isEmptyDay) {
                            setSelectedCalendarIsoDate(dayItem.isoDate);
                            setQuickAddTarget({ isoDate: dayItem.isoDate, mode: 'PARKING' });
                          } else {
                            setSelectedCalendarIsoDate(dayItem.isoDate === selectedCalendarIsoDate ? null : dayItem.isoDate);
                          }
                        }}
                        className={`group min-h-[155px] p-2 flex flex-col justify-between transition-colors cursor-pointer relative ${
                          hasHoveredChild ? 'z-40' : 'z-0'
                        } ${
                          isOutsideDateRange
                            ? 'bg-neutral-100/80 text-neutral-400 opacity-45 hover:opacity-70'
                            : !dayItem.isCurrentMonth
                            ? 'bg-neutral-50/70 text-neutral-400 hover:bg-indigo-50/30'
                            : isSelectedDay
                            ? 'bg-indigo-50/50 ring-2 ring-inset ring-indigo-600'
                            : dayItem.isToday
                            ? 'bg-amber-50/40 ring-1 ring-inset ring-amber-400'
                            : isEmptyDay
                            ? 'bg-white hover:bg-indigo-50/35'
                            : 'bg-white hover:bg-neutral-50/60'
                        }`}
                      >
                        <div className="flex flex-col flex-1">
                          {/* Day Cell Top Bar: Number + Commitment Load Summary + Quick Add Trigger */}
                          <div className="flex items-center justify-between gap-1 mb-1.5">
                            <span
                              className={`text-xs font-extrabold rounded-full w-6 h-6 flex items-center justify-center tabular-nums shrink-0 ${
                                dayItem.isToday
                                  ? 'bg-amber-500 text-neutral-950'
                                  : isSelectedDay
                                  ? 'bg-indigo-600 text-white'
                                  : dayItem.isCurrentMonth
                                  ? 'text-neutral-800'
                                  : 'text-neutral-400'
                              }`}
                            >
                              {dayItem.dayNumber}
                            </span>

                            <div className="flex items-center gap-1 min-w-0">
                              {dayEvents.length > 0 && (
                                <div className="flex items-center gap-1 text-[10px] font-bold tabular-nums truncate">
                                  {dayAcceptedCount > 0 && (
                                    <span className="px-1.5 py-0.5 rounded bg-emerald-100 text-emerald-900 border border-emerald-300" title={`${dayAcceptedCount} Accepted Commitment(s)`}>
                                      {dayAcceptedCount} Won
                                    </span>
                                  )}
                                  {dayPendingCount > 0 && (
                                    <span className="px-1.5 py-0.5 rounded bg-amber-100 text-amber-950 border border-amber-300" title={`${dayPendingCount} Pending Catering Event(s)`}>
                                      {dayPendingCount} Pend
                                    </span>
                                  )}
                                </div>
                              )}
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  setSelectedCalendarIsoDate(dayItem.isoDate);
                                  setQuickAddTarget({ isoDate: dayItem.isoDate, mode: 'PARKING' });
                                }}
                                title={`Quick add parking booking or lead on ${dayItem.isoDate}`}
                                aria-label={`Quick add on ${dayItem.isoDate}`}
                                className="w-5 h-5 rounded-md flex items-center justify-center text-indigo-600 bg-indigo-50 hover:bg-indigo-600 hover:text-white border border-indigo-200/80 opacity-0 group-hover:opacity-100 focus:opacity-100 transition-all cursor-pointer shrink-0"
                              >
                                <Plus className="w-3 h-3" />
                              </button>
                            </div>
                          </div>

                          {/* Empty Date Cell Quick Add Prompt */}
                          {isEmptyDay && (
                            <div className="flex-1 flex flex-col items-center justify-center py-4 opacity-0 group-hover:opacity-100 transition-opacity pointer-events-none">
                              <div className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-indigo-50 border border-indigo-200 text-indigo-700 text-[11px] font-bold">
                                <Plus className="w-3 h-3" />
                                <span>Quick Add</span>
                              </div>
                              <span className="text-[10px] text-neutral-400 font-medium mt-1">
                                Parking or Lead
                              </span>
                            </div>
                          )}

                          {/* Daily Commitment Load Mini-Bar */}
                          {(dayEvents.length > 0 || dayShifts.length > 0) && (
                            <div className="mb-1.5 space-y-1">
                              <div className="w-full h-1 bg-neutral-100 rounded-full overflow-hidden flex">
                                {dayAcceptedCount > 0 && (
                                  <div
                                    className="h-full bg-emerald-600"
                                    style={{ width: `${Math.min(100, (dayAcceptedCount / Math.max(1, dayEvents.length)) * 100)}%` }}
                                  />
                                )}
                                {dayPendingCount > 0 && (
                                  <div
                                    className="h-full bg-amber-400"
                                    style={{ width: `${Math.min(100, (dayPendingCount / Math.max(1, dayEvents.length)) * 100)}%` }}
                                  />
                                )}
                              </div>
                              {dayTotalGuests > 0 && (
                                <div className="flex items-center justify-between text-[9px] font-semibold text-neutral-500 tabular-nums">
                                  <span>Load: {dayTotalGuests} guests</span>
                                  {hasDayConflict && (
                                    <span className="text-rose-700 font-bold flex items-center gap-0.5">
                                      <AlertTriangle className="w-2.5 h-2.5 text-rose-600" />
                                      Conflict
                                    </span>
                                  )}
                                </div>
                              )}
                            </div>
                          )}

                          <div className="space-y-1.5 flex-1">
                            {/* Existing Booked Street Shifts (with Interactive Hover Tooltip) */}
                            {dayShifts.map(shift => {
                              const shiftHoverId = `shift-${shift.id}`;
                              const isShiftHovered = hoveredCalendarEventId === shiftHoverId;
                              const locObj = locationsMap[shift.locationId];
                              const locName = locObj?.name || shift.eventName || 'Street Shift';
                              const locAddress = locObj?.address || (shift as any).address || shift.notes || 'Scheduled Route Location';
                              const shiftTruckName = trucksById[shift.truckId]?.name;
                              const shiftTruckTheme = getTruckColorTheme(shift.truckId);

                              return (
                                <div
                                  key={shiftHoverId}
                                  onMouseEnter={() => handleCalendarEventMouseEnter(shiftHoverId)}
                                  onMouseLeave={handleCalendarEventMouseLeave}
                                  className="relative"
                                >
                                  <div className="p-1.5 rounded-lg bg-indigo-50/80 hover:bg-indigo-100/80 border border-indigo-200 text-[10px] text-indigo-950 transition-colors">
                                    {isViewingAllTrucks && shiftTruckName && (
                                      <div className="mb-0.5 flex items-center gap-1">
                                        <span className={`inline-flex items-center gap-1 px-1.5 py-0.2 rounded text-[9px] font-black border truncate max-w-full ${shiftTruckTheme.pill}`}>
                                          <span className={`w-1.5 h-1.5 rounded-full shrink-0 ${shiftTruckTheme.dot}`} />
                                          <span className="truncate">{shiftTruckName}</span>
                                        </span>
                                      </div>
                                    )}
                                    <div className="font-bold truncate flex items-center gap-1">
                                      <MapPin className="w-2.5 h-2.5 text-indigo-600 shrink-0" />
                                      <span className="truncate">{locName}</span>
                                    </div>
                                    <div className="text-[9px] text-indigo-700 font-medium tabular-nums">
                                      {formatShortTime12h(shift.startTime)} – {formatShortTime12h(shift.endTime)} · Shift
                                    </div>
                                  </div>

                                  {isShiftHovered && (
                                    <div
                                      onMouseEnter={() => handleCalendarEventMouseEnter(shiftHoverId)}
                                      onMouseLeave={handleCalendarEventMouseLeave}
                                      onClick={(e) => e.stopPropagation()}
                                      className={`absolute ${tooltipVerticalClass} ${tooltipHorizontalClass} w-72 bg-neutral-900 text-white rounded-xl p-3.5 shadow-xl border border-neutral-700 z-50 text-left cursor-default animate-in fade-in duration-150`}
                                    >
                                      <div className="flex items-center justify-between gap-2 mb-2">
                                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-black uppercase bg-indigo-500/20 text-indigo-300 border border-indigo-400/30">
                                          <span className="w-1.5 h-1.5 rounded-full bg-indigo-400" />
                                          {(shift.status || 'Confirmed').toUpperCase()} SHIFT
                                        </span>
                                        <span className="text-[10px] font-mono text-neutral-400 tabular-nums">
                                          {dayItem.isoDate}
                                        </span>
                                      </div>
                                      {shiftTruckName && (
                                        <div className="mb-1.5">
                                          <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-extrabold border ${shiftTruckTheme.darkPill}`}>
                                            <Truck className="w-3 h-3 shrink-0" />
                                            <span>{shiftTruckName}</span>
                                          </span>
                                        </div>
                                      )}
                                      <p className="text-xs font-extrabold text-white leading-snug">{locName}</p>
                                      <div className="mt-2 space-y-1.5 text-[11px] text-neutral-300">
                                        <div className="flex items-start gap-1.5">
                                          <MapPin className="w-3.5 h-3.5 text-indigo-400 shrink-0 mt-0.5" />
                                          <span className="leading-tight">{locAddress}</span>
                                        </div>
                                        <div className="flex items-center gap-1.5 tabular-nums">
                                          <Clock className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                                          <span>{formatShortTime12h(shift.startTime)} – {formatShortTime12h(shift.endTime)}</span>
                                        </div>
                                      </div>

                                      <div className="mt-3 pt-2.5 border-t border-neutral-800 flex items-center justify-between gap-2">
                                        <button
                                          type="button"
                                          onClick={(e) => {
                                            e.stopPropagation();
                                            setHoveredCalendarEventId(null);
                                            setSelectedCalendarIsoDate(dayItem.isoDate);
                                          }}
                                          className="px-2.5 py-1.5 rounded-lg bg-neutral-800 hover:bg-neutral-700 text-neutral-200 text-[10px] font-bold transition-colors cursor-pointer whitespace-nowrap"
                                        >
                                          Inspect Day
                                        </button>
                                        <div className="flex items-center gap-1.5">
                                          {onNavigateToBriefing && (
                                            <button
                                              type="button"
                                              onClick={(e) => {
                                                e.stopPropagation();
                                                setHoveredCalendarEventId(null);
                                                onNavigateToBriefing(shift.locationId, shift.id);
                                              }}
                                              className="px-2.5 py-1.5 rounded-lg bg-neutral-800 hover:bg-neutral-700 text-white text-[10px] font-bold transition-colors cursor-pointer whitespace-nowrap"
                                            >
                                              Briefing
                                            </button>
                                          )}
                                          {onNavigateToBookSpots && (
                                            <button
                                              type="button"
                                              onClick={(e) => {
                                                e.stopPropagation();
                                                setHoveredCalendarEventId(null);
                                                onNavigateToBookSpots();
                                              }}
                                              className="px-2.5 py-1.5 rounded-lg bg-indigo-500 hover:bg-indigo-400 text-white text-[10px] font-black transition-colors cursor-pointer whitespace-nowrap"
                                            >
                                              Spot Booker
                                            </button>
                                          )}
                                        </div>
                                      </div>
                                    </div>
                                  )}
                                </div>
                              );
                            })}

                            {/* Unified Pending & Accepted Catering Events (with Interactive Hover Tooltip) */}
                            {dayEvents.map((ev) => {
                              const isAccepted = ev.commitmentState === 'ACCEPTED';
                              const conflictInfo = checkUnifiedEventConflict(ev, dayAllUnfiltered);
                              const isHovered = hoveredCalendarEventId === ev.id;
                              const evTruckTheme = getTruckColorTheme(ev.truckId);
                              const sourceLabel =
                                ev.source === 'MARKETPLACE_RFP'
                                  ? 'Marketplace RFP'
                                  : ev.source === 'QR_LEAD'
                                  ? 'Private QR Lead'
                                  : 'Direct CRM Lead';

                              return (
                                <div
                                  key={ev.id}
                                  onMouseEnter={() => handleCalendarEventMouseEnter(ev.id)}
                                  onMouseLeave={handleCalendarEventMouseLeave}
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    if (ev.rawRfpItem) {
                                      setSelectedDetailItem(ev.rawRfpItem);
                                    } else if (ev.rawManualLead) {
                                      handleOpenDirectLeadPipeline(ev.source === 'QR_LEAD' ? 'QR_LEAD' : 'MANUAL_CRM');
                                    }
                                  }}
                                  className={`relative p-1.5 rounded-lg border text-[11px] cursor-pointer transition-all hover:shadow-xs ${
                                    conflictInfo.hasConflict
                                      ? 'bg-rose-50/90 border-rose-300 text-neutral-900'
                                      : isAccepted
                                      ? 'bg-emerald-50/90 border-emerald-300 text-neutral-900 hover:border-emerald-400'
                                      : ev.category === 'PUBLIC_EVENT'
                                      ? 'bg-purple-50/80 border-purple-200 text-neutral-900 hover:border-purple-300'
                                      : 'bg-amber-50/70 border-amber-300 text-neutral-900 hover:border-amber-400'
                                  }`}
                                >
                                  {isViewingAllTrucks && ev.truckName && (
                                    <div className="mb-1 flex items-center gap-1">
                                      <span
                                        className={`inline-flex items-center gap-1 px-1.5 py-0.2 rounded text-[9px] font-black border truncate max-w-full ${
                                          ev.truckId ? evTruckTheme.pill : 'bg-indigo-100 text-indigo-950 border-indigo-300'
                                        }`}
                                      >
                                        <span className={`w-1.5 h-1.5 rounded-full shrink-0 ${ev.truckId ? evTruckTheme.dot : 'bg-indigo-500'}`} />
                                        <span className="truncate">{ev.truckName}</span>
                                      </span>
                                    </div>
                                  )}
                                  <div className="flex items-center justify-between gap-1">
                                    <span className="font-bold truncate flex items-center gap-1">
                                      {isAccepted ? (
                                        <CheckCircle2 className="w-3 h-3 text-emerald-600 shrink-0" />
                                      ) : (
                                        <Clock className="w-3 h-3 text-amber-600 shrink-0" />
                                      )}
                                      <span className="truncate">{ev.title}</span>
                                    </span>
                                    <span className={`text-[9px] font-black px-1 rounded uppercase shrink-0 ${
                                      ev.hasCancellationRequest
                                        ? 'bg-rose-200 text-rose-950'
                                        : isAccepted
                                        ? 'bg-emerald-200 text-emerald-950'
                                        : ev.category === 'PUBLIC_EVENT'
                                        ? 'bg-purple-200 text-purple-950'
                                        : 'bg-amber-200 text-amber-950'
                                    }`}>
                                      {ev.badgeLabel}
                                    </span>
                                  </div>

                                  <div className="flex items-center justify-between text-[10px] text-neutral-600 mt-0.5 tabular-nums">
                                    <span>{formatShortTime12h(ev.startTimeStr)} · {ev.headcount}p</span>
                                    <span className={`font-bold ${isAccepted ? 'text-emerald-700' : 'text-amber-900'}`}>
                                      ${(ev.amount || 0).toLocaleString()}
                                    </span>
                                  </div>

                                  {conflictInfo.hasConflict && (
                                    <div className="mt-1 px-1.5 py-0.5 rounded bg-rose-100 border border-rose-300 text-rose-800 text-[9px] font-bold flex items-center gap-1">
                                      <AlertTriangle className="w-2.5 h-2.5 text-rose-600 shrink-0" />
                                      <span className="truncate">Schedule Overlap</span>
                                    </div>
                                  )}

                                  <div className="mt-1 pt-1 border-t border-neutral-200/60 flex items-center justify-between">
                                    <span className="text-[9px] text-neutral-500 truncate">{ev.cityLabel}</span>
                                    <button
                                      type="button"
                                      onClick={(e) => {
                                        e.stopPropagation();
                                        if (ev.rawRfpItem) {
                                          if (ev.rawRfpItem.request.status === 'cancellation_pending') {
                                            setCancellationReviewTarget({ request: ev.rawRfpItem.request, bid: ev.rawRfpItem.existingBid });
                                          } else {
                                            openBidEditor(ev.rawRfpItem.request, ev.rawRfpItem.existingBid, ev.truckId);
                                          }
                                        } else if (ev.rawManualLead) {
                                          handleOpenDirectLeadPipeline(ev.source === 'QR_LEAD' ? 'QR_LEAD' : 'MANUAL_CRM');
                                        }
                                      }}
                                      className={`text-[10px] font-extrabold flex items-center gap-0.5 cursor-pointer ${
                                        isAccepted ? 'text-emerald-800 hover:text-emerald-950' : 'text-amber-800 hover:text-amber-950'
                                      }`}
                                    >
                                      <span>
                                        {ev.rawRfpItem
                                          ? isAccepted
                                            ? 'Contract'
                                            : ev.rawRfpItem.computedState === 'SUBMITTED'
                                            ? 'Edit Bid'
                                            : ev.rawRfpItem.computedState === 'DRAFT'
                                            ? 'Resume'
                                            : 'Bid Now'
                                          : 'Manage'}
                                      </span>
                                      <ChevronRight className="w-3 h-3" />
                                    </button>
                                  </div>

                                  {/* Interactive Hover Tooltip with Event Details, Location & Status */}
                                  {isHovered && (
                                    <div
                                      role="tooltip"
                                      onMouseEnter={() => handleCalendarEventMouseEnter(ev.id)}
                                      onMouseLeave={handleCalendarEventMouseLeave}
                                      onClick={(e) => e.stopPropagation()}
                                      className={`absolute ${tooltipVerticalClass} ${tooltipHorizontalClass} w-80 bg-neutral-900 text-white rounded-2xl p-4 shadow-2xl border border-neutral-700 z-50 text-left cursor-default animate-in fade-in zoom-in-95 duration-150`}
                                    >
                                      {/* Tooltip Header: Status & Source */}
                                      <div className="flex items-center justify-between gap-2 pb-2.5 border-b border-neutral-800">
                                        <span
                                          className={`inline-flex items-center gap-1.5 px-2 py-0.5 rounded-md text-[10px] font-black uppercase tracking-wide ${
                                            ev.hasCancellationRequest
                                              ? 'bg-rose-500/20 text-rose-300 border border-rose-400/40'
                                              : isAccepted
                                              ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-400/40'
                                              : 'bg-amber-500/20 text-amber-300 border border-amber-400/40'
                                          }`}
                                        >
                                          <span
                                            className={`w-1.5 h-1.5 rounded-full ${
                                              ev.hasCancellationRequest
                                                ? 'bg-rose-400 animate-pulse'
                                                : isAccepted
                                                ? 'bg-emerald-400'
                                                : 'bg-amber-400'
                                            }`}
                                          />
                                          {ev.subStatusLabel}
                                        </span>

                                        <span className="text-[10px] font-bold px-2 py-0.5 rounded bg-neutral-800 text-neutral-300 border border-neutral-700 shrink-0">
                                          {sourceLabel}
                                        </span>
                                      </div>

                                      {/* Event Title & Client */}
                                      <div className="mt-2.5">
                                        {ev.truckName && (
                                          <div className="mb-1.5">
                                            <span
                                              className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-extrabold border ${
                                                ev.truckId ? evTruckTheme.darkPill : 'bg-indigo-500/20 text-indigo-300 border-indigo-400/40'
                                              }`}
                                            >
                                              <Truck className="w-3 h-3 shrink-0" />
                                              <span>{ev.truckName}</span>
                                            </span>
                                          </div>
                                        )}
                                        <div className="flex items-start justify-between gap-2">
                                          <h5 className="text-xs font-extrabold text-white leading-snug">
                                            {ev.title}
                                          </h5>
                                          <span className="text-[9px] font-bold uppercase px-1.5 py-0.5 rounded bg-neutral-800 text-amber-300 shrink-0">
                                            {ev.category === 'PUBLIC_EVENT' ? 'Public' : 'Private'}
                                          </span>
                                        </div>
                                        <p className="text-[11px] text-neutral-300 mt-0.5">
                                          Host: <strong className="text-white">{ev.clientName}</strong>
                                          {ev.clientContact ? ` · ${ev.clientContact}` : ''}
                                        </p>
                                      </div>

                                      {/* Location, Time Window, Headcount & Financials */}
                                      <div className="mt-3 space-y-1.5 bg-neutral-950/70 rounded-xl p-2.5 border border-neutral-800 text-[11px] tabular-nums">
                                        <div className="flex items-start gap-2 text-neutral-200">
                                          <MapPin className="w-3.5 h-3.5 text-rose-400 shrink-0 mt-0.5" />
                                          <div>
                                            <span className="font-semibold text-white block leading-tight">{ev.fullAddress}</span>
                                            <span className="text-[10px] text-neutral-400">{ev.cityLabel}</span>
                                          </div>
                                        </div>

                                        <div className="flex items-center gap-2 text-neutral-200">
                                          <Clock className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                                          <span>
                                            {formatEventDate(ev.isoDate)} · {formatShortTime12h(ev.startTimeStr)} – {formatShortTime12h(ev.endTimeStr)}
                                          </span>
                                        </div>

                                        <div className="flex items-center justify-between pt-1.5 border-t border-neutral-800/80">
                                          <span className="flex items-center gap-1.5 text-neutral-200 font-semibold">
                                            <Users className="w-3.5 h-3.5 text-indigo-400 shrink-0" />
                                            {ev.headcount} Guests
                                          </span>
                                          <span className="font-mono font-black text-emerald-400 text-xs">
                                            ${(ev.amount || 0).toLocaleString()}
                                            {ev.perPersonRate ? (
                                              <span className="text-[10px] font-normal text-neutral-400 ml-1">
                                                (${ev.perPersonRate}/p)
                                              </span>
                                            ) : null}
                                          </span>
                                        </div>

                                        {(ev.packageTierName || ev.dietarySummary) && (
                                          <div className="pt-1.5 border-t border-neutral-800/80 space-y-0.5 text-[10px] text-neutral-400">
                                            {ev.packageTierName && (
                                              <div>
                                                Package: <span className="text-neutral-200 font-semibold">{ev.packageTierName}</span>
                                              </div>
                                            )}
                                            {ev.dietarySummary && (
                                              <div className="truncate">
                                                Notes: <span className="text-neutral-300">{ev.dietarySummary}</span>
                                              </div>
                                            )}
                                          </div>
                                        )}
                                      </div>

                                      {/* Conflict Warning inside Tooltip */}
                                      {conflictInfo.hasConflict && (
                                        <div className="mt-2.5 p-2 rounded-lg bg-rose-950/80 border border-rose-700/70 text-rose-200 text-[10px] font-semibold flex items-start gap-1.5">
                                          <AlertTriangle className="w-3.5 h-3.5 text-rose-400 shrink-0 mt-0.5" />
                                          <span>{conflictInfo.summary}</span>
                                        </div>
                                      )}

                                      {/* Interactive Quick Actions inside Tooltip */}
                                      <div className="mt-3 pt-2.5 border-t border-neutral-800 flex items-center justify-between gap-2">
                                        <button
                                          type="button"
                                          onClick={(e) => {
                                            e.stopPropagation();
                                            setHoveredCalendarEventId(null);
                                            setSelectedCalendarIsoDate(ev.isoDate);
                                          }}
                                          className="px-2.5 py-1.5 rounded-lg bg-neutral-800 hover:bg-neutral-700 text-neutral-200 text-[10px] font-bold transition-colors cursor-pointer"
                                        >
                                          Inspect Day
                                        </button>

                                        <div className="flex items-center gap-1.5">
                                          {ev.rawRfpItem ? (
                                            <>
                                              <button
                                                type="button"
                                                onClick={(e) => {
                                                  e.stopPropagation();
                                                  setHoveredCalendarEventId(null);
                                                  setSelectedDetailItem(ev.rawRfpItem!);
                                                }}
                                                className="px-2.5 py-1.5 rounded-lg bg-neutral-800 hover:bg-neutral-700 text-white text-[10px] font-bold transition-colors cursor-pointer"
                                              >
                                                Full Details
                                              </button>
                                              {isAccepted && (
                                                <button
                                                  type="button"
                                                  disabled={loadingInvoice && loadingInvoiceId === ev.rawRfpItem!.request.id}
                                                  onClick={(e) => {
                                                    e.stopPropagation();
                                                    setHoveredCalendarEventId(null);
                                                    handleViewInvoice(ev.rawRfpItem!.request.id);
                                                  }}
                                                  className="px-2.5 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-500 disabled:opacity-75 disabled:cursor-wait text-white text-[10px] font-bold transition-colors cursor-pointer inline-flex items-center gap-1"
                                                >
                                                  {loadingInvoice && loadingInvoiceId === ev.rawRfpItem!.request.id && (
                                                    <RefreshCw className="w-3 h-3 animate-spin" />
                                                  )}
                                                  <span>{loadingInvoice && loadingInvoiceId === ev.rawRfpItem!.request.id ? 'Processing...' : 'Invoice'}</span>
                                                </button>
                                              )}
                                              <button
                                                type="button"
                                                onClick={(e) => {
                                                  e.stopPropagation();
                                                  setHoveredCalendarEventId(null);
                                                  if (ev.rawRfpItem!.request.status === 'cancellation_pending') {
                                                    setCancellationReviewTarget({
                                                      request: ev.rawRfpItem!.request,
                                                      bid: ev.rawRfpItem!.existingBid,
                                                    });
                                                  } else {
                                                    openBidEditor(ev.rawRfpItem!.request, ev.rawRfpItem!.existingBid, ev.truckId);
                                                  }
                                                }}
                                                className={`px-2.5 py-1.5 rounded-lg text-[10px] font-black transition-colors cursor-pointer ${
                                                  isAccepted
                                                    ? 'bg-emerald-500 hover:bg-emerald-400 text-neutral-950'
                                                    : 'bg-amber-400 hover:bg-amber-300 text-neutral-950'
                                                }`}
                                              >
                                                {isAccepted ? 'Contract' : ev.rawRfpItem.existingBid ? 'Edit Bid' : 'Bid Now'}
                                              </button>
                                            </>
                                          ) : (
                                            <>
                                              {ev.rawManualLead?.quote && (
                                                <button
                                                  type="button"
                                                  disabled={loadingInvoice && loadingInvoiceId === ev.rawManualLead!.quote.id}
                                                  onClick={(e) => {
                                                    e.stopPropagation();
                                                    setHoveredCalendarEventId(null);
                                                    handleViewManualQuoteInvoice(ev.rawManualLead!.lead, ev.rawManualLead!.quote!);
                                                  }}
                                                  className="px-2.5 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-500 disabled:opacity-75 disabled:cursor-wait text-white text-[10px] font-bold transition-colors cursor-pointer inline-flex items-center gap-1"
                                                >
                                                  {loadingInvoice && loadingInvoiceId === ev.rawManualLead!.quote.id && (
                                                    <RefreshCw className="w-3 h-3 animate-spin" />
                                                  )}
                                                  <span>
                                                    {loadingInvoice && loadingInvoiceId === ev.rawManualLead!.quote.id
                                                      ? 'Processing...'
                                                      : isAccepted
                                                      ? 'Invoice'
                                                      : 'Estimate'}
                                                  </span>
                                                </button>
                                              )}
                                              <button
                                                type="button"
                                                onClick={(e) => {
                                                  e.stopPropagation();
                                                  setHoveredCalendarEventId(null);
                                                  handleOpenDirectLeadPipeline(ev.source === 'QR_LEAD' ? 'QR_LEAD' : 'MANUAL_CRM');
                                                }}
                                                className="px-2.5 py-1.5 rounded-lg bg-amber-400 hover:bg-amber-300 text-neutral-950 text-[10px] font-black transition-colors cursor-pointer"
                                              >
                                                Open in Pipeline
                                              </button>
                                            </>
                                          )}
                                        </div>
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
                  </>
                )}
              </div>

              {/* Selected Day Commitment Load & Service Timeline Inspector */}
              {selectedCalendarIsoDate && (() => {
                const selectedDayEvents = filteredCalendarEvents.filter(e => e.isoDate === selectedCalendarIsoDate);
                const selectedDayShifts = showStreetShiftsOverlay
                  ? filteredTruckSchedules.filter(s => s.date === selectedCalendarIsoDate)
                  : [];
                const selectedDayAccepted = selectedDayEvents.filter(e => e.commitmentState === 'ACCEPTED');
                const selectedDayPending = selectedDayEvents.filter(e => e.commitmentState === 'PENDING');
                const selectedDayGuests = selectedDayEvents.reduce((s, e) => s + (e.headcount || 0), 0);
                const selectedDayValue = selectedDayEvents.reduce((s, e) => s + (e.amount || 0), 0);
                const formattedSelectedDate = new Date(selectedCalendarIsoDate + 'T12:00:00').toLocaleDateString('en-US', {
                  weekday: 'long',
                  month: 'long',
                  day: 'numeric',
                  year: 'numeric',
                });

                return (
                  <div className="bg-white border border-neutral-200 rounded-2xl p-5 shadow-xs space-y-4">
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-neutral-100">
                      <div>
                        <div className="flex items-center gap-2 text-xs font-bold text-indigo-700">
                          <Calendar className="w-4 h-4 text-indigo-600" />
                          <span>Daily Schedule &amp; Commitment Breakdown</span>
                        </div>
                        <h4 className="text-base font-black text-neutral-900 mt-0.5">{formattedSelectedDate}</h4>
                      </div>

                      <div className="flex flex-wrap items-center gap-2.5 text-xs tabular-nums">
                        <span className="font-bold text-emerald-800">{selectedDayAccepted.length} Accepted</span>
                        <span aria-hidden="true" className="text-neutral-300">·</span>
                        <span className="font-bold text-amber-800">{selectedDayPending.length} Pending</span>
                        <span aria-hidden="true" className="text-neutral-300">·</span>
                        <span className="font-bold text-indigo-800">
                          {selectedDayShifts.length} {selectedDayShifts.length === 1 ? 'Parking Spot' : 'Parking Spots'}
                        </span>
                        <span aria-hidden="true" className="text-neutral-300">·</span>
                        <span className="font-mono font-bold text-neutral-800">
                          {selectedDayGuests} Guests · ${selectedDayValue.toLocaleString()}
                        </span>
                        <button
                          type="button"
                          onClick={() => setQuickAddTarget({ isoDate: selectedCalendarIsoDate, mode: 'PARKING' })}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold transition-colors cursor-pointer whitespace-nowrap"
                        >
                          <Plus className="w-3.5 h-3.5" />
                          <span>Quick Add</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => setSelectedCalendarIsoDate(null)}
                          className="p-1.5 text-neutral-400 hover:text-neutral-700 rounded-lg cursor-pointer"
                          title="Close daily breakdown"
                        >
                          <X className="w-4 h-4" />
                        </button>
                      </div>
                    </div>

                    {selectedDayEvents.length === 0 && selectedDayShifts.length === 0 ? (
                      <div className="py-6 text-center space-y-3">
                        <p className="text-xs text-neutral-500">
                          No catering events, direct/QR leads, or booked parking spots are scheduled on this date.
                        </p>
                        <div className="flex flex-wrap items-center justify-center gap-2">
                          <button
                            type="button"
                            onClick={() => setQuickAddTarget({ isoDate: selectedCalendarIsoDate, mode: 'PARKING' })}
                            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-bold bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl transition-colors cursor-pointer whitespace-nowrap"
                          >
                            <MapPin className="w-3.5 h-3.5" />
                            <span>Add Parking Booking</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => setQuickAddTarget({ isoDate: selectedCalendarIsoDate, mode: 'LEAD' })}
                            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-extrabold bg-amber-500 hover:bg-amber-400 text-neutral-950 rounded-xl transition-colors cursor-pointer whitespace-nowrap"
                          >
                            <Zap className="w-3.5 h-3.5" />
                            <span>Log Catering Lead</span>
                          </button>
                          {onNavigateToBookSpots && (
                            <button
                              type="button"
                              onClick={onNavigateToBookSpots}
                              className="px-3.5 py-2 text-xs font-bold bg-neutral-100 hover:bg-neutral-200 text-neutral-800 rounded-xl border border-neutral-200 transition-colors cursor-pointer whitespace-nowrap"
                            >
                              Open Spot Booker
                            </button>
                          )}
                        </div>
                      </div>
                    ) : (
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                        {/* Booked Parking Spots / Street Shifts for Selected Day */}
                        {selectedDayShifts.map(shift => {
                          const locObj = locationsMap[shift.locationId];
                          const locName = locObj?.name || shift.eventName || 'Booked Parking Spot';
                          const locAddress = locObj?.address || (shift as any).address || shift.notes || 'Scheduled Route Location';
                          const spotNum = (shift as any).spotNumber || (shift as any).stallNumber;
                          const shiftTruckName = trucksById[shift.truckId]?.name;
                          const shiftTruckTheme = getTruckColorTheme(shift.truckId);
                          return (
                            <div
                              key={`inspector-shift-${shift.id}`}
                              className="p-4 rounded-xl border bg-indigo-50/40 border-indigo-200 flex flex-col justify-between gap-3"
                            >
                              <div className="space-y-1.5">
                                <div className="flex items-center justify-between gap-2 flex-wrap">
                                  <div className="flex items-center gap-1.5 flex-wrap">
                                    {shiftTruckName && (
                                      <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-black border ${shiftTruckTheme.pill}`}>
                                        <span className={`w-1.5 h-1.5 rounded-full ${shiftTruckTheme.dot}`} />
                                        <span>{shiftTruckName}</span>
                                      </span>
                                    )}
                                    <span className="text-[11px] font-bold text-indigo-800">
                                      Booked Parking Spot · {(shift.status || 'Confirmed').toUpperCase()}
                                    </span>
                                  </div>
                                  {spotNum ? (
                                    <span className="text-xs font-mono font-bold text-indigo-900 tabular-nums">
                                      Spot #{spotNum}
                                    </span>
                                  ) : null}
                                </div>
                                <h5 className="text-sm font-bold text-neutral-900">{locName}</h5>
                                <div className="flex flex-wrap items-center gap-2 text-xs text-neutral-600 tabular-nums">
                                  <span className="flex items-center gap-1">
                                    <Clock className="w-3.5 h-3.5 text-indigo-600 shrink-0" />
                                    {formatShortTime12h(shift.startTime)} – {formatShortTime12h(shift.endTime)}
                                  </span>
                                </div>
                                <div className="text-xs text-neutral-500 flex items-center gap-1">
                                  <MapPin className="w-3.5 h-3.5 text-neutral-400 shrink-0" />
                                  <span className="truncate">{locAddress}</span>
                                </div>
                              </div>

                              <div className="flex items-center justify-end gap-2 pt-2 border-t border-indigo-200/60">
                                {onNavigateToBriefing && (
                                  <button
                                    type="button"
                                    onClick={() => onNavigateToBriefing(shift.locationId, shift.id)}
                                    className="px-3 py-1.5 text-xs font-semibold text-neutral-700 bg-white hover:bg-neutral-100 border border-neutral-200 rounded-lg transition-colors cursor-pointer whitespace-nowrap"
                                  >
                                    Driver Briefing
                                  </button>
                                )}
                                {onNavigateToBookSpots && (
                                  <button
                                    type="button"
                                    onClick={onNavigateToBookSpots}
                                    className="px-3 py-1.5 text-xs font-bold bg-indigo-600 hover:bg-indigo-700 text-white rounded-lg transition-colors cursor-pointer whitespace-nowrap"
                                  >
                                    Manage in Spot Booker
                                  </button>
                                )}
                              </div>
                            </div>
                          );
                        })}

                        {/* Catering RFPs, Manual Leads & QR Leads for Selected Day */}
                        {selectedDayEvents.map(ev => {
                          const isAccepted = ev.commitmentState === 'ACCEPTED';
                          const conflict = checkUnifiedEventConflict(ev, selectedDayEvents);
                          const evTruckTheme = getTruckColorTheme(ev.truckId);
                          return (
                            <div
                              key={`inspector-${ev.id}`}
                              className={`p-4 rounded-xl border flex flex-col justify-between gap-3 ${
                                isAccepted
                                  ? 'bg-emerald-50/40 border-emerald-200'
                                  : 'bg-amber-50/40 border-amber-200'
                              }`}
                            >
                              <div className="space-y-1.5">
                                <div className="flex items-center justify-between gap-2 flex-wrap">
                                  <div className="flex items-center gap-1.5 flex-wrap">
                                    {ev.truckName && (
                                      <span
                                        className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-black border ${
                                          ev.truckId ? evTruckTheme.pill : 'bg-indigo-100 text-indigo-950 border-indigo-300'
                                        }`}
                                      >
                                        <span className={`w-1.5 h-1.5 rounded-full ${ev.truckId ? evTruckTheme.dot : 'bg-indigo-500'}`} />
                                        <span>{ev.truckName}</span>
                                      </span>
                                    )}
                                    <span className={`text-[11px] font-bold ${
                                      isAccepted ? 'text-emerald-800' : 'text-amber-900'
                                    }`}>
                                      {ev.commitmentState === 'ACCEPTED' ? 'Accepted' : 'Pending'} · {ev.subStatusLabel}
                                    </span>
                                  </div>
                                  <span className="text-xs font-mono font-black text-neutral-900 tabular-nums">
                                    ${(ev.amount || 0).toLocaleString()}
                                  </span>
                                </div>
                                <h5 className="text-sm font-bold text-neutral-900">{ev.title}</h5>
                                <div className="flex flex-wrap items-center gap-2 text-xs text-neutral-600 tabular-nums">
                                  <span>Client: <strong className="text-neutral-800">{ev.clientName}</strong></span>
                                  <span aria-hidden="true">·</span>
                                  <span>{ev.headcount} Guests</span>
                                  <span aria-hidden="true">·</span>
                                  <span>{formatShortTime12h(ev.startTimeStr)} – {formatShortTime12h(ev.endTimeStr)}</span>
                                </div>
                                <div className="text-xs text-neutral-500 flex items-center gap-1">
                                  <MapPin className="w-3.5 h-3.5 text-neutral-400 shrink-0" />
                                  <span className="truncate">{ev.fullAddress}</span>
                                </div>
                                {conflict.hasConflict && (
                                  <div className="text-[11px] font-bold text-rose-700 bg-rose-50 border border-rose-200 rounded-lg px-2.5 py-1 flex items-center gap-1.5">
                                    <AlertTriangle className="w-3.5 h-3.5 text-rose-600 shrink-0" />
                                    <span>{conflict.summary}</span>
                                  </div>
                                )}
                              </div>

                              <div className="flex items-center justify-end gap-2 pt-2 border-t border-neutral-200/60">
                                {ev.rawRfpItem ? (
                                  <>
                                    <button
                                      type="button"
                                      onClick={() => setSelectedDetailItem(ev.rawRfpItem!)}
                                      className="px-3 py-1.5 text-xs font-semibold text-neutral-700 bg-white hover:bg-neutral-100 border border-neutral-200 rounded-lg transition-colors cursor-pointer whitespace-nowrap"
                                    >
                                      View RFP Details
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => openBidEditor(ev.rawRfpItem!.request, ev.rawRfpItem!.existingBid, ev.truckId)}
                                      className={`px-3 py-1.5 text-xs font-bold rounded-lg transition-colors cursor-pointer whitespace-nowrap ${
                                        isAccepted
                                          ? 'bg-emerald-600 hover:bg-emerald-700 text-white'
                                          : 'bg-amber-500 hover:bg-amber-400 text-neutral-950'
                                      }`}
                                    >
                                      {isAccepted ? 'Review Contract' : ev.rawRfpItem.existingBid ? 'Edit Proposal' : 'Build Proposal'}
                                    </button>
                                  </>
                                ) : (
                                  <button
                                    type="button"
                                    onClick={() => handleOpenDirectLeadPipeline(ev.source === 'QR_LEAD' ? 'QR_LEAD' : 'MANUAL_CRM')}
                                    className="px-3 py-1.5 text-xs font-bold bg-neutral-900 hover:bg-neutral-800 text-white rounded-lg transition-colors cursor-pointer whitespace-nowrap"
                                  >
                                    Open in Direct Pipeline
                                  </button>
                                )}
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>
                );
              })()}
            </div>
          ) : sortedItems.length === 0 ? (
            <div className="bg-white border border-neutral-200 rounded-3xl p-12 text-center space-y-3">
              <div className="w-12 h-12 bg-neutral-100 text-neutral-500 rounded-full flex items-center justify-center mx-auto">
                <Clock className="h-6 w-6" />
              </div>
              <h3 className="text-base font-bold text-neutral-900 font-serif">No Events Match Active Filters</h3>
              <p className="text-xs text-neutral-500 max-w-sm mx-auto">
                Try switching event categories, clearing search keywords, or selecting "All Statuses".
              </p>
            </div>
          ) : densityMode === 'DENSE_ROWS' ? (
            /* COMPACT DENSE ROWS VIEW */
            <div className="bg-white border border-neutral-200 rounded-2xl overflow-hidden shadow-xs">
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="bg-neutral-900 text-white font-bold uppercase text-[10px] tracking-wider">
                      <th className="py-3 px-4">Event Date & Time</th>
                      <th className="py-3 px-4">Category & Event Name</th>
                      <th className="py-3 px-4">City / Location</th>
                      <th className="py-3 px-4">Guests</th>
                      <th className="py-3 px-4">Target Budget</th>
                      <th className="py-3 px-4">Status</th>
                      <th className="py-3 px-4 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-neutral-100 font-sans">
                    {paginatedItems.map(({ request: req, existingBid, computedState }) => {
                      const category = resolveEventCategory(req);
                      const isAwarded = computedState === 'AWARDED';
                      const isSubmitted = computedState === 'SUBMITTED';
                      const isDraft = computedState === 'DRAFT';
                      const isClosed = computedState === 'CLOSED';
                      const isLost = computedState === 'LOST';
                      const isNeedsAttention = computedState === 'NEEDS_ATTENTION';

                      return (
                        <tr key={req.id} className="hover:bg-amber-50/40 transition-colors">
                          <td className="py-3 px-4 whitespace-nowrap">
                            <div className="font-bold text-neutral-900 flex items-center gap-1.5">
                              <Calendar className="w-3.5 h-3.5 text-amber-600" />
                              <span>{formatEventDate(req.serviceStartTime)}</span>
                            </div>
                            <div className="text-[10px] text-neutral-500 flex items-center gap-1 mt-0.5">
                              <Clock className="w-3 h-3 text-neutral-400" />
                              <span>{formatTimeWindow(req.serviceStartTime, req.serviceEndTime)}</span>
                            </div>
                          </td>

                          <td className="py-3 px-4">
                            <button
                              onClick={() => setSelectedDetailItem({ request: req, existingBid, computedState })}
                              className="font-bold text-neutral-900 hover:text-amber-600 transition-colors text-left flex items-center gap-1.5"
                            >
                              <span>{req.eventTitle || (req.eventType === 'private_catering' ? 'Private Catering RFP' : req.eventType)}</span>
                              <span className={`text-[9px] font-bold px-1.5 py-0.2 rounded uppercase ${
                                category === 'PUBLIC_EVENT' ? 'bg-purple-100 text-purple-800' : 'bg-emerald-100 text-emerald-800'
                              }`}>
                                {category === 'PUBLIC_EVENT' ? 'Public' : 'Private'}
                              </span>
                            </button>
                            <div className="text-[10px] text-neutral-500">Client: {req.clientName}</div>
                          </td>

                          <td className="py-3 px-4 whitespace-nowrap">
                            <div className="font-medium text-neutral-800 flex items-center gap-1">
                              <MapPin className="w-3.5 h-3.5 text-rose-500 shrink-0" />
                              <span className="font-bold">{parseCity(req.eventAddress)}</span>
                            </div>
                          </td>

                          <td className="py-3 px-4 whitespace-nowrap">
                            <div className="font-bold text-neutral-900 flex items-center gap-1">
                              <Users className="w-3.5 h-3.5 text-amber-600" />
                              <span>{req.headcount}</span>
                            </div>
                          </td>

                          <td className="py-3 px-4 whitespace-nowrap">
                            <div className="font-bold text-emerald-700 flex items-center gap-0.5">
                              <DollarSign className="w-3.5 h-3.5 text-emerald-600" />
                              <span>
                                {req.budgetType === 'NO_BUDGET'
                                  ? 'No Budget Specified'
                                  : req.budgetType === 'PER_PERSON'
                                  ? `$${req.budgetAmount || 0}/p ($${((req.budgetAmount || 0) * (req.headcount || 1)).toLocaleString()})`
                                  : `$${(req.budgetAmount || 0).toLocaleString()}`}
                              </span>
                            </div>
                          </td>

                          <td className="py-3 px-4 whitespace-nowrap">
                            <span className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-black uppercase ${
                              req.status === 'cancellation_pending'
                                ? 'bg-rose-100 text-rose-950 border border-rose-400 animate-pulse'
                                : isAwarded
                                ? 'bg-amber-100 text-amber-900 border border-amber-300'
                                : isSubmitted
                                ? 'bg-emerald-100 text-emerald-900 border border-emerald-300'
                                : isDraft
                                ? 'bg-blue-100 text-blue-900 border border-blue-300'
                                : isClosed
                                ? 'bg-neutral-100 text-neutral-600 border border-neutral-200'
                                : isLost
                                ? 'bg-rose-50 text-rose-700 border border-rose-200'
                                : isNeedsAttention
                                ? 'bg-amber-50 text-amber-800 border border-amber-200'
                                : 'bg-neutral-100 text-neutral-700'
                            }`}>
                              {req.status === 'cancellation_pending' 
                                ? '🚨 Cancel Request' 
                                : isAwarded 
                                ? '🏆 Won' 
                                : isSubmitted 
                                ? 'Submitted' 
                                : isDraft 
                                ? 'Draft' 
                                : isClosed 
                                ? 'Closed' 
                                : isLost 
                                ? 'Lost' 
                                : isNeedsAttention 
                                ? 'Needs Action' 
                                : computedState}
                            </span>
                          </td>

                          <td className="py-3 px-4 text-right whitespace-nowrap">
                            <div className="flex items-center justify-end gap-1.5">
                              <button
                                onClick={() => setSelectedDetailItem({ request: req, existingBid, computedState })}
                                className="px-2.5 py-1 text-[11px] font-semibold text-neutral-700 bg-neutral-100 hover:bg-neutral-200 rounded-lg transition-colors"
                              >
                                View
                              </button>
                              <button
                                onClick={() => {
                                  if (req.status === 'cancellation_pending') {
                                    setCancellationReviewTarget({ request: req, bid: existingBid });
                                  } else {
                                    openBidEditor(req, existingBid);
                                  }
                                }}
                                className={`px-2.5 py-1 text-[11px] font-bold rounded-lg transition-colors ${
                                  req.status === 'cancellation_pending'
                                    ? 'text-white bg-rose-600 hover:bg-rose-500'
                                    : 'text-neutral-950 bg-amber-400 hover:bg-amber-300'
                                }`}
                              >
                                {req.status === 'cancellation_pending' ? 'Review Cancel' : isAwarded ? 'Review' : isSubmitted ? 'Edit Bid' : 'Proposal'}
                              </button>
                              {activeTab === 'DECLINED' ? (
                                <>
                                  <button
                                    onClick={() => handleReopenRfp(req.id)}
                                    className="px-2 py-1 text-[11px] font-bold text-emerald-800 bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 rounded-lg transition-colors cursor-pointer flex items-center gap-1"
                                    title="Re-open opportunity to bid"
                                  >
                                    <RotateCcw className="w-3 h-3" />
                                    <span>Re-open</span>
                                  </button>
                                  <button
                                    onClick={() => handleHideRfp(req.id)}
                                    className="p-1.5 text-neutral-500 hover:text-neutral-800 hover:bg-neutral-100 rounded-lg transition-colors cursor-pointer"
                                    title="Permanently hide from workspace"
                                  >
                                    <EyeOff className="w-3.5 h-3.5" />
                                  </button>
                                </>
                              ) : (
                                <>
                                  <button
                                    onClick={() => setDeclineConfirmReqId(req.id)}
                                    className="p-1.5 text-amber-700 hover:text-amber-900 hover:bg-amber-50 rounded-lg transition-colors cursor-pointer"
                                    title="Pass / Decline this RFP"
                                  >
                                    <XCircle className="w-3.5 h-3.5" />
                                  </button>
                                  <button
                                    onClick={() => setDeleteConfirmReqId(req.id)}
                                    className="p-1.5 text-rose-600 hover:text-rose-800 hover:bg-rose-50 rounded-lg transition-colors cursor-pointer"
                                    title="Delete RFP from platform"
                                  >
                                    <Trash2 className="w-3.5 h-3.5" />
                                  </button>
                                </>
                              )}
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          ) : (
            /* EXPANDED GRID CARD VIEW */
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              {paginatedItems.map(({ request: req, existingBid, fleetBids, computedState }) => {
                const category = resolveEventCategory(req);
                const isAwarded = computedState === 'AWARDED';
                const isSubmitted = computedState === 'SUBMITTED';
                const isDraft = computedState === 'DRAFT';
                const isNeedsAttention = computedState === 'NEEDS_ATTENTION';
                const isLost = computedState === 'LOST';
                const isClosed = computedState === 'CLOSED';
                const changeOrders = (existingBid?.id && changeOrdersMap[existingBid.id]) || [];

                return (
                  <div
                    key={req.id}
                    className={`bg-white rounded-3xl border transition-all flex flex-col justify-between overflow-hidden shadow-xs hover:shadow-md ${
                      isAwarded
                        ? 'border-2 border-amber-500 ring-4 ring-amber-50'
                        : isSubmitted
                        ? 'border-emerald-300'
                        : isDraft
                        ? 'border-blue-300'
                        : 'border-neutral-200 hover:border-amber-400'
                    }`}
                  >
                    {/* Status Header Bar */}
                    <div className={`py-2 px-4 text-[11px] font-bold uppercase tracking-wider flex items-center justify-between ${
                      req.status === 'cancellation_pending'
                        ? 'bg-rose-600 text-white font-black animate-pulse'
                        : isAwarded
                        ? 'bg-amber-500 text-neutral-950 font-black'
                        : isSubmitted
                        ? 'bg-emerald-600 text-white'
                        : isDraft
                        ? 'bg-blue-600 text-white'
                        : isClosed
                        ? 'bg-neutral-100 text-neutral-600 border-b border-neutral-200'
                        : isLost
                        ? 'bg-neutral-400 text-white'
                        : 'bg-neutral-100 text-neutral-700'
                    }`}>
                      <span className="flex items-center gap-1.5">
                        {req.status === 'cancellation_pending' && <AlertTriangle className="h-3.5 w-3.5 text-white animate-bounce" />}
                        {req.status !== 'cancellation_pending' && isAwarded && <Award className="h-3.5 w-3.5 text-neutral-950" />}
                        {req.status !== 'cancellation_pending' && isSubmitted && <CheckCircle2 className="h-3.5 w-3.5" />}
                        {req.status !== 'cancellation_pending' && isDraft && <Bookmark className="h-3.5 w-3.5" />}
                        {req.status !== 'cancellation_pending' && isNeedsAttention && <AlertCircle className="h-3.5 w-3.5 text-amber-600" />}

                        {req.status === 'cancellation_pending'
                          ? '🚨 Action Required: Host Requested Cancellation'
                          : isAwarded
                          ? '🏆 Contract Won & Booked!'
                          : isSubmitted
                          ? `Bid Submitted: $${(existingBid?.totalBidAmount || 0).toLocaleString()}`
                          : isDraft
                          ? `Draft Saved: $${(existingBid?.totalBidAmount || 0).toLocaleString()}`
                          : isClosed
                          ? '🔒 Event Closed / Completed'
                          : isNeedsAttention
                          ? 'Need to Respond (Open RFP)'
                          : isLost
                          ? 'Contract Awarded to Another Truck'
                          : 'Closed'}
                      </span>
                      
                      <span className="font-mono bg-black/10 px-2 py-0.5 rounded text-[10px]">
                        {category === 'PUBLIC_EVENT' ? '🎪 Public Event' : '🥂 Private Catering'}
                      </span>
                    </div>

                    <div className="p-6 space-y-4">
                      {/* Title & Host */}
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <button
                            onClick={() => setSelectedDetailItem({ request: req, existingBid, computedState })}
                            className="text-left group"
                          >
                            <h3 className="text-lg font-bold text-neutral-900 group-hover:text-amber-600 transition-colors font-serif flex items-center gap-1.5">
                              <span>{req.eventTitle || (req.eventType === 'private_catering' ? 'Private Catering RFP' : req.eventType)}</span>
                              <Eye className="w-4 h-4 text-neutral-400 group-hover:text-amber-600 transition-colors shrink-0" />
                            </h3>
                          </button>
                          <p className="text-xs text-neutral-500 mt-0.5">
                            Client: <strong className="text-neutral-800">{req.clientName}</strong>
                          </p>
                          {(() => {
                            const existingInvoice = invoicesMap[req.id] || (existingBid ? invoicesMap[existingBid.id] : null);
                            const isSquare = Boolean(existingInvoice?.isSentToSquare || existingInvoice?.erpSync?.square?.externalInvoiceId || (existingInvoice as any)?.squareInvoiceId);
                            if (!isSquare || !existingInvoice) return null;
                            const sqId = existingInvoice.erpSync?.square?.externalInvoiceId || (existingInvoice as any).squareInvoiceId || existingInvoice.externalInvoiceId;
                            const isPaid = existingInvoice.status === 'PAID_IN_FULL' || existingInvoice.status === 'paid' || existingInvoice.paymentStatus === 'paid_in_full';
                            const isDeposit = existingInvoice.status === 'DEPOSIT_PAID' || existingInvoice.paymentStatus === 'deposit_paid';
                            return (
                              <div className="flex flex-wrap items-center gap-1.5 mt-2">
                                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-black uppercase tracking-wider bg-indigo-600 text-white shadow-2xs">
                                  <CreditCard className="w-3 h-3" /> Square: Sent {sqId ? `· ${sqId}` : ''}
                                </span>
                                {isPaid ? (
                                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-black uppercase tracking-wider bg-emerald-600 text-white shadow-2xs">
                                    <CheckCircle2 className="w-3 h-3" /> Square: Paid in Full
                                  </span>
                                ) : isDeposit ? (
                                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-black uppercase tracking-wider bg-teal-600 text-white shadow-2xs">
                                    <CheckCircle2 className="w-3 h-3" /> Square: Deposit Paid
                                  </span>
                                ) : (
                                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-black uppercase tracking-wider bg-amber-500 text-slate-950 shadow-2xs">
                                    <Clock className="w-3 h-3" /> Square: Unpaid
                                  </span>
                                )}
                              </div>
                            );
                          })()}
                        </div>

                        <button
                          onClick={() => setSelectedDetailItem({ request: req, existingBid, computedState })}
                          className="px-2.5 py-1 text-[11px] font-bold text-amber-900 bg-amber-50 hover:bg-amber-100 border border-amber-200 rounded-lg transition-colors shrink-0"
                        >
                          View Details
                        </button>
                      </div>

                      {/* Explicit 5 Core Metrics Scannability Grid */}
                      <div className="grid grid-cols-2 gap-2.5 p-3 bg-neutral-50 rounded-2xl border border-neutral-150 text-xs">
                        {/* 1. Event Date */}
                        <div className="bg-white p-2 rounded-xl border border-neutral-200 shadow-2xs">
                          <span className="text-[9px] uppercase font-bold text-neutral-400 block tracking-wider">1. Event Date</span>
                          <span className="font-black text-neutral-900 flex items-center gap-1 mt-0.5">
                            <Calendar className="h-3.5 w-3.5 text-amber-600 shrink-0" />
                            <span>{formatEventDate(req.serviceStartTime)}</span>
                          </span>
                        </div>

                        {/* 2. City / Market */}
                        <div className="bg-white p-2 rounded-xl border border-neutral-200 shadow-2xs">
                          <span className="text-[9px] uppercase font-bold text-neutral-400 block tracking-wider">2. City / Market</span>
                          <span className="font-bold text-neutral-900 flex items-center gap-1 mt-0.5 truncate">
                            <MapPin className="h-3.5 w-3.5 text-rose-500 shrink-0" />
                            <span className="truncate">{parseCity(req.eventAddress)}</span>
                          </span>
                        </div>

                        {/* 3. Guest Count */}
                        <div className="bg-white p-2 rounded-xl border border-neutral-200 shadow-2xs">
                          <span className="text-[9px] uppercase font-bold text-neutral-400 block tracking-wider">3. Guest Count</span>
                          <span className="font-bold text-neutral-900 flex items-center gap-1 mt-0.5">
                            <Users className="h-3.5 w-3.5 text-amber-600 shrink-0" />
                            <span>{req.headcount} Guests</span>
                          </span>
                        </div>

                        {/* 4. Event Time Window */}
                        <div className="bg-white p-2 rounded-xl border border-neutral-200 shadow-2xs">
                          <span className="text-[9px] uppercase font-bold text-neutral-400 block tracking-wider">4. Time Window</span>
                          <span className="font-bold text-neutral-800 flex items-center gap-1 mt-0.5 text-[11px] truncate">
                            <Clock className="h-3.5 w-3.5 text-blue-600 shrink-0" />
                            <span className="truncate">{formatTimeWindow(req.serviceStartTime, req.serviceEndTime)}</span>
                          </span>
                        </div>

                        {/* 5. Total Event Budget (Full Span) */}
                        <div className="col-span-2 bg-emerald-50/80 p-2.5 rounded-xl border border-emerald-200 shadow-2xs">
                          <span className="text-[9px] uppercase font-bold text-emerald-800 block tracking-wider">5. Total Event Budget</span>
                          <span className="font-black text-emerald-900 text-sm flex items-center gap-1 mt-0.5">
                            <DollarSign className="h-4 w-4 text-emerald-600 shrink-0" />
                            <span>
                              {req.budgetType === 'PER_PERSON'
                                ? `$${req.budgetAmount || 0} / person  →  $${((req.budgetAmount || 0) * (req.headcount || 1)).toLocaleString()} Est. Total`
                                : `$${(req.budgetAmount || 0).toLocaleString()} Total Budget  ($${Math.round((req.budgetAmount || 0) / (req.headcount || 1))}/head)`}
                            </span>
                          </span>
                        </div>
                      </div>

                      {/* Special Requests & Dietary */}
                      {req.specialRequests && (
                        <div className="text-xs text-neutral-600 bg-amber-50/50 p-2.5 rounded-xl border border-amber-100/80">
                          <strong className="text-amber-900 block text-[10px] uppercase tracking-wider mb-0.5">Host Notes:</strong>
                          <p className="line-clamp-2">{req.specialRequests}</p>
                        </div>
                      )}

                      {/* Multi-Truck Fleet Bid Status & Separate Truck Bid Launcher */}
                      {myTrucks.length > 1 && (
                        <div className="p-3 bg-slate-50 border border-slate-200 rounded-2xl space-y-2">
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-[10px] font-black uppercase tracking-wider text-slate-600 flex items-center gap-1">
                              <Truck className="w-3.5 h-3.5 text-amber-600" />
                              <span>Your Fleet Bids on This RFP ({myTrucks.length} Trucks)</span>
                            </span>
                            <span className="text-[10px] text-slate-400 font-semibold">
                              Click any truck to view or send a separate bid
                            </span>
                          </div>
                          <div className="flex flex-wrap items-center gap-1.5">
                            {myTrucks.map(t => {
                              const bidForTruck = (fleetBids || []).find(b => b.truckId === t.id) || (existingBid?.truckId === t.id ? existingBid : undefined);
                              const isCurrentActive = t.id === currentTruckId;
                              return (
                                <button
                                  key={t.id}
                                  type="button"
                                  onClick={() => openBidEditor(req, bidForTruck, t.id)}
                                  className={`px-2.5 py-1 rounded-xl text-[11px] font-bold transition-all flex items-center gap-1.5 cursor-pointer border ${
                                    bidForTruck?.status === 'SELECTED' || bidForTruck?.status === 'ACCEPTED' || bidForTruck?.status === 'AWARDED'
                                      ? 'bg-amber-100 text-amber-950 border-amber-400 font-black'
                                      : bidForTruck?.status === 'SUBMITTED'
                                      ? 'bg-emerald-50 text-emerald-900 border-emerald-300 hover:bg-emerald-100'
                                      : bidForTruck?.status === 'DRAFT'
                                      ? 'bg-blue-50 text-blue-900 border-blue-300 hover:bg-blue-100'
                                      : 'bg-white text-slate-700 border-slate-300 hover:border-amber-400 hover:bg-amber-50/50'
                                  } ${isCurrentActive ? 'ring-2 ring-amber-400/50' : ''}`}
                                  title={
                                    bidForTruck
                                      ? `Edit ${t.name} bid ($${(bidForTruck.totalBidAmount || 0).toLocaleString()})`
                                      : `Submit a separate bid from ${t.name}`
                                  }
                                >
                                  <Truck className="w-3 h-3 shrink-0" />
                                  <span className="truncate max-w-[130px]">{t.name}:</span>
                                  {bidForTruck ? (
                                    <span className="font-mono font-black">
                                      {bidForTruck.status === 'DRAFT' ? 'Draft' : 'Sent'} ${(bidForTruck.totalBidAmount || 0).toLocaleString()}
                                    </span>
                                  ) : (
                                    <span className="text-amber-700 font-extrabold">+ Send Bid</span>
                                  )}
                                </button>
                              );
                            })}
                          </div>
                        </div>
                      )}

                      {/* Interactive Cancellation Review Banner if Host Requested Cancellation */}
                      {req.status === 'cancellation_pending' && (
                        <div className="pt-2">
                          <OwnerEventCardCancellationUI
                            event={{
                              id: req.id,
                              client_name: req.clientName,
                              event_date: req.eventDate || req.serviceStartTime || '',
                              location_name: req.locationName || req.eventAddress,
                              status: 'cancellation_pending',
                              assigned_vendor_ids: req.assigned_vendor_ids || [currentTruckId],
                              vendors_approved: req.vendors_approved || [],
                              vendors_fee_approved: req.vendors_fee_approved || [],
                              vendors_denied: req.vendors_denied || [],
                              cancellation_reason: req.cancellationReason,
                              owner_reason_notes: req.owner_reason_notes || {}
                            }}
                            activeVendorId={currentTruckId}
                            onVoteComplete={() => loadData()}
                          />
                        </div>
                      )}
                    </div>

                    {/* Card Action Footer */}
                    <div className="p-4 bg-neutral-50 border-t border-neutral-100 flex flex-wrap items-center justify-between gap-3">
                      <div className="flex flex-wrap items-center gap-2">
                        <button
                          onClick={() => setInquiryModalRequest(req)}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-neutral-700 bg-white hover:bg-neutral-100 border border-neutral-200 rounded-xl transition-colors shadow-2xs group"
                        >
                          <MessageSquare className="w-3.5 h-3.5 text-amber-600 group-hover:scale-110 transition-transform" />
                          <span>
                            {messageStatsMap[req.id]?.total > 0
                              ? `Clarifications (${messageStatsMap[req.id].total})`
                              : 'Message Host'}
                          </span>
                        </button>

                        {(isAwarded || existingBid) && (() => {
                          const existingInvoice = invoicesMap[req.id] || (existingBid ? invoicesMap[existingBid.id] : null);
                          const isSquare = Boolean(
                            existingInvoice?.isSentToSquare ||
                            existingInvoice?.erpSync?.square?.externalInvoiceId ||
                            (existingInvoice as any)?.squareInvoiceId
                          );
                          const hasOfficialOwnerInvoice = Boolean(
                            (req as any).invoiceCreatedByOwner ||
                            (req as any).ownerVerifiedEvent ||
                            (existingInvoice &&
                              ((existingInvoice as any).invoiceCreatedByOwner ||
                                isSquare ||
                                existingInvoice.status === 'ISSUED' ||
                                existingInvoice.status === 'PENDING_PAYMENT' ||
                                existingInvoice.status === 'DEPOSIT_PAID' ||
                                existingInvoice.status === 'PAID_IN_FULL' ||
                                existingInvoice.status === 'paid'))
                          );
                          const isThisLoading = loadingInvoice && loadingInvoiceId === req.id;

                          if (isAwarded || hasOfficialOwnerInvoice) {
                            return (
                              <>
                                <button
                                  onClick={() => handleViewInvoice(req.id)}
                                  disabled={isThisLoading}
                                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold rounded-xl transition-colors shadow-2xs cursor-pointer disabled:opacity-75 disabled:cursor-wait ${
                                    hasOfficialOwnerInvoice
                                      ? 'text-emerald-950 bg-emerald-100 hover:bg-emerald-200 border border-emerald-300'
                                      : 'text-neutral-900 bg-amber-400 hover:bg-amber-300'
                                  }`}
                                  title={
                                    hasOfficialOwnerInvoice
                                      ? 'View existing official invoice and payment ledger'
                                      : 'Client accepted bid — verify catering event and create official invoice'
                                  }
                                >
                                  {isThisLoading ? (
                                    <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                                  ) : (
                                    <FileText className="w-3.5 h-3.5" />
                                  )}
                                  <span>
                                    {isThisLoading
                                      ? 'Processing...'
                                      : hasOfficialOwnerInvoice
                                      ? isSquare
                                        ? 'View Invoice · Square'
                                        : 'View Invoice'
                                      : 'Verify & Create Invoice'}
                                  </span>
                                </button>

                                {isSquare && existingInvoice && (
                                  <button
                                    type="button"
                                    onClick={() => setRunOfShowInvoice(existingInvoice)}
                                    className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-bold text-slate-800 bg-amber-100 hover:bg-amber-200 border border-amber-300 rounded-xl transition-colors shadow-2xs cursor-pointer"
                                    title="View Run of Show driver dispatch brief (no pricing)"
                                  >
                                    <Truck className="w-3.5 h-3.5 text-amber-700" />
                                    <span>Run of Show</span>
                                  </button>
                                )}
                              </>
                            );
                          }

                          // Client has NOT accepted bid yet -> show Owner Override button instead of Create Invoice
                          if (existingBid) {
                            return (
                              <button
                                type="button"
                                onClick={() => openOwnerOverrideModal(req, existingBid)}
                                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold text-amber-950 bg-amber-100 hover:bg-amber-200 border border-amber-300 rounded-xl transition-colors shadow-2xs cursor-pointer"
                                title="Client confirmed offline and does not want to log back into the website? Override to accept bid and issue official invoice"
                              >
                                <ShieldCheck className="w-3.5 h-3.5 text-amber-700" />
                                <span>Override: Accept & Issue Invoice</span>
                              </button>
                            );
                          }

                          return null;
                        })()}

                        {activeTab === 'DECLINED' ? (
                          <>
                            <button
                              type="button"
                              onClick={() => handleReopenRfp(req.id)}
                              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold text-emerald-800 bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 rounded-xl transition-colors shadow-2xs cursor-pointer"
                              title="Re-open opportunity to bid"
                            >
                              <RotateCcw className="w-3.5 h-3.5 text-emerald-700" />
                              <span>Re-open</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => handleHideRfp(req.id)}
                              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold text-neutral-600 bg-neutral-100 hover:bg-neutral-200 border border-neutral-200 rounded-xl transition-colors shadow-2xs cursor-pointer"
                              title="Hide permanently from workspace"
                            >
                              <EyeOff className="w-3.5 h-3.5 text-neutral-500" />
                              <span>Hide</span>
                            </button>
                          </>
                        ) : (
                          <>
                            {!isAwarded && (
                              <button
                                type="button"
                                onClick={() =>
                                  setCancelBidTarget({
                                    requestId: req.id,
                                    bidId: existingBid?.id,
                                    eventTitle: req.eventTitle || req.eventType,
                                  })
                                }
                                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold text-rose-800 bg-rose-50 hover:bg-rose-100 border border-rose-300 rounded-xl transition-colors shadow-2xs cursor-pointer"
                                title="Cancel this event bid and remove it from your food truck's RFP pipeline"
                              >
                                <XCircle className="w-3.5 h-3.5 text-rose-600" />
                                <span>Cancel Event Bid</span>
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() => setDeclineConfirmReqId(req.id)}
                              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold text-amber-900 bg-amber-50 hover:bg-amber-100 border border-amber-200 rounded-xl transition-colors shadow-2xs cursor-pointer"
                              title="Pass or decline this opportunity"
                            >
                              <XCircle className="w-3.5 h-3.5 text-amber-700" />
                              <span>Decline</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => setDeleteConfirmReqId(req.id)}
                              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold text-rose-700 bg-rose-50 hover:bg-rose-100 border border-rose-200 rounded-xl transition-colors shadow-2xs cursor-pointer"
                              title="Permanently delete this RFP"
                            >
                              <Trash2 className="w-3.5 h-3.5 text-rose-600" />
                              <span>Delete</span>
                            </button>
                          </>
                        )}
                      </div>

                      <button
                        onClick={() => {
                          if (req.status === 'cancellation_pending') {
                            setCancellationReviewTarget({ request: req, bid: existingBid });
                          } else {
                            openBidEditor(req, existingBid);
                          }
                        }}
                        className={`inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-bold transition-all shadow-xs ${
                          req.status === 'cancellation_pending'
                            ? 'bg-rose-600 text-white hover:bg-rose-500 font-extrabold'
                            : isAwarded
                            ? 'bg-neutral-900 text-white hover:bg-neutral-800'
                            : isSubmitted
                            ? 'bg-emerald-600 text-white hover:bg-emerald-700'
                            : isDraft
                            ? 'bg-blue-600 text-white hover:bg-blue-700'
                            : 'bg-amber-500 text-neutral-950 hover:bg-amber-400 font-extrabold'
                        }`}
                      >
                        <span>
                          {req.status === 'cancellation_pending'
                            ? 'Review Cancel Desk'
                            : isAwarded
                            ? 'Review Contract'
                            : isSubmitted
                            ? isPublicEventRequest(req)
                              ? 'Edit Public Event Response'
                              : 'Edit Submitted Bid'
                            : isDraft
                            ? 'Resume Draft'
                            : isPublicEventRequest(req)
                            ? 'Respond to Public Event'
                            : 'Build Proposal'}
                        </span>
                        <ChevronRight className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {/* Pagination Controls */}
          {densityMode !== 'CALENDAR' && totalPages > 1 && (
            <div className="flex items-center justify-between bg-white border border-neutral-200 rounded-2xl p-4 shadow-2xs text-xs">
              <div className="text-neutral-500 font-medium">
                Showing <strong className="text-neutral-900">{((currentPage - 1) * pageSize) + 1}</strong> to <strong className="text-neutral-900">{Math.min(currentPage * pageSize, sortedItems.length)}</strong> of <strong className="text-neutral-900">{sortedItems.length}</strong> inquiries
              </div>

              <div className="flex items-center gap-2">
                <button
                  onClick={() => setCurrentPage(p => Math.max(1, p - 1))}
                  disabled={currentPage === 1}
                  className="px-3 py-1.5 bg-neutral-100 hover:bg-neutral-200 disabled:opacity-40 text-neutral-800 rounded-lg font-bold transition-colors"
                >
                  Previous
                </button>

                <div className="flex items-center gap-1 font-bold">
                  {Array.from({ length: totalPages }, (_, i) => i + 1).map(page => (
                    <button
                      key={page}
                      onClick={() => setCurrentPage(page)}
                      className={`w-7 h-7 rounded-lg text-xs transition-colors ${
                        currentPage === page ? 'bg-neutral-900 text-white font-extrabold' : 'hover:bg-neutral-100 text-neutral-700'
                      }`}
                    >
                      {page}
                    </button>
                  ))}
                </div>

                <button
                  onClick={() => setCurrentPage(p => Math.min(totalPages, p + 1))}
                  disabled={currentPage === totalPages}
                  className="px-3 py-1.5 bg-neutral-100 hover:bg-neutral-200 disabled:opacity-40 text-neutral-800 rounded-lg font-bold transition-colors"
                >
                  Next
                </button>
              </div>
            </div>
          )}
        </>
      )}

      {/* Proposal Editor Modal */}
      {activeRequestForBid && (() => {
        const isPublicProposalModal = isPublicEventRequest(activeRequestForBid);
        const publicEventMenus = packages.filter(p => p.packageType === 'PUBLIC_EVENT');
        const sortedPublicDropdownPkgs = [
          ...publicEventMenus,
          ...packages.filter(p => p.packageType !== 'PUBLIC_EVENT'),
        ];

        return (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-2 sm:p-4 bg-neutral-900/60 backdrop-blur-sm animate-in fade-in duration-200 overflow-hidden">
          <div className="bg-white rounded-2xl max-w-5xl w-full max-h-[94vh] flex flex-col overflow-hidden shadow-2xl border border-neutral-200">
            {/* Pinned Compact Header */}
            <div className={`shrink-0 flex items-center justify-between gap-3 px-4 py-3 sm:px-5 sm:py-3.5 border-b ${
              isPublicProposalModal ? 'bg-emerald-950 text-white border-emerald-900' : 'bg-white border-neutral-100'
            }`}>
              <div className="flex items-center gap-2.5 min-w-0">
                <div className={`p-2 rounded-xl shrink-0 ${
                  isPublicProposalModal ? 'bg-emerald-400/20 text-emerald-300 border border-emerald-400/30' : 'bg-amber-500/10 text-amber-600'
                }`}>
                  <Utensils className="h-5 w-5" />
                </div>
                <div className="min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <h3 className={`text-base sm:text-lg font-bold font-serif leading-tight truncate ${
                      isPublicProposalModal ? 'text-white' : 'text-neutral-900'
                    }`}>
                      {isBidLocked
                        ? 'Review Finalized Contract'
                        : isPublicProposalModal
                        ? 'Public Event Proposal Window'
                        : 'Craft Catering Proposal'}
                    </h3>
                    {isPublicProposalModal && (
                      <span className="px-2 py-0.5 rounded-full bg-emerald-400 text-neutral-950 text-[10px] font-black uppercase tracking-wider">
                        Public Event RFP
                      </span>
                    )}
                  </div>
                  <p className={`text-[11px] truncate ${isPublicProposalModal ? 'text-emerald-200/80' : 'text-neutral-500'}`}>
                    {activeRequestForBid.eventTitle || (isPublicProposalModal ? 'Public Community Event' : 'Private Catering RFP')} • {activeRequestForBid.headcount} {isPublicProposalModal ? 'Expected Attendees' : 'Guests'}
                    {!isPublicProposalModal && ` • Target Budget: $${activeRequestForBid.budgetType === 'PER_PERSON' ? `${activeRequestForBid.budgetAmount}/guest` : `${activeRequestForBid.budgetAmount}`}`}
                  </p>
                </div>
              </div>

              <button
                onClick={() => setActiveRequestForBid(null)}
                className={`p-1.5 rounded-lg shrink-0 cursor-pointer ${
                  isPublicProposalModal ? 'text-emerald-200 hover:text-white hover:bg-emerald-900' : 'text-neutral-400 hover:text-neutral-700 hover:bg-neutral-100'
                }`}
                aria-label="Close proposal modal"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {/* Scrollable Viewport-Fitted Body */}
            <div className="flex-1 min-h-0 overflow-y-auto p-3.5 sm:p-4 space-y-3">
              {/* State-Lock Immutability Notice if Awarded */}
              {isBidLocked && (
                <div className="p-3 bg-purple-50 border border-purple-300 rounded-xl flex items-center justify-between gap-3">
                  <div className="flex items-start gap-2.5">
                    <Lock className="w-4 h-4 text-purple-700 shrink-0 mt-0.5" />
                    <div>
                      <h4 className="text-[11px] font-bold text-purple-950 uppercase tracking-wider">
                        Contract Awarded & Immutability Locked
                      </h4>
                      <p className="text-[11px] text-purple-800">
                        This bid has been accepted and booked by the client. Direct modifications to pricing and line items are disabled to preserve contract integrity.
                      </p>
                    </div>
                  </div>
                  {activeExistingBid && (
                    <button
                      type="button"
                      onClick={() => {
                        const req = activeRequestForBid;
                        const bid = activeExistingBid;
                        setActiveRequestForBid(null);
                        setChangeOrderTarget({ request: req, bid });
                      }}
                      className="px-3 py-1.5 bg-purple-700 hover:bg-purple-800 text-white text-xs font-bold rounded-lg whitespace-nowrap shadow-xs shrink-0"
                    >
                      Submit Change Order
                    </button>
                  )}
                </div>
              )}

              {/* Compact Submitting Food Truck Selector Bar */}
              <div className="px-3.5 py-2.5 bg-neutral-900 text-white rounded-xl border border-neutral-800 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                <div className="flex items-center gap-2.5 min-w-0">
                  <div className="p-2 bg-amber-400/20 text-amber-400 rounded-lg border border-amber-400/30 shrink-0">
                    <Truck className="w-4 h-4" />
                  </div>
                  <div className="min-w-0">
                    <span className="text-[10px] font-black uppercase tracking-wider text-amber-400 block leading-none">
                      Sending Catering Bid From Truck
                    </span>
                    {myTrucks.length > 1 ? (
                      <div className="flex flex-wrap items-center gap-2 mt-1">
                        <select
                          value={selectedTruckId}
                          onChange={(e) => handleProposalTruckChange(e.target.value)}
                          aria-label="Select food truck sending this catering bid"
                          className="bg-neutral-800 border border-amber-400/50 text-white font-black text-xs rounded-lg px-2.5 py-1 focus:outline-none focus:ring-2 focus:ring-amber-400 cursor-pointer max-w-full"
                        >
                          {myTrucks.map(t => {
                            const pkgCount = (packagesByTruckMap[t.id] || []).length;
                            const itemMatch = dispatchedItems.find(i => i.request.id === activeRequestForBid.id);
                            const hasBid = itemMatch?.fleetBids?.some(b => b.truckId === t.id);
                            return (
                              <option key={t.id} value={t.id}>
                                {t.name} ({t.cuisine || 'Food Truck'}) — {pkgCount} {pkgCount === 1 ? 'pkg' : 'pkgs'}{hasBid ? ' • Has Bid' : ''}
                              </option>
                            );
                          })}
                        </select>
                        <span className="text-[11px] text-neutral-400">
                          {activeExistingBid
                            ? `Editing existing ${activeExistingBid.status.toLowerCase()} bid ($${(activeExistingBid.totalBidAmount || 0).toLocaleString()})`
                            : 'Creating new separate bid for this truck'}
                        </span>
                      </div>
                    ) : (
                      <div className="text-xs font-black text-white mt-0.5 truncate">
                        {myTrucks.find(t => t.id === selectedTruckId)?.name || currentTruckName}
                      </div>
                    )}
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => {
                    setPackageModalInitialFilter(isPublicProposalModal ? 'PUBLIC_EVENT' : 'ALL');
                    setShowPackageCRUDModal(true);
                  }}
                  className={`px-2.5 py-1.5 bg-neutral-800 hover:bg-neutral-700 border rounded-lg text-[11px] font-bold transition-colors shrink-0 cursor-pointer inline-flex items-center gap-1.5 self-start sm:self-center ${
                    isPublicProposalModal
                      ? 'text-emerald-400 border-emerald-400/30'
                      : 'text-amber-400 border-amber-400/30'
                  }`}
                >
                  <Package className="w-3.5 h-3.5" />
                  <span>
                    {isPublicProposalModal
                      ? `Manage Public Event Menus (${publicEventMenus.length})`
                      : `Modify Truck Packages (${packages.length})`}
                  </span>
                </button>
              </div>

              {isPublicProposalModal ? (
                /* ============================================================= */
                /* DEDICATED PUBLIC EVENT PROPOSAL WINDOW                        */
                /* ============================================================= */
                <div className="space-y-3.5">
                  {/* Step 1: Response Mode Selector (Apply Free vs Minimum Sales Guarantee) */}
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                    <button
                      type="button"
                      disabled={isBidLocked}
                      onClick={() => setPublicResponseMode('APPLY_TO_ATTEND')}
                      className={`p-3.5 rounded-xl border-2 text-left transition-all cursor-pointer disabled:opacity-70 ${
                        publicResponseMode === 'APPLY_TO_ATTEND'
                          ? 'border-emerald-500 bg-emerald-50/80 ring-2 ring-emerald-400/30 shadow-xs'
                          : 'border-neutral-200 bg-white hover:border-emerald-300'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="inline-flex items-center gap-1.5 text-xs font-black uppercase tracking-wider text-emerald-900">
                          <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                          <span>Apply to Attend — No Cost ($0)</span>
                        </span>
                        <span className="px-2 py-0.5 rounded-full bg-emerald-600 text-white text-[10px] font-black">
                          $0 Host Fee
                        </span>
                      </div>
                      <p className="text-[11px] text-neutral-600 mt-1.5 leading-relaxed">
                        Apply to attend this public event at <strong>no cost to the organizer</strong>. Attendees purchase food &amp; drinks directly at your walk-up window.
                      </p>
                    </button>

                    <button
                      type="button"
                      disabled={isBidLocked}
                      onClick={() => setPublicResponseMode('MINIMUM_GUARANTEE')}
                      className={`p-3.5 rounded-xl border-2 text-left transition-all cursor-pointer disabled:opacity-70 ${
                        publicResponseMode === 'MINIMUM_GUARANTEE'
                          ? 'border-amber-500 bg-amber-50/80 ring-2 ring-amber-400/30 shadow-xs'
                          : 'border-neutral-200 bg-white hover:border-amber-300'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="inline-flex items-center gap-1.5 text-xs font-black uppercase tracking-wider text-amber-950">
                          <ShieldCheck className="w-4 h-4 text-amber-600" />
                          <span>Minimum Sales Guarantee Package</span>
                        </span>
                        <span className="px-2 py-0.5 rounded-full bg-amber-400 text-neutral-950 text-[10px] font-black">
                          Deposit Hold
                        </span>
                      </div>
                      <p className="text-[11px] text-neutral-600 mt-1.5 leading-relaxed">
                        Collect a <strong>refundable deposit hold</strong> upfront, and refund gross walk-up sales up to the minimum guarantee collected (excluding sales tax, tips &amp; merchant fees).
                      </p>
                    </button>
                  </div>

                  <div className="grid grid-cols-1 lg:grid-cols-12 gap-3.5 items-start">
                    {/* Left Column: Public Event Menu & Guarantee Configuration */}
                    <div className="lg:col-span-7 space-y-3 min-w-0">
                      {/* Saved Public Event Menu Picker */}
                      <div className="p-3 bg-emerald-50/60 border border-emerald-200 rounded-xl space-y-2">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <label className="text-[11px] font-bold text-emerald-950 uppercase tracking-wider flex items-center gap-1.5">
                            <Package className="w-3.5 h-3.5 text-emerald-600" />
                            <span>Select Public Event Menu Package</span>
                          </label>
                          <button
                            type="button"
                            onClick={() => {
                              setPackageModalInitialFilter('PUBLIC_EVENT');
                              setShowPackageCRUDModal(true);
                            }}
                            className="px-2.5 py-1 bg-white border border-emerald-300 text-[11px] text-emerald-900 font-bold rounded-lg hover:bg-emerald-100 cursor-pointer"
                          >
                            + Create / Edit Public Event Menus
                          </button>
                        </div>

                        <select
                          disabled={isBidLocked}
                          value={selectedPackageId}
                          onChange={(e) => handleApplyPackagePreset(e.target.value)}
                          className="w-full px-3 py-2 bg-white border border-emerald-300 rounded-lg text-xs font-bold text-neutral-900 cursor-pointer"
                        >
                          <option value="">
                            {publicEventMenus.length > 0
                              ? `-- Choose Saved Public Event Menu (${publicEventMenus.length} Public / ${packages.length} Total) --`
                              : `-- Choose Saved Menu (${packages.length}) or Create a Public Event Menu --`}
                          </option>
                          {sortedPublicDropdownPkgs.map((pkg) => {
                            const isPub = pkg.packageType === 'PUBLIC_EVENT';
                            const labelPrice = isPub
                              ? `$${Number(pkg.minimumGuaranteeAmount || 0).toLocaleString()} Min. Guarantee`
                              : `$${pkg.basePricePerPerson}/guest`;
                            return (
                              <option key={pkg.id} value={pkg.id}>
                                {isPub ? '🎪 [Public Event] ' : '🍽️ [Catering] '}
                                {pkg.packageName} ({labelPrice})
                              </option>
                            );
                          })}
                        </select>
                      </div>

                      {/* Minimum Sales Guarantee & Deposit Hold Panel (shown when MINIMUM_GUARANTEE selected) */}
                      {publicResponseMode === 'MINIMUM_GUARANTEE' && (
                        <div className="p-3.5 bg-amber-50/70 border border-amber-200 rounded-xl space-y-3">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <h4 className="text-[11px] font-black uppercase tracking-wider text-amber-950 flex items-center gap-1.5">
                              <DollarSign className="w-3.5 h-3.5 text-amber-600" />
                              <span>Minimum Guarantee &amp; Refundable Deposit Hold</span>
                            </h4>
                            {!isBidLocked && (
                              <button
                                type="button"
                                onClick={() => setPublicDepositHold(publicMinGuarantee)}
                                className="px-2 py-0.5 bg-amber-500 hover:bg-amber-400 text-neutral-950 rounded text-[10px] font-black cursor-pointer"
                              >
                                Match Deposit Hold = 100% Guarantee
                              </button>
                            )}
                          </div>

                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                            <div>
                              <label className="block text-[10px] font-bold text-amber-950 uppercase mb-1">
                                Minimum Sales Guarantee ($)
                              </label>
                              <div className="relative">
                                <DollarSign className="w-3.5 h-3.5 absolute left-2.5 top-2.5 text-neutral-400" />
                                <input
                                  type="number"
                                  min={0}
                                  step={50}
                                  disabled={isBidLocked}
                                  value={publicMinGuarantee}
                                  onChange={(e) => {
                                    const nextGuar = Math.max(0, Number(e.target.value) || 0);
                                    const wasMatched = publicDepositHold === publicMinGuarantee;
                                    setPublicMinGuarantee(nextGuar);
                                    if (wasMatched) setPublicDepositHold(nextGuar);
                                  }}
                                  className="w-full pl-7 pr-3 py-1.5 bg-white border border-amber-300 rounded-lg text-sm font-black text-neutral-900 font-mono"
                                />
                              </div>
                            </div>

                            <div>
                              <label className="block text-[10px] font-bold text-amber-950 uppercase mb-1">
                                Upfront Deposit Hold Collected ($)
                              </label>
                              <div className="relative">
                                <DollarSign className="w-3.5 h-3.5 absolute left-2.5 top-2.5 text-neutral-400" />
                                <input
                                  type="number"
                                  min={0}
                                  step={50}
                                  disabled={isBidLocked}
                                  value={publicDepositHold}
                                  onChange={(e) => setPublicDepositHold(Math.max(0, Number(e.target.value) || 0))}
                                  className="w-full pl-7 pr-3 py-1.5 bg-white border border-amber-300 rounded-lg text-sm font-black text-neutral-900 font-mono"
                                />
                              </div>
                            </div>
                          </div>

                          <div>
                            <label className="block text-[10px] font-bold text-amber-950 uppercase mb-1">
                              Deposit Hold &amp; Gross Sales Refund Terms (Shown to Host)
                            </label>
                            <textarea
                              rows={2}
                              disabled={isBidLocked}
                              value={publicGuaranteeTerms}
                              onChange={(e) => setPublicGuaranteeTerms(e.target.value)}
                              className="w-full p-2 bg-white border border-amber-200 rounded-lg text-xs text-neutral-800 resize-none"
                            />
                            <p className="text-[10px] text-amber-900 mt-1 font-semibold">
                              Gross walk-up sales are refunded back to the host up to the minimum guarantee collected — excluding sales tax, tips, and merchant fees.
                            </p>
                          </div>
                        </div>
                      )}

                      {/* Public Event Walk-Up Menu Items (For Host Review) */}
                      <div className="space-y-2 p-3 bg-white border border-neutral-200 rounded-xl">
                        <div className="flex items-center justify-between">
                          <div>
                            <span className="text-[11px] font-bold uppercase tracking-wider text-neutral-800 block">
                              Public Event Walk-Up Menu (Shown to Host)
                            </span>
                            <span className="text-[10px] text-neutral-500">
                              Menu items and walk-up window prices attendees will see on-site.
                            </span>
                          </div>
                          {!isBidLocked && (
                            <button
                              type="button"
                              onClick={handleAddLineItem}
                              className="inline-flex items-center gap-1 text-[11px] font-bold text-emerald-700 hover:text-emerald-900 cursor-pointer"
                            >
                              <Plus className="h-3.5 w-3.5" />
                              <span>Add Menu Dish</span>
                            </button>
                          )}
                        </div>

                        <div className="space-y-1.5 max-h-[210px] overflow-y-auto pr-1">
                          {lineItems.length === 0 ? (
                            <div className="p-3 text-center bg-neutral-50 border border-dashed border-neutral-300 rounded-xl space-y-1">
                              <p className="text-xs font-bold text-neutral-700">No Walk-Up Menu Items Added Yet</p>
                              <p className="text-[11px] text-neutral-500">
                                Select a saved Public Event Menu above or click <strong className="text-emerald-700">+ Add Menu Dish</strong>.
                              </p>
                            </div>
                          ) : (
                            lineItems.map((item, idx) => (
                              <div key={idx} className="p-2 bg-neutral-50 rounded-xl border border-neutral-200 space-y-1.5">
                                <div className="flex items-center gap-1.5">
                                  <select
                                    disabled={isBidLocked}
                                    value={item.category || 'entree'}
                                    onChange={(e) => handleUpdateLineItem(idx, 'category', e.target.value)}
                                    className="w-20 bg-white border border-neutral-300 rounded-md px-1.5 py-1 text-[11px] font-medium disabled:opacity-60"
                                  >
                                    <option value="entree">Entree</option>
                                    <option value="side">Side</option>
                                    <option value="drink">Drink</option>
                                    <option value="dessert">Dessert</option>
                                  </select>

                                  <input
                                    type="text"
                                    required
                                    disabled={isBidLocked}
                                    placeholder="Menu Dish Title (e.g. Grilled Smoked Gouda Sandwich)"
                                    value={item.title}
                                    onChange={(e) => handleUpdateLineItem(idx, 'title', e.target.value)}
                                    className="flex-1 min-w-0 bg-white border border-neutral-300 rounded-md px-2 py-1 text-xs text-neutral-800 font-medium disabled:opacity-60"
                                  />

                                  <div className="relative w-20 shrink-0">
                                    <span className="absolute left-2 top-1 text-[11px] text-neutral-400">$</span>
                                    <input
                                      type="number"
                                      min={0}
                                      step="any"
                                      disabled={isBidLocked}
                                      value={item.price === 0 ? '' : item.price}
                                      onChange={(e) => {
                                        const val = e.target.value === '' ? 0 : parseFloat(e.target.value);
                                        handleUpdateLineItem(idx, 'price', isNaN(val) ? 0 : val);
                                      }}
                                      placeholder="15.00"
                                      className="w-full pl-5 pr-1.5 py-1 bg-white border border-neutral-300 rounded-md text-xs font-bold text-neutral-800 disabled:opacity-60"
                                    />
                                  </div>

                                  {!isBidLocked && (
                                    <button
                                      type="button"
                                      onClick={() => handleRemoveLineItem(idx)}
                                      className="p-1 text-rose-500 hover:text-rose-700 cursor-pointer shrink-0"
                                    >
                                      <Trash2 className="h-3.5 w-3.5" />
                                    </button>
                                  )}
                                </div>

                                <input
                                  type="text"
                                  disabled={isBidLocked}
                                  placeholder="Ingredients, dietary options, or walk-up serving note..."
                                  value={item.description || ''}
                                  onChange={(e) => handleUpdateLineItem(idx, 'description', e.target.value)}
                                  className="w-full bg-white border border-neutral-200 rounded-md px-2 py-0.5 text-[11px] text-neutral-600 disabled:opacity-60"
                                />
                              </div>
                            ))
                          )}
                        </div>
                      </div>
                    </div>

                    {/* Right Column: Host Proposal Summary, Throughput & Notes */}
                    <div className="lg:col-span-5 space-y-3 min-w-0">
                      {/* Live Host View Financial Summary Card */}
                      <div className="p-4 bg-neutral-900 text-white rounded-xl space-y-3 border border-neutral-800">
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-[10px] font-black uppercase tracking-wider px-2 py-0.5 rounded bg-emerald-500/20 text-emerald-300 border border-emerald-500/30">
                            {publicResponseMode === 'APPLY_TO_ATTEND'
                              ? 'Walk-Up Application • No Cost'
                              : 'Minimum Sales Guarantee'}
                          </span>
                          <span className="text-[11px] text-neutral-400">
                            {activeRequestForBid.headcount} Est. Attendees
                          </span>
                        </div>

                        {publicResponseMode === 'APPLY_TO_ATTEND' ? (
                          <div className="space-y-1.5">
                            <div className="text-2xl font-black font-mono text-emerald-400">
                              $0.00 <span className="text-xs font-semibold text-neutral-300">Cost to Event Host</span>
                            </div>
                            <p className="text-xs text-neutral-300 leading-relaxed">
                              No deposit hold and no minimum guarantee. Guests pay individually at the window during the event.
                            </p>
                          </div>
                        ) : (
                          <div className="space-y-2.5">
                            <div className="flex items-baseline justify-between gap-2">
                              <div>
                                <span className="text-[10px] font-bold text-amber-400 uppercase block">
                                  Minimum Guarantee
                                </span>
                                <div className="text-2xl font-black font-mono text-amber-400">
                                  ${Number(publicMinGuarantee || 0).toLocaleString()}
                                </div>
                              </div>
                              <div className="text-right">
                                <span className="text-[10px] font-bold text-emerald-400 uppercase block">
                                  Deposit Hold Collected
                                </span>
                                <div className="text-xl font-black font-mono text-white">
                                  ${Number(publicDepositHold || 0).toLocaleString()}
                                </div>
                              </div>
                            </div>

                            <div className="p-2.5 bg-neutral-800/90 rounded-lg border border-neutral-700 text-[11px] text-neutral-200 space-y-1 leading-relaxed">
                              <p className="font-bold text-emerald-300">How the Deposit Hold &amp; Refund Works:</p>
                              <p>
                                • Host places a <strong>${Number(publicDepositHold || 0).toLocaleString()}</strong> deposit hold to secure the truck.
                              </p>
                              <p>
                                • Walk-up <strong>gross food &amp; beverage sales</strong> are refunded back to the host dollar-for-dollar up to <strong>${Number(publicMinGuarantee || 0).toLocaleString()}</strong>.
                              </p>
                              <p className="text-amber-300 font-semibold">
                                • Excludes sales tax, tips, and merchant processing fees.
                              </p>
                            </div>
                          </div>
                        )}
                      </div>

                      {/* Event Location & Serving Throughput */}
                      <div className="p-3 bg-slate-50 border border-slate-200 rounded-xl space-y-2.5">
                        <div>
                          <label className="block text-[10px] font-bold text-slate-700 uppercase tracking-wider mb-1">
                            Event Venue / Street Location
                          </label>
                          <input
                            type="text"
                            disabled={isBidLocked}
                            value={bidEventAddress}
                            onChange={(e) => setBidEventAddress(e.target.value)}
                            className="w-full bg-white border border-slate-300 rounded-lg px-2.5 py-1.5 text-xs font-semibold text-slate-800 disabled:opacity-60"
                          />
                        </div>

                        <div>
                          <label className="block text-[10px] font-bold text-slate-700 uppercase tracking-wider mb-1">
                            Walk-Up Window Speed (Guests / Hour)
                          </label>
                          <input
                            type="number"
                            min={30}
                            max={400}
                            disabled={isBidLocked}
                            value={servingsPerHour}
                            onChange={(e) => setServingsPerHour(parseInt(e.target.value) || 90)}
                            className="w-full bg-white border border-slate-300 rounded-lg px-2.5 py-1.5 text-xs font-semibold text-slate-800 disabled:opacity-60"
                          />
                        </div>
                      </div>

                      {/* Pitch & Setup Requirements */}
                      <div>
                        <label className="block text-[10px] font-bold text-neutral-700 uppercase tracking-wider mb-1">
                          Message, Truck Dimensions &amp; Setup Notes to Organizer
                        </label>
                        <textarea
                          rows={4}
                          disabled={isBidLocked}
                          value={proposalNotes}
                          onChange={(e) => setProposalNotes(e.target.value)}
                          placeholder="Share your truck footprint, generator/power setup, arrival window, and why guests love your menu..."
                          className="w-full bg-neutral-50 border border-neutral-300 rounded-lg p-2.5 text-xs text-neutral-800 disabled:opacity-60 resize-none"
                        />
                      </div>
                    </div>
                  </div>
                </div>
              ) : (
              /* Compact 2-Column Workspace so all sections fit comfortably on screen */
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-3.5 items-start">
                {/* Left Column: Package Tiers, Line Items & Add-Ons */}
                <div className="lg:col-span-7 space-y-3 min-w-0">
                  {/* Multi-Package Tier Builder & Saved Package Presets */}
                  {!isBidLocked && (
                    <div className="p-3 bg-amber-50/70 border border-amber-200 rounded-xl space-y-2.5">
                      <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-amber-200/70">
                        <div>
                          <label className="text-[11px] font-bold text-amber-950 uppercase tracking-wider flex items-center gap-1.5">
                            <Package className="w-3.5 h-3.5 text-amber-600" />
                            <span>Package Tier Options ({packageOptions.length} {packageOptions.length === 1 ? 'Tier' : 'Tiers'})</span>
                          </label>
                        </div>
                        <div className="flex flex-wrap items-center gap-1.5">
                          <select
                            value={tierPresetToAddId}
                            onChange={(e) => {
                              if (e.target.value === '__CUSTOM__') {
                                handleAddBidPackageTier(undefined);
                              } else if (e.target.value) {
                                handleAddBidPackageTier(e.target.value);
                              }
                            }}
                            className="px-2 py-1 bg-amber-500 hover:bg-amber-400 text-neutral-950 font-black rounded-lg text-[11px] cursor-pointer transition-colors max-w-[210px]"
                          >
                            <option value="">+ Add Tier Option...</option>
                            {packages.map(pkg => (
                              <option key={pkg.id} value={pkg.id}>
                                + Saved: {pkg.packageName} (${pkg.basePricePerPerson}/guest)
                              </option>
                            ))}
                            <option value="__CUSTOM__">+ Create Custom Named Tier</option>
                          </select>
                      <button
                        type="button"
                        onClick={() => {
                          setPackageModalInitialFilter('PRIVATE_CATERING');
                          setShowPackageCRUDModal(true);
                        }}
                        className="px-2 py-1 bg-white border border-amber-300 text-[11px] text-amber-900 font-bold rounded-lg hover:bg-amber-100 cursor-pointer"
                      >
                        Manage Packages
                      </button>
                        </div>
                      </div>

                      {/* Tier Option Cards */}
                      {packageOptions.length > 0 && (
                        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
                          {packageOptions.map((tier, idx) => {
                            const isActive = tier.id === activeTierId;
                            const tierRate = (tier.id === activeTierId ? baseLineItemsPerGuest : Number(tier.basePricePerPerson || 0));
                            return (
                              <div
                                key={tier.id}
                                onClick={() => handleSelectBidTier(tier.id)}
                                className={`p-2 rounded-lg border text-left transition-all cursor-pointer flex flex-col justify-between ${
                                  isActive
                                    ? 'bg-white border-amber-500 ring-2 ring-amber-400/40 shadow-2xs'
                                    : 'bg-white/80 border-amber-200 hover:bg-white'
                                }`}
                              >
                                <div>
                                  <div className="flex items-center justify-between gap-1 mb-0.5">
                                    <span className="text-[9px] font-extrabold uppercase tracking-wider px-1.5 py-0.5 rounded bg-neutral-900 text-amber-400 truncate">
                                      {tier.tierName || `Option ${idx + 1}`}
                                    </span>
                                    <div className="flex items-center gap-1 shrink-0">
                                      <button
                                        type="button"
                                        onClick={(ev) => {
                                          ev.stopPropagation();
                                          handleUpdateBidTierField(tier.id, { isRecommended: true });
                                        }}
                                        className={`px-1 py-0.5 rounded text-[9px] font-bold border cursor-pointer ${
                                          tier.isRecommended
                                            ? 'bg-emerald-100 text-emerald-800 border-emerald-300'
                                            : 'bg-neutral-100 text-neutral-500 border-neutral-200'
                                        }`}
                                      >
                                        {tier.isRecommended ? '★ Default' : 'Default'}
                                      </button>
                                      {packageOptions.length > 1 && (
                                        <button
                                          type="button"
                                          onClick={(ev) => {
                                            ev.stopPropagation();
                                            handleRemoveBidTier(tier.id);
                                          }}
                                          className="p-0.5 text-neutral-400 hover:text-rose-600 cursor-pointer"
                                          title="Remove tier option"
                                        >
                                          <Trash2 className="w-3 h-3" />
                                        </button>
                                      )}
                                    </div>
                                  </div>
                                  <p className="text-[11px] font-bold text-neutral-900 truncate">{tier.packageName}</p>
                                </div>
                                <div className="mt-1.5 pt-1 border-t border-neutral-100 flex items-baseline justify-between font-mono tabular-nums">
                                  <span className="text-[11px] font-black text-amber-800">${tierRate.toFixed(2)}/g</span>
                                  <span className="text-[10px] font-bold text-neutral-500">${(tierRate * headcountForCalc).toLocaleString()}</span>
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      )}

                      {/* Active Tier Naming & Quick-Fill Controls */}
                      {(() => {
                        const activeTier = packageOptions.find(opt => opt.id === activeTierId) || packageOptions[0];
                        if (!activeTier) return null;
                        return (
                          <div className="bg-white p-2.5 rounded-lg border border-amber-200/80 grid grid-cols-1 sm:grid-cols-3 gap-2">
                            <div>
                              <label className="block text-[9px] font-bold text-neutral-600 uppercase mb-0.5">
                                Tier Name
                              </label>
                              <input
                                type="text"
                                value={activeTier.tierName || ''}
                                onChange={(e) => handleUpdateBidTierField(activeTier.id, { tierName: e.target.value })}
                                placeholder="e.g., Silver Tier, Gold VIP..."
                                className="w-full px-2 py-1 bg-neutral-50 border border-neutral-300 rounded-md text-xs font-bold text-neutral-900 focus:bg-white"
                              />
                            </div>
                            <div>
                              <label className="block text-[9px] font-bold text-neutral-600 uppercase mb-0.5">
                                Package Title
                              </label>
                              <input
                                type="text"
                                value={activeTier.packageName || ''}
                                onChange={(e) => handleUpdateBidTierField(activeTier.id, { packageName: e.target.value })}
                                placeholder="e.g., Signature Street Taco Bar"
                                className="w-full px-2 py-1 bg-neutral-50 border border-neutral-300 rounded-md text-xs font-bold text-neutral-900 focus:bg-white"
                              />
                            </div>
                            <div>
                              <label className="block text-[9px] font-bold text-neutral-600 uppercase mb-0.5 truncate">
                                Load Saved Package
                              </label>
                              <select
                                value={selectedPackageId}
                                onChange={(e) => handleApplyPackagePreset(e.target.value)}
                                className="w-full px-2 py-1 bg-amber-50 border border-amber-300 rounded-md text-xs font-bold text-amber-950 cursor-pointer"
                              >
                                <option value="">-- Saved ({packages.length}) --</option>
                                {packages.map(pkg => (
                                  <option key={pkg.id} value={pkg.id}>
                                    {pkg.packageName} (${pkg.basePricePerPerson}/guest)
                                  </option>
                                ))}
                              </select>
                            </div>
                          </div>
                        );
                      })()}
                    </div>
                  )}

                  {/* Line Items Builder */}
                  <div className="space-y-2 p-3 bg-white border border-neutral-200 rounded-xl">
                    <div className="flex items-center justify-between">
                      <span className="text-[11px] font-bold uppercase tracking-wider text-neutral-700">
                        Line-Item Menu Breakdown (Per Guest Rate)
                      </span>
                      {!isBidLocked && (
                        <button
                          type="button"
                          onClick={handleAddLineItem}
                          className="inline-flex items-center gap-1 text-[11px] font-bold text-amber-700 hover:text-amber-900 cursor-pointer"
                        >
                          <Plus className="h-3.5 w-3.5" />
                          <span>Add Line Item</span>
                        </button>
                      )}
                    </div>

                    <div className="space-y-1.5 max-h-[165px] overflow-y-auto pr-1">
                      {lineItems.length === 0 ? (
                        <div className="p-3 text-center bg-neutral-50 border border-dashed border-neutral-300 rounded-xl space-y-1">
                          <p className="text-xs font-bold text-neutral-700">No Line Items Added Yet</p>
                          <p className="text-[11px] text-neutral-500">
                            Select a saved menu package above or click <strong className="text-amber-700 font-bold">+ Add Line Item</strong>.
                          </p>
                        </div>
                      ) : (
                        lineItems.map((item, idx) => (
                          <div key={idx} className="p-2 bg-neutral-50 rounded-xl border border-neutral-200 space-y-1.5">
                            <div className="flex items-center gap-1.5">
                              <select
                                disabled={isBidLocked}
                                value={item.category || 'entree'}
                                onChange={(e) => handleUpdateLineItem(idx, 'category', e.target.value)}
                                className="w-20 bg-white border border-neutral-300 rounded-md px-1.5 py-1 text-[11px] font-medium disabled:opacity-60"
                              >
                                <option value="entree">Entree</option>
                                <option value="side">Side</option>
                                <option value="drink">Drink</option>
                                <option value="dessert">Dessert</option>
                                <option value="service">Service</option>
                              </select>

                              <input
                                type="text"
                                required
                                disabled={isBidLocked}
                                placeholder="Menu Item Title (e.g. Signature Tacos / Bulgogi Bowl)"
                                value={item.title}
                                onChange={(e) => handleUpdateLineItem(idx, 'title', e.target.value)}
                                className="flex-1 min-w-0 bg-white border border-neutral-300 rounded-md px-2 py-1 text-xs text-neutral-800 font-medium disabled:opacity-60"
                              />

                              <div className="relative w-20 shrink-0">
                                <span className="absolute left-2 top-1 text-[11px] text-neutral-400">$</span>
                                <input
                                  type="number"
                                  min={0}
                                  step="any"
                                  disabled={isBidLocked}
                                  value={item.price === 0 ? '' : item.price}
                                  onChange={(e) => {
                                    const val = e.target.value === '' ? 0 : parseFloat(e.target.value);
                                    handleUpdateLineItem(idx, 'price', isNaN(val) ? 0 : val);
                                  }}
                                  placeholder="0.00"
                                  className="w-full pl-5 pr-1.5 py-1 bg-white border border-neutral-300 rounded-md text-xs font-bold text-neutral-800 disabled:opacity-60"
                                />
                              </div>

                              {!isBidLocked && (
                                <button
                                  type="button"
                                  onClick={() => handleRemoveLineItem(idx)}
                                  className="p-1 text-rose-500 hover:text-rose-700 cursor-pointer shrink-0"
                                >
                                  <Trash2 className="h-3.5 w-3.5" />
                                </button>
                              )}
                            </div>

                            <input
                              type="text"
                              disabled={isBidLocked}
                              placeholder="Description of ingredients, toppings, or accommodations..."
                              value={item.description || ''}
                              onChange={(e) => handleUpdateLineItem(idx, 'description', e.target.value)}
                              className="w-full bg-white border border-neutral-200 rounded-md px-2 py-0.5 text-[11px] text-neutral-600 disabled:opacity-60"
                            />
                          </div>
                        ))
                      )}
                    </div>
                  </div>

                  {/* Proposed Optional Add-On Upgrades Section */}
                  <div className="space-y-2 bg-amber-50/40 p-3 rounded-xl border border-amber-200/60">
                    <div className="flex items-center justify-between gap-2">
                      <div>
                        <h4 className="text-[11px] font-bold uppercase tracking-wider text-amber-900 flex items-center gap-1.5">
                          <PlusCircle className="w-3.5 h-3.5 text-amber-600" />
                          <span>Package Add-Ons & Client Upsells</span>
                        </h4>
                      </div>
                      {!isBidLocked && (
                        <button
                          type="button"
                          onClick={handleAddOptionalAddOn}
                          className="inline-flex items-center gap-1 px-2 py-1 bg-neutral-900 hover:bg-neutral-800 text-amber-400 rounded-md text-[10px] font-bold transition-colors cursor-pointer shrink-0"
                        >
                          <Plus className="w-3 h-3" />
                          <span>Add Upgrade</span>
                        </button>
                      )}
                    </div>

                    <div className="space-y-1.5 max-h-[145px] overflow-y-auto pr-1">
                      {optionalAddOns.map((addon, idx) => {
                        const isPreIncluded = addon.inclusionMode === 'INCLUDED' || Boolean(addon.isDefaultIncluded);
                        return (
                          <div key={addon.id || idx} className="grid grid-cols-1 sm:grid-cols-12 gap-1.5 bg-white p-2 rounded-lg border border-neutral-200 items-center">
                            <div className="sm:col-span-3">
                              <input
                                type="text"
                                disabled={isBidLocked}
                                value={addon.name}
                                onChange={(e) => handleUpdateOptionalAddOn(idx, 'name', e.target.value)}
                                placeholder="Add-on (e.g. Drinks)"
                                className="w-full text-[11px] font-bold px-1.5 py-1 border border-neutral-300 rounded-md disabled:opacity-60"
                              />
                            </div>
                            <div className="sm:col-span-2">
                              <select
                                disabled={isBidLocked}
                                value={addon.category || 'Side'}
                                onChange={(e) => handleUpdateOptionalAddOn(idx, 'category', e.target.value)}
                                className="w-full text-[10px] font-bold px-1 py-1 border border-neutral-300 rounded-md uppercase disabled:opacity-60"
                              >
                                <option value="Drink">Drink</option>
                                <option value="Side">Side</option>
                                <option value="Dessert">Dessert</option>
                                <option value="Service">Service</option>
                              </select>
                            </div>
                            <div className="sm:col-span-2 relative">
                              <DollarSign className="w-3 h-3 absolute left-1 top-2 text-neutral-400" />
                              <input
                                type="number"
                                step="0.5"
                                disabled={isBidLocked}
                                value={addon.pricePerUnit}
                                onChange={(e) => handleUpdateOptionalAddOn(idx, 'pricePerUnit', Number(e.target.value))}
                                className="w-full text-[11px] font-bold font-mono tabular-nums pl-4 pr-1 py-1 border border-neutral-300 rounded-md disabled:opacity-60"
                              />
                            </div>
                            <div className="sm:col-span-2">
                              <select
                                disabled={isBidLocked}
                                value={(addon.unitLabel || '').toLowerCase().includes('flat') ? 'flat fee' : 'per person'}
                                onChange={(e) => handleUpdateOptionalAddOn(idx, 'unitLabel', e.target.value)}
                                className="w-full text-[10px] font-bold px-1 py-1 border border-neutral-300 rounded-md disabled:opacity-60"
                              >
                                <option value="per person">Per Guest</option>
                                <option value="flat fee">Flat Fee</option>
                              </select>
                            </div>
                            <div className="sm:col-span-2">
                              <select
                                disabled={isBidLocked}
                                value={isPreIncluded ? 'INCLUDED' : 'OPTIONAL_UPSELL'}
                                onChange={(e) => {
                                  handleUpdateOptionalAddOn(idx, 'inclusionMode', e.target.value);
                                  handleUpdateOptionalAddOn(idx, 'isDefaultIncluded', e.target.value === 'INCLUDED');
                                }}
                                className={`w-full text-[10px] font-bold px-1 py-1 rounded-md border ${
                                  isPreIncluded
                                    ? 'bg-emerald-600 text-white border-emerald-700'
                                    : 'bg-amber-400 text-neutral-950 border-amber-500'
                                }`}
                              >
                                <option value="OPTIONAL_UPSELL">Upsell</option>
                                <option value="INCLUDED">Included</option>
                              </select>
                            </div>
                            <div className="sm:col-span-1 text-right">
                              {!isBidLocked && (
                                <button
                                  type="button"
                                  onClick={() => handleRemoveOptionalAddOn(idx)}
                                  className="p-1 text-neutral-400 hover:text-rose-600 rounded-md transition-colors cursor-pointer"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              )}
                            </div>
                          </div>
                        );
                      })}
                      {optionalAddOns.length === 0 && (
                        <p className="text-[11px] text-neutral-400 italic">No custom add-on upgrades configured yet.</p>
                      )}
                    </div>
                  </div>
                </div>

                {/* Right Column: Live Totals, Venue/Tax, Operations & Pitch Notes */}
                <div className="lg:col-span-5 space-y-3 min-w-0">
                  {/* Financial Calculation Banner */}
                  <div className="p-3.5 bg-neutral-900 text-white rounded-xl space-y-2">
                    <div className="flex items-center justify-between gap-3">
                      <div>
                        <span className="text-[10px] font-bold text-amber-400 block uppercase tracking-wider">Rate Per Guest</span>
                        <div className="text-lg font-bold font-mono text-white">${perGuestTotal.toFixed(2)}<span className="text-xs font-normal text-neutral-400"> / guest</span></div>
                      </div>

                      <div className="text-right">
                        <span className="text-[10px] font-bold text-amber-400 block uppercase tracking-wider">Subtotal ({activeRequestForBid.headcount} Guests)</span>
                        <div className="text-xl font-black font-mono text-amber-400">${(calculatedEventTotal || 0).toLocaleString()}</div>
                      </div>
                    </div>
                    <div className="pt-2 border-t border-neutral-800 flex items-center justify-between text-[11px] font-mono">
                      <span className="text-neutral-400">
                        Est. Tax ({bidTaxResolution?.combinedRatePct || 10.1}%): <strong className="text-neutral-200">${((calculatedEventTotal * (bidTaxResolution?.combinedRatePct || 10.1)) / 100).toFixed(2)}</strong>
                      </span>
                      <span className="text-emerald-400 font-bold">
                        Total: ${(calculatedEventTotal + ((calculatedEventTotal * (bidTaxResolution?.combinedRatePct || 10.1)) / 100)).toFixed(2)}
                      </span>
                    </div>
                  </div>

                  {/* Event Service Address & Sales Tax Resolution */}
                  <div className="p-3 bg-slate-50 border border-slate-200 rounded-xl space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <label className="text-[11px] font-bold text-slate-800 uppercase tracking-wider flex items-center gap-1.5">
                        <MapPin className="h-3.5 w-3.5 text-rose-500" />
                        <span>Venue &amp; Sales Tax</span>
                      </label>
                      <button
                        type="button"
                        onClick={() => refreshBidTaxRate()}
                        disabled={taxResolving}
                        className="px-2 py-0.5 text-[10px] font-bold text-indigo-600 hover:text-indigo-800 bg-indigo-50 hover:bg-indigo-100 border border-indigo-200 rounded-md transition-colors inline-flex items-center gap-1 disabled:opacity-50 cursor-pointer"
                        title="Refresh sales tax rate from WA DOR for this location"
                      >
                        <RefreshCw className={`w-3 h-3 ${taxResolving ? 'animate-spin' : ''}`} />
                        <span>Refresh Rate</span>
                      </button>
                    </div>

                    <input
                      type="text"
                      disabled={isBidLocked}
                      value={bidEventAddress}
                      onChange={(e) => setBidEventAddress(e.target.value)}
                      placeholder="e.g. 500 108th Ave NE, Bellevue, WA 98004"
                      className="w-full bg-white border border-slate-300 rounded-lg px-2.5 py-1.5 text-xs font-semibold text-slate-800 disabled:opacity-60 focus:ring-2 focus:ring-amber-500 focus:outline-none"
                    />

                    {/* Live Tax Jurisdiction Badge */}
                    <div className="flex flex-wrap items-center justify-between gap-1.5 px-2.5 py-1.5 bg-white border border-slate-200 rounded-lg text-[11px]">
                      <span className="px-1.5 py-0.5 bg-indigo-50 border border-indigo-200 text-indigo-700 font-bold rounded text-[10px] uppercase tracking-wider">
                        {bidTaxResolution?.taxCode ? `WA DOR #${bidTaxResolution.taxCode}` : 'WA Sales Tax'}
                      </span>
                      <span className="font-semibold text-slate-700 truncate">
                        {bidTaxResolution?.jurisdictionName || 'Resolved Location'} ({bidTaxResolution?.combinedRatePct || 10.1}%)
                      </span>
                    </div>
                  </div>

                  {/* Operational Speed & Deposit */}
                  <div className="grid grid-cols-2 gap-2.5">
                    <div>
                      <label className="block text-[10px] font-bold text-neutral-700 uppercase tracking-wider mb-1">
                        Serving Speed (Guests/Hr)
                      </label>
                      <input
                        type="number"
                        min={30}
                        max={300}
                        disabled={isBidLocked}
                        value={servingsPerHour}
                        onChange={(e) => setServingsPerHour(parseInt(e.target.value) || 80)}
                        className="w-full bg-neutral-50 border border-neutral-300 rounded-lg px-2.5 py-1.5 text-xs font-semibold disabled:opacity-60"
                      />
                    </div>

                    <div>
                      <label className="block text-[10px] font-bold text-neutral-700 uppercase tracking-wider mb-1">
                        Deposit Required (%)
                      </label>
                      <input
                        type="number"
                        min={10}
                        max={50}
                        disabled={isBidLocked}
                        value={depositPct}
                        onChange={(e) => setDepositPct(parseInt(e.target.value) || 25)}
                        className="w-full bg-neutral-50 border border-neutral-300 rounded-lg px-2.5 py-1.5 text-xs font-semibold disabled:opacity-60"
                      />
                    </div>
                  </div>

                  {/* Pitch Notes */}
                  <div>
                    <label className="block text-[10px] font-bold text-neutral-700 uppercase tracking-wider mb-1">
                      Proposal Pitch &amp; Service Notes to Event Host
                    </label>
                    <textarea
                      rows={3}
                      disabled={isBidLocked}
                      value={proposalNotes}
                      onChange={(e) => setProposalNotes(e.target.value)}
                      className="w-full bg-neutral-50 border border-neutral-300 rounded-lg p-2 text-xs text-neutral-800 disabled:opacity-60 resize-none"
                    />
                  </div>
                </div>
              </div>
              )}
            </div>

            {/* Pinned Footer */}
            <div className="shrink-0 flex items-center justify-between px-4 py-3 sm:px-5 border-t border-neutral-100 bg-neutral-50/80">
              <button
                type="button"
                onClick={() => setActiveRequestForBid(null)}
                className="px-3.5 py-2 text-xs font-semibold text-neutral-600 hover:text-neutral-900 cursor-pointer"
              >
                Close
              </button>

              {!isBidLocked && (
                <div className="flex items-center gap-2.5">
                  <button
                    type="button"
                    disabled={savingDraft || submittingBid}
                    onClick={() => handleSaveBid(true)}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-white hover:bg-neutral-100 border border-neutral-200 text-neutral-800 rounded-xl text-xs font-bold transition-colors disabled:opacity-50 cursor-pointer"
                  >
                    <Save className="h-3.5 w-3.5" />
                    <span>{savingDraft ? 'Saving Draft...' : 'Save as Draft'}</span>
                  </button>

                  <button
                    type="button"
                    disabled={submittingBid || savingDraft}
                    onClick={() => handleSaveBid(false)}
                    className={`inline-flex items-center gap-1.5 px-5 py-2 rounded-xl text-xs font-black shadow-sm transition-all disabled:opacity-50 active:scale-95 cursor-pointer ${
                      isPublicProposalModal && publicResponseMode === 'APPLY_TO_ATTEND'
                        ? 'bg-emerald-500 hover:bg-emerald-400 text-neutral-950'
                        : 'bg-amber-500 hover:bg-amber-400 text-neutral-950'
                    }`}
                  >
                    {submittingBid ? <RefreshCw className="h-3.5 w-3.5 animate-spin" /> : <Send className="h-3.5 w-3.5" />}
                    <span>
                      {isPublicProposalModal
                        ? publicResponseMode === 'APPLY_TO_ATTEND'
                          ? 'Submit Application to Attend ($0)'
                          : `Submit $${Number(publicMinGuarantee || 0).toLocaleString()} Minimum Guarantee`
                        : 'Submit Official Proposal'}
                    </span>
                  </button>
                </div>
              )}
            </div>
          </div>
        </div>
        );
      })()}

      {/* Dedicated RFP Inquiry Clarifying Questions Modal */}
      {inquiryModalRequest && (
        <RFPInquiryMessagingModal
          isOpen={!!inquiryModalRequest}
          onClose={() => setInquiryModalRequest(null)}
          request={inquiryModalRequest}
          truckId={currentTruckId}
          truckName={currentTruckName}
          onOpenProposalBuilder={(req) => {
            const existing = dispatchedItems.find(i => i.request.id === req.id)?.existingBid;
            openBidEditor(req, existing);
          }}
          onMessageSent={() => {
            loadData();
          }}
        />
      )}

      {/* Auto RFP Inquiry Message Pop-Up */}
      {autoPromptRequest && (
        <AutoRFPInquiryPromptModal
          isOpen={!!autoPromptRequest}
          onClose={() => setAutoPromptRequest(null)}
          request={autoPromptRequest}
          truckId={currentTruckId}
          truckName={currentTruckName}
          onOpenFullChat={() => {
            const req = autoPromptRequest;
            setAutoPromptRequest(null);
            setInquiryModalRequest(req);
          }}
        />
      )}

      {/* Saved Menu Packages CRUD Manager Modal */}
      {showPackageCRUDModal && (
        <SavedPackagesCRUDManager
          isOpen={showPackageCRUDModal}
          initialPackageTypeFilter={packageModalInitialFilter}
          onClose={() => {
            setShowPackageCRUDModal(false);
            loadData(selectedTruckId || currentTruckId);
          }}
          truckId={selectedTruckId || currentTruckId}
          truckName={myTrucks.find(t => t.id === (selectedTruckId || currentTruckId))?.name || currentTruckName}
          trucks={myTrucks}
          onSelectTruck={(nextTid) => {
            if (activeRequestForBid) {
              handleProposalTruckChange(nextTid);
            } else {
              handleSelectActiveTruck(nextTid);
            }
          }}
          onSelectPackageForBid={activeRequestForBid ? (pkg) => {
            const normalized = cateringService.normalizeMenuPackagePricing(pkg);
            if (pkg.truckId && pkg.truckId !== selectedTruckId) {
              setSelectedTruckId(pkg.truckId);
            }
            setPackages(prev => {
              const map = new Map(prev.map(p => [p.id, p]));
              map.set(normalized.id, normalized);
              return Array.from(map.values());
            });
            setSelectedPackageId(normalized.id);
            const { items: clonedItems, baseRate: computedRate } = resolveNormalizedPackageItems(normalized);
            setLineItems(clonedItems);
            setServingsPerHour(normalized.estimatedServingRatePerHour || 85);
            setDepositPct(normalized.depositPercentage || 25);
            setDietaryCovered(normalized.dietaryFlags || []);
            if (isPublicEventRequest(activeRequestForBid) || normalized.packageType === 'PUBLIC_EVENT') {
              const guarAmt = Number(normalized.minimumGuaranteeAmount) || publicMinGuarantee || 1500;
              const holdAmt = Number(normalized.depositHoldAmount ?? guarAmt) || guarAmt;
              setPublicMinGuarantee(guarAmt);
              setPublicDepositHold(holdAmt);
              if (normalized.guaranteeRefundPolicy) {
                setPublicGuaranteeTerms(normalized.guaranteeRefundPolicy);
              }
            }
            setPackageOptions(prev => prev.map(opt => opt.id === activeTierId ? {
              ...opt,
              packageId: normalized.id,
              packageName: normalized.packageName,
              description: normalized.description || clonedItems.map(li => li.title).join(', '),
              basePricePerPerson: computedRate,
              lineItems: clonedItems,
              optionalAddOns: normalized.optionalAddOns || [],
            } : opt));
            setShowPackageCRUDModal(false);
            loadData(pkg.truckId || selectedTruckId || currentTruckId);
          } : undefined}
        />
      )}

      {/* Change Order Modal */}
      {changeOrderTarget && (
        <ChangeOrderModal
          isOpen={!!changeOrderTarget}
          onClose={() => {
            setChangeOrderTarget(null);
            loadData();
          }}
          request={changeOrderTarget.request}
          bid={changeOrderTarget.bid}
          viewerRole="VENDOR"
          onSuccess={() => {
            setChangeOrderTarget(null);
            loadData();
            setFeedback({ type: 'success', message: 'Contract Change Order submitted for client approval!' });
            setTimeout(() => setFeedback(null), 5000);
          }}
        />
      )}

      {/* Visual Invoice Customizer Modal */}
      {showInvoiceCustomizer && (
        <InvoiceVisualCustomizerModal
          isOpen={showInvoiceCustomizer}
          onClose={() => setShowInvoiceCustomizer(false)}
          truckId={currentTruckId}
          truckName={currentTruckName}
        />
      )}

      {/* Anonymous RFP Clarification Messaging Drawer */}
      <CateringRFPMessagingDrawer
        isOpen={!!messagingReq}
        onClose={() => setMessagingReq(null)}
        requestId={messagingReq?.id || ''}
        requestTitle={messagingReq ? `${messagingReq.eventType} (${messagingReq.clientName})` : ''}
        senderType="VENDOR"
        senderId={currentTruckId}
        senderDisplayName={currentTruckName}
      />

      {/* Official Catering Invoice PDF Modal */}
      <CateringInvoiceModal
        isOpen={!!viewInvoice}
        onClose={() => setViewInvoice(null)}
        invoice={viewInvoice}
        viewerRole="OWNER"
        allowCustomize={true}
        onInvoiceUpdated={(updated) => {
          setViewInvoice(updated);
          if (!(updated as any)._isUnsavedDraft) {
            setInvoicesMap(prev => ({
              ...prev,
              ...(updated.requestId ? { [updated.requestId]: updated } : {}),
              ...(updated.bidId ? { [updated.bidId]: updated } : {}),
              [updated.id]: updated,
            }));
          }
          if (updated.bidId) {
            setManualQuotes(prev => prev.map(q => {
              if (q.id === updated.bidId) {
                return {
                  ...q,
                  isSentToSquare: updated.isSentToSquare || Boolean(updated.externalInvoiceId || (updated as any).squareInvoiceId),
                  squareInvoiceId: (updated as any).squareInvoiceId || updated.externalInvoiceId || q.squareInvoiceId,
                  squarePaymentUrl: (updated as any).squarePaymentUrl || updated.externalPaymentUrl || q.squarePaymentUrl,
                  externalPaymentUrl: updated.externalPaymentUrl || (updated as any).squarePaymentUrl || q.externalPaymentUrl,
                  status: (updated.status === 'PAID_IN_FULL' || updated.status === 'paid') ? 'ACCEPTED' : (q.status || 'SENT')
                };
              }
              return q;
            }));
          }
        }}
      />

      {/* Driver & Host Run of Show Operational Modal */}
      {runOfShowInvoice && (
        <RunOfShowModal
          isOpen={!!runOfShowInvoice}
          onClose={() => setRunOfShowInvoice(null)}
          invoice={runOfShowInvoice}
        />
      )}

      {/* Contract Cancellation Review Desk Modal */}
      {cancellationReviewTarget && (
        <CateringCancellationReviewModal
          isOpen={!!cancellationReviewTarget}
          onClose={() => {
            setCancellationReviewTarget(null);
            clearDeepLinkParams();
          }}
          request={cancellationReviewTarget.request}
          bid={cancellationReviewTarget.bid}
          activeVendorId={cancellationReviewTarget.bid?.truckId || currentTruckId}
          onCompleted={async (result) => {
            const resolvedReqId = cancellationReviewTarget.request.id;
            setCancellationReviewTarget(null);
            clearDeepLinkParams();
            if (selectedDetailItem && selectedDetailItem.request.id === resolvedReqId) {
              setSelectedDetailItem(null);
            }
            if (result?.message) {
              setFeedback({
                type: 'success',
                message: `${result.message} (Status: ${result.finalStatus})`,
              });
            }
            await loadData();
          }}
        />
      )}

      {/* Decline / Pass RFP Confirmation Overlay Modal */}
      {declineConfirmReqId && (
        <div className="fixed inset-0 bg-neutral-950/70 backdrop-blur-xs flex items-center justify-center p-4 z-50 animate-in fade-in duration-150">
          <div className="bg-white border border-neutral-200 rounded-3xl p-6 sm:p-7 w-full max-w-md space-y-4 shadow-2xl">
            <div className="flex items-center gap-3 text-amber-600">
              <div className="p-3 bg-amber-100 rounded-2xl">
                <XCircle className="w-6 h-6" />
              </div>
              <div>
                <h3 className="text-lg font-black text-neutral-900 font-serif">Decline / Pass on RFP</h3>
                <p className="text-xs text-neutral-500 font-sans">Moves to Declined Tab for Truck</p>
              </div>
            </div>
            <p className="text-xs text-neutral-600 leading-relaxed font-sans">
              Passing on this RFP will remove it from your active marketplace feed and move it to your <strong>Declined / Passed</strong> tab. The Foodie host will still keep their event brief and can see which trucks passed.
            </p>

            <div className="space-y-1.5">
              <label className="text-[11px] font-bold text-neutral-700 block">Optional Reason for Host:</label>
              <input
                type="text"
                placeholder="e.g. Date conflict, outside service radius, fully booked..."
                value={declineReasonText}
                onChange={e => setDeclineReasonText(e.target.value)}
                className="w-full px-3 py-2 bg-neutral-50 border border-neutral-200 rounded-xl text-xs text-neutral-900 focus:bg-white focus:outline-none focus:ring-2 focus:ring-amber-500"
              />
            </div>

            <div className="flex justify-end gap-3 pt-2">
              <button
                disabled={decliningReqId === declineConfirmReqId}
                onClick={() => { setDeclineConfirmReqId(null); setDeclineReasonText(''); }}
                className="px-4 py-2 bg-neutral-100 hover:bg-neutral-200 text-neutral-700 rounded-xl font-bold text-xs transition-colors cursor-pointer border-none"
              >
                Cancel
              </button>
              <button
                disabled={decliningReqId === declineConfirmReqId}
                onClick={() => handleDeclineRfp(declineConfirmReqId, declineReasonText)}
                className="px-4 py-2 bg-amber-500 hover:bg-amber-600 disabled:opacity-50 text-neutral-950 font-black rounded-xl text-xs transition-colors shadow-sm cursor-pointer border-none flex items-center gap-1.5"
              >
                {decliningReqId === declineConfirmReqId ? (
                  <>
                    <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                    <span>Declining...</span>
                  </>
                ) : (
                  <>
                    <XCircle className="w-3.5 h-3.5" />
                    <span>Pass / Decline RFP</span>
                  </>
                )}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Delete RFP Confirmation Overlay Modal */}
      {deleteConfirmReqId && (
        <div className="fixed inset-0 bg-neutral-950/70 backdrop-blur-xs flex items-center justify-center p-4 z-50 animate-in fade-in duration-150">
          <div className="bg-white border border-neutral-200 rounded-3xl p-6 sm:p-7 w-full max-w-md space-y-4 shadow-2xl">
            <div className="flex items-center gap-3 text-rose-600">
              <div className="p-3 bg-rose-100 rounded-2xl">
                <Trash2 className="w-6 h-6" />
              </div>
              <div>
                <h3 className="text-lg font-black text-neutral-900 font-serif">Delete Catering RFP</h3>
                <p className="text-xs text-neutral-500 font-sans">Irreversible Action</p>
              </div>
            </div>
            <p className="text-xs text-neutral-600 leading-relaxed font-sans">
              Are you sure you want to permanently delete this catering RFP? All associated proposals, bids, dispatches, and clarification chats will be completely removed from the platform.
            </p>
            <div className="flex justify-end gap-3 pt-2">
              <button
                disabled={deletingReqId === deleteConfirmReqId}
                onClick={() => setDeleteConfirmReqId(null)}
                className="px-4 py-2 bg-neutral-100 hover:bg-neutral-200 text-neutral-700 rounded-xl font-bold text-xs transition-colors cursor-pointer border-none"
              >
                Cancel
              </button>
              <button
                disabled={deletingReqId === deleteConfirmReqId}
                onClick={() => handleDeleteRfp(deleteConfirmReqId)}
                className="px-4 py-2 bg-rose-600 hover:bg-rose-700 disabled:opacity-50 text-white rounded-xl font-bold text-xs transition-colors shadow-sm cursor-pointer border-none flex items-center gap-1.5"
              >
                {deletingReqId === deleteConfirmReqId ? (
                  <>
                    <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                    <span>Deleting...</span>
                  </>
                ) : (
                  <>
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>Permanently Delete</span>
                  </>
                )}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Cancel Event Bid Confirmation Modal (Removes from Owner RFP Pipeline) */}
      {cancelBidTarget && (
        <div className="fixed inset-0 bg-neutral-950/70 backdrop-blur-xs flex items-center justify-center p-4 z-50 animate-in fade-in duration-150">
          <div className="bg-white border border-neutral-200 rounded-3xl p-6 sm:p-7 w-full max-w-md space-y-4 shadow-2xl">
            <div className="flex items-center gap-3 text-rose-600">
              <div className="p-3 bg-rose-100 rounded-2xl">
                <XCircle className="w-6 h-6" />
              </div>
              <div>
                <h3 className="text-lg font-black text-neutral-900 font-serif">Cancel Event Bid</h3>
                <p className="text-xs text-neutral-500 font-sans">Removes from Your Truck's RFP Pipeline</p>
              </div>
            </div>
            <p className="text-xs text-neutral-600 leading-relaxed font-sans">
              Are you sure you want to cancel your event bid for <strong>{cancelBidTarget.eventTitle || 'this catering RFP'}</strong>? This will withdraw your truck's bid and remove this RFP from your food truck's RFP pipeline.
            </p>
            <div className="flex justify-end gap-3 pt-2">
              <button
                type="button"
                disabled={isCancellingBid}
                onClick={() => setCancelBidTarget(null)}
                className="px-4 py-2 bg-neutral-100 hover:bg-neutral-200 text-neutral-700 rounded-xl font-bold text-xs transition-colors cursor-pointer border-none"
              >
                Keep Bid in Pipeline
              </button>
              <button
                type="button"
                disabled={isCancellingBid}
                onClick={handleConfirmCancelEventBid}
                className="px-4 py-2 bg-rose-600 hover:bg-rose-700 disabled:opacity-50 text-white rounded-xl font-bold text-xs transition-colors shadow-sm cursor-pointer border-none flex items-center gap-1.5"
              >
                {isCancellingBid ? (
                  <>
                    <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                    <span>Cancelling Bid...</span>
                  </>
                ) : (
                  <>
                    <XCircle className="w-3.5 h-3.5" />
                    <span>Confirm Cancel Event Bid</span>
                  </>
                )}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Food Truck Owner Override Modal: Accept Bid on Client's Behalf & Issue Invoice */}
      {overrideInvoiceTarget && (() => {
        const { request: oReq, bid: oBid } = overrideInvoiceTarget;
        const oPackages = Array.isArray(oBid.packageOptions) ? oBid.packageOptions : [];
        const activeTier = oPackages.find(t => t.id === overrideSelectedTierId) || oPackages[0] || null;
        const rawAddOns = Array.isArray(activeTier?.optionalAddOns) && activeTier.optionalAddOns.length > 0
          ? activeTier.optionalAddOns
          : Array.isArray(oBid.optionalAddOns)
          ? oBid.optionalAddOns
          : [];
        const upsellAddOns = rawAddOns.filter(a => a.inclusionMode !== 'INCLUDED' && !a.isDefaultIncluded);

        return (
          <div className="fixed inset-0 bg-neutral-950/75 backdrop-blur-xs flex items-center justify-center p-4 z-50 animate-in fade-in duration-150">
            <div className="bg-white border border-amber-300 rounded-3xl p-6 sm:p-7 w-full max-w-lg space-y-4 shadow-2xl max-h-[90vh] overflow-y-auto">
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-center gap-3 text-amber-700">
                  <div className="p-3 bg-amber-100 rounded-2xl shrink-0">
                    <ShieldCheck className="w-6 h-6" />
                  </div>
                  <div>
                    <h3 className="text-lg font-black text-neutral-900 font-serif">
                      Owner Override: Accept Bid & Issue Invoice
                    </h3>
                    <p className="text-xs text-neutral-500 font-sans">
                      For clients who confirmed offline and do not need to log back into the website
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setOverrideInvoiceTarget(null)}
                  className="p-1.5 text-neutral-400 hover:text-neutral-700 rounded-xl cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="p-3.5 bg-amber-50 border border-amber-200 rounded-2xl text-xs text-amber-950 space-y-1">
                <p className="font-bold">Why use Owner Override?</p>
                <p className="text-amber-900 leading-relaxed">
                  Normally, an invoice cannot be created until the client accepts your bid in their portal. Use this override when the client has confirmed verbally or by email/phone and wants you to accept the bid on their behalf and issue the official invoice immediately.
                </p>
              </div>

              <div className="p-3.5 bg-neutral-50 border border-neutral-200 rounded-2xl text-xs space-y-1.5">
                <div className="flex justify-between">
                  <span className="text-neutral-500 font-semibold">Client / Host:</span>
                  <span className="font-bold text-neutral-900">{oReq.clientName} ({oReq.clientEmail})</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-neutral-500 font-semibold">Guest Headcount:</span>
                  <span className="font-bold text-neutral-900">{oReq.headcount} Guests</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-neutral-500 font-semibold">Base Proposal Subtotal:</span>
                  <span className="font-bold text-emerald-700">${(oBid.totalBidAmount || 0).toLocaleString()}</span>
                </div>
              </div>

              {oPackages.length > 1 && (
                <div className="space-y-1.5 text-xs">
                  <label className="block font-bold text-neutral-700">Selected Package Tier:</label>
                  <select
                    value={overrideSelectedTierId}
                    onChange={e => setOverrideSelectedTierId(e.target.value)}
                    className="w-full p-2.5 bg-neutral-50 border border-neutral-300 rounded-xl font-bold text-neutral-900"
                  >
                    {oPackages.map(tier => (
                      <option key={tier.id} value={tier.id}>
                        {tier.tierName} — {tier.packageName} (${tier.basePricePerPerson}/guest)
                      </option>
                    ))}
                  </select>
                </div>
              )}

              {upsellAddOns.length > 0 && (
                <div className="space-y-2 text-xs">
                  <label className="block font-bold text-neutral-700">
                    Include Optional Upgrades Requested by Client:
                  </label>
                  <div className="space-y-1.5 max-h-44 overflow-y-auto pr-1">
                    {upsellAddOns.map((addon, idx) => {
                      const addonKey = String(addon.id || addon.name || `addon-${idx}`);
                      const isChecked = overrideSelectedAddOnIds.includes(addonKey) || (addon.name ? overrideSelectedAddOnIds.includes(addon.name) : false);
                      const unitRate = Number(addon.pricePerUnit ?? (addon as any).unit_price ?? (addon as any).price ?? 0) || 0;
                      const isPerGuest = !String(addon.unitLabel || '').toLowerCase().includes('flat');
                      return (
                        <label
                          key={addonKey}
                          className={`flex items-center justify-between gap-2 p-2.5 rounded-xl border cursor-pointer ${
                            isChecked ? 'bg-amber-50 border-amber-400 text-neutral-900 font-bold' : 'bg-white border-neutral-200 text-neutral-700'
                          }`}
                        >
                          <div className="flex items-center gap-2">
                            <input
                              type="checkbox"
                              checked={isChecked}
                              onChange={() => {
                                setOverrideSelectedAddOnIds(prev =>
                                  isChecked
                                    ? prev.filter(id => id !== addonKey && id !== addon.name)
                                    : [...prev, addonKey]
                                );
                              }}
                              className="rounded border-neutral-300 text-amber-600 focus:ring-amber-500"
                            />
                            <span>{addon.name}</span>
                          </div>
                          <span className="font-mono text-[11px] text-amber-800">
                            {isPerGuest ? `+$${unitRate.toFixed(2)}/guest` : `+$${unitRate.toFixed(2)} flat`}
                          </span>
                        </label>
                      );
                    })}
                  </div>
                </div>
              )}

              <div className="flex justify-end gap-3 pt-2 border-t border-neutral-100">
                <button
                  type="button"
                  disabled={isOverridingInvoice}
                  onClick={() => setOverrideInvoiceTarget(null)}
                  className="px-4 py-2 bg-neutral-100 hover:bg-neutral-200 text-neutral-700 rounded-xl font-bold text-xs transition-colors cursor-pointer border-none"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  disabled={isOverridingInvoice}
                  onClick={handleConfirmOwnerOverrideInvoice}
                  className="px-5 py-2.5 bg-amber-500 hover:bg-amber-400 disabled:opacity-50 text-neutral-950 font-black rounded-xl text-xs transition-all shadow-md cursor-pointer border-none flex items-center gap-1.5"
                >
                  {isOverridingInvoice ? (
                    <>
                      <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                      <span>Accepting & Issuing Invoice...</span>
                    </>
                  ) : (
                    <>
                      <ShieldCheck className="w-4 h-4" />
                      <span>Confirm Override: Accept Bid & Issue Invoice</span>
                    </>
                  )}
                </button>
              </div>
            </div>
          </div>
        );
      })()}

      {/* Quick Add Overlay for Monthly Calendar Date Cells */}
      <CalendarQuickAddModal
        isOpen={Boolean(quickAddTarget)}
        isoDate={quickAddTarget?.isoDate || null}
        initialMode={quickAddTarget?.mode || 'PARKING'}
        truckId={currentTruckId || 'truck-1'}
        truckName={currentTruckName}
        ownerId={ownerId}
        locations={Object.values(locationsMap)}
        existingDayShifts={
          quickAddTarget?.isoDate
            ? truckSchedules.filter(s => s.date === quickAddTarget.isoDate && s.truckId === currentTruckId)
            : []
        }
        onClose={() => setQuickAddTarget(null)}
        onParkingBookingCreated={(createdSchedule, message) => {
          setShowStreetShiftsOverlay(true);
          setTruckSchedules(prev => [createdSchedule, ...prev.filter(s => s.id !== createdSchedule.id)]);
          setSelectedCalendarIsoDate(createdSchedule.date);
          setFeedback({ type: 'success', message });
          setTimeout(() => setFeedback(null), 5000);
          loadData(currentTruckId || undefined).catch(() => {});
        }}
        onManualLeadCreated={(createdLead, message) => {
          setIncludeManualLeadsOnCalendar(true);
          setManualLeads(prev => [createdLead, ...prev.filter(l => l.id !== createdLead.id)]);
          if (createdLead.eventDate) {
            setSelectedCalendarIsoDate(createdLead.eventDate);
          }
          setFeedback({ type: 'success', message });
          setTimeout(() => setFeedback(null), 5000);
          loadData(currentTruckId || undefined).catch(() => {});
        }}
      />
    </div>
  );
}

