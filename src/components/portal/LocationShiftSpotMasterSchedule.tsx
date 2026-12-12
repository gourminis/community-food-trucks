import React, { useState, useEffect, useMemo, useCallback } from 'react';
import { 
  Calendar as CalendarIcon, 
  ChevronLeft, 
  ChevronRight, 
  Plus, 
  Edit2, 
  Trash2, 
  MapPin, 
  Truck as TruckIcon, 
  Clock, 
  Filter, 
  CheckCircle2, 
  AlertTriangle, 
  X, 
  RefreshCw, 
  Copy, 
  Check, 
  Info, 
  Phone, 
  Zap, 
  FileText, 
  ChevronDown, 
  Sparkles,
  Layers, 
  ExternalLink, 
  ShieldCheck, 
  ShieldAlert,
  Search, 
  CalendarDays, 
  Grid,
  Square,
  ArrowRight,
  GripVertical,
  Mail,
  User,
  Power,
  Maximize2
} from 'lucide-react';
import { Location, Schedule, Truck, BookingRequest, ShiftSchedule } from '../../types';
import { SleekDatePicker, SleekTimePicker, formatTime12h } from '../common/SleekDatePicker';
import { scheduleService, isDateInPast, isCateringOrRfpScheduleRecord } from '../../services/scheduleService';
import { locationService } from '../../services/locationService';
import { truckService } from '../../services/truckService';
import { bookingRequestService } from '../../services/bookingRequestService';
import { bookableSpotService } from '../../services/bookableSpotService';
import { shiftScheduleService } from '../../services/shiftScheduleService';
import { useAuth } from '../../firebase';
import { audioChime } from '../../utils/audioChime';
import { 
  isQuotaError, 
  markQuotaExhausted, 
  FALLBACK_LOCATIONS, 
  FALLBACK_TRUCKS, 
  FALLBACK_SCHEDULES 
} from '../../services/quotaFallbackService';

import { SlidersHorizontal } from 'lucide-react';
import { FastShiftPreset, fastShiftPresetService, DEFAULT_FAST_SHIFT_PRESETS } from '../../services/fastShiftPresetService';
import { EditFastShiftPresetsModal } from './EditFastShiftPresetsModal';

interface LocationShiftSpotMasterScheduleProps {
  initialLocationId?: string;
  onSchedulesUpdated?: () => void;
}

export function LocationShiftSpotMasterSchedule({
  initialLocationId,
  onSchedulesUpdated
}: LocationShiftSpotMasterScheduleProps) {
  const { isLocationAdmin, isSuperAdmin, currentUser } = useAuth();
  const canManage = isLocationAdmin || isSuperAdmin;

  // Preset Shift state
  const [shiftPresets, setShiftPresets] = useState<FastShiftPreset[]>(DEFAULT_FAST_SHIFT_PRESETS);
  const [isPresetModalOpen, setIsPresetModalOpen] = useState(false);

  useEffect(() => {
    const unsub = fastShiftPresetService.subscribePresets((updated) => {
      setShiftPresets(updated);
    });
    return () => unsub();
  }, []);

  // Data states
  const [locations, setLocations] = useState<Location[]>([]);
  const [trucks, setTrucks] = useState<Record<string, Truck>>({});
  const [allSchedules, setAllSchedules] = useState<Schedule[]>([]);
  const [allBookingRequests, setAllBookingRequests] = useState<BookingRequest[]>([]);
  const [coordinatorSpots, setCoordinatorSpots] = useState<ShiftSchedule[]>([]);
  const [coordinatorSpotsLoaded, setCoordinatorSpotsLoaded] = useState(false);
  const [loading, setLoading] = useState(true);

  // Filter and View states
  const [selectedLocationId, setSelectedLocationId] = useState<string>(initialLocationId || 'all');
  const [viewMode, setViewMode] = useState<'spot_matrix' | 'weekly_grid' | 'monthly_overview'>('spot_matrix');
  const [searchTruckQuery, setSearchTruckQuery] = useState('');
  const [filterShiftType, setFilterShiftType] = useState<string>('all'); // all, lunch, dinner
  const [statusFilter, setStatusFilter] = useState<string>('all'); // all, confirmed, pending, rejected
  const [filterOverrideOnly, setFilterOverrideOnly] = useState<boolean>(false);
  const [filterConflictOnly, setFilterConflictOnly] = useState<boolean>(false);

  // Selected Single Date for Spot Matrix View (defaults to Today YYYY-MM-DD)
  const [matrixDateStr, setMatrixDateStr] = useState<string>(() => {
    return new Date().toISOString().split('T')[0];
  });

  // Week Navigation State
  const [currentWeekStart, setCurrentWeekStart] = useState<Date>(() => {
    const d = new Date();
    const day = d.getDay();
    const diff = d.getDate() - day + (day === 0 ? -6 : 1);
    const monday = new Date(d.setDate(diff));
    monday.setHours(0, 0, 0, 0);
    return monday;
  });

  // Month Navigation State
  const [currentMonthDate, setCurrentMonthDate] = useState<Date>(() => {
    const d = new Date();
    d.setDate(1);
    d.setHours(0, 0, 0, 0);
    return d;
  });

  // Modal States
  const [isAddModalOpen, setIsAddModalOpen] = useState(false);
  const [isEditModalOpen, setIsEditModalOpen] = useState(false);
  const [selectedScheduleForEdit, setSelectedScheduleForEdit] = useState<Schedule | null>(null);
  const [inspectSchedule, setInspectSchedule] = useState<{ schedule: Schedule; truck?: Truck; location?: Location } | null>(null);
  const [inspectedSpot, setInspectedSpot] = useState<{ locationId: string; spotNumber: number; dateStr: string } | null>(null);
  const [scheduleToDelete, setScheduleToDelete] = useState<Schedule | null>(null);
  const [deleting, setDeleting] = useState(false);

  // Form State for Add / Edit Shift
  const [formTruckId, setFormTruckId] = useState('');
  const [formLocationId, setFormLocationId] = useState('');
  const [formDate, setFormDate] = useState('');
  const [formStartTime, setFormStartTime] = useState('11:00');
  const [formEndTime, setFormEndTime] = useState('14:30');
  const [formSpotNumber, setFormSpotNumber] = useState<number>(1);
  const [formStatus, setFormStatus] = useState<Schedule['status']>('confirmed');
  const [formNotes, setFormNotes] = useState('');
  const [formPreset, setFormPreset] = useState('Lunch Shift');
  const [isSubmitting, setIsSubmitting] = useState(false);

  // Inspect Modal State
  const [inspectNotesDraft, setInspectNotesDraft] = useState('');

  useEffect(() => {
    if (inspectSchedule) {
      setInspectNotesDraft(inspectSchedule.schedule.notes || '');
    }
  }, [inspectSchedule]);

  // Notification Toast
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error' | 'warning'; message: string } | null>(null);
  const [copiedScheduleText, setCopiedScheduleText] = useState(false);

  // Load Initial Metadata & Attach Real-Time Subscriptions
  useEffect(() => {
    loadMetadata();

    // Subscribe to unified schedule updates
    const unsubscribeSchedules = scheduleService.subscribeToSchedules((updated) => {
      setAllSchedules(updated);
    });

    // Subscribe to raw booking requests for pending queue & validation
    const unsubscribeRequests = bookingRequestService.subscribeToBookingRequests((requests) => {
      setAllBookingRequests(requests);
    });

    // Subscribe to Shift & Pricing Coordinator configured spots
    let unsubscribeCoordinatorSpots = () => {};
    try {
      unsubscribeCoordinatorSpots = shiftScheduleService.subscribeShiftSchedules(
        'all',
        (spots) => {
          setCoordinatorSpots(spots);
          setCoordinatorSpotsLoaded(true);
        },
        () => {
          setCoordinatorSpotsLoaded(true);
        }
      );
    } catch (_) {
      setCoordinatorSpotsLoaded(true);
    }

    return () => {
      unsubscribeSchedules();
      unsubscribeRequests();
      unsubscribeCoordinatorSpots();
    };
  }, []);

  // Sync state when initialLocationId prop changes from parent
  useEffect(() => {
    setSelectedLocationId(initialLocationId || 'all');
  }, [initialLocationId]);

  const loadMetadata = async () => {
    setLoading(true);
    try {
      let locs = await locationService.getAllLocations();
      if (locs.length === 0) {
        locs = await locationService.seedDefaultLocations().catch(() => []);
      }
      setLocations(locs);

      const [schedulesList, trucksList, spotsList] = await Promise.all([
        scheduleService.getAllSchedules().catch(() => [] as Schedule[]),
        truckService.getAllTrucks().catch(() => [] as Truck[]),
        shiftScheduleService.getShiftSchedulesByLocation('all').catch(() => [] as ShiftSchedule[])
      ]);

      setAllSchedules(schedulesList);
      setCoordinatorSpots(spotsList);
      setCoordinatorSpotsLoaded(true);
      const truckMap: Record<string, Truck> = {};
      trucksList.forEach(t => { truckMap[t.id] = t; });
      setTrucks(truckMap);

      if (initialLocationId && initialLocationId !== 'all' && locs.some(l => l.id === initialLocationId)) {
        setSelectedLocationId(initialLocationId);
      } else {
        setSelectedLocationId('all');
      }
    } catch (err: any) {
      if (isQuotaError(err)) {
        markQuotaExhausted();
        setLocations(FALLBACK_LOCATIONS);
        setAllSchedules(FALLBACK_SCHEDULES);
        const truckMap: Record<string, Truck> = {};
        FALLBACK_TRUCKS.forEach(t => { truckMap[t.id] = t; });
        setTrucks(truckMap);
      } else {
        console.warn('Error loading Master Schedule metadata:', err);
      }
    } finally {
      setLoading(false);
    }
  };

  const showNotification = (type: 'success' | 'error' | 'warning', message: string) => {
    setFeedback({ type, message });
    setTimeout(() => setFeedback(null), 4500);
  };

  // Helper date strings
  const todayStr = useMemo(() => new Date().toISOString().split('T')[0], []);

  // Time & Status Helpers for Conflict Detection & Override Locks
  const isActiveScheduleStatus = useCallback((status?: string): boolean => {
    const s = (status || 'confirmed').toLowerCase();
    return s === 'confirmed' || s === 'approved' || s === 'pending' || s === 'pending_approval';
  }, []);

  const parseTimeToMinutes = useCallback((timeStr?: string): number => {
    if (!timeStr) return 0;
    const clean = timeStr.trim().toUpperCase();
    const isPM = clean.includes('PM');
    const isAM = clean.includes('AM');
    const raw = clean.replace(/AM|PM/g, '').trim();
    const [hStr, mStr] = raw.split(':');
    let hours = parseInt(hStr || '0', 10);
    const minutes = parseInt(mStr || '0', 10);
    if (Number.isNaN(hours)) hours = 0;
    if (isPM && hours < 12) hours += 12;
    if (isAM && hours === 12) hours = 0;
    return hours * 60 + (Number.isNaN(minutes) ? 0 : minutes);
  }, []);

  const doShiftsOverlap = useCallback(
    (startA?: string, endA?: string, startB?: string, endB?: string): boolean => {
      const sA = parseTimeToMinutes(startA);
      const eA = parseTimeToMinutes(endA);
      const sB = parseTimeToMinutes(startB);
      const eB = parseTimeToMinutes(endB);
      return sA < eB && sB < eA;
    },
    [parseTimeToMinutes]
  );

  // Set of coordinator-configured spots (locationId_date_stallNumber)
  const configuredSpotKeysSet = useMemo(() => {
    const set = new Set<string>();
    coordinatorSpots.forEach((spot) => {
      if (spot.isAvailable && spot.status !== 'blocked' && spot.status !== 'inactive') {
        const stall = spot.stallNumber || 1;
        set.add(`${spot.locationId}_${spot.date}_${stall}`);
      }
    });
    return set;
  }, [coordinatorSpots]);

  // Helper to check if a stall on a date has a coordinator-configured spot
  const hasCoordinatorSpot = useCallback(
    (locationId: string, dateStr: string, spotNum: number = 1): boolean => {
      return configuredSpotKeysSet.has(`${locationId}_${dateStr}_${spotNum}`);
    },
    [configuredSpotKeysSet]
  );

  // Helper to get all active coordinator-configured shift slots for a specific stall & date
  const getStallCoordinatorSpots = useCallback(
    (locationId: string, dateStr: string, spotNum: number = 1): ShiftSchedule[] => {
      return coordinatorSpots
        .filter(
          (spot) =>
            spot.locationId === locationId &&
            spot.date === dateStr &&
            (spot.stallNumber || 1) === spotNum &&
            spot.isAvailable !== false &&
            spot.status !== 'blocked' &&
            spot.status !== 'inactive'
        )
        .sort((a, b) => parseTimeToMinutes(a.startTime) - parseTimeToMinutes(b.startTime));
    },
    [coordinatorSpots, parseTimeToMinutes]
  );

  // Helper to check if a shift was manually assigned by an admin without an underlying coordinator-configured spot
  const isManualUnconfiguredShift = useCallback(
    (s: Schedule): boolean => {
      if (!s || !s.locationId || !s.date) return false;
      if (isCateringOrRfpScheduleRecord(s.id, s)) return false;
      if ((s.status as string) === 'rejected' || (s.status as string) === 'declined' || (s.status as string) === 'cancelled') {
        return false;
      }
      const loc = locations.find(l => l.id === s.locationId);
      if (!loc) return false;
      if (loc.isGhost || s.isGhostShift || s.locationId.startsWith('ghost_')) {
        return false;
      }
      if (s.superAdminOverrideConfirmed) {
        return true;
      }
      if (!coordinatorSpotsLoaded) {
        return false;
      }
      return !configuredSpotKeysSet.has(`${s.locationId}_${s.date}_${s.spotNumber || 1}`);
    },
    [locations, coordinatorSpotsLoaded, configuredSpotKeysSet]
  );

  // Auto-Detection Mechanism for Scheduling Conflicts (Stall Double-Bookings + Same-Truck Overlaps, Including Overrides)
  const conflictDetection = useMemo(() => {
    const validLocationIds = new Set(locations.map(l => l.id));
    const activeSchedules = allSchedules.filter(
      s =>
        isActiveScheduleStatus(s.status) &&
        !isCateringOrRfpScheduleRecord(s.id, s) &&
        (validLocationIds.size === 0 || validLocationIds.has(s.locationId))
    );
    const byScheduleId: Record<
      string,
      {
        hasConflict: boolean;
        stallConflicts: Schedule[];
        truckConflicts: Schedule[];
        involvesOverride: boolean;
      }
    > = {};

    const byLocationCount: Record<string, number> = {};
    const byDateCount: Record<string, number> = {};
    let totalConflictingShifts = 0;
    let overrideConflictCount = 0;

    activeSchedules.forEach(s => {
      const stallConflicts = activeSchedules.filter(
        other =>
          other.id !== s.id &&
          other.date === s.date &&
          other.locationId === s.locationId &&
          (other.spotNumber || 1) === (s.spotNumber || 1) &&
          doShiftsOverlap(s.startTime, s.endTime, other.startTime, other.endTime)
      );

      const truckConflicts = activeSchedules.filter(
        other =>
          other.id !== s.id &&
          Boolean(s.truckId) &&
          other.truckId === s.truckId &&
          other.date === s.date &&
          doShiftsOverlap(s.startTime, s.endTime, other.startTime, other.endTime)
      );

      const hasConflict = stallConflicts.length > 0 || truckConflicts.length > 0;
      const involvesOverride =
        hasConflict &&
        (isManualUnconfiguredShift(s) ||
          Boolean(s.superAdminOverrideConfirmed) ||
          stallConflicts.some(c => isManualUnconfiguredShift(c) || Boolean(c.superAdminOverrideConfirmed)) ||
          truckConflicts.some(c => isManualUnconfiguredShift(c) || Boolean(c.superAdminOverrideConfirmed)));

      byScheduleId[s.id] = {
        hasConflict,
        stallConflicts,
        truckConflicts,
        involvesOverride
      };

      if (hasConflict) {
        byLocationCount[s.locationId] = (byLocationCount[s.locationId] || 0) + 1;
        if (selectedLocationId === 'all' || s.locationId === selectedLocationId) {
          totalConflictingShifts += 1;
          if (involvesOverride) overrideConflictCount += 1;
          byDateCount[s.date] = (byDateCount[s.date] || 0) + 1;
        }
      }
    });

    return {
      byScheduleId,
      totalConflictingShifts,
      overrideConflictCount,
      byLocationCount,
      byDateCount,
      affectedDates: Object.keys(byDateCount).sort(),
      affectedLocationIds: Object.keys(byLocationCount).filter(
        locId => selectedLocationId === 'all' || locId === selectedLocationId
      )
    };
  }, [allSchedules, locations, isActiveScheduleStatus, doShiftsOverlap, isManualUnconfiguredShift, selectedLocationId]);

  // Filtered Locations List based on Location Selection
  const displayLocations = useMemo(() => {
    if (selectedLocationId === 'all') {
      return locations;
    }
    return locations.filter(l => l.id === selectedLocationId);
  }, [locations, selectedLocationId]);

  // Selected Location details object
  const activeLocationObj = useMemo(() => {
    if (selectedLocationId === 'all') return locations[0] || null;
    return locations.find(l => l.id === selectedLocationId) || null;
  }, [selectedLocationId, locations]);

  // Number of Spots / Stalls available at current location focus
  const activeSpotsCount = useMemo(() => {
    if (!activeLocationObj) return 4;
    return activeLocationObj.maxTruckCapacity || activeLocationObj.totalSpots || 4;
  }, [activeLocationObj]);

  // Week Days Array (Monday through Sunday)
  const weekDays = useMemo(() => {
    const days: { date: Date; dateStr: string; dayName: string; formattedDate: string; isToday: boolean; isPast: boolean }[] = [];

    for (let i = 0; i < 7; i++) {
      const d = new Date(currentWeekStart);
      d.setDate(currentWeekStart.getDate() + i);
      const dateStr = d.toISOString().split('T')[0];
      const dayName = d.toLocaleDateString('en-US', { weekday: 'short' });
      const formattedDate = d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
      const isToday = dateStr === todayStr;
      const isPast = dateStr < todayStr;

      days.push({
        date: d,
        dateStr,
        dayName,
        formattedDate,
        isToday,
        isPast
      });
    }
    return days;
  }, [currentWeekStart, todayStr]);

  // Week Range Display string
  const weekRangeTitle = useMemo(() => {
    if (weekDays.length < 7) return '';
    const first = weekDays[0];
    const last = weekDays[6];
    const firstYear = first.date.getFullYear();
    const lastYear = last.date.getFullYear();

    if (firstYear === lastYear) {
      return `${first.date.toLocaleDateString('en-US', { month: 'short', day: 'numeric' })} – ${last.date.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })}`;
    }
    return `${first.formattedDate}, ${firstYear} – ${last.formattedDate}, ${lastYear}`;
  }, [weekDays]);

  // Month Range Display string
  const monthRangeTitle = useMemo(() => {
    return currentMonthDate.toLocaleDateString('en-US', { month: 'long', year: 'numeric' });
  }, [currentMonthDate]);

  // Month Days Calculation (7 columns: Mon - Sun)
  const monthDays = useMemo(() => {
    const year = currentMonthDate.getFullYear();
    const month = currentMonthDate.getMonth();
    const firstDay = new Date(year, month, 1);
    const lastDay = new Date(year, month + 1, 0);

    let firstDayIndex = firstDay.getDay() - 1;
    if (firstDayIndex === -1) firstDayIndex = 6;

    const days: {
      date: Date;
      dateStr: string;
      dayNumber: number;
      isCurrentMonth: boolean;
      isToday: boolean;
      isPast: boolean;
    }[] = [];

    const prevMonthLastDay = new Date(year, month, 0).getDate();
    for (let i = firstDayIndex - 1; i >= 0; i--) {
      const pDay = prevMonthLastDay - i;
      const d = new Date(year, month - 1, pDay);
      const dateStr = d.toISOString().split('T')[0];
      days.push({
        date: d,
        dateStr,
        dayNumber: pDay,
        isCurrentMonth: false,
        isToday: dateStr === todayStr,
        isPast: dateStr < todayStr
      });
    }

    for (let i = 1; i <= lastDay.getDate(); i++) {
      const d = new Date(year, month, i);
      const dateStr = d.toISOString().split('T')[0];
      days.push({
        date: d,
        dateStr,
        dayNumber: i,
        isCurrentMonth: true,
        isToday: dateStr === todayStr,
        isPast: dateStr < todayStr
      });
    }

    const remaining = (7 - (days.length % 7)) % 7;
    for (let i = 1; i <= remaining; i++) {
      const d = new Date(year, month + 1, i);
      const dateStr = d.toISOString().split('T')[0];
      days.push({
        date: d,
        dateStr,
        dayNumber: i,
        isCurrentMonth: false,
        isToday: dateStr === todayStr,
        isPast: dateStr < todayStr
      });
    }

    return days;
  }, [currentMonthDate, todayStr]);

  // Filtered Master Schedules
  const filteredSchedules = useMemo(() => {
    const validLocationIds = new Set(locations.map(l => l.id));
    return allSchedules.filter(s => {
      if (isCateringOrRfpScheduleRecord(s.id, s)) return false;
      if (validLocationIds.size > 0 && !validLocationIds.has(s.locationId)) return false;
      if (selectedLocationId !== 'all' && s.locationId !== selectedLocationId) return false;

      if (statusFilter !== 'all') {
        const sStatus = (s.status || 'confirmed') as string;
        if (statusFilter === 'confirmed' && sStatus !== 'confirmed' && sStatus !== 'approved') return false;
        if (statusFilter === 'pending' && sStatus !== 'pending' && sStatus !== 'pending_approval') return false;
        if (statusFilter === 'rejected' && sStatus !== 'rejected' && sStatus !== 'declined') return false;
      }

      if (filterOverrideOnly && !isManualUnconfiguredShift(s)) {
        return false;
      }

      if (filterConflictOnly && !conflictDetection.byScheduleId[s.id]?.hasConflict) {
        return false;
      }

      if (searchTruckQuery.trim()) {
        const q = searchTruckQuery.toLowerCase();
        const truck = trucks[s.truckId];
        const truckName = (s.eventName || truck?.name || '').toLowerCase();
        const cuisine = (truck?.cuisine || '').toLowerCase();
        if (!truckName.includes(q) && !cuisine.includes(q)) return false;
      }

      if (filterShiftType === 'lunch') {
        const hour = parseInt((s.startTime || '12:00').split(':')[0] || '12', 10);
        if (hour >= 15) return false;
      } else if (filterShiftType === 'dinner') {
        const hour = parseInt((s.startTime || '12:00').split(':')[0] || '12', 10);
        if (hour < 15) return false;
      }

      return true;
    });
  }, [allSchedules, locations, selectedLocationId, statusFilter, filterOverrideOnly, filterConflictOnly, conflictDetection, isManualUnconfiguredShift, searchTruckQuery, filterShiftType, trucks]);

  // Summary of manual admin shifts without an underlying coordinator-configured spot
  const manualOverrideStats = useMemo(() => {
    const manualShifts = allSchedules.filter(s => {
      if (selectedLocationId !== 'all' && s.locationId !== selectedLocationId) return false;
      return isManualUnconfiguredShift(s);
    });
    const byLocationCount: Record<string, number> = {};
    const byDateCount: Record<string, number> = {};
    allSchedules.forEach(s => {
      if (isManualUnconfiguredShift(s)) {
        byLocationCount[s.locationId] = (byLocationCount[s.locationId] || 0) + 1;
        if (selectedLocationId === 'all' || s.locationId === selectedLocationId) {
          byDateCount[s.date] = (byDateCount[s.date] || 0) + 1;
        }
      }
    });
    return {
      totalCount: manualShifts.length,
      manualShifts,
      byLocationCount,
      byDateCount,
      affectedDates: Object.keys(byDateCount).sort(),
      affectedLocationIds: Object.keys(byLocationCount).filter(
        locId => selectedLocationId === 'all' || locId === selectedLocationId
      )
    };
  }, [allSchedules, selectedLocationId, isManualUnconfiguredShift]);

  // Spot Matrix View Data (Schedules for matrixDateStr grouped by spotNumber)
  const matrixDaySchedules = useMemo(() => {
    return filteredSchedules.filter(s => s.date === matrixDateStr);
  }, [filteredSchedules, matrixDateStr]);

  // Navigation handlers
  const handlePrevDayMatrix = () => {
    const d = new Date(matrixDateStr + 'T00:00:00');
    d.setDate(d.getDate() - 1);
    setMatrixDateStr(d.toISOString().split('T')[0]);
  };

  const handleNextDayMatrix = () => {
    const d = new Date(matrixDateStr + 'T00:00:00');
    d.setDate(d.getDate() + 1);
    setMatrixDateStr(d.toISOString().split('T')[0]);
  };

  const handleTodayMatrix = () => {
    setMatrixDateStr(todayStr);
  };

  const handlePrevWeek = () => {
    const newStart = new Date(currentWeekStart);
    newStart.setDate(currentWeekStart.getDate() - 7);
    setCurrentWeekStart(newStart);
  };

  const handleNextWeek = () => {
    const newStart = new Date(currentWeekStart);
    newStart.setDate(currentWeekStart.getDate() + 7);
    setCurrentWeekStart(newStart);
  };

  const handleTodayWeek = () => {
    const d = new Date();
    const day = d.getDay();
    const diff = d.getDate() - day + (day === 0 ? -6 : 1);
    const monday = new Date(d.setDate(diff));
    monday.setHours(0, 0, 0, 0);
    setCurrentWeekStart(monday);
  };

  const handlePrevMonth = () => {
    const d = new Date(currentMonthDate);
    d.setMonth(d.getMonth() - 1);
    d.setDate(1);
    setCurrentMonthDate(d);
  };

  const handleNextMonth = () => {
    const d = new Date(currentMonthDate);
    d.setMonth(d.getMonth() + 1);
    d.setDate(1);
    setCurrentMonthDate(d);
  };

  const handleTodayMonth = () => {
    const d = new Date();
    d.setDate(1);
    d.setHours(0, 0, 0, 0);
    setCurrentMonthDate(d);
  };

  // Metrics Calculations
  const metrics = useMemo(() => {
    const totalLocationsCount = displayLocations.length;
    const totalStallsCount = displayLocations.reduce((sum, l) => sum + (l.maxTruckCapacity || 4), 0);
    
    // Total shifts active in system
    const confirmedCount = filteredSchedules.filter(s => (s.status as string) === 'confirmed' || (s.status as string) === 'approved').length;
    const pendingCount = filteredSchedules.filter(s => (s.status as string) === 'pending' || (s.status as string) === 'pending_approval').length;

    // Unique active food trucks
    const uniqueTrucksSet = new Set<string>();
    filteredSchedules.forEach(s => uniqueTrucksSet.add(s.truckId));

    // Power equipped locations
    const powerEquippedLocations = displayLocations.filter(l => 
      (l.has50AmpPower ?? l.amenities?.has50AmpPower) || (l.has30AmpPower ?? l.amenities?.has30AmpPower)
    ).length;

    return {
      totalLocationsCount,
      totalStallsCount,
      confirmedCount,
      pendingCount,
      uniqueTrucksCount: uniqueTrucksSet.size,
      powerEquippedLocations
    };
  }, [displayLocations, filteredSchedules]);

  // Open Modal Helpers
  const handleOpenAddModal = (
    locationId?: string,
    spotNum?: number,
    dateStr?: string,
    startTimeOverride?: string,
    endTimeOverride?: string
  ) => {
    const targetDate = dateStr || matrixDateStr || todayStr;
    setFormLocationId(locationId || (selectedLocationId !== 'all' ? selectedLocationId : locations[0]?.id || ''));
    setFormSpotNumber(spotNum || 1);
    setFormDate(targetDate < todayStr ? todayStr : targetDate);

    const allTrucksList = Object.values(trucks);
    setFormTruckId(allTrucksList[0]?.id || '');
    const st = startTimeOverride || '11:00';
    const et = endTimeOverride || '14:30';
    setFormStartTime(st);
    setFormEndTime(et);
    const matchingPreset = shiftPresets.find(p => p.start === st && p.end === et);
    setFormPreset(matchingPreset ? matchingPreset.label : 'Custom Hours');
    setFormStatus('confirmed');
    setFormNotes('');

    setIsAddModalOpen(true);
  };

  const handleOpenEditModal = (schedule: Schedule) => {
    setSelectedScheduleForEdit(schedule);
    setFormTruckId(schedule.truckId);
    setFormLocationId(schedule.locationId);
    setFormDate(schedule.date);
    setFormStartTime(schedule.startTime);
    setFormEndTime(schedule.endTime);
    setFormSpotNumber(schedule.spotNumber || 1);
    setFormStatus(schedule.status || 'confirmed');
    setFormNotes(schedule.notes || '');

    const match = shiftPresets.find(p => p.start === schedule.startTime && p.end === schedule.endTime);
    setFormPreset(match ? match.label : 'Custom Hours');

    setIsEditModalOpen(true);
  };

  const handlePresetChange = (presetLabel: string) => {
    setFormPreset(presetLabel);
    const preset = shiftPresets.find(p => p.label === presetLabel);
    if (preset && preset.start && preset.end) {
      setFormStartTime(preset.start);
      setFormEndTime(preset.end);
    }
  };

  // Blocking Stall Bookings Helper (confirmed, approved, pending, pending_approval lock the stall)
  const getBlockingStallSchedules = useCallback(
    (
      locationId: string,
      dateStr: string,
      spotNum: number,
      startTime: string,
      endTime: string,
      scheduleIdToExclude?: string
    ): Schedule[] => {
      if (!locationId || !dateStr || !startTime || !endTime) return [];
      return allSchedules.filter(s => {
        if (scheduleIdToExclude && s.id === scheduleIdToExclude) return false;
        if (s.locationId !== locationId || s.date !== dateStr) return false;
        if ((s.spotNumber || 1) !== (spotNum || 1)) return false;
        if (!isActiveScheduleStatus(s.status)) return false;
        return doShiftsOverlap(startTime, endTime, s.startTime, s.endTime);
      });
    },
    [allSchedules, isActiveScheduleStatus, doShiftsOverlap]
  );

  // Blocking Same-Truck Cross-Location Bookings Helper
  const getBlockingTruckSchedules = useCallback(
    (
      truckId: string,
      dateStr: string,
      startTime: string,
      endTime: string,
      scheduleIdToExclude?: string
    ): Schedule[] => {
      if (!truckId || !dateStr || !startTime || !endTime) return [];
      return allSchedules.filter(s => {
        if (scheduleIdToExclude && s.id === scheduleIdToExclude) return false;
        if (s.truckId !== truckId || s.date !== dateStr) return false;
        if (!isActiveScheduleStatus(s.status)) return false;
        return doShiftsOverlap(startTime, endTime, s.startTime, s.endTime);
      });
    },
    [allSchedules, isActiveScheduleStatus, doShiftsOverlap]
  );

  // Live Modal Conflict / Lock State for Add & Edit Modals
  const activeModalStallBlockers = useMemo(() => {
    if (!isAddModalOpen && !isEditModalOpen) return [];
    const excludeId = isEditModalOpen ? selectedScheduleForEdit?.id : undefined;
    return getBlockingStallSchedules(formLocationId, formDate, formSpotNumber, formStartTime, formEndTime, excludeId);
  }, [isAddModalOpen, isEditModalOpen, selectedScheduleForEdit, formLocationId, formDate, formSpotNumber, formStartTime, formEndTime, getBlockingStallSchedules]);

  const activeModalTruckBlockers = useMemo(() => {
    if (!isAddModalOpen && !isEditModalOpen) return [];
    const excludeId = isEditModalOpen ? selectedScheduleForEdit?.id : undefined;
    return getBlockingTruckSchedules(formTruckId, formDate, formStartTime, formEndTime, excludeId);
  }, [isAddModalOpen, isEditModalOpen, selectedScheduleForEdit, formTruckId, formDate, formStartTime, formEndTime, getBlockingTruckSchedules]);

  const [showMissingShiftOverrideWarning, setShowMissingShiftOverrideWarning] = useState(false);

  useEffect(() => {
    setShowMissingShiftOverrideWarning(false);
  }, [formLocationId, formDate, formSpotNumber, formStartTime, formEndTime, isAddModalOpen]);

  // Submit Add Shift
  const executeSaveAdd = async (overrideConfirmed: boolean) => {
    if (!formTruckId || !formLocationId || !formDate || !formStartTime || !formEndTime) {
      showNotification('error', 'Please complete all required shift fields.');
      return;
    }

    if (formDate < todayStr) {
      showNotification('error', `Cannot assign shifts for past dates (${formDate}). Please select today or a future date.`);
      return;
    }

    if (parseTimeToMinutes(formStartTime) >= parseTimeToMinutes(formEndTime)) {
      showNotification('error', 'Shift start time must be before end time.');
      return;
    }

    // Strict Guardrail: A Super Admin cannot override a booked location/parking spot unless the other truck is canceled or removed first
    const stallBlockers = getBlockingStallSchedules(formLocationId, formDate, formSpotNumber, formStartTime, formEndTime);
    if (stallBlockers.length > 0) {
      const firstBlocker = stallBlockers[0];
      const blockerTruckName = firstBlocker.eventName || trucks[firstBlocker.truckId]?.name || 'Another food truck';
      const blockerStatus = (firstBlocker.status || 'confirmed').toUpperCase();
      setShowMissingShiftOverrideWarning(false);
      showNotification(
        'error',
        `Parking Spot #${formSpotNumber} is locked by ${blockerTruckName} (${formatTime12h(firstBlocker.startTime)} - ${formatTime12h(firstBlocker.endTime)}, ${blockerStatus}). A Super Admin cannot override a booked parking spot unless the other truck is canceled or removed first.`
      );
      return;
    }

    // Prevent double-booking the same truck at overlapping hours
    const truckBlockers = getBlockingTruckSchedules(formTruckId, formDate, formStartTime, formEndTime);
    if (truckBlockers.length > 0) {
      const firstTruckConflict = truckBlockers[0];
      const conflictLoc = locations.find(l => l.id === firstTruckConflict.locationId)?.name || 'another location';
      showNotification(
        'error',
        `Scheduling Conflict: ${trucks[formTruckId]?.name || 'This truck'} is already booked at ${conflictLoc} (Parking Spot #${firstTruckConflict.spotNumber || 1}) from ${formatTime12h(firstTruckConflict.startTime)} to ${formatTime12h(firstTruckConflict.endTime)}. Cancel or remove the conflicting shift first.`
      );
      return;
    }

    const targetLoc = locations.find(l => l.id === formLocationId);
    const isGhostLoc = Boolean(targetLoc?.isGhost);

    if (!isGhostLoc && !overrideConfirmed) {
      const existingSpots = await bookableSpotService.getBookableSpot(formLocationId, formDate, formSpotNumber);
      const hasOpenSpot = existingSpots.some(s => s.isAvailable && s.status === 'available');
      if (!hasOpenSpot) {
        setShowMissingShiftOverrideWarning(true);
        showNotification(
          'warning',
          `Warning: A spot shift has not been created in the Shift & Pricing Coordinator for Parking Spot #${formSpotNumber} on ${formDate}. Confirm override to proceed.`
        );
        return;
      }
    }

    setIsSubmitting(true);
    try {
      const targetTruck = trucks[formTruckId];
      await scheduleService.createSchedule({
        truckId: formTruckId,
        truckName: targetTruck?.name || 'Food Truck',
        locationId: formLocationId,
        date: formDate,
        startTime: formStartTime,
        endTime: formEndTime,
        spotNumber: formSpotNumber,
        status: formStatus,
        notes: formNotes.trim() || undefined,
        ownerId: targetTruck?.ownerId || currentUser?.uid || 'admin-assigned',
        isGhostShift: isGhostLoc,
        superAdminOverrideConfirmed: overrideConfirmed
      });

      audioChime.playApprovalChime();
      showNotification('success', `Assigned ${targetTruck?.name || 'Food Truck'} to Parking Spot #${formSpotNumber} on ${formDate}.`);
      setShowMissingShiftOverrideWarning(false);
      setIsAddModalOpen(false);
      await loadMetadata();
      if (onSchedulesUpdated) onSchedulesUpdated();
    } catch (err: any) {
      console.error(err);
      showNotification('error', `Failed to create shift assignment: ${err.message}`);
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleSaveAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    await executeSaveAdd(false);
  };

  // Submit Edit Shift
  const handleSaveEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedScheduleForEdit) return;

    if (!formTruckId || !formLocationId || !formDate || !formStartTime || !formEndTime) {
      showNotification('error', 'Please fill in all required fields.');
      return;
    }

    if (formDate < todayStr) {
      showNotification('error', `Cannot reschedule shifts to past dates (${formDate}). Please select today or a future date.`);
      return;
    }

    if (parseTimeToMinutes(formStartTime) >= parseTimeToMinutes(formEndTime)) {
      showNotification('error', 'Shift start time must be before end time.');
      return;
    }

    if (isActiveScheduleStatus(formStatus)) {
      const stallBlockers = getBlockingStallSchedules(
        formLocationId,
        formDate,
        formSpotNumber,
        formStartTime,
        formEndTime,
        selectedScheduleForEdit.id
      );
      if (stallBlockers.length > 0) {
        const blocker = stallBlockers[0];
        const blockerTruck = blocker.eventName || trucks[blocker.truckId]?.name || 'Another food truck';
        showNotification(
          'error',
          `Cannot move or override into Parking Spot #${formSpotNumber} (${formatTime12h(formStartTime)} - ${formatTime12h(formEndTime)}): ${blockerTruck} is already booked (${blocker.status || 'confirmed'}). Cancel or remove the other truck first.`
        );
        return;
      }

      const truckBlockers = getBlockingTruckSchedules(
        formTruckId,
        formDate,
        formStartTime,
        formEndTime,
        selectedScheduleForEdit.id
      );
      if (truckBlockers.length > 0) {
        const blocker = truckBlockers[0];
        const conflictLoc = locations.find(l => l.id === blocker.locationId)?.name || 'another location';
        showNotification(
          'error',
          `Scheduling Conflict: ${trucks[formTruckId]?.name || 'This truck'} is already booked at ${conflictLoc} (Parking Spot #${blocker.spotNumber || 1}) during ${formatTime12h(blocker.startTime)} - ${formatTime12h(blocker.endTime)}.`
        );
        return;
      }
    }

    setIsSubmitting(true);
    try {
      const targetTruck = trucks[formTruckId];
      await scheduleService.updateSchedule(selectedScheduleForEdit.id, {
        truckId: formTruckId,
        truckName: targetTruck?.name,
        locationId: formLocationId,
        date: formDate,
        startTime: formStartTime,
        endTime: formEndTime,
        spotNumber: formSpotNumber,
        status: formStatus,
        notes: formNotes.trim() || undefined
      });

      showNotification('success', 'Shift assignment updated successfully.');
      setIsEditModalOpen(false);
      setSelectedScheduleForEdit(null);
      await loadMetadata();
      if (onSchedulesUpdated) onSchedulesUpdated();
    } catch (err: any) {
      console.error(err);
      showNotification('error', `Failed to update shift: ${err.message}`);
    } finally {
      setIsSubmitting(false);
    }
  };

  // Delete Shift
  const handleDeleteSchedule = async () => {
    if (!scheduleToDelete) return;
    setDeleting(true);
    try {
      await scheduleService.deleteSchedule(scheduleToDelete.id);
      showNotification('success', 'Shift assignment removed from master schedule.');
      setScheduleToDelete(null);
      await loadMetadata();
      if (onSchedulesUpdated) onSchedulesUpdated();
    } catch (err: any) {
      console.error(err);
      showNotification('error', `Failed to delete shift: ${err.message}`);
    } finally {
      setDeleting(false);
    }
  };

  // Quick Status Toggle Action
  const handleQuickStatusChange = async (scheduleId: string, newStatus: Schedule['status']) => {
    const targetSched = allSchedules.find(s => s.id === scheduleId);
    if (targetSched && isActiveScheduleStatus(newStatus)) {
      const stallBlockers = getBlockingStallSchedules(
        targetSched.locationId,
        targetSched.date,
        targetSched.spotNumber || 1,
        targetSched.startTime,
        targetSched.endTime,
        scheduleId
      );
      if (stallBlockers.length > 0) {
        const blocker = stallBlockers[0];
        const blockerTruck = blocker.eventName || trucks[blocker.truckId]?.name || 'Another truck';
        showNotification(
          'error',
          `Cannot activate shift on Parking Spot #${targetSched.spotNumber || 1}: ${blockerTruck} is already booked (${formatTime12h(blocker.startTime)} - ${formatTime12h(blocker.endTime)}). Cancel or remove the other truck first.`
        );
        return;
      }
    }
    try {
      await scheduleService.updateSchedule(scheduleId, { status: newStatus });
      audioChime.playApprovalChime();
      showNotification('success', `Shift status updated to ${newStatus?.toUpperCase()}.`);
      if (inspectSchedule && inspectSchedule.schedule.id === scheduleId) {
        setInspectSchedule(prev => prev ? { ...prev, schedule: { ...prev.schedule, status: newStatus } } : null);
      }
      await loadMetadata();
      if (onSchedulesUpdated) onSchedulesUpdated();
    } catch (err: any) {
      showNotification('error', `Failed to update status: ${err.message}`);
    }
  };

  // Quick Parking Spot Reassignment Action
  const handleQuickSpotChange = async (scheduleId: string, newSpotNumber: number) => {
    const targetSched = allSchedules.find(s => s.id === scheduleId);
    if (targetSched && isActiveScheduleStatus(targetSched.status)) {
      const stallBlockers = getBlockingStallSchedules(
        targetSched.locationId,
        targetSched.date,
        newSpotNumber,
        targetSched.startTime,
        targetSched.endTime,
        scheduleId
      );
      if (stallBlockers.length > 0) {
        const blocker = stallBlockers[0];
        const blockerTruck = blocker.eventName || trucks[blocker.truckId]?.name || 'Another truck';
        showNotification(
          'error',
          `Cannot move to Parking Spot #${newSpotNumber}: ${blockerTruck} is already booked (${formatTime12h(blocker.startTime)} - ${formatTime12h(blocker.endTime)}). Cancel or remove the other truck first.`
        );
        return;
      }
    }
    try {
      await scheduleService.updateSchedule(scheduleId, { spotNumber: newSpotNumber });
      audioChime.playApprovalChime();
      showNotification('success', `Reassigned shift to Parking Spot #${newSpotNumber}.`);
      if (inspectSchedule && inspectSchedule.schedule.id === scheduleId) {
        setInspectSchedule(prev => prev ? { ...prev, schedule: { ...prev.schedule, spotNumber: newSpotNumber } } : null);
      }
      await loadMetadata();
      if (onSchedulesUpdated) onSchedulesUpdated();
    } catch (err: any) {
      showNotification('error', `Failed to reassign parking spot: ${err.message}`);
    }
  };

  // Quick Time / Preset Reschedule Action
  const handleQuickTimeChange = async (scheduleId: string, startTime: string, endTime: string) => {
    const targetSched = allSchedules.find(s => s.id === scheduleId);
    if (targetSched && isActiveScheduleStatus(targetSched.status)) {
      const stallBlockers = getBlockingStallSchedules(
        targetSched.locationId,
        targetSched.date,
        targetSched.spotNumber || 1,
        startTime,
        endTime,
        scheduleId
      );
      if (stallBlockers.length > 0) {
        const blocker = stallBlockers[0];
        const blockerTruck = blocker.eventName || trucks[blocker.truckId]?.name || 'Another truck';
        showNotification(
          'error',
          `Cannot change hours to ${formatTime12h(startTime)} - ${formatTime12h(endTime)}: Parking Spot #${targetSched.spotNumber || 1} is already booked by ${blockerTruck}. Cancel or remove the other truck first.`
        );
        return;
      }
    }
    try {
      await scheduleService.updateSchedule(scheduleId, { startTime, endTime });
      audioChime.playApprovalChime();
      showNotification('success', `Shift hours updated to ${formatTime12h(startTime)} - ${formatTime12h(endTime)}.`);
      if (inspectSchedule && inspectSchedule.schedule.id === scheduleId) {
        setInspectSchedule(prev => prev ? { ...prev, schedule: { ...prev.schedule, startTime, endTime } } : null);
      }
      await loadMetadata();
      if (onSchedulesUpdated) onSchedulesUpdated();
    } catch (err: any) {
      showNotification('error', `Failed to update shift hours: ${err.message}`);
    }
  };

  // Quick Date Reschedule Action
  const handleQuickDateChange = async (scheduleId: string, newDate: string) => {
    if (!newDate) return;
    if (newDate < todayStr) {
      showNotification('error', `Cannot move shift to a past date (${newDate}). Please select today or a future date.`);
      return;
    }
    const targetSched = allSchedules.find(s => s.id === scheduleId);
    if (targetSched && isActiveScheduleStatus(targetSched.status)) {
      const stallBlockers = getBlockingStallSchedules(
        targetSched.locationId,
        newDate,
        targetSched.spotNumber || 1,
        targetSched.startTime,
        targetSched.endTime,
        scheduleId
      );
      if (stallBlockers.length > 0) {
        const blocker = stallBlockers[0];
        const blockerTruck = blocker.eventName || trucks[blocker.truckId]?.name || 'Another truck';
        showNotification(
          'error',
          `Cannot reschedule to ${newDate}: Parking Spot #${targetSched.spotNumber || 1} is already booked by ${blockerTruck} (${formatTime12h(blocker.startTime)} - ${formatTime12h(blocker.endTime)}). Cancel or remove the other truck first.`
        );
        return;
      }
    }
    try {
      await scheduleService.updateSchedule(scheduleId, { date: newDate });
      audioChime.playApprovalChime();
      showNotification('success', `Shift rescheduled to ${newDate}.`);
      if (inspectSchedule && inspectSchedule.schedule.id === scheduleId) {
        setInspectSchedule(prev => prev ? { ...prev, schedule: { ...prev.schedule, date: newDate } } : null);
      }
      await loadMetadata();
      if (onSchedulesUpdated) onSchedulesUpdated();
    } catch (err: any) {
      showNotification('error', `Failed to update shift date: ${err.message}`);
    }
  };

  // Quick Notes Save Action
  const handleQuickNotesChange = async (scheduleId: string, notes: string) => {
    try {
      await scheduleService.updateSchedule(scheduleId, { notes: notes.trim() || undefined });
      showNotification('success', 'Shift notes saved.');
      if (inspectSchedule && inspectSchedule.schedule.id === scheduleId) {
        setInspectSchedule(prev => prev ? { ...prev, schedule: { ...prev.schedule, notes: notes.trim() || undefined } } : null);
      }
      await loadMetadata();
      if (onSchedulesUpdated) onSchedulesUpdated();
    } catch (err: any) {
      showNotification('error', `Failed to save notes: ${err.message}`);
    }
  };

  // Copy Master Operational Roster to Clipboard
  const handleCopyMasterRoster = () => {
    const isMatrix = viewMode === 'spot_matrix';
    const isWeek = viewMode === 'weekly_grid';

    let summaryText = `MASTER LOCATION SHIFT & PARKING SPOT SCHEDULE\nScope: ${selectedLocationId === 'all' ? 'All Locations' : (activeLocationObj?.name || 'Property')}\nGenerated: ${new Date().toLocaleDateString()}\n=========================================\n\n`;

    if (isMatrix) {
      summaryText += `📅 Date: ${matrixDateStr}\n`;
      const daySchedules = matrixDaySchedules;
      if (daySchedules.length === 0) {
        summaryText += `  • No food trucks scheduled for this date.\n\n`;
      } else {
        daySchedules.forEach(s => {
          const truck = trucks[s.truckId];
          const loc = locations.find(l => l.id === s.locationId);
          summaryText += `  • Parking Spot #${s.spotNumber || 1}: ${s.eventName || truck?.name || 'Food Truck'} (${truck?.cuisine || 'Cuisine'})\n`;
          summaryText += `    Location: ${loc?.name || 'Site'} | Time: ${s.startTime} - ${s.endTime} | Status: ${s.status || 'confirmed'}\n`;
        });
      }
    } else if (isWeek) {
      summaryText += `📅 Week: ${weekRangeTitle}\n\n`;
      weekDays.forEach(day => {
        const daySchedules = filteredSchedules.filter(s => s.date === day.dateStr);
        summaryText += `• ${day.dayName}, ${day.formattedDate} (${daySchedules.length} shifts):\n`;
        if (daySchedules.length === 0) {
          summaryText += `  - Open day (No trucks scheduled)\n`;
        } else {
          daySchedules.forEach(s => {
            const truck = trucks[s.truckId];
            summaryText += `  - Parking Spot #${s.spotNumber || 1}: ${s.eventName || truck?.name || 'Truck'} [${s.startTime}-${s.endTime}]\n`;
          });
        }
        summaryText += `\n`;
      });
    } else {
      summaryText += `📅 Month: ${monthRangeTitle}\nTotal Booked Shifts: ${metrics.confirmedCount}\n\n`;
      displayLocations.forEach(loc => {
        const locSchedules = filteredSchedules.filter(s => s.locationId === loc.id);
        summaryText += `📍 ${loc.name} (${locSchedules.length} shifts scheduled):\n`;
        locSchedules.slice(0, 15).forEach(s => {
          const truck = trucks[s.truckId];
          summaryText += `  - ${s.date} (Parking Spot #${s.spotNumber || 1}): ${truck?.name || 'Truck'} [${s.startTime}-${s.endTime}]\n`;
        });
        summaryText += `\n`;
      });
    }

    navigator.clipboard.writeText(summaryText);
    setCopiedScheduleText(true);
    setTimeout(() => setCopiedScheduleText(false), 2500);
    showNotification('success', 'Master schedule operational roster copied to clipboard!');
  };

  const allTrucksList = Object.values(trucks);

  return (
    <div className="space-y-6">
      {/* Toast Notification Banner */}
      {feedback && (
        <div className={`p-4 rounded-2xl text-xs font-semibold flex items-center justify-between shadow-xs transition-all animate-in fade-in ${
          feedback.type === 'success' 
            ? 'bg-emerald-50 text-emerald-900 border border-emerald-200' 
            : feedback.type === 'warning'
            ? 'bg-amber-50 text-amber-900 border border-amber-200'
            : 'bg-rose-50 text-rose-900 border border-rose-200'
        }`}>
          <div className="flex items-center gap-2">
            {feedback.type === 'success' ? (
              <CheckCircle2 className="h-4 w-4 text-emerald-600 shrink-0" />
            ) : (
              <AlertTriangle className="h-4 w-4 text-amber-600 shrink-0" />
            )}
            <span>{feedback.message}</span>
          </div>
          <button onClick={() => setFeedback(null)} className="text-slate-400 hover:text-slate-600 cursor-pointer">
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

      {/* Main Header & Control Panel */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl p-5 sm:p-6 shadow-xs space-y-5">
        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-5">
          {/* Header Title & Property Selector */}
          <div>
            <div className="flex items-center gap-2 mb-1.5">
              <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-black tracking-wider uppercase bg-indigo-50 dark:bg-indigo-950/80 text-indigo-700 dark:text-indigo-300 border border-indigo-200 dark:border-indigo-800">
                <CalendarIcon className="h-3.5 w-3.5 text-indigo-600 dark:text-indigo-400" />
                Food Truck Parking Location Matrix
              </span>
              <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold text-emerald-700 dark:text-emerald-300 bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-200 dark:border-emerald-800">
                <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
                Firestore Live Synced
              </span>
            </div>
            <h1 className="text-2xl sm:text-3xl font-black tracking-tight text-slate-900 dark:text-white">
              Location Shift &amp; Parking Spot Master Schedule
            </h1>
            <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-400 mt-1 max-w-3xl leading-relaxed">
              Coordinate food truck arrivals, manage designated parking spots (Parking Spot #1 - #4+), resolve scheduling conflicts, and dispatch daily rosters.
            </p>
          </div>

          {/* Quick Actions & Navigation */}
          <div className="flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={handleCopyMasterRoster}
              className="inline-flex items-center gap-2 px-4 py-2.5 bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-200 rounded-2xl text-xs font-bold transition-all border border-slate-200 dark:border-slate-700 shadow-2xs cursor-pointer"
              title="Copy text digest of current master schedule"
            >
              {copiedScheduleText ? (
                <>
                  <Check className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
                  <span className="text-emerald-800 dark:text-emerald-300">Roster Copied!</span>
                </>
              ) : (
                <>
                  <Copy className="h-4 w-4 text-slate-600 dark:text-slate-400" />
                  <span>Copy Roster Text</span>
                </>
              )}
            </button>

            {canManage && (
              <button
                type="button"
                onClick={() => handleOpenAddModal()}
                className="inline-flex items-center gap-2 px-5 py-2.5 bg-indigo-600 hover:bg-indigo-500 text-white rounded-2xl text-xs font-black transition-all shadow-md cursor-pointer"
              >
                <Plus className="h-4 w-4" />
                <span>Assign New Shift</span>
              </button>
            )}
          </div>
        </div>

        {/* 4-Column Operational Summary Cards */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5 pt-4 border-t border-slate-100 dark:border-slate-800">
          <div className="p-3.5 bg-slate-50/80 dark:bg-slate-800/50 border border-slate-200/80 dark:border-slate-800 rounded-2xl">
            <span className="text-[10px] font-black uppercase tracking-wider text-slate-400 block mb-1">Managed Properties</span>
            <div className="text-xl font-black text-slate-900 dark:text-white flex items-baseline gap-1.5">
              <span>{metrics.totalLocationsCount}</span>
              <span className="text-xs font-semibold text-slate-500">Locations</span>
            </div>
            <span className="text-[10px] text-indigo-600 dark:text-indigo-400 font-bold block mt-0.5 truncate">
              {metrics.totalStallsCount} Parking Spots Active
            </span>
          </div>

          <div className="p-3.5 bg-slate-50/80 dark:bg-slate-800/50 border border-slate-200/80 dark:border-slate-800 rounded-2xl">
            <span className="text-[10px] font-black uppercase tracking-wider text-slate-400 block mb-1">Confirmed Shift Blocks</span>
            <div className="text-xl font-black text-slate-900 dark:text-white flex items-baseline gap-1.5">
              <span>{metrics.confirmedCount}</span>
              <span className="text-xs font-bold text-emerald-600 dark:text-emerald-400">Approved</span>
            </div>
            <div className="flex flex-wrap items-center justify-between gap-1 mt-0.5">
              <span className="text-[10px] text-slate-500">
                {metrics.pendingCount} pending review
              </span>
              <div className="flex items-center gap-1">
                {conflictDetection.totalConflictingShifts > 0 && (
                  <span
                    onClick={() => setFilterConflictOnly(prev => !prev)}
                    className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md text-[9px] font-black uppercase bg-rose-100 dark:bg-rose-950/90 text-rose-800 dark:text-rose-200 border border-rose-300 dark:border-rose-700 cursor-pointer hover:bg-rose-200 transition-colors"
                    title="Click to filter scheduling conflicts (including overrides)"
                  >
                    <AlertTriangle className="h-2.5 w-2.5 text-rose-600 dark:text-rose-400" />
                    {conflictDetection.totalConflictingShifts} Conflict{conflictDetection.totalConflictingShifts > 1 ? 's' : ''}
                  </span>
                )}
                {manualOverrideStats.totalCount > 0 && (
                  <span
                    onClick={() => setFilterOverrideOnly(prev => !prev)}
                    className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md text-[9px] font-black uppercase bg-amber-100 dark:bg-amber-950/80 text-amber-800 dark:text-amber-300 border border-amber-300 dark:border-amber-700 cursor-pointer hover:bg-amber-200 transition-colors"
                    title="Click to filter shifts manually assigned by an admin without an underlying coordinator-configured spot"
                  >
                    <ShieldAlert className="h-2.5 w-2.5 text-amber-600 dark:text-amber-400" />
                    {manualOverrideStats.totalCount} Override{manualOverrideStats.totalCount > 1 ? 's' : ''}
                  </span>
                )}
              </div>
            </div>
          </div>

          <div className="p-3.5 bg-slate-50/80 dark:bg-slate-800/50 border border-slate-200/80 dark:border-slate-800 rounded-2xl">
            <span className="text-[10px] font-black uppercase tracking-wider text-slate-400 block mb-1">Rotating Food Trucks</span>
            <div className="text-xl font-black text-slate-900 dark:text-white flex items-baseline gap-1.5">
              <span>{metrics.uniqueTrucksCount}</span>
              <span className="text-xs font-normal text-slate-500">Vendors</span>
            </div>
            <span className="text-[10px] text-slate-500 block mt-0.5">
              Assigned across parking spot schedule
            </span>
          </div>

          <div className="p-3.5 bg-slate-50/80 dark:bg-slate-800/50 border border-slate-200/80 dark:border-slate-800 rounded-2xl">
            <span className="text-[10px] font-black uppercase tracking-wider text-slate-400 block mb-1">Power Infrastructure</span>
            <div className="text-xl font-black text-slate-900 dark:text-white flex items-baseline gap-1.5">
              <span>{metrics.powerEquippedLocations}</span>
              <span className="text-xs font-bold text-amber-600 dark:text-amber-400">of {metrics.totalLocationsCount}</span>
            </div>
            <span className="text-[10px] text-slate-500 block mt-0.5">
              50A / 30A electrical shore power
            </span>
          </div>
        </div>

        {/* Auto-Detected Scheduling Conflicts Banner (Includes Parking Spot Double-Bookings, Same-Truck Overlaps & Overrides) */}
        {conflictDetection.totalConflictingShifts > 0 && (
          <div className="p-3.5 sm:p-4 rounded-2xl bg-rose-50/95 dark:bg-rose-950/45 border-2 border-rose-400 dark:border-rose-700 flex flex-col lg:flex-row lg:items-center justify-between gap-3 shadow-xs">
            <div className="flex items-start gap-2.5">
              <div className="p-2 rounded-xl bg-rose-100 dark:bg-rose-900/80 text-rose-700 dark:text-rose-200 border border-rose-300 dark:border-rose-700 shrink-0 mt-0.5">
                <AlertTriangle className="h-4 w-4 animate-pulse" />
              </div>
              <div className="space-y-1">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-xs font-black text-rose-950 dark:text-rose-100">
                    Auto-Detected Scheduling Conflicts ({conflictDetection.totalConflictingShifts} Conflicting Shift{conflictDetection.totalConflictingShifts > 1 ? 's' : ''})
                  </span>
                  {conflictDetection.overrideConflictCount > 0 && (
                    <span className="px-2 py-0.5 rounded-full text-[9px] font-black uppercase tracking-wider bg-amber-200 dark:bg-amber-900 text-amber-950 dark:text-amber-200 border border-amber-400 dark:border-amber-700">
                      {conflictDetection.overrideConflictCount} Override Conflict{conflictDetection.overrideConflictCount > 1 ? 's' : ''} Included
                    </span>
                  )}
                </div>
                <p className="text-[11px] text-rose-900/90 dark:text-rose-200/90 leading-relaxed">
                  Double-booked parking spots or same-truck simultaneous cross-location overlaps were detected. Super Admins cannot override a booked parking spot until the existing truck is canceled or removed first.
                </p>
                <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
                  {conflictDetection.affectedLocationIds.length > 0 && (
                    <span className="text-[10px] font-extrabold text-rose-900 dark:text-rose-200 mr-1">
                      Conflicting Locations:
                    </span>
                  )}
                  {conflictDetection.affectedLocationIds.map(locId => {
                    const locObj = locations.find(l => l.id === locId);
                    const count = conflictDetection.byLocationCount[locId] || 0;
                    return (
                      <button
                        key={locId}
                        type="button"
                        onClick={() => setSelectedLocationId(selectedLocationId === locId ? 'all' : locId)}
                        className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-lg text-[10px] font-bold border transition-all cursor-pointer ${
                          selectedLocationId === locId
                            ? 'bg-rose-600 text-white border-rose-700 shadow-2xs'
                            : 'bg-white dark:bg-slate-900 text-rose-900 dark:text-rose-200 border-rose-300 dark:border-rose-700 hover:bg-rose-100 dark:hover:bg-rose-900/50'
                        }`}
                        title="Click to focus this location"
                      >
                        <MapPin className="h-2.5 w-2.5" />
                        <span>{locObj?.name || locId} ({count})</span>
                      </button>
                    );
                  })}
                  {conflictDetection.affectedDates.length > 0 && (
                    <span className="text-[10px] font-extrabold text-rose-900 dark:text-rose-200 ml-1 mr-1">
                      Conflicting Dates:
                    </span>
                  )}
                  {conflictDetection.affectedDates.slice(0, 6).map(dStr => {
                    const count = conflictDetection.byDateCount[dStr] || 0;
                    const isFocused = viewMode === 'spot_matrix' && matrixDateStr === dStr;
                    return (
                      <button
                        key={dStr}
                        type="button"
                        onClick={() => {
                          setMatrixDateStr(dStr);
                          setViewMode('spot_matrix');
                        }}
                        className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-lg text-[10px] font-bold border transition-all cursor-pointer ${
                          isFocused
                            ? 'bg-rose-600 text-white border-rose-700 shadow-2xs'
                            : 'bg-white dark:bg-slate-900 text-rose-900 dark:text-rose-200 border-rose-300 dark:border-rose-700 hover:bg-rose-100 dark:hover:bg-rose-900/50'
                        }`}
                        title={`Jump to ${dStr} in Food Truck Parking Location Matrix`}
                      >
                        <CalendarIcon className="h-2.5 w-2.5" />
                        <span>{dStr} ({count})</span>
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => setFilterConflictOnly(prev => !prev)}
                className={`px-3 py-1.5 rounded-xl text-xs font-extrabold border transition-all flex items-center gap-1.5 cursor-pointer ${
                  filterConflictOnly
                    ? 'bg-rose-600 text-white border-rose-700 shadow-xs'
                    : 'bg-white dark:bg-slate-900 text-rose-900 dark:text-rose-200 border-rose-300 dark:border-rose-700 hover:bg-rose-100 dark:hover:bg-rose-900/60'
                }`}
              >
                <AlertTriangle className="h-3.5 w-3.5" />
                <span>{filterConflictOnly ? 'Showing Conflicts Only' : 'Filter Conflicts'}</span>
              </button>
            </div>
          </div>
        )}

        {/* Super Admin / Manager Visibility Banner for Manual Assignments Without Coordinator Spots */}
        {manualOverrideStats.totalCount > 0 && (
          <div className="p-3.5 sm:p-4 rounded-2xl bg-amber-50/90 dark:bg-amber-950/40 border border-amber-300 dark:border-amber-800/80 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
            <div className="flex items-start gap-2.5">
              <div className="p-2 rounded-xl bg-amber-100 dark:bg-amber-900/70 text-amber-700 dark:text-amber-300 border border-amber-300 dark:border-amber-700 shrink-0 mt-0.5">
                <ShieldAlert className="h-4 w-4" />
              </div>
              <div className="space-y-1">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-xs font-black text-amber-950 dark:text-amber-200">
                    Unconfigured Spot Override Visibility ({manualOverrideStats.totalCount} Shift{manualOverrideStats.totalCount > 1 ? 's' : ''})
                  </span>
                  <span className="px-2 py-0.5 rounded-full text-[9px] font-black uppercase tracking-wider bg-amber-200/80 dark:bg-amber-900 text-amber-900 dark:text-amber-200">
                    No Underlying Coordinator Spot
                  </span>
                </div>
                <p className="text-[11px] text-amber-900/80 dark:text-amber-300/90 leading-relaxed">
                  Shifts highlighted in amber were manually assigned by an admin without an underlying spot configured in the Shift &amp; Pricing Coordinator.
                </p>
                <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
                  {manualOverrideStats.affectedLocationIds.length > 0 && (
                    <span className="text-[10px] font-extrabold text-amber-900 dark:text-amber-300 mr-1">
                      Locations:
                    </span>
                  )}
                  {manualOverrideStats.affectedLocationIds.map(locId => {
                    const locObj = locations.find(l => l.id === locId);
                    const count = manualOverrideStats.byLocationCount[locId] || 0;
                    return (
                      <button
                        key={locId}
                        type="button"
                        onClick={() => setSelectedLocationId(selectedLocationId === locId ? 'all' : locId)}
                        className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-lg text-[10px] font-bold border transition-all cursor-pointer ${
                          selectedLocationId === locId
                            ? 'bg-amber-600 text-white border-amber-700 shadow-2xs'
                            : 'bg-white dark:bg-slate-900 text-amber-900 dark:text-amber-200 border-amber-300 dark:border-amber-700 hover:bg-amber-100 dark:hover:bg-amber-900/50'
                        }`}
                        title="Click to focus this location"
                      >
                        <MapPin className="h-2.5 w-2.5" />
                        <span>{locObj?.name || locId} ({count})</span>
                      </button>
                    );
                  })}
                  {manualOverrideStats.affectedDates.length > 0 && (
                    <span className="text-[10px] font-extrabold text-amber-900 dark:text-amber-300 ml-1 mr-1">
                      Dates:
                    </span>
                  )}
                  {manualOverrideStats.affectedDates.slice(0, 6).map(dStr => {
                    const count = manualOverrideStats.byDateCount[dStr] || 0;
                    const isFocused = viewMode === 'spot_matrix' && matrixDateStr === dStr;
                    return (
                      <button
                        key={dStr}
                        type="button"
                        onClick={() => {
                          setMatrixDateStr(dStr);
                          setViewMode('spot_matrix');
                        }}
                        className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-lg text-[10px] font-bold border transition-all cursor-pointer ${
                          isFocused
                            ? 'bg-amber-600 text-white border-amber-700 shadow-2xs'
                            : 'bg-white dark:bg-slate-900 text-amber-900 dark:text-amber-200 border-amber-300 dark:border-amber-700 hover:bg-amber-100 dark:hover:bg-amber-900/50'
                        }`}
                        title={`Jump to ${dStr} in Food Truck Parking Location Matrix`}
                      >
                        <CalendarIcon className="h-2.5 w-2.5" />
                        <span>{dStr} ({count})</span>
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => setFilterOverrideOnly(prev => !prev)}
                className={`px-3 py-1.5 rounded-xl text-xs font-extrabold border transition-all flex items-center gap-1.5 cursor-pointer ${
                  filterOverrideOnly
                    ? 'bg-amber-600 text-white border-amber-700 shadow-xs'
                    : 'bg-white dark:bg-slate-900 text-amber-900 dark:text-amber-200 border-amber-300 dark:border-amber-700 hover:bg-amber-100 dark:hover:bg-amber-900/60'
                }`}
              >
                <ShieldAlert className="h-3.5 w-3.5" />
                <span>{filterOverrideOnly ? 'Showing Overrides Only' : 'Filter Manual Overrides'}</span>
              </button>
            </div>
          </div>
        )}

        {/* Filter Controls & View Switcher Bar */}
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 pt-3 border-t border-slate-100 dark:border-slate-800">
          <div className="flex flex-wrap items-center gap-3 flex-1">
            {/* Location Filter */}
            <div className="flex items-center gap-2">
              <span className="text-xs font-extrabold text-slate-500 dark:text-slate-400 flex items-center gap-1">
                <MapPin className="h-3.5 w-3.5 text-indigo-500" /> Hub:
              </span>
              <select
                value={selectedLocationId}
                onChange={(e) => setSelectedLocationId(e.target.value)}
                className="py-1.5 px-3 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-xs font-bold text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-indigo-500 cursor-pointer"
              >
                <option value="all">All Locations ({locations.length})</option>
                {locations.map(loc => {
                  const overrideCnt = manualOverrideStats.byLocationCount[loc.id] || 0;
                  const conflictCnt = conflictDetection.byLocationCount[loc.id] || 0;
                  return (
                    <option key={loc.id} value={loc.id}>
                      {conflictCnt > 0 ? `🚨 ` : overrideCnt > 0 ? `⚠️ ` : ''}{loc.name} ({loc.maxTruckCapacity || 4} parking spots){conflictCnt > 0 ? ` • ${conflictCnt} conflict${conflictCnt > 1 ? 's' : ''}` : ''}{overrideCnt > 0 ? ` • ${overrideCnt} override${overrideCnt > 1 ? 's' : ''}` : ''}
                    </option>
                  );
                })}
              </select>
            </div>

            {/* Shift Preset Filter */}
            <div className="flex items-center gap-2">
              <span className="text-xs font-extrabold text-slate-500 dark:text-slate-400 flex items-center gap-1">
                <Clock className="h-3.5 w-3.5 text-indigo-500" /> Shift:
              </span>
              <select
                value={filterShiftType}
                onChange={(e) => setFilterShiftType(e.target.value)}
                className="py-1.5 px-3 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-xs font-bold text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-indigo-500 cursor-pointer"
              >
                <option value="all">All Shift Slots</option>
                <option value="lunch">☀️ Lunch Shifts (11:00 AM - 2:30 PM)</option>
                <option value="dinner">🌙 Dinner Shifts (4:30 PM - 8:30 PM)</option>
              </select>
            </div>

            {/* Status Filter */}
            <div className="flex items-center gap-2">
              <span className="text-xs font-extrabold text-slate-500 dark:text-slate-400 flex items-center gap-1">
                <Filter className="h-3.5 w-3.5 text-indigo-500" /> Status:
              </span>
              <select
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value)}
                className="py-1.5 px-3 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-xs font-bold text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-indigo-500 cursor-pointer"
              >
                <option value="all">All Statuses</option>
                <option value="confirmed">Confirmed / Approved</option>
                <option value="pending">Pending Review</option>
                <option value="rejected">Declined</option>
              </select>
            </div>

            {/* Conflicts Quick Filter Toggle */}
            <button
              type="button"
              onClick={() => setFilterConflictOnly(prev => !prev)}
              className={`py-1.5 px-3 rounded-xl text-xs font-extrabold border transition-all flex items-center gap-1.5 cursor-pointer ${
                filterConflictOnly
                  ? 'bg-rose-600 text-white border-rose-700 shadow-2xs'
                  : conflictDetection.totalConflictingShifts > 0
                  ? 'bg-rose-50 dark:bg-rose-950/60 text-rose-700 dark:text-rose-300 border-rose-300 dark:border-rose-700 hover:bg-rose-100'
                  : 'bg-slate-50 dark:bg-slate-800 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:border-rose-400'
              }`}
              title="Toggle filtering only shifts with auto-detected scheduling conflicts (including overrides)"
            >
              <AlertTriangle className={`h-3.5 w-3.5 ${filterConflictOnly ? 'text-white' : 'text-rose-500'}`} />
              <span>Conflicts ({conflictDetection.totalConflictingShifts})</span>
            </button>

            {/* Manual Override Quick Filter Toggle */}
            <button
              type="button"
              onClick={() => setFilterOverrideOnly(prev => !prev)}
              className={`py-1.5 px-3 rounded-xl text-xs font-extrabold border transition-all flex items-center gap-1.5 cursor-pointer ${
                filterOverrideOnly
                  ? 'bg-amber-500 text-slate-950 border-amber-600 shadow-2xs'
                  : 'bg-slate-50 dark:bg-slate-800 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:border-amber-400'
              }`}
              title="Toggle highlighting/filtering only shifts manually assigned by an admin without an underlying coordinator-configured spot"
            >
              <ShieldAlert className={`h-3.5 w-3.5 ${filterOverrideOnly ? 'text-slate-950' : 'text-amber-500'}`} />
              <span>Unconfigured Spot Overrides ({manualOverrideStats.totalCount})</span>
            </button>

            {/* Search Input */}
            <div className="relative min-w-[200px]">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-slate-400" />
              <input
                type="text"
                placeholder="Search food truck or cuisine..."
                value={searchTruckQuery}
                onChange={(e) => setSearchTruckQuery(e.target.value)}
                className="w-full pl-9 pr-3 py-1.5 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-xs font-medium text-slate-900 dark:text-white placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-indigo-500"
              />
            </div>
          </div>

          {/* View Toggles (Food Truck Parking Location Matrix vs Weekly Grid vs Monthly Overview) */}
          <div className="flex items-center gap-1 p-1 bg-slate-100 dark:bg-slate-800 rounded-2xl border border-slate-200 dark:border-slate-700 shrink-0">
            <button
              type="button"
              onClick={() => setViewMode('spot_matrix')}
              className={`px-3.5 py-1.5 rounded-xl text-xs font-extrabold transition-all flex items-center gap-1.5 cursor-pointer ${
                viewMode === 'spot_matrix'
                  ? 'bg-white dark:bg-slate-900 text-indigo-600 dark:text-indigo-400 shadow-xs'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              <Square className="h-3.5 w-3.5" />
              <span>Food Truck Parking Location Matrix</span>
            </button>

            <button
              type="button"
              onClick={() => setViewMode('weekly_grid')}
              className={`px-3.5 py-1.5 rounded-xl text-xs font-extrabold transition-all flex items-center gap-1.5 cursor-pointer ${
                viewMode === 'weekly_grid'
                  ? 'bg-white dark:bg-slate-900 text-indigo-600 dark:text-indigo-400 shadow-xs'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              <Layers className="h-3.5 w-3.5" />
              <span>Weekly Roster</span>
            </button>

            <button
              type="button"
              onClick={() => setViewMode('monthly_overview')}
              className={`px-3.5 py-1.5 rounded-xl text-xs font-extrabold transition-all flex items-center gap-1.5 cursor-pointer ${
                viewMode === 'monthly_overview'
                  ? 'bg-white dark:bg-slate-900 text-indigo-600 dark:text-indigo-400 shadow-xs'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              <CalendarDays className="h-3.5 w-3.5" />
              <span>Month View</span>
            </button>
          </div>
        </div>
      </div>

      {/* ================================================================ */}
      {/* VIEW 1: FOOD TRUCK PARKING LOCATION MATRIX (PARKING SPOT VIEW)    */}
      {/* ================================================================ */}
      {viewMode === 'spot_matrix' && (
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl p-6 shadow-xs space-y-6">
          {/* Matrix Top Date Bar & Navigator */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-slate-100 dark:border-slate-800">
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-[10px] font-black uppercase tracking-wider text-indigo-600 dark:text-indigo-400 bg-indigo-50 dark:bg-indigo-950 px-2.5 py-0.5 rounded-md">
                  Parking Spot Allocation
                </span>
                <span className="text-xs font-bold text-slate-500">
                  {selectedLocationId === 'all' ? `All Locations (${locations.length} Properties)` : (activeLocationObj?.name || 'Property')}
                </span>
                {(conflictDetection.byDateCount[matrixDateStr] || 0) > 0 && (
                  <span
                    className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-black uppercase bg-rose-100 dark:bg-rose-950 text-rose-800 dark:text-rose-200 border border-rose-300 dark:border-rose-700"
                    title="Auto-detected scheduling conflicts exist on this date"
                  >
                    <AlertTriangle className="h-3 w-3 text-rose-600 dark:text-rose-400" />
                    {conflictDetection.byDateCount[matrixDateStr]} Conflict{(conflictDetection.byDateCount[matrixDateStr] || 0) > 1 ? 's' : ''} on Date
                  </span>
                )}
                {(manualOverrideStats.byDateCount[matrixDateStr] || 0) > 0 && (
                  <span
                    className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-black uppercase bg-amber-100 dark:bg-amber-950 text-amber-800 dark:text-amber-300 border border-amber-300 dark:border-amber-700"
                    title="This date has shifts manually assigned by an admin without an underlying coordinator-configured spot"
                  >
                    <ShieldAlert className="h-3 w-3 text-amber-600 dark:text-amber-400" />
                    {manualOverrideStats.byDateCount[matrixDateStr]} Manual Admin Override{(manualOverrideStats.byDateCount[matrixDateStr] || 0) > 1 ? 's' : ''} on Date
                  </span>
                )}
              </div>
              <h2 className="text-lg font-black text-slate-900 dark:text-white mt-1">
                Food Truck Parking Location Matrix for {new Date(matrixDateStr + 'T00:00:00').toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' })}
              </h2>
            </div>

            <div className="flex items-center gap-2">
              <div className="flex items-center bg-slate-100 dark:bg-slate-800 rounded-xl p-1 border border-slate-200 dark:border-slate-700">
                <button
                  type="button"
                  onClick={handlePrevDayMatrix}
                  className="p-1.5 hover:bg-white dark:hover:bg-slate-700 rounded-lg text-slate-600 dark:text-slate-300 transition-colors cursor-pointer"
                  title="Previous Day"
                >
                  <ChevronLeft className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  onClick={handleTodayMatrix}
                  className="px-3 py-1 text-xs font-bold text-slate-800 dark:text-slate-200 hover:text-indigo-600 dark:hover:text-indigo-400 transition-colors cursor-pointer"
                >
                  Today
                </button>
                <button
                  type="button"
                  onClick={handleNextDayMatrix}
                  className="p-1.5 hover:bg-white dark:hover:bg-slate-700 rounded-lg text-slate-600 dark:text-slate-300 transition-colors cursor-pointer"
                  title="Next Day"
                >
                  <ChevronRight className="h-4 w-4" />
                </button>
              </div>

              <input
                type="date"
                value={matrixDateStr}
                onChange={(e) => setMatrixDateStr(e.target.value)}
                className="py-1.5 px-3 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-xs font-bold text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-indigo-500 cursor-pointer"
              />
            </div>
          </div>

          {/* Parking Spots Grid Grouped By Location */}
          <div className="space-y-8">
            {loading && displayLocations.length === 0 ? (
              <div className="py-12 text-center space-y-3">
                <RefreshCw className="h-8 w-8 text-indigo-600 animate-spin mx-auto" />
                <p className="text-xs font-bold text-slate-500">Loading location parking spots and shift schedule...</p>
              </div>
            ) : displayLocations.length === 0 ? (
              <div className="py-12 text-center space-y-2 border border-dashed border-slate-200 dark:border-slate-800 rounded-2xl">
                <MapPin className="h-8 w-8 text-slate-300 dark:text-slate-600 mx-auto" />
                <p className="text-sm font-bold text-slate-700 dark:text-slate-300">No Locations Found</p>
                <p className="text-xs text-slate-500">Select another location filter above or add a location hub.</p>
              </div>
            ) : null}
            {displayLocations.map((loc) => {
              const locCapacity = loc.maxTruckCapacity || loc.totalSpots || 4;
              const locDaySchedules = matrixDaySchedules.filter(s => s.locationId === loc.id);
              const hasPower = (loc.has50AmpPower ?? loc.amenities?.has50AmpPower) || (loc.has30AmpPower ?? loc.amenities?.has30AmpPower);
              const locDayManualOverridesCount = locDaySchedules.filter(s => isManualUnconfiguredShift(s)).length;
              const locTotalManualOverridesCount = manualOverrideStats.byLocationCount[loc.id] || 0;
              const locDayConflictsCount = locDaySchedules.filter(s => conflictDetection.byScheduleId[s.id]?.hasConflict).length;

              return (
                <div
                  key={loc.id}
                  className={`p-4 sm:p-5 rounded-3xl space-y-4 border transition-all ${
                    locDayConflictsCount > 0
                      ? 'bg-rose-50/30 dark:bg-rose-950/15 border-rose-400 dark:border-rose-700 ring-1 ring-rose-400/30'
                      : locDayManualOverridesCount > 0
                      ? 'bg-amber-50/30 dark:bg-amber-950/15 border-amber-300 dark:border-amber-700/80 ring-1 ring-amber-400/30'
                      : 'bg-slate-50/50 dark:bg-slate-800/30 border-slate-200 dark:border-slate-800'
                  }`}
                >
                  {/* Property Sub-Header */}
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-3 border-b border-slate-200 dark:border-slate-700/80">
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <MapPin className={`h-4 w-4 ${locDayConflictsCount > 0 ? 'text-rose-600 dark:text-rose-400' : locDayManualOverridesCount > 0 ? 'text-amber-600 dark:text-amber-400' : 'text-indigo-600 dark:text-indigo-400'}`} />
                        <h3 className="font-extrabold text-base text-slate-900 dark:text-white">
                          {loc.name}
                        </h3>
                        <span className="px-2 py-0.5 rounded-full text-[10px] font-black uppercase bg-indigo-50 dark:bg-indigo-950 text-indigo-700 dark:text-indigo-300 border border-indigo-200 dark:border-indigo-800">
                          {locCapacity} Parking Spots
                        </span>
                        {locDayConflictsCount > 0 && (
                          <span
                            className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-black uppercase bg-rose-100 dark:bg-rose-950 text-rose-800 dark:text-rose-200 border border-rose-300 dark:border-rose-700 shadow-2xs"
                            title="Scheduling conflicts detected at this location on this date"
                          >
                            <AlertTriangle className="h-3 w-3 text-rose-600 dark:text-rose-400" />
                            {locDayConflictsCount} Conflict{locDayConflictsCount > 1 ? 's' : ''} Detected
                          </span>
                        )}
                        {locDayManualOverridesCount > 0 ? (
                          <span
                            className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-black uppercase bg-amber-100 dark:bg-amber-950 text-amber-800 dark:text-amber-300 border border-amber-300 dark:border-amber-700 shadow-2xs"
                            title="Shifts at this location on this date were manually assigned by an admin without an underlying coordinator-configured spot"
                          >
                            <ShieldAlert className="h-3 w-3 text-amber-600 dark:text-amber-400" />
                            {locDayManualOverridesCount} Admin Override • No Coordinator Spot
                          </span>
                        ) : locTotalManualOverridesCount > 0 ? (
                          <span
                            className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-50 dark:bg-amber-950/60 text-amber-700 dark:text-amber-300 border border-amber-200 dark:border-amber-800"
                            title="This location has manually assigned shifts without a coordinator-configured spot on other dates"
                          >
                            <AlertTriangle className="h-2.5 w-2.5 text-amber-500" />
                            {locTotalManualOverridesCount} Override{locTotalManualOverridesCount > 1 ? 's' : ''} on Schedule
                          </span>
                        ) : null}
                      </div>
                      <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                        {loc.address} {loc.zone ? `• Zone: ${loc.zone}` : ''}
                      </p>
                    </div>

                    <div className="flex items-center gap-2">
                      <span className="text-xs font-semibold text-slate-500 dark:text-slate-400">
                        {hasPower ? '⚡ 50A/30A Shore Power' : 'Standard Parking Spots'}
                      </span>
                      {canManage && (
                        <button
                          type="button"
                          onClick={() => handleOpenAddModal(loc.id, 1, matrixDateStr)}
                          className="px-3 py-1.5 bg-indigo-600 hover:bg-indigo-500 text-white rounded-xl text-xs font-bold transition-all cursor-pointer shadow-2xs"
                        >
                          + Add Shift
                        </button>
                      )}
                    </div>
                  </div>

                  {/* Parking Spots Grid for this location (auto-dense so widened cards flow naturally) */}
                  <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4 grid-flow-row-dense">
                    {Array.from({ length: locCapacity }, (_, idx) => idx + 1).map((spotNum) => {
                      const spotSchedules = locDaySchedules.filter(s => (s.spotNumber || 1) === spotNum);
                      const allStallActiveSchedules = allSchedules.filter(
                        s =>
                          s.locationId === loc.id &&
                          s.date === matrixDateStr &&
                          (s.spotNumber || 1) === spotNum &&
                          isActiveScheduleStatus(s.status)
                      );
                      const stallCoordinatorSpots = getStallCoordinatorSpots(loc.id, matrixDateStr, spotNum);
                      const stallHasCoordinatorSpot = Boolean(loc.isGhost) || stallCoordinatorSpots.length > 0 || hasCoordinatorSpot(loc.id, matrixDateStr, spotNum);

                      // Coordinator spots that do NOT yet have an overlapping active booking
                      const unassignedCoordinatorSpots = stallCoordinatorSpots.filter(
                        coordSpot =>
                          !allStallActiveSchedules.some(sched =>
                            doShiftsOverlap(coordSpot.startTime, coordSpot.endTime, sched.startTime, sched.endTime)
                          )
                      );

                      // Split parking spot schedules into regular bookings and Super Admin overrides
                      const stallOverrideSchedules = spotSchedules.filter(
                        s => isManualUnconfiguredShift(s) || Boolean(s.superAdminOverrideConfirmed)
                      );
                      const stallRegularSchedules = spotSchedules.filter(
                        s => !isManualUnconfiguredShift(s) && !s.superAdminOverrideConfirmed
                      );

                      const stallHasManualOverride = stallOverrideSchedules.length > 0;
                      const stallHasConflict = spotSchedules.some(s => conflictDetection.byScheduleId[s.id]?.hasConflict);
                      const stallIsLockedByBooking = allStallActiveSchedules.length > 0 && unassignedCoordinatorSpots.length === 0;

                      // Dynamic horizontal scaling based on total shift items, dual lanes, or conflicts
                      const totalShiftItems = spotSchedules.length + unassignedCoordinatorSpots.length;
                      const hasDualLanes =
                        stallOverrideSchedules.length > 0 &&
                        (unassignedCoordinatorSpots.length > 0 || !stallHasCoordinatorSpot || stallRegularSchedules.length > 0);

                      const spotColSpanClass =
                        totalShiftItems >= 4 || (totalShiftItems >= 3 && stallHasConflict)
                          ? 'col-span-1 md:col-span-2 lg:col-span-4'
                          : totalShiftItems === 3 || (hasDualLanes && stallHasConflict)
                          ? 'col-span-1 md:col-span-2 lg:col-span-3'
                          : totalShiftItems >= 2 || hasDualLanes || stallHasConflict
                          ? 'col-span-1 md:col-span-2 lg:col-span-2'
                          : 'col-span-1';

                      const isWideSpotCard = totalShiftItems >= 2 || hasDualLanes || stallHasConflict;

                      const renderScheduleCard = (s: Schedule) => {
                        const truck = trucks[s.truckId];
                        const isConfirmed = (s.status as string) === 'confirmed' || (s.status as string) === 'approved';
                        const isPending = (s.status as string) === 'pending' || (s.status as string) === 'pending_approval';
                        const isManualOverride = isManualUnconfiguredShift(s) || Boolean(s.superAdminOverrideConfirmed);
                        const conflictInfo = conflictDetection.byScheduleId[s.id];
                        const hasCardConflict = Boolean(conflictInfo?.hasConflict);

                        return (
                          <div
                            key={s.id}
                            onClick={(e) => {
                              e.stopPropagation();
                              setInspectSchedule({ schedule: s, truck, location: loc });
                            }}
                            className={`p-3 rounded-xl border text-xs transition-all shadow-2xs cursor-pointer bg-white dark:bg-slate-900 group ${
                              hasCardConflict
                                ? 'border-rose-400 dark:border-rose-600 border-l-4 border-l-rose-600 bg-rose-50/30 dark:bg-rose-950/30 hover:border-rose-500 ring-1 ring-rose-400/40'
                                : isManualOverride
                                ? 'border-amber-300 dark:border-amber-700 border-l-4 border-l-amber-500 bg-amber-50/20 dark:bg-amber-950/20 hover:border-amber-400'
                                : isConfirmed
                                ? 'border-emerald-200 dark:border-emerald-800/80 border-l-4 border-l-emerald-500 hover:border-emerald-400'
                                : isPending
                                ? 'border-amber-200 dark:border-amber-800/80 border-l-4 border-l-amber-500 hover:border-amber-400'
                                : 'border-rose-200 dark:border-rose-800/80 border-l-4 border-l-rose-500'
                            }`}
                          >
                            {hasCardConflict && conflictInfo && (
                              <div className="mb-2 p-2.5 rounded-lg bg-rose-100/95 dark:bg-rose-950/90 border border-rose-300 dark:border-rose-700 text-rose-900 dark:text-rose-200 text-[11px] font-bold space-y-1">
                                <div className="flex items-center gap-1.5 font-black uppercase tracking-wider text-rose-700 dark:text-rose-300 text-[10px]">
                                  <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
                                  <span>
                                    {conflictInfo.stallConflicts.length > 0 && conflictInfo.truckConflicts.length > 0
                                      ? 'Parking Spot & Truck Conflict'
                                      : conflictInfo.stallConflicts.length > 0
                                      ? 'Parking Spot Double-Booked'
                                      : 'Same-Truck Overlap'}
                                  </span>
                                </div>
                                {conflictInfo.stallConflicts.map(c => (
                                  <div key={c.id} className="break-words leading-relaxed text-[11px]">
                                    • Overlaps <strong>{c.eventName || trucks[c.truckId]?.name || 'Truck'}</strong> ({formatTime12h(c.startTime)} - {formatTime12h(c.endTime)})
                                  </div>
                                ))}
                                {conflictInfo.truckConflicts.map(c => {
                                  const otherLoc = locations.find(l => l.id === c.locationId)?.name || 'Other Location';
                                  return (
                                    <div key={c.id} className="break-words leading-relaxed text-[11px]">
                                      • Also @ <strong>{otherLoc}</strong> Parking Spot #{c.spotNumber || 1} ({formatTime12h(c.startTime)} - {formatTime12h(c.endTime)})
                                    </div>
                                  );
                                })}
                              </div>
                            )}

                            {isManualOverride && (
                              <div
                                className="mb-1.5 px-2 py-0.5 rounded-md bg-amber-100 dark:bg-amber-950/90 border border-amber-300 dark:border-amber-700 text-amber-900 dark:text-amber-200 text-[9px] font-black uppercase tracking-wider flex items-center gap-1"
                                title="Shift manually overridden by a Super Admin"
                              >
                                <ShieldAlert className="h-3 w-3 text-amber-600 dark:text-amber-400 shrink-0" />
                                <span className="truncate">Super Admin Override</span>
                              </div>
                            )}

                            <div className="flex items-center justify-between gap-1 mb-1">
                              <span className="text-[10px] font-extrabold text-indigo-600 dark:text-indigo-400 flex items-center gap-1">
                                <Clock className="h-3 w-3" />
                                {formatTime12h(s.startTime)} - {formatTime12h(s.endTime)}
                              </span>
                              <span className={`px-2 py-0.5 rounded-full text-[9px] font-black uppercase ${
                                isConfirmed
                                  ? 'bg-emerald-100 dark:bg-emerald-950 text-emerald-800 dark:text-emerald-300'
                                  : isPending
                                  ? 'bg-amber-100 dark:bg-amber-950 text-amber-800 dark:text-amber-300'
                                  : 'bg-rose-100 dark:bg-rose-950 text-rose-800 dark:text-rose-300'
                              }`}>
                                {s.status || 'confirmed'}
                              </span>
                            </div>

                            <div className="font-extrabold text-xs text-slate-900 dark:text-white truncate mt-1 flex items-center gap-1.5">
                              <TruckIcon className="h-3.5 w-3.5 text-amber-500 shrink-0" />
                              <span className="truncate">{s.eventName || truck?.name || 'Food Truck'}</span>
                            </div>

                            <p className="text-[10px] text-slate-500 dark:text-slate-400 truncate mt-0.5">
                              {truck?.cuisine || 'Gourmet Cuisine'}
                            </p>

                            {s.notes && (
                              <p className="text-[10px] text-slate-400 italic line-clamp-2 mt-1 border-t border-slate-100 dark:border-slate-800 pt-1">
                                "{s.notes}"
                              </p>
                            )}

                            {canManage && (
                              <div className="flex items-center justify-between pt-2 mt-2 border-t border-slate-100 dark:border-slate-800 text-[10px]">
                                <button
                                  type="button"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    handleOpenEditModal(s);
                                  }}
                                  className="text-slate-500 hover:text-indigo-600 font-bold flex items-center gap-1 cursor-pointer"
                                >
                                  <Edit2 className="h-3 w-3" /> Edit
                                </button>
                                <button
                                  type="button"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    setScheduleToDelete(s);
                                  }}
                                  className="text-rose-500 hover:text-rose-700 font-bold flex items-center gap-1 cursor-pointer"
                                >
                                  <Trash2 className="h-3 w-3" /> Cancel / Remove
                                </button>
                              </div>
                            )}
                          </div>
                        );
                      };

                      return (
                        <div
                          key={spotNum}
                          onClick={() =>
                            setInspectedSpot({
                              locationId: loc.id,
                              spotNumber: spotNum,
                              dateStr: matrixDateStr
                            })
                          }
                          title={`Click to open Parking Spot #${spotNum} in a larger window`}
                          className={`${spotColSpanClass} bg-white dark:bg-slate-900 border rounded-2xl p-4 flex flex-col justify-between min-h-[260px] space-y-3 transition-all cursor-pointer group/spot hover:shadow-md ${
                            stallHasConflict
                              ? 'border-rose-500 dark:border-rose-600 ring-2 ring-rose-500/30 hover:border-rose-600'
                              : stallHasManualOverride
                              ? 'border-amber-400 dark:border-amber-600 ring-2 ring-amber-400/25 hover:border-amber-500'
                              : 'border-slate-200 dark:border-slate-800 hover:border-indigo-400 dark:hover:border-indigo-600'
                          }`}
                        >
                          {/* Spot Header */}
                          <div className="pb-2.5 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between gap-2">
                            <div>
                              <div className="flex items-center gap-1.5">
                                <span className={`w-2.5 h-2.5 rounded-full ${
                                  stallHasConflict
                                    ? 'bg-rose-500 animate-ping'
                                    : stallHasManualOverride
                                    ? 'bg-amber-500 animate-pulse'
                                    : stallHasCoordinatorSpot
                                    ? 'bg-emerald-500'
                                    : 'bg-slate-400'
                                }`} />
                                <h4 className="font-black text-xs sm:text-sm text-slate-900 dark:text-white group-hover/spot:text-indigo-600 dark:group-hover/spot:text-indigo-400 transition-colors">
                                  Parking Spot #{spotNum}
                                </h4>
                                {totalShiftItems > 1 && (
                                  <span className="px-1.5 py-0.5 rounded-md text-[9px] font-black uppercase bg-indigo-50 dark:bg-indigo-950 text-indigo-600 dark:text-indigo-400 border border-indigo-200 dark:border-indigo-800">
                                    {totalShiftItems} Shifts
                                  </span>
                                )}
                              </div>
                              {coordinatorSpotsLoaded && !loc.isGhost && (
                                <div className="flex flex-wrap items-center gap-1 mt-1">
                                  <span
                                    className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[9px] font-extrabold ${
                                      stallHasCoordinatorSpot
                                        ? 'bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800'
                                        : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400 border border-slate-200 dark:border-slate-700'
                                    }`}
                                  >
                                    {stallHasCoordinatorSpot
                                      ? `${stallCoordinatorSpots.length || 1} Coordinator Shift${stallCoordinatorSpots.length === 1 ? '' : 's'}`
                                      : 'No Shifts Currently Available'}
                                  </span>
                                  {stallHasManualOverride && (
                                    <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded text-[9px] font-extrabold bg-amber-100 dark:bg-amber-950 text-amber-800 dark:text-amber-300 border border-amber-300 dark:border-amber-700">
                                      <ShieldAlert className="h-2.5 w-2.5 text-amber-600 dark:text-amber-400" />
                                      {stallOverrideSchedules.length} Override
                                    </span>
                                  )}
                                  {stallHasConflict && (
                                    <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded text-[9px] font-extrabold bg-rose-100 dark:bg-rose-950 text-rose-800 dark:text-rose-200 border border-rose-300 dark:border-rose-700">
                                      <AlertTriangle className="h-2.5 w-2.5 text-rose-600 dark:text-rose-400" />
                                      Conflict
                                    </span>
                                  )}
                                </div>
                              )}
                            </div>

                            <div className="flex items-center gap-1.5 shrink-0">
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  setInspectedSpot({
                                    locationId: loc.id,
                                    spotNumber: spotNum,
                                    dateStr: matrixDateStr
                                  });
                                }}
                                className="px-2 py-1 rounded-lg bg-slate-100 hover:bg-indigo-50 dark:bg-slate-800 dark:hover:bg-indigo-950 text-slate-600 hover:text-indigo-600 dark:text-slate-300 dark:hover:text-indigo-400 border border-slate-200 dark:border-slate-700 text-[10px] font-bold flex items-center gap-1 transition-all cursor-pointer"
                                title={`Open Parking Spot #${spotNum} in larger window`}
                              >
                                <Maximize2 className="h-3 w-3" />
                                <span className="hidden sm:inline">Expand</span>
                              </button>

                              {canManage && (
                                <button
                                  type="button"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    const nextOpenSpot = unassignedCoordinatorSpots[0];
                                    handleOpenAddModal(
                                      loc.id,
                                      spotNum,
                                      matrixDateStr,
                                      nextOpenSpot?.startTime,
                                      nextOpenSpot?.endTime
                                    );
                                  }}
                                  className={`p-1.5 rounded-lg transition-all cursor-pointer border ${
                                    stallIsLockedByBooking
                                      ? 'bg-slate-100 dark:bg-slate-800 text-slate-400 border-slate-200 dark:border-slate-700'
                                      : 'bg-indigo-50 hover:bg-indigo-100 dark:bg-indigo-950 dark:hover:bg-indigo-900 text-indigo-600 dark:text-indigo-400 border-indigo-200 dark:border-indigo-800'
                                  }`}
                                  title={
                                    stallIsLockedByBooking
                                      ? `Parking Spot #${spotNum} has an active booking. Cancel or remove the booked truck before overriding.`
                                      : `Assign shift to Parking Spot #${spotNum}`
                                  }
                                >
                                  <Plus className="h-3.5 w-3.5" />
                                </button>
                              )}
                            </div>
                          </div>

                          {/* Parking Spot Matrix Content: Unassigned Coordinator Spots + Booked Shifts + Super Admin Overrides Side-by-Side */}
                          <div className="flex-1 flex flex-col justify-between space-y-2.5">
                            {spotSchedules.length === 0 && unassignedCoordinatorSpots.length === 0 ? (
                              /* Empty Parking Spot State: distinguish whether a shift exists or No Shifts Currently Available */
                              <div className="h-full min-h-[150px] flex flex-col items-center justify-center text-center p-3 border border-dashed border-slate-200 dark:border-slate-800 rounded-xl bg-slate-50/50 dark:bg-slate-800/30">
                                <Square className="h-5 w-5 text-slate-300 dark:text-slate-600 mb-1.5" />
                                <p className="text-xs font-black text-slate-700 dark:text-slate-300">
                                  {stallHasCoordinatorSpot ? 'Unassigned' : 'No Shifts Currently Available'}
                                </p>
                                <p className="text-[10px] text-slate-400 mt-0.5 leading-snug">
                                  {stallHasCoordinatorSpot
                                    ? 'Coordinator shift open for truck assignment'
                                    : 'Needs a shift created in Coordinator or Super Admin override'}
                                </p>
                                {canManage && (
                                  <button
                                    type="button"
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      handleOpenAddModal(loc.id, spotNum, matrixDateStr);
                                    }}
                                    className={`mt-2.5 px-2.5 py-1 rounded-lg text-[10px] font-bold transition-all shadow-2xs cursor-pointer ${
                                      stallHasCoordinatorSpot
                                        ? 'bg-indigo-600 hover:bg-indigo-500 text-white'
                                        : 'bg-amber-500 hover:bg-amber-400 text-slate-950'
                                    }`}
                                  >
                                    {stallHasCoordinatorSpot ? '+ Assign Truck' : '+ Super Admin Override'}
                                  </button>
                                )}
                              </div>
                            ) : (
                              <div
                                className={`grid gap-3 ${
                                  hasDualLanes
                                    ? 'grid-cols-1 lg:grid-cols-2 items-start'
                                    : 'grid-cols-1'
                                }`}
                              >
                                {/* Left / Primary Lane: Coordinator Shift Slots (Unassigned + Regular Booked Shifts, or No Shifts Currently Available) */}
                                {(unassignedCoordinatorSpots.length > 0 || stallRegularSchedules.length > 0 || stallOverrideSchedules.length > 0) && (
                                  <div className="space-y-2">
                                    <div className="flex items-center justify-between">
                                      <span className="text-[9px] font-black uppercase tracking-wider text-slate-400">
                                        Coordinator Spot Shifts
                                      </span>
                                      {unassignedCoordinatorSpots.length > 0 && (
                                        <span className="text-[9px] font-extrabold text-emerald-600 dark:text-emerald-400">
                                          {unassignedCoordinatorSpots.length} Open
                                        </span>
                                      )}
                                    </div>

                                    {/* Render regular booked shifts & unassigned coordinator slots in a responsive horizontal grid when scaled wide */}
                                    <div
                                      className={`grid gap-2.5 ${
                                        !hasDualLanes && (stallRegularSchedules.length + unassignedCoordinatorSpots.length) >= 3
                                          ? 'grid-cols-1 sm:grid-cols-2 xl:grid-cols-3'
                                          : !hasDualLanes && isWideSpotCard && (stallRegularSchedules.length + unassignedCoordinatorSpots.length) >= 2
                                          ? 'grid-cols-1 sm:grid-cols-2'
                                          : 'grid-cols-1'
                                      }`}
                                    >
                                      {stallRegularSchedules.map(s => renderScheduleCard(s))}

                                      {unassignedCoordinatorSpots.map(coordSpot => (
                                        <div
                                          key={coordSpot.id}
                                          onClick={(e) => e.stopPropagation()}
                                          className="p-2.5 rounded-xl border border-dashed border-emerald-300 dark:border-emerald-800 bg-emerald-50/40 dark:bg-emerald-950/20 text-xs space-y-1.5 flex flex-col justify-between"
                                        >
                                          <div className="space-y-1">
                                            <div className="flex items-center justify-between gap-1">
                                              <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[9px] font-black uppercase bg-emerald-100 dark:bg-emerald-950 text-emerald-800 dark:text-emerald-300">
                                                Unassigned
                                              </span>
                                              <span className="text-[10px] font-extrabold text-slate-600 dark:text-slate-300">
                                                ${coordSpot.dailyFee || 50}
                                              </span>
                                            </div>
                                            <div className="text-[10px] font-extrabold text-indigo-600 dark:text-indigo-400 flex items-center gap-1">
                                              <Clock className="h-3 w-3 shrink-0" />
                                              <span>{formatTime12h(coordSpot.startTime)} - {formatTime12h(coordSpot.endTime)}</span>
                                            </div>
                                            <p className="text-[10px] font-semibold text-slate-600 dark:text-slate-400 truncate">
                                              {coordSpot.shiftName || 'Open Coordinator Shift'}
                                            </p>
                                          </div>
                                          {canManage && (
                                            <button
                                              type="button"
                                              onClick={(e) => {
                                                e.stopPropagation();
                                                handleOpenAddModal(
                                                  loc.id,
                                                  spotNum,
                                                  matrixDateStr,
                                                  coordSpot.startTime,
                                                  coordSpot.endTime
                                                );
                                              }}
                                              className="w-full py-1 px-2 bg-indigo-600 hover:bg-indigo-500 text-white rounded-lg text-[10px] font-bold transition-all cursor-pointer shadow-2xs"
                                            >
                                              + Assign Truck
                                            </button>
                                          )}
                                        </div>
                                      ))}
                                    </div>

                                    {/* If this parking spot has an override but NO coordinator shifts exist at all, show 'No Shifts Currently Available' alongside the override */}
                                    {!stallHasCoordinatorSpot && stallRegularSchedules.length === 0 && unassignedCoordinatorSpots.length === 0 && (
                                      <div className="p-2.5 rounded-xl border border-dashed border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/40 text-center space-y-1">
                                        <p className="text-[10px] font-black text-slate-600 dark:text-slate-300">
                                          No Shifts Currently Available
                                        </p>
                                        <p className="text-[9px] text-slate-400 leading-tight">
                                          No coordinator shift created for Parking Spot #{spotNum}
                                        </p>
                                      </div>
                                    )}
                                  </div>
                                )}

                                {/* Right / Secondary Lane: Super Admin Overrides Next to Unassigned Spots */}
                                {stallOverrideSchedules.length > 0 && (
                                  <div className="space-y-2">
                                    <div className="flex items-center justify-between">
                                      <span className="text-[9px] font-black uppercase tracking-wider text-amber-600 dark:text-amber-400 flex items-center gap-1">
                                        <ShieldAlert className="h-2.5 w-2.5" />
                                        Super Admin Overrides
                                      </span>
                                      <span className="text-[9px] font-extrabold text-amber-700 dark:text-amber-300">
                                        {stallOverrideSchedules.length} Active
                                      </span>
                                    </div>
                                    <div
                                      className={`grid gap-2.5 ${
                                        !hasDualLanes && stallOverrideSchedules.length >= 2
                                          ? 'grid-cols-1 sm:grid-cols-2'
                                          : 'grid-cols-1'
                                      }`}
                                    >
                                      {stallOverrideSchedules.map(s => renderScheduleCard(s))}
                                    </div>
                                  </div>
                                )}
                              </div>
                            )}

                            {/* Footer Lock Notice & Click Hint */}
                            <div className="pt-2 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between gap-1 text-[9px] text-slate-500 dark:text-slate-400">
                              {allStallActiveSchedules.length > 0 ? (
                                <>
                                  <span className="truncate font-semibold">
                                    🔒 Booked windows locked from override
                                  </span>
                                  <span className="text-[9px] font-bold text-indigo-600 dark:text-indigo-400 shrink-0">
                                    Click card to expand &rarr;
                                  </span>
                                </>
                              ) : (
                                <>
                                  <span className="truncate text-slate-400">
                                    Parking Spot #{spotNum}
                                  </span>
                                  <span className="text-[9px] font-bold text-indigo-600 dark:text-indigo-400 shrink-0">
                                    Click card to expand &rarr;
                                  </span>
                                </>
                              )}
                            </div>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* ================================================================ */}
      {/* VIEW 2: WEEKLY ROSTER GRID (MON - SUN TIMETABLE)                  */}
      {/* ================================================================ */}
      {viewMode === 'weekly_grid' && (
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl p-6 shadow-xs space-y-5">
          {/* Week Navigator */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-slate-100 dark:border-slate-800">
            <div>
              <span className="text-[10px] font-black uppercase tracking-wider text-indigo-600 dark:text-indigo-400 bg-indigo-50 dark:bg-indigo-950 px-2.5 py-0.5 rounded-md">
                Weekly Timetable Roster
              </span>
              <h2 className="text-lg font-black text-slate-900 dark:text-white mt-1">
                Master Schedule for {weekRangeTitle}
              </h2>
            </div>

            <div className="flex items-center gap-2">
              <div className="flex items-center bg-slate-100 dark:bg-slate-800 rounded-xl p-1 border border-slate-200 dark:border-slate-700">
                <button
                  type="button"
                  onClick={handlePrevWeek}
                  className="p-1.5 hover:bg-white dark:hover:bg-slate-700 rounded-lg text-slate-600 dark:text-slate-300 transition-colors cursor-pointer"
                  title="Previous Week"
                >
                  <ChevronLeft className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  onClick={handleTodayWeek}
                  className="px-3 py-1 text-xs font-bold text-slate-800 dark:text-slate-200 hover:text-indigo-600 dark:hover:text-indigo-400 transition-colors cursor-pointer"
                >
                  Current Week
                </button>
                <button
                  type="button"
                  onClick={handleNextWeek}
                  className="p-1.5 hover:bg-white dark:hover:bg-slate-700 rounded-lg text-slate-600 dark:text-slate-300 transition-colors cursor-pointer"
                  title="Next Week"
                >
                  <ChevronRight className="h-4 w-4" />
                </button>
              </div>
            </div>
          </div>

          {/* 7 Day Columns Grid */}
          <div className="grid grid-cols-1 md:grid-cols-7 gap-3">
            {weekDays.map((day) => {
              const daySchedules = filteredSchedules.filter(s => s.date === day.dateStr);
              const dayManualOverrideCount = daySchedules.filter(s => isManualUnconfiguredShift(s)).length;
              const dayConflictCount = daySchedules.filter(s => conflictDetection.byScheduleId[s.id]?.hasConflict).length;

              return (
                <div
                  key={day.dateStr}
                  className={`p-3 rounded-2xl border flex flex-col justify-between min-h-[320px] transition-all ${
                    dayConflictCount > 0
                      ? 'bg-rose-50/40 dark:bg-rose-950/20 border-rose-400 dark:border-rose-700 ring-2 ring-rose-400/30'
                      : dayManualOverrideCount > 0
                      ? 'bg-amber-50/40 dark:bg-amber-950/20 border-amber-300 dark:border-amber-700 ring-2 ring-amber-400/30'
                      : day.isToday
                      ? 'bg-indigo-50/50 dark:bg-indigo-950/30 border-indigo-300 dark:border-indigo-800 ring-2 ring-indigo-400/30'
                      : 'bg-slate-50/60 dark:bg-slate-800/40 border-slate-200 dark:border-slate-800'
                  }`}
                >
                  <div>
                    {/* Day Column Header */}
                    <div className="pb-2.5 mb-2.5 border-b border-slate-200 dark:border-slate-700/80 flex items-center justify-between">
                      <div>
                        <span className={`text-[10px] font-black uppercase tracking-wider block ${
                          day.isToday ? 'text-indigo-600 dark:text-indigo-400' : 'text-slate-400'
                        }`}>
                          {day.dayName}
                        </span>
                        <div className="flex flex-wrap items-center gap-1">
                          <span className="font-extrabold text-xs text-slate-900 dark:text-white">
                            {day.formattedDate}
                          </span>
                          {dayConflictCount > 0 && (
                            <span
                              className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-md text-[8px] font-black uppercase bg-rose-100 dark:bg-rose-950 text-rose-800 dark:text-rose-200 border border-rose-300 dark:border-rose-700"
                              title={`${dayConflictCount} conflicting shift(s) detected on ${day.dateStr}`}
                            >
                              <AlertTriangle className="h-2.5 w-2.5 text-rose-600 dark:text-rose-400" />
                              {dayConflictCount} Conflict
                            </span>
                          )}
                          {dayManualOverrideCount > 0 && (
                            <span
                              className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-md text-[8px] font-black uppercase bg-amber-100 dark:bg-amber-950 text-amber-800 dark:text-amber-300 border border-amber-300 dark:border-amber-700"
                              title={`${dayManualOverrideCount} shift(s) manually assigned without a coordinator-configured spot`}
                            >
                              <ShieldAlert className="h-2.5 w-2.5 text-amber-600 dark:text-amber-400" />
                              {dayManualOverrideCount} Override
                            </span>
                          )}
                        </div>
                      </div>

                      {canManage && !day.isPast && (
                        <button
                          type="button"
                          onClick={() => handleOpenAddModal(selectedLocationId !== 'all' ? selectedLocationId : undefined, 1, day.dateStr)}
                          className="p-1 text-indigo-600 hover:bg-indigo-50 dark:text-indigo-400 dark:hover:bg-indigo-950 rounded-lg cursor-pointer"
                          title={`Assign shift on ${day.dateStr}`}
                        >
                          <Plus className="h-3.5 w-3.5" />
                        </button>
                      )}
                    </div>

                    {/* Day Shifts */}
                    <div className="space-y-2">
                      {daySchedules.length === 0 ? (
                        <p className="text-[11px] text-slate-400 italic text-center py-6">
                          No shifts booked
                        </p>
                      ) : (
                        daySchedules.map((s) => {
                          const truck = trucks[s.truckId];
                          const loc = locations.find(l => l.id === s.locationId);
                          const spotNum = s.spotNumber || 1;
                          const isManualOverride = isManualUnconfiguredShift(s);
                          const conflictInfo = conflictDetection.byScheduleId[s.id];
                          const hasConflict = Boolean(conflictInfo?.hasConflict);

                          return (
                            <div
                              key={s.id}
                              onClick={() => setInspectSchedule({ schedule: s, truck, location: loc })}
                              className={`p-2.5 rounded-xl border bg-white dark:bg-slate-900 shadow-2xs cursor-pointer transition-all space-y-1 ${
                                hasConflict
                                  ? 'border-rose-400 dark:border-rose-600 border-l-4 border-l-rose-600 hover:border-rose-500'
                                  : isManualOverride
                                  ? 'border-amber-300 dark:border-amber-700 border-l-4 border-l-amber-500 hover:border-amber-400'
                                  : 'border-slate-200 dark:border-slate-800 hover:border-indigo-400'
                              }`}
                            >
                              {hasConflict && (
                                <div className="flex items-center gap-1 text-[8px] font-black uppercase tracking-wider text-rose-600 dark:text-rose-400">
                                  <AlertTriangle className="h-2.5 w-2.5 shrink-0" />
                                  <span className="truncate">
                                {conflictInfo.stallConflicts.length > 0 ? 'Parking Spot Double-Booked' : 'Truck Overlap'}
                                  </span>
                                </div>
                              )}
                              {isManualOverride && (
                                <div className="flex items-center gap-1 text-[8px] font-black uppercase tracking-wider text-amber-700 dark:text-amber-400">
                                  <ShieldAlert className="h-2.5 w-2.5 shrink-0" />
                                  <span className="truncate">Super Admin Override</span>
                                </div>
                              )}
                              <div className="flex items-center justify-between text-[9px] font-extrabold">
                                <span className="px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-indigo-600 dark:text-indigo-400">
                                  Parking Spot #{spotNum}
                                </span>
                                <span className="text-slate-500">
                                  {formatTime12h(s.startTime)} - {formatTime12h(s.endTime)}
                                </span>
                              </div>
                              <div className="font-bold text-xs text-slate-900 dark:text-white truncate">
                                {s.eventName || truck?.name || 'Food Truck'}
                              </div>
                              {loc && selectedLocationId === 'all' && (
                                <div className="text-[9px] text-slate-500 dark:text-slate-400 truncate flex items-center gap-1">
                                  <MapPin className="h-2.5 w-2.5 text-indigo-400 shrink-0" />
                                  <span className="truncate">{loc.name}</span>
                                </div>
                              )}
                            </div>
                          );
                        })
                      )}
                    </div>
                  </div>

                  {canManage && !day.isPast && (
                    <button
                      type="button"
                      onClick={() => handleOpenAddModal(selectedLocationId !== 'all' ? selectedLocationId : undefined, 1, day.dateStr)}
                      className="mt-3 w-full py-1.5 bg-white dark:bg-slate-900 hover:bg-indigo-50 dark:hover:bg-indigo-950 border border-slate-200 dark:border-slate-700 text-indigo-600 dark:text-indigo-400 rounded-xl text-[10px] font-extrabold transition-all cursor-pointer"
                    >
                      + Add Shift
                    </button>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* ================================================================ */}
      {/* VIEW 3: MONTHLY OVERVIEW CALENDAR                                */}
      {/* ================================================================ */}
      {viewMode === 'monthly_overview' && (
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl p-6 shadow-xs space-y-5">
          {/* Month Navigator */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-slate-100 dark:border-slate-800">
            <div>
              <span className="text-[10px] font-black uppercase tracking-wider text-indigo-600 dark:text-indigo-400 bg-indigo-50 dark:bg-indigo-950 px-2.5 py-0.5 rounded-md">
                Month-At-A-Glance
              </span>
              <h2 className="text-lg font-black text-slate-900 dark:text-white mt-1">
                Month Overview: {monthRangeTitle}
              </h2>
            </div>

            <div className="flex items-center gap-2">
              <div className="flex items-center bg-slate-100 dark:bg-slate-800 rounded-xl p-1 border border-slate-200 dark:border-slate-700">
                <button
                  type="button"
                  onClick={handlePrevMonth}
                  className="p-1.5 hover:bg-white dark:hover:bg-slate-700 rounded-lg text-slate-600 dark:text-slate-300 transition-colors cursor-pointer"
                  title="Previous Month"
                >
                  <ChevronLeft className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  onClick={handleTodayMonth}
                  className="px-3 py-1 text-xs font-bold text-slate-800 dark:text-slate-200 hover:text-indigo-600 dark:hover:text-indigo-400 transition-colors cursor-pointer"
                >
                  Current Month
                </button>
                <button
                  type="button"
                  onClick={handleNextMonth}
                  className="p-1.5 hover:bg-white dark:hover:bg-slate-700 rounded-lg text-slate-600 dark:text-slate-300 transition-colors cursor-pointer"
                  title="Next Month"
                >
                  <ChevronRight className="h-4 w-4" />
                </button>
              </div>
            </div>
          </div>

          {/* 7 Column Month Calendar Grid */}
          <div className="grid grid-cols-7 border-b border-slate-200 dark:border-slate-800 text-center text-xs font-black uppercase tracking-wider text-slate-500 py-2">
            <span>Mon</span>
            <span>Tue</span>
            <span>Wed</span>
            <span>Thu</span>
            <span>Fri</span>
            <span>Sat</span>
            <span>Sun</span>
          </div>

          <div className="grid grid-cols-7 gap-1.5">
            {monthDays.map((day) => {
              const daySchedules = filteredSchedules.filter(s => s.date === day.dateStr);
              const count = daySchedules.length;
              const dayManualOverrideCount = daySchedules.filter(s => isManualUnconfiguredShift(s)).length;
              const dayConflictCount = daySchedules.filter(s => conflictDetection.byScheduleId[s.id]?.hasConflict).length;

              return (
                <div
                  key={day.dateStr}
                  onClick={() => {
                    setMatrixDateStr(day.dateStr);
                    setViewMode('spot_matrix');
                  }}
                  className={`min-h-[90px] p-2 rounded-2xl border flex flex-col justify-between transition-all cursor-pointer group ${
                    !day.isCurrentMonth
                      ? 'bg-slate-50/40 dark:bg-slate-950/40 opacity-40'
                      : dayConflictCount > 0
                      ? 'bg-rose-50/60 dark:bg-rose-950/35 border-rose-400 dark:border-rose-700 ring-2 ring-rose-400/35 hover:border-rose-500'
                      : dayManualOverrideCount > 0
                      ? 'bg-amber-50/50 dark:bg-amber-950/30 border-amber-400 dark:border-amber-700 ring-2 ring-amber-400/30 hover:border-amber-500'
                      : day.isToday
                      ? 'bg-indigo-50/60 dark:bg-indigo-950/50 border-indigo-300 dark:border-indigo-800 ring-2 ring-indigo-400/40'
                      : 'bg-slate-50/60 dark:bg-slate-800/40 border-slate-200 dark:border-slate-800 hover:border-indigo-400'
                  }`}
                >
                  <div className="flex flex-wrap items-center justify-between gap-1">
                    <span className={`text-xs font-extrabold ${day.isToday ? 'text-indigo-600 dark:text-indigo-400' : 'text-slate-700 dark:text-slate-300'}`}>
                      {day.dayNumber}
                    </span>
                    <div className="flex items-center gap-1">
                      {dayConflictCount > 0 && (
                        <span
                          className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-full text-[8px] font-black bg-rose-600 text-white shadow-2xs"
                          title={`${dayConflictCount} conflicting shift(s) on this date`}
                        >
                          <AlertTriangle className="h-2.5 w-2.5" />
                          {dayConflictCount}
                        </span>
                      )}
                      {dayManualOverrideCount > 0 && (
                        <span
                          className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-full text-[8px] font-black bg-amber-500 text-slate-950 shadow-2xs"
                          title={`${dayManualOverrideCount} shift(s) manually assigned without an underlying coordinator-configured spot`}
                        >
                          <ShieldAlert className="h-2.5 w-2.5" />
                          {dayManualOverrideCount}
                        </span>
                      )}
                      {count > 0 && (
                        <span className="px-1.5 py-0.5 rounded-full text-[9px] font-black bg-indigo-600 text-white">
                          {count} shift{count > 1 ? 's' : ''}
                        </span>
                      )}
                    </div>
                  </div>

                  <div className="space-y-1 my-1">
                    {daySchedules.slice(0, 3).map((s) => {
                      const truck = trucks[s.truckId];
                      const loc = locations.find(l => l.id === s.locationId);
                      const isManualOverride = isManualUnconfiguredShift(s);
                      const hasConflict = Boolean(conflictDetection.byScheduleId[s.id]?.hasConflict);
                      return (
                        <div 
                          key={s.id}
                          onClick={(e) => {
                            e.stopPropagation();
                            setInspectSchedule({ schedule: s, truck, location: loc });
                          }}
                          className={`text-[10px] font-bold truncate p-1.5 rounded-md border cursor-pointer shadow-2xs transition-all flex items-center justify-between ${
                            hasConflict
                              ? 'bg-rose-50 dark:bg-rose-950/80 text-rose-950 dark:text-rose-200 border-rose-400 dark:border-rose-700 hover:border-rose-500'
                              : isManualOverride
                              ? 'bg-amber-50 dark:bg-amber-950/70 text-amber-950 dark:text-amber-200 border-amber-300 dark:border-amber-700 hover:border-amber-500'
                              : 'bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-200 border-slate-200 dark:border-slate-800 hover:border-indigo-500 hover:bg-indigo-50/50 dark:hover:bg-indigo-950/50'
                          }`}
                          title={
                            hasConflict
                              ? `Scheduling Conflict: ${s.eventName || truck?.name || 'Food Truck'} at ${loc?.name || 'Location'}`
                              : isManualOverride
                              ? `Admin Override (No Coordinator Spot): ${s.eventName || truck?.name || 'Food Truck'} at ${loc?.name || 'Location'}`
                              : `Click to inspect shift for ${s.eventName || truck?.name || 'Food Truck'}`
                          }
                        >
                          <span className="truncate flex items-center gap-1">
                            {hasConflict ? (
                              <AlertTriangle className="h-2.5 w-2.5 text-rose-600 dark:text-rose-400 shrink-0" />
                            ) : isManualOverride ? (
                              <ShieldAlert className="h-2.5 w-2.5 text-amber-600 dark:text-amber-400 shrink-0" />
                            ) : null}
                            <span>Spot #{s.spotNumber || 1}: {s.eventName || truck?.name || 'Truck'}</span>
                          </span>
                          <span className="text-[9px] text-indigo-600 dark:text-indigo-400 font-extrabold ml-1 shrink-0">{formatTime12h(s.startTime)}</span>
                        </div>
                      );
                    })}
                    {count > 2 && (
                      <span className="text-[9px] text-indigo-600 font-extrabold block">
                        +{count - 2} more
                      </span>
                    )}
                  </div>

                  <span className="text-[9px] font-bold text-slate-400 opacity-0 group-hover:opacity-100 transition-opacity">
                    Open Parking Matrix &rarr;
                  </span>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* ================================================================ */}
      {/* MODAL 1: ADD NEW SHIFT ASSIGNMENT MODAL                           */}
      {/* ================================================================ */}
      {isAddModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/70 backdrop-blur-sm animate-in fade-in">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl p-6 max-w-lg w-full shadow-2xl space-y-5">
            <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-3">
              <div className="flex items-center gap-2">
                <CalendarIcon className="h-5 w-5 text-indigo-600 dark:text-indigo-400" />
                <h3 className="text-lg font-black text-slate-900 dark:text-white">
                  Assign Food Truck Shift
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setIsAddModalOpen(false)}
                className="text-slate-400 hover:text-slate-600 cursor-pointer"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form onSubmit={handleSaveAdd} className="space-y-4 text-xs">
              {/* Select Food Truck */}
              <div>
                <label className="text-[10px] font-black uppercase tracking-wider text-slate-400 block mb-1">
                  Food Truck Vendor *
                </label>
                <select
                  value={formTruckId}
                  onChange={(e) => setFormTruckId(e.target.value)}
                  className="w-full py-2 px-3 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl font-bold text-slate-900 dark:text-white focus:ring-2 focus:ring-indigo-500"
                  required
                >
                  <option value="">Select Food Truck...</option>
                  {allTrucksList.map(t => (
                    <option key={t.id} value={t.id}>{t.name} ({t.cuisine || 'Food Truck'})</option>
                  ))}
                </select>
              </div>

              {/* Select Location & Spot */}
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-[10px] font-black uppercase tracking-wider text-slate-400 block mb-1">
                    Property Location *
                  </label>
                  <select
                    value={formLocationId}
                    onChange={(e) => setFormLocationId(e.target.value)}
                    className="w-full py-2 px-3 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl font-bold text-slate-900 dark:text-white focus:ring-2 focus:ring-indigo-500"
                    required
                  >
                    {locations.map(l => (
                      <option key={l.id} value={l.id}>{l.name}</option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="text-[10px] font-black uppercase tracking-wider text-slate-400 block mb-1">
                    Parking Spot # *
                  </label>
                  <select
                    value={formSpotNumber}
                    onChange={(e) => setFormSpotNumber(Number(e.target.value))}
                    className="w-full py-2 px-3 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl font-bold text-slate-900 dark:text-white focus:ring-2 focus:ring-indigo-500"
                  >
                    {Array.from({ length: activeSpotsCount }, (_, i) => i + 1).map(num => (
                      <option key={num} value={num}>Parking Spot #{num}</option>
                    ))}
                  </select>
                </div>
              </div>

              {/* Shift Date */}
              <div>
                <label className="text-[10px] font-black uppercase tracking-wider text-slate-400 block mb-1">
                  Service Date *
                </label>
                <input
                  type="date"
                  value={formDate}
                  min={todayStr}
                  onChange={(e) => setFormDate(e.target.value)}
                  className="w-full py-2 px-3 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl font-bold text-slate-900 dark:text-white focus:ring-2 focus:ring-indigo-500"
                  required
                />
              </div>

              {/* Shift Presets */}
              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="text-[10px] font-black uppercase tracking-wider text-slate-400">
                    Shift Timing Preset
                  </label>
                  <button
                    type="button"
                    onClick={() => setIsPresetModalOpen(true)}
                    className="text-[10px] font-bold text-indigo-600 dark:text-indigo-400 hover:underline flex items-center gap-1 cursor-pointer"
                  >
                    <SlidersHorizontal className="w-3 h-3" />
                    Edit Presets
                  </button>
                </div>
                <div className="grid grid-cols-3 gap-2">
                  {shiftPresets.map(preset => (
                    <button
                      key={preset.label}
                      type="button"
                      onClick={() => handlePresetChange(preset.label)}
                      className={`py-2 px-2.5 rounded-xl border text-center font-bold transition-all cursor-pointer ${
                        formPreset === preset.label
                          ? 'bg-indigo-600 text-white border-indigo-600 shadow-2xs'
                          : 'bg-slate-50 dark:bg-slate-800 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:border-indigo-300'
                      }`}
                    >
                      <span>{preset.icon} {preset.label}</span>
                    </button>
                  ))}
                </div>
              </div>

              {/* Custom Hours */}
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-[10px] font-black uppercase tracking-wider text-slate-400 block mb-1">
                    Start Time *
                  </label>
                  <input
                    type="time"
                    value={formStartTime}
                    onChange={(e) => setFormStartTime(e.target.value)}
                    className="w-full py-2 px-3 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl font-bold text-slate-900 dark:text-white focus:ring-2 focus:ring-indigo-500"
                    required
                  />
                </div>
                <div>
                  <label className="text-[10px] font-black uppercase tracking-wider text-slate-400 block mb-1">
                    End Time *
                  </label>
                  <input
                    type="time"
                    value={formEndTime}
                    onChange={(e) => setFormEndTime(e.target.value)}
                    className="w-full py-2 px-3 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl font-bold text-slate-900 dark:text-white focus:ring-2 focus:ring-indigo-500"
                    required
                  />
                </div>
              </div>

              {/* Notes */}
              <div>
                <label className="text-[10px] font-black uppercase tracking-wider text-slate-400 block mb-1">
                  Shift Notes / Instructions
                </label>
                <textarea
                  rows={2}
                  value={formNotes}
                  onChange={(e) => setFormNotes(e.target.value)}
                  placeholder="E.g. Special menu highlight, power cord required..."
                  className="w-full py-2 px-3 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl font-medium text-slate-900 dark:text-white focus:ring-2 focus:ring-indigo-500"
                />
              </div>

              {/* STRICT PARKING SPOT LOCK WARNING: Super Admin Cannot Override Booked Location Unless Other Truck Is Canceled/Removed First */}
              {activeModalStallBlockers.length > 0 && (
                <div className="p-3.5 rounded-2xl bg-rose-950 text-rose-100 border-2 border-rose-500 shadow-lg space-y-2.5 animate-in fade-in">
                  <div className="flex items-start gap-2.5">
                    <AlertTriangle className="h-5 w-5 text-rose-400 shrink-0 mt-0.5" />
                    <div className="space-y-1 flex-1">
                      <span className="text-xs font-black uppercase tracking-wide text-rose-300 block">
                        Parking Spot Locked — Override Blocked
                      </span>
                      <p className="text-[11px] text-rose-100/90 leading-relaxed">
                        <strong>Parking Spot #{formSpotNumber}</strong> is already booked on <strong>{formDate}</strong>. A Super Admin cannot override a booked location unless the other truck is canceled or removed first:
                      </p>
                      <div className="space-y-1.5 pt-1">
                        {activeModalStallBlockers.map(blocker => {
                          const blockerName = blocker.eventName || trucks[blocker.truckId]?.name || 'Food Truck';
                          return (
                            <div
                              key={blocker.id}
                              className="p-2 rounded-xl bg-rose-900/70 border border-rose-700 flex items-center justify-between gap-2"
                            >
                              <div>
                                <span className="font-black text-white block">
                                  {blockerName} ({blocker.status?.toUpperCase() || 'CONFIRMED'})
                                </span>
                                <span className="text-[10px] text-rose-200">
                                  {formatTime12h(blocker.startTime)} - {formatTime12h(blocker.endTime)}
                                </span>
                              </div>
                              <button
                                type="button"
                                onClick={() => setScheduleToDelete(blocker)}
                                className="px-2.5 py-1 rounded-lg bg-rose-600 hover:bg-rose-500 text-white text-[10px] font-black shrink-0 cursor-pointer"
                              >
                                Cancel / Remove Truck
                              </button>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  </div>
                </div>
              )}

              {/* SAME-TRUCK CROSS-LOCATION CONFLICT WARNING */}
              {activeModalStallBlockers.length === 0 && activeModalTruckBlockers.length > 0 && (
                <div className="p-3 rounded-2xl bg-rose-50 dark:bg-rose-950/70 border border-rose-300 dark:border-rose-700 text-rose-900 dark:text-rose-200 space-y-1">
                  <div className="flex items-center gap-1.5 font-black uppercase text-[10px] text-rose-700 dark:text-rose-300">
                    <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
                    <span>Same-Truck Simultaneous Booking Conflict</span>
                  </div>
                  {activeModalTruckBlockers.map(b => {
                    const bLoc = locations.find(l => l.id === b.locationId)?.name || 'Another Location';
                    return (
                      <p key={b.id} className="text-[11px]">
                        <strong>{trucks[formTruckId]?.name || 'Selected truck'}</strong> is already scheduled at <strong>{bLoc}</strong> (Parking Spot #{b.spotNumber || 1}) from {formatTime12h(b.startTime)} to {formatTime12h(b.endTime)}.
                      </p>
                    );
                  })}
                </div>
              )}

              {/* SUPER ADMIN / MANAGER WARNING WHEN SPOT SHIFT DOES NOT EXIST (ONLY WHEN PARKING SPOT IS NOT LOCKED BY AN EXISTING BOOKING) */}
              {showMissingShiftOverrideWarning && activeModalStallBlockers.length === 0 && (
                <div className="p-3.5 rounded-2xl bg-rose-950 text-rose-100 border-2 border-rose-500 shadow-lg space-y-2.5 animate-in fade-in">
                  <div className="flex items-start gap-2.5">
                    <AlertTriangle className="h-5 w-5 text-amber-400 shrink-0 mt-0.5" />
                    <div className="space-y-1">
                      <span className="text-xs font-black uppercase tracking-wide text-amber-300 block">
                        Warning: Spot Shift Does Not Exist
                      </span>
                      <p className="text-[11px] text-rose-100/90 leading-relaxed">
                        A spot shift has not been created in the <strong>Shift & Pricing Coordinator</strong> for <strong>Parking Spot #{formSpotNumber}</strong> on <strong>{formDate}</strong>. Do you want to override this lock and book this spot anyway?
                      </p>
                    </div>
                  </div>
                  <div className="flex items-center justify-end gap-2">
                    <button
                      type="button"
                      onClick={() => setShowMissingShiftOverrideWarning(false)}
                      className="px-3 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 font-bold text-xs cursor-pointer"
                    >
                      Cancel
                    </button>
                    <button
                      type="button"
                      disabled={isSubmitting || activeModalStallBlockers.length > 0 || activeModalTruckBlockers.length > 0}
                      onClick={() => executeSaveAdd(true)}
                      className="px-4 py-1.5 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-black text-xs shadow-md transition-all flex items-center gap-1.5 disabled:opacity-50 cursor-pointer"
                    >
                      <ShieldCheck className="h-4 w-4" />
                      <span>{isSubmitting ? 'Overriding...' : 'Override & Book Spot'}</span>
                    </button>
                  </div>
                </div>
              )}

              <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-100 dark:border-slate-800">
                <button
                  type="button"
                  onClick={() => setIsAddModalOpen(false)}
                  className="px-4 py-2 text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-xl font-bold cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSubmitting || showMissingShiftOverrideWarning || activeModalStallBlockers.length > 0 || activeModalTruckBlockers.length > 0}
                  className="px-5 py-2 bg-indigo-600 hover:bg-indigo-500 text-white rounded-xl font-extrabold transition-all shadow-md disabled:opacity-50 cursor-pointer"
                >
                  {isSubmitting ? 'Saving Shift...' : 'Save Shift Assignment'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ================================================================ */}
      {/* MODAL 2: EDIT SHIFT ASSIGNMENT MODAL                             */}
      {/* ================================================================ */}
      {isEditModalOpen && selectedScheduleForEdit && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/70 backdrop-blur-sm animate-in fade-in">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl p-6 max-w-lg w-full shadow-2xl space-y-5">
            <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-3">
              <div className="flex items-center gap-2">
                <Edit2 className="h-5 w-5 text-indigo-600 dark:text-indigo-400" />
                <h3 className="text-lg font-black text-slate-900 dark:text-white">
                  Edit Shift Assignment
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setIsEditModalOpen(false)}
                className="text-slate-400 hover:text-slate-600 cursor-pointer"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form onSubmit={handleSaveEdit} className="space-y-4 text-xs">
              <div>
                <label className="text-[10px] font-black uppercase tracking-wider text-slate-400 block mb-1">
                  Food Truck Vendor *
                </label>
                <select
                  value={formTruckId}
                  onChange={(e) => setFormTruckId(e.target.value)}
                  className="w-full py-2 px-3 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl font-bold text-slate-900 dark:text-white focus:ring-2 focus:ring-indigo-500"
                  required
                >
                  {allTrucksList.map(t => (
                    <option key={t.id} value={t.id}>{t.name} ({t.cuisine || 'Food Truck'})</option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-[10px] font-black uppercase tracking-wider text-slate-400 block mb-1">
                    Property Location *
                  </label>
                  <select
                    value={formLocationId}
                    onChange={(e) => setFormLocationId(e.target.value)}
                    className="w-full py-2 px-3 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl font-bold text-slate-900 dark:text-white focus:ring-2 focus:ring-indigo-500"
                    required
                  >
                    {locations.map(l => (
                      <option key={l.id} value={l.id}>{l.name}</option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="text-[10px] font-black uppercase tracking-wider text-slate-400 block mb-1">
                    Parking Spot # *
                  </label>
                  <select
                    value={formSpotNumber}
                    onChange={(e) => setFormSpotNumber(Number(e.target.value))}
                    className="w-full py-2 px-3 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl font-bold text-slate-900 dark:text-white focus:ring-2 focus:ring-indigo-500"
                  >
                    {Array.from({ length: activeSpotsCount }, (_, i) => i + 1).map(num => (
                      <option key={num} value={num}>Parking Spot #{num}</option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <label className="text-[10px] font-black uppercase tracking-wider text-slate-400 block mb-1">
                  Service Date *
                </label>
                <input
                  type="date"
                  value={formDate}
                  min={todayStr}
                  onChange={(e) => setFormDate(e.target.value)}
                  className="w-full py-2 px-3 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl font-bold text-slate-900 dark:text-white focus:ring-2 focus:ring-indigo-500"
                  required
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-[10px] font-black uppercase tracking-wider text-slate-400 block mb-1">
                    Start Time *
                  </label>
                  <input
                    type="time"
                    value={formStartTime}
                    onChange={(e) => setFormStartTime(e.target.value)}
                    className="w-full py-2 px-3 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl font-bold text-slate-900 dark:text-white focus:ring-2 focus:ring-indigo-500"
                    required
                  />
                </div>
                <div>
                  <label className="text-[10px] font-black uppercase tracking-wider text-slate-400 block mb-1">
                    End Time *
                  </label>
                  <input
                    type="time"
                    value={formEndTime}
                    onChange={(e) => setFormEndTime(e.target.value)}
                    className="w-full py-2 px-3 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl font-bold text-slate-900 dark:text-white focus:ring-2 focus:ring-indigo-500"
                    required
                  />
                </div>
              </div>

              <div>
                <label className="text-[10px] font-black uppercase tracking-wider text-slate-400 block mb-1">
                  Shift Notes
                </label>
                <textarea
                  rows={2}
                  value={formNotes}
                  onChange={(e) => setFormNotes(e.target.value)}
                  className="w-full py-2 px-3 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl font-medium text-slate-900 dark:text-white focus:ring-2 focus:ring-indigo-500"
                />
              </div>

              {activeModalStallBlockers.length > 0 && (
                <div className="p-3.5 rounded-2xl bg-rose-950 text-rose-100 border-2 border-rose-500 shadow-lg space-y-2 animate-in fade-in">
                  <div className="flex items-start gap-2">
                    <AlertTriangle className="h-4 w-4 text-rose-400 shrink-0 mt-0.5" />
                    <div className="space-y-1 flex-1">
                      <span className="text-xs font-black uppercase text-rose-300 block">
                        Parking Spot #{formSpotNumber} Already Booked — Cannot Override
                      </span>
                      <p className="text-[11px] text-rose-100/90">
                        Cancel or remove the occupying truck before moving this shift into Parking Spot #{formSpotNumber}:
                      </p>
                      {activeModalStallBlockers.map(blocker => (
                        <div key={blocker.id} className="p-2 rounded-xl bg-rose-900/70 border border-rose-700 flex items-center justify-between gap-2">
                          <span>
                            <strong>{blocker.eventName || trucks[blocker.truckId]?.name || 'Truck'}</strong> ({formatTime12h(blocker.startTime)} - {formatTime12h(blocker.endTime)})
                          </span>
                          <button
                            type="button"
                            onClick={() => setScheduleToDelete(blocker)}
                            className="px-2 py-1 rounded-lg bg-rose-600 hover:bg-rose-500 text-white text-[10px] font-black cursor-pointer"
                          >
                            Cancel / Remove
                          </button>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>
              )}

              <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-100 dark:border-slate-800">
                <button
                  type="button"
                  onClick={() => setIsEditModalOpen(false)}
                  className="px-4 py-2 text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-xl font-bold cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSubmitting || activeModalStallBlockers.length > 0 || activeModalTruckBlockers.length > 0}
                  className="px-5 py-2 bg-indigo-600 hover:bg-indigo-500 text-white rounded-xl font-extrabold transition-all shadow-md disabled:opacity-50 cursor-pointer"
                >
                  {isSubmitting ? 'Updating...' : 'Update Shift'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ================================================================ */}
      {/* MODAL 3: INSPECT & CONTROL SHIFT POPUP CARD                     */}
      {/* ================================================================ */}
      {inspectSchedule && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/70 backdrop-blur-sm animate-in fade-in">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl p-6 max-w-lg w-full shadow-2xl space-y-5">
            {/* Header: Vendor Name & Cuisine */}
            <div className="flex items-start justify-between pb-3 border-b border-slate-100 dark:border-slate-800">
              <div className="flex items-center gap-3">
                <div className="p-3 rounded-2xl bg-indigo-50 dark:bg-indigo-950 text-indigo-600 dark:text-indigo-400 border border-indigo-200 dark:border-indigo-800 shadow-2xs">
                  <TruckIcon className="w-6 h-6" />
                </div>
                <div>
                  <h3 className="text-lg font-black text-slate-900 dark:text-white">
                    {inspectSchedule.schedule.eventName || inspectSchedule.truck?.name || 'Food Truck Vendor'}
                  </h3>
                  <div className="flex items-center gap-2 mt-0.5">
                    <span className="text-xs text-indigo-600 dark:text-indigo-400 font-bold">
                      {inspectSchedule.truck?.cuisine || 'Gourmet Cuisine'}
                    </span>
                    <span className="text-[10px] text-slate-400">•</span>
                    <span className="text-xs text-slate-500 font-semibold flex items-center gap-1">
                      <MapPin className="h-3 w-3 text-indigo-500" />
                      {inspectSchedule.location?.name || 'Property Hub'}
                    </span>
                  </div>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setInspectSchedule(null)}
                className="p-1.5 rounded-xl hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-400 hover:text-slate-600 cursor-pointer transition-colors"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Auto-Detected Conflict Panel in Inspect Modal */}
            {conflictDetection.byScheduleId[inspectSchedule.schedule.id]?.hasConflict && (
              <div className="p-3.5 rounded-2xl bg-rose-50 dark:bg-rose-950/70 border-2 border-rose-400 dark:border-rose-700 space-y-2 text-xs">
                <div className="flex items-center gap-2 font-black text-rose-900 dark:text-rose-200 uppercase tracking-wide text-[10px]">
                  <AlertTriangle className="h-4 w-4 text-rose-600 dark:text-rose-400 shrink-0" />
                  <span>Auto-Detected Scheduling Conflict</span>
                </div>
                <div className="space-y-1.5">
                  {conflictDetection.byScheduleId[inspectSchedule.schedule.id].stallConflicts.map(c => (
                    <div key={c.id} className="p-2 rounded-xl bg-white dark:bg-slate-900 border border-rose-200 dark:border-rose-800 flex items-center justify-between gap-2">
                      <div>
                        <span className="font-extrabold text-rose-700 dark:text-rose-300 block">
                          Parking Spot #{c.spotNumber || 1} Double-Booked with {c.eventName || trucks[c.truckId]?.name || 'Truck'}
                        </span>
                        <span className="text-[10px] text-slate-500">
                          {formatTime12h(c.startTime)} - {formatTime12h(c.endTime)} • Status: {c.status || 'confirmed'}
                          {(isManualUnconfiguredShift(c) || c.superAdminOverrideConfirmed) ? ' • Admin Override' : ''}
                        </span>
                      </div>
                      {canManage && (
                        <button
                          type="button"
                          onClick={() => {
                            setInspectSchedule(null);
                            setScheduleToDelete(c);
                          }}
                          className="px-2.5 py-1 rounded-lg bg-rose-600 hover:bg-rose-500 text-white text-[10px] font-black shrink-0 cursor-pointer"
                        >
                          Cancel Other Truck
                        </button>
                      )}
                    </div>
                  ))}
                  {conflictDetection.byScheduleId[inspectSchedule.schedule.id].truckConflicts.map(c => {
                    const otherLoc = locations.find(l => l.id === c.locationId)?.name || 'Another Location';
                    return (
                      <div key={c.id} className="p-2 rounded-xl bg-white dark:bg-slate-900 border border-rose-200 dark:border-rose-800 flex items-center justify-between gap-2">
                        <div>
                          <span className="font-extrabold text-rose-700 dark:text-rose-300 block">
                            Same-Truck Overlap @ {otherLoc} (Parking Spot #{c.spotNumber || 1})
                          </span>
                          <span className="text-[10px] text-slate-500">
                            {formatTime12h(c.startTime)} - {formatTime12h(c.endTime)} • Status: {c.status || 'confirmed'}
                          </span>
                        </div>
                        {canManage && (
                          <button
                            type="button"
                            onClick={() => {
                              setInspectSchedule(null);
                              setScheduleToDelete(c);
                            }}
                            className="px-2.5 py-1 rounded-lg bg-rose-600 hover:bg-rose-500 text-white text-[10px] font-black shrink-0 cursor-pointer"
                          >
                            Remove Overlap
                          </button>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            {isManualUnconfiguredShift(inspectSchedule.schedule) && (
              <div className="p-3.5 rounded-2xl bg-amber-50 dark:bg-amber-950/60 border border-amber-300 dark:border-amber-700/80 flex items-start gap-2.5 text-xs">
                <ShieldAlert className="h-4 w-4 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
                <div className="space-y-0.5">
                  <span className="font-black text-amber-950 dark:text-amber-200 uppercase tracking-wide text-[10px] block">
                    Manual Admin Assignment • No Coordinator Spot Configured
                  </span>
                  <p className="text-[11px] text-amber-900/90 dark:text-amber-300/90 leading-relaxed">
                    This shift was manually assigned by an admin on <strong>{inspectSchedule.schedule.date}</strong> at <strong>{inspectSchedule.location?.name || 'this location'}</strong> (Parking Spot #{inspectSchedule.schedule.spotNumber || 1}) without an underlying spot configured in the Shift &amp; Pricing Coordinator.
                  </p>
                </div>
              </div>
            )}

            {/* Quick Metadata & Control Grid */}
            <div className="grid grid-cols-2 gap-3 text-xs">
              <div className="p-3.5 rounded-2xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700">
                <label className="text-[10px] font-black uppercase tracking-wider text-slate-400 block mb-1">Service Date</label>
                {canManage ? (
                  <input
                    type="date"
                    value={inspectSchedule.schedule.date}
                    min={todayStr}
                    onChange={(e) => handleQuickDateChange(inspectSchedule.schedule.id, e.target.value)}
                    className="w-full py-1 px-2 bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-xl font-bold text-slate-900 dark:text-white text-xs focus:ring-2 focus:ring-indigo-500 cursor-pointer"
                  />
                ) : (
                  <span className="font-extrabold text-slate-900 dark:text-white text-sm block">{inspectSchedule.schedule.date}</span>
                )}
              </div>

              {/* Parking Spot Reassign Dropdown */}
              <div className="p-3.5 rounded-2xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700">
                <label className="text-[10px] font-black uppercase tracking-wider text-slate-400 block mb-1">Parking Spot Allocation</label>
                {canManage ? (
                  <select
                    value={inspectSchedule.schedule.spotNumber || 1}
                    onChange={(e) => handleQuickSpotChange(inspectSchedule.schedule.id, Number(e.target.value))}
                    className="w-full py-1 px-2 bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-xl font-black text-indigo-600 dark:text-indigo-400 text-xs focus:ring-2 focus:ring-indigo-500 cursor-pointer"
                  >
                    {Array.from({ length: inspectSchedule.location?.maxTruckCapacity || 4 }, (_, i) => i + 1).map(num => (
                      <option key={num} value={num}>Parking Spot #{num}</option>
                    ))}
                  </select>
                ) : (
                  <span className="font-black text-indigo-600 dark:text-indigo-400 text-sm block">Parking Spot #{inspectSchedule.schedule.spotNumber || 1}</span>
                )}
              </div>

              {/* Shift Hours & Preset Switcher */}
              <div className="p-3.5 rounded-2xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 col-span-2 space-y-2">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <span className="text-[10px] font-black uppercase tracking-wider text-slate-400">Shift Time Block</span>
                    {canManage && (
                      <button
                        type="button"
                        onClick={() => setIsPresetModalOpen(true)}
                        className="text-[10px] font-bold text-indigo-600 dark:text-indigo-400 hover:underline flex items-center gap-0.5 cursor-pointer"
                        title="Edit Fast Shift Presets"
                      >
                        <SlidersHorizontal className="w-3 h-3" />
                        Presets
                      </button>
                    )}
                  </div>
                  <span className="font-extrabold text-indigo-600 dark:text-indigo-400 text-xs">{formatTime12h(inspectSchedule.schedule.startTime)} - {formatTime12h(inspectSchedule.schedule.endTime)}</span>
                </div>

                {canManage && (
                  <>
                    <div className="flex flex-wrap items-center gap-1.5 pt-1 border-t border-slate-200/60 dark:border-slate-700/60">
                      {shiftPresets.filter(p => p.start).map(preset => (
                        <button
                          key={preset.label}
                          type="button"
                          onClick={() => handleQuickTimeChange(inspectSchedule.schedule.id, preset.start, preset.end)}
                          className={`px-2 py-0.5 rounded-lg text-[10px] font-bold transition-all cursor-pointer ${
                            inspectSchedule.schedule.startTime === preset.start && inspectSchedule.schedule.endTime === preset.end
                              ? 'bg-indigo-600 text-white shadow-2xs'
                              : 'bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-300 border border-slate-200 dark:border-slate-700 hover:border-indigo-400'
                          }`}
                        >
                          {preset.icon} {preset.label} ({preset.display || `${formatTime12h(preset.start)} - ${formatTime12h(preset.end)}`})
                        </button>
                      ))}
                    </div>

                    <div className="grid grid-cols-2 gap-2 pt-1 border-t border-slate-200/60 dark:border-slate-700/60">
                      <div>
                        <span className="text-[9px] font-bold text-slate-400 block mb-0.5">Start Time</span>
                        <input
                          type="time"
                          value={inspectSchedule.schedule.startTime}
                          onChange={(e) => handleQuickTimeChange(inspectSchedule.schedule.id, e.target.value, inspectSchedule.schedule.endTime)}
                          className="w-full py-1 px-2 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg text-xs font-bold text-slate-900 dark:text-white"
                        />
                      </div>
                      <div>
                        <span className="text-[9px] font-bold text-slate-400 block mb-0.5">End Time</span>
                        <input
                          type="time"
                          value={inspectSchedule.schedule.endTime}
                          onChange={(e) => handleQuickTimeChange(inspectSchedule.schedule.id, inspectSchedule.schedule.startTime, e.target.value)}
                          className="w-full py-1 px-2 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg text-xs font-bold text-slate-900 dark:text-white"
                        />
                      </div>
                    </div>
                  </>
                )}
              </div>
            </div>

            {/* Quick Notes Editor */}
            <div className="p-3.5 rounded-2xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 text-xs space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-[10px] font-black uppercase tracking-wider text-slate-400">Special Instructions & Shift Notes</span>
                {canManage && (
                  <button
                    type="button"
                    onClick={() => handleQuickNotesChange(inspectSchedule.schedule.id, inspectNotesDraft)}
                    className="text-[10px] font-extrabold text-indigo-600 dark:text-indigo-400 hover:underline cursor-pointer"
                  >
                    Save Notes
                  </button>
                )}
              </div>
              {canManage ? (
                <textarea
                  rows={2}
                  value={inspectNotesDraft}
                  onChange={(e) => setInspectNotesDraft(e.target.value)}
                  placeholder="Add special instructions, electrical requirements, or parking notes..."
                  className="w-full p-2 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl text-xs font-medium text-slate-900 dark:text-white focus:ring-2 focus:ring-indigo-500"
                />
              ) : (
                <p className="text-xs text-slate-600 dark:text-slate-300 italic">
                  {inspectSchedule.schedule.notes || 'No notes provided for this shift.'}
                </p>
              )}
            </div>

            {/* Contact Vendor Bar */}
            {inspectSchedule.truck?.phone && (
              <div className="flex items-center justify-between p-3 rounded-2xl bg-indigo-50/50 dark:bg-indigo-950/30 border border-indigo-200/50 dark:border-indigo-800/50 text-xs text-slate-700 dark:text-slate-300">
                <div className="flex items-center gap-2">
                  <Phone className="w-4 h-4 text-indigo-500 shrink-0" />
                  <span>Phone: <strong className="text-slate-900 dark:text-white">{inspectSchedule.truck.phone}</strong></span>
                </div>
                <a
                  href={`tel:${inspectSchedule.truck.phone}`}
                  className="px-2.5 py-1 bg-indigo-600 text-white rounded-lg text-[10px] font-extrabold hover:bg-indigo-500 transition-colors"
                >
                  Call Vendor
                </a>
              </div>
            )}

            {/* Control Bar: Status Toggles, Full Edit & Remove */}
            {canManage && (
              <div className="pt-3 border-t border-slate-100 dark:border-slate-800 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[10px] font-black uppercase tracking-wider text-slate-400">Update Status:</span>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => handleQuickStatusChange(inspectSchedule.schedule.id, 'confirmed')}
                      className={`px-3 py-1.5 rounded-xl text-xs font-black transition-all cursor-pointer ${
                        (inspectSchedule.schedule.status as string) === 'confirmed' || (inspectSchedule.schedule.status as string) === 'approved'
                          ? 'bg-emerald-600 text-white shadow-xs'
                          : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 hover:bg-emerald-50 dark:hover:bg-emerald-950/50 hover:text-emerald-600'
                      }`}
                    >
                      Approved
                    </button>
                    <button
                      type="button"
                      onClick={() => handleQuickStatusChange(inspectSchedule.schedule.id, 'pending')}
                      className={`px-3 py-1.5 rounded-xl text-xs font-black transition-all cursor-pointer ${
                        (inspectSchedule.schedule.status as string) === 'pending' || (inspectSchedule.schedule.status as string) === 'pending_approval'
                          ? 'bg-amber-500 text-white shadow-xs'
                          : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 hover:bg-amber-50 dark:hover:bg-amber-950/50 hover:text-amber-600'
                      }`}
                    >
                      Pending
                    </button>
                    <button
                      type="button"
                      onClick={() => handleQuickStatusChange(inspectSchedule.schedule.id, 'rejected')}
                      className={`px-3 py-1.5 rounded-xl text-xs font-black transition-all cursor-pointer ${
                        (inspectSchedule.schedule.status as string) === 'rejected' || (inspectSchedule.schedule.status as string) === 'declined'
                          ? 'bg-rose-600 text-white shadow-xs'
                          : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 hover:bg-rose-50 dark:hover:bg-rose-950/50 hover:text-rose-600'
                      }`}
                    >
                      Declined
                    </button>
                  </div>
                </div>

                <div className="flex items-center justify-between gap-2 pt-2 border-t border-slate-100 dark:border-slate-800">
                  <button
                    type="button"
                    onClick={() => {
                      setInspectSchedule(null);
                      handleOpenEditModal(inspectSchedule.schedule);
                    }}
                    className="flex-1 py-2 bg-indigo-50 hover:bg-indigo-100 dark:bg-indigo-950 dark:hover:bg-indigo-900 text-indigo-700 dark:text-indigo-300 rounded-xl text-xs font-extrabold transition-all cursor-pointer border border-indigo-200 dark:border-indigo-800 flex items-center justify-center gap-1.5"
                  >
                    <Edit2 className="w-3.5 h-3.5" /> Full Edit Modal
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      const s = inspectSchedule.schedule;
                      setInspectSchedule(null);
                      setScheduleToDelete(s);
                    }}
                    className="py-2 px-3 bg-rose-50 hover:bg-rose-100 dark:bg-rose-950 dark:hover:bg-rose-900 text-rose-600 dark:text-rose-400 rounded-xl text-xs font-extrabold transition-all cursor-pointer border border-rose-200 dark:border-rose-800 flex items-center justify-center gap-1.5"
                  >
                    <Trash2 className="w-3.5 h-3.5" /> Remove
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* ================================================================ */}
      {/* MODAL 4: DELETE SHIFT CONFIRMATION                               */}
      {/* ================================================================ */}
      {scheduleToDelete && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/70 backdrop-blur-sm animate-in fade-in">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl p-6 max-w-md w-full shadow-2xl space-y-4">
            <div className="flex items-center gap-3 text-rose-600">
              <AlertTriangle className="h-6 w-6" />
              <h3 className="text-base font-black text-slate-900 dark:text-white">
                Remove Shift Assignment?
              </h3>
            </div>
            <p className="text-xs text-slate-600 dark:text-slate-400">
              Are you sure you want to remove this shift assignment for Parking Spot #{scheduleToDelete.spotNumber || 1} on {scheduleToDelete.date}? This action cannot be undone.
            </p>
            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setScheduleToDelete(null)}
                className="px-4 py-2 text-xs font-bold text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-xl cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleDeleteSchedule}
                disabled={deleting}
                className="px-5 py-2 text-xs font-extrabold text-white bg-rose-600 hover:bg-rose-500 rounded-xl shadow-md disabled:opacity-50 cursor-pointer"
              >
                {deleting ? 'Removing...' : 'Confirm Remove'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ================================================================ */}
      {/* MODAL 5: INTERACTIVE PARKING SPOT DETAIL POPUP WINDOW            */}
      {/* ================================================================ */}
      {inspectedSpot && (() => {
        const spotLoc = locations.find(l => l.id === inspectedSpot.locationId);
        const spotCapacity = spotLoc?.maxTruckCapacity || spotLoc?.totalSpots || 4;
        const spotDateStr = inspectedSpot.dateStr;
        const spotNum = inspectedSpot.spotNumber;
        const hasPower = (spotLoc?.has50AmpPower ?? spotLoc?.amenities?.has50AmpPower) || (spotLoc?.has30AmpPower ?? spotLoc?.amenities?.has30AmpPower);

        const spotSchedules = allSchedules
          .filter(
            s =>
              !isCateringOrRfpScheduleRecord(s.id, s) &&
              s.locationId === inspectedSpot.locationId &&
              s.date === spotDateStr &&
              (s.spotNumber || 1) === spotNum
          )
          .sort((a, b) => (a.startTime || '').localeCompare(b.startTime || ''));

        const activeSpotSchedules = spotSchedules.filter(s => isActiveScheduleStatus(s.status));
        const coordSpots = getStallCoordinatorSpots(inspectedSpot.locationId, spotDateStr, spotNum);
        const spotHasCoordinatorConfig =
          Boolean(spotLoc?.isGhost) ||
          coordSpots.length > 0 ||
          hasCoordinatorSpot(inspectedSpot.locationId, spotDateStr, spotNum);

        const openCoordSpots = coordSpots.filter(
          cs =>
            !activeSpotSchedules.some(sched =>
              doShiftsOverlap(cs.startTime, cs.endTime, sched.startTime, sched.endTime)
            )
        );

        const overrideSchedules = spotSchedules.filter(
          s => isManualUnconfiguredShift(s) || Boolean(s.superAdminOverrideConfirmed)
        );
        const regularSchedules = spotSchedules.filter(
          s => !isManualUnconfiguredShift(s) && !s.superAdminOverrideConfirmed
        );

        const conflictingSchedules = spotSchedules.filter(
          s => conflictDetection.byScheduleId[s.id]?.hasConflict
        );

        const renderExpandedShiftCard = (s: Schedule) => {
          const truck = trucks[s.truckId];
          const isConfirmed = (s.status as string) === 'confirmed' || (s.status as string) === 'approved';
          const isPending = (s.status as string) === 'pending' || (s.status as string) === 'pending_approval';
          const isManualOverride = isManualUnconfiguredShift(s) || Boolean(s.superAdminOverrideConfirmed);
          const conflictInfo = conflictDetection.byScheduleId[s.id];
          const hasCardConflict = Boolean(conflictInfo?.hasConflict);

          return (
            <div
              key={s.id}
              className={`p-4 rounded-2xl border transition-all shadow-xs bg-white dark:bg-slate-900 space-y-3 ${
                hasCardConflict
                  ? 'border-rose-400 dark:border-rose-600 border-l-4 border-l-rose-600 bg-rose-50/30 dark:bg-rose-950/30 ring-1 ring-rose-400/40'
                  : isManualOverride
                  ? 'border-amber-300 dark:border-amber-700 border-l-4 border-l-amber-500 bg-amber-50/20 dark:bg-amber-950/20'
                  : isConfirmed
                  ? 'border-emerald-200 dark:border-emerald-800/80 border-l-4 border-l-emerald-500'
                  : isPending
                  ? 'border-amber-200 dark:border-amber-800/80 border-l-4 border-l-amber-500'
                  : 'border-rose-200 dark:border-rose-800/80 border-l-4 border-l-rose-500'
              }`}
            >
              {/* Top Row: Time Window & Status Badge */}
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-indigo-50 dark:bg-indigo-950 text-indigo-700 dark:text-indigo-300 text-xs font-black">
                    <Clock className="h-3.5 w-3.5" />
                    {formatTime12h(s.startTime)} - {formatTime12h(s.endTime)}
                  </span>
                  {isManualOverride && (
                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-amber-100 dark:bg-amber-950 text-amber-800 dark:text-amber-300 border border-amber-300 dark:border-amber-700 text-[10px] font-black uppercase">
                      <ShieldAlert className="h-3 w-3 text-amber-600 dark:text-amber-400" />
                      Super Admin Override
                    </span>
                  )}
                </div>

                <span className={`px-2.5 py-0.5 rounded-full text-[10px] font-black uppercase ${
                  isConfirmed
                    ? 'bg-emerald-100 dark:bg-emerald-950 text-emerald-800 dark:text-emerald-300'
                    : isPending
                    ? 'bg-amber-100 dark:bg-amber-950 text-amber-800 dark:text-amber-300'
                    : 'bg-rose-100 dark:bg-rose-950 text-rose-800 dark:text-rose-300'
                }`}>
                  {s.status || 'confirmed'}
                </span>
              </div>

              {/* Truck Identity */}
              <div className="flex items-start justify-between gap-3">
                <div>
                  <div className="font-black text-sm text-slate-900 dark:text-white flex items-center gap-2">
                    <TruckIcon className="h-4 w-4 text-amber-500 shrink-0" />
                    <span>{s.eventName || truck?.name || 'Food Truck'}</span>
                  </div>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                    {truck?.cuisine || 'Gourmet Cuisine'}{truck?.phone ? ` • ${truck.phone}` : ''}
                  </p>
                </div>

                <button
                  type="button"
                  onClick={() => setInspectSchedule({ schedule: s, truck, location: spotLoc })}
                  className="px-2.5 py-1 rounded-lg bg-slate-100 hover:bg-indigo-50 dark:bg-slate-800 dark:hover:bg-indigo-950 text-slate-700 hover:text-indigo-600 dark:text-slate-300 dark:hover:text-indigo-400 text-[11px] font-bold transition-colors cursor-pointer shrink-0"
                >
                  Inspect Shift
                </button>
              </div>

              {/* Expanded Conflict Details Box (Full Unwrapped Readability) */}
              {hasCardConflict && conflictInfo && (
                <div className="p-3 rounded-xl bg-rose-100/90 dark:bg-rose-950/90 border border-rose-300 dark:border-rose-700 text-rose-950 dark:text-rose-100 space-y-2 text-xs">
                  <div className="flex items-center gap-1.5 font-black uppercase tracking-wider text-rose-700 dark:text-rose-300 text-[10px]">
                    <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
                    <span>
                      {conflictInfo.stallConflicts.length > 0 && conflictInfo.truckConflicts.length > 0
                        ? 'Parking Spot Double-Booking & Cross-Location Truck Conflict'
                        : conflictInfo.stallConflicts.length > 0
                        ? 'Parking Spot Double-Booked'
                        : 'Same-Truck Simultaneous Location Conflict'}
                    </span>
                  </div>

                  {conflictInfo.stallConflicts.map(c => (
                    <div key={c.id} className="p-2 rounded-lg bg-white/90 dark:bg-slate-900/90 border border-rose-200 dark:border-rose-800 flex flex-wrap items-center justify-between gap-2">
                      <div className="text-[11px] leading-relaxed">
                        Overlaps with <strong>{c.eventName || trucks[c.truckId]?.name || 'Food Truck'}</strong> in <strong>Parking Spot #{c.spotNumber || 1}</strong> ({formatTime12h(c.startTime)} - {formatTime12h(c.endTime)}, {c.status || 'confirmed'})
                      </div>
                      {canManage && (
                        <button
                          type="button"
                          onClick={() => setScheduleToDelete(c)}
                          className="px-2.5 py-1 rounded-lg bg-rose-600 hover:bg-rose-500 text-white text-[10px] font-black cursor-pointer shrink-0"
                        >
                          Cancel Conflicting Truck
                        </button>
                      )}
                    </div>
                  ))}

                  {conflictInfo.truckConflicts.map(c => {
                    const otherLoc = locations.find(l => l.id === c.locationId)?.name || 'Another Location';
                    return (
                      <div key={c.id} className="p-2 rounded-lg bg-white/90 dark:bg-slate-900/90 border border-rose-200 dark:border-rose-800 flex flex-wrap items-center justify-between gap-2">
                        <div className="text-[11px] leading-relaxed">
                          Same truck also booked at <strong>{otherLoc}</strong> (<strong>Parking Spot #{c.spotNumber || 1}</strong>, {formatTime12h(c.startTime)} - {formatTime12h(c.endTime)})
                        </div>
                        {canManage && (
                          <button
                            type="button"
                            onClick={() => setScheduleToDelete(c)}
                            className="px-2.5 py-1 rounded-lg bg-rose-600 hover:bg-rose-500 text-white text-[10px] font-black cursor-pointer shrink-0"
                          >
                            Remove Other Booking
                          </button>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}

              {s.notes && (
                <p className="text-xs text-slate-600 dark:text-slate-300 italic bg-slate-50 dark:bg-slate-800/60 p-2.5 rounded-xl border border-slate-100 dark:border-slate-800">
                  "{s.notes}"
                </p>
              )}

              {/* Direct Interactive Shift Controls */}
              {canManage && (
                <div className="pt-2.5 border-t border-slate-100 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2 text-xs">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="text-[10px] font-extrabold text-slate-400 uppercase mr-1">Move to:</span>
                    <select
                      value={s.spotNumber || 1}
                      onChange={(e) => {
                        const targetSpot = Number(e.target.value);
                        handleQuickSpotChange(s.id, targetSpot);
                      }}
                      className="py-1 px-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg font-bold text-indigo-600 dark:text-indigo-400 text-[11px] cursor-pointer"
                    >
                      {Array.from({ length: spotCapacity }, (_, i) => i + 1).map(n => (
                        <option key={n} value={n}>Parking Spot #{n}</option>
                      ))}
                    </select>

                    <button
                      type="button"
                      onClick={() => handleQuickStatusChange(s.id, 'confirmed')}
                      className={`px-2 py-1 rounded-lg text-[10px] font-black cursor-pointer ${
                        isConfirmed
                          ? 'bg-emerald-600 text-white'
                          : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-emerald-50 hover:text-emerald-700'
                      }`}
                    >
                      Approve
                    </button>
                    <button
                      type="button"
                      onClick={() => handleQuickStatusChange(s.id, 'pending')}
                      className={`px-2 py-1 rounded-lg text-[10px] font-black cursor-pointer ${
                        isPending
                          ? 'bg-amber-500 text-white'
                          : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-amber-50 hover:text-amber-700'
                      }`}
                    >
                      Pending
                    </button>
                  </div>

                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => handleOpenEditModal(s)}
                      className="px-2.5 py-1 rounded-lg bg-indigo-50 hover:bg-indigo-100 dark:bg-indigo-950 dark:hover:bg-indigo-900 text-indigo-700 dark:text-indigo-300 font-bold text-[11px] flex items-center gap-1 cursor-pointer"
                    >
                      <Edit2 className="h-3 w-3" /> Edit Shift
                    </button>
                    <button
                      type="button"
                      onClick={() => setScheduleToDelete(s)}
                      className="px-2.5 py-1 rounded-lg bg-rose-50 hover:bg-rose-100 dark:bg-rose-950 dark:hover:bg-rose-900 text-rose-600 dark:text-rose-400 font-bold text-[11px] flex items-center gap-1 cursor-pointer"
                    >
                      <Trash2 className="h-3 w-3" /> Cancel / Remove
                    </button>
                  </div>
                </div>
              )}
            </div>
          );
        };

        return (
          <div
            onClick={() => setInspectedSpot(null)}
            className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/75 backdrop-blur-sm animate-in fade-in"
          >
            <div
              onClick={(e) => e.stopPropagation()}
              className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl p-6 max-w-4xl w-full max-h-[90vh] overflow-y-auto shadow-2xl space-y-6"
            >
              {/* Popup Header */}
              <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4 pb-4 border-b border-slate-200 dark:border-slate-800">
                <div className="space-y-1.5">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-black uppercase tracking-wider bg-indigo-600 text-white shadow-2xs">
                      <Square className="h-3.5 w-3.5" />
                      Parking Spot #{spotNum}
                    </span>
                    <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-bold bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 border border-slate-200 dark:border-slate-700">
                      <MapPin className="h-3.5 w-3.5 text-indigo-500" />
                      {spotLoc?.name || 'Location'}
                    </span>
                    <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-bold bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 border border-slate-200 dark:border-slate-700">
                      <CalendarIcon className="h-3.5 w-3.5 text-indigo-500" />
                      {new Date(spotDateStr + 'T00:00:00').toLocaleDateString('en-US', {
                        weekday: 'short',
                        month: 'short',
                        day: 'numeric',
                        year: 'numeric'
                      })}
                    </span>
                    <span className="text-xs font-semibold text-slate-500 dark:text-slate-400">
                      {hasPower ? '⚡ 50A/30A Shore Power' : 'Standard Parking Spot'}
                    </span>
                  </div>
                  <h3 className="text-xl font-black text-slate-900 dark:text-white">
                    Parking Spot #{spotNum} — Shift &amp; Conflict Inspector
                  </h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    {spotLoc?.address || 'Property Location'} • Switch parking spots below or manage shifts and conflicts directly.
                  </p>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  {canManage && (
                    <button
                      type="button"
                      onClick={() => {
                        const nextOpen = openCoordSpots[0];
                        handleOpenAddModal(
                          inspectedSpot.locationId,
                          spotNum,
                          spotDateStr,
                          nextOpen?.startTime,
                          nextOpen?.endTime
                        );
                      }}
                      className="px-4 py-2 bg-indigo-600 hover:bg-indigo-500 text-white rounded-xl text-xs font-black transition-all shadow-sm flex items-center gap-1.5 cursor-pointer"
                    >
                      <Plus className="h-4 w-4" />
                      <span>Assign Shift to Parking Spot #{spotNum}</span>
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => setInspectedSpot(null)}
                    className="p-2 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-white transition-colors cursor-pointer"
                    title="Close window"
                  >
                    <X className="h-5 w-5" />
                  </button>
                </div>
              </div>

              {/* Quick Parking Spot Switcher Bar */}
              <div className="flex flex-wrap items-center justify-between gap-3 p-3 rounded-2xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-800">
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="text-[10px] font-black uppercase tracking-wider text-slate-400 mr-1">
                    Jump to Spot:
                  </span>
                  {Array.from({ length: spotCapacity }, (_, idx) => idx + 1).map(n => {
                    const nScheds = allSchedules.filter(
                      s => s.locationId === inspectedSpot.locationId && s.date === spotDateStr && (s.spotNumber || 1) === n
                    );
                    const nHasConflict = nScheds.some(s => conflictDetection.byScheduleId[s.id]?.hasConflict);
                    const isSelected = n === spotNum;

                    return (
                      <button
                        key={n}
                        type="button"
                        onClick={() =>
                          setInspectedSpot({
                            locationId: inspectedSpot.locationId,
                            spotNumber: n,
                            dateStr: spotDateStr
                          })
                        }
                        className={`px-3 py-1.5 rounded-xl text-xs font-extrabold border transition-all flex items-center gap-1.5 cursor-pointer ${
                          isSelected
                            ? 'bg-indigo-600 text-white border-indigo-600 shadow-xs'
                            : nHasConflict
                            ? 'bg-rose-50 dark:bg-rose-950/70 text-rose-800 dark:text-rose-200 border-rose-300 dark:border-rose-700 hover:bg-rose-100'
                            : 'bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:border-indigo-400'
                        }`}
                      >
                        <span>Parking Spot #{n}</span>
                        <span className={`px-1.5 py-0.2 rounded-full text-[9px] font-black ${
                          isSelected
                            ? 'bg-indigo-800 text-white'
                            : nHasConflict
                            ? 'bg-rose-600 text-white'
                            : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400'
                        }`}>
                          {nScheds.length}
                        </span>
                      </button>
                    );
                  })}
                </div>

                <div className="flex items-center gap-2 text-xs font-bold text-slate-500">
                  <span>{spotSchedules.length} Booked Shift{spotSchedules.length === 1 ? '' : 's'}</span>
                  <span>•</span>
                  <span className="text-emerald-600 dark:text-emerald-400">{openCoordSpots.length} Open Slot{openCoordSpots.length === 1 ? '' : 's'}</span>
                </div>
              </div>

              {/* Conflict Summary Banner Inside Popup */}
              {conflictingSchedules.length > 0 && (
                <div className="p-4 rounded-2xl bg-rose-50 dark:bg-rose-950/60 border-2 border-rose-400 dark:border-rose-700 space-y-1.5">
                  <div className="flex items-center gap-2 text-xs font-black uppercase tracking-wider text-rose-800 dark:text-rose-200">
                    <AlertTriangle className="h-4 w-4 text-rose-600 dark:text-rose-400 shrink-0" />
                    <span>
                      {conflictingSchedules.length} Conflicting Shift{conflictingSchedules.length > 1 ? 's' : ''} Detected in Parking Spot #{spotNum}
                    </span>
                  </div>
                  <p className="text-xs text-rose-900/90 dark:text-rose-200/90 leading-relaxed">
                    Review the full conflict details on each shift card below. You can reassign a truck to another Parking Spot, edit shift hours, or cancel/remove the conflicting booking directly.
                  </p>
                </div>
              )}

              {/* Dual-Column Detailed Shift Lanes */}
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
                {/* Left Column: Coordinator Spot Shifts */}
                <div className="p-4 rounded-2xl bg-slate-50/70 dark:bg-slate-800/40 border border-slate-200 dark:border-slate-800 space-y-3">
                  <div className="flex items-center justify-between pb-2 border-b border-slate-200 dark:border-slate-700">
                    <div>
                      <span className="text-xs font-black uppercase tracking-wider text-slate-700 dark:text-slate-200 block">
                        Coordinator Spot Shifts
                      </span>
                      <span className="text-[11px] text-slate-500">
                        Standard scheduled shifts &amp; open coordinator slots for Parking Spot #{spotNum}
                      </span>
                    </div>
                    <span className="px-2.5 py-0.5 rounded-full text-[10px] font-black bg-emerald-100 dark:bg-emerald-950 text-emerald-800 dark:text-emerald-300">
                      {regularSchedules.length} Booked • {openCoordSpots.length} Open
                    </span>
                  </div>

                  {regularSchedules.length === 0 && openCoordSpots.length === 0 ? (
                    <div className="p-6 rounded-2xl border border-dashed border-slate-200 dark:border-slate-700 text-center space-y-2">
                      <p className="text-xs font-black text-slate-700 dark:text-slate-300">
                        {spotHasCoordinatorConfig ? 'No Regular Shifts Booked' : 'No Coordinator Shifts Configured'}
                      </p>
                      <p className="text-[11px] text-slate-400">
                        {spotHasCoordinatorConfig
                          ? `Parking Spot #${spotNum} has no active regular bookings for this date.`
                          : `No shifts have been created in the Shift & Pricing Coordinator for Parking Spot #${spotNum} on ${spotDateStr}.`}
                      </p>
                    </div>
                  ) : (
                    <div className="space-y-3">
                      {regularSchedules.map(s => renderExpandedShiftCard(s))}

                      {openCoordSpots.map(coordSpot => (
                        <div
                          key={coordSpot.id}
                          className="p-4 rounded-2xl border-2 border-dashed border-emerald-300 dark:border-emerald-800 bg-emerald-50/40 dark:bg-emerald-950/20 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                        >
                          <div className="space-y-1">
                            <div className="flex items-center gap-2">
                              <span className="px-2 py-0.5 rounded text-[10px] font-black uppercase bg-emerald-100 dark:bg-emerald-950 text-emerald-800 dark:text-emerald-300">
                                Open Coordinator Slot
                              </span>
                              <span className="text-xs font-black text-slate-700 dark:text-slate-200">
                                ${coordSpot.dailyFee || 50} Spot Fee
                              </span>
                            </div>
                            <div className="text-xs font-extrabold text-indigo-600 dark:text-indigo-400 flex items-center gap-1.5">
                              <Clock className="h-3.5 w-3.5" />
                              <span>{formatTime12h(coordSpot.startTime)} - {formatTime12h(coordSpot.endTime)}</span>
                            </div>
                            <p className="text-xs font-semibold text-slate-600 dark:text-slate-400">
                              {coordSpot.shiftName || `Open Shift — Parking Spot #${spotNum}`}
                            </p>
                          </div>

                          {canManage && (
                            <button
                              type="button"
                              onClick={() =>
                                handleOpenAddModal(
                                  inspectedSpot.locationId,
                                  spotNum,
                                  spotDateStr,
                                  coordSpot.startTime,
                                  coordSpot.endTime
                                )
                              }
                              className="px-4 py-2 bg-indigo-600 hover:bg-indigo-500 text-white rounded-xl text-xs font-black transition-all cursor-pointer shrink-0 shadow-xs"
                            >
                              + Assign Truck
                            </button>
                          )}
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                {/* Right Column: Super Admin Overrides */}
                <div className="p-4 rounded-2xl bg-amber-50/40 dark:bg-amber-950/15 border border-amber-200 dark:border-amber-800/70 space-y-3">
                  <div className="flex items-center justify-between pb-2 border-b border-amber-200/70 dark:border-amber-800/70">
                    <div>
                      <span className="text-xs font-black uppercase tracking-wider text-amber-800 dark:text-amber-300 flex items-center gap-1.5">
                        <ShieldAlert className="h-3.5 w-3.5 text-amber-600 dark:text-amber-400" />
                        Super Admin Overrides
                      </span>
                      <span className="text-[11px] text-amber-700/80 dark:text-amber-300/80">
                        Manual assignments on Parking Spot #{spotNum} without an underlying coordinator slot
                      </span>
                    </div>
                    <span className="px-2.5 py-0.5 rounded-full text-[10px] font-black bg-amber-200/80 dark:bg-amber-900 text-amber-900 dark:text-amber-200">
                      {overrideSchedules.length} Active
                    </span>
                  </div>

                  {overrideSchedules.length === 0 ? (
                    <div className="p-6 rounded-2xl border border-dashed border-amber-200 dark:border-amber-800/60 text-center space-y-2">
                      <p className="text-xs font-bold text-slate-600 dark:text-slate-300">
                        No Super Admin Overrides on Parking Spot #{spotNum}
                      </p>
                      <p className="text-[11px] text-slate-400">
                        All shifts on this parking spot follow standard coordinator configuration.
                      </p>
                    </div>
                  ) : (
                    <div className="space-y-3">
                      {overrideSchedules.map(s => renderExpandedShiftCard(s))}
                    </div>
                  )}
                </div>
              </div>
            </div>
          </div>
        );
      })()}

      {/* Fast Shift Preset Editor Modal */}
      <EditFastShiftPresetsModal
        isOpen={isPresetModalOpen}
        onClose={() => setIsPresetModalOpen(false)}
      />
    </div>
  );
}

export default LocationShiftSpotMasterSchedule;
