import React, { useState, useMemo, useEffect } from 'react';
import {
  Truck as TruckIcon,
  MapPin,
  CheckCircle2,
  Clock,
  AlertCircle,
  ShieldCheck,
  Check,
  ChevronDown,
  ChevronUp,
  Plus,
  Settings,
  Trash2,
  X,
  Lock,
  Ban,
  AlertTriangle,
  Search,
  Pencil
} from 'lucide-react';
import { Location, LocationShift, Schedule, Truck, ShiftSchedule } from '../../types';
import { scheduleService, isDateInPast } from '../../services/scheduleService';
import { locationService } from '../../services/locationService';
import { shiftScheduleService } from '../../services/shiftScheduleService';
import { bookableSpotService } from '../../services/bookableSpotService';
import { platformSettingsService, PlatformPricingPolicy } from '../../services/platformSettingsService';
import {
  FastShiftPreset,
  DEFAULT_FAST_SHIFT_PRESETS,
  fastShiftPresetService,
  validateShiftTimeRange
} from '../../services/fastShiftPresetService';
import { EditFastShiftPresetsModal } from '../portal/EditFastShiftPresetsModal';
import { formatTime12h } from '../common/SleekDatePicker';
import { getTimeZoneAbbreviation } from '../../utils/timeUtils';
import { useAuth } from '../../firebase';

// --- TIME & SHIFT HELPERS ---

export function parseTimeToMinutes(timeStr?: string): number {
  if (!timeStr) return 0;
  const clean = timeStr.trim().toLowerCase();
  let hours = 0;
  let minutes = 0;

  if (clean.includes('pm') || clean.includes('am')) {
    const isPm = clean.includes('pm');
    const timePart = clean.replace(/(am|pm)/g, '').trim();
    const parts = timePart.split(':');
    hours = parseInt(parts[0], 10) || 0;
    minutes = parseInt(parts[1], 10) || 0;
    if (isPm && hours < 12) hours += 12;
    if (!isPm && hours === 12) hours = 0;
  } else {
    const parts = clean.split(':');
    hours = parseInt(parts[0], 10) || 0;
    minutes = parseInt(parts[1], 10) || 0;
  }
  return hours * 60 + minutes;
}

export interface ShiftInfo {
  startMin: number;
  endMin: number;
  label: string;
  startFormatted: string;
  endFormatted: string;
  startTime24: string;
  endTime24: string;
  key?: string;
}

export function getShiftRangeMinutes(
  timeSlot: 'lunch' | 'dinner' | 'full_day' | string,
  customShifts?: LocationShift[]
): ShiftInfo {
  if (customShifts && customShifts.length > 0) {
    const found = customShifts.find(
      (s) =>
        s.id === timeSlot ||
        s.timeSlotKey === timeSlot ||
        s.name.toLowerCase() === timeSlot.toLowerCase()
    );
    if (found) {
      const startM = parseTimeToMinutes(found.startTime);
      const endM = parseTimeToMinutes(found.endTime);
      const validEnd = endM > startM ? endM : startM + 180;
      return {
        startMin: startM,
        endMin: validEnd,
        label: found.name,
        startFormatted: found.startTime,
        endFormatted: found.endTime,
        startTime24: found.startTime,
        endTime24: found.endTime,
        key: found.id
      };
    }
  }

  if (timeSlot === 'lunch') {
    return {
      startMin: 11 * 60,
      endMin: 14 * 60 + 30,
      label: 'Lunch',
      startFormatted: '11:00 AM',
      endFormatted: '2:30 PM',
      startTime24: '11:00',
      endTime24: '14:30',
      key: 'lunch'
    };
  }
  if (timeSlot === 'dinner') {
    return {
      startMin: 17 * 60,
      endMin: 21 * 60,
      label: 'Dinner',
      startFormatted: '5:00 PM',
      endFormatted: '9:00 PM',
      startTime24: '17:00',
      endTime24: '21:00',
      key: 'dinner'
    };
  }
  if (timeSlot === 'full_day') {
    return {
      startMin: 10 * 60,
      endMin: 21 * 60,
      label: 'Full Day',
      startFormatted: '10:00 AM',
      endFormatted: '9:00 PM',
      startTime24: '10:00',
      endTime24: '21:00',
      key: 'full_day'
    };
  }

  return {
    startMin: 11 * 60,
    endMin: 15 * 60,
    label: timeSlot || 'Custom Shift',
    startFormatted: '11:00 AM',
    endFormatted: '3:00 PM',
    startTime24: '11:00',
    endTime24: '15:00',
    key: timeSlot
  };
}

export function getScheduleRangeMinutes(s: Schedule): ShiftInfo {
  if (s.targetTimeSlot) {
    const slotLower = s.targetTimeSlot.toLowerCase();
    if (slotLower === 'lunch') return getShiftRangeMinutes('lunch');
    if (slotLower === 'dinner') return getShiftRangeMinutes('dinner');
    if (slotLower === 'full_day' || slotLower === 'fullday') return getShiftRangeMinutes('full_day');
  }

  const startM = parseTimeToMinutes(s.startTime || '11:00');
  const endM = parseTimeToMinutes(s.endTime || '14:30');
  const validEnd = endM > startM ? endM : startM + 210;

  let label = 'Service Shift';
  if (startM >= 10 * 60 && validEnd <= 15 * 60) label = 'Lunch Shift';
  else if (startM >= 16 * 60) label = 'Dinner Shift';
  else if (validEnd - startM >= 8 * 60) label = 'Full Day Shift';

  return {
    startMin: startM,
    endMin: validEnd,
    label,
    startFormatted: s.startTime || '11:00',
    endFormatted: s.endTime || '14:30',
    startTime24: s.startTime || '11:00',
    endTime24: s.endTime || '14:30'
  };
}

export function doShiftRangesOverlap(
  start1: number,
  end1: number,
  start2: number,
  end2: number
): boolean {
  return start1 < end2 && end1 > start2;
}

// --- DATE HELPERS ---

export function formatDateIso(date: Date): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function getTodayIso(): string {
  return formatDateIso(new Date());
}

export function getTomorrowIso(): string {
  const d = new Date();
  d.setDate(d.getDate() + 1);
  return formatDateIso(d);
}

export function getNextDayOfWeekIso(dayOfWeek: number): string {
  const d = new Date();
  const currentDay = d.getDay();
  let distance = dayOfWeek - currentDay;
  if (distance <= 0) distance += 7;
  d.setDate(d.getDate() + distance);
  return formatDateIso(d);
}

export function generateUpcomingDays(count = 14) {
  const days: Array<{
    dateIso: string;
    dateObj: Date;
    dayName: string;
    dayNum: number;
    monthName: string;
    dayOfWeekNum: number;
    isToday: boolean;
  }> = [];
  const today = new Date();
  today.setHours(0, 0, 0, 0);

  const dayNames = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
  const monthNames = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

  for (let i = 0; i < count; i++) {
    const d = new Date(today);
    d.setDate(today.getDate() + i);
    const dateIso = formatDateIso(d);

    days.push({
      dateIso,
      dateObj: d,
      dayName: dayNames[d.getDay()],
      dayNum: d.getDate(),
      monthName: monthNames[d.getMonth()],
      dayOfWeekNum: d.getDay(),
      isToday: i === 0
    });
  }
  return days;
}

const DEFAULT_STANDARD_SHIFTS: LocationShift[] = [
  {
    id: 'lunch',
    name: 'Lunch Shift',
    timeSlotKey: 'lunch',
    startTime: '11:00',
    endTime: '14:30',
    daysOfWeek: [0, 1, 2, 3, 4, 5, 6],
    isActive: true
  },
  {
    id: 'dinner',
    name: 'Dinner Shift',
    timeSlotKey: 'dinner',
    startTime: '17:00',
    endTime: '21:00',
    daysOfWeek: [0, 1, 2, 3, 4, 5, 6],
    isActive: true
  },
  {
    id: 'full_day',
    name: 'Full Day Shift',
    timeSlotKey: 'full_day',
    startTime: '10:00',
    endTime: '21:00',
    daysOfWeek: [0, 1, 2, 3, 4, 5, 6],
    isActive: true
  }
];

interface OccupiedSpotInfo {
  truckName: string;
  status: string;
  id: string;
  shiftLabel: string;
}

interface ManagerShiftGroup {
  key: string;
  name: string;
  startTime: string;
  endTime: string;
  startFormatted: string;
  endFormatted: string;
  startMin: number;
  endMin: number;
  timeSlotKey: string;
  dailyFee?: number;
  baseDailyFee?: number;
  pricingMode?: 'dynamic' | 'fixed_override';
  pricingBreakdown?: string[];
  stalls: number[];
  blockedStalls: number[];
  occupiedMap: Record<number, OccupiedSpotInfo>;
  openStalls: number[];
  openStallsCount: number;
  totalStallsCount: number;
}

interface TruckConflictInfo {
  schedule: Schedule;
  locationName: string;
  spotNumber: number;
  shiftLabel: string;
}

interface LocationMatrixRow {
  location: Location;
  isGhostLoc: boolean;
  hasManagerShifts: boolean;
  usesLocationCustomShifts: boolean;
  isOverrideActive: boolean;
  isEffectiveOpen: boolean;
  shiftGroups: ManagerShiftGroup[];
  activeShift: ManagerShiftGroup | null;
  totalOpenAcrossShifts: number;
  firstOpenStall: number | null;
  truckConflict: TruckConflictInfo | null;
  managerShiftsForDate: ShiftSchedule[];
}

// --- COMPONENT PROPS ---

interface VisualSpotPickerProps {
  locations: Location[];
  schedules: Schedule[];
  trucks: Truck[];
  activeTruckId?: string;
  ownerId?: string;
  shiftSchedules?: ShiftSchedule[];
  onBookingCreated: () => void;
  className?: string;
}

export const VisualSpotPicker: React.FC<VisualSpotPickerProps> = ({
  locations,
  schedules,
  trucks,
  activeTruckId,
  ownerId,
  shiftSchedules,
  onBookingCreated,
  className = ''
}) => {
  const todayIso = useMemo(() => getTodayIso(), []);
  const tomorrowIso = useMemo(() => getTomorrowIso(), []);
  const saturdayIso = useMemo(() => getNextDayOfWeekIso(6), []);
  const sundayIso = useMemo(() => getNextDayOfWeekIso(0), []);
  const upcomingDays = useMemo(() => generateUpcomingDays(14), []);

  const { isSuperAdmin } = useAuth();

  // Active truck synced directly from Owner Portal / Calendar toolbar (no duplicate truck picker)
  const selectedTruck = useMemo(() => {
    if (activeTruckId) {
      const match = trucks.find((t) => t.id === activeTruckId);
      if (match) return match;
    }
    return trucks[0] || null;
  }, [trucks, activeTruckId]);

  const selectedTruckId = selectedTruck?.id || '';

  // Matrix & Selection State
  const [selectedDateIso, setSelectedDateIso] = useState<string>(todayIso);
  const [selectedLocationId, setSelectedLocationId] = useState<string>(locations[0]?.id || '');
  const [selectedSpotNumber, setSelectedSpotNumber] = useState<number>(1);
  const [shiftByLocationMap, setShiftByLocationMap] = useState<Record<string, string>>({});
  const [overrideByLocationMap, setOverrideByLocationMap] = useState<Record<string, boolean>>({});
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [onlyOpenLocations, setOnlyOpenLocations] = useState<boolean>(false);
  const [notes, setNotes] = useState<string>('');

  // Platform Pricing Policy & Breakdown Accordion
  const [pricingPolicy, setPricingPolicy] = useState<PlatformPricingPolicy | null>(null);
  const [showItemizedBreakdown, setShowItemizedBreakdown] = useState<boolean>(false);

  // Global Default Shift Times (Fast Shift Presets & Default Booking Timezone)
  const [fastShiftPresets, setFastShiftPresets] = useState<FastShiftPreset[]>(DEFAULT_FAST_SHIFT_PRESETS);
  const [defaultTimeZone, setDefaultTimeZone] = useState<string>(() => fastShiftPresetService.getDefaultTimeZone());
  const [isPresetModalOpen, setIsPresetModalOpen] = useState<boolean>(false);

  // Shift Configuration Modal State
  const [isShiftModalOpen, setIsShiftModalOpen] = useState<boolean>(false);
  const [shiftModalLocationId, setShiftModalLocationId] = useState<string>('');
  const [newShiftName, setNewShiftName] = useState<string>('');
  const [newShiftStartTime, setNewShiftStartTime] = useState<string>('07:30');
  const [newShiftEndTime, setNewShiftEndTime] = useState<string>('11:00');
  const [newShiftDays, setNewShiftDays] = useState<number[]>([1, 2, 3, 4, 5]);
  const [newShiftFee] = useState<number>(50);
  const [newShiftMaxSpots] = useState<number>(4);
  const [editingShiftId, setEditingShiftId] = useState<string | null>(null);
  const [editShiftName, setEditShiftName] = useState<string>('');
  const [editShiftStartTime, setEditShiftStartTime] = useState<string>('11:00');
  const [editShiftEndTime, setEditShiftEndTime] = useState<string>('14:30');
  const [editShiftDays, setEditShiftDays] = useState<number[]>([0, 1, 2, 3, 4, 5, 6]);
  const [isSavingShift, setIsSavingShift] = useState<boolean>(false);
  const [shiftModalError, setShiftModalError] = useState<string | null>(null);

  // Submission & Feedback State
  const [isSubmitting, setIsSubmitting] = useState<boolean>(false);
  const [submittingLocationId, setSubmittingLocationId] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Reset Super Admin overrides whenever date changes so admins cannot accidentally book across days
  useEffect(() => {
    setOverrideByLocationMap({});
  }, [selectedDateIso]);

  // Purge any legacy auto-opened shift records on mount
  useEffect(() => {
    bookableSpotService.purgeAutoOpenedShifts().catch(() => {});
  }, []);

  useEffect(() => {
    platformSettingsService.getPricingPolicy().then(setPricingPolicy).catch(() => {});
  }, []);

  // Real-time subscription to global default shift times & timezone
  useEffect(() => {
    const unsub = fastShiftPresetService.subscribeSettings(({ presets, timeZone }) => {
      setFastShiftPresets(presets);
      setDefaultTimeZone(timeZone);
    });
    return () => unsub();
  }, []);

  const defaultTimeZoneAbbrev = useMemo(
    () => getTimeZoneAbbreviation(defaultTimeZone),
    [defaultTimeZone]
  );

  const activeFastPresets = useMemo(() => {
    const valid = fastShiftPresets.filter((p) => Boolean(p.start && p.end));
    if (valid.length > 0) return valid;
    return DEFAULT_FAST_SHIFT_PRESETS.filter((p) => Boolean(p.start && p.end));
  }, [fastShiftPresets]);

  const fallbackStandardShifts = useMemo<LocationShift[]>(
    () =>
      activeFastPresets.map((p) => ({
        id: p.id,
        name: p.label,
        timeSlotKey: p.label.toLowerCase().replace(/\s+/g, '_'),
        startTime: p.start,
        endTime: p.end,
        daysOfWeek: [0, 1, 2, 3, 4, 5, 6],
        isActive: true
      })),
    [activeFastPresets]
  );

  // Real-time subscription to manager-created shift schedules
  const [liveShiftSchedules, setLiveShiftSchedules] = useState<ShiftSchedule[]>(
    (shiftSchedules || []).filter((s) => s.notes !== 'Auto-opened spot shift')
  );

  useEffect(() => {
    if (shiftSchedules) {
      setLiveShiftSchedules(shiftSchedules.filter((s) => s.notes !== 'Auto-opened spot shift'));
      return;
    }
    const unsub = shiftScheduleService.subscribeShiftSchedules('all', (data) => {
      setLiveShiftSchedules(data.filter((s) => s.notes !== 'Auto-opened spot shift'));
    });
    return () => unsub();
  }, [shiftSchedules]);

  // Non-super-admins cannot book at unclaimed Ghost Locations
  const [localLocations, setLocalLocations] = useState<Location[]>(() =>
    isSuperAdmin ? locations : locations.filter((l) => !l.isGhost && l.managerUserId !== 'GHOST_UNCLAIMED')
  );

  useEffect(() => {
    setLocalLocations(
      isSuperAdmin ? locations : locations.filter((l) => !l.isGhost && l.managerUserId !== 'GHOST_UNCLAIMED')
    );
  }, [locations, isSuperAdmin]);

  useEffect(() => {
    if (!selectedLocationId && localLocations.length > 0) {
      setSelectedLocationId(localLocations[0].id);
    }
  }, [localLocations, selectedLocationId]);

  const trucksById = useMemo(() => {
    const map: Record<string, Truck> = {};
    trucks.forEach((t) => {
      map[t.id] = t;
    });
    return map;
  }, [trucks]);

  const locationsById = useMemo(() => {
    const map: Record<string, Location> = {};
    localLocations.forEach((l) => {
      map[l.id] = l;
    });
    return map;
  }, [localLocations]);

  // Helper to check if the active truck already has an overlapping booking for a date + time window
  const findTruckConflict = (
    dateIso: string,
    startMin: number,
    endMin: number
  ): TruckConflictInfo | null => {
    if (!selectedTruckId || !dateIso) return null;
    const matchingSchedule = schedules.find((s) => {
      if (s.truckId !== selectedTruckId) return false;
      if (s.date !== dateIso) return false;
      if (s.status === 'rejected' || s.status === 'cancelled') return false;
      const schedRange = getScheduleRangeMinutes(s);
      return doShiftRangesOverlap(schedRange.startMin, schedRange.endMin, startMin, endMin);
    });
    if (!matchingSchedule) return null;
    const conflictLoc = locationsById[matchingSchedule.locationId];
    const schedRange = getScheduleRangeMinutes(matchingSchedule);
    return {
      schedule: matchingSchedule,
      locationName: conflictLoc?.name || 'Parking Hub',
      spotNumber: matchingSchedule.spotNumber || 1,
      shiftLabel: `${schedRange.label} (${formatTime12h(schedRange.startTime24)} - ${formatTime12h(schedRange.endTime24)})`
    };
  };

  // Build side-by-side matrix rows for every visible location on selectedDateIso
  const allLocationRows = useMemo<LocationMatrixRow[]>(() => {
    const [yr, mo, dy] = selectedDateIso.split('-').map(Number);
    const selectedDayOfWeek = yr && mo && dy ? new Date(yr, mo - 1, dy).getDay() : new Date().getDay();

    return localLocations.map((loc) => {
      const isGhostLoc = Boolean(loc.isGhost || loc.managerUserId === 'GHOST_UNCLAIMED');
      const locDateShifts = liveShiftSchedules.filter(
        (s) => s.locationId === loc.id && s.date === selectedDateIso && s.notes !== 'Auto-opened spot shift'
      );
      const hasManagerShifts = locDateShifts.length > 0;
      const isOverrideActive = Boolean(isSuperAdmin && overrideByLocationMap[loc.id]);
      const isGhostOpenForAdmin = Boolean(isSuperAdmin && isGhostLoc);
      const isEffectiveOpen = hasManagerShifts || isGhostOpenForAdmin || isOverrideActive;

      const configuredLocShifts = (loc.availableShifts || []).filter(
        (s) => s.isActive !== false && Boolean(s.startTime && s.endTime)
      );
      const usesLocationCustomShifts = !hasManagerShifts && configuredLocShifts.length > 0;

      const buildOccupiedMap = (startM: number, endM: number) => {
        const map: Record<number, OccupiedSpotInfo> = {};
        schedules.forEach((b) => {
          if (b.locationId !== loc.id || b.date !== selectedDateIso) return;
          if (b.status === 'rejected' || b.status === 'cancelled') return;
          const bRange = getScheduleRangeMinutes(b);
          if (doShiftRangesOverlap(bRange.startMin, bRange.endMin, startM, endM)) {
            const spotNum = Number(b.spotNumber) || 1;
            const matchingTruck = trucksById[b.truckId];
            map[spotNum] = {
              truckName: matchingTruck?.name || b.eventName || 'Reserved Truck',
              status: b.status || 'confirmed',
              id: b.id,
              shiftLabel: `${bRange.label} (${formatTime12h(bRange.startTime24)} - ${formatTime12h(bRange.endTime24)})`
            };
          }
        });
        return map;
      };

      let shiftGroups: ManagerShiftGroup[] = [];

      if (!hasManagerShifts) {
        if (isGhostOpenForAdmin || isOverrideActive) {
          const cap = loc.totalSpots || loc.maxTruckCapacity || 4;
          const allStalls = Array.from({ length: cap }, (_, i) => i + 1);
          const defaultFee = loc.dailyFee ?? 50;

          let fallbackDefs: Array<{
            key: string;
            name: string;
            startTime: string;
            endTime: string;
            timeSlotKey: string;
            fee?: number;
          }> = [];

          if (configuredLocShifts.length > 0) {
            const dayMatches = configuredLocShifts.filter(
              (s) => !s.daysOfWeek || s.daysOfWeek.length === 0 || s.daysOfWeek.includes(selectedDayOfWeek)
            );
            const activeLocShifts = dayMatches.length > 0 ? dayMatches : configuredLocShifts;
            fallbackDefs = activeLocShifts.map((s) => ({
              key: s.id,
              name: s.name,
              startTime: s.startTime,
              endTime: s.endTime,
              timeSlotKey: s.timeSlotKey || s.name.toLowerCase().replace(/\s+/g, '_'),
              fee: typeof s.fee === 'number' ? s.fee : undefined
            }));
          } else {
            fallbackDefs = activeFastPresets.map((p) => ({
              key: p.id,
              name: p.label,
              startTime: p.start,
              endTime: p.end,
              timeSlotKey: p.label.toLowerCase().replace(/\s+/g, '_')
            }));
          }

          shiftGroups = fallbackDefs.map((def) => {
            const startM = parseTimeToMinutes(def.startTime);
            const rawEndM = parseTimeToMinutes(def.endTime);
            const endM = rawEndM > startM ? rawEndM : rawEndM + 24 * 60;
            const occupiedMap = buildOccupiedMap(startM, endM);
            const openStalls = allStalls.filter((stallNum) => !occupiedMap[stallNum]);
            const resolvedFee = def.fee ?? defaultFee;
            return {
              key: def.key,
              name: isGhostLoc ? `${def.name} (Ghost)` : `${def.name} (Override)`,
              startTime: def.startTime,
              endTime: def.endTime,
              startFormatted: formatTime12h(def.startTime),
              endFormatted: formatTime12h(def.endTime),
              startMin: startM,
              endMin: endM,
              timeSlotKey: def.timeSlotKey,
              dailyFee: resolvedFee,
              baseDailyFee: resolvedFee,
              pricingMode: 'dynamic' as const,
              pricingBreakdown: [`Base rate: $${Number(resolvedFee).toFixed(2)}/day`],
              stalls: allStalls,
              blockedStalls: [],
              occupiedMap,
              openStalls,
              openStallsCount: openStalls.length,
              totalStallsCount: allStalls.length
            };
          });
        }
      } else {
        const groupMap = new Map<string, ManagerShiftGroup>();
        locDateShifts.forEach((shift) => {
          const key =
            shift.timeSlotKey && shift.timeSlotKey !== 'custom'
              ? shift.timeSlotKey
              : `${shift.shiftName}_${shift.startTime}_${shift.endTime}`;

          let grp = groupMap.get(key);
          if (!grp) {
            const startTime = shift.startTime || '11:00';
            const endTime = shift.endTime || '14:30';
            const startM = parseTimeToMinutes(startTime);
            const rawEndM = parseTimeToMinutes(endTime);
            grp = {
              key,
              name: shift.shiftName || 'Standard Shift',
              startTime,
              endTime,
              startFormatted: formatTime12h(startTime),
              endFormatted: formatTime12h(endTime),
              startMin: startM,
              endMin: rawEndM > startM ? rawEndM : rawEndM + 24 * 60,
              timeSlotKey: shift.timeSlotKey || 'custom',
              dailyFee: typeof shift.dailyFee === 'number' ? shift.dailyFee : undefined,
              baseDailyFee: typeof shift.baseDailyFee === 'number' ? shift.baseDailyFee : undefined,
              pricingMode: shift.pricingMode,
              pricingBreakdown: shift.pricingBreakdown,
              stalls: [],
              blockedStalls: [],
              occupiedMap: {},
              openStalls: [],
              openStallsCount: 0,
              totalStallsCount: 0
            };
            groupMap.set(key, grp);
          }

          const stallNum = Number(shift.stallNumber) || 1;
          if (!grp.stalls.includes(stallNum)) {
            grp.stalls.push(stallNum);
            grp.totalStallsCount++;
          }
          if (!shift.isAvailable || shift.status === 'blocked') {
            if (!grp.blockedStalls.includes(stallNum)) {
              grp.blockedStalls.push(stallNum);
            }
          }
        });

        groupMap.forEach((grp) => {
          grp.stalls.sort((a, b) => a - b);
          grp.occupiedMap = buildOccupiedMap(grp.startMin, grp.endMin);
          grp.openStalls = grp.stalls.filter(
            (stallNum) => !grp.blockedStalls.includes(stallNum) && !grp.occupiedMap[stallNum]
          );
          grp.openStallsCount = grp.openStalls.length;
        });

        shiftGroups = Array.from(groupMap.values());
      }

      const preferredShiftKey = shiftByLocationMap[loc.id];
      const activeShift =
        shiftGroups.find((g) => g.key === preferredShiftKey) || shiftGroups[0] || null;
      const totalOpenAcrossShifts = shiftGroups.reduce((sum, g) => sum + g.openStallsCount, 0);
      const firstOpenStall = activeShift?.openStalls[0] ?? null;
      const truckConflict = activeShift
        ? findTruckConflict(selectedDateIso, activeShift.startMin, activeShift.endMin)
        : null;

      return {
        location: loc,
        isGhostLoc,
        hasManagerShifts,
        usesLocationCustomShifts,
        isOverrideActive,
        isEffectiveOpen,
        shiftGroups,
        activeShift,
        totalOpenAcrossShifts,
        firstOpenStall,
        truckConflict,
        managerShiftsForDate: locDateShifts
      };
    });
  }, [
    localLocations,
    liveShiftSchedules,
    selectedDateIso,
    isSuperAdmin,
    overrideByLocationMap,
    schedules,
    trucksById,
    shiftByLocationMap,
    selectedTruckId,
    locationsById,
    activeFastPresets
  ]);

  // Client-side filtering (Search + Open Only)
  const filteredLocationRows = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return allLocationRows.filter((row) => {
      if (q) {
        const matchesName = (row.location.name || '').toLowerCase().includes(q);
        const matchesAddress = (row.location.address || '').toLowerCase().includes(q);
        if (!matchesName && !matchesAddress) return false;
      }
      if (onlyOpenLocations) {
        return row.isEffectiveOpen && row.totalOpenAcrossShifts > 0;
      }
      return true;
    });
  }, [allLocationRows, searchQuery, onlyOpenLocations]);

  // 14-Day aggregate open spot counts across matching hubs
  const upcomingDaysWithCounts = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const matchingLocations = localLocations.filter((loc) => {
      if (!q) return true;
      return (
        (loc.name || '').toLowerCase().includes(q) ||
        (loc.address || '').toLowerCase().includes(q)
      );
    });

    return upcomingDays.map((day) => {
      let openSpots = 0;
      let hasAnyShifts = false;

      matchingLocations.forEach((loc) => {
        const isGhostLoc = Boolean(loc.isGhost || loc.managerUserId === 'GHOST_UNCLAIMED');
        const locShifts = liveShiftSchedules.filter(
          (s) => s.locationId === loc.id && s.date === day.dateIso && s.notes !== 'Auto-opened spot shift'
        );

        if (locShifts.length > 0) {
          hasAnyShifts = true;
          locShifts.forEach((s) => {
            if (!s.isAvailable || s.status === 'blocked') return;
            const startM = parseTimeToMinutes(s.startTime);
            const endM = parseTimeToMinutes(s.endTime);
            const isOccupied = schedules.some((b) => {
              if (b.locationId !== loc.id || b.date !== day.dateIso) return false;
              if (b.status === 'rejected' || b.status === 'cancelled') return false;
              if (Number(b.spotNumber) !== Number(s.stallNumber)) return false;
              const bRange = getScheduleRangeMinutes(b);
              return doShiftRangesOverlap(bRange.startMin, bRange.endMin, startM, endM);
            });
            if (!isOccupied) openSpots += 1;
          });
        } else if (isSuperAdmin && isGhostLoc) {
          hasAnyShifts = true;
          const cap = loc.totalSpots || loc.maxTruckCapacity || 4;
          const activeLocShifts = (loc.availableShifts || []).filter(
            (s) => s.isActive !== false && Boolean(s.startTime && s.endTime)
          );
          const dayMatch = activeLocShifts.find(
            (s) => !s.daysOfWeek || s.daysOfWeek.length === 0 || s.daysOfWeek.includes(day.dayOfWeekNum)
          );
          const primaryStart = dayMatch?.startTime || activeLocShifts[0]?.startTime || activeFastPresets[0]?.start || '11:00';
          const primaryEnd = dayMatch?.endTime || activeLocShifts[0]?.endTime || activeFastPresets[0]?.end || '14:30';
          const startM = parseTimeToMinutes(primaryStart);
          const rawEndM = parseTimeToMinutes(primaryEnd);
          const endM = rawEndM > startM ? rawEndM : rawEndM + 24 * 60;

          const takenPrimary = schedules.filter((b) => {
            if (b.locationId !== loc.id || b.date !== day.dateIso) return false;
            if (b.status === 'rejected' || b.status === 'cancelled') return false;
            const bRange = getScheduleRangeMinutes(b);
            return doShiftRangesOverlap(bRange.startMin, bRange.endMin, startM, endM);
          }).length;
          openSpots += Math.max(0, cap - takenPrimary);
        }
      });

      return { ...day, openSpots, hasAnyShifts };
    });
  }, [upcomingDays, localLocations, liveShiftSchedules, schedules, isSuperAdmin, searchQuery, activeFastPresets]);

  // Currently focused row for the compact bottom confirmation bar
  const selectedRow = useMemo(() => {
    return (
      allLocationRows.find((r) => r.location.id === selectedLocationId) ||
      filteredLocationRows.find((r) => r.isEffectiveOpen && r.firstOpenStall !== null) ||
      filteredLocationRows[0] ||
      allLocationRows[0] ||
      null
    );
  }, [allLocationRows, filteredLocationRows, selectedLocationId]);

  // Keep selected spot valid for the selected row's active shift
  useEffect(() => {
    if (!selectedRow?.activeShift) return;
    const { stalls, blockedStalls, occupiedMap, openStalls } = selectedRow.activeShift;
    const currentIsOpen =
      stalls.includes(selectedSpotNumber) &&
      !blockedStalls.includes(selectedSpotNumber) &&
      !occupiedMap[selectedSpotNumber];

    if (!currentIsOpen) {
      if (openStalls.length > 0) {
        setSelectedSpotNumber(openStalls[0]);
      } else if (stalls.length > 0 && !stalls.includes(selectedSpotNumber)) {
        setSelectedSpotNumber(stalls[0]);
      }
    }
  }, [selectedRow, selectedSpotNumber]);

  // Active truck daily bookings summary for the status readout
  const activeTruckDayBookingsCount = useMemo(() => {
    if (!selectedTruckId) return 0;
    return schedules.filter(
      (s) =>
        s.truckId === selectedTruckId &&
        s.date === selectedDateIso &&
        s.status !== 'rejected' &&
        s.status !== 'cancelled'
    ).length;
  }, [schedules, selectedTruckId, selectedDateIso]);

  // Unified booking execution (called by either row-level "Book" or footer "Confirm & Book")
  const executeSpotBooking = async (row: LocationMatrixRow, spotNum: number) => {
    if (!selectedTruck) {
      setErrorMsg('No active food truck selected. Choose a truck in the portal header first.');
      return;
    }
    if (isDateInPast(selectedDateIso)) {
      setErrorMsg('Cannot book a spot in the past. Please choose today or a future date.');
      return;
    }
    if (!row.isEffectiveOpen || !row.activeShift) {
      setErrorMsg(
        isSuperAdmin
          ? `No operating shift exists at ${row.location.name} on ${selectedDateIso}. Click Override Lock on that row to unlock booking.`
          : `Spots at ${row.location.name} are locked until a shift is scheduled by the Location Manager.`
      );
      return;
    }
    if (row.isGhostLoc && !isSuperAdmin) {
      setErrorMsg('Only Super Admins are allowed to book food trucks at unclaimed Ghost Locations.');
      return;
    }
    if (row.truckConflict) {
      setErrorMsg(
        `${selectedTruck.name} is already booked at ${row.truckConflict.locationName} (Spot #${row.truckConflict.spotNumber}) during ${row.truckConflict.shiftLabel} on ${selectedDateIso}.`
      );
      return;
    }
    if (row.activeShift.blockedStalls.includes(spotNum)) {
      setErrorMsg(`Spot #${spotNum} at ${row.location.name} is blocked by the manager.`);
      return;
    }
    if (row.activeShift.occupiedMap[spotNum]) {
      setErrorMsg(`Spot #${spotNum} at ${row.location.name} is already taken during ${row.activeShift.name}.`);
      return;
    }

    setIsSubmitting(true);
    setSubmittingLocationId(row.location.id);
    setErrorMsg(null);
    setSuccessMsg(null);

    try {
      const spotShift = row.managerShiftsForDate.find(
        (s) => Number(s.stallNumber) === spotNum && s.startTime === row.activeShift!.startTime
      );
      const shiftFee = spotShift?.dailyFee ?? row.activeShift.dailyFee ?? row.location.dailyFee ?? 50;

      await scheduleService.createSchedule({
        truckId: selectedTruck.id,
        truckName: selectedTruck.name,
        locationId: row.location.id,
        ownerId: ownerId || selectedTruck.ownerId || '',
        date: selectedDateIso,
        startTime: row.activeShift.startTime,
        endTime: row.activeShift.endTime,
        timeZone: row.location.timeZone || defaultTimeZone,
        spotNumber: spotNum,
        targetTimeSlot: row.activeShift.key,
        eventName: selectedTruck.name,
        feeAmount: shiftFee,
        dailyFee: shiftFee,
        baseDailyFee: spotShift?.baseDailyFee ?? shiftFee,
        pricingMode: spotShift?.pricingMode || 'dynamic',
        pricingBreakdown: spotShift?.pricingBreakdown,
        notes: notes.trim()
          ? `Spot #${spotNum} (${row.activeShift.name}): ${notes.trim()}`
          : `Spot #${spotNum} (${row.activeShift.name}) booking`,
        status: 'pending',
        isGhostShift: row.isGhostLoc,
        superAdminOverrideConfirmed: Boolean(isSuperAdmin && (row.isGhostLoc || row.isOverrideActive))
      });

      setSuccessMsg(
        `Spot #${spotNum} at ${row.location.name} reserved for ${selectedTruck.name} (${selectedDateIso} · ${row.activeShift.name}).`
      );
      setNotes('');
      setOverrideByLocationMap((prev) => ({ ...prev, [row.location.id]: false }));
      onBookingCreated();
    } catch (err: any) {
      console.error('[VisualSpotPicker] Error creating spot booking:', err);
      setErrorMsg(err?.message || 'Failed to reserve spot. Please try again.');
    } finally {
      setIsSubmitting(false);
      setSubmittingLocationId(null);
    }
  };

  // Shift Configuration Modal helpers
  const modalLocation = useMemo(() => {
    return (
      locationsById[shiftModalLocationId] ||
      selectedRow?.location ||
      localLocations[0] ||
      null
    );
  }, [locationsById, shiftModalLocationId, selectedRow, localLocations]);

  const openShiftModalForLocation = (locId?: string) => {
    const targetId = locId || selectedRow?.location.id || localLocations[0]?.id || '';
    setShiftModalLocationId(targetId);
    setEditingShiftId(null);
    setShiftModalError(null);
    setIsShiftModalOpen(true);
  };

  const getModalCurrentShifts = (loc: Location | null): LocationShift[] => {
    if (loc?.availableShifts && loc.availableShifts.length > 0) {
      return loc.availableShifts;
    }
    return fallbackStandardShifts.length > 0 ? fallbackStandardShifts : DEFAULT_STANDARD_SHIFTS;
  };

  const startEditingLocationShift = (shift: LocationShift) => {
    setEditingShiftId(shift.id);
    setEditShiftName(shift.name);
    setEditShiftStartTime(shift.startTime);
    setEditShiftEndTime(shift.endTime);
    setEditShiftDays(
      shift.daysOfWeek && shift.daysOfWeek.length > 0 ? [...shift.daysOfWeek] : [0, 1, 2, 3, 4, 5, 6]
    );
    setShiftModalError(null);
  };

  const editShiftTimeError = useMemo(
    () => validateShiftTimeRange(editShiftStartTime, editShiftEndTime),
    [editShiftStartTime, editShiftEndTime]
  );

  const newShiftTimeError = useMemo(
    () => validateShiftTimeRange(newShiftStartTime, newShiftEndTime),
    [newShiftStartTime, newShiftEndTime]
  );

  const handleSaveEditedLocationShift = async () => {
    if (!modalLocation || !editingShiftId) return;
    if (!editShiftName.trim()) {
      setShiftModalError('Please enter a shift name.');
      return;
    }
    const timeError = validateShiftTimeRange(editShiftStartTime, editShiftEndTime);
    if (timeError) {
      setShiftModalError(timeError);
      return;
    }

    setIsSavingShift(true);
    setShiftModalError(null);

    try {
      const existingShifts = getModalCurrentShifts(modalLocation);
      const updatedShifts = existingShifts.map((s) =>
        s.id === editingShiftId
          ? {
              ...s,
              name: editShiftName.trim(),
              timeSlotKey: editShiftName.trim().toLowerCase().replace(/\s+/g, '_'),
              startTime: editShiftStartTime,
              endTime: editShiftEndTime,
              daysOfWeek: editShiftDays.length > 0 ? editShiftDays : [0, 1, 2, 3, 4, 5, 6]
            }
          : s
      );

      await locationService.updateLocation(modalLocation.id, {
        availableShifts: updatedShifts
      });

      setLocalLocations((prev) =>
        prev.map((loc) => (loc.id === modalLocation.id ? { ...loc, availableShifts: updatedShifts } : loc))
      );

      setEditingShiftId(null);
      setSuccessMsg(
        `Updated "${editShiftName.trim()}" (${formatTime12h(editShiftStartTime)} – ${formatTime12h(editShiftEndTime)}) for ${modalLocation.name}.`
      );
    } catch (err: any) {
      console.error('Error updating location shift:', err);
      setShiftModalError(err?.message || 'Failed to update shift. Please try again.');
    } finally {
      setIsSavingShift(false);
    }
  };

  const handleCreateLocationShift = async () => {
    if (!modalLocation) return;
    if (!newShiftName.trim()) {
      setShiftModalError('Please enter a shift name (e.g. "Breakfast Shift" or "Late Night").');
      return;
    }
    const timeError = validateShiftTimeRange(newShiftStartTime, newShiftEndTime);
    if (timeError) {
      setShiftModalError(timeError);
      return;
    }

    setIsSavingShift(true);
    setShiftModalError(null);

    try {
      const existingShifts = getModalCurrentShifts(modalLocation);
      const newShift: LocationShift = {
        id: `shift_${Date.now()}`,
        name: newShiftName.trim(),
        timeSlotKey: newShiftName.toLowerCase().replace(/\s+/g, '_'),
        startTime: newShiftStartTime,
        endTime: newShiftEndTime,
        daysOfWeek: newShiftDays,
        fee: newShiftFee,
        maxSpots: newShiftMaxSpots,
        isActive: true
      };

      const updatedShifts = [...existingShifts, newShift];
      await locationService.updateLocation(modalLocation.id, {
        availableShifts: updatedShifts
      });

      setLocalLocations((prev) =>
        prev.map((loc) => (loc.id === modalLocation.id ? { ...loc, availableShifts: updatedShifts } : loc))
      );

      setShiftByLocationMap((prev) => ({ ...prev, [modalLocation.id]: newShift.id }));
      setNewShiftName('');
      setIsShiftModalOpen(false);
      setSuccessMsg(
        `Custom shift "${newShift.name}" (${formatTime12h(newShift.startTime)} – ${formatTime12h(newShift.endTime)}) added to ${modalLocation.name}.`
      );
    } catch (err: any) {
      console.error('Error saving shift to location:', err);
      setShiftModalError(err?.message || 'Failed to save shift. Please try again.');
    } finally {
      setIsSavingShift(false);
    }
  };

  const handleDeleteLocationShift = async (shiftIdToDelete: string) => {
    if (!modalLocation) return;
    const existingShifts = getModalCurrentShifts(modalLocation);
    const updatedShifts = existingShifts.filter((s) => s.id !== shiftIdToDelete);

    try {
      await locationService.updateLocation(modalLocation.id, {
        availableShifts: updatedShifts
      });
      setLocalLocations((prev) =>
        prev.map((loc) => (loc.id === modalLocation.id ? { ...loc, availableShifts: updatedShifts } : loc))
      );
      if (editingShiftId === shiftIdToDelete) {
        setEditingShiftId(null);
      }
    } catch (err: any) {
      console.error('Error deleting shift:', err);
      setShiftModalError(err?.message || 'Failed to remove shift.');
    }
  };

  const dayNamesList = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
  const totalOpenToday = useMemo(
    () => allLocationRows.reduce((acc, r) => acc + (r.activeShift?.openStallsCount || 0), 0),
    [allLocationRows]
  );

  const selectedSpotIsBookable = Boolean(
    selectedRow?.isEffectiveOpen &&
      selectedRow.activeShift &&
      selectedRow.activeShift.stalls.includes(selectedSpotNumber) &&
      !selectedRow.activeShift.blockedStalls.includes(selectedSpotNumber) &&
      !selectedRow.activeShift.occupiedMap[selectedSpotNumber] &&
      !selectedRow.truckConflict
  );

  const selectedRate =
    selectedRow?.activeShift?.dailyFee ??
    (selectedRow?.location.dailyFee ? Number(selectedRow.location.dailyFee) : 50);

  return (
    <div className={`space-y-3 ${className}`}>
      {/* INLINE FEEDBACK BANNERS */}
      {successMsg && (
        <div className="px-3.5 py-2.5 rounded-xl bg-emerald-50 dark:bg-emerald-950/60 border border-emerald-200 dark:border-emerald-800 text-emerald-900 dark:text-emerald-200 text-xs font-semibold flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
            <span className="truncate">{successMsg}</span>
          </div>
          <button
            type="button"
            onClick={() => setSuccessMsg(null)}
            className="text-emerald-700 dark:text-emerald-300 hover:underline font-semibold shrink-0 cursor-pointer"
          >
            Dismiss
          </button>
        </div>
      )}

      {errorMsg && (
        <div className="px-3.5 py-2.5 rounded-xl bg-rose-50 dark:bg-rose-950/60 border border-rose-200 dark:border-rose-800 text-rose-900 dark:text-rose-200 text-xs font-semibold flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <AlertCircle className="w-4 h-4 text-rose-600 dark:text-rose-400 shrink-0" />
            <span>{errorMsg}</span>
          </div>
          <button
            type="button"
            onClick={() => setErrorMsg(null)}
            className="text-rose-700 dark:text-rose-300 hover:underline font-semibold shrink-0 cursor-pointer"
          >
            Dismiss
          </button>
        </div>
      )}

      {/* SINGLE-ELEVATION CONDENSED MATRIX WORKSPACE */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
        {/* SECTION 1: COMPACT DATE & FILTER COMMAND STRIP */}
        <div className="px-3.5 py-3 border-b border-slate-200 dark:border-slate-800 space-y-2.5">
          {/* Row A: Active Truck Readout + Quick Date Presets + Hub Filters */}
          <div className="flex flex-wrap items-center justify-between gap-2">
            {/* Active Truck Context (synced from portal header, no duplicate selector) & Quick Date Buttons */}
            <div className="flex flex-wrap items-center gap-2 min-w-0">
              <div className="flex items-center gap-1.5 text-xs text-slate-700 dark:text-slate-300 min-w-0">
                <TruckIcon className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400 shrink-0" />
                <span className="font-bold text-slate-900 dark:text-white truncate max-w-[160px]">
                  {selectedTruck ? selectedTruck.name : 'No Truck Registered'}
                </span>
                <span className="text-slate-300 dark:text-slate-700" aria-hidden="true">·</span>
                <span className="text-slate-500 dark:text-slate-400 font-mono tabular-nums whitespace-nowrap">
                  {activeTruckDayBookingsCount > 0
                    ? `${activeTruckDayBookingsCount} booked on ${selectedDateIso.slice(5)}`
                    : `Open on ${selectedDateIso.slice(5)}`}
                </span>
                <span className="text-slate-300 dark:text-slate-700 hidden sm:inline" aria-hidden="true">·</span>
                <span className="hidden sm:inline text-slate-500 dark:text-slate-400 font-mono tabular-nums whitespace-nowrap">
                  {totalOpenToday} open {totalOpenToday === 1 ? 'spot' : 'spots'}
                </span>
              </div>

              <div className="h-4 w-px bg-slate-200 dark:bg-slate-800 hidden md:block" />

              {/* Quick Date Presets */}
              <div className="inline-flex items-center gap-0.5 p-0.5 bg-slate-100 dark:bg-slate-800/90 rounded-lg border border-slate-200 dark:border-slate-700">
                {[
                  { label: `Today`, iso: todayIso },
                  { label: `Tomorrow`, iso: tomorrowIso },
                  { label: `Sat ${saturdayIso.slice(8)}`, iso: saturdayIso },
                  { label: `Sun ${sundayIso.slice(8)}`, iso: sundayIso }
                ].map((preset) => {
                  const active = selectedDateIso === preset.iso;
                  return (
                    <button
                      key={preset.iso}
                      type="button"
                      onClick={() => setSelectedDateIso(preset.iso)}
                      className={`px-2.5 py-1 rounded-md text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer tabular-nums ${
                        active
                          ? 'bg-slate-900 dark:bg-white text-white dark:text-slate-900'
                          : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                      }`}
                    >
                      {preset.label}
                    </button>
                  );
                })}
              </div>

              {/* Jump to Any Date */}
              <input
                type="date"
                min={todayIso}
                value={selectedDateIso}
                onChange={(e) => {
                  if (e.target.value) setSelectedDateIso(e.target.value);
                }}
                aria-label="Jump to booking date"
                className="bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg px-2 py-1 text-xs font-mono tabular-nums text-slate-800 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-emerald-500 cursor-pointer"
              />
            </div>

            {/* Right Controls: Search + Open Only Toggle + Configure Shifts */}
            <div className="flex flex-wrap items-center gap-1.5">
              <div className="relative">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Filter hubs..."
                  aria-label="Filter parking hubs"
                  className="w-36 sm:w-44 pl-7 pr-6 py-1 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-xs text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:bg-white dark:focus:bg-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-500"
                />
                {searchQuery && (
                  <button
                    type="button"
                    onClick={() => setSearchQuery('')}
                    aria-label="Clear hub filter"
                    className="absolute right-1.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 cursor-pointer"
                  >
                    <X className="w-3 h-3" />
                  </button>
                )}
              </div>

              <button
                type="button"
                onClick={() => setOnlyOpenLocations((prev) => !prev)}
                className={`px-2.5 py-1 rounded-lg text-xs font-semibold border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  onlyOpenLocations
                    ? 'bg-emerald-600 text-white border-emerald-600'
                    : 'bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800'
                }`}
              >
                Open Only
              </button>

              <button
                type="button"
                onClick={() => setIsPresetModalOpen(true)}
                title={`Edit global default shift times & booking timezone (${defaultTimeZone})`}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-semibold bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-slate-700 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Clock className="w-3.5 h-3.5 text-slate-500 dark:text-slate-400" />
                <span>Default Times</span>
                <span className="text-[10px] font-mono font-bold text-indigo-600 dark:text-indigo-400">
                  · {defaultTimeZoneAbbrev}
                </span>
              </button>

              <button
                type="button"
                onClick={() => openShiftModalForLocation()}
                title="Configure custom shifts for the selected parking hub"
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-semibold bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-slate-700 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Settings className="w-3.5 h-3.5 text-slate-500 dark:text-slate-400" />
                <span>Shifts</span>
              </button>
            </div>
          </div>

          {/* Row B: Compact 14-Day Horizontal Date Strip with Aggregate Availability */}
          <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5 scrollbar-thin">
            {upcomingDaysWithCounts.map((day) => {
              const isSelected = selectedDateIso === day.dateIso;
              return (
                <button
                  key={day.dateIso}
                  type="button"
                  onClick={() => setSelectedDateIso(day.dateIso)}
                  className={`flex-shrink-0 min-w-[64px] px-2 py-1.5 rounded-lg border text-center transition-colors cursor-pointer flex flex-col items-center justify-center ${
                    isSelected
                      ? 'bg-slate-900 dark:bg-white text-white dark:text-slate-900 border-slate-900 dark:border-white'
                      : day.isToday
                      ? 'bg-emerald-50/60 dark:bg-emerald-950/30 border-emerald-200 dark:border-emerald-800/70 text-slate-900 dark:text-slate-100 hover:bg-emerald-50 dark:hover:bg-emerald-950/50'
                      : 'bg-slate-50/70 dark:bg-slate-950/60 border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                  }`}
                >
                  <div className="flex items-center gap-1 text-[10px] font-semibold opacity-80 whitespace-nowrap">
                    <span>{day.dayName}</span>
                    <span className="font-mono tabular-nums font-bold text-xs opacity-100">{day.dayNum}</span>
                  </div>
                  <span
                    className={`text-[10px] font-mono tabular-nums leading-tight mt-0.5 whitespace-nowrap ${
                      isSelected
                        ? day.openSpots > 0
                          ? 'text-emerald-300 dark:text-emerald-700 font-bold'
                          : 'opacity-70'
                        : day.openSpots > 0
                        ? 'text-emerald-700 dark:text-emerald-400 font-semibold'
                        : 'text-slate-400 dark:text-slate-500'
                    }`}
                  >
                    {day.openSpots > 0 ? `${day.openSpots} open` : day.hasAnyShifts ? 'Full' : '—'}
                  </span>
                </button>
              );
            })}
          </div>
        </div>

        {/* SECTION 2: SIDE-BY-SIDE LOCATION & SPOT MATRIX TABLE */}
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse min-w-[760px]">
            <thead>
              <tr className="bg-slate-50/90 dark:bg-slate-950/60 border-b border-slate-200 dark:border-slate-800 text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                <th className="py-2.5 pl-4 pr-3 w-[24%]">Parking Hub</th>
                <th className="py-2.5 px-3 w-[22%]">Shift &amp; Hours</th>
                <th className="py-2.5 px-3 w-[34%]">Spots ({selectedDateIso})</th>
                <th className="py-2.5 px-3 text-right w-[10%]">Daily Rate</th>
                <th className="py-2.5 pl-3 pr-4 text-right w-[10%]">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200/80 dark:divide-slate-800 text-xs">
              {filteredLocationRows.length === 0 ? (
                <tr>
                  <td colSpan={5} className="py-10 px-4 text-center text-slate-500 dark:text-slate-400">
                    <p className="font-semibold text-slate-700 dark:text-slate-200">
                      {onlyOpenLocations
                        ? `No locations have open spots on ${selectedDateIso}.`
                        : 'No parking hubs match your current filter.'}
                    </p>
                    <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                      Try picking another date in the 14-day strip above or reset your filters.
                    </p>
                    {(onlyOpenLocations || searchQuery) && (
                      <button
                        type="button"
                        onClick={() => {
                          setOnlyOpenLocations(false);
                          setSearchQuery('');
                        }}
                        className="mt-3 px-3 py-1.5 rounded-lg bg-slate-900 dark:bg-white text-white dark:text-slate-900 text-xs font-semibold cursor-pointer"
                      >
                        Show All Locations
                      </button>
                    )}
                  </td>
                </tr>
              ) : (
                filteredLocationRows.map((row) => {
                  const { location, activeShift, isEffectiveOpen, isGhostLoc, isOverrideActive, truckConflict } = row;
                  const isRowSelected = selectedRow?.location.id === location.id;
                  const rowFee = activeShift?.dailyFee ?? (location.dailyFee ? Number(location.dailyFee) : null);
                  const rowTargetSpot =
                    isRowSelected &&
                    activeShift &&
                    activeShift.openStalls.includes(selectedSpotNumber)
                      ? selectedSpotNumber
                      : row.firstOpenStall;
                  const isRowSubmitting = isSubmitting && submittingLocationId === location.id;

                  return (
                    <tr
                      key={location.id}
                      onClick={() => {
                        setSelectedLocationId(location.id);
                        if (row.firstOpenStall !== null) {
                          setSelectedSpotNumber(row.firstOpenStall);
                        }
                      }}
                      className={`transition-colors cursor-pointer align-middle ${
                        isRowSelected
                          ? 'bg-emerald-50/45 dark:bg-emerald-950/20'
                          : 'hover:bg-slate-50/80 dark:hover:bg-slate-800/40'
                      }`}
                    >
                      {/* COLUMN 1: PARKING HUB */}
                      <td className="py-2.5 pl-4 pr-3">
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <div className="flex items-center gap-1.5 min-w-0">
                              <span className="font-bold text-slate-900 dark:text-white truncate">
                                {location.name}
                              </span>
                              {isGhostLoc && (
                                <span className="text-[11px] font-medium text-amber-700 dark:text-amber-400 shrink-0">
                                  · Ghost
                                </span>
                              )}
                            </div>
                            <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate mt-0.5 max-w-[230px]">
                              {location.address || 'Seattle Area'}
                            </p>
                          </div>

                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              openShiftModalForLocation(location.id);
                            }}
                            title={`Configure shifts for ${location.name}`}
                            className="p-1 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 rounded-md hover:bg-slate-100 dark:hover:bg-slate-800 shrink-0 cursor-pointer"
                          >
                            <Settings className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </td>

                      {/* COLUMN 2: SHIFT & HOURS */}
                      <td className="py-2.5 px-3" onClick={(e) => e.stopPropagation()}>
                        {!isEffectiveOpen ? (
                          <div className="text-[11px] text-slate-500 dark:text-slate-400 flex items-center gap-1.5">
                            <Lock className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                            <span>No shift scheduled</span>
                          </div>
                        ) : row.shiftGroups.length === 1 && activeShift ? (
                          <div className="space-y-0.5">
                            <div className="font-semibold text-slate-800 dark:text-slate-200 flex items-center gap-1.5">
                              <span>{activeShift.name}</span>
                              {isOverrideActive && (
                                <button
                                  type="button"
                                  onClick={() =>
                                    setOverrideByLocationMap((prev) => ({ ...prev, [location.id]: false }))
                                  }
                                  className="text-[10px] text-amber-700 dark:text-amber-400 underline cursor-pointer"
                                >
                                  Re-lock
                                </button>
                              )}
                            </div>
                            <div className="flex items-center gap-2 text-[11px] font-mono tabular-nums text-slate-500 dark:text-slate-400 whitespace-nowrap">
                              <span>
                                {activeShift.startFormatted} – {activeShift.endFormatted} {getTimeZoneAbbreviation(location.timeZone || defaultTimeZone)}
                              </span>
                              {!row.hasManagerShifts && (
                                <button
                                  type="button"
                                  onClick={() =>
                                    row.usesLocationCustomShifts
                                      ? openShiftModalForLocation(location.id)
                                      : setIsPresetModalOpen(true)
                                  }
                                  title={
                                    row.usesLocationCustomShifts
                                      ? `Edit shift times for ${location.name}`
                                      : 'Edit default shift times'
                                  }
                                  className="font-sans inline-flex items-center gap-0.5 text-[10px] font-semibold text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white underline cursor-pointer"
                                >
                                  <Pencil className="w-2.5 h-2.5" />
                                  <span>Edit</span>
                                </button>
                              )}
                            </div>
                          </div>
                        ) : (
                          <div className="space-y-1">
                            <div className="flex flex-wrap items-center gap-1">
                              {row.shiftGroups.map((grp) => {
                                const isActiveGrp = activeShift?.key === grp.key;
                                return (
                                  <button
                                    key={grp.key}
                                    type="button"
                                    onClick={() => {
                                      setShiftByLocationMap((prev) => ({ ...prev, [location.id]: grp.key }));
                                      setSelectedLocationId(location.id);
                                      if (grp.openStalls.length > 0) {
                                        setSelectedSpotNumber(grp.openStalls[0]);
                                      }
                                    }}
                                    className={`px-2 py-0.5 rounded-md text-[11px] font-semibold border transition-colors whitespace-nowrap cursor-pointer ${
                                      isActiveGrp
                                        ? 'bg-slate-900 dark:bg-white text-white dark:text-slate-900 border-slate-900 dark:border-white'
                                        : 'bg-slate-50 dark:bg-slate-800 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-700'
                                    }`}
                                  >
                                    {grp.name}
                                  </button>
                                );
                              })}
                            </div>
                            {activeShift && (
                              <div className="flex flex-wrap items-center gap-2 text-[11px] font-mono tabular-nums text-slate-500 dark:text-slate-400">
                                <span>
                                  {activeShift.startFormatted} – {activeShift.endFormatted} {getTimeZoneAbbreviation(location.timeZone || defaultTimeZone)}
                                </span>
                                {!row.hasManagerShifts && (
                                  <button
                                    type="button"
                                    onClick={() =>
                                      row.usesLocationCustomShifts
                                        ? openShiftModalForLocation(location.id)
                                        : setIsPresetModalOpen(true)
                                    }
                                    title={
                                      row.usesLocationCustomShifts
                                        ? `Edit shift times for ${location.name}`
                                        : 'Edit default shift times'
                                    }
                                    className="font-sans inline-flex items-center gap-0.5 text-[10px] font-semibold text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white underline cursor-pointer"
                                  >
                                    <Pencil className="w-2.5 h-2.5" />
                                    <span>Edit times</span>
                                  </button>
                                )}
                                {isOverrideActive && (
                                  <button
                                    type="button"
                                    onClick={() =>
                                      setOverrideByLocationMap((prev) => ({ ...prev, [location.id]: false }))
                                    }
                                    className="font-sans text-[10px] font-semibold text-amber-700 dark:text-amber-400 underline cursor-pointer"
                                  >
                                    Re-lock
                                  </button>
                                )}
                              </div>
                            )}
                          </div>
                        )}
                      </td>

                      {/* COLUMN 3: INTERACTIVE SPOTS */}
                      <td className="py-2.5 px-3" onClick={(e) => e.stopPropagation()}>
                        {!isEffectiveOpen ? (
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                              Locked by Shift Coordinator
                            </span>
                            {isSuperAdmin && (
                              <button
                                type="button"
                                onClick={() => {
                                  setOverrideByLocationMap((prev) => ({ ...prev, [location.id]: true }));
                                  setSelectedLocationId(location.id);
                                }}
                                className="inline-flex items-center gap-1 px-2 py-1 rounded-md bg-amber-50 dark:bg-amber-950/60 hover:bg-amber-100 dark:hover:bg-amber-900/60 text-amber-800 dark:text-amber-300 border border-amber-300 dark:border-amber-700 text-[11px] font-semibold transition-colors whitespace-nowrap cursor-pointer"
                                title="Super Admin: Override lock and open fallback shifts for this date"
                              >
                                <ShieldCheck className="w-3.5 h-3.5" />
                                <span>Override Lock</span>
                              </button>
                            )}
                          </div>
                        ) : activeShift && activeShift.stalls.length > 0 ? (
                          <div className="flex flex-wrap items-center gap-1.5">
                            {activeShift.stalls.map((spotNum) => {
                              const occupiedInfo = activeShift.occupiedMap[spotNum];
                              const isTaken = Boolean(occupiedInfo);
                              const isBlocked = activeShift.blockedStalls.includes(spotNum);
                              const isSpotSelected = isRowSelected && selectedSpotNumber === spotNum;

                              if (isBlocked) {
                                return (
                                  <span
                                    key={spotNum}
                                    title={`Spot #${spotNum} — Blocked by manager`}
                                    className="inline-flex items-center gap-1 px-2 py-1 rounded-lg border border-rose-200 dark:border-rose-900/70 bg-rose-50/70 dark:bg-rose-950/40 text-rose-700 dark:text-rose-400 text-[11px] font-mono tabular-nums cursor-not-allowed whitespace-nowrap"
                                  >
                                    <Ban className="w-3 h-3 shrink-0" />
                                    <span>#{spotNum} Blocked</span>
                                  </span>
                                );
                              }

                              if (isTaken && occupiedInfo) {
                                return (
                                  <span
                                    key={spotNum}
                                    title={`Spot #${spotNum} taken by ${occupiedInfo.truckName} (${occupiedInfo.shiftLabel})`}
                                    className="inline-flex items-center gap-1 px-2 py-1 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-100 dark:bg-slate-800/80 text-slate-500 dark:text-slate-400 text-[11px] font-mono tabular-nums cursor-not-allowed max-w-[140px]"
                                  >
                                    <span className="shrink-0">#{spotNum}</span>
                                    <span className="font-sans truncate text-[10px]">
                                      {occupiedInfo.truckName}
                                    </span>
                                  </span>
                                );
                              }

                              return (
                                <button
                                  key={spotNum}
                                  type="button"
                                  onClick={() => {
                                    setSelectedLocationId(location.id);
                                    setSelectedSpotNumber(spotNum);
                                  }}
                                  className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border text-[11px] font-mono tabular-nums font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                                    isSpotSelected
                                      ? 'bg-emerald-600 text-white border-emerald-600'
                                      : 'bg-emerald-50/60 dark:bg-emerald-950/40 text-emerald-800 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800/80 hover:bg-emerald-100 dark:hover:bg-emerald-900/60'
                                  }`}
                                >
                                  {isSpotSelected && <Check className="w-3 h-3 stroke-[2.5] shrink-0" />}
                                  <span>#{spotNum}</span>
                                  <span className="font-sans font-medium opacity-90">
                                    {isSpotSelected ? 'Selected' : 'Open'}
                                  </span>
                                </button>
                              );
                            })}
                          </div>
                        ) : (
                          <span className="text-[11px] text-slate-400">No stalls configured</span>
                        )}
                      </td>

                      {/* COLUMN 4: DAILY RATE */}
                      <td className="py-2.5 px-3 text-right font-mono tabular-nums whitespace-nowrap">
                        {isEffectiveOpen && rowFee !== null ? (
                          <div>
                            <div className="font-bold text-slate-900 dark:text-white">
                              ${Number(rowFee).toFixed(2)}
                            </div>
                            <div className="text-[10px] font-sans text-slate-500 dark:text-slate-400">
                              {activeShift?.pricingMode === 'fixed_override' ? 'Flat rate' : 'Dynamic'}
                            </div>
                          </div>
                        ) : (
                          <span className="text-slate-400 dark:text-slate-600">—</span>
                        )}
                      </td>

                      {/* COLUMN 5: DIRECT ROW ACTION */}
                      <td className="py-2.5 pl-3 pr-4 text-right whitespace-nowrap" onClick={(e) => e.stopPropagation()}>
                        {!isEffectiveOpen ? (
                          <span className="text-[11px] text-slate-400 dark:text-slate-500 font-medium">
                            Locked
                          </span>
                        ) : truckConflict ? (
                          <span
                            title={`Already booked at ${truckConflict.locationName} (Spot #${truckConflict.spotNumber})`}
                            className="inline-flex items-center gap-1 text-[11px] font-semibold text-rose-600 dark:text-rose-400"
                          >
                            <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                            <span>Conflict</span>
                          </span>
                        ) : rowTargetSpot === null ? (
                          <span className="text-[11px] font-semibold text-slate-400 dark:text-slate-500">
                            Full
                          </span>
                        ) : (
                          <button
                            type="button"
                            disabled={isSubmitting}
                            onClick={() => {
                              setSelectedLocationId(location.id);
                              setSelectedSpotNumber(rowTargetSpot);
                              executeSpotBooking(row, rowTargetSpot);
                            }}
                            className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap disabled:opacity-50 ${
                              isRowSelected
                                ? 'bg-emerald-600 hover:bg-emerald-700 text-white'
                                : 'bg-slate-900 hover:bg-slate-800 dark:bg-slate-800 dark:hover:bg-slate-700 text-white'
                            }`}
                          >
                            {isRowSubmitting ? 'Booking...' : `Book #${rowTargetSpot}`}
                          </button>
                        )}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>

        {/* SECTION 3: COMPACT BOOKING SUMMARY & CONFIRMATION FOOTER */}
        {selectedRow && (
          <div className="border-t border-slate-200 dark:border-slate-800 bg-slate-50/85 dark:bg-slate-950/70 px-4 py-3 space-y-2.5">
            {/* Truck Shift Conflict Warning */}
            {selectedRow.truckConflict && (
              <div className="px-3 py-2 rounded-lg bg-rose-50 dark:bg-rose-950/50 border border-rose-200 dark:border-rose-800/70 text-rose-900 dark:text-rose-200 text-xs flex items-start gap-2">
                <AlertTriangle className="w-4 h-4 text-rose-600 dark:text-rose-400 shrink-0 mt-0.5" />
                <div>
                  <span className="font-bold">Shift conflict for {selectedTruck?.name}:</span>{' '}
                  already booked at <strong>{selectedRow.truckConflict.locationName}</strong> (Spot #
                  {selectedRow.truckConflict.spotNumber}) for {selectedRow.truckConflict.shiftLabel} on{' '}
                  {selectedDateIso}. Switch shift, pick another date, or change the active truck in the header.
                </div>
              </div>
            )}

            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
              {/* Selection Summary & Rate Breakdown */}
              <div className="min-w-0 space-y-1">
                <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-slate-700 dark:text-slate-300">
                  <span className="font-bold text-slate-900 dark:text-white">
                    {selectedTruck?.name || 'No Truck'}
                  </span>
                  <span className="text-slate-400" aria-hidden="true">→</span>
                  <span className="font-semibold text-slate-900 dark:text-white">
                    {selectedRow.location.name}
                  </span>
                  <span className="text-slate-300 dark:text-slate-700" aria-hidden="true">·</span>
                  <span className="font-mono tabular-nums font-semibold text-emerald-700 dark:text-emerald-400">
                    {selectedRow.isEffectiveOpen ? `Spot #${selectedSpotNumber}` : 'Locked'}
                  </span>
                  <span className="text-slate-300 dark:text-slate-700" aria-hidden="true">·</span>
                  <span className="font-mono tabular-nums">{selectedDateIso}</span>
                  {selectedRow.activeShift && (
                    <>
                      <span className="text-slate-300 dark:text-slate-700" aria-hidden="true">·</span>
                      <span>
                        {selectedRow.activeShift.name} ({selectedRow.activeShift.startFormatted} –{' '}
                        {selectedRow.activeShift.endFormatted})
                      </span>
                    </>
                  )}
                  {selectedRow.isEffectiveOpen && (
                    <>
                      <span className="text-slate-300 dark:text-slate-700" aria-hidden="true">·</span>
                      <span className="font-mono tabular-nums font-bold text-slate-900 dark:text-white">
                        ${Number(selectedRate).toFixed(2)}/day
                      </span>
                      {selectedRow.activeShift?.pricingBreakdown &&
                        selectedRow.activeShift.pricingBreakdown.length > 0 && (
                          <button
                            type="button"
                            onClick={() => setShowItemizedBreakdown((prev) => !prev)}
                            className="inline-flex items-center gap-0.5 text-[11px] font-semibold text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white underline cursor-pointer"
                          >
                            <span>{pricingPolicy?.showItemizedPricingBreakdown || showItemizedBreakdown ? 'Hide rate' : 'Rate details'}</span>
                            {pricingPolicy?.showItemizedPricingBreakdown || showItemizedBreakdown ? (
                              <ChevronUp className="w-3 h-3" />
                            ) : (
                              <ChevronDown className="w-3 h-3" />
                            )}
                          </button>
                        )}
                    </>
                  )}
                </div>

                {(pricingPolicy?.showItemizedPricingBreakdown || showItemizedBreakdown) &&
                  selectedRow.activeShift?.pricingBreakdown && (
                    <div className="flex flex-wrap items-center gap-x-3 gap-y-0.5 text-[11px] font-mono tabular-nums text-slate-600 dark:text-slate-400">
                      {selectedRow.activeShift.pricingBreakdown.map((step, idx) => (
                        <span key={idx}>• {step}</span>
                      ))}
                    </div>
                  )}
              </div>

              {/* Optional Note + Primary Confirm Button */}
              <div className="flex flex-wrap sm:flex-nowrap items-center gap-2 shrink-0">
                <input
                  type="text"
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="Optional arrival note..."
                  aria-label="Optional booking note"
                  className="w-full sm:w-48 px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-emerald-500"
                />

                <button
                  type="button"
                  disabled={isSubmitting || !selectedSpotIsBookable}
                  onClick={() => executeSpotBooking(selectedRow, selectedSpotNumber)}
                  className={`px-4 py-1.5 rounded-lg text-xs font-bold transition-colors whitespace-nowrap shrink-0 cursor-pointer flex items-center justify-center gap-1.5 ${
                    selectedSpotIsBookable
                      ? 'bg-emerald-600 hover:bg-emerald-700 text-white'
                      : 'bg-slate-200 dark:bg-slate-800 text-slate-500 dark:text-slate-400 cursor-not-allowed'
                  }`}
                >
                  {isSubmitting ? (
                    <span>Reserving...</span>
                  ) : !selectedRow.isEffectiveOpen ? (
                    <span>Locked (No Shift)</span>
                  ) : selectedRow.truckConflict ? (
                    <span>Shift Conflict</span>
                  ) : !selectedSpotIsBookable ? (
                    <span>Select an Open Spot</span>
                  ) : (
                    <>
                      <Check className="w-3.5 h-3.5 stroke-[2.5]" />
                      <span>
                        {!selectedRow.hasManagerShifts && isSuperAdmin && selectedRow.isOverrideActive
                          ? `Override & Book #${selectedSpotNumber}`
                          : `Confirm & Book Spot #${selectedSpotNumber}`}
                      </span>
                    </>
                  )}
                </button>
              </div>
            </div>
          </div>
        )}
      </div>

      {/* SHIFT CONFIGURATION MODAL */}
      {isShiftModalOpen && modalLocation && (
        <div className="fixed inset-0 z-50 bg-slate-950/75 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl max-w-lg w-full p-5 space-y-4 shadow-xl">
            <div className="flex items-center justify-between pb-3 border-b border-slate-200 dark:border-slate-800">
              <div>
                <h3 className="text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
                  <Clock className="w-4 h-4 text-slate-600 dark:text-slate-400" />
                  <span>Configure Location Shifts</span>
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  Managing shift schedule for <strong>{modalLocation.name}</strong>
                </p>
              </div>
              <button
                type="button"
                onClick={() => setIsShiftModalOpen(false)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                aria-label="Close shift configuration modal"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {shiftModalError && (
              <div className="px-3 py-2 rounded-lg bg-rose-50 dark:bg-rose-950/60 border border-rose-200 dark:border-rose-800 text-rose-800 dark:text-rose-200 text-xs font-semibold flex items-center gap-2">
                <AlertCircle className="w-4 h-4 shrink-0" />
                <span>{shiftModalError}</span>
              </div>
            )}

            {/* Existing Shifts */}
            <div className="space-y-2">
              <div className="flex items-center justify-between gap-2">
                <div className="text-xs font-semibold text-slate-600 dark:text-slate-400">
                  Configured Shifts ({getModalCurrentShifts(modalLocation).length})
                  {(!modalLocation.availableShifts || modalLocation.availableShifts.length === 0) && (
                    <span className="ml-1.5 text-[11px] font-normal text-slate-400 dark:text-slate-500">
                      (using global defaults)
                    </span>
                  )}
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setIsShiftModalOpen(false);
                    setEditingShiftId(null);
                    setIsPresetModalOpen(true);
                  }}
                  className="text-[11px] font-semibold text-emerald-700 dark:text-emerald-400 hover:underline cursor-pointer whitespace-nowrap"
                >
                  Edit Global Defaults
                </button>
              </div>

              <div className="space-y-1.5 max-h-60 overflow-y-auto pr-1">
                {getModalCurrentShifts(modalLocation).map((s) => {
                  const isEditingThis = editingShiftId === s.id;
                  if (isEditingThis) {
                    return (
                      <div
                        key={s.id}
                        className="p-3 rounded-lg bg-white dark:bg-slate-950 border border-emerald-400 dark:border-emerald-700 space-y-2.5"
                      >
                        <div>
                          <label className="text-[11px] font-semibold text-slate-700 dark:text-slate-300">
                            Shift Name
                          </label>
                          <input
                            type="text"
                            value={editShiftName}
                            onChange={(e) => setEditShiftName(e.target.value)}
                            className="w-full mt-1 px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-emerald-500"
                          />
                        </div>

                        <div className="grid grid-cols-2 gap-2">
                          <div>
                            <label className="text-[11px] font-semibold text-slate-700 dark:text-slate-300">
                              Start Time
                            </label>
                            <input
                              type="time"
                              value={editShiftStartTime}
                              onChange={(e) => {
                                setEditShiftStartTime(e.target.value);
                                setShiftModalError(null);
                              }}
                              className={`w-full mt-1 px-2 py-1.5 rounded-lg border bg-white dark:bg-slate-900 text-xs font-mono tabular-nums text-slate-900 dark:text-white ${
                                editShiftTimeError
                                  ? 'border-rose-400 dark:border-rose-600'
                                  : 'border-slate-300 dark:border-slate-700'
                              }`}
                            />
                          </div>
                          <div>
                            <label className="text-[11px] font-semibold text-slate-700 dark:text-slate-300">
                              End Time
                            </label>
                            <input
                              type="time"
                              value={editShiftEndTime}
                              onChange={(e) => {
                                setEditShiftEndTime(e.target.value);
                                setShiftModalError(null);
                              }}
                              className={`w-full mt-1 px-2 py-1.5 rounded-lg border bg-white dark:bg-slate-900 text-xs font-mono tabular-nums text-slate-900 dark:text-white ${
                                editShiftTimeError
                                  ? 'border-rose-400 dark:border-rose-600'
                                  : 'border-slate-300 dark:border-slate-700'
                              }`}
                            />
                          </div>
                        </div>

                        {editShiftTimeError && (
                          <div className="flex items-center gap-1.5 text-[11px] font-semibold text-rose-600 dark:text-rose-400">
                            <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                            <span>{editShiftTimeError}</span>
                          </div>
                        )}

                        <div>
                          <label className="text-[11px] font-semibold text-slate-700 dark:text-slate-300">
                            Active Days
                          </label>
                          <div className="grid grid-cols-7 gap-1 mt-1">
                            {[0, 1, 2, 3, 4, 5, 6].map((dayNum) => {
                              const isChecked = editShiftDays.includes(dayNum);
                              return (
                                <button
                                  key={dayNum}
                                  type="button"
                                  onClick={() =>
                                    setEditShiftDays((prev) =>
                                      isChecked ? prev.filter((d) => d !== dayNum) : [...prev, dayNum]
                                    )
                                  }
                                  className={`py-1 rounded-md text-[11px] font-semibold transition-colors cursor-pointer ${
                                    isChecked
                                      ? 'bg-slate-900 dark:bg-white text-white dark:text-slate-900'
                                      : 'bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-400'
                                  }`}
                                >
                                  {dayNamesList[dayNum]}
                                </button>
                              );
                            })}
                          </div>
                        </div>

                        <div className="flex items-center justify-end gap-2 pt-1">
                          <button
                            type="button"
                            onClick={() => setEditingShiftId(null)}
                            className="px-2.5 py-1 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                          >
                            Cancel
                          </button>
                          <button
                            type="button"
                            disabled={isSavingShift || !editShiftName.trim() || Boolean(editShiftTimeError)}
                            onClick={handleSaveEditedLocationShift}
                            className="px-3 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
                          >
                            {isSavingShift ? 'Saving...' : 'Save Changes'}
                          </button>
                        </div>
                      </div>
                    );
                  }

                  return (
                    <div
                      key={s.id}
                      className="px-3 py-2 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 flex items-center justify-between gap-2"
                    >
                      <div className="min-w-0">
                        <div className="font-semibold text-xs text-slate-900 dark:text-white truncate">
                          {s.name}
                        </div>
                        <div className="text-[11px] font-mono tabular-nums text-slate-500 dark:text-slate-400">
                          {formatTime12h(s.startTime)} – {formatTime12h(s.endTime)} ·{' '}
                          <span className="font-sans">
                            {s.daysOfWeek && s.daysOfWeek.length > 0 && s.daysOfWeek.length < 7
                              ? s.daysOfWeek.map((d) => dayNamesList[d]).join(', ')
                              : 'Everyday'}
                          </span>
                        </div>
                      </div>

                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          type="button"
                          onClick={() => startEditingLocationShift(s)}
                          className="p-1.5 text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white hover:bg-slate-200/70 dark:hover:bg-slate-800 rounded-lg cursor-pointer"
                          title={`Edit ${s.name}`}
                        >
                          <Pencil className="w-3.5 h-3.5" />
                        </button>
                        {getModalCurrentShifts(modalLocation).length > 1 && (
                          <button
                            type="button"
                            onClick={() => handleDeleteLocationShift(s.id)}
                            className="p-1.5 text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950 rounded-lg cursor-pointer"
                            title="Delete Shift"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Create Custom Shift Form */}
            <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-950/70 border border-slate-200 dark:border-slate-800 space-y-3">
              <div className="text-xs font-bold text-slate-900 dark:text-white flex items-center gap-1.5">
                <Plus className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                <span>Add Custom Shift</span>
              </div>

              <div className="space-y-2.5">
                <div>
                  <label className="text-[11px] font-semibold text-slate-700 dark:text-slate-300">
                    Shift Name
                  </label>
                  <input
                    type="text"
                    placeholder="e.g. Breakfast Service, Evening Market"
                    value={newShiftName}
                    onChange={(e) => setNewShiftName(e.target.value)}
                    className="w-full mt-1 px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-emerald-500"
                  />
                </div>

                <div className="grid grid-cols-2 gap-2.5">
                  <div>
                    <label className="text-[11px] font-semibold text-slate-700 dark:text-slate-300">
                      Start Time
                    </label>
                    <input
                      type="time"
                      value={newShiftStartTime}
                      onChange={(e) => {
                        setNewShiftStartTime(e.target.value);
                        setShiftModalError(null);
                      }}
                      className={`w-full mt-1 px-2.5 py-1.5 rounded-lg border bg-white dark:bg-slate-900 text-xs font-mono tabular-nums text-slate-900 dark:text-white ${
                        newShiftTimeError
                          ? 'border-rose-400 dark:border-rose-600'
                          : 'border-slate-300 dark:border-slate-700'
                      }`}
                    />
                  </div>
                  <div>
                    <label className="text-[11px] font-semibold text-slate-700 dark:text-slate-300">
                      End Time
                    </label>
                    <input
                      type="time"
                      value={newShiftEndTime}
                      onChange={(e) => {
                        setNewShiftEndTime(e.target.value);
                        setShiftModalError(null);
                      }}
                      className={`w-full mt-1 px-2.5 py-1.5 rounded-lg border bg-white dark:bg-slate-900 text-xs font-mono tabular-nums text-slate-900 dark:text-white ${
                        newShiftTimeError
                          ? 'border-rose-400 dark:border-rose-600'
                          : 'border-slate-300 dark:border-slate-700'
                      }`}
                    />
                  </div>
                </div>

                {newShiftTimeError && (
                  <div className="flex items-center gap-1.5 text-[11px] font-semibold text-rose-600 dark:text-rose-400">
                    <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                    <span>{newShiftTimeError}</span>
                  </div>
                )}

                <div>
                  <label className="text-[11px] font-semibold text-slate-700 dark:text-slate-300">
                    Active Days
                  </label>
                  <div className="grid grid-cols-7 gap-1 mt-1">
                    {[0, 1, 2, 3, 4, 5, 6].map((dayNum) => {
                      const isChecked = newShiftDays.includes(dayNum);
                      return (
                        <button
                          key={dayNum}
                          type="button"
                          onClick={() => {
                            setNewShiftDays((prev) =>
                              isChecked ? prev.filter((d) => d !== dayNum) : [...prev, dayNum]
                            );
                          }}
                          className={`py-1 rounded-md text-[11px] font-semibold transition-colors cursor-pointer ${
                            isChecked
                              ? 'bg-slate-900 dark:bg-white text-white dark:text-slate-900'
                              : 'bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-400'
                          }`}
                        >
                          {dayNamesList[dayNum]}
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>

              <button
                type="button"
                disabled={isSavingShift || !newShiftName.trim() || Boolean(newShiftTimeError)}
                onClick={handleCreateLocationShift}
                className="w-full py-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold cursor-pointer transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
              >
                {isSavingShift ? 'Saving Shift...' : 'Save Shift to Location'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* GLOBAL DEFAULT SHIFT TIMES MODAL */}
      <EditFastShiftPresetsModal
        isOpen={isPresetModalOpen}
        onClose={() => setIsPresetModalOpen(false)}
        onSaved={(updatedPresets, updatedTimeZone) => {
          setFastShiftPresets(updatedPresets);
          if (updatedTimeZone) {
            setDefaultTimeZone(updatedTimeZone);
          }
          const activeTzLabel = getTimeZoneAbbreviation(updatedTimeZone || defaultTimeZone);
          setSuccessMsg(`Default shift times & timezone (${activeTzLabel}) updated across the Spot Matrix.`);
        }}
      />
    </div>
  );
};

export default VisualSpotPicker;
