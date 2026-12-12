import React, { useState, useEffect, useMemo } from 'react';
import {
  Send,
  Users,
  MapPin,
  Calendar,
  Clock,
  DollarSign,
  CheckCircle2,
  AlertCircle,
  Search,
  ShieldCheck,
  Truck,
  ExternalLink,
  RefreshCw,
  Zap,
  Award,
  X,
  Trash2,
  ToggleLeft,
  ToggleRight,
  CheckSquare,
  Square,
  Copy,
  Check,
  Filter,
  ArrowUpDown,
  BarChart2,
  Layers,
  FileText,
  Mail,
  Phone,
  ChevronLeft,
  ChevronRight
} from 'lucide-react';
import { cateringService } from '../../services/cateringService';
import { truckService } from '../../services/truckService';
import { notificationService } from '../../services/notificationService';
import {
  CateringRequest,
  CateringBid,
  CateringDispatch,
  Truck as TruckType,
  CateringRequestStatus
} from '../../types';
import { UtmAttributionAnalytics } from './UtmAttributionAnalytics';
import { formatPhoneNumber } from '../../utils/phoneFormatter';
import { useLocation } from 'react-router-dom';

type ConsoleViewMode = 'DISPATCH_WORKSPACE' | 'ALL_BIDS_MATRIX' | 'UTM_ANALYTICS';
type SortOption = 'NEWEST' | 'EVENT_DATE' | 'BUDGET_DESC' | 'HEADCOUNT_DESC';
type TruckStatusFilter = 'ALL' | 'UNDISPATCHED' | 'DISPATCHED';

export interface CateringDispatchConsoleProps {
  initialSelectedRequestId?: string | null;
}

export function CateringDispatchConsole({ initialSelectedRequestId }: CateringDispatchConsoleProps = {}) {
  const location = useLocation();
  const [requests, setRequests] = useState<CateringRequest[]>([]);
  const [trucks, setTrucks] = useState<TruckType[]>([]);
  const [dispatches, setDispatches] = useState<CateringDispatch[]>([]);
  const [allBids, setAllBids] = useState<CateringBid[]>([]);
  const [selectedRequest, setSelectedRequest] = useState<CateringRequest | null>(null);
  const [selectedBids, setSelectedBids] = useState<CateringBid[]>([]);
  const [loading, setLoading] = useState(true);

  // Workspace view mode
  const [viewMode, setViewMode] = useState<ConsoleViewMode>('DISPATCH_WORKSPACE');

  // Auto-Dispatch Global Override State
  const [autoDispatchEnabled, setAutoDispatchEnabled] = useState<boolean>(false);
  const [togglingAutoDispatch, setTogglingAutoDispatch] = useState<boolean>(false);

  // Queue Filter & Sort state
  const [statusFilter, setStatusFilter] = useState<'ALL' | CateringRequestStatus>('ALL');
  const [searchQuery, setSearchQuery] = useState('');
  const [sortBy, setSortBy] = useState<SortOption>('NEWEST');

  // Multi-Select RFP / Bid Requests State (for batch dispatching multiple RFPs at once)
  const [checkedRequestIds, setCheckedRequestIds] = useState<string[]>([]);

  // Multi-Select Submitted Truck Proposals / Bids State
  const [checkedBidIds, setCheckedBidIds] = useState<string[]>([]);
  const [routingBids, setRoutingBids] = useState(false);

  // Fleet Filter & Selection state
  const [truckSearch, setTruckSearch] = useState('');
  const [selectedCuisine, setSelectedCuisine] = useState<string>('ALL');
  const [truckStatusFilter, setTruckStatusFilter] = useState<TruckStatusFilter>('ALL');
  const [selectedTruckIds, setSelectedTruckIds] = useState<string[]>([]);
  const [dispatching, setDispatching] = useState(false);

  // Clipboard & Feedback state
  const [copiedField, setCopiedField] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; message: string } | null>(
    null
  );

  const showToast = (type: 'success' | 'error', message: string) => {
    setFeedback({ type, message });
    setTimeout(() => {
      setFeedback((prev) => (prev?.message === message ? null : prev));
    }, 5500);
  };

  const isGhost = (t: any): boolean =>
    Boolean(t?.isGhostTruck || t?.isGhost || t?.claimStatus === 'unclaimed_ghost');

  const verifiedTrucks = useMemo(() => trucks.filter((t) => !isGhost(t)), [trucks]);
  const ghostTrucksCount = useMemo(() => trucks.filter((t) => isGhost(t)).length, [trucks]);

  // Unique cuisines from verified trucks for 1-click filtering
  const availableCuisines = useMemo(() => {
    const counts = new Map<string, number>();
    verifiedTrucks.forEach((t) => {
      const c = (t.cuisine || '').trim();
      if (c) counts.set(c, (counts.get(c) || 0) + 1);
    });
    return Array.from(counts.entries())
      .sort((a, b) => b[1] - a[1])
      .slice(0, 8)
      .map(([cuisine]) => cuisine);
  }, [verifiedTrucks]);

  const loadData = async () => {
    setLoading(true);
    try {
      const [allReqs, allTrucks, allDispatches, fetchedBids, autoCfg] = await Promise.all([
        cateringService.getAllRequests(),
        truckService.getAllTrucks().catch(() => [] as TruckType[]),
        cateringService.getAllDispatches().catch(() => [] as CateringDispatch[]),
        cateringService.getAllBids().catch(() => [] as CateringBid[]),
        cateringService.getAutoDispatchConfig()
      ]);
      setRequests(allReqs);
      setTrucks(allTrucks);
      setDispatches(allDispatches);
      setAllBids(fetchedBids);
      setAutoDispatchEnabled(autoCfg.autoDispatchEnabled);

      if (!selectedRequest && allReqs.length > 0) {
        const firstPending = allReqs.find((r) => r.status === 'PENDING') || allReqs[0];
        await selectRequestItem(firstPending, allDispatches);
      } else if (selectedRequest) {
        const updated = allReqs.find((r) => r.id === selectedRequest.id) || allReqs[0];
        if (updated) await selectRequestItem(updated, allDispatches);
      }
    } catch (err: any) {
      console.error('Failed to load catering console data:', err);
      showToast('error', 'Failed to load catering console data: ' + (err?.message || 'Unknown error'));
    } finally {
      setLoading(false);
    }
  };

  const getDispatchedTruckIdsForRequest = (
    req: CateringRequest,
    currentDispatches: CateringDispatch[] = dispatches
  ): Set<string> => {
    const reqAny = req as any;
    return new Set<string>([
      ...(Array.isArray(reqAny.dispatchedTruckIds) ? reqAny.dispatchedTruckIds : []),
      ...currentDispatches
        .filter((d) => d.requestId === req.id && d.truckId)
        .map((d) => d.truckId as string)
    ]);
  };

  const selectRequestItem = async (
    req: CateringRequest,
    currentDispatches: CateringDispatch[] = dispatches
  ) => {
    setSelectedRequest(req);
    // Only overwrite selectedTruckIds with already-dispatched trucks if we aren't actively batch-selecting multiple RFPs
    if (checkedRequestIds.length <= 1) {
      const alreadyDispatched = getDispatchedTruckIdsForRequest(req, currentDispatches);
      setSelectedTruckIds(Array.from(alreadyDispatched));
    }

    try {
      const bids = await cateringService.getBidsForRequest(req.id);
      setSelectedBids(bids);
    } catch {
      setSelectedBids([]);
    }
  };

  useEffect(() => {
    loadData();
    const unsubscribe = cateringService.subscribeToRequests((liveRequests) => {
      setRequests(liveRequests);
    });
    return () => unsubscribe();
  }, []);

  // Deep-link auto-selection when initialSelectedRequestId or ?requestId= param changes
  useEffect(() => {
    const params = new URLSearchParams(location.search);
    const targetId = initialSelectedRequestId || params.get('requestId');
    if (targetId && requests.length > 0) {
      const match = requests.find((r) => r.id === targetId);
      if (match && selectedRequest?.id !== match.id) {
        setViewMode('DISPATCH_WORKSPACE');
        setStatusFilter('ALL');
        selectRequestItem(match, dispatches);
      }
    }
  }, [initialSelectedRequestId, location.search, requests]);

  const handleFinalizeAdminCancellation = async (req: CateringRequest) => {
    setDispatching(true);
    try {
      const updatedReq: CateringRequest = {
        ...req,
        status: 'CANCELLED',
        cancellationStatus: 'cancelled_free'
      };
      await cateringService.saveRequestDirectly(updatedReq);
      showToast('success', `Finalized cancellation for RFP #${req.id.slice(-6)} (${req.eventTitle || req.clientName}).`);
      await loadData();
    } catch (err: any) {
      showToast('error', 'Failed to finalize cancellation: ' + (err?.message || 'Error'));
    } finally {
      setDispatching(false);
    }
  };

  // Toggle individual RFP checkbox for multi-RFP batch dispatch
  const handleToggleCheckRequest = (req: CateringRequest, e: React.MouseEvent) => {
    e.stopPropagation();
    setCheckedRequestIds((prev) => {
      const exists = prev.includes(req.id);
      const next = exists ? prev.filter((id) => id !== req.id) : [...prev, req.id];
      return next;
    });
    if (!selectedRequest || selectedRequest.id !== req.id) {
      selectRequestItem(req);
    }
  };

  const handleSelectAllFilteredRequests = () => {
    const filteredIds = filteredRequests.map((r) => r.id);
    const allSelected =
      filteredIds.length > 0 && filteredIds.every((id) => checkedRequestIds.includes(id));
    if (allSelected) {
      setCheckedRequestIds((prev) => prev.filter((id) => !filteredIds.includes(id)));
    } else {
      setCheckedRequestIds((prev) => Array.from(new Set([...prev, ...filteredIds])));
    }
  };

  const handleSelectAllPendingRequests = () => {
    const pendingIds = requests.filter((r) => r.status === 'PENDING').map((r) => r.id);
    if (pendingIds.length === 0) {
      showToast('error', 'No pending RFPs currently awaiting triage.');
      return;
    }
    setCheckedRequestIds(pendingIds);
    const firstPending = requests.find((r) => r.status === 'PENDING');
    if (firstPending) selectRequestItem(firstPending);
    showToast('success', `Selected ${pendingIds.length} pending RFP(s) for batch dispatch.`);
  };

  // Target requests that will be dispatched when clicking Dispatch / Broadcast
  const targetDispatchRequests = useMemo(() => {
    if (checkedRequestIds.length > 0) {
      return requests.filter((r) => checkedRequestIds.includes(r.id));
    }
    return selectedRequest ? [selectedRequest] : [];
  }, [checkedRequestIds, requests, selectedRequest]);

  const handleToggleAutoDispatch = async () => {
    const nextVal = !autoDispatchEnabled;
    setTogglingAutoDispatch(true);
    try {
      await cateringService.setAutoDispatchConfig(nextVal);
      setAutoDispatchEnabled(nextVal);
      showToast(
        'success',
        nextVal
          ? `Auto-Dispatch ENABLED: All new marketplace RFPs will automatically route to ${verifiedTrucks.length} verified trucks.`
          : 'Auto-Dispatch DISABLED: New marketplace RFPs will hold in Pending Triage until manually dispatched.'
      );
    } catch (err: any) {
      showToast('error', 'Failed to update Auto-Dispatch setting: ' + (err?.message || 'Error'));
    } finally {
      setTogglingAutoDispatch(false);
    }
  };

  const handleToggleTruck = (truckId: string) => {
    setSelectedTruckIds((prev) =>
      prev.includes(truckId) ? prev.filter((id) => id !== truckId) : [...prev, truckId]
    );
  };

  const handleSelectVisibleTrucks = () => {
    const visibleIds = filteredVerifiedTrucks.map((t) => t.id);
    const allVisibleSelected =
      visibleIds.length > 0 && visibleIds.every((id) => selectedTruckIds.includes(id));

    if (allVisibleSelected) {
      setSelectedTruckIds((prev) => prev.filter((id) => !visibleIds.includes(id)));
    } else {
      setSelectedTruckIds((prev) => Array.from(new Set([...prev, ...visibleIds])));
    }
  };

  const handleSelectUndispatchedTrucks = () => {
    const undispatchedIds = verifiedTrucks
      .filter((t) => !selectedReqDispatchedIds.has(t.id))
      .map((t) => t.id);
    setSelectedTruckIds(undispatchedIds);
  };

  // Supports dispatching 1 OR multiple checked RFPs at once!
  const handleDispatch = async (isBroadcastAll: boolean = false) => {
    if (targetDispatchRequests.length === 0) {
      showToast('error', 'Please select at least one Catering RFP to dispatch.');
      return;
    }

    const targetTrucks = isBroadcastAll
      ? verifiedTrucks.map((t) => ({ id: t.id, name: t.name, isGhostTruck: false }))
      : verifiedTrucks
          .filter((t) => selectedTruckIds.includes(t.id))
          .map((t) => ({ id: t.id, name: t.name, isGhostTruck: false }));

    if (targetTrucks.length === 0) {
      showToast('error', 'Please select at least one verified food truck to dispatch to.');
      return;
    }

    setDispatching(true);
    try {
      let totalDispatchedLinks = 0;
      await Promise.all(
        targetDispatchRequests.map(async (req) => {
          const res = await cateringService.dispatchRequest(req.id, targetTrucks, isBroadcastAll);
          totalDispatchedLinks += res.dispatchedCount;
        })
      );

      if (targetDispatchRequests.length === 1) {
        showToast(
          'success',
          `Dispatched RFP #${targetDispatchRequests[0].id.slice(-6)} to ${targetTrucks.length} verified truck(s).`
        );
      } else {
        showToast(
          'success',
          `Batch Dispatched ${targetDispatchRequests.length} RFPs across ${targetTrucks.length} verified truck(s) (${totalDispatchedLinks} total dispatches).`
        );
      }

      setCheckedRequestIds([]);
      await loadData();
    } catch (err: any) {
      console.error('Dispatch failed:', err);
      showToast('error', 'Failed to dispatch: ' + (err?.message || 'Network error'));
    } finally {
      setDispatching(false);
    }
  };

  // Quick 1-click broadcast for a single row in the queue
  const handleQuickBroadcastSingle = async (req: CateringRequest, e: React.MouseEvent) => {
    e.stopPropagation();
    const targetTrucks = verifiedTrucks.map((t) => ({ id: t.id, name: t.name, isGhostTruck: false }));
    if (targetTrucks.length === 0) {
      showToast('error', 'No verified trucks available to broadcast.');
      return;
    }
    setDispatching(true);
    try {
      const res = await cateringService.dispatchRequest(req.id, targetTrucks, true);
      showToast(
        'success',
        `Broadcasted RFP #${req.id.slice(-6)} (${req.eventTitle || req.clientName}) to all ${res.dispatchedCount} verified trucks!`
      );
      await loadData();
    } catch (err: any) {
      showToast('error', 'Quick broadcast failed: ' + (err?.message || 'Error'));
    } finally {
      setDispatching(false);
    }
  };

  const handleRevokeTruck = async (truckId: string, truckName: string) => {
    if (!selectedRequest) return;
    try {
      await cateringService.revokeTruckDispatch(selectedRequest.id, truckId);
      setSelectedTruckIds((prev) => prev.filter((id) => id !== truckId));
      showToast('success', `Revoked RFP access for ${truckName}.`);
      await loadData();
    } catch (err: any) {
      showToast('error', 'Failed to revoke dispatch: ' + (err?.message || 'Error'));
    }
  };

  const handleRevokeAllTrucksForSelected = async () => {
    if (!selectedRequest || selectedReqDispatchedIds.size === 0) return;
    setDispatching(true);
    try {
      const ids = Array.from(selectedReqDispatchedIds);
      await Promise.all(
        ids.map((tId) => cateringService.revokeTruckDispatch(selectedRequest.id, tId))
      );
      setSelectedTruckIds([]);
      showToast('success', `Revoked access for all ${ids.length} truck(s) on RFP #${selectedRequest.id.slice(-6)}.`);
      await loadData();
    } catch (err: any) {
      showToast('error', 'Failed to revoke all trucks: ' + (err?.message || 'Error'));
    } finally {
      setDispatching(false);
    }
  };

  const handleDeleteRequest = async (reqId: string) => {
    try {
      await cateringService.deleteCateringRequest(reqId);
      showToast('success', `Deleted RFP #${reqId.slice(-6)}.`);
      setCheckedRequestIds((prev) => prev.filter((id) => id !== reqId));
      if (selectedRequest?.id === reqId) setSelectedRequest(null);
      await loadData();
    } catch (err: any) {
      showToast('error', err?.message || 'Failed to delete RFP.');
    }
  };

  const handleBulkDeleteRequests = async () => {
    if (checkedRequestIds.length === 0) return;
    setDispatching(true);
    try {
      const count = checkedRequestIds.length;
      await Promise.all(checkedRequestIds.map((id) => cateringService.deleteCateringRequest(id)));
      if (selectedRequest && checkedRequestIds.includes(selectedRequest.id)) {
        setSelectedRequest(null);
      }
      setCheckedRequestIds([]);
      showToast('success', `Deleted ${count} selected RFP(s).`);
      await loadData();
    } catch (err: any) {
      showToast('error', 'Failed to bulk delete RFPs: ' + (err?.message || 'Error'));
    } finally {
      setDispatching(false);
    }
  };

  // Multi-Select Submitted Truck Bids (Proposals) & Dispatch to Client Quote Vault
  const handleToggleCheckBid = (bidId: string) => {
    setCheckedBidIds((prev) =>
      prev.includes(bidId) ? prev.filter((id) => id !== bidId) : [...prev, bidId]
    );
  };

  const handleSelectAllBidsInList = (bidsList: CateringBid[]) => {
    const ids = bidsList.map((b) => b.id);
    const allChecked = ids.length > 0 && ids.every((id) => checkedBidIds.includes(id));
    if (allChecked) {
      setCheckedBidIds((prev) => prev.filter((id) => !ids.includes(id)));
    } else {
      setCheckedBidIds((prev) => Array.from(new Set([...prev, ...ids])));
    }
  };

  const handleDispatchSelectedBidsToClient = async (bidsPool: CateringBid[]) => {
    const chosenBids = bidsPool.filter((b) => checkedBidIds.includes(b.id));
    if (chosenBids.length === 0) {
      showToast('error', 'Select at least one submitted bid to dispatch to the client.');
      return;
    }

    setRoutingBids(true);
    try {
      // Group chosen bids by requestId so each client receives a consolidated notification
      const byRequest = new Map<string, CateringBid[]>();
      chosenBids.forEach((b) => {
        const list = byRequest.get(b.requestId) || [];
        list.push(b);
        byRequest.set(b.requestId, list);
      });

      for (const [reqId, reqBids] of byRequest.entries()) {
        const reqObj = requests.find((r) => r.id === reqId);
        const truckNames = reqBids.map((b) => b.truckName).join(', ');
        await notificationService
          .createNotification({
            recipientId: reqObj?.clientEmail || reqId,
            recipientRole: 'client',
            type: 'new_bid',
            title: `${reqBids.length} Catering Proposal(s) Ready for Review`,
            message: `Proposals from ${truckNames} have been verified and dispatched to your Client Quote Vault.`,
            requestId: reqId,
            linkUrl: `/catering/view/${reqObj?.clientAccessToken || ''}`
          })
          .catch(() => {});
      }

      showToast(
        'success',
        `Dispatched ${chosenBids.length} selected bid proposal(s) to the Client Quote Vault.`
      );
      setCheckedBidIds([]);
    } catch (err: any) {
      showToast('error', 'Failed to dispatch bids: ' + (err?.message || 'Error'));
    } finally {
      setRoutingBids(false);
    }
  };

  const copyToClipboard = (text: string, label: string) => {
    if (!text) return;
    navigator.clipboard.writeText(text);
    setCopiedField(label);
    setTimeout(() => setCopiedField(null), 2000);
  };

  // Filtered & Sorted Requests
  const filteredRequests = useMemo(() => {
    const list = requests.filter((r) => {
      const matchesStatus = statusFilter === 'ALL' || r.status === statusFilter;
      const q = searchQuery.trim().toLowerCase();
      const matchesSearch =
        !q ||
        (r.clientName || '').toLowerCase().includes(q) ||
        (r.clientEmail || '').toLowerCase().includes(q) ||
        (r.eventType || '').toLowerCase().includes(q) ||
        (r.eventTitle || '').toLowerCase().includes(q) ||
        (r.eventAddress || '').toLowerCase().includes(q) ||
        (r.id || '').toLowerCase().includes(q);
      return matchesStatus && matchesSearch;
    });

    return [...list].sort((a, b) => {
      if (sortBy === 'EVENT_DATE') {
        const tA = a.serviceStartTime ? new Date(a.serviceStartTime).getTime() : Number.MAX_SAFE_INTEGER;
        const tB = b.serviceStartTime ? new Date(b.serviceStartTime).getTime() : Number.MAX_SAFE_INTEGER;
        return tA - tB;
      }
      if (sortBy === 'BUDGET_DESC') {
        const bA =
          a.budgetType === 'PER_PERSON'
            ? (a.budgetAmount || 0) * (a.headcount || 1)
            : a.budgetAmount || 0;
        const bB =
          b.budgetType === 'PER_PERSON'
            ? (b.budgetAmount || 0) * (b.headcount || 1)
            : b.budgetAmount || 0;
        return bB - bA;
      }
      if (sortBy === 'HEADCOUNT_DESC') {
        return (b.headcount || 0) - (a.headcount || 0);
      }
      // Default NEWEST
      return new Date(b.createdAt || 0).getTime() - new Date(a.createdAt || 0).getTime();
    });
  }, [requests, statusFilter, searchQuery, sortBy]);

  const selectedReqDispatchedIds = useMemo(() => {
    if (!selectedRequest) return new Set<string>();
    return getDispatchedTruckIdsForRequest(selectedRequest, dispatches);
  }, [selectedRequest, dispatches]);

  // Filtered Verified Trucks
  const filteredVerifiedTrucks = useMemo(() => {
    return verifiedTrucks.filter((t) => {
      const q = truckSearch.trim().toLowerCase();
      const matchesQuery =
        !q ||
        (t.name || '').toLowerCase().includes(q) ||
        (t.cuisine || '').toLowerCase().includes(q) ||
        (t.city || '').toLowerCase().includes(q);

      const matchesCuisine =
        selectedCuisine === 'ALL' ||
        (t.cuisine || '').toLowerCase() === selectedCuisine.toLowerCase();

      const isAlreadyDispatched = selectedReqDispatchedIds.has(t.id);
      const matchesDispatchState =
        truckStatusFilter === 'ALL' ||
        (truckStatusFilter === 'DISPATCHED' && isAlreadyDispatched) ||
        (truckStatusFilter === 'UNDISPATCHED' && !isAlreadyDispatched);

      return matchesQuery && matchesCuisine && matchesDispatchState;
    });
  }, [verifiedTrucks, truckSearch, selectedCuisine, truckStatusFilter, selectedReqDispatchedIds]);

  const pendingCount = requests.filter((r) => r.status === 'PENDING').length;
  const biddingOpenCount = requests.filter((r) => r.status === 'BIDDING_OPEN').length;
  const awardedCount = requests.filter((r) => r.status === 'AWARDED').length;
  const closedCount = requests.filter((r) => r.status === 'CLOSED').length;
  const cancellationPendingCount = requests.filter((r) => r.status === 'cancellation_pending').length;

  const allFilteredRequestsChecked =
    filteredRequests.length > 0 &&
    filteredRequests.every((r) => checkedRequestIds.includes(r.id));

  return (
    <div className="space-y-5">
      {/* Compact Executive Bar & Interactive KPI Filter Deck */}
      <div className="rounded-2xl bg-white dark:bg-slate-900 text-slate-900 dark:text-white p-4 sm:p-5 border border-slate-200 dark:border-slate-800 shadow-xs space-y-3.5">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="p-2.5 rounded-xl bg-indigo-50 dark:bg-indigo-500/15 border border-indigo-200 dark:border-indigo-500/30 text-indigo-600 dark:text-indigo-400 shrink-0">
              <ShieldCheck className="w-5 h-5" />
            </div>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="text-lg sm:text-xl font-bold tracking-tight text-slate-900 dark:text-white">
                  Catering Dispatch &amp; Bid Routing
                </h2>
                <span className="px-2 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider bg-indigo-50 dark:bg-indigo-950 text-indigo-700 dark:text-indigo-300 border border-indigo-200 dark:border-indigo-800">
                  RFP Console
                </span>
              </div>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Select one or more RFPs, inspect competing truck proposals, and route leads to verified trucks.
              </p>
            </div>
          </div>

          {/* Right Controls: Sync + Live Auto-Dispatch Switch */}
          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            <button
              onClick={loadData}
              disabled={loading}
              className="px-3 py-2 bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-slate-700 rounded-xl text-xs font-semibold flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap shrink-0"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
              <span>Sync Data</span>
            </button>

            <div className="bg-slate-50 dark:bg-slate-800/90 border border-slate-200 dark:border-slate-700 rounded-xl px-3.5 py-2 flex items-center justify-between gap-3">
              <div>
                <div className="flex items-center gap-1.5">
                  <span className="text-xs font-bold text-slate-900 dark:text-white whitespace-nowrap">
                    Auto-Dispatch
                  </span>
                  <span
                    className={`text-[11px] font-semibold ${
                      autoDispatchEnabled
                        ? 'text-emerald-600 dark:text-emerald-400'
                        : 'text-amber-600 dark:text-amber-400'
                    }`}
                  >
                    · {autoDispatchEnabled ? 'Active' : 'Manual'}
                  </span>
                </div>
                <p className="text-[10px] text-slate-500 dark:text-slate-400">
                  {autoDispatchEnabled
                    ? `Auto-routes to ${verifiedTrucks.length} verified trucks`
                    : 'New RFPs wait in Pending'}
                </p>
              </div>

              <button
                onClick={handleToggleAutoDispatch}
                disabled={togglingAutoDispatch}
                className="shrink-0 cursor-pointer hover:opacity-90 transition-opacity"
                title="Toggle Auto-Dispatch Override"
              >
                {autoDispatchEnabled ? (
                  <ToggleRight className="w-8 h-8 text-emerald-600 dark:text-emerald-400" />
                ) : (
                  <ToggleLeft className="w-8 h-8 text-slate-400" />
                )}
              </button>
            </div>
          </div>
        </div>

        {/* Clickable KPI Filter Strip (Compact 1-Row Maneuvering) */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 pt-3 border-t border-slate-100 dark:border-slate-800">
          <button
            onClick={() => {
              setViewMode('DISPATCH_WORKSPACE');
              setStatusFilter('ALL');
            }}
            className={`px-3.5 py-2.5 rounded-xl border text-left transition-all cursor-pointer flex items-center justify-between ${
              viewMode === 'DISPATCH_WORKSPACE' && statusFilter === 'ALL'
                ? 'bg-indigo-50 dark:bg-indigo-600/20 border-indigo-400 ring-1 ring-indigo-400/40'
                : 'bg-slate-50 dark:bg-slate-800/60 border-slate-200 dark:border-slate-700/80 hover:bg-slate-100 dark:hover:bg-slate-800'
            }`}
          >
            <div>
              <span className="text-[11px] font-semibold text-slate-500 dark:text-slate-300 block">
                Total Catering RFPs
              </span>
              <span className="text-xl font-bold text-slate-900 dark:text-white tabular-nums">
                {requests.length}
              </span>
            </div>
            <Layers className="w-4 h-4 text-indigo-500 dark:text-slate-400 shrink-0" />
          </button>

          <button
            onClick={() => {
              setViewMode('DISPATCH_WORKSPACE');
              setStatusFilter('PENDING');
            }}
            className={`px-3.5 py-2.5 rounded-xl border text-left transition-all cursor-pointer flex items-center justify-between ${
              viewMode === 'DISPATCH_WORKSPACE' && statusFilter === 'PENDING'
                ? 'bg-amber-50 dark:bg-amber-500/20 border-amber-400 ring-1 ring-amber-400/40'
                : 'bg-slate-50 dark:bg-slate-800/60 border-slate-200 dark:border-slate-700/80 hover:bg-slate-100 dark:hover:bg-slate-800'
            }`}
          >
            <div>
              <span className="text-[11px] font-semibold text-amber-700 dark:text-amber-300 block">
                Pending Triage
              </span>
              <div className="flex items-baseline gap-1.5">
                <span className="text-xl font-bold text-amber-700 dark:text-amber-300 tabular-nums">
                  {pendingCount}
                </span>
                {pendingCount > 0 && (
                  <span className="text-[10px] font-semibold text-amber-600 dark:text-amber-200/90">
                    Needs Dispatch
                  </span>
                )}
              </div>
            </div>
            <Clock className="w-4 h-4 text-amber-500 dark:text-amber-400 shrink-0" />
          </button>

          <button
            onClick={() => {
              setViewMode('DISPATCH_WORKSPACE');
              setStatusFilter('BIDDING_OPEN');
            }}
            className={`px-3.5 py-2.5 rounded-xl border text-left transition-all cursor-pointer flex items-center justify-between ${
              viewMode === 'DISPATCH_WORKSPACE' && statusFilter === 'BIDDING_OPEN'
                ? 'bg-emerald-50 dark:bg-emerald-500/20 border-emerald-400 ring-1 ring-emerald-400/40'
                : 'bg-slate-50 dark:bg-slate-800/60 border-slate-200 dark:border-slate-700/80 hover:bg-slate-100 dark:hover:bg-slate-800'
            }`}
          >
            <div>
              <span className="text-[11px] font-semibold text-emerald-700 dark:text-emerald-300 block">
                Dispatched &amp; Open
              </span>
              <span className="text-xl font-bold text-emerald-700 dark:text-emerald-300 tabular-nums">
                {biddingOpenCount}
              </span>
            </div>
            <Send className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
          </button>

          <button
            onClick={() => {
              setViewMode('DISPATCH_WORKSPACE');
              setStatusFilter('AWARDED');
            }}
            className={`px-3.5 py-2.5 rounded-xl border text-left transition-all cursor-pointer flex items-center justify-between ${
              viewMode === 'DISPATCH_WORKSPACE' && statusFilter === 'AWARDED'
                ? 'bg-purple-50 dark:bg-purple-500/20 border-purple-400 ring-1 ring-purple-400/40'
                : 'bg-slate-50 dark:bg-slate-800/60 border-slate-200 dark:border-slate-700/80 hover:bg-slate-100 dark:hover:bg-slate-800'
            }`}
          >
            <div>
              <span className="text-[11px] font-semibold text-purple-700 dark:text-purple-300 block">
                Booked / Awarded
              </span>
              <span className="text-xl font-bold text-purple-700 dark:text-purple-300 tabular-nums">
                {awardedCount}
              </span>
            </div>
            <Award className="w-4 h-4 text-purple-600 dark:text-purple-400 shrink-0" />
          </button>
        </div>
      </div>

      {/* Workspace Mode Navigation & Multi-Selection Summary Bar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-white dark:bg-slate-900 p-2.5 rounded-xl border border-slate-200 dark:border-slate-800">
        <div className="flex items-center gap-1 p-1 bg-slate-100 dark:bg-slate-800 rounded-lg overflow-x-auto">
          <button
            onClick={() => setViewMode('DISPATCH_WORKSPACE')}
            className={`px-3.5 py-2 rounded-md text-xs font-semibold transition-colors flex items-center gap-2 whitespace-nowrap shrink-0 cursor-pointer ${
              viewMode === 'DISPATCH_WORKSPACE'
                ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-2xs'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
            }`}
          >
            <Send className="w-3.5 h-3.5" />
            <span>Dispatch & Routing Workspace ({requests.length})</span>
          </button>

          <button
            onClick={() => setViewMode('ALL_BIDS_MATRIX')}
            className={`px-3.5 py-2 rounded-md text-xs font-semibold transition-colors flex items-center gap-2 whitespace-nowrap shrink-0 cursor-pointer ${
              viewMode === 'ALL_BIDS_MATRIX'
                ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-2xs'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
            }`}
          >
            <FileText className="w-3.5 h-3.5" />
            <span>Submitted Truck Proposals ({allBids.length})</span>
          </button>

          <button
            onClick={() => setViewMode('UTM_ANALYTICS')}
            className={`px-3.5 py-2 rounded-md text-xs font-semibold transition-colors flex items-center gap-2 whitespace-nowrap shrink-0 cursor-pointer ${
              viewMode === 'UTM_ANALYTICS'
                ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-2xs'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
            }`}
          >
            <BarChart2 className="w-3.5 h-3.5" />
            <span>UTM & Campaign Attribution</span>
          </button>
        </div>

        {/* Active Multi-Select Status Indicator */}
        {checkedRequestIds.length > 0 && viewMode === 'DISPATCH_WORKSPACE' && (
          <div className="flex items-center gap-2 px-3 py-1.5 bg-indigo-50 dark:bg-indigo-950/60 border border-indigo-200 dark:border-indigo-800 rounded-lg text-xs">
            <span className="font-bold text-indigo-700 dark:text-indigo-300 tabular-nums">
              {checkedRequestIds.length} RFP(s) Selected for Batch Dispatch
            </span>
            <button
              onClick={() => setCheckedRequestIds([])}
              className="text-indigo-600 dark:text-indigo-400 hover:underline font-semibold ml-1 cursor-pointer"
            >
              Clear
            </button>
          </div>
        )}
      </div>

      {/* Action Feedback Toast */}
      {feedback && (
        <div
          className={`p-3.5 rounded-xl text-xs font-semibold flex items-center justify-between gap-3 border ${
            feedback.type === 'success'
              ? 'bg-emerald-50 dark:bg-emerald-950/80 text-emerald-900 dark:text-emerald-200 border-emerald-300 dark:border-emerald-700'
              : 'bg-rose-50 dark:bg-rose-950/80 text-rose-900 dark:text-rose-200 border-rose-300 dark:border-rose-700'
          }`}
        >
          <div className="flex items-center gap-2.5">
            {feedback.type === 'success' ? (
              <CheckCircle2 className="h-4 w-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
            ) : (
              <AlertCircle className="h-4 w-4 text-rose-600 dark:text-rose-400 shrink-0" />
            )}
            <span>{feedback.message}</span>
          </div>
          <button
            onClick={() => setFeedback(null)}
            className="text-slate-500 hover:text-slate-800 dark:hover:text-white cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* VIEW MODE 1: 3-PANE DISPATCH & ROUTING WORKSPACE */}
      {viewMode === 'DISPATCH_WORKSPACE' && (
        <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-start">
          {/* PANE 1 (Left 4 cols): Multi-Select RFP / Bid Inquiry Queue */}
          <div className="xl:col-span-4 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl flex flex-col overflow-hidden">
            {/* Queue Header & Search */}
            <div className="p-4 border-b border-slate-200 dark:border-slate-800 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                  1. Select RFP Inquiries ({filteredRequests.length})
                </h3>
                <div className="flex items-center gap-1.5">
                  <ArrowUpDown className="w-3.5 h-3.5 text-slate-400" />
                  <select
                    value={sortBy}
                    onChange={(e) => setSortBy(e.target.value as SortOption)}
                    className="text-xs bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 rounded-lg px-2 py-1 border border-slate-200 dark:border-slate-700 focus:outline-none"
                  >
                    <option value="NEWEST">Newest First</option>
                    <option value="EVENT_DATE">Soonest Event Date</option>
                    <option value="BUDGET_DESC">Highest Budget</option>
                    <option value="HEADCOUNT_DESC">Largest Guest Count</option>
                  </select>
                </div>
              </div>

              <div className="relative">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-slate-400" />
                <input
                  type="text"
                  placeholder="Search client, event title, address, ID..."
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  className="w-full pl-8 pr-7 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-xs text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-indigo-500"
                />
                {searchQuery && (
                  <button
                    onClick={() => setSearchQuery('')}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>

              {/* Compact Segmented Status Filter */}
              <div className="flex flex-wrap items-center gap-1">
                {(
                  [
                    { id: 'ALL', label: `All (${requests.length})` },
                    { id: 'PENDING', label: `Pending (${pendingCount})` },
                    ...(cancellationPendingCount > 0
                      ? [{ id: 'cancellation_pending' as const, label: `🚨 Cancel Req (${cancellationPendingCount})` }]
                      : []),
                    { id: 'BIDDING_OPEN', label: `Open (${biddingOpenCount})` },
                    { id: 'AWARDED', label: `Awarded (${awardedCount})` },
                    { id: 'CLOSED', label: `Closed (${closedCount})` }
                  ] as const
                ).map((tab) => (
                  <button
                    key={tab.id}
                    onClick={() => setStatusFilter(tab.id as any)}
                    className={`px-2.5 py-1 rounded-md text-[11px] font-semibold transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                      statusFilter === tab.id
                        ? tab.id === 'cancellation_pending'
                          ? 'bg-rose-600 text-white font-bold'
                          : 'bg-slate-900 dark:bg-indigo-600 text-white'
                        : tab.id === 'cancellation_pending' && cancellationPendingCount > 0
                        ? 'bg-rose-100 text-rose-800 border border-rose-300 font-bold'
                        : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700'
                    }`}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>

              {/* Multi-Select Batch Toolbar */}
              <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-100 dark:border-slate-800 text-xs">
                <div className="flex items-center gap-3">
                  <button
                    onClick={handleSelectAllFilteredRequests}
                    className="inline-flex items-center gap-1.5 font-semibold text-slate-700 dark:text-slate-200 hover:text-indigo-600 dark:hover:text-indigo-400 cursor-pointer"
                  >
                    {allFilteredRequestsChecked ? (
                      <CheckSquare className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />
                    ) : (
                      <Square className="w-4 h-4 text-slate-400" />
                    )}
                    <span>{allFilteredRequestsChecked ? 'Deselect All' : 'Select All'}</span>
                  </button>

                  {pendingCount > 0 && (
                    <button
                      onClick={handleSelectAllPendingRequests}
                      className="text-[11px] font-semibold text-amber-700 dark:text-amber-400 hover:underline cursor-pointer"
                    >
                      Select Pending ({pendingCount})
                    </button>
                  )}
                </div>

                {checkedRequestIds.length > 0 && (
                  <div className="flex items-center gap-2">
                    <span className="text-[11px] font-bold text-indigo-600 dark:text-indigo-400 tabular-nums">
                      {checkedRequestIds.length} checked
                    </span>
                    <button
                      onClick={handleBulkDeleteRequests}
                      className="text-[11px] font-semibold text-rose-600 hover:underline cursor-pointer"
                      title="Delete all checked RFPs"
                    >
                      Delete
                    </button>
                  </div>
                )}
              </div>
            </div>

            {/* Scrollable Request List */}
            <div className="divide-y divide-slate-100 dark:divide-slate-800 max-h-[540px] overflow-y-auto">
              {filteredRequests.length === 0 ? (
                <div className="p-8 text-center space-y-2">
                  <p className="text-xs font-medium text-slate-500">
                    No catering RFPs match your current filter.
                  </p>
                  {statusFilter !== 'ALL' && (
                    <button
                      onClick={() => setStatusFilter('ALL')}
                      className="text-xs font-semibold text-indigo-600 hover:underline cursor-pointer"
                    >
                      Show All RFPs
                    </button>
                  )}
                </div>
              ) : (
                filteredRequests.map((req) => {
                  const isFocused = selectedRequest?.id === req.id;
                  const isChecked = checkedRequestIds.includes(req.id);
                  const dispatchedIds = getDispatchedTruckIdsForRequest(req, dispatches);
                  const dispatchedCount = dispatchedIds.size;
                  const eventDateStr = (req.serviceStartTime || '').split('T')[0] || 'TBD';

                  return (
                    <div
                      key={req.id}
                      onClick={() => selectRequestItem(req)}
                      className={`p-3.5 transition-colors cursor-pointer flex items-start gap-3 ${
                        isFocused
                          ? 'bg-indigo-50/80 dark:bg-indigo-950/40'
                          : isChecked
                          ? 'bg-slate-50 dark:bg-slate-800/50'
                          : 'hover:bg-slate-50 dark:hover:bg-slate-800/30'
                      }`}
                    >
                      {/* Multi-Select Checkbox */}
                      <button
                        type="button"
                        onClick={(e) => handleToggleCheckRequest(req, e)}
                        className="mt-0.5 text-slate-400 hover:text-indigo-600 shrink-0 cursor-pointer"
                        title="Select RFP for batch dispatch"
                      >
                        {isChecked ? (
                          <CheckSquare className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />
                        ) : (
                          <Square className="w-4 h-4" />
                        )}
                      </button>

                      {/* Main Row Content */}
                      <div className="flex-1 min-w-0 space-y-1">
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-xs font-bold text-slate-900 dark:text-white truncate">
                            {req.eventTitle || req.eventType}
                          </span>
                          <span className="text-[11px] font-mono text-slate-400 shrink-0">
                            #{(req.id || '').slice(-6)}
                          </span>
                        </div>

                        {/* Unboxed Metadata Row with Typographic Separators */}
                        <div className="flex flex-wrap items-center gap-1.5 text-xs text-slate-600 dark:text-slate-300">
                          <span className="font-medium truncate max-w-[130px]">
                            {req.clientName}
                          </span>
                          <span aria-hidden="true">·</span>
                          <span className="tabular-nums">{req.headcount} guests</span>
                          <span aria-hidden="true">·</span>
                          <span className="font-semibold text-emerald-600 dark:text-emerald-400 tabular-nums">
                            {req.budgetType === 'NO_BUDGET'
                              ? 'No Budget Specified'
                              : req.budgetType === 'PER_PERSON'
                              ? `$${req.budgetAmount}/guest`
                              : `$${(req.budgetAmount || 0).toLocaleString()}`}
                          </span>
                        </div>

                        {/* Status, Date & Dispatch Counts */}
                        <div className="flex flex-wrap items-center justify-between gap-2 pt-0.5 text-[11px]">
                          <div className="flex items-center gap-1.5 text-slate-500 dark:text-slate-400">
                            <span
                              className={`font-semibold ${
                                req.status === 'cancellation_pending'
                                  ? 'text-rose-600 dark:text-rose-400 font-extrabold'
                                  : req.status === 'PENDING'
                                  ? 'text-amber-600 dark:text-amber-400'
                                  : req.status === 'BIDDING_OPEN'
                                  ? 'text-emerald-600 dark:text-emerald-400'
                                  : req.status === 'AWARDED'
                                  ? 'text-purple-600 dark:text-purple-400'
                                  : 'text-slate-500'
                              }`}
                            >
                              {req.status === 'cancellation_pending'
                                ? '🚨 Cancel Requested'
                                : req.status === 'PENDING'
                                ? 'Pending Triage'
                                : req.status === 'BIDDING_OPEN'
                                ? 'Dispatched'
                                : (req.status || 'PENDING').replace(/_/g, ' ')}
                            </span>
                            <span aria-hidden="true">·</span>
                            <span className="font-mono tabular-nums">{eventDateStr}</span>
                          </div>

                          <div className="flex items-center gap-2 tabular-nums">
                            <span className="text-slate-500 dark:text-slate-400">
                              {dispatchedCount} trucks
                            </span>
                            <span aria-hidden="true" className="text-slate-300">
                              ·
                            </span>
                            <span className="font-semibold text-indigo-600 dark:text-indigo-400">
                              {req.bidsCount || 0} bids
                            </span>
                            {req.status === 'PENDING' && (
                              <button
                                type="button"
                                onClick={(e) => handleQuickBroadcastSingle(req, e)}
                                disabled={dispatching}
                                className="ml-1 px-2 py-0.5 bg-amber-500/10 hover:bg-amber-500/20 text-amber-700 dark:text-amber-300 border border-amber-500/30 rounded text-[10px] font-semibold transition-colors cursor-pointer"
                                title="Broadcast this RFP to all verified trucks immediately"
                              >
                                Broadcast
                              </button>
                            )}
                          </div>
                        </div>
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </div>

          {/* PANE 2 (Center 4 cols): Focused RFP Inspector & Competing Bid Proposals */}
          <div className="xl:col-span-4 space-y-4">
            {/* Batch Selection Banner if multiple RFPs are checked */}
            {checkedRequestIds.length > 1 && (
              <div className="bg-indigo-50 dark:bg-indigo-950 text-indigo-950 dark:text-white p-3.5 rounded-2xl border border-indigo-200 dark:border-indigo-500/30 space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-indigo-800 dark:text-indigo-200">
                    Batch Dispatch Queue ({checkedRequestIds.length} RFPs Selected)
                  </span>
                  <button
                    onClick={() => setCheckedRequestIds([])}
                    className="text-[11px] text-indigo-600 dark:text-indigo-300 hover:underline font-semibold cursor-pointer"
                  >
                    Clear All
                  </button>
                </div>
                <div className="flex flex-wrap gap-1.5 max-h-24 overflow-y-auto">
                  {targetDispatchRequests.map((r) => (
                    <span
                      key={r.id}
                      onClick={() => selectRequestItem(r)}
                      className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-[11px] font-medium cursor-pointer border ${
                        selectedRequest?.id === r.id
                          ? 'bg-indigo-600 text-white border-indigo-500'
                          : 'bg-white dark:bg-indigo-900/60 text-indigo-700 dark:text-indigo-200 border-indigo-200 dark:border-indigo-700/60 hover:bg-indigo-100 dark:hover:bg-indigo-800/60'
                      }`}
                    >
                      <span className="truncate max-w-[140px]">
                        {r.eventTitle || r.clientName}
                      </span>
                      <button
                        type="button"
                        onClick={(e) => handleToggleCheckRequest(r, e)}
                        className={selectedRequest?.id === r.id ? 'text-indigo-100 hover:text-white' : 'text-indigo-400 hover:text-indigo-700 dark:hover:text-white'}
                      >
                        <X className="w-3 h-3" />
                      </button>
                    </span>
                  ))}
                </div>
              </div>
            )}

            {!selectedRequest ? (
              <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-8 text-center text-xs text-slate-500">
                Select a Catering RFP from the left queue to inspect details and proposals.
              </div>
            ) : (
              <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 space-y-4">
                {/* Quick Prev/Next & Pending Navigation Bar */}
                {filteredRequests.length > 0 && (() => {
                  const idx = filteredRequests.findIndex((r) => r.id === selectedRequest.id);
                  const hasPrev = idx > 0;
                  const hasNext = idx >= 0 && idx < filteredRequests.length - 1;
                  const nextPending = filteredRequests.find(
                    (r) => r.status === 'PENDING' && r.id !== selectedRequest.id
                  );
                  return (
                    <div className="flex items-center justify-between gap-2 pb-3 border-b border-slate-100 dark:border-slate-800 text-[11px]">
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          disabled={!hasPrev}
                          onClick={() => hasPrev && selectRequestItem(filteredRequests[idx - 1])}
                          className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:bg-slate-200 dark:hover:bg-slate-700 font-semibold disabled:opacity-40 cursor-pointer disabled:cursor-not-allowed"
                        >
                          <ChevronLeft className="w-3.5 h-3.5" />
                          <span>Prev</span>
                        </button>
                        <span className="font-mono text-slate-400 px-1 tabular-nums">
                          {idx >= 0 ? `${idx + 1} / ${filteredRequests.length}` : `${filteredRequests.length}`}
                        </span>
                        <button
                          type="button"
                          disabled={!hasNext}
                          onClick={() => hasNext && selectRequestItem(filteredRequests[idx + 1])}
                          className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:bg-slate-200 dark:hover:bg-slate-700 font-semibold disabled:opacity-40 cursor-pointer disabled:cursor-not-allowed"
                        >
                          <span>Next</span>
                          <ChevronRight className="w-3.5 h-3.5" />
                        </button>
                      </div>

                      {nextPending && (
                        <button
                          type="button"
                          onClick={() => selectRequestItem(nextPending)}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-amber-50 dark:bg-amber-950/60 text-amber-700 dark:text-amber-300 border border-amber-200 dark:border-amber-800 hover:bg-amber-100 font-bold cursor-pointer"
                        >
                          <Clock className="w-3 h-3" />
                          <span>Next Pending</span>
                        </button>
                      )}
                    </div>
                  );
                })()}
                {/* Inspector Header */}
                <div className="flex items-start justify-between gap-3 pb-4 border-b border-slate-100 dark:border-slate-800">
                  <div className="space-y-1 min-w-0">
                    <div className="flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
                      <span className="font-mono font-semibold text-indigo-600 dark:text-indigo-400">
                        RFP #{(selectedRequest.id || '').slice(-6)}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span>{(selectedRequest.status || 'PENDING').replace(/_/g, ' ')}</span>
                    </div>
                    <h3 className="text-lg font-bold text-slate-900 dark:text-white leading-snug">
                      {selectedRequest.eventTitle || selectedRequest.eventType}
                    </h3>
                  </div>

                  <div className="flex items-center gap-1.5 shrink-0">
                    {selectedRequest.clientAccessToken && (
                      <a
                        href={`/catering/view/${selectedRequest.clientAccessToken}`}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-slate-100 dark:bg-slate-800 hover:bg-indigo-50 dark:hover:bg-indigo-950/60 text-slate-700 dark:text-slate-200 hover:text-indigo-600 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap"
                      >
                        <span>Quote Vault</span>
                        <ExternalLink className="h-3.5 w-3.5" />
                      </a>
                    )}
                    <button
                      onClick={() => handleDeleteRequest(selectedRequest.id)}
                      className="p-1.5 rounded-lg bg-rose-50 dark:bg-rose-950/50 text-rose-600 hover:bg-rose-100 transition-colors cursor-pointer"
                      title="Delete Catering RFP"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>

                {/* Organizer Contact Row with Quick Copy */}
                <div className="p-3.5 bg-slate-50 dark:bg-slate-800/50 rounded-xl border border-slate-200/70 dark:border-slate-800 space-y-2 text-xs">
                  <div className="flex items-center justify-between">
                    <span className="text-slate-500 dark:text-slate-400 font-medium">
                      Client Organizer
                    </span>
                    <span className="font-bold text-slate-900 dark:text-white">
                      {selectedRequest.clientName}
                    </span>
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-2 pt-1 border-t border-slate-200/60 dark:border-slate-700/60">
                    <button
                      onClick={() => copyToClipboard(selectedRequest.clientEmail, 'email')}
                      className="inline-flex items-center gap-1.5 text-slate-600 dark:text-slate-300 hover:text-indigo-600 cursor-pointer"
                      title="Copy client email"
                    >
                      <Mail className="w-3.5 h-3.5 text-slate-400" />
                      <span className="truncate max-w-[180px]">{selectedRequest.clientEmail}</span>
                      {copiedField === 'email' ? (
                        <Check className="w-3 h-3 text-emerald-500" />
                      ) : (
                        <Copy className="w-3 h-3 opacity-60" />
                      )}
                    </button>

                    {selectedRequest.clientPhone && (
                      <button
                        onClick={() => copyToClipboard(selectedRequest.clientPhone, 'phone')}
                        className="inline-flex items-center gap-1.5 text-slate-600 dark:text-slate-300 hover:text-indigo-600 cursor-pointer tabular-nums"
                        title="Copy client phone"
                      >
                        <Phone className="w-3.5 h-3.5 text-slate-400" />
                        <span>{formatPhoneNumber(selectedRequest.clientPhone)}</span>
                        {copiedField === 'phone' ? (
                          <Check className="w-3 h-3 text-emerald-500" />
                        ) : (
                          <Copy className="w-3 h-3 opacity-60" />
                        )}
                      </button>
                    )}
                  </div>
                </div>

                {/* Key Metrics 2x2 Grid */}
                <div className="grid grid-cols-2 gap-2.5 text-xs">
                  <div className="p-3 bg-slate-50 dark:bg-slate-800/40 rounded-xl border border-slate-100 dark:border-slate-800">
                    <span className="text-slate-400 block">Headcount</span>
                    <span className="text-sm font-bold text-slate-900 dark:text-white tabular-nums">
                      {selectedRequest.headcount} Guests
                    </span>
                  </div>

                  <div className="p-3 bg-slate-50 dark:bg-slate-800/40 rounded-xl border border-slate-100 dark:border-slate-800">
                    <span className="text-slate-400 block">Target Budget</span>
                    <span className="text-sm font-bold text-emerald-600 dark:text-emerald-400 tabular-nums">
                      {selectedRequest.budgetType === 'NO_BUDGET'
                        ? 'No Budget Specified'
                        : selectedRequest.budgetType === 'PER_PERSON'
                        ? `$${selectedRequest.budgetAmount}/guest`
                        : `$${(selectedRequest.budgetAmount || 0).toLocaleString()}`}
                    </span>
                  </div>

                  <div className="p-3 bg-slate-50 dark:bg-slate-800/40 rounded-xl border border-slate-100 dark:border-slate-800">
                    <span className="text-slate-400 block">Service Date</span>
                    <span className="text-sm font-bold text-slate-900 dark:text-white font-mono tabular-nums">
                      {(selectedRequest.serviceStartTime || '').split('T')[0] || 'TBD'}
                    </span>
                  </div>

                  <div className="p-3 bg-slate-50 dark:bg-slate-800/40 rounded-xl border border-slate-100 dark:border-slate-800">
                    <span className="text-slate-400 block">Dispatched Fleet</span>
                    <span className="text-sm font-bold text-indigo-600 dark:text-indigo-400 tabular-nums">
                      {selectedReqDispatchedIds.size} Truck(s)
                    </span>
                  </div>
                </div>

                {/* Venue & Special Notes */}
                <div className="space-y-2 text-xs text-slate-600 dark:text-slate-300">
                  <div className="flex items-start gap-2">
                    <MapPin className="h-4 w-4 text-slate-400 shrink-0 mt-0.5" />
                    <span>
                      <strong className="text-slate-800 dark:text-slate-200">Venue:</strong>{' '}
                      {selectedRequest.eventAddress}
                    </span>
                  </div>

                  {(selectedRequest.dietaryPreferences || []).length > 0 && (
                    <div className="flex items-start gap-2">
                      <ShieldCheck className="h-4 w-4 text-emerald-600 shrink-0 mt-0.5" />
                      <span>
                        <strong className="text-slate-800 dark:text-slate-200">Dietary:</strong>{' '}
                        {selectedRequest.dietaryPreferences.join(' · ')}
                      </span>
                    </div>
                  )}

                  {selectedRequest.specialRequests && (
                    <div className="p-3 bg-amber-50/70 dark:bg-amber-950/30 border border-amber-200/80 dark:border-amber-800/50 rounded-xl text-amber-900 dark:text-amber-200">
                      <strong>Notes:</strong> {selectedRequest.specialRequests}
                    </div>
                  )}

                  {/* Super Admin Cancellation Request Action Card */}
                  {selectedRequest.status === 'cancellation_pending' && (
                    <div className="p-4 bg-rose-50 dark:bg-rose-950/60 border-2 border-rose-300 dark:border-rose-700 rounded-2xl space-y-3">
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-black bg-rose-600 text-white uppercase tracking-wider">
                            🚨 Host Cancellation Request
                          </span>
                          <h4 className="text-xs font-extrabold text-rose-950 dark:text-rose-100 mt-1.5">
                            {selectedReqDispatchedIds.size === 0
                              ? 'Undispatched RFP — Restricted to Super Admin Review'
                              : `Dispatched to ${selectedReqDispatchedIds.size} Food Truck(s)`}
                          </h4>
                        </div>
                      </div>
                      <p className="text-xs text-rose-900 dark:text-rose-200 leading-relaxed">
                        <strong>Reason:</strong>{' '}
                        {selectedRequest.cancellationReason || 'Client requested event cancellation.'}
                      </p>
                      <div className="flex flex-wrap items-center gap-2 pt-1">
                        <button
                          type="button"
                          disabled={dispatching}
                          onClick={() => handleFinalizeAdminCancellation(selectedRequest)}
                          className="px-3.5 py-2 bg-rose-600 hover:bg-rose-700 text-white rounded-xl text-xs font-bold shadow-xs transition-colors cursor-pointer"
                        >
                          Approve &amp; Finalize Cancellation
                        </button>
                      </div>
                    </div>
                  )}
                </div>

                {/* Authorized Trucks on this RFP */}
                {selectedReqDispatchedIds.size > 0 && (
                  <div className="pt-3 border-t border-slate-100 dark:border-slate-800 space-y-2">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-bold text-slate-700 dark:text-slate-300">
                        Authorized Trucks ({selectedReqDispatchedIds.size})
                      </span>
                      <button
                        onClick={handleRevokeAllTrucksForSelected}
                        disabled={dispatching}
                        className="text-[11px] font-semibold text-rose-600 hover:underline cursor-pointer"
                      >
                        Revoke All
                      </button>
                    </div>
                    <div className="flex flex-wrap gap-1.5 max-h-32 overflow-y-auto">
                      {Array.from(selectedReqDispatchedIds).map((tId) => {
                        const tObj = trucks.find((t) => t.id === tId);
                        const tName = tObj?.name || tId;
                        return (
                          <span
                            key={tId}
                            className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-800 dark:text-slate-200"
                          >
                            <span className="truncate max-w-[140px]">{tName}</span>
                            <button
                              onClick={() => handleRevokeTruck(tId, tName)}
                              className="text-slate-400 hover:text-rose-500 cursor-pointer"
                              title="Revoke RFP access for this truck"
                            >
                              <X className="w-3 h-3" />
                            </button>
                          </span>
                        );
                      })}
                    </div>
                  </div>
                )}

                {/* Competing Proposals Submitted for this RFP (with Multi-Select Dispatch to Client!) */}
                <div className="pt-3 border-t border-slate-100 dark:border-slate-800 space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-bold text-slate-800 dark:text-slate-200">
                      Competing Bids Submitted ({selectedBids.length})
                    </span>
                    {selectedBids.length > 0 && (
                      <button
                        onClick={() => handleSelectAllBidsInList(selectedBids)}
                        className="text-[11px] font-semibold text-indigo-600 dark:text-indigo-400 hover:underline cursor-pointer"
                      >
                        {selectedBids.every((b) => checkedBidIds.includes(b.id))
                          ? 'Deselect Bids'
                          : 'Select All Bids'}
                      </button>
                    )}
                  </div>

                  {selectedBids.length === 0 ? (
                    <div className="p-4 bg-slate-50 dark:bg-slate-800/40 rounded-xl text-center text-xs text-slate-500">
                      No food truck proposals submitted yet for this RFP.
                    </div>
                  ) : (
                    <div className="space-y-2">
                      {selectedBids.map((bid) => {
                        const isBidChecked = checkedBidIds.includes(bid.id);
                        return (
                          <div
                            key={bid.id}
                            onClick={() => handleToggleCheckBid(bid.id)}
                            className={`p-3 rounded-xl border flex items-center justify-between gap-3 text-xs cursor-pointer transition-colors ${
                              isBidChecked
                                ? 'bg-indigo-50/70 dark:bg-indigo-950/40 border-indigo-400'
                                : 'bg-slate-50 dark:bg-slate-800/50 border-slate-200 dark:border-slate-700 hover:bg-slate-100/70'
                            }`}
                          >
                            <div className="flex items-center gap-2.5 min-w-0">
                              <input
                                type="checkbox"
                                checked={isBidChecked}
                                onChange={() => {}}
                                className="h-4 w-4 text-indigo-600 rounded border-slate-300"
                              />
                              <div className="min-w-0">
                                <div className="flex items-center gap-2">
                                  <span className="font-bold text-slate-900 dark:text-white truncate">
                                    {bid.truckName}
                                  </span>
                                  {bid.status === 'SELECTED' && (
                                    <span className="text-[11px] font-semibold text-emerald-600 dark:text-emerald-400">
                                      · Awarded
                                    </span>
                                  )}
                                </div>
                                <p className="text-[11px] text-slate-500">
                                  {(bid.lineItems || []).length} items ·{' '}
                                  {bid.servingsPerHourRate || 80} servings/hr
                                </p>
                              </div>
                            </div>

                            <div className="text-right tabular-nums shrink-0">
                              {bid.publicEventResponseMode === 'APPLY_TO_ATTEND' ? (
                                <>
                                  <span className="font-bold text-emerald-600 dark:text-emerald-400 block">
                                    $0 (Apply Free)
                                  </span>
                                  <span className="text-[11px] text-emerald-600/80 dark:text-emerald-400/80">
                                    Walk-Up Service
                                  </span>
                                </>
                              ) : bid.publicEventResponseMode === 'MINIMUM_GUARANTEE' ? (
                                <>
                                  <span className="font-bold text-amber-700 dark:text-amber-400 block">
                                    ${Number(bid.minimumGuaranteeAmount ?? bid.totalBidAmount ?? 0).toLocaleString()}
                                  </span>
                                  <span className="text-[11px] text-amber-600 dark:text-amber-400">
                                    Min. Guarantee
                                  </span>
                                </>
                              ) : (
                                <>
                                  <span className="font-bold text-slate-900 dark:text-white block">
                                    ${(bid.totalBidAmount || 0).toLocaleString()}
                                  </span>
                                  {bid.perPersonRate && (
                                    <span className="text-[11px] text-indigo-600 dark:text-indigo-400">
                                      ${bid.perPersonRate}/guest
                                    </span>
                                  )}
                                </>
                              )}
                            </div>
                          </div>
                        );
                      })}

                      {selectedBids.some((b) => checkedBidIds.includes(b.id)) && (
                        <button
                          onClick={() => handleDispatchSelectedBidsToClient(selectedBids)}
                          disabled={routingBids}
                          className="w-full py-2.5 px-3 bg-indigo-600 hover:bg-indigo-500 text-white rounded-xl text-xs font-bold flex items-center justify-center gap-2 transition-colors cursor-pointer"
                        >
                          <Send className="w-3.5 h-3.5" />
                          <span>
                            Dispatch{' '}
                            {selectedBids.filter((b) => checkedBidIds.includes(b.id)).length}{' '}
                            Selected Bid(s) to Client Vault
                          </span>
                        </button>
                      )}
                    </div>
                  )}
                </div>
              </div>
            )}
          </div>

          {/* PANE 3 (Right 4 cols): Verified Fleet Dispatch Selector & Action Dock */}
          <div className="xl:col-span-4 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl flex flex-col overflow-hidden sticky top-20">
            <div className="p-4 border-b border-slate-200 dark:border-slate-800 space-y-3">
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                    2. Choose Verified Fleet ({verifiedTrucks.length})
                  </h3>
                  <p className="text-[11px] text-slate-500 truncate">
                    {ghostTrucksCount} ghost truck(s) excluded
                  </p>
                </div>

                <div className="flex items-center gap-1.5 text-xs whitespace-nowrap shrink-0 pt-0.5">
                  <button
                    onClick={handleSelectUndispatchedTrucks}
                    className="text-[11px] font-semibold text-slate-600 dark:text-slate-300 hover:text-indigo-600 cursor-pointer whitespace-nowrap"
                    title="Select all verified trucks not yet dispatched to this RFP"
                  >
                    New Only
                  </button>
                  <span className="text-slate-300">·</span>
                  <button
                    onClick={handleSelectVisibleTrucks}
                    className="text-[11px] font-semibold text-indigo-600 dark:text-indigo-400 hover:underline cursor-pointer whitespace-nowrap"
                  >
                    {filteredVerifiedTrucks.length > 0 &&
                    filteredVerifiedTrucks.every((t) => selectedTruckIds.includes(t.id))
                      ? 'Deselect All'
                      : 'Select All'}
                  </button>
                </div>
              </div>

              {/* Search Fleet */}
              <div className="relative">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={truckSearch}
                  onChange={(e) => setTruckSearch(e.target.value)}
                  placeholder="Search trucks by name, cuisine, or city..."
                  className="w-full pl-8 pr-7 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-xs text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-indigo-500"
                />
                {truckSearch && (
                  <button
                    onClick={() => setTruckSearch('')}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>

              {/* Quick Cuisine & Dispatch Status Filters */}
              <div className="flex flex-wrap items-center gap-1">
                <button
                  onClick={() => setSelectedCuisine('ALL')}
                  className={`px-2.5 py-1 rounded-md text-[11px] font-semibold whitespace-nowrap shrink-0 cursor-pointer ${
                    selectedCuisine === 'ALL'
                      ? 'bg-slate-900 dark:bg-indigo-600 text-white'
                      : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300'
                  }`}
                >
                  All Cuisines
                </button>
                {availableCuisines.map((c) => (
                  <button
                    key={c}
                    onClick={() => setSelectedCuisine(c === selectedCuisine ? 'ALL' : c)}
                    title={c}
                    className={`px-2.5 py-1 rounded-md text-[11px] font-semibold max-w-[135px] truncate shrink-0 cursor-pointer ${
                      selectedCuisine === c
                        ? 'bg-slate-900 dark:bg-indigo-600 text-white'
                        : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200'
                    }`}
                  >
                    {c}
                  </button>
                ))}
              </div>

              <div className="flex items-center justify-between gap-1 pt-1 border-t border-slate-100 dark:border-slate-800 text-[11px]">
                <div className="flex items-center gap-1">
                  {(
                    [
                      { id: 'ALL', label: 'All Verified' },
                      { id: 'UNDISPATCHED', label: 'Not Dispatched' },
                      { id: 'DISPATCHED', label: 'Already Sent' }
                    ] as const
                  ).map((st) => (
                    <button
                      key={st.id}
                      onClick={() => setTruckStatusFilter(st.id)}
                      className={`px-2 py-0.5 rounded font-semibold cursor-pointer ${
                        truckStatusFilter === st.id
                          ? 'bg-indigo-50 dark:bg-indigo-950 text-indigo-700 dark:text-indigo-300'
                          : 'text-slate-500 hover:text-slate-800 dark:hover:text-slate-200'
                      }`}
                    >
                      {st.label}
                    </button>
                  ))}
                </div>
                <span className="font-semibold text-slate-500 tabular-nums">
                  {selectedTruckIds.length} selected
                </span>
              </div>
            </div>

            {/* Scrollable Truck List */}
            <div className="divide-y divide-slate-100 dark:divide-slate-800 max-h-[380px] overflow-y-auto">
              {filteredVerifiedTrucks.length === 0 ? (
                <div className="text-center py-8 px-4 text-xs text-slate-500">
                  No verified food trucks match your filter.
                </div>
              ) : (
                filteredVerifiedTrucks.map((truck) => {
                  const isChecked = selectedTruckIds.includes(truck.id);
                  const isAlreadyDispatched = selectedReqDispatchedIds.has(truck.id);
                  return (
                    <label
                      key={truck.id}
                      className={`p-3 flex items-center justify-between gap-3 cursor-pointer transition-colors ${
                        isChecked
                          ? 'bg-indigo-50/70 dark:bg-indigo-950/40'
                          : 'hover:bg-slate-50 dark:hover:bg-slate-800/40'
                      }`}
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <input
                          type="checkbox"
                          checked={isChecked}
                          onChange={() => handleToggleTruck(truck.id)}
                          className="h-4 w-4 text-indigo-600 rounded border-slate-300 focus:ring-indigo-500 shrink-0"
                        />
                        <div className="min-w-0">
                          <span className="text-xs font-bold text-slate-900 dark:text-white block truncate">
                            {truck.name}
                          </span>
                          <span className="text-[11px] text-slate-500 block truncate">
                            {truck.cuisine || 'Food Truck'}
                            {truck.city ? ` · ${truck.city}` : ''}
                          </span>
                        </div>
                      </div>

                      <div className="shrink-0 text-[11px]">
                        {isAlreadyDispatched ? (
                          <span className="font-semibold text-indigo-600 dark:text-indigo-400">
                            Dispatched
                          </span>
                        ) : (
                          <span className="text-emerald-600 dark:text-emerald-400 font-medium">
                            Verified
                          </span>
                        )}
                      </div>
                    </label>
                  );
                })
              )}
            </div>

            {/* Sticky Bottom Dispatch Action Dock */}
            <div className="p-4 bg-slate-50 dark:bg-slate-800/50 border-t border-slate-200 dark:border-slate-800 space-y-2.5">
              <div className="flex items-center justify-between text-xs text-slate-600 dark:text-slate-300">
                <span>Routing Target:</span>
                <span className="font-bold text-slate-900 dark:text-white tabular-nums">
                  {targetDispatchRequests.length} RFP(s) → {selectedTruckIds.length} Truck(s)
                </span>
              </div>

              <button
                onClick={() => handleDispatch(false)}
                disabled={
                  dispatching ||
                  targetDispatchRequests.length === 0 ||
                  selectedTruckIds.length === 0
                }
                className="w-full inline-flex items-center justify-center gap-2 py-2.5 px-4 bg-indigo-600 hover:bg-indigo-500 text-white rounded-xl text-xs font-bold shadow-2xs transition-colors disabled:opacity-50 cursor-pointer whitespace-nowrap"
              >
                {dispatching ? (
                  <>
                    <RefreshCw className="h-4 w-4 animate-spin" />
                    <span>Dispatching...</span>
                  </>
                ) : (
                  <>
                    <Zap className="h-4 w-4 text-amber-300" />
                    <span>
                      Dispatch{' '}
                      {targetDispatchRequests.length > 1
                        ? `${targetDispatchRequests.length} Selected RFPs`
                        : 'RFP'}{' '}
                      to {selectedTruckIds.length} Truck(s)
                    </span>
                  </>
                )}
              </button>

              <button
                onClick={() => handleDispatch(true)}
                disabled={dispatching || targetDispatchRequests.length === 0}
                className="w-full inline-flex items-center justify-center gap-2 py-2 px-4 bg-white dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-200 border border-slate-200 dark:border-slate-700 rounded-xl text-xs font-semibold transition-colors disabled:opacity-50 cursor-pointer whitespace-nowrap"
              >
                <Send className="h-3.5 w-3.5 text-indigo-600 dark:text-indigo-400" />
                <span>
                  Broadcast{' '}
                  {targetDispatchRequests.length > 1
                    ? `All ${targetDispatchRequests.length} Selected RFPs`
                    : 'RFP'}{' '}
                  to All {verifiedTrucks.length} Verified Trucks
                </span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* VIEW MODE 2: ALL SUBMITTED TRUCK PROPOSALS / BIDS MATRIX (Multi-Select & Route) */}
      {viewMode === 'ALL_BIDS_MATRIX' && (
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl overflow-hidden">
          <div className="p-5 border-b border-slate-200 dark:border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div>
              <h3 className="text-base font-bold text-slate-900 dark:text-white">
                All Submitted Food Truck Proposals ({allBids.length})
              </h3>
              <p className="text-xs text-slate-500">
                Select multiple vendor bids at once to dispatch and highlight in the Client Quote Vault.
              </p>
            </div>

            <div className="flex items-center gap-3">
              <button
                onClick={() => handleSelectAllBidsInList(allBids)}
                className="px-3 py-2 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 text-slate-700 dark:text-slate-200 rounded-xl text-xs font-semibold cursor-pointer"
              >
                {allBids.length > 0 && allBids.every((b) => checkedBidIds.includes(b.id))
                  ? 'Deselect All Bids'
                  : 'Select All Bids'}
              </button>

              <button
                onClick={() => handleDispatchSelectedBidsToClient(allBids)}
                disabled={routingBids || checkedBidIds.length === 0}
                className="px-4 py-2 bg-indigo-600 hover:bg-indigo-500 text-white rounded-xl text-xs font-bold flex items-center gap-2 disabled:opacity-50 cursor-pointer"
              >
                <Send className="w-3.5 h-3.5" />
                <span>Dispatch Selected Bids ({checkedBidIds.length}) to Clients</span>
              </button>
            </div>
          </div>

          {allBids.length === 0 ? (
            <div className="p-12 text-center text-xs text-slate-500">
              No vendor bids have been submitted yet across active catering requests.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/50 text-slate-500 dark:text-slate-400">
                    <th className="py-3 px-4 w-10">
                      <input
                        type="checkbox"
                        checked={
                          allBids.length > 0 &&
                          allBids.every((b) => checkedBidIds.includes(b.id))
                        }
                        onChange={() => handleSelectAllBidsInList(allBids)}
                        className="h-4 w-4 text-indigo-600 rounded border-slate-300"
                      />
                    </th>
                    <th className="py-3 px-4 font-semibold">Food Truck</th>
                    <th className="py-3 px-4 font-semibold">Target Event / Client</th>
                    <th className="py-3 px-4 font-semibold">Menu Scope</th>
                    <th className="py-3 px-4 font-semibold text-right">Rate / Guest</th>
                    <th className="py-3 px-4 font-semibold text-right">Total Bid</th>
                    <th className="py-3 px-4 font-semibold">Status</th>
                    <th className="py-3 px-4 font-semibold text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {allBids.map((bid) => {
                    const parentReq = requests.find((r) => r.id === bid.requestId);
                    const isChecked = checkedBidIds.includes(bid.id);
                    return (
                      <tr
                        key={bid.id}
                        onClick={() => handleToggleCheckBid(bid.id)}
                        className={`cursor-pointer transition-colors ${
                          isChecked
                            ? 'bg-indigo-50/60 dark:bg-indigo-950/30'
                            : 'hover:bg-slate-50 dark:hover:bg-slate-800/40'
                        }`}
                      >
                        <td className="py-3 px-4" onClick={(e) => e.stopPropagation()}>
                          <input
                            type="checkbox"
                            checked={isChecked}
                            onChange={() => handleToggleCheckBid(bid.id)}
                            className="h-4 w-4 text-indigo-600 rounded border-slate-300"
                          />
                        </td>
                        <td className="py-3 px-4 font-bold text-slate-900 dark:text-white">
                          {bid.truckName}
                        </td>
                        <td className="py-3 px-4 text-slate-600 dark:text-slate-300">
                          <span className="font-semibold text-slate-800 dark:text-slate-200 block">
                            {parentReq?.eventTitle || parentReq?.eventType || `RFP #${(bid.requestId || '').slice(-6)}`}
                          </span>
                          <span className="text-[11px] text-slate-400">
                            {parentReq?.clientName || 'Client'} · {parentReq?.headcount || 0} guests
                          </span>
                        </td>
                        <td className="py-3 px-4 text-slate-600 dark:text-slate-300 tabular-nums">
                          {(bid.lineItems || []).length} items · {bid.servingsPerHourRate || 80}/hr
                        </td>
                        <td className="py-3 px-4 text-right font-mono tabular-nums text-slate-700 dark:text-slate-300">
                          {bid.publicEventResponseMode === 'APPLY_TO_ATTEND'
                            ? 'Walk-Up ($0)'
                            : bid.publicEventResponseMode === 'MINIMUM_GUARANTEE'
                            ? 'Min. Guarantee'
                            : bid.perPersonRate
                            ? `$${bid.perPersonRate}`
                            : '—'}
                        </td>
                        <td className="py-3 px-4 text-right font-mono font-bold tabular-nums text-emerald-600 dark:text-emerald-400">
                          {bid.publicEventResponseMode === 'APPLY_TO_ATTEND'
                            ? '$0 (Free)'
                            : `$${Number(bid.minimumGuaranteeAmount ?? bid.totalBidAmount ?? 0).toLocaleString()}`}
                        </td>
                        <td className="py-3 px-4">
                          <span
                            className={`font-semibold ${
                              bid.status === 'SELECTED'
                                ? 'text-emerald-600 dark:text-emerald-400'
                                : 'text-slate-600 dark:text-slate-400'
                            }`}
                          >
                            {bid.status}
                          </span>
                        </td>
                        <td
                          className="py-3 px-4 text-right"
                          onClick={(e) => e.stopPropagation()}
                        >
                          {parentReq && (
                            <button
                              onClick={() => {
                                selectRequestItem(parentReq);
                                setViewMode('DISPATCH_WORKSPACE');
                              }}
                              className="inline-flex items-center gap-1 text-indigo-600 dark:text-indigo-400 hover:underline font-semibold cursor-pointer"
                            >
                              <span>Inspect RFP</span>
                              <ChevronRight className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* VIEW MODE 3: UTM & CAMPAIGN ATTRIBUTION ANALYTICS */}
      {viewMode === 'UTM_ANALYTICS' && <UtmAttributionAnalytics />}
    </div>
  );
}

export default CateringDispatchConsole;
