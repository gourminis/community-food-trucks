import React, { useState, useEffect, useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import { 
  Calendar as CalendarIcon, 
  ChevronLeft, 
  ChevronRight, 
  Plus, 
  MapPin, 
  UtensilsCrossed, 
  Truck as TruckIcon, 
  Clock, 
  Sparkles, 
  CheckCircle2, 
  Award, 
  AlertCircle, 
  X, 
  Filter, 
  Search, 
  Building2, 
  Users, 
  DollarSign, 
  Check, 
  CalendarDays, 
  Info,
  ArrowRight,
  ShieldCheck,
  Trash2,
  Printer,
  CalendarX2,
  Lock,
  Ban,
  AlertTriangle,
  Layers
} from 'lucide-react';
import { locationService } from '../../services/locationService';
import { scheduleService } from '../../services/scheduleService';
import { shiftScheduleService } from '../../services/shiftScheduleService';
import { bookableSpotService } from '../../services/bookableSpotService';
import { cateringService, isBidAcceptedOrAwarded } from '../../services/cateringService';
import { truckService } from '../../services/truckService';
import { LocationDetailsModal } from '../locations/LocationDetailsModal';
import { BookingDetailsModal } from './BookingDetailsModal';
import { VisualSpotPicker } from './VisualSpotPicker';
import { CateringRequestDetail } from '../catering/CateringRequestDetail';
import { Location, Schedule, CateringRequest, CateringBid, Truck, ShiftSchedule } from '../../types';
import { SleekDatePicker, SleekTimePicker } from '../common/SleekDatePicker';
import { CalendarDateRangePicker, CalendarDateRange } from './CalendarDateRangePicker';
import { GoogleCalendarQuickButton } from './GoogleCalendarSyncPanel';
import { db, useAuth } from '../../firebase';
import { collection, doc, setDoc, deleteDoc, updateDoc, query, where, getDocs, serverTimestamp } from 'firebase/firestore';
import { useProMembership } from '../../hooks/useProMembership';

function formatTime12h(timeStr?: string): string {
  if (!timeStr) return '';
  if (timeStr.includes('T')) {
    timeStr = timeStr.split('T')[1].substring(0, 5);
  }
  const parts = timeStr.split(':');
  if (parts.length < 2) return timeStr;
  let hours = parseInt(parts[0], 10);
  const minutes = parts[1];
  if (isNaN(hours)) return timeStr;
  const ampm = hours >= 12 ? 'PM' : 'AM';
  hours = hours % 12 || 12;
  return `${hours}:${minutes} ${ampm}`;
}

function calculateDuration(startTime?: string, endTime?: string): string {
  if (!startTime || !endTime) return 'Flexible Duration';
  
  const parseMins = (t: string) => {
    if (t.includes('T')) {
      t = t.split('T')[1].substring(0, 5);
    }
    const [h, m] = t.split(':');
    return (parseInt(h, 10) || 0) * 60 + (parseInt(m, 10) || 0);
  };

  try {
    const startMins = parseMins(startTime);
    const endMins = parseMins(endTime);
    let diffMins = endMins - startMins;
    if (diffMins <= 0) diffMins += 24 * 60;
    
    const hours = Math.floor(diffMins / 60);
    const mins = diffMins % 60;
    
    if (hours === 0) return `${mins} mins`;
    if (mins === 0) return `${hours} hr${hours > 1 ? 's' : ''}`;
    return `${hours} hr${hours > 1 ? 's' : ''} ${mins}m`;
  } catch {
    return 'Custom duration';
  }
}

function getLocalIsoDate(d: Date = new Date()): string {
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

function parseToLocalIsoDate(dateStr?: string | null): string | null {
  if (!dateStr) return null;
  if (/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) return dateStr;
  const parsed = new Date(dateStr);
  if (isNaN(parsed.getTime())) {
    return dateStr.split('T')[0] || null;
  }
  return getLocalIsoDate(parsed);
}

interface OwnerCalendarDashboardProps {
  ownerId?: string;
  activeTruckId?: string;
  onSelectTruck?: (truckId: string) => void;
  onOpenRfpInBiddingPortal?: (requestId: string) => void;
}

export function OwnerCalendarDashboard({ ownerId, activeTruckId, onSelectTruck, onOpenRfpInBiddingPortal }: OwnerCalendarDashboardProps) {
  // PRO Membership Integration
  const { flags: proFlags, isPro } = useProMembership(ownerId);

  // State: Navigation & Date Range
  const [currentDate, setCurrentDate] = useState<Date>(new Date());
  const [viewMode, setViewMode] = useState<'visual_picker' | 'month' | 'week' | 'agenda'>('visual_picker');
  
  // Data State
  const [loading, setLoading] = useState<boolean>(true);
  const [locations, setLocations] = useState<Location[]>([]);
  const [schedules, setSchedules] = useState<Schedule[]>([]);
  const [cateringRequests, setCateringRequests] = useState<CateringRequest[]>([]);
  const [bids, setBids] = useState<CateringBid[]>([]);
  const [trucks, setTrucks] = useState<Truck[]>([]);
  const [shiftSchedules, setShiftSchedules] = useState<ShiftSchedule[]>([]);
  const [selectedShiftScheduleId, setSelectedShiftScheduleId] = useState<string>('');

  // Location Details Modal State
  const [selectedLocationForModal, setSelectedLocationForModal] = useState<Location | null>(null);
  const [isLocationModalOpen, setIsLocationModalOpen] = useState<boolean>(false);

  // Interactive Booking Details Modal State
  const [selectedBookingForModal, setSelectedBookingForModal] = useState<Schedule | null>(null);
  const [isBookingDetailsModalOpen, setIsBookingDetailsModalOpen] = useState<boolean>(false);

  // Catering Details Modal State
  const [selectedCateringForModal, setSelectedCateringForModal] = useState<{ request: CateringRequest; bid: CateringBid | null } | null>(null);
  const [isCateringDetailsModalOpen, setIsCateringDetailsModalOpen] = useState<boolean>(false);

  // Print Schedule Modal State
  const [isPrintModalOpen, setIsPrintModalOpen] = useState<boolean>(false);
  const [printWeekStartDate, setPrintWeekStartDate] = useState<Date>(new Date());

  // Filters: Default strictly to the active truck (never show other trucks unless explicitly toggled)
  const [selectedTruckId, setSelectedTruckId] = useState<string>(activeTruckId || '');
  const [lastSingleTruckId, setLastSingleTruckId] = useState<string>(activeTruckId || '');
  const [dateRangeFilter, setDateRangeFilter] = useState<CalendarDateRange | null>(null);
  const [showCateringEvents, setShowCateringEvents] = useState<boolean>(true);
  const [showOpenRfps, setShowOpenRfps] = useState<boolean>(true);
  const [showLocationSchedules, setShowLocationSchedules] = useState<boolean>(true);
  const [showOpenSpots, setShowOpenSpots] = useState<boolean>(true);

  const handleDateRangeFilterChange = (nextRange: CalendarDateRange | null) => {
    setDateRangeFilter(nextRange);
    setSelectedDateIso(null);
    if (nextRange?.startDate) {
      const startMonthKey = nextRange.startDate.slice(0, 7);
      const endMonthKey = (nextRange.endDate || nextRange.startDate).slice(0, 7);
      const viewedKey = `${currentDate.getFullYear()}-${String(currentDate.getMonth() + 1).padStart(2, '0')}`;
      if (viewedKey < startMonthKey || viewedKey > endMonthKey) {
        const [y, m] = nextRange.startDate.split('-').map(Number);
        if (!isNaN(y) && !isNaN(m)) {
          setCurrentDate(new Date(y, m - 1, 1));
        }
      }
    }
  };

  useEffect(() => {
    if (activeTruckId) {
      setSelectedTruckId(activeTruckId);
      setLastSingleTruckId(activeTruckId);
    }
  }, [activeTruckId]);

  // Memoized truck dictionary for quick lookups
  const trucksMap = useMemo(() => {
    const map: Record<string, Truck> = {};
    trucks.forEach(t => { map[t.id] = t; });
    return map;
  }, [trucks]);

  // Two-step deletion and cleanup states (Sandbox-safe, no window.confirm)
  const [deletingScheduleId, setDeletingScheduleId] = useState<string | null>(null);
  const [confirmCleanStep, setConfirmCleanStep] = useState<boolean>(false);
  const [isCleaningPastBookings, setIsCleaningPastBookings] = useState<boolean>(false);
  const [cleanResultStatus, setCleanResultStatus] = useState<{ type: 'success' | 'error'; message: string } | null>(null);

  // Auto-reset confirmation timer for database clean-up
  useEffect(() => {
    let timer: any;
    if (confirmCleanStep) {
      timer = setTimeout(() => {
        setConfirmCleanStep(false);
      }, 6000);
    }
    return () => {
      if (timer) clearTimeout(timer);
    };
  }, [confirmCleanStep]);

  // Computations for Printable Weekly Schedule
  const printWeekDates = useMemo(() => {
    const start = new Date(printWeekStartDate);
    const day = start.getDay(); // 0 = Sunday
    const diff = start.getDate() - day;
    const sunday = new Date(start);
    sunday.setDate(diff);

    const week = [];
    for (let i = 0; i < 7; i++) {
      const d = new Date(sunday);
      d.setDate(sunday.getDate() + i);
      const isoDate = d.toISOString().split('T')[0];
      week.push({
        dateObj: d,
        isoDate,
        dayName: d.toLocaleDateString('en-US', { weekday: 'short' }),
        fullDayName: d.toLocaleDateString('en-US', { weekday: 'long' }),
        formattedDate: d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' }),
        isToday: isoDate === new Date().toISOString().split('T')[0]
      });
    }
    return week;
  }, [printWeekStartDate]);

  const { isSuperAdmin } = useAuth();
  const [superAdminOverrideConfirmed, setSuperAdminOverrideConfirmed] = useState<boolean>(false);

  // Selected Day & Booking Drawer State
  const [selectedDateIso, setSelectedDateIso] = useState<string | null>(null);
  const [isBookingModalOpen, setIsBookingModalOpen] = useState<boolean>(false);
  const [bookingLocationId, setBookingLocationId] = useState<string>('');
  const [bookingTruckId, setBookingTruckId] = useState<string>('');
  const [bookingStartTime, setBookingStartTime] = useState<string>('10:30');
  const [bookingEndTime, setBookingEndTime] = useState<string>('14:30');
  const [bookingSpotNumber, setBookingSpotNumber] = useState<number>(1);
  const [bookingNotes, setBookingNotes] = useState<string>('');
  const [isSubmitting, setIsSubmitting] = useState<boolean>(false);
  const bookingSubmitting = isSubmitting;
  const [bookingSuccessMessage, setBookingSuccessMessage] = useState<string | null>(null);
  const [bookingError, setBookingError] = useState<string | null>(null);

  useEffect(() => {
    setSuperAdminOverrideConfirmed(false);
  }, [bookingLocationId, selectedDateIso, isBookingModalOpen]);

  // Load Data
  const loadCalendarData = async () => {
    setLoading(true);
    try {
      await bookableSpotService.purgeAutoOpenedShifts().catch(() => {});

      // 1. Fetch Locations (Unclaimed Ghost Locations are restricted to Super Admins for booking)
      let locs = await locationService.getAllLocations();
      if (!locs || locs.length === 0) {
        locs = await locationService.seedDefaultLocations(true);
      }
      const bookableLocs = isSuperAdmin
        ? locs
        : locs.filter(l => !l.isGhost && l.managerUserId !== 'GHOST_UNCLAIMED');
      setLocations(bookableLocs);

      // 2. Fetch Trucks
      let ownerTrucks: Truck[] = [];
      if (ownerId) {
        ownerTrucks = await truckService.getTrucksByOwner(ownerId);
      }
      if (ownerTrucks.length === 0) {
        ownerTrucks = await truckService.getAllTrucks();
      }
      setTrucks(ownerTrucks);
      if (ownerTrucks.length > 0) {
        const resolvedDefault =
          (activeTruckId && ownerTrucks.some(t => t.id === activeTruckId) ? activeTruckId : '') ||
          (selectedTruckId && selectedTruckId !== 'ALL' && ownerTrucks.some(t => t.id === selectedTruckId) ? selectedTruckId : '') ||
          ownerTrucks[0].id;
        if (!selectedTruckId) {
          setSelectedTruckId(resolvedDefault);
        }
        setLastSingleTruckId(prev => prev || resolvedDefault);
        setBookingTruckId(prev => prev || resolvedDefault);
      }

      // 3. Fetch Schedules
      const allSchedules = await scheduleService.getAllSchedules();
      setSchedules(allSchedules);

      // 4. Fetch Catering Requests & Bids
      const [allRequests, allBids, allShifts] = await Promise.all([
        cateringService.getAllRequests(),
        cateringService.getAllBids(),
        shiftScheduleService.getShiftSchedulesByLocation('all')
      ]);
      setCateringRequests(allRequests);
      setBids(allBids);
      setShiftSchedules(allShifts.filter(s => s.notes !== 'Auto-opened spot shift'));

    } catch (err) {
      console.error('Error loading calendar dashboard data:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadCalendarData();

    // Attach real-time Firestore listener for live schedule updates
    const unsubSchedules = scheduleService.subscribeToSchedules((updatedSchedules) => {
      setSchedules(updatedSchedules);
    });

    // Attach real-time Firestore listener for live catering request updates
    const unsubRequests = cateringService.subscribeToRequests((updatedRequests) => {
      setCateringRequests(updatedRequests);
      cateringService.getAllBids().then(setBids).catch(() => {});
    });

    // Attach real-time Firestore listener for live manager-created shift schedules
    const unsubShifts = shiftScheduleService.subscribeShiftSchedules('all', (updatedShifts) => {
      setShiftSchedules(updatedShifts);
    });

    return () => {
      unsubSchedules();
      unsubRequests();
      unsubShifts();
    };
  }, [ownerId]);

  // Set default booking location when locations load
  useEffect(() => {
    if (locations.length > 0 && !bookingLocationId) {
      const firstOpen = locations.find(l => l.status !== 'closed') || locations[0];
      setBookingLocationId(firstOpen.id);
    }
  }, [locations, bookingLocationId]);

  // Set default booking truck
  useEffect(() => {
    if (trucks.length > 0 && !bookingTruckId) {
      setBookingTruckId(trucks[0].id);
    }
  }, [trucks, bookingTruckId]);

  // Navigation handlers
  const handlePrevMonth = () => {
    setCurrentDate(prev => new Date(prev.getFullYear(), prev.getMonth() - 1, 1));
  };

  const handleNextMonth = () => {
    setCurrentDate(prev => new Date(prev.getFullYear(), prev.getMonth() + 1, 1));
  };

  const handleToday = () => {
    setCurrentDate(new Date());
  };

  // Helper date formats
  const monthYearString = currentDate.toLocaleDateString('en-US', { month: 'long', year: 'numeric' });

  // Compute days in matrix for Month View
  const calendarDaysMatrix = useMemo(() => {
    const year = currentDate.getFullYear();
    const month = currentDate.getMonth();

    const firstDayOfMonth = new Date(year, month, 1);
    const lastDayOfMonth = new Date(year, month + 1, 0);

    const startingDayOfWeek = firstDayOfMonth.getDay(); // 0 = Sun
    const totalDaysInMonth = lastDayOfMonth.getDate();

    const matrix: Array<{
      dateObj: Date;
      isoDate: string;
      dayNumber: number;
      isCurrentMonth: boolean;
      isToday: boolean;
      isPast: boolean;
    }> = [];

    const todayIso = getLocalIsoDate();

    // Previous month padding days
    const prevMonthLastDay = new Date(year, month, 0).getDate();
    for (let i = startingDayOfWeek - 1; i >= 0; i--) {
      const d = new Date(year, month - 1, prevMonthLastDay - i);
      const iso = getLocalIsoDate(d);
      matrix.push({
        dateObj: d,
        isoDate: iso,
        dayNumber: d.getDate(),
        isCurrentMonth: false,
        isToday: false,
        isPast: iso < todayIso
      });
    }

    // Current month days
    for (let day = 1; day <= totalDaysInMonth; day++) {
      const d = new Date(year, month, day);
      const iso = getLocalIsoDate(d);
      matrix.push({
        dateObj: d,
        isoDate: iso,
        dayNumber: day,
        isCurrentMonth: true,
        isToday: iso === todayIso,
        isPast: iso < todayIso
      });
    }

    // Next month padding days to complete 35 or 42 grid cells
    const totalCells = matrix.length > 35 ? 42 : 35;
    const remaining = totalCells - matrix.length;
    for (let i = 1; i <= remaining; i++) {
      const d = new Date(year, month + 1, i);
      const iso = getLocalIsoDate(d);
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
  }, [currentDate]);

  // Compute confirmed catering events mapped by YYYY-MM-DD (ONLY when owner's truck has an accepted/awarded bid)
  const cateringEventsByDate = useMemo(() => {
    const map = new Map<string, Array<{ request: CateringRequest; bid?: CateringBid }>>();

    cateringRequests.forEach(req => {
      const statusStr = String(req.status || '').toUpperCase();
      if (statusStr === 'CANCELLED' || statusStr === 'DECLINED') return;

      // Find matching bid for this request
      const reqBids = bids.filter(b => b.requestId === req.id);
      
      // Exclusively include on the food truck owner's confirmed schedule when their bid status is 'Accepted' or 'Awarded'
      const matchingAwardedBid = reqBids.find(b => {
        const isOwnerTruck = selectedTruckId === 'ALL' 
          ? trucks.some(t => t.id === b.truckId)
          : b.truckId === selectedTruckId;
        return isOwnerTruck && isBidAcceptedOrAwarded(b.status);
      });

      if (matchingAwardedBid) {
        // Parse date from serviceStartTime, serviceEndTime, or eventDate aligned to local timezone
        const rawDate = req.serviceStartTime || req.serviceEndTime || (req as any).eventDate;
        const serviceDate = parseToLocalIsoDate(rawDate);

        if (serviceDate) {
          if (dateRangeFilter?.startDate && dateRangeFilter?.endDate) {
            if (serviceDate < dateRangeFilter.startDate || serviceDate > dateRangeFilter.endDate) return;
          }
          const list = map.get(serviceDate) || [];
          list.push({ request: req, bid: matchingAwardedBid });
          map.set(serviceDate, list);
        }
      }
    });

    return map;
  }, [cateringRequests, bids, trucks, selectedTruckId, dateRangeFilter]);

  // Compute location schedules mapped by YYYY-MM-DD (Single Source of Truth, Deduplicated)
  const schedulesByDate = useMemo(() => {
    const map = new Map<string, Schedule[]>();
    const seenIds = new Set<string>();

    schedules.forEach(s => {
      if (!s.date || !s.id) return;
      // Catering events are rendered via cateringEventsByDate exclusively when bid status is Accepted/Awarded
      if (s.id.startsWith('cat_booking_') || s.locationId === 'catering-event') return;
      if (seenIds.has(s.id)) return;
      seenIds.add(s.id);
      
      // Filter by selected truck if specified
      if (selectedTruckId !== 'ALL' && s.truckId !== selectedTruckId) {
        return;
      }

      // Check if truck belongs to owner
      const isOwnerTruck = trucks.some(t => t.id === s.truckId);
      if (!isOwnerTruck && ownerId) {
        return;
      }

      if (dateRangeFilter?.startDate && dateRangeFilter?.endDate) {
        if (s.date < dateRangeFilter.startDate || s.date > dateRangeFilter.endDate) {
          return;
        }
      }

      const list = map.get(s.date) || [];
      list.push(s);
      map.set(s.date, list);
    });

    return map;
  }, [schedules, trucks, selectedTruckId, ownerId, dateRangeFilter]);

  // Helper to convert HH:MM or ISO timestamp to minutes since midnight for conflict checks
  const parseTimeToMinutes = (timeStr?: string, fallbackMins: number = 660): number => {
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

  // Compute Open Catering RFPs & Public Events mapped by YYYY-MM-DD (with conflict detection against booked shifts)
  const openRfpsByDate = useMemo(() => {
    const map = new Map<string, Array<{
      request: CateringRequest;
      bid?: CateringBid;
      bidStatus: 'NEEDS_ATTENTION' | 'DRAFT' | 'SUBMITTED';
      isPublicEvent: boolean;
      hasConflict: boolean;
      conflictSummary?: string;
    }>>();

    const activeTruckIds = selectedTruckId === 'ALL'
      ? trucks.map(t => t.id)
      : [selectedTruckId];

    cateringRequests.forEach(req => {
      const statusUpper = String(req.status || '').toUpperCase();
      // Skip cancelled, completed, closed, or already awarded requests
      if (
        statusUpper === 'CANCELLED' ||
        statusUpper === 'DECLINED' ||
        statusUpper === 'COMPLETED' ||
        statusUpper === 'AWARDED' ||
        statusUpper === 'CONFIRMED' ||
        statusUpper === 'SELECTED' ||
        Boolean(req.awardedBidId)
      ) {
        return;
      }

      // Check if dispatched specifically to any of the owner's active trucks
      const reqAny = req as any;
      const assignedIds = [
        ...(req.assignedTruckIds || []),
        ...(req.assigned_vendor_ids || []),
        ...(req.selectedTruckIds || []),
        ...(Array.isArray(reqAny.dispatchedTruckIds) ? reqAny.dispatchedTruckIds : []),
        ...(reqAny.exclusiveTruckId ? [reqAny.exclusiveTruckId] : []),
        ...(reqAny.targetTruckId ? [reqAny.targetTruckId] : []),
        ...(reqAny.winningTruckId ? [reqAny.winningTruckId] : []),
      ].filter(Boolean);
      const isDispatchedToTruck =
        assignedIds.length > 0 &&
        activeTruckIds.length > 0 &&
        activeTruckIds.some(id => assignedIds.includes(id));

      if (!isDispatchedToTruck) return;

      // Skip if declined or hidden by all active trucks
      const declinedIds = req.declinedTruckIds || [];
      const hiddenIds = req.hiddenTruckIds || [];
      if (
        activeTruckIds.length > 0 &&
        activeTruckIds.every(id => declinedIds.includes(id) || hiddenIds.includes(id))
      ) {
        return;
      }

      // Find any existing bid from our active trucks
      const reqBids = bids.filter(b => b.requestId === req.id);
      const existingBid = reqBids.find(b =>
        activeTruckIds.length === 0 ? true : activeTruckIds.includes(b.truckId)
      );

      // If bid was rejected, withdrawn, or already accepted/awarded, skip from open RFPs
      if (existingBid && (existingBid.status === 'REJECTED' || existingBid.status === 'WITHDRAWN' || isBidAcceptedOrAwarded(existingBid.status))) {
        return;
      }

      const rawDate = req.serviceStartTime || req.serviceEndTime || (req as any).eventDate;
      const serviceDate = parseToLocalIsoDate(rawDate);
      if (!serviceDate) return;
      if (dateRangeFilter?.startDate && dateRangeFilter?.endDate) {
        if (serviceDate < dateRangeFilter.startDate || serviceDate > dateRangeFilter.endDate) return;
      }

      const bidStatus: 'NEEDS_ATTENTION' | 'DRAFT' | 'SUBMITTED' = existingBid
        ? existingBid.status === 'DRAFT'
          ? 'DRAFT'
          : 'SUBMITTED'
        : 'NEEDS_ATTENTION';

      const isPublicEvent =
        req.eventType === 'public_street_food' ||
        req.eventTypeCategory === 'PUBLIC_EVENT' ||
        String(req.eventTitle || req.eventType || '').toLowerCase().includes('public') ||
        String(req.eventTitle || req.eventType || '').toLowerCase().includes('festival') ||
        String(req.eventTitle || req.eventType || '').toLowerCase().includes('market');

      // Check for time window overlap with booked street shifts or confirmed catering events on this date
      const rfpStart = parseTimeToMinutes(req.serviceStartTime, 11 * 60);
      const rfpEnd = parseTimeToMinutes(req.serviceEndTime, rfpStart + 180);

      const daySchedules = (schedulesByDate.get(serviceDate) || []).filter(
        s => s.status !== 'rejected' && s.status !== 'cancelled'
      );
      const dayConfirmedCatering = cateringEventsByDate.get(serviceDate) || [];

      let hasConflict = false;
      let conflictSummary: string | undefined;

      for (const s of daySchedules) {
        const sStart = parseTimeToMinutes(s.startTime, 10 * 60);
        const sEnd = parseTimeToMinutes(s.endTime, 14 * 60);
        if (rfpStart < sEnd && rfpEnd > sStart) {
          hasConflict = true;
          const locName = locations.find(l => l.id === s.locationId)?.name || s.eventName || 'Street Shift';
          conflictSummary = `Overlaps with ${locName} (${formatTime12h(s.startTime)} – ${formatTime12h(s.endTime)})`;
          break;
        }
      }

      if (!hasConflict && dayConfirmedCatering.length > 0) {
        for (const c of dayConfirmedCatering) {
          const cStart = parseTimeToMinutes(c.request.serviceStartTime, 11 * 60);
          const cEnd = parseTimeToMinutes(c.request.serviceEndTime, cStart + 180);
          if (rfpStart < cEnd && rfpEnd > cStart) {
            hasConflict = true;
            conflictSummary = `Overlaps with awarded catering: ${c.request.eventTitle || c.request.eventType}`;
            break;
          }
        }
      }

      const list = map.get(serviceDate) || [];
      list.push({
        request: req,
        bid: existingBid,
        bidStatus,
        isPublicEvent,
        hasConflict,
        conflictSummary
      });
      map.set(serviceDate, list);
    });

    return map;
  }, [cateringRequests, bids, trucks, selectedTruckId, schedulesByDate, cateringEventsByDate, locations, dateRangeFilter]);

  // Compute summary stats for printable weekly view
  const printWeekSummary = useMemo(() => {
    let totalShifts = 0;
    let totalCatering = 0;
    let totalMinutes = 0;

    printWeekDates.forEach(day => {
      const daySchedules = (schedulesByDate.get(day.isoDate) || []).filter(s => {
        return s.status === 'confirmed' || !s.status || s.status === 'pending_approval';
      });

      const dayCatering = (cateringEventsByDate.get(day.isoDate) || []);

      totalShifts += daySchedules.length;
      totalCatering += dayCatering.length;

      daySchedules.forEach(s => {
        if (s.startTime && s.endTime) {
          const [sh, sm] = s.startTime.split(':').map(Number);
          const [eh, em] = s.endTime.split(':').map(Number);
          if (!isNaN(sh) && !isNaN(eh)) {
            const diff = (eh * 60 + (em || 0)) - (sh * 60 + (sm || 0));
            if (diff > 0) totalMinutes += diff;
          }
        }
      });
    });

    const totalHours = (totalMinutes / 60).toFixed(1);
    return { totalShifts, totalCatering, totalHours };
  }, [printWeekDates, schedulesByDate, cateringEventsByDate]);

  // Compute ALL booked schedules across the entire network per date & location (to calculate capacity)
  const networkBookingsByDateAndLocation = useMemo(() => {
    const map = new Map<string, Map<string, number>>(); // date -> (locationId -> count)

    schedules.forEach(s => {
      if (!s.date || !s.locationId) return;
      
      let dateMap = map.get(s.date);
      if (!dateMap) {
        dateMap = new Map<string, number>();
        map.set(s.date, dateMap);
      }

      const currentCount = dateMap.get(s.locationId) || 0;
      dateMap.set(s.locationId, currentCount + 1);
    });

    return map;
  }, [schedules]);

  // Calculate available spots for a specific date (cross-referencing manager-created shift_schedules)
  const getAvailableSpotsForDate = (isoDate: string) => {
    // 1. Shift blocks explicitly created by location managers for this specific date
    const dateShifts = shiftSchedules.filter(s => s.date === isoDate);
    const totalCreatedShifts = dateShifts.length;

    // 2. Active & open shifts (not blocked by manager for maintenance/holidays)
    const activeCreatedShifts = dateShifts.filter(s => s.isAvailable && s.status === 'available');
    const blockedCount = dateShifts.filter(s => !s.isAvailable || s.status === 'blocked').length;

    // 3. Subtract booked shifts (where confirmed/pending schedule exists matching date, location, stall)
    const availableShifts = activeCreatedShifts.filter(s => {
      const isOccupied = schedules.some(b => 
        b.date === isoDate && 
        b.locationId === s.locationId && 
        Number(b.spotNumber) === Number(s.stallNumber) &&
        b.status !== 'rejected' &&
        b.status !== 'cancelled'
      );
      return !isOccupied;
    });

    const openSpotsCount = availableShifts.length;
    const hasCreatedShifts = totalCreatedShifts > 0;
    const isAllBlocked = hasCreatedShifts && blockedCount === totalCreatedShifts;
    const isFullyBooked = hasCreatedShifts && !isAllBlocked && openSpotsCount === 0;

    return {
      totalCreatedShifts,
      openSpotsCount,
      blockedCount,
      hasCreatedShifts,
      isAllBlocked,
      isFullyBooked,
      hasAvailability: openSpotsCount > 0,
      availableShifts,
      dateShifts
    };
  };

  // Modal & Navigation Handlers
  const handleOpenBookingDetails = (sched: Schedule, e?: React.MouseEvent) => {
    if (e) {
      e.stopPropagation();
      e.preventDefault();
    }
    setSelectedBookingForModal(sched);
    setIsBookingDetailsModalOpen(true);
  };

  const handleOpenCateringDetails = (request: CateringRequest, bid?: CateringBid | null, e?: React.MouseEvent) => {
    if (e) {
      e.stopPropagation();
      e.preventDefault();
    }
    setSelectedCateringForModal({ request, bid: bid || null });
    setIsCateringDetailsModalOpen(true);
  };

  const handleUpdateBookingStatusFromModal = async (id: string, newStatus: Schedule['status']) => {
    try {
      await scheduleService.updateSchedule(id, { status: newStatus });
      setSchedules(prev => prev.map(s => s.id === id ? { ...s, status: newStatus } : s));
      setSelectedBookingForModal(prev => prev && prev.id === id ? { ...prev, status: newStatus } : prev);
      await loadCalendarData();
    } catch (error) {
      console.error("Cancellation Error details:", error);
    }
  };

  const handleSaveBookingNotesFromModal = async (
    id: string, 
    notes: string, 
    contactUpdates?: {
      contactName?: string;
      contactPhone?: string;
      contactEmail?: string;
      eventName?: string;
    }
  ) => {
    try {
      const updatePayload: Partial<Schedule> = { notes, ...contactUpdates };
      await scheduleService.updateSchedule(id, updatePayload);
      setSchedules(prev => prev.map(s => s.id === id ? { ...s, ...updatePayload } : s));
      setSelectedBookingForModal(prev => prev && prev.id === id ? { ...prev, ...updatePayload } : prev);
    } catch (err) {
      console.error('Failed to save booking notes:', err);
      throw err;
    }
  };

  const handleOpenPrintModal = () => {
    setPrintWeekStartDate(new Date(currentDate));
    setIsPrintModalOpen(true);
  };

  const handlePrevPrintWeek = () => {
    const prev = new Date(printWeekStartDate);
    prev.setDate(prev.getDate() - 7);
    setPrintWeekStartDate(prev);
  };

  const handleNextPrintWeek = () => {
    const next = new Date(printWeekStartDate);
    next.setDate(next.getDate() + 7);
    setPrintWeekStartDate(next);
  };

  const handleTodayPrintWeek = () => {
    setPrintWeekStartDate(new Date());
  };

  const handleOpenLocationDetails = (loc: Location, e?: React.MouseEvent) => {
    if (e) {
      e.stopPropagation();
      e.preventDefault();
    }
    setSelectedLocationForModal(loc);
    setIsLocationModalOpen(true);
  };

  // Open Spot Booking Modal
  const handleOpenBookingModal = (isoDate?: string) => {
    const todayIso = getLocalIsoDate();
    let targetIso = isoDate || todayIso;
    
    // Past dates cannot be booked
    if (targetIso < todayIso) {
      targetIso = todayIso;
    }
    setSelectedDateIso(targetIso);

    // Ensure location and truck defaults are initialized
    if (!bookingLocationId && locations.length > 0) {
      const firstOpen = locations.find(l => l.status !== 'closed') || locations[0];
      setBookingLocationId(firstOpen.id);
    }
    if ((!bookingTruckId || bookingTruckId === 'ALL') && trucks.length > 0) {
      const defaultTruck = selectedTruckId !== 'ALL' ? selectedTruckId : trucks[0].id;
      setBookingTruckId(defaultTruck);
    }

    setBookingStartTime('11:00');
    setBookingEndTime('14:30');
    setBookingSpotNumber(1);
    setBookingNotes('');
    setBookingError(null);
    setBookingSuccessMessage(null);
    setIsBookingModalOpen(true);
  };

  // Submit spot booking
  const handleCreateSchedule = async (e: React.FormEvent) => {
    // 2. PREVENT DEFAULT LIFECYCLE BUBBLING: Stop standard HTML form double-triggers
    e.preventDefault();
    e.stopPropagation();

    // 1. EXPLICIT BUTTON DISABLE: Flip local state hook isSubmitting immediately
    if (isSubmitting) return;
    setIsSubmitting(true);
    setBookingError(null);
    setBookingSuccessMessage(null);

    try {
      const todayIso = getLocalIsoDate();
      if (!selectedDateIso) {
        setBookingError('Please select a valid operating date.');
        setIsSubmitting(false);
        return;
      }

      if (selectedDateIso < todayIso) {
        setBookingError(`Cannot book spots for past dates (${selectedDateIso}). Please select today or a future date.`);
        setIsSubmitting(false);
        return;
      }

      const targetLocId = bookingLocationId || (locations.length > 0 ? locations[0].id : '');
      const targetTrkId = bookingTruckId && bookingTruckId !== 'ALL' ? bookingTruckId : (trucks.length > 0 ? trucks[0].id : '');

      if (!targetLocId) {
        setBookingError('Please select a regional food truck hub location.');
        setIsSubmitting(false);
        return;
      }
      if (!targetTrkId) {
        setBookingError('Please select which food truck to assign.');
        setIsSubmitting(false);
        return;
      }

      const selectedLoc = locations.find(l => l.id === targetLocId);
      if (selectedLoc?.status === 'closed') {
        setBookingError(`Location "${selectedLoc?.name || 'Hub'}" is marked as CLOSED and is currently locked from accepting new stall bookings.`);
        setIsSubmitting(false);
        return;
      }

      const selectedTrk = trucks.find(t => t.id === targetTrkId);
      const isGhostLoc = Boolean(selectedLoc?.isGhost || selectedLoc?.managerUserId === 'GHOST_UNCLAIMED');
      if (isGhostLoc && !isSuperAdmin) {
        setBookingError(`Only Super Admins are allowed to book food trucks at unclaimed Ghost Locations ("${selectedLoc?.name || 'Ghost Hub'}").`);
        setIsSubmitting(false);
        return;
      }
      const canOverrideShift = Boolean(isSuperAdmin && (isGhostLoc || superAdminOverrideConfirmed));

      // Verify that the shift/spot was actually created by the location manager in the Shift Coordinator
      const locDateShifts = shiftSchedules.filter(s => s.locationId === targetLocId && s.date === selectedDateIso && s.notes !== 'Auto-opened spot shift');
      if (locDateShifts.length === 0 && !canOverrideShift) {
        setBookingError(
          isSuperAdmin
            ? `⚠️ No shift has been created in the Shift & Pricing Coordinator for "${selectedLoc?.name || 'this location'}" on ${selectedDateIso}. Please click the Super Admin "Override Lock & Unlock Spot" button below if you want to override this lock.`
            : `No operating shifts have been created by the location manager for "${selectedLoc?.name || 'this location'}" on ${selectedDateIso}. Shifts must be configured in the Shift & Pricing Coordinator before spots can be booked.`
        );
        setIsSubmitting(false);
        return;
      }

      const matchingShift = locDateShifts.find(s => Number(s.stallNumber) === Number(bookingSpotNumber));
      if (!matchingShift && !canOverrideShift) {
        setBookingError(`Spot Bay #${bookingSpotNumber} is not a defined bookable spot on ${selectedDateIso}. Available stalls created by the location manager: ${locDateShifts.map(s => `#${s.stallNumber}`).join(', ')}.`);
        setIsSubmitting(false);
        return;
      }

      if (matchingShift && (!matchingShift.isAvailable || matchingShift.status === 'blocked') && !(isSuperAdmin && superAdminOverrideConfirmed)) {
        setBookingError(`Spot Bay #${bookingSpotNumber} is currently blocked by the location manager (e.g. for maintenance or holiday) on ${selectedDateIso}.`);
        setIsSubmitting(false);
        return;
      }

      // Check for spot bay conflict with existing bookings
      const existingAtLoc = schedules.filter(s => s.date === selectedDateIso && s.locationId === targetLocId);
      const spotConflict = existingAtLoc.find(
        s => Number(s.spotNumber) === Number(bookingSpotNumber) &&
             s.status !== 'rejected' &&
             s.status !== 'cancelled'
      );
      if (spotConflict) {
        const conflictingTruck = trucks.find(t => t.id === spotConflict.truckId)?.name || 'another truck';
        setBookingError(`Spot Bay #${bookingSpotNumber} is already occupied by ${conflictingTruck} on ${selectedDateIso}. Please select a different spot bay.`);
        setIsSubmitting(false);
        return;
      }

      // 3. SINGLE ATOMIC ID: Generate a unique client-side UUID so only one document is pushed
      const reqId = crypto.randomUUID ? crypto.randomUUID() : `req_${Date.now()}_${Math.random().toString(36).substring(2, 9)}`;

      const matchedShift = shiftSchedules.find(s => 
        s.locationId === targetLocId &&
        s.date === selectedDateIso &&
        Number(s.stallNumber) === Number(bookingSpotNumber)
      );
      const feeVal = matchedShift?.dailyFee ?? selectedLoc?.dailyFee ?? 50;

      // Register single pending entry in unified booking_requests collection
      await scheduleService.createSchedule({
        id: reqId,
        truckId: targetTrkId,
        truckName: selectedTrk?.name || 'Food Truck',
        locationId: targetLocId,
        date: selectedDateIso,
        startTime: bookingStartTime,
        endTime: bookingEndTime,
        spotNumber: Number(bookingSpotNumber),
        feeAmount: feeVal,
        dailyFee: feeVal,
        baseDailyFee: matchedShift?.baseDailyFee ?? feeVal,
        pricingMode: matchedShift?.pricingMode || 'dynamic',
        pricingBreakdown: matchedShift?.pricingBreakdown,
        notes: bookingNotes || `Requested Spot #${bookingSpotNumber} at ${selectedLoc?.name || 'Hub'} for ${selectedTrk?.name || 'Food Truck'}`,
        status: 'pending',
        complianceVerified: false,
        ownerId: ownerId || selectedTrk?.ownerId || 'owner-1',
        isGhostShift: isGhostLoc,
        superAdminOverrideConfirmed: Boolean(isSuperAdmin && (isGhostLoc || superAdminOverrideConfirmed))
      });

      setBookingSuccessMessage(`🎉 Spot Bay #${bookingSpotNumber} successfully requested for ${selectedTrk?.name || 'Food Truck'} at ${selectedLoc?.name || 'Hub'}!`);
      
      // Clean form states
      setBookingNotes('');
      setBookingSpotNumber(1);

      // Ensure filter doesn't hide the new booking
      if (selectedTruckId !== 'ALL' && selectedTruckId !== targetTrkId) {
        setSelectedTruckId('ALL');
      }

      // Refresh calendar data
      await loadCalendarData();

      // Reset submission toggle ONLY after the asynchronous promise completely resolves
      setTimeout(() => {
        setIsBookingModalOpen(false);
        setBookingSuccessMessage(null);
        setIsSubmitting(false);
      }, 1200);

    } catch (err: any) {
      console.error('Error booking spot:', err);
      setBookingError(err?.message || 'Failed to reserve spot. Please try again.');
      setIsSubmitting(false);
    }
  };

  // Delete/Cancel a schedule (without browser confirm popup)
  const handleDeleteSchedule = async (scheduleId: string) => {
    try {
      await scheduleService.deleteSchedule(scheduleId);
      await loadCalendarData();
      setIsBookingDetailsModalOpen(false);
      setDeletingScheduleId(null);
      setCleanResultStatus({
        type: 'success',
        message: 'Shift slot successfully cancelled and deleted.'
      });
      setTimeout(() => setCleanResultStatus(null), 4000);
    } catch (error) {
      console.error("Cancellation Error details:", error);
    }
  };

  const handleCleanButtonClick = async () => {
    if (!confirmCleanStep) {
      setConfirmCleanStep(true);
      return;
    }

    // Step 2: User confirmed via second click - execute directly without popups
    setConfirmCleanStep(false);
    setIsCleaningPastBookings(true);
    setCleanResultStatus(null);
    try {
      const result = await scheduleService.cleanupPastSchedules();
      setCleanResultStatus({
        type: 'success',
        message: `Database cleaned: Removed ${result.deletedSchedulesCount} past schedule(s) and ${result.deletedBookingsCount} past booking(s).`
      });
      await loadCalendarData();
    } catch (err: any) {
      console.error('Error cleaning past bookings:', err);
      setCleanResultStatus({
        type: 'error',
        message: `Clean-up failed: ${err?.message || 'Database permissions error'}`
      });
    } finally {
      setIsCleaningPastBookings(false);
      setTimeout(() => {
        setCleanResultStatus(null);
      }, 6000);
    }
  };

  // Selected date details for day view/drawer
  const selectedDateEvents = selectedDateIso ? (cateringEventsByDate.get(selectedDateIso) || []) : [];
  const selectedDateOpenRfps = selectedDateIso ? (openRfpsByDate.get(selectedDateIso) || []) : [];
  const selectedDateSchedules = selectedDateIso ? (schedulesByDate.get(selectedDateIso) || []) : [];
  const selectedDateSpots = selectedDateIso ? getAvailableSpotsForDate(selectedDateIso) : null;

  // Shifts created specifically for the current bookingLocationId on selectedDateIso
  const shiftsForModalLocation = useMemo(() => {
    if (!bookingLocationId || !selectedDateIso) return [];
    return shiftSchedules.filter(s => s.locationId === bookingLocationId && s.date === selectedDateIso);
  }, [shiftSchedules, bookingLocationId, selectedDateIso]);

  // Distinct shift presets created for this location & date
  const distinctShiftsForModalLocation = useMemo(() => {
    const map = new Map<string, ShiftSchedule>();
    shiftsForModalLocation.forEach(s => {
      const key = `${s.shiftName}_${s.startTime}_${s.endTime}`;
      if (!map.has(key)) {
        map.set(key, s);
      }
    });
    return Array.from(map.values());
  }, [shiftsForModalLocation]);

  // Stalls created for current modal location & date
  const stallsForModalLocation = useMemo(() => {
    const map = new Map<number, ShiftSchedule>();
    shiftsForModalLocation.forEach(s => {
      const stall = Number(s.stallNumber) || 1;
      if (!map.has(stall)) {
        map.set(stall, s);
      }
    });
    return Array.from(map.values()).sort((a, b) => Number(a.stallNumber) - Number(b.stallNumber));
  }, [shiftsForModalLocation]);

  return (
    <div className="space-y-4">
      {/* 1. COMPACT CONTEXT-AWARE CALENDAR & SPOT BOOKING TOOLBAR */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl px-3 py-2.5 space-y-2">
        {/* Row 1: Title, Segmented View Switcher & Essential Actions */}
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-2.5 min-w-0">
            <h2 className="text-sm sm:text-base font-bold text-slate-900 dark:text-white tracking-tight whitespace-nowrap flex items-center gap-1.5">
              <CalendarIcon className="h-4 w-4 text-slate-600 dark:text-slate-400 shrink-0" />
              <span>Book Spots &amp; Schedule</span>
            </h2>

            {/* Inline Segmented View Mode Switcher */}
            <div className="inline-flex items-center gap-0.5 p-0.5 bg-slate-100 dark:bg-slate-800 rounded-lg border border-slate-200 dark:border-slate-700 shrink-0">
              <button
                type="button"
                onClick={() => setViewMode('visual_picker')}
                className={`px-2.5 py-1 rounded-md text-xs font-semibold transition-colors inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer ${
                  viewMode === 'visual_picker'
                    ? 'bg-emerald-600 text-white'
                    : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                <MapPin className="w-3.5 h-3.5 shrink-0" />
                <span>Spot Matrix</span>
              </button>

              <button
                type="button"
                onClick={() => setViewMode('month')}
                className={`px-2.5 py-1 rounded-md text-xs font-semibold transition-colors inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer ${
                  viewMode === 'month'
                    ? 'bg-slate-900 dark:bg-white text-white dark:text-slate-900'
                    : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                <CalendarIcon className="w-3.5 h-3.5 shrink-0" />
                <span>Grid Calendar</span>
              </button>
            </div>
          </div>

          {/* Compact Action Buttons */}
          <div className="flex items-center gap-1.5 flex-wrap shrink-0">
            {confirmCleanStep ? (
              <div className="inline-flex items-center gap-0.5 bg-rose-600 p-0.5 rounded-lg border border-rose-500">
                <button
                  type="button"
                  onClick={handleCleanButtonClick}
                  disabled={isCleaningPastBookings}
                  className="inline-flex items-center gap-1 px-2 py-1 bg-rose-600 hover:bg-rose-700 text-white font-semibold text-xs rounded-md transition-colors whitespace-nowrap shrink-0 disabled:opacity-50 cursor-pointer"
                  title="Click to permanently delete all past schedules and bookings"
                >
                  <AlertCircle className="h-3.5 w-3.5 text-white" />
                  <span>Confirm Clean</span>
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmCleanStep(false)}
                  className="p-1 text-rose-100 hover:text-white hover:bg-rose-700 rounded-md transition-colors cursor-pointer"
                  title="Cancel clean-up"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={handleCleanButtonClick}
                disabled={isCleaningPastBookings}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 bg-white hover:bg-rose-50 dark:bg-slate-900 dark:hover:bg-rose-950/50 text-rose-700 dark:text-rose-300 border border-slate-200 dark:border-slate-700 hover:border-rose-200 dark:hover:border-rose-800 font-semibold text-xs rounded-lg transition-colors whitespace-nowrap shrink-0 disabled:opacity-50 cursor-pointer"
                title="Scan and permanently delete past bookings and schedules from database"
              >
                <Trash2 className="h-3.5 w-3.5 text-rose-600 dark:text-rose-400" />
                <span>{isCleaningPastBookings ? 'Cleaning...' : 'Clean Past'}</span>
              </button>
            )}

            <GoogleCalendarQuickButton
              ownerId={ownerId}
              trucks={trucks}
              activeTruckId={selectedTruckId || activeTruckId}
              variant="compact"
            />

            <button
              type="button"
              onClick={handleOpenPrintModal}
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 bg-slate-900 hover:bg-slate-800 dark:bg-slate-800 dark:hover:bg-slate-700 text-white font-semibold text-xs rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              title="Generate a clean, printable PDF view of weekly bookings"
            >
              <Printer className="h-3.5 w-3.5 text-amber-400" />
              <span>Print</span>
            </button>

            {viewMode === 'month' && (
              <button
                type="button"
                onClick={() => handleOpenBookingModal(new Date().toISOString().split('T')[0])}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white font-semibold text-xs rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Plus className="h-3.5 w-3.5" />
                <span>Book Spot</span>
              </button>
            )}
          </div>
        </div>

        {/* Clean-up In-UI Status Banner */}
        {cleanResultStatus && (
          <div className={`px-2.5 py-1.5 rounded-lg border flex items-center justify-between text-xs font-semibold transition-all ${
            cleanResultStatus.type === 'success' 
              ? 'bg-emerald-50 text-emerald-900 border-emerald-200 dark:bg-emerald-950/50 dark:text-emerald-200 dark:border-emerald-800/60' 
              : 'bg-rose-50 text-rose-900 border-rose-200 dark:bg-rose-950/50 dark:text-rose-200 dark:border-rose-800/60'
          }`}>
            <div className="flex items-center gap-1.5 min-w-0">
              {cleanResultStatus.type === 'success' ? (
                <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400 shrink-0" />
              ) : (
                <AlertCircle className="h-3.5 w-3.5 text-rose-600 dark:text-rose-400 shrink-0" />
              )}
              <span className="truncate">{cleanResultStatus.message}</span>
            </div>
            <button
              type="button"
              onClick={() => setCleanResultStatus(null)}
              className="text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 p-0.5 cursor-pointer"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        )}

        {/* Row 2 (Grid Calendar Mode Only): Month Navigation, Truck Selector & Layer Filter Toggles */}
        {viewMode === 'month' && (
          <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-100 dark:border-slate-800">
            {/* Month / Date Navigator */}
            <div className="flex flex-wrap items-center gap-1.5">
              <div className="inline-flex items-center bg-slate-100 dark:bg-slate-800 p-0.5 rounded-lg border border-slate-200 dark:border-slate-700">
                <button
                  type="button"
                  onClick={handlePrevMonth}
                  className="p-1 hover:bg-white dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 rounded-md transition-colors cursor-pointer"
                  title="Previous Month"
                >
                  <ChevronLeft className="h-3.5 w-3.5" />
                </button>
                <span className="text-xs font-extrabold text-slate-900 dark:text-white px-2 min-w-[116px] text-center tabular-nums whitespace-nowrap">
                  {monthYearString}
                </span>
                <button
                  type="button"
                  onClick={handleNextMonth}
                  className="p-1 hover:bg-white dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 rounded-md transition-colors cursor-pointer"
                  title="Next Month"
                >
                  <ChevronRight className="h-3.5 w-3.5" />
                </button>
              </div>

              <button
                type="button"
                onClick={handleToday}
                className="px-2.5 py-1 text-xs font-bold text-slate-700 dark:text-slate-200 bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 border border-slate-200 dark:border-slate-700 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                Today
              </button>

              <CalendarDateRangePicker
                value={dateRangeFilter}
                onChange={handleDateRangeFilterChange}
                align="left"
                placeholder="Date Range"
              />
            </div>

            {/* Truck Selector & Layer Toggles */}
            <div className="flex flex-wrap items-center gap-1.5">
              {trucks.length > 0 && (
                <div className="flex items-center gap-1.5">
                  <div className="flex items-center gap-1 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg px-2 py-1">
                    <TruckIcon className="h-3.5 w-3.5 text-slate-500 dark:text-slate-400 shrink-0" />
                    <select
                      value={selectedTruckId || trucks[0]?.id || 'ALL'}
                      onChange={(e) => {
                        const val = e.target.value;
                        setSelectedTruckId(val);
                        if (val !== 'ALL') {
                          setLastSingleTruckId(val);
                          setBookingTruckId(val);
                          if (onSelectTruck) onSelectTruck(val);
                        }
                      }}
                      aria-label="Filter calendar by truck"
                      className="bg-transparent text-xs font-bold text-slate-800 dark:text-slate-100 focus:outline-none cursor-pointer max-w-[150px] truncate"
                    >
                      {trucks.map(t => (
                        <option key={t.id} value={t.id} className="bg-white dark:bg-slate-900 text-slate-900 dark:text-white">{t.name}</option>
                      ))}
                      {trucks.length > 1 && (
                        <option value="ALL" className="bg-white dark:bg-slate-900 text-slate-900 dark:text-white">
                          {trucks.length === 2 ? 'Both Trucks (2)' : `All Fleet Trucks (${trucks.length})`}
                        </option>
                      )}
                    </select>
                  </div>

                  {trucks.length > 1 && (
                    <button
                      type="button"
                      role="switch"
                      aria-checked={selectedTruckId === 'ALL'}
                      onClick={() => {
                        if (selectedTruckId === 'ALL') {
                          const targetSingle = lastSingleTruckId || activeTruckId || trucks[0]?.id || '';
                          setSelectedTruckId(targetSingle);
                        } else {
                          setLastSingleTruckId(selectedTruckId || trucks[0]?.id || '');
                          setSelectedTruckId('ALL');
                        }
                      }}
                      className={`inline-flex items-center gap-1 px-2 py-1 rounded-lg text-xs font-bold border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                        selectedTruckId === 'ALL'
                          ? 'bg-indigo-600 text-white border-indigo-600'
                          : 'bg-slate-50 dark:bg-slate-800 text-slate-700 dark:text-slate-200 border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-700'
                      }`}
                    >
                      <Layers className="w-3.5 h-3.5" />
                      <span>{trucks.length === 2 ? 'Both Trucks' : `All (${trucks.length})`}</span>
                    </button>
                  )}
                </div>
              )}

              {/* Compact Display Legend Checkboxes */}
              <div className="flex flex-wrap items-center gap-1 bg-slate-50 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 rounded-lg px-1.5 py-0.5 text-xs">
                <label className="flex items-center gap-1 cursor-pointer px-1.5 py-0.5 rounded hover:bg-white dark:hover:bg-slate-700 transition-colors whitespace-nowrap" title="Show Catering Events where your bid has been accepted">
                  <input
                    type="checkbox"
                    checked={showCateringEvents}
                    onChange={(e) => setShowCateringEvents(e.target.checked)}
                    className="rounded text-purple-600 focus:ring-purple-500 h-3 w-3"
                  />
                  <span className="w-2 h-2 rounded-full bg-purple-600 inline-block shrink-0" />
                  <span className="font-semibold text-slate-700 dark:text-slate-200">Catering</span>
                </label>

                <label className="flex items-center gap-1 cursor-pointer px-1.5 py-0.5 rounded hover:bg-white dark:hover:bg-slate-700 transition-colors whitespace-nowrap" title="Toggle open Catering RFPs and Public Events to check for schedule conflicts and submit bids">
                  <input
                    type="checkbox"
                    checked={showOpenRfps}
                    onChange={(e) => setShowOpenRfps(e.target.checked)}
                    className="rounded text-sky-600 focus:ring-sky-500 h-3 w-3"
                  />
                  <span className="w-2 h-2 rounded-full bg-sky-500 inline-block shrink-0" />
                  <span className="font-semibold text-slate-700 dark:text-slate-200">Open RFPs</span>
                </label>

                <label className="flex items-center gap-1 cursor-pointer px-1.5 py-0.5 rounded hover:bg-white dark:hover:bg-slate-700 transition-colors whitespace-nowrap">
                  <input
                    type="checkbox"
                    checked={showLocationSchedules}
                    onChange={(e) => setShowLocationSchedules(e.target.checked)}
                    className="rounded text-emerald-600 focus:ring-emerald-500 h-3 w-3"
                  />
                  <span className="w-2 h-2 rounded-full bg-emerald-500 inline-block shrink-0" />
                  <span className="font-semibold text-slate-700 dark:text-slate-200">Shifts</span>
                </label>

                <label className="flex items-center gap-1 cursor-pointer px-1.5 py-0.5 rounded hover:bg-white dark:hover:bg-slate-700 transition-colors whitespace-nowrap">
                  <input
                    type="checkbox"
                    checked={showOpenSpots}
                    onChange={(e) => setShowOpenSpots(e.target.checked)}
                    className="rounded text-amber-500 focus:ring-amber-500 h-3 w-3"
                  />
                  <span className="w-2 h-2 rounded-full bg-amber-400 inline-block shrink-0" />
                  <span className="font-semibold text-slate-700 dark:text-slate-200">Open Spots</span>
                </label>
              </div>
            </div>
          </div>
        )}
      </div>

      {/* 2. CALENDAR OR CONDENSED SPOT MATRIX DISPLAY */}
      {viewMode === 'visual_picker' ? (
        <VisualSpotPicker
          locations={locations}
          schedules={schedules}
          trucks={trucks}
          activeTruckId={selectedTruckId && selectedTruckId !== 'ALL' ? selectedTruckId : (lastSingleTruckId || activeTruckId || trucks[0]?.id)}
          ownerId={ownerId}
          shiftSchedules={shiftSchedules}
          onBookingCreated={loadCalendarData}
        />
      ) : (
        /* CALENDAR MONTH GRID */
        <div className="bg-white border border-slate-200 rounded-2xl shadow-xs overflow-hidden">
          {/* Days of Week Header */}
          <div className="grid grid-cols-7 border-b border-slate-200 bg-slate-50 text-center font-bold text-xs text-slate-600 uppercase tracking-wider py-3">
            <div>Sun</div>
            <div>Mon</div>
            <div>Tue</div>
            <div>Wed</div>
            <div>Thu</div>
            <div>Fri</div>
            <div>Sat</div>
          </div>

        {/* Days Matrix Grid */}
        {loading ? (
          <div className="p-16 text-center text-slate-500 space-y-2">
            <div className="w-8 h-8 border-3 border-indigo-600 border-t-transparent rounded-full animate-spin mx-auto" />
            <p className="text-xs font-semibold">Loading operations calendar & spot availability...</p>
          </div>
        ) : (
          <div className="grid grid-cols-7 auto-rows-fr divide-x divide-y divide-slate-100 bg-slate-100">
            {calendarDaysMatrix.map((dayItem, idx) => {
              const eventsOnDay = cateringEventsByDate.get(dayItem.isoDate) || [];
              const openRfpsOnDay = openRfpsByDate.get(dayItem.isoDate) || [];
              const schedulesOnDay = schedulesByDate.get(dayItem.isoDate) || [];
              const spotsInfo = getAvailableSpotsForDate(dayItem.isoDate);

              const isSelected = selectedDateIso === dayItem.isoDate;
              const isPast = dayItem.isPast;
              const isOutsideDateRange = Boolean(
                dateRangeFilter?.startDate &&
                dateRangeFilter?.endDate &&
                (dayItem.isoDate < dateRangeFilter.startDate || dayItem.isoDate > dateRangeFilter.endDate)
              );
              const colIndex = idx % 7;
              const tooltipPosClass = colIndex <= 1
                ? 'absolute bottom-full left-0 mb-2 w-64 bg-slate-950 text-white p-3 rounded-xl shadow-2xl border border-purple-500/50 opacity-0 invisible group-hover/item:opacity-100 group-hover/item:visible transition-all duration-200 z-50 pointer-events-none text-left space-y-2'
                : colIndex >= 5
                ? 'absolute bottom-full right-0 left-auto mb-2 w-64 bg-slate-950 text-white p-3 rounded-xl shadow-2xl border border-purple-500/50 opacity-0 invisible group-hover/item:opacity-100 group-hover/item:visible transition-all duration-200 z-50 pointer-events-none text-left space-y-2'
                : 'absolute bottom-full left-1/2 -translate-x-1/2 mb-2 w-64 bg-slate-950 text-white p-3 rounded-xl shadow-2xl border border-purple-500/50 opacity-0 invisible group-hover/item:opacity-100 group-hover/item:visible transition-all duration-200 z-50 pointer-events-none text-left space-y-2';

              const schedTooltipPosClass = colIndex <= 1
                ? 'absolute bottom-full left-0 mb-2 w-64 bg-slate-950 text-white p-3 rounded-xl shadow-2xl border border-slate-700/80 opacity-0 invisible group-hover/item:opacity-100 group-hover/item:visible transition-all duration-200 z-50 pointer-events-none text-left space-y-2'
                : colIndex >= 5
                ? 'absolute bottom-full right-0 left-auto mb-2 w-64 bg-slate-950 text-white p-3 rounded-xl shadow-2xl border border-slate-700/80 opacity-0 invisible group-hover/item:opacity-100 group-hover/item:visible transition-all duration-200 z-50 pointer-events-none text-left space-y-2'
                : 'absolute bottom-full left-1/2 -translate-x-1/2 mb-2 w-64 bg-slate-950 text-white p-3 rounded-xl shadow-2xl border border-slate-700/80 opacity-0 invisible group-hover/item:opacity-100 group-hover/item:visible transition-all duration-200 z-50 pointer-events-none text-left space-y-2';

              return (
                <div
                  key={`${dayItem.isoDate}-${idx}`}
                  onClick={() => setSelectedDateIso(dayItem.isoDate)}
                  className={`relative min-h-[120px] p-2 transition-all duration-300 cursor-pointer flex flex-col justify-between group transform-gpu hover:-translate-y-0.5 hover:scale-[1.02] hover:shadow-xl hover:z-20 border border-transparent hover:border-amber-400 dark:hover:border-amber-500 rounded-xl ${
                    isOutsideDateRange
                      ? 'bg-slate-100/80 dark:bg-slate-900/50 text-slate-400 opacity-35 hover:opacity-65'
                      : isPast
                      ? 'bg-slate-100/70 dark:bg-slate-900/40 text-slate-400 opacity-60 hover:opacity-85'
                      : !dayItem.isCurrentMonth
                      ? 'bg-slate-50/60 dark:bg-slate-900/30 text-slate-400 opacity-60'
                      : dayItem.isToday
                      ? 'bg-amber-50/50 dark:bg-amber-950/40 ring-2 ring-amber-400/50 shadow-sm'
                      : isSelected
                      ? 'bg-indigo-50/60 dark:bg-indigo-950/50 ring-2 ring-indigo-500/50 shadow-md'
                      : 'bg-white dark:bg-slate-900/80 hover:bg-slate-50 dark:hover:bg-slate-800/90'
                  }`}
                >
                  {/* Top Glow Bar on Cell Hover */}
                  <div className="absolute top-0 left-2 right-2 h-0.5 bg-gradient-to-r from-amber-400 via-indigo-500 to-amber-400 opacity-0 group-hover:opacity-100 transition-opacity duration-300 rounded-full" />
                  {/* Top Bar: Day Number & Today Tag */}
                  <div className="flex items-center justify-between mb-1">
                    <span
                      className={`text-xs font-black rounded-full w-6 h-6 flex items-center justify-center ${
                        dayItem.isToday
                          ? 'bg-amber-500 text-slate-950 shadow-xs'
                          : isSelected
                          ? 'bg-indigo-600 text-white'
                          : isPast
                          ? 'text-slate-400'
                          : dayItem.isCurrentMonth
                          ? 'text-slate-800'
                          : 'text-slate-400'
                      }`}
                    >
                      {dayItem.dayNumber}
                    </span>

                    {/* Shift & Spot Availability Indicator */}
                    {showOpenSpots && !isPast && dayItem.isCurrentMonth && (
                      spotsInfo.hasAvailability ? (
                        <span 
                          className="text-[10px] font-black px-1.5 py-0.5 rounded-full bg-emerald-100 text-emerald-900 border border-emerald-300 flex items-center gap-1 group-hover:scale-105 transition-transform" 
                          title={`${spotsInfo.openSpotsCount} spot(s) created by location managers available to book`}
                        >
                          <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
                          <span>{spotsInfo.openSpotsCount} Open</span>
                        </span>
                      ) : spotsInfo.isAllBlocked ? (
                        <span 
                          className="text-[9px] font-bold px-1.5 py-0.5 rounded-full bg-rose-100 text-rose-800 border border-rose-300 flex items-center gap-0.5" 
                          title="Blocked by Location Manager (e.g. holiday or maintenance)"
                        >
                          <span>🚫 Blocked</span>
                        </span>
                      ) : spotsInfo.isFullyBooked ? (
                        <span 
                          className="text-[9px] font-bold px-1.5 py-0.5 rounded-full bg-slate-100 text-slate-700 border border-slate-300" 
                          title="All created spots on this date are fully booked"
                        >
                          <span>Full</span>
                        </span>
                      ) : (
                        <span 
                          className="text-[9px] font-medium text-slate-400 opacity-60" 
                          title="No shifts created by location manager for this date"
                        >
                          No shifts
                        </span>
                      )
                    )}
                  </div>

                  {/* Day Events & Schedules List */}
                  <div className="space-y-1 flex-1 overflow-visible my-1">
                    {/* Confirmed Catering Events */}
                    {showCateringEvents && eventsOnDay.map(({ request, bid }) => {
                      const trk = trucks.find(t => t.id === bid?.truckId) || trucks.find(t => t.id === selectedTruckId);
                      const trkName = trk?.name || 'Food Truck';
                      const locAddress = request.eventAddress || request.venueStreet || (request as any).locationAddress || (request as any).address || 'Address provided upon booking';
                      const venueName = request.venueCity ? `${request.venueCity} Venue` : ((request as any).eventLocation || 'Private Venue');
                      const durationStr = calculateDuration(request.serviceStartTime, request.serviceEndTime);
                      const startTime12 = formatTime12h(request.serviceStartTime || '11:00');
                      const endTime12 = formatTime12h(request.serviceEndTime || '14:00');

                      return (
                        <div
                          key={`cat-${request.id}`}
                          onClick={(e) => handleOpenCateringDetails(request, bid, e)}
                          title="Click to view full private catering event details"
                          className="group/item relative bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 border-l-4 border-l-purple-500 text-slate-900 dark:text-white p-1.5 rounded-lg text-[11px] font-bold leading-tight shadow-2xs flex items-center justify-between gap-1 cursor-pointer hover:border-purple-400"
                        >
                          <div className="flex items-center gap-1.5 truncate">
                            <Award className="h-3 w-3 text-purple-500 shrink-0" />
                            <span className="truncate">{request.eventTitle || request.eventType || 'Catering'}</span>
                          </div>
                          <span className="text-[9px] font-black text-purple-600 dark:text-purple-400 border border-purple-200 dark:border-purple-800/60 px-1 rounded shrink-0">
                            Catering
                          </span>

                          {/* RICH HOVER TOOLTIP */}
                          <div className={tooltipPosClass}>
                            <div className="flex items-center justify-between border-b border-slate-800 pb-1.5">
                              <div className="font-extrabold text-xs text-purple-300 flex items-center gap-1.5 truncate">
                                <Award className="h-3.5 w-3.5 text-purple-400 shrink-0" />
                                <span className="truncate">{request.eventTitle || request.eventType || 'Catering Event'}</span>
                              </div>
                              <span className="text-[9px] font-black px-1.5 py-0.5 rounded uppercase bg-purple-500/20 text-purple-300 border border-purple-500/40 shrink-0">
                                Catering
                              </span>
                            </div>

                            <div className="space-y-1.5 text-[11px] text-slate-300">
                              <div className="flex items-start gap-1.5">
                                <TruckIcon className="h-3.5 w-3.5 text-amber-400 shrink-0 mt-0.5" />
                                <div>
                                  <p className="font-bold text-slate-100">{trkName}</p>
                                  <p className="text-[10px] text-slate-400">Assigned Food Truck</p>
                                </div>
                              </div>

                              <div className="flex items-start gap-1.5">
                                <MapPin className="h-3.5 w-3.5 text-indigo-400 shrink-0 mt-0.5" />
                                <div>
                                  <p className="font-bold text-slate-100">{venueName}</p>
                                  <p className="text-[10px] text-slate-400 leading-tight">{locAddress}</p>
                                </div>
                              </div>

                              <div className="flex items-center gap-1.5 text-slate-300">
                                <Clock className="h-3.5 w-3.5 text-amber-400 shrink-0" />
                                <span>
                                  <strong>{startTime12} – {endTime12}</strong>
                                  <span className="ml-1 text-amber-300 font-medium">({durationStr})</span>
                                </span>
                              </div>

                              <div className="grid grid-cols-2 gap-1 pt-1 text-[10px] bg-slate-900 p-1.5 rounded border border-slate-800">
                                <div>👥 Headcount: <strong className="text-white">{request.headcount || 0} Guests</strong></div>
                                <div>💵 Budget: <strong className="text-emerald-400">${request.budgetAmount || 0}</strong></div>
                              </div>
                            </div>
                          </div>
                        </div>
                      );
                    })}

                    {/* Open Catering RFPs & Public Events (Available Opportunities Overlay) */}
                    {showOpenRfps && openRfpsOnDay.map(({ request, bid, bidStatus, isPublicEvent, hasConflict, conflictSummary }) => {
                      const locAddress = request.eventAddress || request.venueStreet || (request as any).locationAddress || 'Bellevue, WA';
                      const durationStr = calculateDuration(request.serviceStartTime, request.serviceEndTime);
                      const startTime12 = formatTime12h(request.serviceStartTime || '11:00');
                      const endTime12 = formatTime12h(request.serviceEndTime || '14:00');

                      return (
                        <div
                          key={`rfp-${request.id}`}
                          onClick={(e) => handleOpenCateringDetails(request, bid, e)}
                          title="Click to open RFP details and build/edit bid proposal"
                          className={`group/item relative bg-sky-50/90 dark:bg-sky-950/50 border border-dashed ${
                            hasConflict
                              ? 'border-rose-400 dark:border-rose-500 border-l-4 border-l-rose-500'
                              : 'border-sky-300 dark:border-sky-700 border-l-4 border-l-sky-500'
                          } text-slate-900 dark:text-white p-1.5 rounded-lg text-[11px] font-bold leading-tight shadow-2xs flex items-center justify-between gap-1 cursor-pointer hover:bg-sky-100/80 dark:hover:bg-sky-900/60 transition-colors`}
                        >
                          <div className="flex items-center gap-1.5 truncate">
                            {hasConflict ? (
                              <AlertTriangle className="h-3 w-3 text-rose-500 shrink-0" />
                            ) : (
                              <UtensilsCrossed className="h-3 w-3 text-sky-600 dark:text-sky-400 shrink-0" />
                            )}
                            <span className="truncate">{request.eventTitle || request.eventType || 'Open RFP'}</span>
                          </div>
                          <span className={`text-[9px] font-black px-1 rounded shrink-0 border ${
                            hasConflict
                              ? 'bg-rose-100 text-rose-800 border-rose-300'
                              : bidStatus === 'SUBMITTED'
                              ? 'bg-emerald-100 text-emerald-800 border-emerald-300'
                              : bidStatus === 'DRAFT'
                              ? 'bg-amber-100 text-amber-800 border-amber-300'
                              : 'bg-sky-100 text-sky-800 border-sky-300'
                          }`}>
                            {hasConflict
                              ? '⚠️ Conflict'
                              : bidStatus === 'SUBMITTED'
                              ? 'Bid Sent'
                              : bidStatus === 'DRAFT'
                              ? 'Draft'
                              : isPublicEvent
                              ? 'Public Event'
                              : 'Open RFP'}
                          </span>

                          {/* RICH HOVER TOOLTIP */}
                          <div className={schedTooltipPosClass}>
                            <div className="flex items-center justify-between border-b border-slate-800 pb-1.5">
                              <div className="font-extrabold text-xs text-sky-300 flex items-center gap-1.5 truncate">
                                <UtensilsCrossed className="h-3.5 w-3.5 text-sky-400 shrink-0" />
                                <span className="truncate">{request.eventTitle || request.eventType || 'Open Opportunity'}</span>
                              </div>
                              <span className="text-[9px] font-black px-1.5 py-0.5 rounded uppercase bg-sky-500/20 text-sky-300 border border-sky-500/40 shrink-0">
                                {isPublicEvent ? 'Public Event' : 'Open RFP'}
                              </span>
                            </div>

                            <div className="space-y-1.5 text-[11px] text-slate-300">
                              {hasConflict && (
                                <div className="p-1.5 rounded bg-rose-950/90 border border-rose-500/60 text-rose-200 text-[10px] font-bold flex items-start gap-1.5">
                                  <AlertTriangle className="h-3.5 w-3.5 text-rose-400 shrink-0 mt-0.5" />
                                  <span>{conflictSummary || 'Time conflict with an existing shift on this date'}</span>
                                </div>
                              )}

                              <div className="flex items-start gap-1.5">
                                <MapPin className="h-3.5 w-3.5 text-sky-400 shrink-0 mt-0.5" />
                                <div>
                                  <p className="font-bold text-slate-100">{request.clientName || 'Event Host'}</p>
                                  <p className="text-[10px] text-slate-400 leading-tight">{locAddress}</p>
                                </div>
                              </div>

                              <div className="flex items-center gap-1.5 text-slate-300">
                                <Clock className="h-3.5 w-3.5 text-amber-400 shrink-0" />
                                <span>
                                  <strong>{startTime12} – {endTime12}</strong>
                                  <span className="ml-1 text-amber-300 font-medium">({durationStr})</span>
                                </span>
                              </div>

                              <div className="grid grid-cols-2 gap-1 pt-1 text-[10px] bg-slate-900 p-1.5 rounded border border-slate-800 tabular-nums">
                                <div>👥 Guests: <strong className="text-white">{request.headcount || 0}</strong></div>
                                <div>💵 Budget: <strong className="text-emerald-400">${request.budgetAmount || 0}</strong></div>
                              </div>

                              <div className="pt-1 text-[10px] font-bold text-sky-300 flex items-center justify-between">
                                <span>Status: {bidStatus === 'SUBMITTED' ? 'Proposal Submitted' : bidStatus === 'DRAFT' ? 'Draft Saved' : 'Open for Bids'}</span>
                                <span>Click to Bid &rarr;</span>
                              </div>
                            </div>
                          </div>
                        </div>
                      );
                    })}

                    {/* Location Street Schedules */}
                    {showLocationSchedules && schedulesOnDay.map(s => {
                      const loc = locations.find(l => l.id === s.locationId);
                      const trk = trucks.find(t => t.id === s.truckId);
                      const trkName = trk?.name || 'Food Truck';
                      const locAddress = loc?.address || 'Bellevue Regional Hub';
                      const isPending = s.status === 'pending_approval' || s.status === 'pending';
                      const isRejected = s.status === 'rejected';
                      const durationStr = calculateDuration(s.startTime, s.endTime);
                      const startTime12 = formatTime12h(s.startTime);
                      const endTime12 = formatTime12h(s.endTime);

                      return (
                        <div
                          key={`sched-${s.id}`}
                          onClick={(e) => handleOpenBookingDetails(s, e)}
                          title="Click to view full booking details, notes & contact info"
                          className={`group/item relative p-1.5 rounded-lg text-[11px] font-bold leading-tight shadow-2xs flex items-center justify-between gap-1 cursor-pointer transition-all hover:scale-[1.02] bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-900 dark:text-white ${
                            isPending
                              ? 'border-l-4 border-l-amber-500'
                              : isRejected
                              ? 'border-l-4 border-l-rose-500'
                              : 'border-l-4 border-l-emerald-500'
                          }`}
                        >
                          <div 
                            className="flex items-center gap-1.5 truncate"
                          >
                            <MapPin className={`h-3 w-3 shrink-0 ${isPending ? 'text-amber-500' : isRejected ? 'text-rose-500' : 'text-emerald-500'}`} />
                            <span className="truncate">{s.eventName || loc?.name || 'Bellevue Hub'}</span>
                          </div>
                          
                          {isPending ? (
                            <span className="text-[9px] text-amber-600 dark:text-amber-400 border border-amber-300 dark:border-amber-700/60 px-1 rounded font-black shrink-0">
                              ⏳ Pending
                            </span>
                          ) : isRejected ? (
                            <span className="text-[9px] text-rose-600 dark:text-rose-400 border border-rose-300 dark:border-rose-700/60 px-1 rounded font-black shrink-0">
                              Declined
                            </span>
                          ) : s.spotNumber ? (
                            <span className="text-[9px] text-emerald-600 dark:text-emerald-400 border border-emerald-300 dark:border-emerald-700/60 px-1 rounded font-black shrink-0">
                              #{s.spotNumber}
                            </span>
                          ) : null}

                          {/* RICH HOVER TOOLTIP */}
                          <div className={schedTooltipPosClass}>
                            <div className="flex items-center justify-between border-b border-slate-800 pb-1.5">
                              <div className="font-extrabold text-xs text-amber-300 flex items-center gap-1.5 truncate">
                                <TruckIcon className="h-3.5 w-3.5 text-amber-400 shrink-0" />
                                <span className="truncate">{trkName}</span>
                              </div>
                              <span className={`text-[9px] font-black px-1.5 py-0.5 rounded uppercase shrink-0 ${
                                isPending ? 'bg-amber-500/20 text-amber-300 border border-amber-500/40' :
                                isRejected ? 'bg-rose-500/20 text-rose-300 border border-rose-500/40' :
                                'bg-emerald-500/20 text-emerald-300 border border-emerald-500/40'
                              }`}>
                                {isPending ? '⏳ Pending' : isRejected ? 'Declined' : 'Confirmed'}
                              </span>
                            </div>

                            <div className="space-y-1.5 text-[11px] text-slate-300">
                              <div className="flex items-start gap-1.5">
                                <MapPin className="h-3.5 w-3.5 text-indigo-400 shrink-0 mt-0.5" />
                                <div>
                                  <p className="font-bold text-slate-100">{loc?.name || 'Location Hub'}</p>
                                  <p className="text-[10px] text-slate-400 leading-tight">{locAddress}</p>
                                </div>
                              </div>

                              <div className="flex items-center gap-1.5 text-slate-300">
                                <Clock className="h-3.5 w-3.5 text-amber-400 shrink-0" />
                                <span>
                                  <strong>{startTime12} – {endTime12}</strong>
                                  <span className="ml-1 text-amber-300 font-medium">({durationStr})</span>
                                </span>
                              </div>

                              {s.spotNumber && (
                                <div className="flex items-center gap-1.5 pt-0.5 text-slate-400 text-[10px]">
                                  <Sparkles className="h-3 w-3 text-emerald-400 shrink-0" />
                                  <span>Assigned Parking Bay: <strong className="text-white">Spot #{s.spotNumber}</strong></span>
                                </div>
                              )}

                              {s.notes && (
                                <p className="text-[10px] text-slate-400 italic pt-1 border-t border-slate-800">
                                  "{s.notes}"
                                </p>
                              )}
                            </div>
                          </div>
                        </div>
                      );
                    })}
                  </div>

                  {/* Bottom Bar: Action to Book Spot */}
                  <div className="pt-1 border-t border-slate-100/60 flex items-center justify-between text-[10px] text-slate-400">
                    {!isPast ? (
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          handleOpenBookingModal(dayItem.isoDate);
                        }}
                        className="text-indigo-600 hover:text-indigo-800 font-bold hover:underline flex items-center gap-0.5 opacity-0 group-hover:opacity-100 transition-opacity"
                      >
                        <Plus className="h-3 w-3" />
                        <span>Book Spot</span>
                      </button>
                    ) : (
                      <span className="text-[10px] font-semibold text-slate-400 italic">
                        Past Date
                      </span>
                    )}
                    {(eventsOnDay.length > 0 || schedulesOnDay.length > 0 || (showOpenRfps && openRfpsOnDay.length > 0)) && (
                      <span className="font-semibold text-slate-500 tabular-nums">
                        {eventsOnDay.length + schedulesOnDay.length} Booked{showOpenRfps && openRfpsOnDay.length > 0 ? ` • ${openRfpsOnDay.length} RFP` : ''}
                      </span>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
      )}

      {/* 3. SELECTED DAY INSPECTOR & SPOT BOOKING DRAWER */}
      {selectedDateIso && (
        <div className="bg-slate-900 text-white border border-slate-800 rounded-2xl p-5 sm:p-6 shadow-xl space-y-5">
          <div className="flex items-center justify-between border-b border-slate-800 pb-4">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-amber-500/20 text-amber-400 border border-amber-500/30 flex items-center justify-center font-black">
                <CalendarDays className="h-5 w-5" />
              </div>
              <div>
                <span className="text-xs font-bold text-amber-400 uppercase tracking-wider">
                  Operational Details for
                </span>
                <h3 className="text-xl font-extrabold text-white">
                  {new Date(`${selectedDateIso}T00:00:00`).toLocaleDateString('en-US', {
                    weekday: 'long',
                    month: 'long',
                    day: 'numeric',
                    year: 'numeric'
                  })}
                </h3>
              </div>
            </div>

            <div className="flex items-center gap-2">
              {selectedDateIso < getLocalIsoDate() ? (
                <span className="px-3.5 py-2 bg-slate-800 text-slate-400 font-bold text-xs rounded-xl border border-slate-700 flex items-center gap-1.5 cursor-not-allowed">
                  <CalendarX2 className="h-3.5 w-3.5 text-slate-400" />
                  <span>Past Date (Booking Closed)</span>
                </span>
              ) : (
                <button
                  onClick={() => handleOpenBookingModal(selectedDateIso)}
                  className="px-3.5 py-2 bg-amber-500 hover:bg-amber-600 text-slate-950 font-black text-xs rounded-xl transition-colors flex items-center gap-1.5 shadow-sm"
                >
                  <Plus className="h-3.5 w-3.5" />
                  <span>Book Parking Spot</span>
                </button>
              )}

              <button
                onClick={() => setSelectedDateIso(null)}
                className="p-2 text-slate-400 hover:text-white rounded-lg hover:bg-slate-800 transition-colors"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            
            {/* COLUMN 1: Confirmed Catering & Open RFPs on this Day */}
            <div className="bg-slate-800/60 border border-slate-700/80 rounded-xl p-4 space-y-4">
              <div className="space-y-3">
                <div className="flex items-center justify-between border-b border-slate-700 pb-2">
                  <span className="text-xs font-bold uppercase tracking-wider text-purple-400 flex items-center gap-1.5">
                    <Award className="h-4 w-4" />
                    Awarded Catering ({selectedDateEvents.length})
                  </span>
                </div>

                {selectedDateEvents.length === 0 ? (
                  <p className="text-xs text-slate-400 italic py-2 text-center">
                    No awarded catering events scheduled for this date.
                  </p>
                ) : (
                  <div className="space-y-2.5">
                    {selectedDateEvents.map(({ request, bid }) => (
                      <div 
                        key={request.id} 
                        onClick={(e) => handleOpenCateringDetails(request, bid, e)}
                        title="Click to view full private catering event details"
                        className="bg-slate-900 border border-purple-500/30 rounded-lg p-3 space-y-2 cursor-pointer hover:border-purple-400 transition-colors"
                      >
                        <div className="flex items-center justify-between">
                          <span className="text-xs font-black text-purple-300">
                            {request.eventTitle || request.eventType}
                          </span>
                          <span className="text-[10px] font-bold px-2 py-0.5 rounded bg-purple-500/20 text-purple-300 border border-purple-500/30">
                            Awarded
                          </span>
                        </div>
                        
                        <p className="text-xs text-slate-300 font-medium">
                          Client: <strong>{request.clientName}</strong> ({request.clientEmail})
                        </p>

                        <div className="grid grid-cols-2 gap-2 text-[11px] text-slate-400 bg-slate-950/60 p-2 rounded tabular-nums">
                          <div>👥 Headcount: <strong className="text-slate-200">{request.headcount} Guests</strong></div>
                          <div>💵 Target Budget: <strong className="text-emerald-400">${request.budgetAmount?.toLocaleString() || 0}</strong></div>
                          <div className="col-span-2">⏱️ Service Hours: <strong className="text-amber-300">{formatTime12h(request.serviceStartTime || '11:00')} – {formatTime12h(request.serviceEndTime || '14:00')}</strong> <span className="text-amber-300/80 font-medium">({calculateDuration(request.serviceStartTime, request.serviceEndTime)})</span></div>
                          <div className="col-span-2 truncate">📍 Address: <span className="text-slate-300">{request.eventAddress || request.venueStreet || (request as any).locationAddress || 'Provided upon booking'}</span></div>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Open RFPs & Public Events on Selected Day */}
              <div className="space-y-3 pt-2 border-t border-slate-700/80">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold uppercase tracking-wider text-sky-400 flex items-center gap-1.5">
                    <UtensilsCrossed className="h-3.5 w-3.5" />
                    Open RFPs &amp; Public Events ({selectedDateOpenRfps.length})
                  </span>
                </div>

                {selectedDateOpenRfps.length === 0 ? (
                  <p className="text-xs text-slate-400 italic py-2 text-center">
                    No open catering RFPs or public events on this date.
                  </p>
                ) : (
                  <div className="space-y-2.5">
                    {selectedDateOpenRfps.map(({ request, bid, bidStatus, isPublicEvent, hasConflict, conflictSummary }) => (
                      <div
                        key={`drawer-rfp-${request.id}`}
                        onClick={(e) => handleOpenCateringDetails(request, bid, e)}
                        className={`bg-slate-900 border rounded-lg p-3 space-y-2 cursor-pointer transition-colors ${
                          hasConflict
                            ? 'border-rose-500/50 hover:border-rose-400'
                            : 'border-sky-500/40 hover:border-sky-400'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-xs font-black text-sky-300 truncate">
                            {request.eventTitle || request.eventType}
                          </span>
                          <span className={`text-[10px] font-bold px-2 py-0.5 rounded shrink-0 ${
                            bidStatus === 'SUBMITTED'
                              ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/30'
                              : bidStatus === 'DRAFT'
                              ? 'bg-amber-500/20 text-amber-300 border border-amber-500/30'
                              : 'bg-sky-500/20 text-sky-300 border border-sky-500/30'
                          }`}>
                            {bidStatus === 'SUBMITTED' ? 'Bid Submitted' : bidStatus === 'DRAFT' ? 'Draft Saved' : isPublicEvent ? 'Public Event' : 'Open RFP'}
                          </span>
                        </div>

                        {hasConflict && (
                          <div className="p-2 rounded bg-rose-950/80 border border-rose-500/40 text-rose-200 text-[11px] font-semibold flex items-center gap-1.5">
                            <AlertTriangle className="h-3.5 w-3.5 text-rose-400 shrink-0" />
                            <span>{conflictSummary || 'Conflicts with a booked shift on this date'}</span>
                          </div>
                        )}

                        <div className="grid grid-cols-2 gap-2 text-[11px] text-slate-400 bg-slate-950/60 p-2 rounded tabular-nums">
                          <div>👥 Guests: <strong className="text-slate-200">{request.headcount}</strong></div>
                          <div>💵 Budget: <strong className="text-emerald-400">${request.budgetAmount?.toLocaleString() || 0}</strong></div>
                          <div className="col-span-2">⏱️ Hours: <strong className="text-amber-300">{formatTime12h(request.serviceStartTime || '11:00')} – {formatTime12h(request.serviceEndTime || '14:00')}</strong></div>
                        </div>

                        <div className="flex items-center justify-between pt-1">
                          <span className="text-[11px] text-slate-400 truncate">Host: {request.clientName}</span>
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              if (onOpenRfpInBiddingPortal) {
                                onOpenRfpInBiddingPortal(request.id);
                              } else {
                                handleOpenCateringDetails(request, bid, e);
                              }
                            }}
                            className="px-2.5 py-1 bg-sky-500 hover:bg-sky-400 text-slate-950 font-black text-[11px] rounded-lg transition-colors flex items-center gap-1 shrink-0"
                          >
                            <span>{bidStatus === 'SUBMITTED' ? 'Edit Bid' : bidStatus === 'DRAFT' ? 'Resume Bid' : 'Bid on Event'}</span>
                            <ArrowRight className="h-3 w-3" />
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>

            {/* COLUMN 2: My Booked Street Shifts on this Day */}
            <div className="bg-slate-800/60 border border-slate-700/80 rounded-xl p-4 space-y-3">
              <div className="flex items-center justify-between border-b border-slate-700 pb-2">
                <span className="text-xs font-bold uppercase tracking-wider text-emerald-400 flex items-center gap-1.5">
                  <MapPin className="h-4 w-4" />
                  Booked Street Shifts ({selectedDateSchedules.length})
                </span>
              </div>

              {selectedDateSchedules.length === 0 ? (
                <p className="text-xs text-slate-400 italic py-4 text-center">
                  No street location shifts booked for this date yet.
                </p>
              ) : (
                <div className="space-y-2.5">
                  {selectedDateSchedules.map(s => {
                    const loc = locations.find(l => l.id === s.locationId);
                    const trk = trucks.find(t => t.id === s.truckId);
                    const isPending = s.status === 'pending_approval' || s.status === 'pending';
                    const isRejected = s.status === 'rejected';

                    return (
                      <div key={s.id} className="bg-slate-900 border border-slate-700 rounded-lg p-3 space-y-2">
                        <div className="flex items-center justify-between">
                          <button
                            type="button"
                            onClick={(e) => handleOpenBookingDetails(s, e)}
                            className="text-xs font-black text-indigo-300 hover:text-indigo-200 hover:underline flex items-center gap-1.5 text-left"
                            title="View Complete Event Details, Notes & Contacts"
                          >
                            <Building2 className="h-3.5 w-3.5 text-indigo-400 shrink-0" />
                            <span>{s.eventName || loc?.name || 'Bellevue Hub'}</span>
                            <Info className="h-3 w-3 text-slate-400" />
                          </button>
                          <div className="flex items-center gap-1">
                            <button
                              type="button"
                              onClick={(e) => handleOpenBookingDetails(s, e)}
                              className="px-2 py-0.5 text-[10px] font-bold bg-indigo-500/20 text-indigo-300 hover:bg-indigo-500/30 rounded border border-indigo-500/30 transition-colors"
                            >
                              Details & Notes
                            </button>
                            {deletingScheduleId === s.id ? (
                              <div className="flex items-center gap-1 bg-rose-950/90 border border-rose-600/70 p-0.5 rounded">
                                <button
                                  type="button"
                                  onClick={() => handleDeleteSchedule(s.id)}
                                  className="text-[10px] font-extrabold text-rose-100 bg-rose-600 hover:bg-rose-700 px-1.5 py-0.5 rounded transition-colors"
                                  title="Confirm Delete"
                                >
                                  Delete?
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setDeletingScheduleId(null)}
                                  className="text-[10px] text-slate-300 hover:text-white px-1 py-0.5 rounded"
                                >
                                  ✕
                                </button>
                              </div>
                            ) : (
                              <button
                                type="button"
                                onClick={() => setDeletingScheduleId(s.id)}
                                className="text-rose-400 hover:text-rose-300 p-1 hover:bg-rose-500/20 rounded transition-colors shrink-0"
                                title="Cancel Shift"
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                              </button>
                            )}
                          </div>
                        </div>

                        <div className="text-xs text-slate-300 space-y-1">
                          <p className="flex items-center gap-1.5">
                            <TruckIcon className="h-3.5 w-3.5 text-amber-400 shrink-0" />
                            <span>Truck: <strong className="text-white">{trk?.name || 'Food Truck'}</strong></span>
                          </p>
                          {loc?.address && (
                            <p className="flex items-center gap-1.5 text-slate-400 text-[11px]">
                              <MapPin className="h-3.5 w-3.5 text-indigo-400 shrink-0" />
                              <span className="truncate">{loc.address}</span>
                            </p>
                          )}
                          <p className="flex items-center gap-1.5">
                            <Clock className="h-3.5 w-3.5 text-amber-400 shrink-0" />
                            <span>Hours: <strong className="text-amber-300">{formatTime12h(s.startTime)} – {formatTime12h(s.endTime)}</strong> <span className="text-amber-300/80 font-medium text-[11px]">({calculateDuration(s.startTime, s.endTime)})</span></span>
                          </p>
                          <div className="flex items-center justify-between pt-1">
                            {s.spotNumber && (
                              <span className="bg-slate-800 text-slate-200 font-bold px-1.5 py-0.5 rounded text-[10px]">
                                Spot #{s.spotNumber}
                              </span>
                            )}
                            {isPending ? (
                              <span className="bg-amber-500/20 text-amber-300 border border-amber-500/40 font-bold px-2 py-0.5 rounded text-[10px] flex items-center gap-1">
                                ⏳ Pending Approval
                              </span>
                            ) : isRejected ? (
                              <span className="bg-rose-500/20 text-rose-300 border border-rose-500/40 font-bold px-2 py-0.5 rounded text-[10px] flex items-center gap-1">
                                ❌ Declined
                              </span>
                            ) : (
                              <span className="bg-emerald-500/20 text-emerald-300 border border-emerald-500/40 font-bold px-2 py-0.5 rounded text-[10px] flex items-center gap-1">
                                ✅ Confirmed
                              </span>
                            )}
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            {/* COLUMN 3: Bellevue Location Hub Availability */}
            <div className="bg-slate-800/60 border border-slate-700/80 rounded-xl p-4 space-y-3">
              <div className="flex items-center justify-between border-b border-slate-700 pb-2">
                <span className="text-xs font-bold uppercase tracking-wider text-amber-400 flex items-center gap-1.5">
                  <Sparkles className="h-4 w-4" />
                  Available Parking Hubs
                </span>
                <span className="text-[10px] font-bold px-2 py-0.5 rounded bg-amber-500/20 text-amber-300">
                  {selectedDateSpots?.openSpotsCount || 0} Total Spots Free
                </span>
              </div>

              <div className="space-y-2 max-h-[220px] overflow-y-auto pr-1 scrollbar-thin scrollbar-thumb-slate-700">
                {locations.map(loc => {
                  const locCreatedShifts = (selectedDateSpots?.dateShifts || []).filter(s => s.locationId === loc.id);
                  const totalCreated = locCreatedShifts.length;
                  const activeShifts = locCreatedShifts.filter(s => s.isAvailable && s.status === 'available');
                  const blockedShifts = locCreatedShifts.filter(s => !s.isAvailable || s.status === 'blocked');
                  
                  const openShifts = activeShifts.filter(s => {
                    const isOccupied = schedules.some(b => 
                      b.date === selectedDateIso &&
                      b.locationId === loc.id &&
                      Number(b.spotNumber) === Number(s.stallNumber) &&
                      b.status !== 'rejected' &&
                      b.status !== 'cancelled'
                    );
                    return !isOccupied;
                  });

                  const free = openShifts.length;
                  const hasShifts = totalCreated > 0;
                  const isBlocked = hasShifts && blockedShifts.length === totalCreated;
                  const isClosed = loc.status === 'closed';

                  return (
                    <div
                      key={loc.id}
                      className={`p-2.5 rounded-lg border flex items-center justify-between gap-2 text-xs transition-colors ${
                        free > 0 && !isClosed && !isBlocked
                          ? 'bg-slate-900 border-slate-700 hover:border-amber-500/50'
                          : 'bg-slate-950 border-slate-800 opacity-60'
                      }`}
                    >
                      <div className="flex-1 min-w-0">
                        <button
                          type="button"
                          onClick={(e) => handleOpenLocationDetails(loc, e)}
                          className="font-bold text-white hover:text-amber-400 hover:underline truncate max-w-[170px] flex items-center gap-1 text-left"
                          title="Click for Location Specs & Details"
                        >
                          <span className="truncate">{loc.name}</span>
                          <Info className="h-3 w-3 text-amber-400/80 shrink-0" />
                        </button>
                        <p className="text-[10px] text-slate-400">
                          {isClosed ? (
                            '🚫 Hub Closed'
                          ) : !hasShifts ? (
                            'No shifts created by manager'
                          ) : isBlocked ? (
                            '🚫 Blocked by Manager'
                          ) : free > 0 ? (
                            `${free} of ${totalCreated} spot(s) open`
                          ) : (
                            'Fully booked'
                          )}
                        </p>
                      </div>

                      <div className="flex items-center gap-1.5 shrink-0">
                        <button
                          type="button"
                          onClick={(e) => handleOpenLocationDetails(loc, e)}
                          className="p-1 text-slate-400 hover:text-amber-300 hover:bg-slate-800 rounded transition-colors"
                          title="View Location Specs"
                        >
                          <Info className="h-4 w-4" />
                        </button>

                        {selectedDateIso < getLocalIsoDate() ? (
                          <span className="text-[10px] text-slate-500 font-semibold px-2 py-0.5 bg-slate-800/80 rounded border border-slate-700/80 shrink-0 cursor-not-allowed">
                            Past Date
                          </span>
                        ) : isClosed ? (
                          <span className="text-[10px] text-rose-400 font-semibold px-2 py-0.5 bg-rose-500/10 rounded border border-rose-500/20 shrink-0">
                            Closed
                          </span>
                        ) : !hasShifts ? (
                          <span className="text-[10px] text-slate-500 font-semibold px-2 py-0.5 bg-slate-800/80 rounded border border-slate-700/80 shrink-0" title="Location manager has not created shifts for this date">
                            No shifts
                          </span>
                        ) : isBlocked ? (
                          <span className="text-[10px] text-rose-400 font-semibold px-2 py-0.5 bg-rose-500/10 rounded border border-rose-500/20 shrink-0">
                            Blocked
                          </span>
                        ) : free > 0 ? (
                          <button
                            onClick={() => {
                              setBookingLocationId(loc.id);
                              setIsBookingModalOpen(true);
                            }}
                            className="px-2.5 py-1 bg-amber-500 hover:bg-amber-400 text-slate-950 font-black text-[11px] rounded transition-colors shrink-0"
                          >
                            Book Spot
                          </button>
                        ) : (
                          <span className="text-[10px] text-slate-400 font-semibold px-2 py-0.5 bg-slate-800 rounded border border-slate-700 shrink-0">
                            Full
                          </span>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

          </div>
        </div>
      )}

      {/* 4. MODAL: SPOT BOOKING FORM */}
      {isBookingModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-950/80 backdrop-blur-sm flex items-center justify-center p-4 overflow-y-auto">
          <div className="bg-white border border-slate-200 rounded-2xl max-w-lg w-full p-6 shadow-2xl space-y-5 animate-in fade-in duration-200">
            
            {/* Modal Header */}
            <div className="flex items-center justify-between border-b border-slate-100 pb-4">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-indigo-100 text-indigo-700 border border-indigo-200 flex items-center justify-center font-bold">
                  <MapPin className="h-5 w-5" />
                </div>
                <div>
                  <h3 className="text-lg font-extrabold text-slate-900">
                    Reserve Bellevue Parking Spot
                  </h3>
                  <p className="text-xs text-slate-500 font-medium">
                    Date: <strong className="text-slate-800">{selectedDateIso || 'Selected Date'}</strong>
                  </p>
                </div>
              </div>

              <button
                onClick={() => setIsBookingModalOpen(false)}
                className="p-1.5 text-slate-400 hover:text-slate-600 rounded-lg hover:bg-slate-100 transition-colors"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {/* Success / Error Messages */}
            {bookingSuccessMessage && (
              <div className="p-3.5 bg-emerald-50 border border-emerald-200 rounded-xl text-xs font-bold text-emerald-800 flex items-center gap-2">
                <CheckCircle2 className="h-4 w-4 text-emerald-600 shrink-0" />
                <span>{bookingSuccessMessage}</span>
              </div>
            )}

            {bookingError && (
              <div className="p-3.5 bg-rose-50 border border-rose-200 rounded-xl text-xs font-bold text-rose-800 flex items-center gap-2">
                <AlertCircle className="h-4 w-4 text-rose-600 shrink-0" />
                <span>{bookingError}</span>
              </div>
            )}

            {/* Form */}
            <form onSubmit={handleCreateSchedule} className="space-y-4">
              
              {/* Date Input */}
              <div>
                <SleekDatePicker
                  label="Operating Date"
                  value={selectedDateIso || ''}
                  onChange={(val) => setSelectedDateIso(val)}
                  minDate={getLocalIsoDate()}
                  required
                  darkTheme={false}
                />
                {selectedDateIso && selectedDateIso < getLocalIsoDate() && (
                  <p className="text-[11px] text-rose-600 font-bold mt-1 flex items-center gap-1">
                    <AlertCircle className="h-3 w-3" />
                    Past dates cannot be booked. Please choose today ({getLocalIsoDate()}) or a future date.
                  </p>
                )}
              </div>

              {/* Food Truck Selector */}
              <div>
                <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1">
                  Select Food Truck
                </label>
                <select
                  required
                  value={bookingTruckId}
                  onChange={(e) => setBookingTruckId(e.target.value)}
                  className="w-full px-3 py-2 border border-slate-300 rounded-xl text-xs font-semibold text-slate-800 focus:ring-2 focus:ring-indigo-500 focus:outline-none"
                >
                  {trucks.map(t => (
                    <option key={t.id} value={t.id}>{t.name} ({t.cuisine || 'Gourmet Food Truck'})</option>
                  ))}
                </select>
              </div>

              {/* Bellevue Location Hub Selector */}
              <div>
                <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1">
                  Regional Food Truck Hub Location
                </label>
                <select
                  required
                  value={bookingLocationId}
                  onChange={(e) => {
                    const newLocId = e.target.value;
                    setBookingLocationId(newLocId);
                    const matchingShifts = shiftSchedules.filter(s => s.locationId === newLocId && s.date === selectedDateIso);
                    if (matchingShifts.length > 0) {
                      setBookingStartTime(matchingShifts[0].startTime);
                      setBookingEndTime(matchingShifts[0].endTime);
                      setBookingSpotNumber(Number(matchingShifts[0].stallNumber) || 1);
                    }
                  }}
                  className="w-full px-3 py-2 border border-slate-300 rounded-xl text-xs font-semibold text-slate-800 focus:ring-2 focus:ring-indigo-500 focus:outline-none"
                >
                  {locations.map(loc => {
                    const isClosed = loc.status === 'closed';
                    const isGhostLoc = Boolean(loc.isGhost);
                    const locShifts = shiftSchedules.filter(s => s.locationId === loc.id && s.date === selectedDateIso && s.notes !== 'Auto-opened spot shift');
                    const totalCreated = locShifts.length;
                    const openCount = locShifts.filter(s => {
                      if (!s.isAvailable || s.status === 'blocked') return false;
                      return !schedules.some(b => 
                        b.date === selectedDateIso &&
                        b.locationId === loc.id &&
                        Number(b.spotNumber) === Number(s.stallNumber) &&
                        b.status !== 'rejected' &&
                        b.status !== 'cancelled'
                      );
                    }).length;

                    return (
                      <option key={loc.id} value={loc.id} disabled={isClosed || (isGhostLoc && !isSuperAdmin) || (!isGhostLoc && !isSuperAdmin && totalCreated === 0)}>
                        {loc.name} {isClosed ? '🚫 [CLOSED]' : isGhostLoc ? (isSuperAdmin ? `- (Ghost Location • Super Admin Open)` : `- 🔒 [Ghost Location: Super Admin Only]`) : totalCreated === 0 ? '- 🔒 [Locked: No Shifts Created for Date]' : `- (${openCount} of ${totalCreated} spots open)`}
                      </option>
                    );
                  })}
                </select>
                {locations.find(l => l.id === bookingLocationId)?.status === 'closed' && (
                  <p className="mt-1 text-2xs text-rose-600 font-bold">
                    ⚠️ This location is closed. Please select an open food truck hub.
                  </p>
                )}
              </div>

              {/* Notice if no shifts exist for selected location */}
              {shiftsForModalLocation.length === 0 && !(isSuperAdmin && (locations.find(l => l.id === bookingLocationId)?.isGhost || locations.find(l => l.id === bookingLocationId)?.managerUserId === 'GHOST_UNCLAIMED' || superAdminOverrideConfirmed)) ? (
                <div className="p-3.5 bg-amber-50 border border-amber-300 rounded-xl text-xs text-amber-900 font-medium space-y-2.5">
                  <div className="flex items-center gap-1.5 font-bold text-amber-800">
                    <Lock className="w-4 h-4 text-amber-600 shrink-0" />
                    <span>Spots Locked — No Operating Shifts Created for this Hub on {selectedDateIso}</span>
                  </div>
                  <p className="text-[11px] text-amber-700 leading-relaxed">
                    Location managers must first schedule operating shifts and spots using the <strong>Shift & Pricing Coordinator</strong> before food trucks can submit bookings.
                  </p>

                  {isSuperAdmin && (
                    <div className="p-3 rounded-xl bg-rose-950 text-rose-100 border-2 border-rose-500 space-y-2">
                      <div className="flex items-start gap-2">
                        <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
                        <div className="space-y-0.5">
                          <span className="text-[11px] font-black uppercase text-amber-300 block">
                            Super Admin Warning: Spot Shift Does Not Exist
                          </span>
                          <p className="text-[11px] text-rose-100/90 leading-relaxed">
                            A spot shift has not been created for this date. Do you want to override this lock and book anyway?
                          </p>
                        </div>
                      </div>
                      <div className="flex justify-end">
                        <button
                          type="button"
                          onClick={() => setSuperAdminOverrideConfirmed(true)}
                          className="px-3.5 py-1.5 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 font-black text-xs shadow-sm transition-all flex items-center gap-1.5 cursor-pointer"
                        >
                          <ShieldCheck className="w-3.5 h-3.5" />
                          <span>Override Lock & Unlock Spot</span>
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              ) : (
                <>
                  {shiftsForModalLocation.length === 0 && isSuperAdmin && superAdminOverrideConfirmed && (
                    <div className="p-2.5 rounded-xl bg-amber-50 border border-amber-400 text-amber-900 flex items-center justify-between gap-2 text-xs font-bold">
                      <div className="flex items-center gap-1.5">
                        <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0" />
                        <span>Super Admin Override Active (No Coordinator Shift)</span>
                      </div>
                      <button
                        type="button"
                        onClick={() => setSuperAdminOverrideConfirmed(false)}
                        className="px-2 py-0.5 rounded bg-slate-900 text-white text-[10px] font-black"
                      >
                        Re-Lock
                      </button>
                    </div>
                  )}

                  {/* Distinct Shift Presets from Location Manager */}
                  {distinctShiftsForModalLocation.length > 0 && (
                    <div className="space-y-1.5">
                      <label className="block text-[11px] font-bold text-slate-700 uppercase">
                        Coordinator Service Shift ({distinctShiftsForModalLocation.length} Available)
                      </label>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                        {distinctShiftsForModalLocation.map((s) => {
                          const isSelected = bookingStartTime === s.startTime && bookingEndTime === s.endTime;
                          return (
                            <button
                              key={s.id}
                              type="button"
                              onClick={() => {
                                setBookingStartTime(s.startTime);
                                setBookingEndTime(s.endTime);
                              }}
                              className={`p-2.5 rounded-xl border text-left text-xs font-bold transition-all ${
                                isSelected
                                  ? 'bg-indigo-50 border-indigo-400 text-indigo-900 ring-2 ring-indigo-400/30'
                                  : 'bg-slate-50 border-slate-200 text-slate-700 hover:bg-slate-100'
                              }`}
                            >
                              <div className="flex items-center justify-between">
                                <span className="font-extrabold">{s.shiftName}</span>
                                {s.dailyFee !== undefined && s.dailyFee !== null && (
                                  <span className="text-[10px] text-emerald-700 font-mono">${s.dailyFee}/day</span>
                                )}
                              </div>
                              <p className="text-[11px] text-slate-500 font-normal">
                                {formatTime12h(s.startTime)} - {formatTime12h(s.endTime)}
                              </p>
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  )}

                  {/* Time Slots & Spot Number */}
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <SleekTimePicker
                      label="Start Time"
                      value={bookingStartTime}
                      onChange={setBookingStartTime}
                      required
                      darkTheme={false}
                    />

                    <SleekTimePicker
                      label="End Time"
                      value={bookingEndTime}
                      onChange={setBookingEndTime}
                      required
                      darkTheme={false}
                    />

                    <div>
                      <label className="block text-[11px] font-bold text-slate-700 uppercase mb-1">
                        Spot Bay #
                      </label>
                      <select
                        value={bookingSpotNumber}
                        onChange={(e) => setBookingSpotNumber(Number(e.target.value))}
                        className="w-full px-2.5 py-1.5 border border-slate-300 rounded-xl text-xs font-semibold focus:ring-2 focus:ring-indigo-500 focus:outline-none"
                      >
                        {stallsForModalLocation.length === 0 ? (
                          Array.from({ length: locations.find(l => l.id === bookingLocationId)?.maxTruckCapacity || 4 }, (_, idx) => idx + 1).map(stallNum => (
                            <option key={stallNum} value={stallNum}>
                              Bay #{stallNum} [OVERRIDE / GHOST]
                            </option>
                          ))
                        ) : (
                          stallsForModalLocation.map(s => {
                            const stallNum = Number(s.stallNumber) || 1;
                            const isOccupied = schedules.some(b => 
                              b.date === selectedDateIso &&
                              b.locationId === bookingLocationId &&
                              Number(b.spotNumber) === stallNum &&
                              b.status !== 'rejected' &&
                              b.status !== 'cancelled'
                            );
                            const isBlocked = !s.isAvailable || s.status === 'blocked';
                            return (
                              <option 
                                key={stallNum} 
                                value={stallNum}
                                disabled={isOccupied || isBlocked}
                              >
                                Bay #{stallNum} {isBlocked ? '🚫 [BLOCKED BY MANAGER]' : isOccupied ? '🔴 [OCCUPIED]' : `🟢 [AVAILABLE${s.dailyFee ? ` - $${s.dailyFee}/day` : ''}]`}
                              </option>
                            );
                          })
                        )}
                      </select>
                    </div>
                  </div>
                </>
              )}

              {/* Notes */}
              <div>
                <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1">
                  Operating Notes / Setup Instructions
                </label>
                <textarea
                  rows={2}
                  value={bookingNotes}
                  onChange={(e) => setBookingNotes(e.target.value)}
                  placeholder="e.g. Bringing 50A power adapter, setup by 10:00 AM..."
                  className="w-full px-3 py-2 border border-slate-300 rounded-xl text-xs text-slate-800 focus:ring-2 focus:ring-indigo-500 focus:outline-none"
                />
              </div>

              {/* PRO Spot Fee Status Banner */}
              <div className={`p-3 rounded-xl border flex items-center justify-between text-xs ${
                proFlags.waiveSpotBookingFees
                  ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                  : 'bg-amber-50 border-amber-200 text-amber-800'
              }`}>
                <div className="flex items-center gap-2 font-medium">
                  <Sparkles className={`w-4 h-4 ${proFlags.waiveSpotBookingFees ? 'text-emerald-600' : 'text-amber-600'}`} />
                  <span>
                    {proFlags.waiveSpotBookingFees
                      ? '⚡ PRO Member Benefit: Location Spot Fee is 100% Waived'
                      : 'Standard Location Spot Booking Fee: $35.00'}
                  </span>
                </div>
                <span className="font-mono font-black text-sm">
                  {proFlags.waiveSpotBookingFees ? '$0.00' : '$35.00'}
                </span>
              </div>

              {/* Actions */}
              <div className="flex items-center justify-end gap-3 pt-3 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setIsBookingModalOpen(false)}
                  className="px-4 py-2 border border-slate-300 rounded-xl text-xs font-bold text-slate-700 hover:bg-slate-50 transition-colors"
                >
                  Cancel
                </button>

                <button
                  type="submit"
                  disabled={
                    isSubmitting || 
                    !selectedDateIso || 
                    selectedDateIso < getLocalIsoDate() || 
                    (shiftsForModalLocation.length === 0 && !locations.find(l => l.id === bookingLocationId)?.isGhost && !(isSuperAdmin && superAdminOverrideConfirmed))
                  }
                  className="px-5 py-2 bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 text-white font-extrabold text-xs rounded-xl shadow-xs transition-colors flex items-center gap-1.5"
                >
                  {isSubmitting ? (
                    <>
                      <div className="w-3.5 h-3.5 border-2 border-white border-t-transparent rounded-full animate-spin" />
                      <span>Submitting Request...</span>
                    </>
                  ) : (shiftsForModalLocation.length === 0 && !locations.find(l => l.id === bookingLocationId)?.isGhost && !(isSuperAdmin && superAdminOverrideConfirmed)) ? (
                    <span>Spot Locked (No Shift Created)</span>
                  ) : (
                    <>
                      <Check className="h-4 w-4" />
                      <span>{shiftsForModalLocation.length === 0 && isSuperAdmin && superAdminOverrideConfirmed ? 'Override & Submit Request' : 'Submit Spot Request'}</span>
                    </>
                  )}
                </button>
              </div>

            </form>
          </div>
        </div>
      )}

      {/* 5. LOCATION DETAILS & SPECS MODAL */}
      <LocationDetailsModal
        location={selectedLocationForModal}
        schedules={schedules}
        trucks={trucksMap}
        isOpen={isLocationModalOpen}
        onClose={() => {
          setIsLocationModalOpen(false);
          setSelectedLocationForModal(null);
        }}
      />

      {/* 6. PRINTABLE WEEKLY SCHEDULE MODAL */}
      {isPrintModalOpen && (
        <div className="fixed inset-0 bg-slate-950/80 backdrop-blur-sm z-50 overflow-y-auto p-4 md:p-6 flex items-center justify-center">
          <style>{`
            @media print {
              body {
                background: #ffffff !important;
                color: #000000 !important;
              }
              body * {
                visibility: hidden !important;
              }
              #printable-schedule-area, #printable-schedule-area * {
                visibility: visible !important;
              }
              #printable-schedule-area {
                position: absolute !important;
                left: 0 !important;
                top: 0 !important;
                width: 100% !important;
                margin: 0 !important;
                padding: 15px !important;
                background: #ffffff !important;
                color: #0f172a !important;
                box-shadow: none !important;
                border: none !important;
              }
              .no-print {
                display: none !important;
              }
              @page {
                size: portrait;
                margin: 10mm;
              }
            }
          `}</style>

          <div className="bg-white rounded-2xl shadow-2xl max-w-5xl w-full overflow-hidden border border-slate-200 flex flex-col max-h-[92vh]">
            
            {/* Modal Toolbar (No-Print) */}
            <div className="no-print bg-slate-900 text-white p-4 sm:p-5 flex flex-wrap items-center justify-between gap-4 border-b border-slate-800 shrink-0">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-amber-500/20 text-amber-400 border border-amber-500/30 flex items-center justify-center">
                  <Printer className="h-5 w-5" />
                </div>
                <div>
                  <h3 className="text-lg font-black text-white">Printable Weekly Operations Schedule</h3>
                  <p className="text-xs text-slate-400">Preview & print high-contrast PDF schedule for drivers and location managers</p>
                </div>
              </div>

              {/* Controls: Week Navigation & Actions */}
              <div className="flex flex-wrap items-center gap-2">
                {/* Week Navigator */}
                <div className="inline-flex items-center bg-slate-800 p-1 rounded-xl border border-slate-700 text-xs">
                  <button
                    type="button"
                    onClick={handlePrevPrintWeek}
                    className="p-1 hover:bg-slate-700 text-slate-300 rounded transition-colors"
                    title="Previous Week"
                  >
                    <ChevronLeft className="h-4 w-4" />
                  </button>
                  <span className="font-extrabold text-amber-300 px-2.5">
                    Week of {printWeekDates[0]?.formattedDate} – {printWeekDates[6]?.formattedDate}
                  </span>
                  <button
                    type="button"
                    onClick={handleNextPrintWeek}
                    className="p-1 hover:bg-slate-700 text-slate-300 rounded transition-colors"
                    title="Next Week"
                  >
                    <ChevronRight className="h-4 w-4" />
                  </button>
                </div>

                <button
                  type="button"
                  onClick={handleTodayPrintWeek}
                  className="px-2.5 py-1.5 bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-bold rounded-xl border border-slate-700 transition-colors"
                >
                  This Week
                </button>

                <button
                  type="button"
                  onClick={() => window.print()}
                  className="inline-flex items-center gap-1.5 px-4 py-2 bg-amber-500 hover:bg-amber-400 text-slate-950 font-black text-xs rounded-xl shadow-md transition-colors"
                >
                  <Printer className="h-4 w-4" />
                  <span>Print / Save PDF</span>
                </button>

                <button
                  type="button"
                  onClick={() => setIsPrintModalOpen(false)}
                  className="p-2 text-slate-400 hover:text-white hover:bg-slate-800 rounded-xl transition-colors"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>
            </div>

            {/* Printable Schedule Area */}
            <div className="flex-1 overflow-y-auto p-6 sm:p-8 bg-slate-50" id="printable-schedule-area">
              
              {/* Document Header */}
              <div className="border-b-2 border-slate-900 pb-4 mb-6">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <div>
                    <div className="flex items-center gap-2 text-indigo-950 font-black uppercase text-xs tracking-wider mb-1">
                      <Building2 className="h-4 w-4 text-amber-600" />
                      <span>Bellevue Food Trucks & Catering Collective</span>
                    </div>
                    <h1 className="text-2xl sm:text-3xl font-black text-slate-900 tracking-tight">
                      Weekly Operations Schedule
                    </h1>
                    <p className="text-sm font-bold text-slate-700 mt-1">
                      🗓️ Week of {printWeekDates[0]?.formattedDate} – {printWeekDates[6]?.formattedDate}
                    </p>
                  </div>

                  <div className="text-left sm:text-right text-xs text-slate-600 space-y-0.5 border-t sm:border-t-0 pt-2 sm:pt-0 border-slate-200">
                    <p><strong>Fleet Filter:</strong> {selectedTruckId === 'ALL' ? 'All Fleet Trucks' : trucks.find(t => t.id === selectedTruckId)?.name || 'Selected Truck'}</p>
                    <p><strong>Generated:</strong> {new Date().toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })} at {new Date().toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit' })}</p>
                    <p className="text-emerald-700 font-bold">Status: Officially Confirmed</p>
                  </div>
                </div>

                {/* Quick Metrics Bar */}
                <div className="grid grid-cols-3 gap-3 mt-4 pt-3 border-t border-slate-200 text-center text-xs">
                  <div className="bg-white p-2.5 rounded-lg border border-slate-300">
                    <span className="text-slate-500 uppercase text-[10px] font-extrabold block">Street Shifts</span>
                    <strong className="text-slate-900 text-base">{printWeekSummary.totalShifts} Shifts</strong>
                  </div>
                  <div className="bg-white p-2.5 rounded-lg border border-slate-300">
                    <span className="text-slate-500 uppercase text-[10px] font-extrabold block">Catering Events</span>
                    <strong className="text-purple-900 text-base">{printWeekSummary.totalCatering} Events</strong>
                  </div>
                  <div className="bg-white p-2.5 rounded-lg border border-slate-300">
                    <span className="text-slate-500 uppercase text-[10px] font-extrabold block">Est. Operating Hours</span>
                    <strong className="text-emerald-800 text-base">{printWeekSummary.totalHours} Hrs</strong>
                  </div>
                </div>
              </div>

              {/* 7-Day Day-by-Day Schedule List */}
              <div className="space-y-4">
                {printWeekDates.map(day => {
                  const daySchedules = (schedulesByDate.get(day.isoDate) || []).filter(s => {
                    if (selectedTruckId !== 'ALL' && s.truckId !== selectedTruckId) return false;
                    return s.status === 'confirmed' || !s.status || s.status === 'pending_approval';
                  });

                  const dayCatering = (cateringEventsByDate.get(day.isoDate) || []).filter(({ bid }) => {
                    if (selectedTruckId !== 'ALL' && bid?.truckId !== selectedTruckId) return false;
                    return true;
                  });

                  const hasBookings = daySchedules.length > 0 || dayCatering.length > 0;

                  return (
                    <div 
                      key={day.isoDate} 
                      className={`bg-white rounded-xl border ${day.isToday ? 'border-amber-400 ring-1 ring-amber-300' : 'border-slate-300'} overflow-hidden shadow-2xs page-break-inside-avoid`}
                    >
                      {/* Day Header Bar */}
                      <div className={`px-4 py-2.5 font-bold flex items-center justify-between border-b ${day.isToday ? 'bg-amber-500 text-slate-950' : 'bg-slate-900 text-white'}`}>
                        <div className="flex items-center gap-2 text-sm">
                          <span className="font-black uppercase tracking-wide">{day.fullDayName}</span>
                          <span className="text-xs opacity-90">({day.formattedDate})</span>
                        </div>
                        <span className="text-xs font-semibold opacity-90">
                          {hasBookings ? `${daySchedules.length} Shift(s) • ${dayCatering.length} Event(s)` : 'No Bookings'}
                        </span>
                      </div>

                      {/* Day Content */}
                      <div className="p-3 sm:p-4 space-y-2 text-xs">
                        {!hasBookings ? (
                          <p className="text-slate-400 italic py-1">No street shifts or catering events scheduled for this day.</p>
                        ) : (
                          <>
                            {/* Street Location Shifts */}
                            {daySchedules.map(s => {
                              const loc = locations.find(l => l.id === s.locationId);
                              const trk = trucks.find(t => t.id === s.truckId);
                              const isPending = s.status === 'pending_approval' || s.status === 'pending';

                              return (
                                <div 
                                  key={s.id} 
                                  className="bg-slate-50 border border-slate-200 rounded-lg p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2"
                                >
                                  <div className="space-y-0.5 min-w-0">
                                    <div className="flex items-center gap-2">
                                      <span className="font-extrabold text-slate-900 text-sm">{loc?.name || 'Bellevue Hub'}</span>
                                      {s.spotNumber && (
                                        <span className="bg-slate-900 text-amber-300 text-[10px] font-black px-1.5 py-0.2 rounded">
                                          Spot #{s.spotNumber}
                                        </span>
                                      )}
                                      {isPending && (
                                        <span className="bg-amber-100 text-amber-900 border border-amber-300 text-[10px] font-bold px-1.5 py-0.2 rounded">
                                          ⏳ Pending Approval
                                        </span>
                                      )}
                                    </div>
                                    <p className="text-slate-600 text-xs">
                                      📍 {loc?.address || 'Bellevue, WA'}
                                    </p>
                                    <p className="text-slate-500 text-[11px]">
                                      🚚 Truck: <strong>{trk?.name || 'Food Truck'}</strong>
                                    </p>
                                  </div>

                                  <div className="text-left sm:text-right shrink-0 border-t sm:border-t-0 pt-1.5 sm:pt-0 border-slate-200">
                                    <div className="font-black text-indigo-900 text-xs flex items-center gap-1 sm:justify-end">
                                      <Clock className="h-3.5 w-3.5 text-indigo-600" />
                                      <span>{formatTime12h(s.startTime)} – {formatTime12h(s.endTime)}</span>
                                    </div>
                                    <p className="text-[11px] text-slate-500 font-medium">
                                      Duration: {calculateDuration(s.startTime, s.endTime)}
                                    </p>
                                  </div>
                                </div>
                              );
                            })}

                            {/* Catering Events */}
                            {dayCatering.map(({ request, bid }) => {
                              const trk = trucks.find(t => t.id === bid?.truckId) || trucks.find(t => t.id === selectedTruckId);

                              return (
                                <div 
                                  key={request.id}
                                  className="bg-purple-50 border border-purple-200 rounded-lg p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2"
                                >
                                  <div className="space-y-0.5 min-w-0">
                                    <div className="flex items-center gap-2">
                                      <span className="font-black text-purple-950 text-sm">🎉 {request.eventTitle || request.eventType}</span>
                                      <span className="bg-purple-200 text-purple-900 text-[10px] font-bold px-1.5 py-0.2 rounded">
                                        Catering Event
                                      </span>
                                    </div>
                                    <p className="text-slate-700 text-xs">
                                      📍 {request.eventAddress || (request as any).venueStreet || 'Private Venue'}
                                    </p>
                                    <p className="text-slate-600 text-[11px]">
                                      👥 Client: <strong>{request.clientName}</strong> ({request.headcount} Guests • ${request.budgetAmount || 0} Budget)
                                    </p>
                                  </div>

                                  <div className="text-left sm:text-right shrink-0 border-t sm:border-t-0 pt-1.5 sm:pt-0 border-purple-200">
                                    <div className="font-black text-purple-900 text-xs flex items-center gap-1 sm:justify-end">
                                      <Clock className="h-3.5 w-3.5 text-purple-700" />
                                      <span>{formatTime12h(request.serviceStartTime || '11:00')} – {formatTime12h(request.serviceEndTime || '14:00')}</span>
                                    </div>
                                    <p className="text-[11px] text-purple-700 font-medium">
                                      Truck: <strong>{trk?.name || 'Food Truck'}</strong>
                                    </p>
                                  </div>
                                </div>
                              );
                            })}
                          </>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>

              {/* Printable Footer Notice */}
              <div className="mt-8 pt-4 border-t border-slate-300 text-center text-xs text-slate-500 space-y-1">
                <p className="font-bold text-slate-700">Bellevue Food Trucks & Catering Operations Management</p>
                <p>Drivers: Please arrive 30 minutes prior to scheduled shift start time for power pedestal setup and compliance inspection.</p>
              </div>

            </div>

          </div>
        </div>
      )}

      {/* Interactive Booking Details Modal */}
      <BookingDetailsModal
        isOpen={isBookingDetailsModalOpen}
        onClose={() => setIsBookingDetailsModalOpen(false)}
        booking={selectedBookingForModal}
        location={locations.find(l => l.id === selectedBookingForModal?.locationId)}
        truck={trucks.find(t => t.id === selectedBookingForModal?.truckId)}
        onStatusChange={handleUpdateBookingStatusFromModal}
        onSaveNotes={handleSaveBookingNotesFromModal}
        onDelete={(id) => handleDeleteSchedule(id)}
      />

      {/* Catering Details Drill-Down Modal */}
      {isCateringDetailsModalOpen && selectedCateringForModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/80 backdrop-blur-xs p-4 overflow-y-auto">
          <div className="bg-white dark:bg-slate-900 w-full max-w-4xl rounded-3xl shadow-2xl border border-slate-200 dark:border-slate-800 overflow-hidden flex flex-col max-h-[90vh]">
            <div className="flex items-center justify-between px-6 py-4 border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950">
              <div className="flex items-center gap-2">
                <Award className="w-5 h-5 text-purple-500" />
                <h3 className="text-base font-black text-slate-900 dark:text-white">Private Event / Catering Details</h3>
              </div>
              <button
                onClick={() => setIsCateringDetailsModalOpen(false)}
                className="p-1.5 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 rounded-xl hover:bg-slate-200/50 transition-colors"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="p-6 overflow-y-auto flex-1">
              <CateringRequestDetail
                request={selectedCateringForModal.request}
                existingBid={selectedCateringForModal.bid}
                truckId={selectedCateringForModal.bid?.truckId || (selectedTruckId !== 'ALL' ? selectedTruckId : trucks[0]?.id || 'truck-1')}
                truckName={trucksMap[selectedCateringForModal.bid?.truckId || (selectedTruckId !== 'ALL' ? selectedTruckId : trucks[0]?.id || '')]?.name || 'Food Truck'}
                onBack={() => setIsCateringDetailsModalOpen(false)}
                onOpenProposalBuilder={(req) => {
                  setIsCateringDetailsModalOpen(false);
                  if (onOpenRfpInBiddingPortal) {
                    onOpenRfpInBiddingPortal(req.id);
                  }
                }}
              />
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
