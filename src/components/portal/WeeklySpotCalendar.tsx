import React, { useState, useEffect, useMemo } from 'react';
import { 
  Calendar as CalendarIcon, ChevronLeft, ChevronRight, Plus, 
  Edit2, Trash2, MapPin, Truck as TruckIcon, Clock, Filter, 
  CheckCircle2, AlertTriangle, X, RefreshCw, Copy, Check, 
  Info, User, Phone, Zap, FileText, ChevronDown, Sparkles,
  Layers, ExternalLink, ShieldCheck, Search, CalendarDays, Grid, SlidersHorizontal
} from 'lucide-react';
import { Location, Schedule, Truck } from '../../types';
import { SleekDatePicker, SleekTimePicker, formatTime12h } from '../common/SleekDatePicker';
import { scheduleService } from '../../services/scheduleService';
import { locationService } from '../../services/locationService';
import { truckService } from '../../services/truckService';
import { FastShiftPreset, fastShiftPresetService, DEFAULT_FAST_SHIFT_PRESETS } from '../../services/fastShiftPresetService';
import { EditFastShiftPresetsModal } from './EditFastShiftPresetsModal';
import { useAuth } from '../../firebase';
import { Link } from 'react-router-dom';
import { 
  isQuotaError, 
  markQuotaExhausted, 
  FALLBACK_LOCATIONS, 
  FALLBACK_TRUCKS, 
  FALLBACK_SCHEDULES 
} from '../../services/quotaFallbackService';

interface WeeklySpotCalendarProps {
  initialLocationId?: string;
  onSchedulesUpdated?: () => void;
}

export function WeeklySpotCalendar({ initialLocationId, onSchedulesUpdated }: WeeklySpotCalendarProps) {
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
  const [loading, setLoading] = useState(true);

  // Filter and View states
  const [selectedLocationId, setSelectedLocationId] = useState<string>(initialLocationId || 'all');
  const [viewMode, setViewMode] = useState<'matrix' | 'board' | 'month'>('matrix');
  const [searchTruckQuery, setSearchTruckQuery] = useState('');
  const [filterShiftType, setFilterShiftType] = useState<string>('all'); // all, lunch, dinner

  // Week Navigation State
  const [currentWeekStart, setCurrentWeekStart] = useState<Date>(() => {
    const d = new Date();
    // Start at Monday of current week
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

  // Modal States for Add / Edit / Inspect
  const [isAddModalOpen, setIsAddModalOpen] = useState(false);
  const [isEditModalOpen, setIsEditModalOpen] = useState(false);
  const [selectedScheduleForEdit, setSelectedScheduleForEdit] = useState<Schedule | null>(null);
  const [inspectSchedule, setInspectSchedule] = useState<{ schedule: Schedule; truck?: Truck; location?: Location } | null>(null);
  const [scheduleToDelete, setScheduleToDelete] = useState<Schedule | null>(null);
  const [deleting, setDeleting] = useState(false);

  // Form State for Add / Edit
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

  // UI feedback & copy
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; message: string } | null>(null);
  const [copiedScheduleText, setCopiedScheduleText] = useState(false);

  // Load initial data & attach real-time subscription
  useEffect(() => {
    loadData();

    const unsubscribe = scheduleService.subscribeToSchedules((updatedSchedules) => {
      setAllSchedules(updatedSchedules);
    });

    return () => {
      unsubscribe();
    };
  }, []);

  useEffect(() => {
    setSelectedLocationId(initialLocationId || 'all');
  }, [initialLocationId]);

  const loadData = async () => {
    setLoading(true);
    try {
      let locs = await locationService.getAllLocations();
      if (locs.length === 0) {
        locs = await locationService.seedDefaultLocations().catch(() => []);
      }
      setLocations(locs);

      const [schedulesList, trucksList] = await Promise.all([
        scheduleService.getAllSchedules().catch(() => [] as Schedule[]),
        truckService.getAllTrucks().catch(() => [] as Truck[])
      ]);

      setAllSchedules(schedulesList);
      const truckMap: Record<string, Truck> = {};
      trucksList.forEach(t => { truckMap[t.id] = t; });
      setTrucks(truckMap);
    } catch (err: any) {
      if (isQuotaError(err)) {
        markQuotaExhausted();
        setLocations(FALLBACK_LOCATIONS);
        setAllSchedules(FALLBACK_SCHEDULES);
        const truckMap: Record<string, Truck> = {};
        FALLBACK_TRUCKS.forEach(t => { truckMap[t.id] = t; });
        setTrucks(truckMap);
      } else {
        console.warn('Notice loading weekly spot calendar data:', err);
      }
    } finally {
      setLoading(false);
    }
  };

  const showNotification = (type: 'success' | 'error', message: string) => {
    setFeedback({ type, message });
    setTimeout(() => setFeedback(null), 4000);
  };

  // Week Days Array (Monday to Sunday)
  const weekDays = useMemo(() => {
    const days: { date: Date; dateStr: string; dayName: string; formattedDate: string; isToday: boolean; isPast: boolean }[] = [];
    const todayStr = new Date().toISOString().split('T')[0];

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
  }, [currentWeekStart]);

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
    
    // First day of month
    const firstDay = new Date(year, month, 1);
    // Last day of month
    const lastDay = new Date(year, month + 1, 0);
    
    // Monday = 0, Sunday = 6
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
    
    const todayStr = new Date().toISOString().split('T')[0];

    // Previous month padding days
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

    // Current month days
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

    // Next month padding days to complete standard 7-col grid rows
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
  }, [currentMonthDate]);

  // Navigate Weeks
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

  // Navigate Months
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

  // Filtered Locations for the matrix/calendar
  const displayLocations = useMemo(() => {
    if (selectedLocationId === 'all') {
      return locations;
    }
    return locations.filter(l => l.id === selectedLocationId);
  }, [locations, selectedLocationId]);

  // Filtered Schedules within current week
  const weekDateStrings = useMemo(() => weekDays.map(d => d.dateStr), [weekDays]);

  const weekSchedules = useMemo(() => {
    return allSchedules.filter(s => {
      const inWeek = weekDateStrings.includes(s.date);
      if (!inWeek) return false;

      // Filter by location if specified
      if (selectedLocationId !== 'all' && s.locationId !== selectedLocationId) return false;

      // Filter by search query (truck name or cuisine)
      if (searchTruckQuery.trim()) {
        const q = searchTruckQuery.toLowerCase();
        const truck = trucks[s.truckId];
        const truckName = (truck?.name || '').toLowerCase();
        const cuisine = (truck?.cuisine || '').toLowerCase();
        if (!truckName.includes(q) && !cuisine.includes(q)) return false;
      }

      // Filter by shift type (lunch: start before 14:00, dinner: start >= 14:00)
      if (filterShiftType === 'lunch') {
        const hour = parseInt(s.startTime.split(':')[0] || '12', 10);
        if (hour >= 15) return false;
      } else if (filterShiftType === 'dinner') {
        const hour = parseInt(s.startTime.split(':')[0] || '12', 10);
        if (hour < 15) return false;
      }

      return true;
    });
  }, [allSchedules, weekDateStrings, selectedLocationId, searchTruckQuery, filterShiftType, trucks]);

  // Filtered Schedules for Month View Grid
  const monthDateStrings = useMemo(() => monthDays.map(d => d.dateStr), [monthDays]);

  const monthSchedules = useMemo(() => {
    return allSchedules.filter(s => {
      const inMonthGrid = monthDateStrings.includes(s.date);
      if (!inMonthGrid) return false;

      if (selectedLocationId !== 'all' && s.locationId !== selectedLocationId) return false;

      if (searchTruckQuery.trim()) {
        const q = searchTruckQuery.toLowerCase();
        const truck = trucks[s.truckId];
        const truckName = (truck?.name || '').toLowerCase();
        const cuisine = (truck?.cuisine || '').toLowerCase();
        if (!truckName.includes(q) && !cuisine.includes(q)) return false;
      }

      if (filterShiftType === 'lunch') {
        const hour = parseInt(s.startTime.split(':')[0] || '12', 10);
        if (hour >= 15) return false;
      } else if (filterShiftType === 'dinner') {
        const hour = parseInt(s.startTime.split(':')[0] || '12', 10);
        if (hour < 15) return false;
      }

      return true;
    });
  }, [allSchedules, monthDateStrings, selectedLocationId, searchTruckQuery, filterShiftType, trucks]);

  // Capacity and Occupancy Stats for the week
  const weekMetrics = useMemo(() => {
    const totalPossibleSlots = displayLocations.reduce((acc, loc) => {
      return acc + (loc.maxTruckCapacity || 4) * 7;
    }, 0);

    const bookedCount = weekSchedules.length;
    const occupancyRate = totalPossibleSlots > 0 ? Math.round((bookedCount / totalPossibleSlots) * 100) : 0;
    
    const uniqueTrucksSet = new Set<string>();
    weekSchedules.forEach(s => uniqueTrucksSet.add(s.truckId));

    return {
      totalPossibleSlots,
      bookedCount,
      occupancyRate,
      uniqueTrucksCount: uniqueTrucksSet.size
    };
  }, [displayLocations, weekSchedules]);

  // Capacity and Occupancy Stats for the month
  const monthMetrics = useMemo(() => {
    const currentMonthOnlyDays = monthDays.filter(d => d.isCurrentMonth);
    const totalPossibleSlots = displayLocations.reduce((acc, loc) => {
      return acc + (loc.maxTruckCapacity || 4) * currentMonthOnlyDays.length;
    }, 0);

    const currentMonthDateStrings = currentMonthOnlyDays.map(d => d.dateStr);
    const currentMonthSchedules = monthSchedules.filter(s => currentMonthDateStrings.includes(s.date));
    const bookedCount = currentMonthSchedules.length;
    const occupancyRate = totalPossibleSlots > 0 ? Math.round((bookedCount / totalPossibleSlots) * 100) : 0;
    
    const uniqueTrucksSet = new Set<string>();
    currentMonthSchedules.forEach(s => uniqueTrucksSet.add(s.truckId));

    return {
      totalPossibleSlots,
      bookedCount,
      occupancyRate,
      uniqueTrucksCount: uniqueTrucksSet.size
    };
  }, [displayLocations, monthDays, monthSchedules]);

  const activeMetrics = viewMode === 'month' ? monthMetrics : weekMetrics;
  const activeRangeTitle = viewMode === 'month' ? monthRangeTitle : weekRangeTitle;

  // Helper to open Add modal for a specific location, spot, date
  const handleOpenAddModal = (locationId?: string, spotNum?: number, dateStr?: string) => {
    const todayStr = new Date().toISOString().split('T')[0];
    let targetDate = dateStr || weekDays.find(d => !d.isPast)?.dateStr || todayStr;
    if (targetDate < todayStr) {
      targetDate = todayStr;
    }

    setFormLocationId(locationId || displayLocations[0]?.id || '');
    setFormSpotNumber(spotNum || 1);
    setFormDate(targetDate);
    
    const allTrucksList = Object.values(trucks);
    setFormTruckId(allTrucksList[0]?.id || '');
    setFormStartTime('11:00');
    setFormEndTime('14:30');
    setFormPreset('Lunch Shift');
    setFormStatus('confirmed');
    setFormNotes('');

    setIsAddModalOpen(true);
  };

  // Helper to open Edit modal for an existing schedule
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

    // Match preset if possible
    const match = shiftPresets.find(p => p.start === schedule.startTime && p.end === schedule.endTime);
    setFormPreset(match ? match.label : 'Custom Hours');

    setIsEditModalOpen(true);
  };

  // Preset Selection Change
  const handlePresetChange = (presetLabel: string) => {
    setFormPreset(presetLabel);
    const preset = shiftPresets.find(p => p.label === presetLabel);
    if (preset && preset.start && preset.end) {
      setFormStartTime(preset.start);
      setFormEndTime(preset.end);
    }
  };

  // Spot Conflict Detection Helper
  const checkSpotConflict = (scheduleIdToExclude?: string) => {
    return allSchedules.some(s => {
      if (scheduleIdToExclude && s.id === scheduleIdToExclude) return false;
      if (s.locationId !== formLocationId) return false;
      if (s.date !== formDate) return false;
      if (formSpotNumber && s.spotNumber && s.spotNumber !== formSpotNumber) return false;

      // Time overlap check: startA < endB && endA > startB
      const startA = formStartTime;
      const endA = formEndTime;
      const startB = s.startTime;
      const endB = s.endTime;

      return startA < endB && endA > startB;
    });
  };

  // Submit Add Shift
  const handleSaveAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    const todayStr = new Date().toISOString().split('T')[0];
    if (!formTruckId || !formLocationId || !formDate || !formStartTime || !formEndTime) {
      showNotification('error', 'Please complete all required schedule fields.');
      return;
    }

    if (formDate < todayStr) {
      showNotification('error', `Cannot assign shifts for past dates (${formDate}). Please select today or a future date.`);
      return;
    }

    if (formStartTime >= formEndTime) {
      showNotification('error', 'Shift start time must be before end time.');
      return;
    }

    const hasConflict = checkSpotConflict();
    if (hasConflict) {
      console.warn(`[WeeklySpotCalendar] Conflict detected for Spot #${formSpotNumber} on ${formDate}. Proceeding with override.`);
    }

    setIsSubmitting(true);
    try {
      const targetTruck = trucks[formTruckId];
      await scheduleService.createSchedule({
        truckId: formTruckId,
        locationId: formLocationId,
        date: formDate,
        startTime: formStartTime,
        endTime: formEndTime,
        spotNumber: formSpotNumber,
        status: formStatus,
        notes: formNotes.trim() || undefined,
        ownerId: targetTruck?.ownerId || currentUser?.uid || 'admin-assigned'
      });

      showNotification('success', `Assigned ${targetTruck?.name || 'Food Truck'} to Spot #${formSpotNumber} for ${formDate}.`);
      setIsAddModalOpen(false);
      await loadData();
      if (onSchedulesUpdated) onSchedulesUpdated();
    } catch (err: any) {
      console.error(err);
      showNotification('error', `Failed to create shift assignment: ${err.message}`);
    } finally {
      setIsSubmitting(false);
    }
  };

  // Submit Edit Shift
  const handleSaveEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedScheduleForEdit) return;

    const todayStr = new Date().toISOString().split('T')[0];
    if (!formTruckId || !formLocationId || !formDate || !formStartTime || !formEndTime) {
      showNotification('error', 'Please fill in all required fields.');
      return;
    }

    if (formDate < todayStr) {
      showNotification('error', `Cannot reschedule shifts to past dates (${formDate}). Please select today or a future date.`);
      return;
    }

    if (formStartTime >= formEndTime) {
      showNotification('error', 'Shift start time must be before end time.');
      return;
    }

    const hasConflict = checkSpotConflict(selectedScheduleForEdit.id);
    if (hasConflict) {
      console.warn(`[WeeklySpotCalendar] Conflict detected for Spot #${formSpotNumber} on ${formDate}. Proceeding with update.`);
    }

    setIsSubmitting(true);
    try {
      await scheduleService.updateSchedule(selectedScheduleForEdit.id, {
        truckId: formTruckId,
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
      await loadData();
      if (onSchedulesUpdated) onSchedulesUpdated();
    } catch (err: any) {
      console.error(err);
      showNotification('error', `Failed to update shift: ${err.message}`);
    } finally {
      setIsSubmitting(false);
    }
  };

  // Quick Notes draft state
  const [inspectNotesDraft, setInspectNotesDraft] = useState('');

  useEffect(() => {
    if (inspectSchedule) {
      setInspectNotesDraft(inspectSchedule.schedule.notes || '');
    }
  }, [inspectSchedule]);

  // Delete Shift
  const handleDeleteSchedule = async () => {
    if (!scheduleToDelete) return;
    setDeleting(true);
    try {
      await scheduleService.deleteSchedule(scheduleToDelete.id);
      showNotification('success', 'Shift assignment removed from schedule.');
      setScheduleToDelete(null);
      await loadData();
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
    try {
      await scheduleService.updateSchedule(scheduleId, { status: newStatus });
      showNotification('success', `Shift status updated to ${newStatus?.toUpperCase()}.`);
      if (inspectSchedule && inspectSchedule.schedule.id === scheduleId) {
        setInspectSchedule(prev => prev ? { ...prev, schedule: { ...prev.schedule, status: newStatus } } : null);
      }
      await loadData();
      if (onSchedulesUpdated) onSchedulesUpdated();
    } catch (err: any) {
      showNotification('error', `Failed to update status: ${err.message}`);
    }
  };

  // Quick Stall / Bay Reassignment Action
  const handleQuickSpotChange = async (scheduleId: string, newSpotNumber: number) => {
    try {
      await scheduleService.updateSchedule(scheduleId, { spotNumber: newSpotNumber });
      showNotification('success', `Reassigned shift to Stall / Bay #${newSpotNumber}.`);
      if (inspectSchedule && inspectSchedule.schedule.id === scheduleId) {
        setInspectSchedule(prev => prev ? { ...prev, schedule: { ...prev.schedule, spotNumber: newSpotNumber } } : null);
      }
      await loadData();
      if (onSchedulesUpdated) onSchedulesUpdated();
    } catch (err: any) {
      showNotification('error', `Failed to reassign stall: ${err.message}`);
    }
  };

  // Quick Time / Preset Reschedule Action
  const handleQuickTimeChange = async (scheduleId: string, startTime: string, endTime: string) => {
    try {
      await scheduleService.updateSchedule(scheduleId, { startTime, endTime });
      showNotification('success', `Shift hours updated to ${formatTime12h(startTime)} - ${formatTime12h(endTime)}.`);
      if (inspectSchedule && inspectSchedule.schedule.id === scheduleId) {
        setInspectSchedule(prev => prev ? { ...prev, schedule: { ...prev.schedule, startTime, endTime } } : null);
      }
      await loadData();
      if (onSchedulesUpdated) onSchedulesUpdated();
    } catch (err: any) {
      showNotification('error', `Failed to update shift hours: ${err.message}`);
    }
  };

  // Quick Date Reschedule Action
  const handleQuickDateChange = async (scheduleId: string, newDate: string) => {
    if (!newDate) return;
    const todayIso = new Date().toISOString().split('T')[0];
    if (newDate < todayIso) {
      showNotification('error', `Cannot move shift to a past date (${newDate}). Please select today or a future date.`);
      return;
    }
    try {
      await scheduleService.updateSchedule(scheduleId, { date: newDate });
      showNotification('success', `Shift rescheduled to ${newDate}.`);
      if (inspectSchedule && inspectSchedule.schedule.id === scheduleId) {
        setInspectSchedule(prev => prev ? { ...prev, schedule: { ...prev.schedule, date: newDate } } : null);
      }
      await loadData();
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
      await loadData();
      if (onSchedulesUpdated) onSchedulesUpdated();
    } catch (err: any) {
      showNotification('error', `Failed to save notes: ${err.message}`);
    }
  };

  // Copy Schedule Text Summary
  const handleCopyScheduleSummary = () => {
    const isMonth = viewMode === 'month';
    const relevantSchedules = isMonth ? monthSchedules : weekSchedules;

    if (relevantSchedules.length === 0) {
      showNotification('error', `No shifts booked for this ${isMonth ? 'month' : 'week'} to copy.`);
      return;
    }

    let summaryText = `REGIONAL FOOD TRUCK ROSTER & SPOT ALLOCATIONS\n${activeRangeTitle} (${isMonth ? 'Monthly View' : 'Weekly View'})\n=========================================\n\n`;

    const daysToIterate = isMonth ? monthDays.filter(d => d.isCurrentMonth) : weekDays;

    daysToIterate.forEach(day => {
      const daySchedules = relevantSchedules.filter(s => s.date === day.dateStr);
      summaryText += `📅 ${day.dateStr} (${daySchedules.length} shifts):\n`;
      if (daySchedules.length === 0) {
        summaryText += `  • No food trucks scheduled.\n\n`;
      } else {
        daySchedules.forEach(s => {
          const truck = trucks[s.truckId];
          const loc = locations.find(l => l.id === s.locationId);
          summaryText += `  • Spot #${s.spotNumber || 1}: ${truck?.name || 'Truck'} (${truck?.cuisine || 'Food'}) @ ${loc?.name || 'Location'}\n`;
          summaryText += `    Hours: ${s.startTime} - ${s.endTime} | Status: ${s.status || 'confirmed'}\n`;
        });
        summaryText += `\n`;
      }
    });

    navigator.clipboard.writeText(summaryText);
    setCopiedScheduleText(true);
    setTimeout(() => setCopiedScheduleText(false), 2500);
    showNotification('success', `${isMonth ? 'Month' : 'Week'} schedule roster copied to clipboard!`);
  };

  const allTrucksList = Object.values(trucks);

  return (
    <div className="space-y-6">
      {/* Feedback Banner */}
      {feedback && (
        <div className={`p-4 rounded-2xl text-xs font-semibold flex items-center justify-between shadow-xs transition-all ${
          feedback.type === 'success' 
            ? 'bg-emerald-50 text-emerald-800 border border-emerald-200' 
            : 'bg-rose-50 text-rose-800 border border-rose-200'
        }`}>
          <div className="flex items-center gap-2">
            {feedback.type === 'success' ? (
              <CheckCircle2 className="h-4 w-4 text-emerald-600 shrink-0" />
            ) : (
              <AlertTriangle className="h-4 w-4 text-rose-600 shrink-0" />
            )}
            <span>{feedback.message}</span>
          </div>
          <button onClick={() => setFeedback(null)} className="text-slate-400 hover:text-slate-600">
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

      {/* Main Calendar Controls & Header */}
      <div className="bg-white border border-slate-200 rounded-3xl p-5 sm:p-6 shadow-xs space-y-4">
        {/* Top Header Row */}
        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
          <div>
            <div className="flex items-center gap-2">
              <span className="text-[10px] font-bold uppercase tracking-wider text-indigo-700 bg-indigo-50 border border-indigo-100 px-2.5 py-0.5 rounded-md">
                {viewMode === 'month' ? 'Monthly Spot Overview' : 'Weekly Spot Allocation'}
              </span>
              <span className="text-[10px] font-semibold text-slate-500">
                {activeMetrics.bookedCount} Active Shift Bookings
              </span>
            </div>
            <h2 className="text-xl font-extrabold text-slate-900 tracking-tight mt-1 flex items-center gap-2">
              <CalendarIcon className="h-5 w-5 text-indigo-600" />
              <span>Location Shift & Spot Master Schedule</span>
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Assign and balance food truck shifts across specific bays and power-equipped stalls.
            </p>
          </div>

          {/* Navigation Buttons */}
          <div className="flex items-center flex-wrap gap-2 pt-1 lg:pt-0">
            <div className="inline-flex items-center bg-slate-50 border border-slate-200 rounded-xl p-1 shadow-2xs">
              <button
                type="button"
                onClick={viewMode === 'month' ? handlePrevMonth : handlePrevWeek}
                title={viewMode === 'month' ? 'Previous Month' : 'Previous Week'}
                className="p-1.5 text-slate-600 hover:text-indigo-600 hover:bg-white rounded-lg transition-all cursor-pointer"
              >
                <ChevronLeft className="h-4 w-4" />
              </button>
              
              <button
                type="button"
                onClick={viewMode === 'month' ? handleTodayMonth : handleTodayWeek}
                className="px-3 py-1 text-xs font-bold text-slate-700 hover:text-indigo-600 hover:bg-white rounded-lg transition-all cursor-pointer"
              >
                {viewMode === 'month' ? 'Current Month' : 'Current Week'}
              </button>

              <button
                type="button"
                onClick={viewMode === 'month' ? handleNextMonth : handleNextWeek}
                title={viewMode === 'month' ? 'Next Month' : 'Next Week'}
                className="p-1.5 text-slate-600 hover:text-indigo-600 hover:bg-white rounded-lg transition-all cursor-pointer"
              >
                <ChevronRight className="h-4 w-4" />
              </button>
            </div>

            <span className="text-xs font-bold text-slate-800 bg-indigo-50/70 border border-indigo-100 px-3 py-1.5 rounded-xl whitespace-nowrap">
              {activeRangeTitle}
            </span>

            {canManage && (
              <button
                type="button"
                onClick={() => handleOpenAddModal()}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-bold text-white bg-indigo-600 hover:bg-indigo-700 rounded-xl transition-all shadow-xs shrink-0 cursor-pointer"
              >
                <Plus className="h-4 w-4" />
                <span>New Shift Assignment</span>
              </button>
            )}
          </div>
        </div>

        {/* Metrics Summary Bar */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-4 border-t border-slate-100">
          <div className="p-3 bg-slate-50/70 rounded-xl border border-slate-100">
            <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 block">
              {viewMode === 'month' ? 'Month Occupancy' : 'Week Occupancy'}
            </span>
            <div className="text-lg font-extrabold text-slate-900 mt-0.5 flex items-baseline gap-1.5">
              <span>{activeMetrics.occupancyRate}%</span>
              <span className="text-[11px] font-medium text-slate-500">of {activeMetrics.totalPossibleSlots} spot-days</span>
            </div>
          </div>

          <div className="p-3 bg-slate-50/70 rounded-xl border border-slate-100">
            <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 block">Total Shift Blocks</span>
            <div className="text-lg font-extrabold text-slate-900 mt-0.5">
              <span>{activeMetrics.bookedCount}</span> <span className="text-xs font-semibold text-emerald-600">shifts booked</span>
            </div>
          </div>

          <div className="p-3 bg-slate-50/70 rounded-xl border border-slate-100">
            <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 block">Active Food Trucks</span>
            <div className="text-lg font-extrabold text-slate-900 mt-0.5">
              <span>{activeMetrics.uniqueTrucksCount}</span> <span className="text-xs font-normal text-slate-500">trucks rotating</span>
            </div>
          </div>

          <div className="p-3 bg-slate-50/70 rounded-xl border border-slate-100 flex items-center justify-between">
            <div>
              <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 block">Share Schedule</span>
              <button
                type="button"
                onClick={handleCopyScheduleSummary}
                className="mt-1 inline-flex items-center gap-1 text-xs font-bold text-indigo-600 hover:text-indigo-800 cursor-pointer"
              >
                {copiedScheduleText ? (
                  <>
                    <Check className="h-3.5 w-3.5 text-emerald-600" />
                    <span className="text-emerald-700">Copied!</span>
                  </>
                ) : (
                  <>
                    <Copy className="h-3.5 w-3.5" />
                    <span>Copy Roster Text</span>
                  </>
                )}
              </button>
            </div>
          </div>
        </div>

        {/* Filter and View Toggles Bar */}
        <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3 pt-3 border-t border-slate-100">
          <div className="flex flex-wrap items-center gap-2.5 flex-1">
            {/* Location Selector */}
            <div className="flex items-center gap-1.5">
              <span className="text-xs font-semibold text-slate-500 flex items-center gap-1">
                <MapPin className="h-3.5 w-3.5" /> Location:
              </span>
              <select
                value={selectedLocationId}
                onChange={(e) => setSelectedLocationId(e.target.value)}
                className="text-xs font-medium border border-slate-300 rounded-xl px-2.5 py-1.5 bg-white text-slate-700 focus:outline-none focus:ring-2 focus:ring-indigo-500"
              >
                <option value="all">All Locations ({locations.length})</option>
                {locations.map(loc => (
                  <option key={loc.id} value={loc.id}>{loc.name} ({loc.maxTruckCapacity || 4} spots)</option>
                ))}
              </select>
            </div>

            {/* Shift Filter (Lunch vs Dinner) */}
            <div className="flex items-center gap-1.5">
              <span className="text-xs font-semibold text-slate-500 flex items-center gap-1">
                <Clock className="h-3.5 w-3.5" /> Shift:
              </span>
              <select
                value={filterShiftType}
                onChange={(e) => setFilterShiftType(e.target.value)}
                className="text-xs font-medium border border-slate-300 rounded-xl px-2.5 py-1.5 bg-white text-slate-700 focus:outline-none focus:ring-2 focus:ring-indigo-500"
              >
                <option value="all">All Time Slots</option>
                <option value="lunch">☀️ Lunch Shifts (11am - 2:30pm)</option>
                <option value="dinner">🌙 Dinner Shifts (4:30pm - 8:30pm)</option>
              </select>
            </div>

            {/* Search Truck */}
            <div className="relative min-w-[180px]">
              <Search className="absolute left-2.5 top-2 h-3.5 w-3.5 text-slate-400" />
              <input
                type="text"
                placeholder="Filter by truck..."
                value={searchTruckQuery}
                onChange={(e) => setSearchTruckQuery(e.target.value)}
                className="w-full pl-8 pr-3 py-1.5 border border-slate-300 rounded-xl text-xs bg-slate-50/50 focus:bg-white focus:outline-none focus:ring-2 focus:ring-indigo-500"
              />
            </div>
          </div>

          {/* Responsive View Switcher Toggle Bar: [ Day ] [ Week ] [ Month ] */}
          <div className="flex items-center gap-1 bg-slate-100 p-1 rounded-xl shrink-0 self-start sm:self-auto border border-slate-200/60 shadow-2xs">
            <button
              type="button"
              onClick={() => setViewMode('board')}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all flex items-center gap-1.5 cursor-pointer ${
                viewMode === 'board' 
                  ? 'bg-white text-indigo-600 shadow-2xs' 
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <CalendarIcon className="h-3.5 w-3.5" />
              <span>Day</span>
            </button>

            <button
              type="button"
              onClick={() => setViewMode('matrix')}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all flex items-center gap-1.5 cursor-pointer ${
                viewMode === 'matrix' 
                  ? 'bg-white text-indigo-600 shadow-2xs' 
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <Layers className="h-3.5 w-3.5" />
              <span>Week</span>
            </button>

            <button
              type="button"
              onClick={() => setViewMode('month')}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all flex items-center gap-1.5 cursor-pointer ${
                viewMode === 'month' 
                  ? 'bg-white text-indigo-600 shadow-2xs' 
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <CalendarDays className="h-3.5 w-3.5" />
              <span>Month</span>
            </button>
          </div>
        </div>
      </div>

      {/* CALENDAR BODY */}
      {loading ? (
        <div className="bg-white border border-slate-200 rounded-3xl p-12 text-center space-y-3">
          <RefreshCw className="h-8 w-8 text-indigo-600 animate-spin mx-auto" />
          <p className="text-xs font-medium text-slate-500">Loading booking roster...</p>
        </div>
      ) : displayLocations.length === 0 ? (
        <div className="bg-white border border-slate-200 rounded-3xl p-12 text-center space-y-3">
          <MapPin className="h-10 w-10 text-slate-300 mx-auto" />
          <h3 className="text-base font-bold text-slate-900">No Location Selected</h3>
          <p className="text-xs text-slate-500 max-w-sm mx-auto">
            No locations found matching your filter. Please choose a location from the selector above.
          </p>
        </div>
      ) : viewMode === 'month' ? (
        /* ================= 1. MONTH-AT-A-GLANCE GRID VIEW ================= */
        <div className="bg-white border border-slate-200 rounded-3xl overflow-hidden shadow-xs space-y-0">
          {/* Month Header Banner with Legend */}
          <div className="p-4 sm:p-5 bg-gradient-to-r from-slate-50 to-indigo-50/40 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <span className="p-2 bg-indigo-600 text-white rounded-xl shadow-2xs">
                <CalendarDays className="h-4 w-4" />
              </span>
              <div>
                <h3 className="text-sm sm:text-base font-extrabold text-slate-900 tracking-tight flex items-center gap-2">
                  <span>{monthRangeTitle} Shift Schedule</span>
                  <span className="text-[10px] font-bold uppercase tracking-wider text-indigo-700 bg-white border border-indigo-100 px-2 py-0.5 rounded-full">
                    Month Overview
                  </span>
                </h3>
                <p className="text-xs text-slate-500">
                  Live synced with <span className="font-mono text-indigo-600 font-semibold">booking_requests</span>. Click any shift dot or open day cell to inspect.
                </p>
              </div>
            </div>

            {/* Legend for Status Dots */}
            <div className="flex flex-wrap items-center gap-3 text-[11px] font-semibold text-slate-600 bg-white px-3 py-1.5 rounded-xl border border-slate-200/80 shadow-2xs">
              <div className="flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-full bg-emerald-500 ring-2 ring-emerald-100 shrink-0" />
                <span>Confirmed</span>
              </div>
              <div className="flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-full bg-amber-500 ring-2 ring-amber-100 shrink-0" />
                <span>Pending</span>
              </div>
              <div className="flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-full bg-rose-500 ring-2 ring-rose-100 shrink-0" />
                <span>Cancelled</span>
              </div>
              <div className="flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-full bg-slate-400 shrink-0" />
                <span>Past Date</span>
              </div>
            </div>
          </div>

          {/* 7-Column Responsive Month Calendar Grid */}
          <div className="overflow-x-auto">
            <div className="min-w-[860px]">
              {/* Day-of-week Headers */}
              <div className="grid grid-cols-7 border-b border-slate-200 bg-slate-50/80 text-xs font-bold text-slate-600 text-center">
                {['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].map((dayName, idx) => (
                  <div key={dayName} className={`py-3 border-r border-slate-200 last:border-r-0 ${idx >= 5 ? 'bg-slate-100/40 text-slate-500' : ''}`}>
                    <span className="hidden sm:inline">{['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'][idx]}</span>
                    <span className="sm:hidden">{dayName}</span>
                  </div>
                ))}
              </div>

              {/* Day Boxes Grid */}
              <div className="grid grid-cols-7 auto-rows-fr bg-slate-200 gap-px">
                {monthDays.map((day) => {
                  const daySchedules = monthSchedules.filter(s => s.date === day.dateStr);
                  const hasBookings = daySchedules.length > 0;

                  return (
                    <div
                      key={day.dateStr}
                      onClick={() => {
                        if (!day.isPast && canManage && !hasBookings) {
                          handleOpenAddModal(selectedLocationId !== 'all' ? selectedLocationId : undefined, 1, day.dateStr);
                        }
                      }}
                      className={`min-h-[120px] sm:min-h-[135px] p-2 flex flex-col justify-between transition-all group ${
                        !day.isCurrentMonth
                          ? 'bg-slate-50/50 text-slate-400'
                          : day.isToday
                          ? 'bg-indigo-50/40 ring-2 ring-inset ring-indigo-500 z-1'
                          : 'bg-white hover:bg-slate-50/80'
                      } ${!day.isPast && canManage && !hasBookings ? 'cursor-pointer' : ''}`}
                    >
                      {/* Day Number and Quick Action Header */}
                      <div>
                        <div className="flex items-center justify-between pb-1">
                          <div className="flex items-center gap-1.5">
                            <span
                              className={`inline-flex items-center justify-center text-xs font-bold w-6 h-6 rounded-lg ${
                                day.isToday
                                  ? 'bg-indigo-600 text-white shadow-2xs font-extrabold'
                                  : day.isCurrentMonth
                                  ? 'text-slate-900 group-hover:text-indigo-600 font-extrabold'
                                  : 'text-slate-400'
                              }`}
                            >
                              {day.dayNumber}
                            </span>
                            {day.isToday && (
                              <span className="text-[9px] font-black uppercase tracking-wider text-indigo-700 bg-indigo-100 px-1.5 py-0.5 rounded">
                                Today
                              </span>
                            )}
                          </div>

                          <div className="flex items-center gap-1">
                            {hasBookings && (
                              <span className="text-[10px] font-bold text-slate-600 bg-slate-100 px-1.5 py-0.2 rounded-md">
                                {daySchedules.length}
                              </span>
                            )}

                            {canManage && !day.isPast && (
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  handleOpenAddModal(selectedLocationId !== 'all' ? selectedLocationId : undefined, 1, day.dateStr);
                                }}
                                title={`Assign Shift on ${day.dateStr}`}
                                className="opacity-0 group-hover:opacity-100 transition-opacity p-1 text-indigo-600 hover:bg-indigo-50 rounded-md cursor-pointer"
                              >
                                <Plus className="h-3 w-3" />
                              </button>
                            )}
                          </div>
                        </div>

                        {/* List of Shift Badges inside day cell */}
                        <div className="space-y-1 mt-1 max-h-[96px] overflow-y-auto pr-0.5">
                          {daySchedules.map((sched) => {
                            const truck = trucks[sched.truckId];
                            const loc = locations.find(l => l.id === sched.locationId);
                            
                            // Status color dot code
                            const statusDotClass = day.isPast
                              ? 'bg-slate-400 ring-slate-200'
                              : sched.status === 'confirmed' || (sched.status as string) === 'approved' || sched.status === 'completed'
                              ? 'bg-emerald-500 ring-emerald-200'
                              : sched.status === 'pending' || sched.status === 'pending_approval'
                              ? 'bg-amber-500 ring-amber-200'
                              : 'bg-rose-500 ring-rose-200';

                            return (
                              <div
                                key={sched.id}
                                onClick={(e) => {
                                  e.stopPropagation();
                                  setInspectSchedule({ schedule: sched, truck, location: loc });
                                }}
                                title={`${truck?.name || 'Food Truck'} (${sched.startTime}-${sched.endTime}) - Click to inspect`}
                                className="p-1.5 rounded-lg bg-slate-50 hover:bg-indigo-50/90 border border-slate-200/80 hover:border-indigo-300 transition-all cursor-pointer shadow-2xs group/event"
                              >
                                <div className="flex items-center justify-between gap-1">
                                  <div className="flex items-center gap-1.5 min-w-0">
                                    <span className={`w-2 h-2 rounded-full shrink-0 ring-2 ${statusDotClass}`} />
                                    <span className="text-[11px] font-bold text-slate-800 group-hover/event:text-indigo-700 truncate">
                                      {truck?.name || 'Food Truck'}
                                    </span>
                                  </div>
                                  <span className="text-[9px] font-bold text-indigo-700 bg-indigo-50 px-1 py-0.2 rounded shrink-0">
                                    #{sched.spotNumber || 1}
                                  </span>
                                </div>
                                <div className="flex items-center justify-between text-[9px] text-slate-500 mt-0.5 font-mono">
                                  <span>{sched.startTime}</span>
                                  <span className="truncate max-w-[70px] text-right font-sans text-slate-400">
                                    {loc?.name ? loc.name.split(' ')[0] : ''}
                                  </span>
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      </div>

                      {/* Empty cell placeholder */}
                      {!hasBookings && (
                        <div className="pt-2 text-center text-[10px] text-slate-300 select-none">
                          {day.isPast ? (
                            <span className="italic text-[9px] text-slate-400">Past</span>
                          ) : canManage ? (
                            <span className="opacity-0 group-hover:opacity-100 text-indigo-600 font-semibold transition-opacity flex items-center justify-center gap-0.5">
                              <Plus className="h-2.5 w-2.5" /> Book
                            </span>
                          ) : (
                            <span className="italic text-[9px]">Open</span>
                          )}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        </div>
      ) : viewMode === 'matrix' ? (
        /* ================= 1. SPOT MATRIX VIEW ================= */
        <div className="bg-white border border-slate-200 rounded-3xl overflow-hidden shadow-xs">
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-left min-w-[900px]">
              <thead>
                <tr className="bg-slate-50/90 border-b border-slate-200 text-xs text-slate-600 font-bold">
                  <th className="p-3.5 w-56 sticky left-0 bg-slate-50 z-10 border-r border-slate-200">
                    Location & Spot
                  </th>
                  {weekDays.map(day => (
                    <th 
                      key={day.dateStr}
                      className={`p-3.5 text-center border-r border-slate-200 min-w-[120px] ${
                        day.isToday ? 'bg-indigo-50/60 text-indigo-950 font-extrabold' : ''
                      }`}
                    >
                      <div className="flex flex-col items-center">
                        <span className="text-[11px] uppercase tracking-wider">{day.dayName}</span>
                        <span className="text-sm font-bold text-slate-900">{day.formattedDate}</span>
                        {day.isToday && (
                          <span className="mt-0.5 text-[9px] font-bold text-white bg-indigo-600 px-1.5 py-0.2 rounded-full uppercase">
                            Today
                          </span>
                        )}
                      </div>
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200/80 text-xs">
                {displayLocations.map((loc) => {
                  const maxCapacity = loc.maxTruckCapacity || 4;
                  const spotsList = Array.from({ length: maxCapacity }, (_, i) => i + 1);

                  return (
                    <React.Fragment key={loc.id}>
                      {/* Location Header Row */}
                      <tr className="bg-slate-100/70 border-t-2 border-slate-300">
                        <td 
                          colSpan={8} 
                          className="p-2.5 px-4 font-extrabold text-slate-900 text-xs flex items-center justify-between"
                        >
                          <div className="flex items-center gap-2">
                            <MapPin className="h-4 w-4 text-indigo-600" />
                            <span>{loc.name}</span>
                            <span className="text-[10px] font-medium text-slate-500">
                              ({loc.address})
                            </span>
                          </div>
                          <div className="flex items-center gap-2">
                            {(loc.has50AmpPower ?? loc.amenities?.has50AmpPower) && (
                              <span className="text-[10px] font-semibold text-emerald-800 bg-emerald-50 border border-emerald-200 px-2 py-0.5 rounded">
                                50A Power
                              </span>
                            )}
                            <span className="text-[10px] font-bold text-indigo-700 bg-indigo-50 border border-indigo-100 px-2 py-0.5 rounded">
                              {maxCapacity} Parking Spots Total
                            </span>
                          </div>
                        </td>
                      </tr>

                      {/* Spot Rows */}
                      {spotsList.map(spotNum => (
                        <tr key={`${loc.id}-spot-${spotNum}`} className="hover:bg-slate-50/50 transition-colors">
                          {/* Spot Label Cell */}
                          <td className="p-3 font-semibold text-slate-800 sticky left-0 bg-white z-10 border-r border-slate-200 flex items-center justify-between">
                            <div className="flex items-center gap-1.5">
                              <span className="w-5 h-5 rounded-full bg-indigo-50 text-indigo-700 font-bold text-[10px] flex items-center justify-center border border-indigo-100">
                                #{spotNum}
                              </span>
                              <span className="text-xs font-bold text-slate-900">Spot {spotNum}</span>
                            </div>

                            {canManage && (
                              <button
                                type="button"
                                onClick={() => handleOpenAddModal(loc.id, spotNum)}
                                title={`Book Spot #${spotNum}`}
                                className="text-[10px] font-bold text-indigo-600 hover:text-indigo-800 hover:bg-indigo-50 p-1 rounded transition-colors"
                              >
                                + Book
                              </button>
                            )}
                          </td>

                          {/* Day Columns for this Spot */}
                          {weekDays.map(day => {
                            // Find matching schedule for this location, spot, and date
                            const matchedSchedules = weekSchedules.filter(s => {
                              return s.locationId === loc.id && 
                                     s.date === day.dateStr && 
                                     (s.spotNumber === spotNum || (!s.spotNumber && spotNum === 1));
                            });

                            return (
                              <td 
                                key={day.dateStr} 
                                className={`p-2 border-r border-slate-200 align-top ${
                                  day.isToday ? 'bg-indigo-50/20' : ''
                                }`}
                              >
                                {matchedSchedules.length > 0 ? (
                                  <div className="space-y-1.5">
                                    {matchedSchedules.map(sched => {
                                      const truck = trucks[sched.truckId];
                                      return (
                                        <div
                                          key={sched.id}
                                          className="group relative bg-white border border-indigo-200 hover:border-indigo-400 p-2 rounded-xl shadow-2xs transition-all hover:shadow-xs"
                                        >
                                          <div className="flex items-start justify-between gap-1">
                                            <div className="truncate">
                                              <button
                                                type="button"
                                                onClick={() => setInspectSchedule({ schedule: sched, truck, location: loc })}
                                                className="text-xs font-bold text-slate-900 hover:text-indigo-600 truncate text-left block"
                                                title={truck?.name || 'Food Truck'}
                                              >
                                                {truck?.name || 'Assigned Truck'}
                                              </button>
                                              <span className="text-[10px] text-slate-500 block truncate">
                                                {truck?.cuisine || 'Food'}
                                              </span>
                                            </div>

                                            {/* Action dropdown on hover */}
                                            {canManage && (
                                              <div className="flex items-center gap-0.5 opacity-80 group-hover:opacity-100 transition-opacity">
                                                <button
                                                  type="button"
                                                  onClick={() => handleOpenEditModal(sched)}
                                                  title="Edit Shift"
                                                  className="p-1 text-slate-400 hover:text-indigo-600 rounded hover:bg-slate-100"
                                                >
                                                  <Edit2 className="h-3 w-3" />
                                                </button>
                                                <button
                                                  type="button"
                                                  onClick={() => setScheduleToDelete(sched)}
                                                  title="Remove Shift"
                                                  className="p-1 text-slate-400 hover:text-rose-600 rounded hover:bg-slate-100"
                                                >
                                                  <Trash2 className="h-3 w-3" />
                                                </button>
                                              </div>
                                            )}
                                          </div>

                                          {/* Time Badge */}
                                          <div className="mt-1.5 flex items-center justify-between text-[10px] text-slate-600 font-medium">
                                            <span className="inline-flex items-center gap-1 font-mono text-[10px] bg-slate-50 px-1.5 py-0.5 rounded border border-slate-100">
                                              <Clock className="h-2.5 w-2.5 text-indigo-500" />
                                              {formatTime12h(sched.startTime)} - {formatTime12h(sched.endTime)}
                                            </span>

                                            <span className={`px-1.5 py-0.2 rounded text-[9px] font-bold uppercase ${
                                              sched.status === 'confirmed' 
                                                ? 'bg-emerald-50 text-emerald-700' 
                                                : sched.status === 'pending'
                                                ? 'bg-amber-50 text-amber-700'
                                                : 'bg-rose-50 text-rose-700'
                                            }`}>
                                              {sched.status || 'OK'}
                                            </span>
                                          </div>

                                          {sched.notes && (
                                            <p className="mt-1 text-[10px] text-amber-700 bg-amber-50/80 p-1 rounded line-clamp-1 italic">
                                              Note: {sched.notes}
                                            </p>
                                          )}
                                        </div>
                                      );
                                    })}
                                  </div>
                                ) : (
                                  /* Empty Spot Slot */
                                  day.isPast ? (
                                    <div className="w-full h-16 rounded-xl bg-slate-100/60 border border-slate-200/50 flex flex-col items-center justify-center text-[10px] text-slate-400 select-none cursor-not-allowed">
                                      <span className="font-semibold text-[10px]">Past Date</span>
                                    </div>
                                  ) : canManage ? (
                                    <button
                                      type="button"
                                      onClick={() => handleOpenAddModal(loc.id, spotNum, day.dateStr)}
                                      className="w-full h-16 border border-dashed border-slate-200 hover:border-indigo-400 hover:bg-indigo-50/40 rounded-xl flex flex-col items-center justify-center text-slate-400 hover:text-indigo-600 transition-all text-[11px] group"
                                      title={`Assign Shift to Spot #${spotNum} on ${day.formattedDate}`}
                                    >
                                      <Plus className="h-3.5 w-3.5 group-hover:scale-110 transition-transform" />
                                      <span className="text-[10px] font-medium mt-0.5 opacity-70 group-hover:opacity-100">Open Spot</span>
                                    </button>
                                  ) : (
                                    <div className="w-full h-16 rounded-xl bg-slate-50/40 border border-slate-100 flex items-center justify-center text-[10px] text-slate-300 italic">
                                      Vacant
                                    </div>
                                  )
                                )}
                              </td>
                            );
                          })}
                        </tr>
                      ))}
                    </React.Fragment>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      ) : (
        /* ================= 2. DAY BOARD VIEW ================= */
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 xl:grid-cols-7 gap-4">
          {weekDays.map(day => {
            const daySchedules = weekSchedules.filter(s => s.date === day.dateStr);

            return (
              <div 
                key={day.dateStr}
                className={`bg-white border rounded-3xl p-4 shadow-xs flex flex-col justify-between transition-all ${
                  day.isToday ? 'border-indigo-400 ring-2 ring-indigo-100' : 'border-slate-200'
                }`}
              >
                <div>
                  {/* Day Column Header */}
                  <div className="flex items-center justify-between pb-3 border-b border-slate-100">
                    <div>
                      <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 block">
                        {day.dayName}
                      </span>
                      <h4 className="text-sm font-extrabold text-slate-900">{day.formattedDate}</h4>
                    </div>

                    <div className="flex items-center gap-1">
                      {day.isToday && (
                        <span className="text-[9px] font-bold text-white bg-indigo-600 px-2 py-0.5 rounded-full uppercase">
                          Today
                        </span>
                      )}
                      <span className="text-xs font-bold text-slate-600 bg-slate-100 px-2 py-0.5 rounded-lg">
                        {daySchedules.length}
                      </span>
                    </div>
                  </div>

                  {/* Scheduled Shifts in Column */}
                  <div className="mt-3 space-y-2.5">
                    {daySchedules.length === 0 ? (
                      <div className="py-8 text-center text-slate-400">
                        <Clock className="h-6 w-6 mx-auto mb-1 opacity-40" />
                        <p className="text-[11px] italic">No shifts assigned</p>
                      </div>
                    ) : (
                      daySchedules.map(sched => {
                        const truck = trucks[sched.truckId];
                        const loc = locations.find(l => l.id === sched.locationId);

                        return (
                          <div
                            key={sched.id}
                            onClick={() => setInspectSchedule({ schedule: sched, truck, location: loc })}
                            className="bg-slate-50 hover:bg-white border border-slate-200 hover:border-indigo-400 p-3 rounded-2xl shadow-2xs transition-all space-y-2 cursor-pointer group"
                          >
                            <div className="flex items-start justify-between gap-1">
                              <div>
                                <span className="text-[10px] font-bold text-indigo-700 bg-indigo-50 border border-indigo-100 px-1.5 py-0.2 rounded">
                                  Spot #{sched.spotNumber || 1}
                                </span>
                                <h5 className="font-bold text-slate-900 text-xs mt-1 truncate max-w-[140px]">
                                  {truck?.name || 'Food Truck'}
                                </h5>
                                <span className="text-[10px] text-slate-500 truncate block">
                                  {loc?.name || 'Location'}
                                </span>
                              </div>

                              {canManage && (
                                <div className="flex items-center gap-0.5">
                                  <button
                                    type="button"
                                    onClick={() => handleOpenEditModal(sched)}
                                    className="p-1 text-slate-400 hover:text-indigo-600 rounded"
                                  >
                                    <Edit2 className="h-3 w-3" />
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => setScheduleToDelete(sched)}
                                    className="p-1 text-slate-400 hover:text-rose-600 rounded"
                                  >
                                    <Trash2 className="h-3 w-3" />
                                  </button>
                                </div>
                              )}
                            </div>

                            <div className="flex items-center justify-between text-[10px] pt-1.5 border-t border-slate-200/60">
                              <span className="font-mono text-slate-600">
                                {formatTime12h(sched.startTime)} - {formatTime12h(sched.endTime)}
                              </span>
                              <span className={`font-semibold uppercase text-[9px] px-1.5 rounded ${
                                sched.status === 'confirmed' ? 'bg-emerald-100 text-emerald-800' : 'bg-amber-100 text-amber-800'
                              }`}>
                                {sched.status || 'confirmed'}
                              </span>
                            </div>
                          </div>
                        );
                      })
                    )}
                  </div>
                </div>

                {/* Add Shift button at bottom of day column */}
                {canManage && (
                  <div className="pt-3 mt-3 border-t border-slate-100">
                    {day.isPast ? (
                      <div className="w-full py-1.5 text-center text-[11px] font-semibold text-slate-400 bg-slate-100 rounded-xl cursor-not-allowed">
                        Past Date
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={() => handleOpenAddModal(selectedLocationId !== 'all' ? selectedLocationId : undefined, 1, day.dateStr)}
                        className="w-full py-2 text-xs font-semibold text-indigo-600 hover:text-indigo-800 hover:bg-indigo-50 border border-indigo-200 rounded-xl transition-colors flex items-center justify-center gap-1"
                      >
                        <Plus className="h-3.5 w-3.5" />
                        <span>Assign Shift</span>
                      </button>
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      {/* ================= MODAL: ADD SHIFT ASSIGNMENT ================= */}
      {isAddModalOpen && canManage && (
        <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-xs z-50 flex items-center justify-center p-4 overflow-y-auto">
          <div className="bg-white rounded-3xl shadow-2xl max-w-lg w-full p-6 sm:p-7 space-y-4 animate-in fade-in zoom-in duration-150 my-6 border border-slate-100">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div className="flex items-center gap-2">
                <div className="w-8 h-8 rounded-xl bg-indigo-50 text-indigo-600 flex items-center justify-center font-bold">
                  <CalendarIcon className="h-4 w-4" />
                </div>
                <div>
                  <h3 className="text-base font-extrabold text-slate-900">Assign Food Truck Shift</h3>
                  <p className="text-xs text-slate-500">Allocate a specific location bay and operating hours.</p>
                </div>
              </div>
              <button
                onClick={() => setIsAddModalOpen(false)}
                className="text-slate-400 hover:text-slate-600 p-1 rounded-lg"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form onSubmit={handleSaveAdd} className="space-y-4 text-xs">
              {/* 1. Location Selection */}
              <div>
                <label className="block font-bold text-slate-700 mb-1" htmlFor="add-location">
                  Parking Location *
                </label>
                <select
                  id="add-location"
                  required
                  value={formLocationId}
                  onChange={(e) => {
                    setFormLocationId(e.target.value);
                    setFormSpotNumber(1);
                  }}
                  className="w-full px-3 py-2 border border-slate-300 rounded-xl font-medium focus:outline-none focus:ring-2 focus:ring-indigo-500 bg-white"
                >
                  {locations.map(loc => (
                    <option 
                      key={loc.id} 
                      value={loc.id}
                      disabled={loc.status === 'closed'}
                    >
                      {loc.name} ({loc.maxTruckCapacity || 4} spots max - {loc.zone || 'Bellevue'}) {loc.status === 'closed' ? '🔒 [CLOSED]' : loc.status === 'maintenance' ? '⚠️ [MAINTENANCE]' : ''}
                    </option>
                  ))}
                </select>
              </div>

              {/* 2. Spot Number Selection */}
              <div>
                <label className="block font-bold text-slate-700 mb-1" htmlFor="add-spot">
                  Designated Parking Spot Bay *
                </label>
                {(() => {
                  const currLoc = locations.find(l => l.id === formLocationId);
                  const maxSpots = currLoc?.maxTruckCapacity || 4;
                  return (
                    <div className="grid grid-cols-4 gap-2">
                      {Array.from({ length: maxSpots }, (_, idx) => idx + 1).map(num => (
                        <button
                          key={num}
                          type="button"
                          onClick={() => setFormSpotNumber(num)}
                          className={`py-2 px-3 rounded-xl font-bold text-xs border transition-all text-center ${
                            formSpotNumber === num 
                              ? 'bg-indigo-600 text-white border-indigo-600 shadow-2xs' 
                              : 'bg-slate-50 hover:bg-slate-100 text-slate-700 border-slate-200'
                          }`}
                        >
                          Spot #{num}
                        </button>
                      ))}
                    </div>
                  );
                })()}
              </div>

              {/* 3. Food Truck Selection */}
              <div>
                <label className="block font-bold text-slate-700 mb-1" htmlFor="add-truck">
                  Assigned Food Truck *
                </label>
                <select
                  id="add-truck"
                  required
                  value={formTruckId}
                  onChange={(e) => setFormTruckId(e.target.value)}
                  className="w-full px-3 py-2 border border-slate-300 rounded-xl font-medium focus:outline-none focus:ring-2 focus:ring-indigo-500 bg-white"
                >
                  <option value="">-- Choose Food Truck --</option>
                  {allTrucksList.map(t => (
                    <option key={t.id} value={t.id}>
                      {t.name} ({t.cuisine})
                    </option>
                  ))}
                </select>
              </div>

              {/* 4. Date Selection */}
              <div>
                <SleekDatePicker
                  label="Shift Date"
                  value={formDate}
                  onChange={(val) => setFormDate(val)}
                  minDate={new Date().toISOString().split('T')[0]}
                  required
                  darkTheme={false}
                />
                {formDate && formDate < new Date().toISOString().split('T')[0] && (
                  <p className="text-xs text-rose-600 font-bold mt-1">Past dates cannot be scheduled.</p>
                )}
              </div>

              {/* 5. Shift Presets */}
              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="block font-bold text-slate-700">
                    Shift Template Preset:
                  </label>
                  <button
                    type="button"
                    onClick={() => setIsPresetModalOpen(true)}
                    className="text-[10px] font-bold text-indigo-600 hover:underline flex items-center gap-1 cursor-pointer"
                  >
                    <SlidersHorizontal className="w-3 h-3" />
                    Edit Presets
                  </button>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {shiftPresets.map(p => (
                    <button
                      key={p.label}
                      type="button"
                      onClick={() => handlePresetChange(p.label)}
                      className={`px-2.5 py-1 rounded-lg text-xs font-semibold transition-all border ${
                        formPreset === p.label 
                          ? 'bg-indigo-50 text-indigo-700 border-indigo-300 shadow-2xs font-bold' 
                          : 'bg-slate-50 text-slate-600 border-slate-200 hover:bg-slate-100'
                      }`}
                    >
                      <span className="mr-1">{p.icon}</span>
                      <span>{p.label}</span>
                    </button>
                  ))}
                </div>
              </div>

              {/* 6. Start & End Times */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <SleekTimePicker
                  label="Shift Start Time"
                  value={formStartTime}
                  onChange={(val) => {
                    setFormStartTime(val);
                    setFormPreset('Custom Hours');
                  }}
                  required
                  darkTheme={false}
                />

                <SleekTimePicker
                  label="Shift End Time"
                  value={formEndTime}
                  onChange={(val) => {
                    setFormEndTime(val);
                    setFormPreset('Custom Hours');
                  }}
                  required
                  darkTheme={false}
                />
              </div>

              {/* 7. Status & Notes */}
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold text-slate-700 mb-1" htmlFor="add-status">
                    Assignment Status
                  </label>
                  <select
                    id="add-status"
                    value={formStatus}
                    onChange={(e) => setFormStatus(e.target.value as any)}
                    className="w-full px-3 py-2 border border-slate-300 rounded-xl font-medium focus:outline-none focus:ring-2 focus:ring-indigo-500 bg-white"
                  >
                    <option value="confirmed">Confirmed</option>
                    <option value="pending">Pending Approval</option>
                    <option value="cancelled">Cancelled</option>
                  </select>
                </div>

                <div>
                  <label className="block font-bold text-slate-700 mb-1" htmlFor="add-notes">
                    Logistics / Spot Notes
                  </label>
                  <input
                    id="add-notes"
                    type="text"
                    placeholder="e.g. 50A hookup required"
                    value={formNotes}
                    onChange={(e) => setFormNotes(e.target.value)}
                    className="w-full px-3 py-2 border border-slate-300 rounded-xl font-medium focus:outline-none focus:ring-2 focus:ring-indigo-500"
                  />
                </div>
              </div>

              <div className="flex items-center justify-end gap-2.5 pt-3 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setIsAddModalOpen(false)}
                  className="px-4 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-100 rounded-xl transition-colors"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSubmitting}
                  className="px-4 py-2 text-xs font-bold text-white bg-indigo-600 rounded-xl hover:bg-indigo-700 transition-colors disabled:opacity-50 inline-flex items-center gap-1.5 shadow-xs"
                >
                  {isSubmitting && <RefreshCw className="h-3.5 w-3.5 animate-spin" />}
                  Confirm Shift Booking
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ================= MODAL: EDIT / MODIFY SHIFT ASSIGNMENT ================= */}
      {isEditModalOpen && canManage && selectedScheduleForEdit && (
        <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-xs z-50 flex items-center justify-center p-4 overflow-y-auto">
          <div className="bg-white rounded-3xl shadow-2xl max-w-lg w-full p-6 sm:p-7 space-y-4 animate-in fade-in zoom-in duration-150 my-6 border border-slate-100">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div className="flex items-center gap-2">
                <div className="w-8 h-8 rounded-xl bg-indigo-50 text-indigo-600 flex items-center justify-center font-bold">
                  <Edit2 className="h-4 w-4" />
                </div>
                <div>
                  <h3 className="text-base font-extrabold text-slate-900">Modify Shift Assignment</h3>
                  <p className="text-xs text-slate-500">Update truck slot, timing, or relocate spot.</p>
                </div>
              </div>
              <button
                onClick={() => {
                  setIsEditModalOpen(false);
                  setSelectedScheduleForEdit(null);
                }}
                className="text-slate-400 hover:text-slate-600 p-1 rounded-lg"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form onSubmit={handleSaveEdit} className="space-y-4 text-xs">
              {/* Location */}
              <div>
                <label className="block font-bold text-slate-700 mb-1" htmlFor="edit-location">
                  Location *
                </label>
                <select
                  id="edit-location"
                  required
                  value={formLocationId}
                  onChange={(e) => setFormLocationId(e.target.value)}
                  className="w-full px-3 py-2 border border-slate-300 rounded-xl font-medium focus:outline-none focus:ring-2 focus:ring-indigo-500 bg-white"
                >
                  {locations.map(loc => (
                    <option 
                      key={loc.id} 
                      value={loc.id}
                      disabled={loc.status === 'closed'}
                    >
                      {loc.name} ({loc.maxTruckCapacity || 4} spots) {loc.status === 'closed' ? '🔒 [CLOSED]' : loc.status === 'maintenance' ? '⚠️ [MAINTENANCE]' : ''}
                    </option>
                  ))}
                </select>
              </div>

              {/* Spot Number */}
              <div>
                <label className="block font-bold text-slate-700 mb-1">
                  Designated Parking Spot Bay *
                </label>
                {(() => {
                  const currLoc = locations.find(l => l.id === formLocationId);
                  const maxSpots = currLoc?.maxTruckCapacity || 4;
                  return (
                    <div className="grid grid-cols-4 gap-2">
                      {Array.from({ length: maxSpots }, (_, idx) => idx + 1).map(num => (
                        <button
                          key={num}
                          type="button"
                          onClick={() => setFormSpotNumber(num)}
                          className={`py-2 px-3 rounded-xl font-bold text-xs border transition-all text-center ${
                            formSpotNumber === num 
                              ? 'bg-indigo-600 text-white border-indigo-600 shadow-2xs' 
                              : 'bg-slate-50 hover:bg-slate-100 text-slate-700 border-slate-200'
                          }`}
                        >
                          Spot #{num}
                        </button>
                      ))}
                    </div>
                  );
                })()}
              </div>

              {/* Food Truck */}
              <div>
                <label className="block font-bold text-slate-700 mb-1" htmlFor="edit-truck">
                  Food Truck *
                </label>
                <select
                  id="edit-truck"
                  required
                  value={formTruckId}
                  onChange={(e) => setFormTruckId(e.target.value)}
                  className="w-full px-3 py-2 border border-slate-300 rounded-xl font-medium focus:outline-none focus:ring-2 focus:ring-indigo-500 bg-white"
                >
                  {allTrucksList.map(t => (
                    <option key={t.id} value={t.id}>
                      {t.name} ({t.cuisine})
                    </option>
                  ))}
                </select>
              </div>

              {/* Date */}
              <div>
                <label className="block font-bold text-slate-700 mb-1" htmlFor="edit-date">
                  Date *
                </label>
                <input
                  id="edit-date"
                  type="date"
                  required
                  min={new Date().toISOString().split('T')[0]}
                  value={formDate}
                  onChange={(e) => setFormDate(e.target.value)}
                  className="w-full px-3 py-2 border border-slate-300 rounded-xl font-medium focus:outline-none focus:ring-2 focus:ring-indigo-500"
                />
                {formDate && formDate < new Date().toISOString().split('T')[0] && (
                  <p className="text-xs text-rose-600 font-bold mt-1">Past dates cannot be scheduled.</p>
                )}
              </div>

              {/* Shift Presets */}
              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="block font-bold text-slate-700">
                    Preset Templates:
                  </label>
                  <button
                    type="button"
                    onClick={() => setIsPresetModalOpen(true)}
                    className="text-[10px] font-bold text-indigo-600 hover:underline flex items-center gap-1 cursor-pointer"
                  >
                    <SlidersHorizontal className="w-3 h-3" />
                    Edit Presets
                  </button>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {shiftPresets.map(p => (
                    <button
                      key={p.label}
                      type="button"
                      onClick={() => handlePresetChange(p.label)}
                      className={`px-2.5 py-1 rounded-lg text-xs font-semibold transition-all border ${
                        formPreset === p.label 
                          ? 'bg-indigo-50 text-indigo-700 border-indigo-300 shadow-2xs font-bold' 
                          : 'bg-slate-50 text-slate-600 border-slate-200 hover:bg-slate-100'
                      }`}
                    >
                      <span className="mr-1">{p.icon}</span>
                      <span>{p.label}</span>
                    </button>
                  ))}
                </div>
              </div>

              {/* Times */}
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold text-slate-700 mb-1" htmlFor="edit-start">
                    Start Time *
                  </label>
                  <input
                    id="edit-start"
                    type="time"
                    required
                    value={formStartTime}
                    onChange={(e) => {
                      setFormStartTime(e.target.value);
                      setFormPreset('Custom Hours');
                    }}
                    className="w-full px-3 py-2 border border-slate-300 rounded-xl font-medium focus:outline-none focus:ring-2 focus:ring-indigo-500"
                  />
                </div>

                <div>
                  <label className="block font-bold text-slate-700 mb-1" htmlFor="edit-end">
                    End Time *
                  </label>
                  <input
                    id="edit-end"
                    type="time"
                    required
                    value={formEndTime}
                    onChange={(e) => {
                      setFormEndTime(e.target.value);
                      setFormPreset('Custom Hours');
                    }}
                    className="w-full px-3 py-2 border border-slate-300 rounded-xl font-medium focus:outline-none focus:ring-2 focus:ring-indigo-500"
                  />
                </div>
              </div>

              {/* Status & Notes */}
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold text-slate-700 mb-1" htmlFor="edit-status">
                    Status
                  </label>
                  <select
                    id="edit-status"
                    value={formStatus}
                    onChange={(e) => setFormStatus(e.target.value as any)}
                    className="w-full px-3 py-2 border border-slate-300 rounded-xl font-medium focus:outline-none focus:ring-2 focus:ring-indigo-500 bg-white"
                  >
                    <option value="confirmed">Confirmed</option>
                    <option value="pending">Pending Approval</option>
                    <option value="cancelled">Cancelled</option>
                  </select>
                </div>

                <div>
                  <label className="block font-bold text-slate-700 mb-1" htmlFor="edit-notes">
                    Notes
                  </label>
                  <input
                    id="edit-notes"
                    type="text"
                    value={formNotes}
                    onChange={(e) => setFormNotes(e.target.value)}
                    className="w-full px-3 py-2 border border-slate-300 rounded-xl font-medium focus:outline-none focus:ring-2 focus:ring-indigo-500"
                  />
                </div>
              </div>

              <div className="flex items-center justify-between pt-3 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => {
                    setScheduleToDelete(selectedScheduleForEdit);
                    setIsEditModalOpen(false);
                  }}
                  className="text-xs font-bold text-rose-600 hover:text-rose-800 inline-flex items-center gap-1"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  <span>Remove Shift</span>
                </button>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setIsEditModalOpen(false);
                      setSelectedScheduleForEdit(null);
                    }}
                    className="px-4 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-100 rounded-xl transition-colors"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={isSubmitting}
                    className="px-4 py-2 text-xs font-bold text-white bg-indigo-600 rounded-xl hover:bg-indigo-700 transition-colors disabled:opacity-50 inline-flex items-center gap-1.5 shadow-xs"
                  >
                    {isSubmitting && <RefreshCw className="h-3.5 w-3.5 animate-spin" />}
                    Save Modifications
                  </button>
                </div>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ================= MODAL: INSPECT SHIFT DETAILS ================= */}
      {inspectSchedule && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/70 backdrop-blur-sm animate-in fade-in">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl p-6 max-w-lg w-full shadow-2xl space-y-5">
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

            {/* Quick Metadata & Control Grid */}
            <div className="grid grid-cols-2 gap-3 text-xs">
              <div className="p-3.5 rounded-2xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700">
                <label className="text-[10px] font-black uppercase tracking-wider text-slate-400 block mb-1">Service Date</label>
                {canManage ? (
                  <input
                    type="date"
                    value={inspectSchedule.schedule.date}
                    onChange={(e) => handleQuickDateChange(inspectSchedule.schedule.id, e.target.value)}
                    className="w-full py-1 px-2 bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-xl font-bold text-slate-900 dark:text-white text-xs focus:ring-2 focus:ring-indigo-500 cursor-pointer"
                  />
                ) : (
                  <span className="font-extrabold text-slate-900 dark:text-white text-sm block">{inspectSchedule.schedule.date}</span>
                )}
              </div>

              {/* Stall / Bay Reassign Dropdown */}
              <div className="p-3.5 rounded-2xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700">
                <label className="text-[10px] font-black uppercase tracking-wider text-slate-400 block mb-1">Stall / Bay Allocation</label>
                {canManage ? (
                  <select
                    value={inspectSchedule.schedule.spotNumber || 1}
                    onChange={(e) => handleQuickSpotChange(inspectSchedule.schedule.id, Number(e.target.value))}
                    className="w-full py-1 px-2 bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-xl font-black text-indigo-600 dark:text-indigo-400 text-xs focus:ring-2 focus:ring-indigo-500 cursor-pointer"
                  >
                    {Array.from({ length: inspectSchedule.location?.maxTruckCapacity || 4 }, (_, i) => i + 1).map(num => (
                      <option key={num} value={num}>Stall / Bay #{num}</option>
                    ))}
                  </select>
                ) : (
                  <span className="font-black text-indigo-600 dark:text-indigo-400 text-sm block">Stall #{inspectSchedule.schedule.spotNumber || 1}</span>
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
                          {preset.icon} {preset.label}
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

      {/* ================= MODAL: DELETE CONFIRMATION ================= */}
      {scheduleToDelete && canManage && (
        <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-xs z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl shadow-2xl max-w-md w-full p-6 space-y-4 animate-in fade-in zoom-in duration-150 border border-slate-100 text-center">
            <div className="w-12 h-12 bg-rose-50 border border-rose-100 text-rose-600 rounded-2xl flex items-center justify-center mx-auto">
              <Trash2 className="h-6 w-6" />
            </div>
            <div>
              <h4 className="text-base font-extrabold text-slate-900">Remove Shift Assignment?</h4>
              <p className="text-xs text-slate-500 mt-1">
                This will unassign the food truck from Spot #{scheduleToDelete.spotNumber || 1} on{' '}
                <strong className="text-slate-800">{scheduleToDelete.date}</strong> ({scheduleToDelete.startTime} - {scheduleToDelete.endTime}).
              </p>
            </div>

            <div className="flex justify-center gap-3 pt-3 border-t border-slate-100">
              <button
                type="button"
                onClick={() => setScheduleToDelete(null)}
                className="px-4 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-100 rounded-xl transition-colors"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleDeleteSchedule}
                disabled={deleting}
                className="px-4 py-2 text-xs font-bold text-white bg-rose-600 rounded-xl hover:bg-rose-700 transition-colors disabled:opacity-50 inline-flex items-center gap-1.5 shadow-xs"
              >
                {deleting && <RefreshCw className="h-3.5 w-3.5 animate-spin" />}
                Confirm Delete
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Fast Shift Preset Editor Modal */}
      <EditFastShiftPresetsModal
        isOpen={isPresetModalOpen}
        onClose={() => setIsPresetModalOpen(false)}
      />
    </div>
  );
}
