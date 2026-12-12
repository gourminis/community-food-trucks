import React, { useState, useEffect, useMemo, useCallback } from 'react';
import { useAuth } from '../../firebase';
import { 
  MapPin, 
  Truck, 
  Calendar, 
  CheckCircle2, 
  XCircle, 
  Clock, 
  Search, 
  Filter, 
  AlertTriangle, 
  Check, 
  X, 
  RefreshCw, 
  Building2, 
  SlidersHorizontal,
  ChevronDown,
  Info,
  CalendarCheck,
  AlertCircle,
  ShieldCheck,
  Layers,
  ArrowUpDown,
  Square,
  Trash2,
  Edit3,
  Receipt,
  Zap,
  Sparkles,
  CalendarDays,
  Inbox,
  DollarSign,
  Settings,
  Tag,
  ExternalLink
} from 'lucide-react';
import { locationService } from '../../services/locationService';
import { bookingRequestService } from '../../services/bookingRequestService';
import { scheduleService, isDateInPast } from '../../services/scheduleService';
import { useDebouncedValue } from '../../hooks/useDebounce';
import { Location, BookingRequest, BookingRequestStatus, Truck as TruckType } from '../../types';
import { ParkingLocationSetup } from './ParkingLocationSetup';
import { LedgerDashboardView } from '../admin/LedgerDashboardView';
import { SpotFeeManagementPortal } from '../SpotFeeManagementPortal';
import { SpotManagement } from './SpotManagement';
import { ShiftBuilder } from '../owner/ShiftBuilder';
import { processBookingWithVaultBilling } from '../../services/vaultPaymentService';
import { fetchActiveLocationRate, calculateDynamicSpotFee } from '../../services/ledgerService';
import { formatSlot12h } from '../../utils/timeUtils';
import { db } from '../../firebase';
import { collection, query, where, onSnapshot } from 'firebase/firestore';
import { truckService } from '../../services/truckService';
import { audioChime } from '../../utils/audioChime';
import { LocationSyncStatusPill, LocationSyncStatusModal } from './LocationSyncStatusModal';
import { LocationDragDropCalendar } from './LocationDragDropCalendar';
import { LocationShiftSpotMasterSchedule } from './LocationShiftSpotMasterSchedule';
import { EditFastShiftPresetsModal } from './EditFastShiftPresetsModal';
import { useTheme } from '../../context/ThemeContext';

interface LocationManagerDashboardProps {
  initialLocationId?: string;
  onNavigateToCalendar?: (locationId?: string) => void;
  onNavigateToPortalTab?: (
    tabId: 'inbox' | 'blocks' | 'hubs' | 'perks' | 'spot_fees' | 'compliance' | 'tax_lookup' | 'ledger' | 'billing',
    locationId?: string,
    subSection?: 'core' | 'stalls' | 'amenities' | 'contacts' | 'perks' | 'delegation'
  ) => void;
}

export function LocationManagerDashboard({
  initialLocationId,
  onNavigateToCalendar,
  onNavigateToPortalTab
}: LocationManagerDashboardProps) {
  // ==========================================
  // 1. ALL REACT HOOKS AT ABSOLUTE TOP LEVEL
  // ==========================================
  const { currentUser } = useAuth();
  const { designVariant, toggleDesignVariant } = useTheme();

  // Primary state
  const [locations, setLocations] = useState<Location[]>([]);
  const [trucks, setTrucks] = useState<Record<string, TruckType>>({});
  const [selectedLocationId, setSelectedLocationId] = useState<string>(initialLocationId || 'all');
  const [locationSubTab, setLocationSubTab] = useState<'inbox' | 'shift_builder' | 'calendar' | 'ledger' | 'spot_fees' | 'spot_management' | 'settings'>('inbox');
  const [requests, setRequests] = useState<BookingRequest[]>([]);
  const [loadingLocations, setLoadingLocations] = useState<boolean>(true);
  const [loadingRequests, setLoadingRequests] = useState<boolean>(true);
  const [statusFilter, setStatusFilter] = useState<BookingRequestStatus | 'all'>('pending');
  const [rawSearchInput, setRawSearchInput] = useState<string>('');
  const [dateFilter, setDateFilter] = useState<string>('all');
  const [customDate, setCustomDate] = useState<string>('');

  // Parking Location Setup Modal state
  const [showParkingSetupModal, setShowParkingSetupModal] = useState<boolean>(false);
  const [setupLocationId, setSetupLocationId] = useState<string>('');
  const [setupSpotNumber, setSetupSpotNumber] = useState<number>(1);
  const [showSyncModal, setShowSyncModal] = useState<boolean>(false);
  const [showFastPresetModal, setShowFastPresetModal] = useState<boolean>(false);

  // Per-card local UI states
  const [selectedParkingLocations, setSelectedParkingLocations] = useState<Record<string, number>>({});
  const [denyingRequestId, setDenyingRequestId] = useState<string | null>(null);
  const [denialReasons, setDenialReasons] = useState<Record<string, string>>({});
  const [actionInProgressId, setActionInProgressId] = useState<string | null>(null);
  const [feedbackMessage, setFeedbackMessage] = useState<{ id: string; text: string; type: 'success' | 'error' } | null>(null);

  // Administrative overrides
  const [modifyingRequestId, setModifyingRequestId] = useState<string | null>(null);
  const [deletingRequestId, setDeletingRequestId] = useState<string | null>(null);

  // Debounced search query (300ms)
  const debouncedSearch = useDebouncedValue(rawSearchInput, 300);

  // Helper date values
  const todayStr = useMemo(() => {
    const d = new Date();
    const year = d.getFullYear();
    const month = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    return `${year}-${month}-${day}`;
  }, []);

  // Fetch Managed Locations and Trucks catalog on mount
  useEffect(() => {
    let isMounted = true;
    const loadLocations = async () => {
      try {
        setLoadingLocations(true);
        const [data, trucksList] = await Promise.all([
          locationService.getAllLocations(),
          truckService.getAllTrucks().catch(() => [])
        ]);
        if (isMounted) {
          setLocations(data);
          const trkMap: Record<string, TruckType> = {};
          trucksList.forEach(t => { trkMap[t.id] = t; });
          setTrucks(trkMap);

          if (initialLocationId && data.some(l => l.id === initialLocationId)) {
            setSelectedLocationId(initialLocationId);
          }
        }
      } catch (err) {
        console.error('[LocationManagerDashboard] Failed to load locations:', err);
      } finally {
        if (isMounted) setLoadingLocations(false);
      }
    };

    loadLocations();
    return () => {
      isMounted = false;
    };
  }, [initialLocationId]);

  // Real-time Event-Driven onSnapshot Subscription to 'booking_requests'
  useEffect(() => {
    if (!selectedLocationId) return;

    setLoadingRequests(true);

    const bookingRequestsCol = collection(db, 'booking_requests');
    const q = selectedLocationId === 'all'
      ? query(bookingRequestsCol)
      : query(
          bookingRequestsCol,
          where('locationId', '==', selectedLocationId)
        );

    const unsubscribe = onSnapshot(
      q,
      (snapshot) => {
        const items: BookingRequest[] = snapshot.docs
          .map(docSnap => {
            const data = docSnap.data();
            return {
              id: docSnap.id,
              ...data,
              locationId: data.locationId || data.location_id || '',
              truckId: data.truckId || data.truck_id || '',
              truckName: data.truckName || data.truck_name || 'Food Truck',
              targetDate: data.targetDate || data.date || '',
              targetTimeSlot: data.targetTimeSlot || (data.startTime && data.endTime ? `${data.startTime} - ${data.endTime}` : '11:00 AM - 02:00 PM'),
              status: data.status || 'pending',
              parkingLocationNumber: data.parkingLocationNumber !== undefined ? data.parkingLocationNumber : (data.spotNumber ? Number(data.spotNumber) : null),
              notes: data.notes || '',
              ownerId: data.ownerId || '',
              createdAt: data.createdAt,
              updatedAt: data.updatedAt
            } as BookingRequest;
          })
          .filter(req => req.requestType !== 'rfp_catering_inquiry');

        items.sort((a, b) => {
          const timeA = a.createdAt?.toMillis ? a.createdAt.toMillis() : (a.createdAt?.seconds ? a.createdAt.seconds * 1000 : 0);
          const timeB = b.createdAt?.toMillis ? b.createdAt.toMillis() : (b.createdAt?.seconds ? b.createdAt.seconds * 1000 : 0);
          return timeB - timeA;
        });

        setRequests([...items]);
        setLoadingRequests(false);

        setSelectedParkingLocations(prev => {
          const next = { ...prev };
          items.forEach(req => {
            if (req.id && !next[req.id]) {
              next[req.id] = req.parkingLocationNumber || 1;
            }
          });
          return next;
        });
      },
      (error) => {
        console.error("[LocationManagerDashboard] Firestore onSnapshot error:", error);
        setLoadingRequests(false);
      }
    );

    return () => {
      unsubscribe();
    };
  }, [selectedLocationId]);

  // Clear feedback messages after 4 seconds
  useEffect(() => {
    if (!feedbackMessage) return;
    const timer = setTimeout(() => {
      setFeedbackMessage(null);
    }, 4000);
    return () => clearTimeout(timer);
  }, [feedbackMessage]);

  // Ensure spot fees tab is not active when All Hubs Combined is selected
  useEffect(() => {
    if (selectedLocationId === 'all' && locationSubTab === 'spot_fees') {
      setLocationSubTab('calendar');
    }
  }, [selectedLocationId, locationSubTab]);

  const locationsMap = useMemo(() => {
    const map = new Map<string, Location>();
    locations.forEach(loc => map.set(loc.id, loc));
    return map;
  }, [locations]);

  const currentSelectedLocation = useMemo(() => {
    if (selectedLocationId === 'all') return null;
    return locationsMap.get(selectedLocationId) || null;
  }, [selectedLocationId, locationsMap]);

  const occupiedSpotsMap = useMemo(() => {
    const map = new Map<string, Set<number>>();
    requests.forEach(req => {
      if (req.status === 'approved' && req.parkingLocationNumber) {
        const key = `${req.locationId}_${req.targetDate}`;
        if (!map.has(key)) {
          map.set(key, new Set<number>());
        }
        map.get(key)!.add(req.parkingLocationNumber);
      }
    });
    return map;
  }, [requests]);

  const filteredRequests = useMemo(() => {
    return requests.filter(req => {
      if (selectedLocationId !== 'all' && req.locationId !== selectedLocationId) {
        return false;
      }
      if (statusFilter !== 'all' && req.status !== statusFilter) {
        return false;
      }
      if (dateFilter === 'today' && req.targetDate !== todayStr) {
        return false;
      }
      if (dateFilter === 'upcoming') {
        if (!req.targetDate || req.targetDate < todayStr) return false;
      }
      if (dateFilter === 'custom' && customDate && req.targetDate !== customDate) {
        return false;
      }
      if (debouncedSearch.trim()) {
        const queryLower = debouncedSearch.trim().toLowerCase();
        const truckMatch = (req.truckName || '').toLowerCase().includes(queryLower);
        const notesMatch = (req.notes || '').toLowerCase().includes(queryLower);
        const locObj = locationsMap.get(req.locationId);
        const locMatch = locObj ? (locObj.name || '').toLowerCase().includes(queryLower) : false;

        if (!truckMatch && !notesMatch && !locMatch) {
          return false;
        }
      }
      return true;
    }).sort((a, b) => {
      if (a.status === 'pending' && b.status !== 'pending') return -1;
      if (a.status !== 'pending' && b.status === 'pending') return 1;
      return (a.targetDate || '').localeCompare(b.targetDate || '');
    });
  }, [requests, selectedLocationId, statusFilter, dateFilter, customDate, todayStr, debouncedSearch, locationsMap]);

  const summaryCounts = useMemo(() => {
    const relevant = selectedLocationId === 'all' 
      ? requests 
      : requests.filter(r => r.locationId === selectedLocationId);

    const pending = relevant.filter(r => r.status === 'pending').length;
    const approved = relevant.filter(r => r.status === 'approved').length;
    const rejected = relevant.filter(r => r.status === 'rejected').length;
    const total = relevant.length;

    return { pending, approved, rejected, total };
  }, [requests, selectedLocationId]);

  const handleParkingLocationSelect = useCallback((requestId: string, locationNumber: number) => {
    setSelectedParkingLocations(prev => ({
      ...prev,
      [requestId]: locationNumber
    }));
  }, []);

  const handleApproveRequest = useCallback(async (req: BookingRequest) => {
    if (actionInProgressId) return;

    if (isDateInPast(req.targetDate)) {
      setFeedbackMessage({
        id: req.id,
        text: 'Cannot approve requests with past service dates.',
        type: 'error'
      });
      return;
    }

    const chosenStallId = selectedParkingLocations[req.id] || req.parkingLocationNumber || 1;

    try {
      setActionInProgressId(req.id);

      const activeBookingObject = {
        ...req,
        locationId: req.locationId || (selectedLocationId !== 'all' ? selectedLocationId : locations[0]?.id || 'default'),
        reviewedBy: currentUser?.uid || 'location_manager'
      };

      const reqFee = (req as any).feeAmount ?? (req as any).dailyFee ?? (req as any).spotFee;
      let activeFeeAmount = reqFee;

      if (activeFeeAmount === undefined || activeFeeAmount === null) {
        try {
          const rateConfig = await fetchActiveLocationRate(activeBookingObject.locationId);
          const breakdown = calculateDynamicSpotFee(rateConfig, {
            assignedStallNumber: chosenStallId,
            targetDate: activeBookingObject.targetDate || (activeBookingObject as any).date,
            startTime: (activeBookingObject as any).startTime
          });
          activeFeeAmount = breakdown.finalFee;
        } catch (err) {
          const locObj = locationsMap.get(activeBookingObject.locationId);
          activeFeeAmount = (locObj as any)?.spotFeeRate || (locObj as any)?.spotFee || 50;
        }
      }

      const res = await processBookingWithVaultBilling(activeBookingObject, chosenStallId, activeFeeAmount);

      if (res.success) {
        audioChime.playApprovalChime();
        setFeedbackMessage({
          id: req.id,
          text: res.paymentProcessed
            ? `⚡ ${res.message} (Stall #${chosenStallId})`
            : `⚠️ ${res.message} (Stall #${chosenStallId})`,
          type: 'success'
        });
      } else {
        setFeedbackMessage({
          id: req.id,
          text: res.message || 'Failed to execute vault billing approval pipeline.',
          type: 'error'
        });
      }
    } catch (err: any) {
      console.error('[LocationManagerDashboard] Failed to execute atomic approval:', err);
      setFeedbackMessage({
        id: req.id,
        text: err?.message || 'Failed to approve booking request.',
        type: 'error'
      });
    } finally {
      setActionInProgressId(null);
    }
  }, [actionInProgressId, selectedParkingLocations, currentUser, locationsMap, locations, selectedLocationId]);

  const handleInitiateDeny = useCallback((requestId: string) => {
    setDenyingRequestId(requestId);
    if (!denialReasons[requestId]) {
      setDenialReasons(prev => ({
        ...prev,
        [requestId]: 'Requested Parking Location unavailable for this time window.'
      }));
    }
  }, [denialReasons]);

  const handleCancelDeny = useCallback(() => {
    setDenyingRequestId(null);
  }, []);

  const handleConfirmDeny = useCallback(async (req: BookingRequest) => {
    if (actionInProgressId) return;

    const reason = denialReasons[req.id]?.trim() || 'Request declined by Location Manager';

    try {
      setActionInProgressId(req.id);
      await bookingRequestService.rejectBookingRequest(
        req.id,
        reason,
        currentUser?.uid || 'location_manager'
      );

      setDenyingRequestId(null);
      setFeedbackMessage({
        id: req.id,
        text: 'Request declined successfully.',
        type: 'success'
      });
    } catch (err: any) {
      console.error('[LocationManagerDashboard] Failed to deny request:', err);
      setFeedbackMessage({
        id: req.id,
        text: err?.message || 'Failed to decline request.',
        type: 'error'
      });
    } finally {
      setActionInProgressId(null);
    }
  }, [actionInProgressId, denialReasons, currentUser]);

  const handleDeleteRequest = useCallback(async (reqId: string) => {
    try {
      setActionInProgressId(reqId);
      await bookingRequestService.deleteBookingRequest(reqId);

      setDeletingRequestId(null);
      setFeedbackMessage({
        id: reqId,
        text: 'Request deleted.',
        type: 'success'
      });
    } catch (err: any) {
      console.error('[LocationManagerDashboard] Failed to delete request:', err);
      setFeedbackMessage({
        id: reqId,
        text: err?.message || 'Failed to delete request.',
        type: 'error'
      });
    } finally {
      setActionInProgressId(null);
    }
  }, []);

  const handleModifyStatus = useCallback(async (req: BookingRequest, newStatus: BookingRequestStatus) => {
    try {
      setActionInProgressId(req.id);
      const spotToUse = selectedParkingLocations[req.id] || req.parkingLocationNumber || 1;

      await bookingRequestService.updateBookingRequestStatus(
        req.id,
        newStatus,
        newStatus === 'approved' ? spotToUse : (req.parkingLocationNumber || null),
        undefined,
        currentUser?.uid || 'location_manager'
      );

      setModifyingRequestId(null);
      setFeedbackMessage({
        id: req.id,
        text: `Status updated to ${newStatus.toUpperCase()}.`,
        type: 'success'
      });
    } catch (err: any) {
      console.error('[LocationManagerDashboard] Failed to modify status:', err);
      setFeedbackMessage({
        id: req.id,
        text: err?.message || 'Failed to modify status.',
        type: 'error'
      });
    } finally {
      setActionInProgressId(null);
    }
  }, [selectedParkingLocations, currentUser]);

  const formatTargetDate = (dateStr: string) => {
    if (!dateStr) return 'Unscheduled';
    const parts = dateStr.split('-');
    if (parts.length !== 3) return dateStr;
    const year = parseInt(parts[0], 10);
    const month = parseInt(parts[1], 10) - 1;
    const day = parseInt(parts[2], 10);
    const d = new Date(year, month, day);
    return d.toLocaleDateString(undefined, {
      weekday: 'short',
      month: 'short',
      day: 'numeric',
      year: 'numeric'
    });
  };

  if (designVariant === 'variation5') {
    return (
      <div className="v5-theme-scope space-y-8 pb-16 w-full max-w-7xl mx-auto overflow-x-hidden">
        {/* 1. ACTIVE MANAGED HUBS HEADER & GRID */}
        <section>
          <div className="flex flex-wrap items-center justify-between gap-3 mb-3">
            <div className="flex items-center gap-3">
              <span className="v5-label !mb-0">Active Managed Hubs</span>
              <LocationSyncStatusPill
                locations={locations}
                trucks={Object.values(trucks)}
                bookingRequests={requests}
                onOpenModal={() => setShowSyncModal(true)}
              />
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={toggleDesignVariant}
                className="v5-btn v5-btn-secondary"
                title="Switch back to Original Design"
              >
                Theme: Variation 5
              </button>
              <button
                type="button"
                onClick={() => {
                  const targetLocId = selectedLocationId !== 'all' ? selectedLocationId : (locations[0]?.id || '');
                  if (onNavigateToPortalTab) {
                    onNavigateToPortalTab('hubs', targetLocId, 'stalls');
                  } else {
                    setSetupLocationId(targetLocId);
                    setSetupSpotNumber(1);
                    setShowParkingSetupModal(true);
                  }
                }}
                className="v5-btn"
              >
                Configure Stalls
              </button>
            </div>
          </div>

          {loadingLocations ? (
            <div className="v5-empty-state !py-8">
              <span className="v5-label !mb-0">Loading managed hubs...</span>
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
              <button
                type="button"
                onClick={() => setSelectedLocationId('all')}
                className={`v5-hub-card ${selectedLocationId === 'all' ? 'active' : ''}`}
              >
                <div className="font-bold text-[0.85rem] mb-1 truncate">Global View</div>
                <div className="text-[0.7rem] opacity-60 truncate">
                  All Hubs Combined ({summaryCounts.pending} pending)
                </div>
              </button>

              {locations.map(loc => {
                const isSelected = selectedLocationId === loc.id;
                const locPending = requests.filter(r => r.locationId === loc.id && r.status === 'pending').length;
                const capacity = loc.maxTruckCapacity || 4;
                return (
                  <button
                    key={loc.id}
                    type="button"
                    onClick={() => setSelectedLocationId(loc.id)}
                    className={`v5-hub-card ${isSelected ? 'active' : ''}`}
                  >
                    <div className="flex items-center justify-between gap-2 mb-1">
                      <div className="font-bold text-[0.85rem] truncate" title={loc.name}>
                        {loc.name}
                      </div>
                      {locPending > 0 && (
                        <span className="v5-badge shrink-0">{locPending}</span>
                      )}
                    </div>
                    <div className="text-[0.7rem] opacity-60 flex items-center justify-between gap-2">
                      <span className="truncate">{loc.address.split(',')[0]}</span>
                      <span className="font-mono shrink-0">{capacity} stalls</span>
                    </div>
                  </button>
                );
              })}
            </div>
          )}

          {currentSelectedLocation && (
            <div className="mt-3 p-3 border border-[var(--v5-border)] bg-[var(--v5-surface)] flex flex-col md:flex-row md:items-center justify-between gap-2 text-xs">
              <div className="flex items-center gap-2">
                <span className="v5-label !mb-0 !opacity-80">{currentSelectedLocation.name}:</span>
                <span className="opacity-75">{currentSelectedLocation.address}</span>
              </div>
              <div className="flex flex-wrap items-center gap-3 font-mono text-[11px]">
                <span>STALLS: <strong>{currentSelectedLocation.maxTruckCapacity || 4}</strong></span>
                {currentSelectedLocation.operatingHours && (
                  <span>HOURS: <strong>{currentSelectedLocation.operatingHours}</strong></span>
                )}
                {currentSelectedLocation.contactPhone && (
                  <span>TEL: <strong>{currentSelectedLocation.contactPhone}</strong></span>
                )}
              </div>
            </div>
          )}
        </section>

        {/* 2. INNER PROPERTY CONFIGURATION SUB-TABS + MAIN CONTENT */}
        <section className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* LEFT INNER SUB-TAB NAVIGATION (Unique Inbox Tools + Main Sidebar Shortcuts) */}
          <div className="lg:col-span-3 border border-[var(--v5-border)] bg-[var(--v5-sidebar-bg)] p-4">
            <span className="v5-label mb-3">Inbox &amp; Shift Tools</span>
            <nav className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-1 gap-1">
              <button
                type="button"
                onClick={() => setLocationSubTab('inbox')}
                className={`v5-nav-item ${locationSubTab === 'inbox' ? 'active' : ''}`}
              >
                <span className="truncate">Booking Requests</span>
                {summaryCounts.pending > 0 && (
                  <span className="v5-badge">{summaryCounts.pending}</span>
                )}
              </button>
              <button
                type="button"
                onClick={() => setLocationSubTab('shift_builder')}
                className={`v5-nav-item ${locationSubTab === 'shift_builder' ? 'active' : ''}`}
              >
                <span className="truncate">Shift Coordinator</span>
              </button>
              <button
                type="button"
                onClick={() => setLocationSubTab('spot_management')}
                className={`v5-nav-item ${locationSubTab === 'spot_management' ? 'active' : ''}`}
              >
                <span className="truncate">Spot Management</span>
              </button>
              <button
                type="button"
                onClick={() => setShowFastPresetModal(true)}
                className="v5-nav-item"
              >
                <span className="truncate">Fast Shift Presets</span>
              </button>
            </nav>

            <div className="mt-4 pt-4 border-t border-[var(--v5-border)]">
              <span className="v5-label mb-2">Portal Shortcuts</span>
              <nav className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-1 gap-1">
                <button
                  type="button"
                  onClick={() => {
                    const targetLoc = selectedLocationId !== 'all' ? selectedLocationId : undefined;
                    if (onNavigateToPortalTab) onNavigateToPortalTab('blocks', targetLoc);
                    else if (onNavigateToCalendar) onNavigateToCalendar(targetLoc);
                    else setLocationSubTab('calendar');
                  }}
                  className="v5-nav-item"
                >
                  <span className="truncate">Weekly Shift Calendar ↗</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    const targetLoc = selectedLocationId !== 'all' ? selectedLocationId : (locations[0]?.id || undefined);
                    if (onNavigateToPortalTab) onNavigateToPortalTab('hubs', targetLoc, 'stalls');
                    else setLocationSubTab('settings');
                  }}
                  className="v5-nav-item"
                >
                  <span className="truncate">Locations &amp; Stalls ↗</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    const targetLoc = selectedLocationId !== 'all' ? selectedLocationId : (locations[0]?.id || undefined);
                    if (onNavigateToPortalTab) onNavigateToPortalTab('perks', targetLoc);
                    else setLocationSubTab('settings');
                  }}
                  className="v5-nav-item"
                >
                  <span className="truncate">Sponsored Perks ↗</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    const targetLoc = selectedLocationId !== 'all' ? selectedLocationId : (locations[0]?.id || undefined);
                    if (onNavigateToPortalTab) onNavigateToPortalTab('spot_fees', targetLoc);
                    else setLocationSubTab('spot_fees');
                  }}
                  className="v5-nav-item"
                >
                  <span className="truncate">Spot Fees &amp; Pricing ↗</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    const targetLoc = selectedLocationId !== 'all' ? selectedLocationId : undefined;
                    if (onNavigateToPortalTab) onNavigateToPortalTab('ledger', targetLoc);
                    else setLocationSubTab('ledger');
                  }}
                  className="v5-nav-item"
                >
                  <span className="truncate">Financial Ledger ↗</span>
                </button>
              </nav>
            </div>
          </div>

          {/* RIGHT MAIN CONTENT VIEWPORT */}
          <div className="lg:col-span-9 space-y-6 w-full min-w-0">
            {locationSubTab === 'calendar' ? (
              <div className="border border-[var(--v5-border)] bg-[var(--v5-surface)] p-4">
                <LocationShiftSpotMasterSchedule initialLocationId={selectedLocationId} />
              </div>
            ) : locationSubTab === 'shift_builder' ? (
              <div className="border border-[var(--v5-border)] bg-[var(--v5-surface)] p-6">
                <ShiftBuilder
                  locationId={selectedLocationId !== 'all' ? selectedLocationId : undefined}
                  locations={locations}
                  onShiftCreated={() => {}}
                />
              </div>
            ) : locationSubTab === 'spot_fees' ? (
              <div className="border border-[var(--v5-border)] bg-[var(--v5-surface)] p-6">
                <SpotFeeManagementPortal
                  locationId={selectedLocationId !== 'all' ? selectedLocationId : (locations[0]?.id || 'default')}
                  adminId={currentUser?.uid || 'admin'}
                />
              </div>
            ) : locationSubTab === 'spot_management' ? (
              <SpotManagement
                locationId={selectedLocationId}
                locations={locations}
                onNavigateToShiftCoordinator={() => setLocationSubTab('shift_builder')}
              />
            ) : locationSubTab === 'ledger' ? (
              <div className="border border-[var(--v5-border)] bg-[var(--v5-surface)] p-6">
                <LedgerDashboardView
                  locationId={selectedLocationId !== 'all' ? selectedLocationId : undefined}
                />
              </div>
            ) : locationSubTab === 'settings' ? (
              <div className="border border-[var(--v5-border)] bg-[var(--v5-surface)] p-6 space-y-6">
                <div className="flex items-center justify-between pb-4 border-b border-[var(--v5-border)]">
                  <div>
                    <span className="v5-label mb-1">Configuration</span>
                    <h3 className="text-lg font-extrabold">Property &amp; Stall Configuration</h3>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setSetupLocationId(selectedLocationId !== 'all' ? selectedLocationId : (locations[0]?.id || ''));
                      setSetupSpotNumber(1);
                      setShowParkingSetupModal(true);
                    }}
                    className="v5-btn"
                  >
                    Configure Stalls &amp; Layout
                  </button>
                </div>

                {currentSelectedLocation ? (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div className="v5-stat-card">
                      <span className="v5-label mb-1">Property Name</span>
                      <span className="text-sm font-bold block">{currentSelectedLocation.name}</span>
                    </div>
                    <div className="v5-stat-card">
                      <span className="v5-label mb-1">Address</span>
                      <span className="text-sm font-bold block truncate">{currentSelectedLocation.address}</span>
                    </div>
                    <div className="v5-stat-card">
                      <span className="v5-label mb-1">Max Truck Capacity</span>
                      <span className="v5-stat-val !text-base">{currentSelectedLocation.maxTruckCapacity || 4} Stalls</span>
                    </div>
                    <div className="v5-stat-card">
                      <span className="v5-label mb-1">Operating Hours</span>
                      <span className="text-sm font-bold block">{currentSelectedLocation.operatingHours || '08:00 AM - 06:00 PM'}</span>
                    </div>
                  </div>
                ) : (
                  <div className="v5-empty-state">
                    <div className="font-bold text-sm mb-1">No Individual Hub Selected</div>
                    <div className="text-xs opacity-60">Select a specific managed hub above to inspect and configure its property settings.</div>
                  </div>
                )}

                <div className="p-4 border border-[var(--v5-border)] flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                  <div>
                    <span className="v5-label mb-1">Timing Presets</span>
                    <h4 className="text-sm font-bold">Fast Shift Presets &amp; Default Timing</h4>
                    <p className="text-xs opacity-60 mt-0.5">
                      Customize default 12-hour shift blocks used across all master schedules.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setShowFastPresetModal(true)}
                    className="v5-btn v5-btn-secondary shrink-0"
                  >
                    Edit Fast Shift Presets
                  </button>
                </div>
              </div>
            ) : (
              <>
                {/* VARIATION 5 CONTENT CONTROLS (UNDERLINE TABS + SEARCH/DATE) */}
                <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 py-3 border-b border-[var(--v5-border)]">
                  <div className="flex items-center gap-6 overflow-x-auto">
                    <button
                      type="button"
                      onClick={() => setStatusFilter('pending')}
                      className={`v5-tab whitespace-nowrap ${statusFilter === 'pending' ? 'active' : ''}`}
                    >
                      Pending <span className="v5-badge ml-1">{summaryCounts.pending}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setStatusFilter('approved')}
                      className={`v5-tab whitespace-nowrap ${statusFilter === 'approved' ? 'active' : ''}`}
                    >
                      Approved <span className="v5-badge ml-1">{summaryCounts.approved}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setStatusFilter('rejected')}
                      className={`v5-tab whitespace-nowrap ${statusFilter === 'rejected' ? 'active' : ''}`}
                    >
                      Declined <span className="v5-badge ml-1">{summaryCounts.rejected}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setStatusFilter('all')}
                      className={`v5-tab whitespace-nowrap ${statusFilter === 'all' ? 'active' : ''}`}
                    >
                      All Records <span className="v5-badge ml-1">{summaryCounts.total}</span>
                    </button>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <input
                      type="text"
                      value={rawSearchInput}
                      onChange={(e) => setRawSearchInput(e.target.value)}
                      placeholder="Search..."
                      className="px-3 py-1.5 border border-[var(--v5-border)] bg-[var(--v5-surface)] text-xs focus:outline-none focus:border-[var(--v5-accent)]"
                    />
                    <select
                      value={dateFilter}
                      onChange={(e) => setDateFilter(e.target.value)}
                      className="px-3 py-1.5 border border-[var(--v5-border)] bg-[var(--v5-surface)] text-xs focus:outline-none focus:border-[var(--v5-accent)]"
                    >
                      <option value="all">All Dates</option>
                      <option value="today">Today Only</option>
                      <option value="upcoming">Upcoming Only</option>
                      <option value="custom">Specific Date...</option>
                    </select>
                    {dateFilter === 'custom' && (
                      <input
                        type="date"
                        value={customDate}
                        onChange={(e) => setCustomDate(e.target.value)}
                        className="px-3 py-1.5 border border-[var(--v5-border)] bg-[var(--v5-surface)] text-xs"
                      />
                    )}
                  </div>
                </div>

                {/* VARIATION 5 REQUESTS STREAM OR EMPTY STATE */}
                {loadingRequests ? (
                  <div className="v5-empty-state">
                    <div className="font-bold text-sm mb-1">Syncing Booking Requests...</div>
                    <div className="text-xs opacity-60">Connecting to real-time Firestore stream.</div>
                  </div>
                ) : filteredRequests.length === 0 ? (
                  <div className="v5-empty-state">
                    <div className="font-bold text-base mb-1.5">No booking requests found</div>
                    <div className="text-xs opacity-60 max-w-md mx-auto leading-relaxed">
                      {statusFilter === 'pending'
                        ? 'Your pending inbox is completely caught up! New reservation requests from food trucks will appear here instantly.'
                        : 'There are no reservation requests matching your currently selected property and filters.'}
                    </div>
                  </div>
                ) : (
                  <div className="space-y-3">
                    {filteredRequests.map(req => {
                      const trk = trucks[req.truckId];
                      const locationObj = locationsMap.get(req.locationId);
                      const maxCap = locationObj?.maxTruckCapacity || 4;
                      const isPast = isDateInPast(req.targetDate);
                      const currentParkingLocation = selectedParkingLocations[req.id] || req.parkingLocationNumber || 1;
                      const isDenying = denyingRequestId === req.id;
                      const isActing = actionInProgressId === req.id;
                      const feedback = feedbackMessage && feedbackMessage.id === req.id ? feedbackMessage : null;

                      const occupiedKey = `${req.locationId}_${req.targetDate}`;
                      const occupiedSet = occupiedSpotsMap.get(occupiedKey) || new Set<number>();
                      const isLocationConflict = req.status !== 'approved' && occupiedSet.has(currentParkingLocation);

                      return (
                        <article
                          key={req.id}
                          className="border border-[var(--v5-border)] bg-[var(--v5-surface)] p-5 border-b-[3px] border-b-[var(--v5-ink)]"
                        >
                          <div className="flex flex-col lg:flex-row lg:items-start justify-between gap-6">
                            <div className="space-y-2 flex-1 min-w-0">
                              <div className="flex flex-wrap items-center gap-2 font-mono text-[11px] uppercase">
                                <span className="v5-badge">
                                  {req.status === 'pending' ? 'PENDING' : req.status === 'approved' ? 'APPROVED' : 'DECLINED'}
                                </span>
                                <span>·</span>
                                <span>{locationObj?.name || 'Assigned Location'}</span>
                                <span>·</span>
                                <span>{formatTargetDate(req.targetDate)}</span>
                                <span>·</span>
                                <span>{formatSlot12h(req.targetTimeSlot || 'Lunch Service')}</span>
                              </div>

                              <h2 className="text-lg font-extrabold tracking-tight">
                                {req.truckName || trk?.name || 'Mobile Food Vendor'}
                              </h2>
                              {trk?.cuisine && (
                                <div className="text-xs opacity-60">{trk.cuisine}</div>
                              )}

                              {req.notes && (
                                <div className="mt-2 p-3 border border-[var(--v5-border)] text-xs opacity-80">
                                  <strong className="font-mono uppercase text-[10px] block mb-0.5">Vendor Note:</strong>
                                  {req.notes}
                                </div>
                              )}
                            </div>

                            <div className="lg:w-72 shrink-0 border border-[var(--v5-border)] p-3.5 space-y-3">
                              <div>
                                <div className="flex items-center justify-between mb-1">
                                  <label htmlFor={`v5-stall-${req.id}`} className="v5-label !mb-0">
                                    Assigned Stall
                                  </label>
                                  <span className="v5-badge">{maxCap} total</span>
                                </div>
                                <select
                                  id={`v5-stall-${req.id}`}
                                  disabled={req.status === 'approved' || req.status === 'rejected' || isPast || isActing}
                                  value={currentParkingLocation}
                                  onChange={(e) => handleParkingLocationSelect(req.id, parseInt(e.target.value, 10))}
                                  className="w-full py-1.5 px-2.5 border border-[var(--v5-border)] bg-[var(--v5-surface)] text-xs font-mono disabled:opacity-60"
                                >
                                  {Array.from({ length: maxCap }, (_, i) => i + 1).map((locNum) => {
                                    const isOccupied = occupiedSet.has(locNum) && locNum !== req.parkingLocationNumber;
                                    return (
                                      <option key={locNum} value={locNum}>
                                        Stall #{locNum} {isOccupied ? '(Occupied)' : '(Available)'}
                                      </option>
                                    );
                                  })}
                                </select>
                                {isLocationConflict && (
                                  <div className="mt-1 text-[11px] text-amber-600 font-mono">
                                    Stall #{currentParkingLocation} already booked on this date.
                                  </div>
                                )}
                              </div>

                              {feedback && (
                                <div className="p-2 border border-[var(--v5-border)] text-xs font-mono">
                                  {feedback.text}
                                </div>
                              )}

                              {req.status === 'pending' && !isDenying && (
                                <div className="flex items-center gap-2 pt-2 border-t border-[var(--v5-border)]">
                                  <button
                                    type="button"
                                    disabled={isPast || isActing}
                                    onClick={() => handleApproveRequest(req)}
                                    className="v5-btn flex-1"
                                  >
                                    {isActing ? 'Saving...' : 'Approve'}
                                  </button>
                                  <button
                                    type="button"
                                    disabled={isActing}
                                    onClick={() => handleInitiateDeny(req.id)}
                                    className="v5-btn v5-btn-secondary"
                                  >
                                    Deny
                                  </button>
                                </div>
                              )}

                              {isDenying && (
                                <div className="p-2.5 border border-[var(--v5-border)] space-y-2">
                                  <input
                                    type="text"
                                    value={denialReasons[req.id] || ''}
                                    onChange={(e) => setDenialReasons({ ...denialReasons, [req.id]: e.target.value })}
                                    placeholder="Reason for vendor..."
                                    className="w-full px-2 py-1 border border-[var(--v5-border)] bg-[var(--v5-surface)] text-xs"
                                  />
                                  <div className="flex items-center gap-2">
                                    <button
                                      type="button"
                                      disabled={isActing}
                                      onClick={() => handleConfirmDeny(req)}
                                      className="v5-btn flex-1"
                                    >
                                      Confirm Deny
                                    </button>
                                    <button
                                      type="button"
                                      onClick={handleCancelDeny}
                                      className="v5-btn v5-btn-secondary"
                                    >
                                      Cancel
                                    </button>
                                  </div>
                                </div>
                              )}

                              <div className="pt-2 border-t border-[var(--v5-border)] flex items-center justify-between gap-2">
                                <button
                                  type="button"
                                  disabled={isActing}
                                  onClick={() => {
                                    setModifyingRequestId(prev => prev === req.id ? null : req.id);
                                    setDeletingRequestId(null);
                                  }}
                                  className="text-[11px] font-mono uppercase underline opacity-70 hover:opacity-100 cursor-pointer"
                                >
                                  Override Status
                                </button>

                                {deletingRequestId === req.id ? (
                                  <div className="flex items-center gap-1">
                                    <button
                                      type="button"
                                      disabled={isActing}
                                      onClick={() => handleDeleteRequest(req.id)}
                                      className="v5-btn !py-1 !px-2 !text-[10px]"
                                    >
                                      Confirm Delete
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => setDeletingRequestId(null)}
                                      className="text-xs px-1"
                                    >
                                      ✕
                                    </button>
                                  </div>
                                ) : (
                                  <button
                                    type="button"
                                    disabled={isActing}
                                    onClick={() => {
                                      setDeletingRequestId(req.id);
                                      setModifyingRequestId(null);
                                    }}
                                    className="text-[11px] font-mono uppercase underline text-rose-600 opacity-80 hover:opacity-100 cursor-pointer"
                                  >
                                    Delete
                                  </button>
                                )}
                              </div>

                              {modifyingRequestId === req.id && (
                                <div className="grid grid-cols-3 gap-1 pt-1">
                                  <button
                                    type="button"
                                    disabled={req.status === 'pending' || isActing}
                                    onClick={() => handleModifyStatus(req, 'pending')}
                                    className="v5-btn v5-btn-secondary !py-1 !px-1 !text-[10px]"
                                  >
                                    Pending
                                  </button>
                                  <button
                                    type="button"
                                    disabled={req.status === 'approved' || isActing}
                                    onClick={() => handleModifyStatus(req, 'approved')}
                                    className="v5-btn v5-btn-secondary !py-1 !px-1 !text-[10px]"
                                  >
                                    Approved
                                  </button>
                                  <button
                                    type="button"
                                    disabled={req.status === 'rejected' || isActing}
                                    onClick={() => handleModifyStatus(req, 'rejected')}
                                    className="v5-btn v5-btn-secondary !py-1 !px-1 !text-[10px]"
                                  >
                                    Denied
                                  </button>
                                </div>
                              )}
                            </div>
                          </div>
                        </article>
                      );
                    })}
                  </div>
                )}
              </>
            )}
          </div>
        </section>

        {showParkingSetupModal && (
          <div className="fixed inset-0 z-50 bg-black/70 backdrop-blur-xs flex items-center justify-center p-3 sm:p-6 overflow-y-auto">
            <div className="relative max-w-5xl w-full my-auto">
              <ParkingLocationSetup
                locationId={setupLocationId || (selectedLocationId !== 'all' ? selectedLocationId : undefined)}
                initialSpotNumber={setupSpotNumber}
                onSaved={(updatedLoc) => {
                  setLocations(prev => prev.map(l => l.id === updatedLoc.id ? updatedLoc : l));
                }}
                onClose={() => setShowParkingSetupModal(false)}
              />
            </div>
          </div>
        )}

        <LocationSyncStatusModal
          isOpen={showSyncModal}
          onClose={() => setShowSyncModal(false)}
          locations={locations}
          trucks={Object.values(trucks)}
          bookingRequests={requests}
        />

        <EditFastShiftPresetsModal
          isOpen={showFastPresetModal}
          onClose={() => setShowFastPresetModal(false)}
        />
      </div>
    );
  }

  return (
    <div className="space-y-6 sm:space-y-8 pb-16 w-full max-w-7xl mx-auto overflow-x-hidden">
      {/* ======================================================== */}
      {/* 1. MANAGED HUBS AT THE TOP (EXACT USER REQUIREMENT)       */}
      {/* ======================================================== */}
      <section className="bg-slate-900 dark:bg-slate-950 text-white border border-slate-800 rounded-2xl sm:rounded-3xl p-3.5 sm:p-6 lg:p-8 shadow-2xl relative overflow-hidden">
        {/* Futuristic background glow */}
        <div className="absolute top-0 right-0 w-96 h-96 bg-indigo-500/10 rounded-full blur-3xl pointer-events-none" />
        <div className="absolute bottom-0 left-0 w-80 h-80 bg-amber-500/10 rounded-full blur-3xl pointer-events-none" />

        <div className="relative z-10">
          <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4 sm:gap-6 pb-4 sm:pb-6 border-b border-slate-800">
            <div>
              <div className="flex flex-wrap items-center gap-2 mb-2">
                <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-black tracking-wider uppercase bg-indigo-500/20 text-indigo-300 border border-indigo-500/30">
                  <Building2 className="h-3.5 w-3.5" />
                  Managed Hubs Directory
                </span>
                <LocationSyncStatusPill
                  locations={locations}
                  trucks={Object.values(trucks)}
                  bookingRequests={requests}
                  onOpenModal={() => setShowSyncModal(true)}
                />
              </div>
              <h1 className="text-2xl sm:text-3xl font-black tracking-tight text-white">
                Location Admin Dashboard
              </h1>
              <p className="mt-1 text-sm text-slate-400 max-w-2xl leading-relaxed">
                Select your managed hub below to filter parking stalls, shift schedules, and incoming vendor booking requests across all property locations.
              </p>
            </div>

            {/* Quick Metrics & Setup Action */}
            <div className="flex flex-wrap items-center gap-3">
              <div className="bg-slate-800/80 border border-slate-700 px-4 py-2.5 rounded-2xl tabular-nums">
                <span className="text-slate-400 text-[10px] font-black uppercase tracking-wider block">Pending</span>
                <span className="text-xl font-black text-amber-400 flex items-center gap-1.5">
                  <Clock className="h-4 w-4" />
                  {summaryCounts.pending}
                </span>
              </div>

              <button
                type="button"
                onClick={toggleDesignVariant}
                className="min-h-[44px] inline-flex items-center gap-2 px-4 py-2.5 bg-slate-800 hover:bg-slate-700 text-amber-300 border border-slate-700 rounded-2xl text-xs font-black transition-all cursor-pointer"
                title="Switch to Variation 5 Utilitarian Editorial Theme"
              >
                <span>Theme: Original</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  const targetLocId = selectedLocationId !== 'all' ? selectedLocationId : (locations[0]?.id || '');
                  if (onNavigateToPortalTab) {
                    onNavigateToPortalTab('hubs', targetLocId, 'stalls');
                  } else {
                    setSetupLocationId(targetLocId);
                    setSetupSpotNumber(1);
                    setShowParkingSetupModal(true);
                  }
                }}
                className="min-h-[44px] inline-flex items-center gap-2 px-5 py-2.5 bg-indigo-600 hover:bg-indigo-500 text-white rounded-2xl text-xs font-black transition-all shadow-lg cursor-pointer"
              >
                <Square className="h-4 w-4" />
                <span>Configure Stalls</span>
              </button>
            </div>
          </div>

          {/* Managed Hubs Selector Grid */}
          <div className="mt-6">
            <div className="flex items-center justify-between mb-3">
              <label className="text-xs font-black uppercase tracking-wider text-slate-400 flex items-center gap-1.5">
                <MapPin className="h-3.5 w-3.5 text-indigo-400" />
                Select Hub Location
              </label>
              <span className="text-xs text-slate-500 font-medium tabular-nums">
                {locations.length} Active Hubs
              </span>
            </div>

            {loadingLocations ? (
              <div className="flex items-center gap-3 py-6 text-slate-400 text-sm justify-center">
                <RefreshCw className="h-5 w-5 animate-spin text-indigo-400" />
                <span>Loading managed hubs...</span>
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                {/* All Hubs Combined Option */}
                <button
                  type="button"
                  onClick={() => setSelectedLocationId('all')}
                  className={`text-left p-4.5 rounded-2xl border transition-all duration-200 cursor-pointer min-h-[88px] flex flex-col justify-between ${
                    selectedLocationId === 'all'
                      ? 'bg-indigo-600 text-white border-indigo-500 shadow-lg ring-2 ring-indigo-400/40 scale-[1.01]'
                      : 'bg-slate-800/60 hover:bg-slate-800 text-slate-200 border-slate-700/80'
                  }`}
                >
                  <div className="flex items-center justify-between mb-1">
                    <span className={`text-[10px] font-black uppercase tracking-wider ${selectedLocationId === 'all' ? 'text-indigo-200' : 'text-slate-400'}`}>
                      Global Scope
                    </span>
                    <Layers className={`h-4 w-4 ${selectedLocationId === 'all' ? 'text-white' : 'text-slate-400'}`} />
                  </div>
                  <div className="font-extrabold text-sm truncate">
                    All Hubs Combined
                  </div>
                  <div className={`text-[11px] mt-1 truncate font-medium tabular-nums ${selectedLocationId === 'all' ? 'text-indigo-100' : 'text-slate-400'}`}>
                    {requests.filter(r => r.status === 'pending').length} pending across all properties
                  </div>
                </button>

                {/* Individual Managed Hub Cards */}
                {locations.map(loc => {
                  const isSelected = selectedLocationId === loc.id;
                  const locPending = requests.filter(r => r.locationId === loc.id && r.status === 'pending').length;
                  const capacity = loc.maxTruckCapacity || 4;

                  return (
                    <button
                      key={loc.id}
                      type="button"
                      onClick={() => setSelectedLocationId(loc.id)}
                      className={`text-left p-4.5 rounded-2xl border transition-all duration-200 cursor-pointer min-h-[88px] flex flex-col justify-between ${
                        isSelected
                          ? 'bg-indigo-600 text-white border-indigo-500 shadow-lg ring-2 ring-indigo-400/40 scale-[1.01]'
                          : 'bg-slate-800/60 hover:bg-slate-800 text-slate-200 border-slate-700/80'
                      }`}
                    >
                      <div className="flex items-center justify-between mb-1">
                        <span className={`text-[10px] font-black uppercase tracking-wider truncate max-w-[140px] ${isSelected ? 'text-indigo-200' : 'text-slate-400'}`}>
                          {loc.zone || 'Hub'}
                        </span>
                        {locPending > 0 && (
                          <span className="px-2 py-0.5 rounded-full text-[10px] font-black bg-amber-400 text-slate-950 tabular-nums">
                            {locPending} new
                          </span>
                        )}
                      </div>
                      <div className="font-extrabold text-sm truncate" title={loc.name}>
                        {loc.name}
                      </div>
                      <div className={`text-[11px] mt-1 flex items-center justify-between font-medium ${isSelected ? 'text-indigo-100' : 'text-slate-400'}`}>
                        <span className="truncate">{loc.address.split(',')[0]}</span>
                        <span className="font-bold ml-1 shrink-0 tabular-nums">{capacity} Stalls</span>
                      </div>
                    </button>
                  );
                })}
              </div>
            )}

            {/* Active Hub Metadata Bar */}
            {currentSelectedLocation && (
              <div className="mt-4 p-4 bg-slate-800/90 border border-slate-700 rounded-2xl flex flex-col md:flex-row md:items-center justify-between gap-3 text-xs">
                <div className="flex items-center gap-2">
                  <MapPin className="h-4 w-4 text-indigo-400 shrink-0" />
                  <span className="font-extrabold text-white">{currentSelectedLocation.name}:</span>
                  <span className="text-slate-300">{currentSelectedLocation.address}</span>
                </div>
                <div className="flex flex-wrap items-center gap-2 text-slate-300 tabular-nums">
                  <span className="bg-slate-900 px-3 py-1 rounded-xl border border-slate-700 font-medium">
                    Stalls: <strong className="text-white">{currentSelectedLocation.maxTruckCapacity || 4}</strong>
                  </span>
                  {currentSelectedLocation.operatingHours && (
                    <span className="bg-slate-900 px-3 py-1 rounded-xl border border-slate-700 font-medium">
                      Hours: <strong className="text-white">{currentSelectedLocation.operatingHours}</strong>
                    </span>
                  )}
                  {currentSelectedLocation.contactPhone && (
                    <span className="bg-slate-900 px-3 py-1 rounded-xl border border-slate-700 font-medium">
                      Phone: <strong className="text-white">{currentSelectedLocation.contactPhone}</strong>
                    </span>
                  )}
                </div>
              </div>
            )}
          </div>
        </div>
      </section>

      {/* ======================================================== */}
      {/* 2. PROPERTY CONFIGURATION (VERTICAL LEFT NAVIGATION)    */}
      {/* ======================================================== */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-4 sm:gap-6 items-start">
        {/* LEFT VERTICAL SIDEBAR NAVIGATION */}
        <div className="lg:col-span-3 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl p-3 sm:p-4 shadow-xs space-y-2">
          <div className="px-3 py-2">
            <span className="text-[10px] font-black uppercase tracking-wider text-slate-400 dark:text-slate-500 block">
              Inbox &amp; Shift Tools
            </span>
            <h3 className="font-extrabold text-sm text-slate-900 dark:text-white mt-0.5">
              Operations Queue
            </h3>
          </div>

          <nav className="grid grid-cols-2 sm:grid-cols-2 lg:grid-cols-1 gap-1.5 sm:gap-2">
            {/* 1. Booking Requests Inbox */}
            <button
              type="button"
              onClick={() => setLocationSubTab('inbox')}
              className={`w-full flex items-center justify-between p-2.5 sm:p-3 rounded-xl sm:rounded-2xl text-xs font-bold transition-all cursor-pointer ${
                locationSubTab === 'inbox'
                  ? 'bg-indigo-600 text-white shadow-md ring-2 ring-indigo-500/20'
                  : 'text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800/80'
              }`}
            >
              <div className="flex items-center gap-2.5 truncate">
                <Inbox className={`h-4 w-4 ${locationSubTab === 'inbox' ? 'text-white' : 'text-indigo-600 dark:text-indigo-400'}`} />
                <span className="truncate">Booking Requests</span>
              </div>
              {summaryCounts.pending > 0 && (
                <span className={`px-2 py-0.5 rounded-full text-[10px] font-black tabular-nums ${
                  locationSubTab === 'inbox' ? 'bg-amber-400 text-slate-950' : 'bg-amber-100 text-amber-900 dark:bg-amber-950 dark:text-amber-200'
                }`}>
                  {summaryCounts.pending}
                </span>
              )}
            </button>

            {/* 2. Shift Coordinator */}
            <button
              type="button"
              onClick={() => setLocationSubTab('shift_builder')}
              className={`w-full flex items-center justify-between p-2.5 sm:p-3 rounded-xl sm:rounded-2xl text-xs font-bold transition-all cursor-pointer ${
                locationSubTab === 'shift_builder'
                  ? 'bg-indigo-600 text-white shadow-md ring-2 ring-indigo-500/20'
                  : 'text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800/80'
              }`}
            >
              <div className="flex items-center gap-2.5 truncate">
                <Calendar className={`h-4 w-4 ${locationSubTab === 'shift_builder' ? 'text-white' : 'text-indigo-600 dark:text-indigo-400'}`} />
                <span className="truncate">Shift Coordinator</span>
              </div>
            </button>

            {/* 3. Spot Management */}
            <button
              type="button"
              onClick={() => setLocationSubTab('spot_management')}
              className={`w-full flex items-center justify-between p-2.5 sm:p-3 rounded-xl sm:rounded-2xl text-xs font-bold transition-all cursor-pointer ${
                locationSubTab === 'spot_management'
                  ? 'bg-indigo-600 text-white shadow-md ring-2 ring-indigo-500/20'
                  : 'text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800/80'
              }`}
            >
              <div className="flex items-center gap-2.5 truncate">
                <MapPin className={`h-4 w-4 ${locationSubTab === 'spot_management' ? 'text-white' : 'text-indigo-600 dark:text-indigo-400'}`} />
                <span className="truncate">Spot Management</span>
              </div>
            </button>

            {/* 4. Fast Shift Presets Modal Trigger */}
            <button
              type="button"
              onClick={() => setShowFastPresetModal(true)}
              className="w-full flex items-center justify-between p-2.5 sm:p-3 rounded-xl sm:rounded-2xl text-xs font-bold text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800/80 transition-all cursor-pointer"
            >
              <div className="flex items-center gap-2.5 truncate">
                <SlidersHorizontal className="h-4 w-4 text-indigo-600 dark:text-indigo-400" />
                <span className="truncate">Fast Shift Presets</span>
              </div>
            </button>
          </nav>

          {/* Portal Shortcuts routing directly to the Main Left Sidebar */}
          <div className="pt-3 mt-3 border-t border-slate-100 dark:border-slate-800">
            <div className="px-3 py-1.5">
              <span className="text-[10px] font-black uppercase tracking-wider text-slate-400 dark:text-slate-500 block">
                Portal Shortcuts
              </span>
            </div>
            <nav className="grid grid-cols-2 sm:grid-cols-2 lg:grid-cols-1 gap-1">
              <button
                type="button"
                onClick={() => {
                  const targetLoc = selectedLocationId !== 'all' ? selectedLocationId : undefined;
                  if (onNavigateToPortalTab) onNavigateToPortalTab('blocks', targetLoc);
                  else if (onNavigateToCalendar) onNavigateToCalendar(targetLoc);
                  else setLocationSubTab('calendar');
                }}
                className="w-full flex items-center justify-between p-2.5 rounded-xl text-xs font-semibold text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800/80 hover:text-indigo-600 dark:hover:text-indigo-400 transition-colors cursor-pointer"
              >
                <div className="flex items-center gap-2 truncate">
                  <CalendarDays className="h-3.5 w-3.5 text-slate-400 shrink-0" />
                  <span className="truncate">Weekly Shift Calendar</span>
                </div>
                <ExternalLink className="h-3 w-3 opacity-60 shrink-0" />
              </button>

              <button
                type="button"
                onClick={() => {
                  const targetLoc = selectedLocationId !== 'all' ? selectedLocationId : (locations[0]?.id || undefined);
                  if (onNavigateToPortalTab) onNavigateToPortalTab('hubs', targetLoc, 'stalls');
                  else setLocationSubTab('settings');
                }}
                className="w-full flex items-center justify-between p-2.5 rounded-xl text-xs font-semibold text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800/80 hover:text-emerald-600 dark:hover:text-emerald-400 transition-colors cursor-pointer"
              >
                <div className="flex items-center gap-2 truncate">
                  <Building2 className="h-3.5 w-3.5 text-emerald-500 shrink-0" />
                  <span className="truncate">Locations &amp; Stalls</span>
                </div>
                <ExternalLink className="h-3 w-3 opacity-60 shrink-0" />
              </button>

              <button
                type="button"
                onClick={() => {
                  const targetLoc = selectedLocationId !== 'all' ? selectedLocationId : (locations[0]?.id || undefined);
                  if (onNavigateToPortalTab) onNavigateToPortalTab('perks', targetLoc);
                  else setLocationSubTab('settings');
                }}
                className="w-full flex items-center justify-between p-2.5 rounded-xl text-xs font-semibold text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800/80 hover:text-emerald-600 dark:hover:text-emerald-400 transition-colors cursor-pointer"
              >
                <div className="flex items-center gap-2 truncate">
                  <Tag className="h-3.5 w-3.5 text-emerald-500 shrink-0" />
                  <span className="truncate">Sponsored Perks</span>
                </div>
                <ExternalLink className="h-3 w-3 opacity-60 shrink-0" />
              </button>

              <button
                type="button"
                onClick={() => {
                  const targetLoc = selectedLocationId !== 'all' ? selectedLocationId : (locations[0]?.id || undefined);
                  if (onNavigateToPortalTab) onNavigateToPortalTab('spot_fees', targetLoc);
                  else setLocationSubTab('spot_fees');
                }}
                className="w-full flex items-center justify-between p-2.5 rounded-xl text-xs font-semibold text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800/80 hover:text-emerald-600 dark:hover:text-emerald-400 transition-colors cursor-pointer"
              >
                <div className="flex items-center gap-2 truncate">
                  <Zap className="h-3.5 w-3.5 text-emerald-500 shrink-0" />
                  <span className="truncate">Spot Fees &amp; Pricing</span>
                </div>
                <ExternalLink className="h-3 w-3 opacity-60 shrink-0" />
              </button>

              <button
                type="button"
                onClick={() => {
                  const targetLoc = selectedLocationId !== 'all' ? selectedLocationId : undefined;
                  if (onNavigateToPortalTab) onNavigateToPortalTab('ledger', targetLoc);
                  else setLocationSubTab('ledger');
                }}
                className="w-full flex items-center justify-between p-2.5 rounded-xl text-xs font-semibold text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800/80 hover:text-amber-600 dark:hover:text-amber-400 transition-colors cursor-pointer"
              >
                <div className="flex items-center gap-2 truncate">
                  <DollarSign className="h-3.5 w-3.5 text-amber-500 shrink-0" />
                  <span className="truncate">Financial Ledger</span>
                </div>
                <ExternalLink className="h-3 w-3 opacity-60 shrink-0" />
              </button>
            </nav>
          </div>

          <div className="pt-3 mt-2 border-t border-slate-100 dark:border-slate-800 px-3">
            <span className="text-[10px] font-semibold text-slate-400 dark:text-slate-500 block leading-relaxed">
              All configurations sync instantly with Firebase Firestore database.
            </span>
          </div>
        </div>

        {/* RIGHT MAIN CONTENT VIEWPORT */}
        <div className="lg:col-span-9 space-y-5 sm:space-y-6 w-full min-w-0 overflow-x-hidden">
          {locationSubTab === 'calendar' ? (
            <div className="space-y-6">
              <LocationShiftSpotMasterSchedule 
                initialLocationId={selectedLocationId}
              />
            </div>
          ) : locationSubTab === 'shift_builder' ? (
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl p-6 shadow-xs">
              <ShiftBuilder 
                locationId={selectedLocationId !== 'all' ? selectedLocationId : undefined}
                locations={locations}
                onShiftCreated={() => {}}
              />
            </div>
          ) : locationSubTab === 'spot_fees' ? (
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl p-6 shadow-xs">
              <SpotFeeManagementPortal
                locationId={selectedLocationId !== 'all' ? selectedLocationId : (locations[0]?.id || 'default')}
                adminId={currentUser?.uid || 'admin'}
              />
            </div>
          ) : locationSubTab === 'spot_management' ? (
            <SpotManagement 
              locationId={selectedLocationId}
              locations={locations}
              onNavigateToShiftCoordinator={() => setLocationSubTab('shift_builder')}
            />
          ) : locationSubTab === 'ledger' ? (
            <div className="bg-slate-950 border border-slate-800 rounded-3xl p-6 shadow-xl text-white">
              <LedgerDashboardView 
                locationId={selectedLocationId !== 'all' ? selectedLocationId : undefined} 
              />
            </div>
          ) : locationSubTab === 'settings' ? (
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl p-6 shadow-xs space-y-6">
              <div className="flex items-center justify-between pb-4 border-b border-slate-100 dark:border-slate-800">
                <div>
                  <h3 className="text-lg font-black text-slate-900 dark:text-white">Property & Stall Configuration</h3>
                  <p className="text-xs text-slate-500 mt-0.5">Manage parking stall counts, layout parameters, and geo-fencing rules.</p>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setSetupLocationId(selectedLocationId !== 'all' ? selectedLocationId : (locations[0]?.id || ''));
                    setSetupSpotNumber(1);
                    setShowParkingSetupModal(true);
                  }}
                  className="px-4 py-2 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl text-xs font-bold transition-all shadow-xs"
                >
                  Configure Stalls & Layout
                </button>
              </div>

              {currentSelectedLocation ? (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700">
                    <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block">Property Name</span>
                    <span className="text-base font-extrabold text-slate-900 dark:text-white mt-0.5 block">{currentSelectedLocation.name}</span>
                  </div>
                  <div className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700">
                    <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block">Address</span>
                    <span className="text-sm font-bold text-slate-900 dark:text-white mt-0.5 block truncate">{currentSelectedLocation.address}</span>
                  </div>
                  <div className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700">
                    <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block">Max Truck Capacity</span>
                    <span className="text-sm font-extrabold text-indigo-600 dark:text-indigo-400 mt-0.5 block tabular-nums">{currentSelectedLocation.maxTruckCapacity || 4} Stalls</span>
                  </div>
                  <div className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700">
                    <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block">Operating Hours</span>
                    <span className="text-sm font-bold text-slate-900 dark:text-white mt-0.5 block">{currentSelectedLocation.operatingHours || '08:00 AM - 06:00 PM'}</span>
                  </div>
                </div>
              ) : (
                <div className="p-8 text-center bg-slate-50 dark:bg-slate-800/40 border border-dashed border-slate-200 dark:border-slate-700 rounded-2xl">
                  <p className="text-sm font-bold text-slate-700 dark:text-slate-300">Select a specific managed hub above to inspect and configure its detailed property settings.</p>
                </div>
              )}

              {/* Fast Shift Presets Configuration Card */}
              <div className="p-5 rounded-2xl bg-indigo-50/60 dark:bg-indigo-950/40 border border-indigo-200 dark:border-indigo-800 flex flex-col sm:flex-row sm:items-center justify-between gap-4 mt-4">
                <div className="space-y-1">
                  <div className="flex items-center gap-2">
                    <Zap className="w-4 h-4 text-indigo-600 dark:text-indigo-400 fill-indigo-500/20" />
                    <h4 className="text-sm font-black text-slate-900 dark:text-white">Fast Shift Presets & Default Timing</h4>
                  </div>
                  <p className="text-xs text-slate-600 dark:text-slate-400">
                    Customize default 12-hour shift blocks (Lunch, Dinner, All-Day, Morning Market, Late Night) used across all master schedules.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setShowFastPresetModal(true)}
                  className="shrink-0 px-4 py-2 bg-indigo-600 hover:bg-indigo-500 text-white rounded-xl text-xs font-bold transition-all shadow-md flex items-center gap-2 cursor-pointer"
                >
                  <SlidersHorizontal className="w-3.5 h-3.5" />
                  Edit Fast Shift Presets
                </button>
              </div>
            </div>
          ) : (
            <>
              {/* FILTER CONTROLS & SEARCH BAR */}
              <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl p-3.5 sm:p-5 shadow-xs">
                <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 sm:gap-4">
                  <div className="flex items-center gap-1 sm:gap-1.5 p-1 sm:p-1.5 bg-slate-100 dark:bg-slate-800 rounded-2xl overflow-x-auto max-w-full">
                    <button
                      type="button"
                      onClick={() => setStatusFilter('pending')}
                      className={`min-h-[40px] px-4 py-2 rounded-xl text-xs font-bold transition-all flex items-center gap-2 cursor-pointer ${
                        statusFilter === 'pending'
                          ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-xs'
                          : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                      }`}
                    >
                      <span>Pending</span>
                      {summaryCounts.pending > 0 && (
                        <span className="px-2 py-0.5 rounded-full text-[10px] font-black bg-amber-500 text-white tabular-nums">
                          {summaryCounts.pending}
                        </span>
                      )}
                    </button>

                    <button
                      type="button"
                      onClick={() => setStatusFilter('approved')}
                      className={`min-h-[40px] px-4 py-2 rounded-xl text-xs font-bold transition-all flex items-center gap-2 cursor-pointer ${
                        statusFilter === 'approved'
                          ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-xs'
                          : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                      }`}
                    >
                      <span>Approved</span>
                      <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-100 dark:bg-emerald-900 text-emerald-800 dark:text-emerald-200 tabular-nums">
                        {summaryCounts.approved}
                      </span>
                    </button>

                    <button
                      type="button"
                      onClick={() => setStatusFilter('rejected')}
                      className={`min-h-[40px] px-4 py-2 rounded-xl text-xs font-bold transition-all flex items-center gap-2 cursor-pointer ${
                        statusFilter === 'rejected'
                          ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-xs'
                          : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                      }`}
                    >
                      <span>Declined</span>
                      <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-rose-100 dark:bg-rose-900 text-rose-800 dark:text-rose-200 tabular-nums">
                        {summaryCounts.rejected}
                      </span>
                    </button>

                    <button
                      type="button"
                      onClick={() => setStatusFilter('all')}
                      className={`min-h-[40px] px-4 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer ${
                        statusFilter === 'all'
                          ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-xs'
                          : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                      }`}
                    >
                      All ({summaryCounts.total})
                    </button>
                  </div>

                  <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5 sm:gap-3 w-full sm:w-auto">
                    <div className="relative w-full sm:w-auto sm:min-w-[200px]">
                      <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
                      <input
                        type="text"
                        value={rawSearchInput}
                        onChange={(e) => setRawSearchInput(e.target.value)}
                        placeholder="Search truck or note..."
                        className="w-full pl-9 pr-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-xs font-medium placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-indigo-500 text-slate-900 dark:text-white"
                      />
                      {rawSearchInput && (
                        <button
                          type="button"
                          onClick={() => setRawSearchInput('')}
                          className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
                        >
                          <X className="h-3.5 w-3.5" />
                        </button>
                      )}
                    </div>

                    <select
                      value={dateFilter}
                      onChange={(e) => setDateFilter(e.target.value)}
                      className="py-2 px-3 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-xs font-semibold text-slate-700 dark:text-slate-200 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                    >
                      <option value="all">All Dates</option>
                      <option value="today">Today Only</option>
                      <option value="upcoming">Upcoming Only</option>
                      <option value="custom">Specific Date...</option>
                    </select>

                    {dateFilter === 'custom' && (
                      <input
                        type="date"
                        value={customDate}
                        onChange={(e) => setCustomDate(e.target.value)}
                        className="py-1.5 px-3 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-xs font-medium text-slate-700 dark:text-slate-200 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                      />
                    )}
                  </div>
                </div>
              </section>

              {/* REQUEST CARDS LIST */}
              <section className="space-y-4">
                {loadingRequests ? (
                  <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl p-12 text-center shadow-xs">
                    <RefreshCw className="h-8 w-8 text-indigo-600 animate-spin mx-auto mb-3" />
                    <p className="text-sm font-bold text-slate-800 dark:text-slate-200">Connecting to booking requests stream...</p>
                  </div>
                ) : filteredRequests.length === 0 ? (
                  <div className="bg-white dark:bg-slate-900 border border-dashed border-slate-300 dark:border-slate-800 rounded-3xl p-12 text-center">
                    <div className="h-12 w-12 rounded-2xl bg-indigo-50 dark:bg-indigo-950 text-indigo-600 dark:text-indigo-400 flex items-center justify-center mx-auto mb-3">
                      <CheckCircle2 className="h-6 w-6" />
                    </div>
                    <h3 className="text-base font-extrabold text-slate-900 dark:text-white">
                      No booking requests found
                    </h3>
                    <p className="text-xs text-slate-500 max-w-md mx-auto mt-1 leading-relaxed">
                      {statusFilter === 'pending'
                        ? 'Your pending inbox is completely caught up! New reservation requests from food trucks will appear here instantly.'
                        : 'There are no reservation requests matching your currently selected property and filters.'}
                    </p>
                  </div>
                ) : (
                  <div className="space-y-4">
                    {filteredRequests.map(req => {
                      const trk = trucks[req.truckId];
                      const locationObj = locationsMap.get(req.locationId);
                      const maxCap = locationObj?.maxTruckCapacity || 4;
                      const isPast = isDateInPast(req.targetDate);
                      const currentParkingLocation = selectedParkingLocations[req.id] || req.parkingLocationNumber || 1;
                      const isDenying = denyingRequestId === req.id;
                      const isActing = actionInProgressId === req.id;
                      const feedback = feedbackMessage && feedbackMessage.id === req.id ? feedbackMessage : null;

                      const occupiedKey = `${req.locationId}_${req.targetDate}`;
                      const occupiedSet = occupiedSpotsMap.get(occupiedKey) || new Set<number>();
                      const isLocationConflict = req.status !== 'approved' && occupiedSet.has(currentParkingLocation);

                      return (
                        <article
                          key={req.id}
                          className={`bg-white dark:bg-slate-900 border rounded-2xl sm:rounded-3xl p-4 sm:p-6 transition-all shadow-xs ${
                            req.status === 'pending'
                              ? 'border-amber-300 dark:border-amber-700/60 ring-2 ring-amber-100/50 dark:ring-amber-950/20'
                              : req.status === 'approved'
                              ? 'border-emerald-200 dark:border-emerald-800/60'
                              : 'border-slate-200 dark:border-slate-800 opacity-80'
                          }`}
                        >
                          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 sm:gap-6">
                            <div className="space-y-3 flex-1 min-w-0">
                              <div className="flex flex-wrap items-center gap-2">
                                {req.status === 'pending' && (
                                  <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-extrabold bg-amber-100 dark:bg-amber-950 text-amber-900 dark:text-amber-200 border border-amber-200 dark:border-amber-800">
                                    <span className="h-2 w-2 rounded-full bg-amber-500 animate-pulse" />
                                    Pending Review
                                  </span>
                                )}
                                {req.status === 'approved' && (
                                  <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-extrabold bg-emerald-100 dark:bg-emerald-950 text-emerald-900 dark:text-emerald-200 border border-emerald-200 dark:border-emerald-800">
                                    <Check className="h-3.5 w-3.5 text-emerald-700 dark:text-emerald-300" />
                                    Approved Shift
                                  </span>
                                )}
                                {req.status === 'rejected' && (
                                  <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold bg-rose-100 dark:bg-rose-950 text-rose-800 dark:text-rose-200 border border-rose-200 dark:border-rose-800">
                                    <X className="h-3.5 w-3.5 text-rose-600" />
                                    Declined
                                  </span>
                                )}

                                {isPast && (
                                  <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400">
                                    <AlertCircle className="h-3 w-3 text-slate-500" />
                                    Past Date
                                  </span>
                                )}

                                {req.targetDate === todayStr && (
                                  <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-black bg-indigo-100 dark:bg-indigo-950 text-indigo-800 dark:text-indigo-200">
                                    Today's Shift
                                  </span>
                                )}
                              </div>

                              <div>
                                <div className="flex items-start justify-between gap-2">
                                  <div className="flex items-center gap-3">
                                    <div className="w-10 h-10 rounded-2xl bg-indigo-50 dark:bg-indigo-950 text-indigo-600 dark:text-indigo-400 flex items-center justify-center font-bold">
                                      🚚
                                    </div>
                                    <div>
                                      <h2 className="text-lg sm:text-xl font-black text-slate-900 dark:text-white tracking-tight">
                                        {req.truckName || trk?.name || 'Mobile Food Vendor'}
                                      </h2>
                                      {trk?.cuisine && (
                                        <span className="text-xs font-semibold text-slate-500 dark:text-slate-400 block">
                                          {trk.cuisine}
                                        </span>
                                      )}
                                    </div>
                                  </div>
                                </div>

                                <div className="flex flex-wrap items-center gap-y-1 gap-x-4 mt-2 text-xs text-slate-600 dark:text-slate-300">
                                  <div className="flex items-center gap-1 font-semibold text-slate-800 dark:text-slate-200">
                                    <MapPin className="h-3.5 w-3.5 text-slate-400" />
                                    <span>{locationObj?.name || 'Assigned Location'}</span>
                                  </div>

                                  <div className="flex items-center gap-1 font-medium">
                                    <Calendar className="h-3.5 w-3.5 text-indigo-500" />
                                    <span className="font-bold text-slate-900 dark:text-white">{formatTargetDate(req.targetDate)}</span>
                                  </div>

                                  <div className="flex items-center gap-1 font-medium">
                                    <Clock className="h-3.5 w-3.5 text-amber-500" />
                                    <span>Slot: <strong className="text-slate-900 dark:text-white">{formatSlot12h(req.targetTimeSlot || 'Lunch Service')}</strong></span>
                                  </div>
                                </div>
                              </div>

                              {req.notes && (
                                <div className="bg-slate-50 dark:bg-slate-950 border border-slate-200/80 dark:border-slate-800 rounded-2xl p-3 text-xs text-slate-700 dark:text-slate-300 flex items-start gap-2">
                                  <Info className="h-4 w-4 text-indigo-500 shrink-0 mt-0.5" />
                                  <div>
                                    <span className="font-bold text-slate-900 dark:text-white block mb-0.5">Vendor Note:</span>
                                    <p className="leading-relaxed text-slate-600 dark:text-slate-400">{req.notes}</p>
                                  </div>
                                </div>
                              )}
                            </div>

                            <div className="lg:w-80 shrink-0 bg-slate-50 dark:bg-slate-950/60 border border-slate-200/80 dark:border-slate-800 rounded-2xl p-4 flex flex-col justify-between gap-4">
                              <div>
                                <div className="flex items-center justify-between mb-1.5">
                                  <label 
                                    htmlFor={`parking-loc-${req.id}`}
                                    className="text-[11px] font-extrabold uppercase tracking-wider text-slate-600 dark:text-slate-400 flex items-center gap-1"
                                  >
                                    <MapPin className="h-3.5 w-3.5 text-indigo-600 dark:text-indigo-400" />
                                    Assigned Stall
                                  </label>
                                  <span className="text-[10px] text-slate-400 font-medium tabular-nums">
                                    {maxCap} stalls total
                                  </span>
                                </div>

                                <select
                                  id={`parking-loc-${req.id}`}
                                  disabled={req.status === 'approved' || req.status === 'rejected' || isPast || isActing}
                                  value={currentParkingLocation}
                                  onChange={(e) => handleParkingLocationSelect(req.id, parseInt(e.target.value, 10))}
                                  className="w-full py-2 px-3 bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-xl text-xs font-bold text-slate-800 dark:text-white shadow-2xs focus:outline-none focus:ring-2 focus:ring-indigo-500 disabled:opacity-60"
                                >
                                  {Array.from({ length: maxCap }, (_, i) => i + 1).map((locNum) => {
                                    const isOccupied = occupiedSet.has(locNum) && locNum !== req.parkingLocationNumber;
                                    return (
                                      <option key={locNum} value={locNum}>
                                        Stall #{locNum} {isOccupied ? '(Occupied)' : '(Available)'}
                                      </option>
                                    );
                                  })}
                                </select>

                                {isLocationConflict && (
                                  <div className="mt-1.5 flex items-center gap-1 text-[11px] text-amber-700 dark:text-amber-400 font-semibold">
                                    <AlertTriangle className="h-3.5 w-3.5 text-amber-500 shrink-0" />
                                    <span>Stall #{currentParkingLocation} is already booked on this date.</span>
                                  </div>
                                )}
                              </div>

                              {feedback && (
                                <div className={`text-xs p-2.5 rounded-xl font-bold flex items-center gap-1.5 ${
                                  feedback.type === 'success' 
                                    ? 'bg-emerald-100 text-emerald-900 border border-emerald-200 dark:bg-emerald-950 dark:text-emerald-200' 
                                    : 'bg-rose-100 text-rose-900 border border-rose-200 dark:bg-rose-950 dark:text-rose-200'
                                }`}>
                                  {feedback.type === 'success' ? (
                                    <CheckCircle2 className="h-4 w-4 text-emerald-600 shrink-0" />
                                  ) : (
                                    <AlertCircle className="h-4 w-4 text-rose-600 shrink-0" />
                                  )}
                                  <span>{feedback.text}</span>
                                </div>
                              )}

                              {req.status === 'pending' && !isDenying && (
                                <div className="flex items-center gap-2 pt-2 border-t border-slate-200/70 dark:border-slate-800">
                                  <button
                                    type="button"
                                    disabled={isPast || isActing}
                                    onClick={() => handleApproveRequest(req)}
                                    className="flex-1 inline-flex items-center justify-center gap-1.5 py-2.5 px-3 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl text-xs font-black shadow-xs transition-all disabled:opacity-50 cursor-pointer"
                                  >
                                    {isActing ? (
                                      <RefreshCw className="h-3.5 w-3.5 animate-spin" />
                                    ) : (
                                      <Check className="h-4 w-4" />
                                    )}
                                    <span>Approve Shift</span>
                                  </button>

                                  <button
                                    type="button"
                                    disabled={isActing}
                                    onClick={() => handleInitiateDeny(req.id)}
                                    className="inline-flex items-center justify-center gap-1 py-2.5 px-3 bg-white dark:bg-slate-900 hover:bg-rose-50 text-rose-700 border border-rose-200 dark:border-rose-800 rounded-xl text-xs font-bold transition-colors cursor-pointer"
                                  >
                                    <X className="h-4 w-4 text-rose-600" />
                                    <span>Deny</span>
                                  </button>
                                </div>
                              )}

                              {isDenying && (
                                <div className="p-3 bg-rose-50 dark:bg-rose-950/60 border border-rose-200 dark:border-rose-800 rounded-xl space-y-2.5">
                                  <div className="flex items-center justify-between text-xs font-extrabold text-rose-950 dark:text-rose-200">
                                    <span>Confirm Denial</span>
                                    <button type="button" onClick={handleCancelDeny} className="text-slate-400 hover:text-slate-600">
                                      <X className="h-3.5 w-3.5" />
                                    </button>
                                  </div>
                                  <input
                                    type="text"
                                    value={denialReasons[req.id] || ''}
                                    onChange={(e) => setDenialReasons({ ...denialReasons, [req.id]: e.target.value })}
                                    placeholder="Reason for vendor..."
                                    className="w-full px-2.5 py-1.5 bg-white dark:bg-slate-900 border border-rose-200 dark:border-rose-800 rounded-lg text-xs text-slate-800 dark:text-white font-medium"
                                  />
                                  <div className="flex items-center gap-2">
                                    <button
                                      type="button"
                                      disabled={isActing}
                                      onClick={() => handleConfirmDeny(req)}
                                      className="flex-1 py-1.5 px-2.5 bg-rose-600 hover:bg-rose-700 text-white rounded-lg text-xs font-bold"
                                    >
                                      Confirm Deny
                                    </button>
                                    <button
                                      type="button"
                                      onClick={handleCancelDeny}
                                      className="py-1.5 px-2.5 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-300 border border-slate-200 dark:border-slate-800 rounded-lg text-xs font-medium"
                                    >
                                      Cancel
                                    </button>
                                  </div>
                                </div>
                              )}

                              {req.status === 'approved' && (
                                <div className="flex items-center justify-between pt-2 border-t border-slate-200 dark:border-slate-800 text-xs text-slate-600 dark:text-slate-400">
                                  <span className="font-semibold text-emerald-700 dark:text-emerald-400 flex items-center gap-1">
                                    <CheckCircle2 className="h-3.5 w-3.5" />
                                    Stall #{req.parkingLocationNumber || 1} Assigned
                                  </span>
                                </div>
                              )}

                              <div className="pt-2.5 border-t border-slate-200 dark:border-slate-800 space-y-2">
                                <div className="flex items-center justify-between gap-1.5">
                                  <button
                                    type="button"
                                    disabled={isActing}
                                    onClick={() => {
                                      setModifyingRequestId(prev => prev === req.id ? null : req.id);
                                      setDeletingRequestId(null);
                                    }}
                                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl text-xs font-bold bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-300 border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
                                  >
                                    <Edit3 className="h-3 w-3" />
                                    <span>Status</span>
                                  </button>

                                  {deletingRequestId === req.id ? (
                                    <div className="flex items-center gap-1 bg-rose-50 dark:bg-rose-950 border border-rose-200 dark:border-rose-800 p-1 rounded-xl">
                                      <button
                                        type="button"
                                        disabled={isActing}
                                        onClick={() => handleDeleteRequest(req.id)}
                                        className="px-2 py-1 bg-rose-600 text-white text-[11px] font-extrabold rounded-lg shadow-2xs"
                                      >
                                        Delete?
                                      </button>
                                      <button
                                        type="button"
                                        onClick={() => setDeletingRequestId(null)}
                                        className="px-1.5 py-1 text-slate-600 dark:text-slate-300 text-[11px]"
                                      >
                                        ✕
                                      </button>
                                    </div>
                                  ) : (
                                    <button
                                      type="button"
                                      disabled={isActing}
                                      onClick={() => {
                                        setDeletingRequestId(req.id);
                                        setModifyingRequestId(null);
                                      }}
                                      className="inline-flex items-center gap-1 text-xs font-bold text-rose-700 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/50 px-2.5 py-1.5 rounded-xl border border-rose-200 dark:border-rose-800 transition-colors"
                                    >
                                      <Trash2 className="h-3.5 w-3.5" />
                                      <span>Delete</span>
                                    </button>
                                  )}
                                </div>

                                {modifyingRequestId === req.id && (
                                  <div className="p-2.5 bg-indigo-50 dark:bg-indigo-950 border border-indigo-200 dark:border-indigo-800 rounded-xl space-y-2">
                                    <div className="flex items-center justify-between text-[11px] font-extrabold text-indigo-950 dark:text-indigo-200">
                                      <span>Override Status:</span>
                                      <button type="button" onClick={() => setModifyingRequestId(null)}>
                                        <X className="h-3 w-3" />
                                      </button>
                                    </div>
                                    <div className="grid grid-cols-3 gap-1">
                                      <button
                                        type="button"
                                        disabled={req.status === 'pending' || isActing}
                                        onClick={() => handleModifyStatus(req, 'pending')}
                                        className="py-1 px-1 text-[11px] font-bold rounded-lg bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-300 border border-slate-200 dark:border-slate-700 text-center"
                                      >
                                        Pending
                                      </button>
                                      <button
                                        type="button"
                                        disabled={req.status === 'approved' || isActing}
                                        onClick={() => handleModifyStatus(req, 'approved')}
                                        className="py-1 px-1 text-[11px] font-bold rounded-lg bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-300 border border-slate-200 dark:border-slate-700 text-center"
                                      >
                                        Approved
                                      </button>
                                      <button
                                        type="button"
                                        disabled={req.status === 'rejected' || isActing}
                                        onClick={() => handleModifyStatus(req, 'rejected')}
                                        className="py-1 px-1 text-[11px] font-bold rounded-lg bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-300 border border-slate-200 dark:border-slate-700 text-center"
                                      >
                                        Denied
                                      </button>
                                    </div>
                                  </div>
                                )}
                              </div>
                            </div>
                          </div>
                        </article>
                      );
                    })}
                  </div>
                )}
              </section>
            </>
          )}
        </div>
      </section>

      {/* Visual Parking Location Setup Modal */}
      {showParkingSetupModal && (
        <div className="fixed inset-0 z-50 bg-black/70 backdrop-blur-xs flex items-center justify-center p-3 sm:p-6 overflow-y-auto">
          <div className="relative max-w-5xl w-full my-auto">
            <ParkingLocationSetup
              locationId={setupLocationId || (selectedLocationId !== 'all' ? selectedLocationId : undefined)}
              initialSpotNumber={setupSpotNumber}
              onSaved={(updatedLoc) => {
                setLocations(prev => prev.map(l => l.id === updatedLoc.id ? updatedLoc : l));
              }}
              onClose={() => setShowParkingSetupModal(false)}
            />
          </div>
        </div>
      )}

      {/* Database & Map Synchronization Diagnostic Modal */}
      <LocationSyncStatusModal
        isOpen={showSyncModal}
        onClose={() => setShowSyncModal(false)}
        locations={locations}
        trucks={Object.values(trucks)}
        bookingRequests={requests}
      />

      {/* Fast Shift Preset Editor Modal */}
      <EditFastShiftPresetsModal
        isOpen={showFastPresetModal}
        onClose={() => setShowFastPresetModal(false)}
      />
    </div>
  );
}

export default LocationManagerDashboard;
