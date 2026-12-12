import React, { useState, useEffect, useMemo, useCallback } from 'react';
import {
  Clock,
  Calendar,
  MapPin,
  Plus,
  Trash2,
  Check,
  CheckCircle2,
  RefreshCw,
  Sun,
  Moon,
  Star,
  Coffee,
  Sunset,
  Layers,
  AlertCircle,
  X,
  Sparkles,
  Filter,
  DollarSign,
  CalendarDays,
  ShieldCheck,
  Zap,
  Sliders,
  SlidersHorizontal,
  Receipt,
  Percent,
  Shield,
  Globe
} from 'lucide-react';
import { Location, ShiftSchedule, ShiftPatternType } from '../../types';
import { SpotFeeConfig } from '../../types/ledger';
import { locationService } from '../../services/locationService';
import { shiftScheduleService, calculatePatternDates } from '../../services/shiftScheduleService';
import { fetchActiveLocationRate, calculateDynamicSpotFee, subscribeLocationRate } from '../../services/ledgerService';
import { fastShiftPresetService, FastShiftPreset, DEFAULT_FAST_SHIFT_PRESETS } from '../../services/fastShiftPresetService';
import { EditFastShiftPresetsModal } from '../portal/EditFastShiftPresetsModal';
import { SpotFeeManagementPortal } from '../SpotFeeManagementPortal';
import { getTimeZoneAbbreviation } from '../../utils/timeUtils';
import {
  SleekDatePicker,
  SleekTimePicker,
  SleekTimeRangePicker,
  SleekDateRangePicker,
  SleekMultiDatePicker,
  formatTime12h
} from '../common/SleekDatePicker';

export interface ShiftBuilderProps {
  locationId?: string;
  locations?: Location[];
  onShiftCreated?: () => void;
  className?: string;
}

const SHIFT_PRESETS = [
  {
    key: 'lunch',
    name: 'Lunch Shift',
    startTime: '11:00',
    endTime: '14:30',
    icon: Sun,
    color: 'from-amber-500 to-amber-600 text-amber-950 border-amber-300'
  },
  {
    key: 'dinner',
    name: 'Dinner Shift',
    startTime: '17:00',
    endTime: '21:00',
    icon: Moon,
    color: 'from-indigo-600 to-purple-600 text-white border-indigo-400'
  },
  {
    key: 'full_day',
    name: 'Full Day Shift',
    startTime: '10:00',
    endTime: '21:00',
    icon: Star,
    color: 'from-emerald-600 to-teal-600 text-white border-emerald-400'
  },
  {
    key: 'breakfast',
    name: 'Breakfast Shift',
    startTime: '07:00',
    endTime: '10:30',
    icon: Coffee,
    color: 'from-orange-500 to-amber-500 text-white border-orange-400'
  },
  {
    key: 'late_night',
    name: 'Late Night Shift',
    startTime: '21:00',
    endTime: '01:00',
    icon: Sunset,
    color: 'from-purple-800 to-slate-900 text-white border-purple-500'
  }
];

const DAY_LABELS = [
  { num: 0, short: 'Sun', full: 'Sunday' },
  { num: 1, short: 'Mon', full: 'Monday' },
  { num: 2, short: 'Tue', full: 'Tuesday' },
  { num: 3, short: 'Wed', full: 'Wednesday' },
  { num: 4, short: 'Thu', full: 'Thursday' },
  { num: 5, short: 'Fri', full: 'Friday' },
  { num: 6, short: 'Sat', full: 'Saturday' }
];

export const ShiftBuilder: React.FC<ShiftBuilderProps> = ({
  locationId: initialLocationId,
  locations: initialLocations,
  onShiftCreated,
  className = ''
}) => {
  // All hooks at the absolute top
  const [locations, setLocations] = useState<Location[]>(initialLocations || []);
  const [selectedLocationId, setSelectedLocationId] = useState<string>(initialLocationId || '');
  const [isLoadingLocations, setIsLoadingLocations] = useState<boolean>(!initialLocations || initialLocations.length === 0);

  // Form State
  const [selectedStalls, setSelectedStalls] = useState<number[]>([1]);
  const [pattern, setPattern] = useState<ShiftPatternType>('daily');
  const [shiftName, setShiftName] = useState<string>('Lunch Shift');
  const [timeSlotKey, setTimeSlotKey] = useState<string>('lunch');
  const [startTime, setStartTime] = useState<string>('11:00');
  const [endTime, setEndTime] = useState<string>('14:30');
  
  // Dates
  const todayIso = useMemo(() => new Date().toISOString().split('T')[0], []);
  const in30DaysIso = useMemo(() => {
    const d = new Date();
    d.setDate(d.getDate() + 30);
    return d.toISOString().split('T')[0];
  }, []);

  const [startDate, setStartDate] = useState<string>(todayIso);
  const [endDate, setEndDate] = useState<string>(in30DaysIso);
  const [daysOfWeek, setDaysOfWeek] = useState<number[]>([1, 2, 3, 4, 5]); // Default Mon-Fri
  const [specificDates, setSpecificDates] = useState<string[]>([]);
  const [customDateInput, setCustomDateInput] = useState<string>('');
  
  // Pricing, Deposit, Surge & Notes
  const [pricingMode, setPricingMode] = useState<'dynamic' | 'fixed_override'>('dynamic');
  const [locationRateConfig, setLocationRateConfig] = useState<SpotFeeConfig | null>(null);
  const [isLoadingRateConfig, setIsLoadingRateConfig] = useState<boolean>(false);
  const [dailyFee, setDailyFee] = useState<string>('50');
  const [depositRequired, setDepositRequired] = useState<string>('0');
  const [peakHourSurgePercent, setPeakHourSurgePercent] = useState<string>('0');
  const [chargeTrigger, setChargeTrigger] = useState<string>('immediate_upon_approval');
  const [notes, setNotes] = useState<string>('');

  // Fast Shift Presets & Default Booking Timezone State & Modal
  const [fastPresets, setFastPresets] = useState<FastShiftPreset[]>(DEFAULT_FAST_SHIFT_PRESETS);
  const [defaultTimeZone, setDefaultTimeZone] = useState<string>(() => fastShiftPresetService.getDefaultTimeZone());
  const [isEditPresetsModalOpen, setIsEditPresetsModalOpen] = useState<boolean>(false);

  // Property Strategy Matrix Modal State
  const [isMatrixModalOpen, setIsMatrixModalOpen] = useState<boolean>(false);

  // Combined Portal Tab Control: 'builder' | 'spot_fees' | 'synced_blocks'
  const [activePortalTab, setActivePortalTab] = useState<'builder' | 'spot_fees' | 'synced_blocks'>('builder');

  // Synced Firestore Shift Schedules
  const [syncedSchedules, setSyncedSchedules] = useState<ShiftSchedule[]>([]);
  const [isSubmitting, setIsSubmitting] = useState<boolean>(false);
  const [syncSuccessMsg, setSyncSuccessMsg] = useState<string | null>(null);
  const [syncErrorMsg, setSyncErrorMsg] = useState<string | null>(null);

  // Filter & Management State
  const [filterStall, setFilterStall] = useState<string>('all');
  const [filterPattern, setFilterPattern] = useState<string>('all');
  const [deleteConfirmId, setDeleteConfirmId] = useState<string | null>(null);
  const [isDeletingBatch, setIsDeletingBatch] = useState<boolean>(false);

  // Fetch locations if not passed
  useEffect(() => {
    if (initialLocations && initialLocations.length > 0) {
      setLocations(initialLocations);
      if (!selectedLocationId && initialLocations[0]?.id) {
        setSelectedLocationId(initialLocations[0].id);
      }
      setIsLoadingLocations(false);
      return;
    }

    let isMounted = true;
    const fetchLocations = async () => {
      try {
        setIsLoadingLocations(true);
        const fetched = await locationService.getAllLocations();
        if (isMounted) {
          setLocations(fetched);
          if (fetched.length > 0 && !selectedLocationId) {
            setSelectedLocationId(initialLocationId || fetched[0].id);
          }
        }
      } catch (err) {
        console.error('Error fetching locations in ShiftBuilder:', err);
      } finally {
        if (isMounted) setIsLoadingLocations(false);
      }
    };

    fetchLocations();
    return () => { isMounted = false; };
  }, [initialLocations, initialLocationId, selectedLocationId]);

  // Sync prop updates
  useEffect(() => {
    if (initialLocationId) {
      setSelectedLocationId(initialLocationId);
    }
  }, [initialLocationId]);

  // Active Location Object
  const selectedLocation = useMemo(() => {
    return locations.find((l) => l.id === selectedLocationId) || locations[0] || null;
  }, [locations, selectedLocationId]);

  // Total stalls available at this location
  const availableStallsList = useMemo(() => {
    if (!selectedLocation) return [1, 2, 3, 4];
    const maxCapacity = selectedLocation.totalSpots || selectedLocation.maxTruckCapacity || 4;
    return Array.from({ length: maxCapacity }, (_, i) => i + 1);
  }, [selectedLocation]);

  // Update selected stalls if location changes and stall becomes out of range
  useEffect(() => {
    if (availableStallsList.length > 0) {
      setSelectedStalls((prev) => {
        const valid = prev.filter((num) => availableStallsList.includes(num));
        return valid.length > 0 ? valid : [1];
      });
    }
  }, [availableStallsList]);

  // Real-time subscription to `shift_schedules` for selected location
  useEffect(() => {
    if (!selectedLocationId) return;

    const unsubscribe = shiftScheduleService.subscribeShiftSchedules(
      selectedLocationId,
      (items) => {
        setSyncedSchedules(items);
      },
      (err) => {
        console.error('Subscription error in ShiftBuilder:', err);
      }
    );

    return () => unsubscribe();
  }, [selectedLocationId]);

  // Real-time subscription to active property pricing matrix
  useEffect(() => {
    if (!selectedLocationId) return;
    setIsLoadingRateConfig(true);
    const unsubscribe = subscribeLocationRate(selectedLocationId, (cfg) => {
      setLocationRateConfig(cfg);
      setIsLoadingRateConfig(false);
      if (cfg.depositRequired !== undefined) {
        setDepositRequired(String(cfg.depositRequired));
      }
      if (cfg.chargeTrigger) {
        setChargeTrigger(cfg.chargeTrigger);
      }
    });

    return () => unsubscribe();
  }, [selectedLocationId]);

  // Live dynamic fee estimation preview for current shift parameters
  const dynamicPreview = useMemo(() => {
    if (!locationRateConfig) {
      return {
        baseRate: 50,
        finalFee: 50,
        dayMultiplierApplied: 1.0,
        timeWindowSurgePercent: 0,
        calculationSteps: ['Base standard fee: $50.00/day']
      };
    }
    return calculateDynamicSpotFee(locationRateConfig, {
      assignedStallNumber: selectedStalls[0] || 1,
      targetDate: startDate,
      startTime: startTime
    });
  }, [locationRateConfig, selectedStalls, startDate, startTime]);

  // Calculate target dates preview
  const previewDates = useMemo(() => {
    return calculatePatternDates(pattern, startDate, endDate, daysOfWeek, specificDates);
  }, [pattern, startDate, endDate, daysOfWeek, specificDates]);

  // Calculate total blocks to generate
  const totalBlocksToGenerate = useMemo(() => {
    return previewDates.length * selectedStalls.length;
  }, [previewDates, selectedStalls]);

  // Real-time subscription to Fast Shift Presets & Default Timezone from Firestore / platformSettings
  useEffect(() => {
    const unsub = fastShiftPresetService.subscribeSettings(({ presets, timeZone }) => {
      if (presets && presets.length > 0) {
        setFastPresets(presets);
      }
      if (timeZone) {
        setDefaultTimeZone(timeZone);
      }
    });
    return () => unsub();
  }, []);

  // Handle Dynamic Fast Preset Select
  const handleSelectFastPreset = (preset: FastShiftPreset) => {
    setTimeSlotKey(preset.id);
    setShiftName(preset.label);
    if (preset.start && preset.end) {
      setStartTime(preset.start);
      setEndTime(preset.end);
    }
  };

  // Legacy preset helper for backward compatibility
  const handleSelectPreset = (preset: typeof SHIFT_PRESETS[0]) => {
    setTimeSlotKey(preset.key);
    setShiftName(preset.name);
    setStartTime(preset.startTime);
    setEndTime(preset.endTime);
  };

  // Toggle Stall Selection
  const toggleStall = (stallNum: number) => {
    setSelectedStalls((prev) => {
      if (prev.includes(stallNum)) {
        if (prev.length === 1) return prev; // Keep at least one stall
        return prev.filter((n) => n !== stallNum);
      } else {
        return [...prev, stallNum].sort((a, b) => a - b);
      }
    });
  };

  // Toggle All Stalls
  const toggleAllStalls = () => {
    if (selectedStalls.length === availableStallsList.length) {
      setSelectedStalls([1]);
    } else {
      setSelectedStalls([...availableStallsList]);
    }
  };

  // Toggle Day of Week Selection
  const toggleDayOfWeek = (dayNum: number) => {
    setDaysOfWeek((prev) => {
      if (prev.includes(dayNum)) {
        if (prev.length === 1) return prev;
        return prev.filter((d) => d !== dayNum);
      } else {
        return [...prev, dayNum].sort((a, b) => a - b);
      }
    });
  };

  // Add Custom Date Tag
  const handleAddCustomDate = () => {
    if (!customDateInput) return;
    if (!specificDates.includes(customDateInput)) {
      setSpecificDates((prev) => [...prev, customDateInput].sort());
    }
    setCustomDateInput('');
  };

  // Remove Custom Date Tag
  const handleRemoveCustomDate = (dateToRemove: string) => {
    setSpecificDates((prev) => prev.filter((d) => d !== dateToRemove));
  };

  // Quick Date Shortcut Preset
  const applyDateRangeShortcut = (daysCount: number) => {
    const start = new Date();
    const end = new Date();
    end.setDate(end.getDate() + daysCount);
    setStartDate(start.toISOString().split('T')[0]);
    setEndDate(end.toISOString().split('T')[0]);
  };

  // Submit & Sync to `shift_schedules`
  const handleSyncShiftSchedules = async (e?: React.FormEvent | React.MouseEvent) => {
    if (e && typeof e.preventDefault === 'function') e.preventDefault();
    if (!selectedLocationId) {
      setSyncErrorMsg('Please select a parking hub location.');
      return;
    }
    if (selectedStalls.length === 0) {
      setSyncErrorMsg('Please select at least one stall number.');
      return;
    }
    if (!shiftName.trim()) {
      setSyncErrorMsg('Please enter a shift name.');
      return;
    }

    setIsSubmitting(true);
    setSyncSuccessMsg(null);
    setSyncErrorMsg(null);

    try {
      const parsedFee = parseFloat(dailyFee);
      const feeVal = !isNaN(parsedFee) && parsedFee >= 0 ? parsedFee : undefined;
      const parsedDeposit = parseFloat(depositRequired);
      const depositVal = !isNaN(parsedDeposit) && parsedDeposit >= 0 ? parsedDeposit : undefined;
      const parsedSurge = parseFloat(peakHourSurgePercent);
      const surgeVal = !isNaN(parsedSurge) && parsedSurge >= 0 ? parsedSurge : undefined;

      const result = await shiftScheduleService.syncShiftScheduleBlocks({
        locationId: selectedLocationId,
        stallNumbers: selectedStalls,
        shiftName,
        pattern,
        startDate,
        endDate,
        startTime,
        endTime,
        timeZone: selectedLocation?.timeZone || defaultTimeZone,
        timeSlotKey,
        daysOfWeek,
        specificDates,
        pricingMode,
        dailyFee: pricingMode === 'fixed_override' ? feeVal : dynamicPreview.finalFee,
        baseDailyFee: pricingMode === 'fixed_override' ? feeVal : dynamicPreview.baseRate,
        depositRequired: depositVal,
        peakHourSurgePercent: surgeVal,
        chargeTrigger,
        notes
      });

      setSyncSuccessMsg(
        `✅ Successfully synced ${result.count} shift availability blocks across ${selectedStalls.length} stall(s) for ${selectedLocation?.name || 'location'} into shift_schedules (${pricingMode === 'fixed_override' ? `Manual Override: $${feeVal ?? 50}/day` : `Dynamic Matrix Rate: ~$${dynamicPreview.finalFee.toFixed(2)}/day`})!`
      );

      if (onShiftCreated) onShiftCreated();
    } catch (err: any) {
      console.error('Error syncing shift schedule blocks:', err);
      setSyncErrorMsg(
        err?.message ? `Failed to sync shift schedules: ${err.message}` : 'Failed to sync shift schedules to Firestore.'
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  // Delete Individual Shift Block
  const handleDeleteBlock = async (id: string) => {
    try {
      await shiftScheduleService.deleteShiftSchedule(id);
      setDeleteConfirmId(null);
    } catch (err) {
      console.error('Error deleting shift block:', err);
    }
  };

  // Clear All Shift Blocks for Location
  const handleClearAllBlocksForLocation = async () => {
    if (syncedSchedules.length === 0) return;
    setIsDeletingBatch(true);
    try {
      const ids = syncedSchedules.map((s) => s.id);
      await shiftScheduleService.deleteShiftSchedulesBatch(ids);
      setSyncSuccessMsg(`Cleared ${ids.length} shift schedule blocks from shift_schedules.`);
    } catch (err) {
      console.error('Error clearing batch shift blocks:', err);
    } finally {
      setIsDeletingBatch(false);
    }
  };

  // Filter Synced Schedules
  const filteredSyncedSchedules = useMemo(() => {
    return syncedSchedules.filter((s) => {
      if (filterStall !== 'all' && s.stallNumber !== Number(filterStall)) return false;
      if (filterPattern !== 'all' && s.pattern !== filterPattern) return false;
      return true;
    });
  }, [syncedSchedules, filterStall, filterPattern]);

  return (
    <div className={`space-y-8 max-w-5xl mx-auto ${className}`}>
      {/* HEADER BANNER WITH COMBINED SHIFT & SPOT FEE PORTAL NAVIGATION */}
      <div className="bg-gradient-to-r from-slate-900 via-indigo-950 to-slate-900 border border-slate-800 rounded-3xl p-6 shadow-xl text-white relative overflow-hidden space-y-4">
        <div className="absolute top-0 right-0 w-80 h-80 bg-indigo-500/10 rounded-full blur-3xl -mr-20 -mt-20 pointer-events-none" />

        <div className="relative z-10 flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="space-y-1.5">
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-indigo-500/20 text-indigo-300 text-xs font-black uppercase tracking-wider border border-indigo-500/30">
              <Zap className="w-3.5 h-3.5 text-amber-400" />
              <span>Unified Admin Dashboard</span>
            </div>
            <h2 className="text-2xl font-black tracking-tight text-white flex items-center gap-2.5">
              <span>Shift & Pricing Coordinator</span>
            </h2>
            <p className="text-xs text-slate-300 max-w-xl font-medium">
              Define operating shift blocks, assign designated stalls, and attach fee structures (rates, deposits, surge markups & billing cycles) in a single unified flow.
            </p>
          </div>

          <div className="bg-slate-800/80 backdrop-blur-md border border-slate-700/80 rounded-2xl p-3.5 text-right flex flex-col items-end gap-1">
            <div className="text-[10px] font-black uppercase text-slate-400">Location Hub Target</div>
            <div className="text-sm font-black text-indigo-200">
              {selectedLocation?.name || 'Select Location'}
            </div>
            <div className="text-[11px] font-extrabold text-emerald-400 flex items-center gap-1">
              <ShieldCheck className="w-3.5 h-3.5" />
              <span>{syncedSchedules.length} Shift Blocks Active</span>
            </div>
          </div>
        </div>

        {/* COMBINED PORTAL NAVIGATION PILLS */}
        <div className="pt-2 border-t border-slate-800/80 flex items-center gap-2 flex-wrap relative z-10">
          <button
            type="button"
            onClick={() => setActivePortalTab('builder')}
            className={`px-4 py-2 rounded-xl text-xs font-black transition-all flex items-center gap-2 cursor-pointer ${
              activePortalTab === 'builder'
                ? 'bg-indigo-600 text-white shadow-md ring-2 ring-indigo-400/50'
                : 'bg-slate-800/90 text-slate-300 hover:bg-slate-700 hover:text-white border border-slate-700/60'
            }`}
          >
            <Clock className="w-4 h-4 text-indigo-300" />
            <span>🗓️ Unified Shift & Fee Flow</span>
          </button>

          <button
            type="button"
            onClick={() => {
              setIsMatrixModalOpen(true);
            }}
            className={`px-4 py-2 rounded-xl text-xs font-black transition-all flex items-center gap-2 cursor-pointer ${
              activePortalTab === 'spot_fees' || isMatrixModalOpen
                ? 'bg-indigo-600 text-white shadow-md ring-2 ring-indigo-400/50'
                : 'bg-slate-800/90 text-slate-300 hover:bg-slate-700 hover:text-white border border-slate-700/60'
            }`}
          >
            <Zap className="w-4 h-4 text-amber-400 fill-amber-400" />
            <span>⚡ Property Pricing Strategy Matrix</span>
          </button>

          <button
            type="button"
            onClick={() => setActivePortalTab('synced_blocks')}
            className={`px-4 py-2 rounded-xl text-xs font-black transition-all flex items-center gap-2 cursor-pointer ${
              activePortalTab === 'synced_blocks'
                ? 'bg-indigo-600 text-white shadow-md ring-2 ring-indigo-400/50'
                : 'bg-slate-800/90 text-slate-300 hover:bg-slate-700 hover:text-white border border-slate-700/60'
            }`}
          >
            <Layers className="w-4 h-4 text-emerald-400" />
            <span>📊 Active Shifts & Fee Schedules ({syncedSchedules.length})</span>
          </button>
        </div>
      </div>

      {/* SUCCESS / ERROR ALERTS */}
      {syncSuccessMsg && (
        <div className="p-4 rounded-2xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 text-emerald-800 dark:text-emerald-200 text-xs font-bold flex items-center justify-between shadow-xs animate-in fade-in">
          <div className="flex items-center gap-2.5">
            <CheckCircle2 className="w-5 h-5 text-emerald-600 dark:text-emerald-400 shrink-0" />
            <span>{syncSuccessMsg}</span>
          </div>
          <button onClick={() => setSyncSuccessMsg(null)} className="p-1 text-emerald-500 hover:text-emerald-700 cursor-pointer">
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {syncErrorMsg && (
        <div className="p-4 rounded-2xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 text-rose-800 dark:text-rose-200 text-xs font-bold flex items-center justify-between shadow-xs animate-in fade-in">
          <div className="flex items-center gap-2.5">
            <AlertCircle className="w-5 h-5 text-rose-600 dark:text-rose-400 shrink-0" />
            <span>{syncErrorMsg}</span>
          </div>
          <button onClick={() => setSyncErrorMsg(null)} className="p-1 text-rose-500 hover:text-rose-700 cursor-pointer">
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* CONDITIONAL RENDER BY ACTIVE PORTAL TAB */}
      {activePortalTab === 'spot_fees' ? (
        <div className="bg-slate-900 border border-indigo-500/30 rounded-3xl p-6 shadow-xl text-center space-y-4">
          <div className="w-12 h-12 rounded-2xl bg-amber-500/20 text-amber-400 border border-amber-500/30 flex items-center justify-center mx-auto">
            <Zap className="w-6 h-6 fill-amber-400" />
          </div>
          <h3 className="text-lg font-black text-white">Full-Screen Mobile Property Pricing Strategy Matrix</h3>
          <p className="text-xs text-slate-300 max-w-md mx-auto font-medium">
            Configure dynamic spot fee thresholds, peak surge percentages, lead-time policies, and day-of-week multipliers in a touch-friendly popup modal.
          </p>
          <div className="pt-2">
            <button
              type="button"
              onClick={() => setIsMatrixModalOpen(true)}
              className="px-6 py-3 rounded-2xl bg-gradient-to-r from-indigo-600 to-purple-600 hover:from-indigo-500 hover:to-purple-500 text-white font-black text-xs shadow-lg ring-2 ring-indigo-400/50 inline-flex items-center gap-2 cursor-pointer transition-all"
            >
              <Zap className="w-4 h-4 text-amber-400 fill-amber-400" />
              <span>Launch Full-Screen Strategy Matrix Popup</span>
            </button>
          </div>
        </div>
      ) : (
        <>
          {/* MAIN BUILDER FORM (SHOWN WHEN IN BUILDER TAB) */}
          {activePortalTab === 'builder' && (
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl p-6 shadow-md space-y-6">
              
              {/* STEP 1: LOCATION & STALL SELECTION */}
              <div className="space-y-4 pb-6 border-b border-slate-100 dark:border-slate-800">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <span className="text-xs font-black uppercase tracking-wider text-slate-500 dark:text-slate-400 flex items-center gap-1.5">
              <span className="w-5 h-5 rounded-full bg-indigo-600 text-white font-mono text-[11px] font-black flex items-center justify-center">1</span>
              Target Location & Stall Numbers
            </span>

            {isLoadingLocations && (
              <span className="text-xs text-slate-400 flex items-center gap-1">
                <RefreshCw className="w-3 h-3 animate-spin text-indigo-500" /> Loading locations...
              </span>
            )}
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {/* Location Selector */}
            <div>
              <label className="text-xs font-extrabold text-slate-700 dark:text-slate-300 flex items-center gap-1.5 mb-1.5">
                <MapPin className="w-4 h-4 text-indigo-500" /> Select Parking Hub Location
              </label>
              <select
                value={selectedLocationId}
                onChange={(e) => setSelectedLocationId(e.target.value)}
                className="w-full p-3 rounded-2xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-white text-xs font-bold focus:ring-2 focus:ring-indigo-500 focus:outline-hidden"
              >
                {locations.map((loc) => (
                  <option key={loc.id} value={loc.id}>
                    {loc.name} ({loc.address || 'Bellevue Hub'}) — {loc.totalSpots || loc.maxTruckCapacity || 4} Stalls
                  </option>
                ))}
              </select>
            </div>

            {/* Stall / Spot Multi-Selector */}
            <div>
              <div className="flex items-center justify-between mb-1.5">
                <label className="text-xs font-extrabold text-slate-700 dark:text-slate-300 flex items-center gap-1.5">
                  <Layers className="w-4 h-4 text-emerald-500" /> Designated Stall Number(s)
                </label>
                <button
                  type="button"
                  onClick={toggleAllStalls}
                  className="text-[11px] font-black text-indigo-600 dark:text-indigo-400 hover:underline cursor-pointer"
                >
                  {selectedStalls.length === availableStallsList.length ? 'Deselect All' : 'Select All Stalls'}
                </button>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                {availableStallsList.map((stallNum) => {
                  const isSelected = selectedStalls.includes(stallNum);
                  return (
                    <button
                      key={stallNum}
                      type="button"
                      onClick={() => toggleStall(stallNum)}
                      className={`px-3 py-2 rounded-xl text-xs font-extrabold transition-all border cursor-pointer flex items-center gap-1.5 ${
                        isSelected
                          ? 'bg-emerald-600 text-white border-emerald-500 shadow-xs'
                          : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:bg-slate-200'
                      }`}
                    >
                      <span>Stall #{stallNum}</span>
                      {isSelected && <Check className="w-3.5 h-3.5 stroke-[3]" />}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        </div>

        {/* STEP 2: FAST SHIFT PRESETS & TIME WINDOW */}
        <div className="space-y-4 pb-6 border-b border-slate-100 dark:border-slate-800">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div>
              <span className="text-xs font-black uppercase tracking-wider text-slate-500 dark:text-slate-400 flex items-center gap-1.5">
                <span className="w-5 h-5 rounded-full bg-indigo-600 text-white font-mono text-[11px] font-black flex items-center justify-center">2</span>
                Fast Shift Presets & Time Window
              </span>
              <p className="text-[11px] text-slate-500 dark:text-slate-400 font-medium mt-0.5">
                Select a quick preset to instantly set shift name and operating hours.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2 self-start sm:self-auto">
              <span
                className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-[11px] font-bold text-slate-700 dark:text-slate-300"
                title={`Active booking timezone: ${selectedLocation?.timeZone || defaultTimeZone}`}
              >
                <Globe className="w-3.5 h-3.5 text-indigo-500" />
                <span>{getTimeZoneAbbreviation(selectedLocation?.timeZone || defaultTimeZone)}</span>
              </span>
              <button
                type="button"
                onClick={() => setIsEditPresetsModalOpen(true)}
                className="text-xs font-black text-indigo-600 dark:text-indigo-400 hover:text-indigo-700 dark:hover:text-indigo-300 flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-indigo-50 dark:bg-indigo-950/60 border border-indigo-200 dark:border-indigo-800/80 cursor-pointer transition-colors"
              >
                <SlidersHorizontal className="w-3.5 h-3.5" />
                <span>⚙️ Edit & Modify Fast Shift Presets</span>
              </button>
            </div>
          </div>

          {/* Fast Preset Buttons (Dynamic from Firestore) */}
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2.5">
            {fastPresets.map((preset) => {
              const isSelected = timeSlotKey === preset.id || timeSlotKey === preset.id.replace('preset-', '');

              return (
                <button
                  key={preset.id}
                  type="button"
                  onClick={() => handleSelectFastPreset(preset)}
                  className={`p-3 rounded-2xl border text-left transition-all cursor-pointer flex flex-col justify-between ${
                    isSelected
                      ? 'bg-gradient-to-r from-indigo-600 to-purple-600 text-white border-indigo-400 shadow-md ring-2 ring-indigo-400 scale-[1.02]'
                      : 'bg-slate-50 dark:bg-slate-950 border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-100 hover:border-slate-300'
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <span className="text-base mb-1">{preset.icon || '⚡'}</span>
                    {isSelected && <Check className="w-3.5 h-3.5 stroke-[3] text-white" />}
                  </div>
                  <div>
                    <h4 className="font-extrabold text-xs truncate">{preset.label}</h4>
                    <p className={`text-[10px] font-bold mt-0.5 ${isSelected ? 'text-indigo-100' : 'text-slate-400'}`}>
                      {preset.start && preset.end ? `${formatTime12h(preset.start)} - ${formatTime12h(preset.end)}` : 'Custom Hours'}
                    </p>
                  </div>
                </button>
              );
            })}
          </div>

          <div className="space-y-4">
            <div>
              <label className="text-xs font-extrabold text-slate-700 dark:text-slate-300 mb-1 block">Shift Name / Title</label>
              <input
                type="text"
                value={shiftName}
                onChange={(e) => setShiftName(e.target.value)}
                placeholder="e.g. Lunch Rush, Evening Service"
                className="w-full p-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs font-bold text-slate-900 dark:text-white"
              />
            </div>

            {/* SLEEK TIME RANGE SELECTOR */}
            <SleekTimeRangePicker
              startTime={startTime}
              endTime={endTime}
              onChange={(s, e) => {
                setStartTime(s);
                setEndTime(e);
                setTimeSlotKey('custom');
              }}
              darkTheme={false}
              hidePresets={true}
            />
          </div>
        </div>

        {/* STEP 3: RECURRENCE PATTERN (DAILY, WEEKLY, CUSTOM) */}
        <div className="space-y-4 pb-6 border-b border-slate-100 dark:border-slate-800">
          <span className="text-xs font-black uppercase tracking-wider text-slate-500 dark:text-slate-400 flex items-center gap-1.5">
            <span className="w-5 h-5 rounded-full bg-indigo-600 text-white font-mono text-[11px] font-black flex items-center justify-center">3</span>
            Recurring Shift Pattern
          </span>

          {/* Pattern Type Selector */}
          <div className="grid grid-cols-3 gap-3">
            <button
              type="button"
              onClick={() => setPattern('daily')}
              className={`p-3.5 rounded-2xl border text-center transition-all cursor-pointer ${
                pattern === 'daily'
                  ? 'bg-indigo-600 text-white border-indigo-500 shadow-md font-black'
                  : 'bg-slate-50 dark:bg-slate-950 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-800 font-extrabold'
              }`}
            >
              <Calendar className="w-5 h-5 mx-auto mb-1" />
              <div className="text-xs">🗓️ Daily Pattern</div>
              <div className="text-[10px] opacity-80 font-normal">Every day in range</div>
            </button>

            <button
              type="button"
              onClick={() => setPattern('weekly')}
              className={`p-3.5 rounded-2xl border text-center transition-all cursor-pointer ${
                pattern === 'weekly'
                  ? 'bg-indigo-600 text-white border-indigo-500 shadow-md font-black'
                  : 'bg-slate-50 dark:bg-slate-950 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-800 font-extrabold'
              }`}
            >
              <Clock className="w-5 h-5 mx-auto mb-1" />
              <div className="text-xs">📅 Weekly Pattern</div>
              <div className="text-[10px] opacity-80 font-normal">Selected days of week</div>
            </button>

            <button
              type="button"
              onClick={() => setPattern('custom')}
              className={`p-3.5 rounded-2xl border text-center transition-all cursor-pointer ${
                pattern === 'custom'
                  ? 'bg-indigo-600 text-white border-indigo-500 shadow-md font-black'
                  : 'bg-slate-50 dark:bg-slate-950 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-800 font-extrabold'
              }`}
            >
              <Sparkles className="w-5 h-5 mx-auto mb-1" />
              <div className="text-xs">🎨 Custom Dates</div>
              <div className="text-[10px] opacity-80 font-normal">Pick specific dates</div>
            </button>
          </div>

          {/* WEEKLY PATTERN DAYS PICKER */}
          {pattern === 'weekly' && (
            <div className="p-4 rounded-2xl bg-indigo-50/50 dark:bg-indigo-950/30 border border-indigo-200 dark:border-indigo-800 space-y-2">
              <label className="text-xs font-extrabold text-indigo-900 dark:text-indigo-200 block">
                Select Active Days of the Week:
              </label>
              <div className="grid grid-cols-7 gap-1.5">
                {DAY_LABELS.map((day) => {
                  const isChecked = daysOfWeek.includes(day.num);
                  return (
                    <button
                      key={day.num}
                      type="button"
                      onClick={() => toggleDayOfWeek(day.num)}
                      className={`py-2 rounded-xl text-xs font-extrabold transition-all cursor-pointer ${
                        isChecked
                          ? 'bg-indigo-600 text-white shadow-xs'
                          : 'bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-400 border border-slate-200 dark:border-slate-800'
                      }`}
                    >
                      {day.short}
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* CUSTOM DATES PICKER */}
          {pattern === 'custom' && (
            <SleekMultiDatePicker
              selectedDates={specificDates}
              onChange={setSpecificDates}
              darkTheme={false}
            />
          )}

          {/* DATE RANGE WINDOW (FOR DAILY & WEEKLY) */}
          {pattern !== 'custom' && (
            <SleekDateRangePicker
              startDate={startDate}
              endDate={endDate}
              onChange={(s, e) => {
                setStartDate(s);
                setEndDate(e);
              }}
              darkTheme={false}
            />
          )}
        </div>

        {/* STEP 4: SPOT FEE & DYNAMIC PRICING ARCHITECTURE */}
        <div className="space-y-4 pb-6 border-b border-slate-100 dark:border-slate-800">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div>
              <span className="text-xs font-black uppercase tracking-wider text-slate-500 dark:text-slate-400 flex items-center gap-1.5">
                <span className="w-5 h-5 rounded-full bg-indigo-600 text-white font-mono text-[11px] font-black flex items-center justify-center">4</span>
                Spot Fee & Pricing Strategy Configuration
              </span>
              <p className="text-[11px] text-slate-500 dark:text-slate-400 font-medium mt-0.5">
                Choose between live matrix-driven pricing or an explicit flat shift fee override.
              </p>
            </div>

            <button
              type="button"
              onClick={() => setIsMatrixModalOpen(true)}
              className="text-xs font-black text-indigo-600 dark:text-indigo-400 hover:text-indigo-700 dark:hover:text-indigo-300 flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-indigo-50 dark:bg-indigo-950/60 border border-indigo-200 dark:border-indigo-800/80 cursor-pointer self-start sm:self-auto transition-colors"
            >
              <Zap className="w-3.5 h-3.5 text-amber-500 fill-amber-500" />
              <span>Tune Property Matrix Rules</span>
            </button>
          </div>

          {/* DYNAMIC VS MANUAL OVERRIDE SELECTOR TABS */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 p-1.5 bg-slate-100 dark:bg-slate-950 rounded-2xl border border-slate-200 dark:border-slate-800">
            <button
              type="button"
              onClick={() => setPricingMode('dynamic')}
              className={`p-3 rounded-xl text-left transition-all cursor-pointer flex items-start gap-3 ${
                pricingMode === 'dynamic'
                  ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-sm ring-2 ring-indigo-500/50'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              <div className={`p-2 rounded-lg shrink-0 ${pricingMode === 'dynamic' ? 'bg-indigo-100 dark:bg-indigo-900/60 text-indigo-600 dark:text-indigo-300' : 'bg-slate-200 dark:bg-slate-800 text-slate-500'}`}>
                <Zap className="w-4 h-4 fill-amber-400 text-amber-500" />
              </div>
              <div className="space-y-0.5">
                <div className="flex items-center gap-1.5">
                  <span className="text-xs font-black">Dynamic Matrix Pricing</span>
                  <span className="text-[10px] font-extrabold px-1.5 py-0.2 bg-emerald-100 dark:bg-emerald-950 text-emerald-700 dark:text-emerald-300 rounded-md">Default</span>
                </div>
                <p className="text-[11px] leading-snug text-slate-500 dark:text-slate-400">
                  Calculates prices automatically using location multipliers, weekend surge, time windows & special events.
                </p>
              </div>
            </button>

            <button
              type="button"
              onClick={() => setPricingMode('fixed_override')}
              className={`p-3 rounded-xl text-left transition-all cursor-pointer flex items-start gap-3 ${
                pricingMode === 'fixed_override'
                  ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-sm ring-2 ring-amber-500/50'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              <div className={`p-2 rounded-lg shrink-0 ${pricingMode === 'fixed_override' ? 'bg-amber-100 dark:bg-amber-900/60 text-amber-600 dark:text-amber-300' : 'bg-slate-200 dark:bg-slate-800 text-slate-500'}`}>
                <DollarSign className="w-4 h-4" />
              </div>
              <div className="space-y-0.5">
                <div className="flex items-center gap-1.5">
                  <span className="text-xs font-black">Manual Shift Flat Override</span>
                  <span className="text-[10px] font-extrabold px-1.5 py-0.2 bg-amber-100 dark:bg-amber-950 text-amber-700 dark:text-amber-300 rounded-md">Override</span>
                </div>
                <p className="text-[11px] leading-snug text-slate-500 dark:text-slate-400">
                  Enforces a fixed manual rate that replaces and overrides all property matrix rules for this shift.
                </p>
              </div>
            </button>
          </div>

          {/* DYNAMIC MATRIX PREVIEW & CONTROLS */}
          {pricingMode === 'dynamic' ? (
            <div className="p-4 rounded-2xl bg-gradient-to-br from-indigo-50/70 via-white to-purple-50/70 dark:from-indigo-950/30 dark:via-slate-900 dark:to-purple-950/30 border border-indigo-200/80 dark:border-indigo-800/60 space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-indigo-100 dark:border-indigo-900/40">
                <div className="space-y-1">
                  <div className="flex items-center gap-2">
                    <Sparkles className="w-4 h-4 text-amber-500" />
                    <h4 className="text-xs font-black uppercase text-indigo-950 dark:text-indigo-200">
                      Live Matrix Evaluation ({selectedLocation?.name || 'Current Hub'})
                    </h4>
                  </div>
                  <p className="text-[11px] text-slate-600 dark:text-slate-400">
                    Matrix Base: <strong className="font-mono text-slate-900 dark:text-white">${locationRateConfig?.baseRate ?? 50}.00/day</strong>
                    {locationRateConfig?.weekendMultiplier && locationRateConfig.weekendMultiplier !== 1.0 && (
                      <span> · Weekend Multiplier: <strong className="font-mono text-indigo-600 dark:text-indigo-400">{locationRateConfig.weekendMultiplier}x</strong></span>
                    )}
                  </p>
                </div>

                <div className="bg-white dark:bg-slate-950 px-4 py-2 rounded-xl border border-indigo-200 dark:border-indigo-800 text-right shrink-0">
                  <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 block">Estimated Shift Rate</span>
                  <span className="text-lg font-black font-mono text-emerald-600 dark:text-emerald-400">
                    ${dynamicPreview.finalFee.toFixed(2)}
                    <span className="text-xs font-medium text-slate-500">/day</span>
                  </span>
                </div>
              </div>

              {/* CALCULATION STEPS ITEMIZATION */}
              <div className="space-y-1.5">
                <span className="text-[11px] font-extrabold uppercase text-slate-500 dark:text-slate-400">
                  Applied Formula Steps for {startDate} ({startTime} - {endTime}):
                </span>
                <div className="flex flex-wrap gap-2">
                  {dynamicPreview.calculationSteps.map((step, idx) => (
                    <div
                      key={idx}
                      className="px-2.5 py-1 rounded-lg bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-[11px] font-semibold text-slate-700 dark:text-slate-300 flex items-center gap-1.5"
                    >
                      <Check className="w-3.5 h-3.5 text-emerald-500 shrink-0 stroke-[3]" />
                      <span>{step}</span>
                    </div>
                  ))}
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2">
                {/* Security Deposit Hold */}
                <div>
                  <label className="text-xs font-extrabold text-slate-700 dark:text-slate-300 flex items-center gap-1 mb-1">
                    <Shield className="w-4 h-4 text-indigo-500" /> Security Deposit Hold ($)
                  </label>
                  <input
                    type="number"
                    min="0"
                    step="25"
                    value={depositRequired}
                    onChange={(e) => setDepositRequired(e.target.value)}
                    placeholder="0"
                    className="w-full p-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs font-extrabold text-slate-900 dark:text-white"
                  />
                  <span className="text-[10px] text-slate-400 mt-1 block">Inherited from property matrix default</span>
                </div>

                {/* Charge Trigger */}
                <div>
                  <label className="text-xs font-extrabold text-slate-700 dark:text-slate-300 flex items-center gap-1 mb-1">
                    <Receipt className="w-4 h-4 text-purple-500" /> Invoice Charge Trigger
                  </label>
                  <select
                    value={chargeTrigger}
                    onChange={(e) => setChargeTrigger(e.target.value)}
                    className="w-full p-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs font-bold text-slate-900 dark:text-white cursor-pointer"
                  >
                    <option value="immediate_upon_approval">⚡ Immediate Upon Approval</option>
                    <option value="event_start">⏰ Event Check-In Start</option>
                    <option value="event_end">🏁 Shift Conclusion</option>
                    <option value="scheduled_cron">📅 Batch Billing Cycle</option>
                  </select>
                  <span className="text-[10px] text-slate-400 mt-1 block">When ledger invoice is generated</span>
                </div>
              </div>
            </div>
          ) : (
            /* MANUAL FLAT FEE OVERRIDE INPUTS */
            <div className="p-4 rounded-2xl bg-amber-50/60 dark:bg-amber-950/20 border border-amber-200 dark:border-amber-800/60 space-y-4">
              <div className="p-3 rounded-xl bg-amber-100/70 dark:bg-amber-900/40 border border-amber-300 dark:border-amber-700/60 text-amber-900 dark:text-amber-200 text-xs font-bold flex items-center gap-2">
                <AlertCircle className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0" />
                <span>Manual Override Active: The explicit fee entered below replaces and overrides all property matrix rules for this shift.</span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                {/* Daily Fee */}
                <div>
                  <label className="text-xs font-extrabold text-slate-700 dark:text-slate-300 flex items-center gap-1 mb-1">
                    <DollarSign className="w-4 h-4 text-emerald-500" /> Daily Spot Fee ($) *
                  </label>
                  <input
                    type="number"
                    min="0"
                    step="5"
                    value={dailyFee}
                    onChange={(e) => setDailyFee(e.target.value)}
                    placeholder="50"
                    className="w-full p-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs font-extrabold text-slate-900 dark:text-white"
                  />
                  <span className="text-[10px] text-slate-400 mt-1 block">Fixed daily fee for every block</span>
                </div>

                {/* Deposit Required */}
                <div>
                  <label className="text-xs font-extrabold text-slate-700 dark:text-slate-300 flex items-center gap-1 mb-1">
                    <Shield className="w-4 h-4 text-indigo-500" /> Security Deposit ($)
                  </label>
                  <input
                    type="number"
                    min="0"
                    step="25"
                    value={depositRequired}
                    onChange={(e) => setDepositRequired(e.target.value)}
                    placeholder="0"
                    className="w-full p-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs font-extrabold text-slate-900 dark:text-white"
                  />
                  <span className="text-[10px] text-slate-400 mt-1 block">Refundable reservation hold</span>
                </div>

                {/* Peak Hour Surge % */}
                <div>
                  <label className="text-xs font-extrabold text-slate-700 dark:text-slate-300 flex items-center gap-1 mb-1">
                    <Percent className="w-4 h-4 text-amber-500" /> Peak Surge Markup (%)
                  </label>
                  <input
                    type="number"
                    min="0"
                    max="100"
                    step="5"
                    value={peakHourSurgePercent}
                    onChange={(e) => setPeakHourSurgePercent(e.target.value)}
                    placeholder="0"
                    className="w-full p-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs font-extrabold text-slate-900 dark:text-white"
                  />
                  <span className="text-[10px] text-slate-400 mt-1 block">Manual shift surge markup</span>
                </div>

                {/* Charge Trigger */}
                <div>
                  <label className="text-xs font-extrabold text-slate-700 dark:text-slate-300 flex items-center gap-1 mb-1">
                    <Receipt className="w-4 h-4 text-purple-500" /> Invoice Charge Trigger
                  </label>
                  <select
                    value={chargeTrigger}
                    onChange={(e) => setChargeTrigger(e.target.value)}
                    className="w-full p-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs font-bold text-slate-900 dark:text-white cursor-pointer"
                  >
                    <option value="immediate_upon_approval">⚡ Immediate Upon Approval</option>
                    <option value="event_start">⏰ Event Check-In Start</option>
                    <option value="event_end">🏁 Shift Conclusion</option>
                    <option value="scheduled_cron">📅 Batch Billing Cycle</option>
                  </select>
                  <span className="text-[10px] text-slate-400 mt-1 block">When invoice generates on ledger</span>
                </div>
              </div>
            </div>
          )}

          <div>
            <label className="text-xs font-extrabold text-slate-700 dark:text-slate-300 mb-1 block">Shift Admin Notes & Amenity Instructions</label>
            <input
              type="text"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="e.g. Mandatory 50Amp power hookup; quiet hours after 9pm; grease disposal on north wall"
              className="w-full p-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs font-bold text-slate-900 dark:text-white"
            />
          </div>
        </div>

        {/* PREVIEW SUMMARY & SUBMIT ACTION */}
        <div className="p-4 rounded-2xl bg-indigo-50 dark:bg-indigo-950/40 border border-indigo-200 dark:border-indigo-800 flex flex-col sm:flex-row items-center justify-between gap-4">
          <div className="space-y-1 text-center sm:text-left">
            <div className="text-xs font-black uppercase text-indigo-900 dark:text-indigo-200 flex items-center justify-center sm:justify-start gap-1.5">
              <CalendarDays className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />
              <span>Shift Sync Preview</span>
            </div>
            <p className="text-xs text-indigo-950 dark:text-indigo-300 font-semibold">
              Will generate <strong className="text-indigo-600 dark:text-indigo-400">{totalBlocksToGenerate} availability block(s)</strong> across{' '}
              <strong>{selectedStalls.length} stall(s)</strong> ({selectedStalls.map((s) => `#${s}`).join(', ')}) over{' '}
              <strong>{previewDates.length} date(s)</strong>.
            </p>
          </div>

          <button
            type="button"
            onClick={handleSyncShiftSchedules}
            disabled={isSubmitting || totalBlocksToGenerate === 0}
            className="w-full sm:w-auto px-6 py-3.5 rounded-2xl bg-gradient-to-r from-indigo-600 to-purple-600 hover:from-indigo-500 hover:to-purple-500 text-white font-black text-xs shadow-lg ring-2 ring-indigo-400/50 flex items-center justify-center gap-2 cursor-pointer transition-all disabled:opacity-50"
          >
            {isSubmitting ? (
              <>
                <RefreshCw className="w-4 h-4 animate-spin" />
                <span>Syncing to shift_schedules...</span>
              </>
            ) : (
              <>
                <Plus className="w-4 h-4" />
                <span>Sync Shift Schedules to Firestore</span>
              </>
            )}
          </button>
        </div>
      </div>
    )}

      {/* SYNCED SHIFT SCHEDULES MANAGER TABLE */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl p-6 shadow-md space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-slate-100 dark:border-slate-800">
          <div>
            <h3 className="text-base font-black text-slate-900 dark:text-white flex items-center gap-2">
              <Clock className="w-5 h-5 text-indigo-500" />
              Synced Availability Blocks ({syncedSchedules.length})
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400 font-medium">
              Live records stored in <code className="bg-slate-100 dark:bg-slate-800 px-1 py-0.5 rounded text-indigo-600 dark:text-indigo-400">shift_schedules</code> collection for {selectedLocation?.name}.
            </p>
          </div>

          {/* FILTERS & CLEAR BATCH */}
          <div className="flex flex-wrap items-center gap-2">
            <div className="flex items-center gap-1.5 bg-slate-50 dark:bg-slate-950 px-2.5 py-1.5 rounded-xl border border-slate-200 dark:border-slate-800">
              <Filter className="w-3.5 h-3.5 text-slate-400" />
              <select
                value={filterStall}
                onChange={(e) => setFilterStall(e.target.value)}
                className="bg-transparent text-xs font-bold text-slate-700 dark:text-slate-300 focus:outline-hidden"
              >
                <option value="all">All Stalls</option>
                {availableStallsList.map((s) => (
                  <option key={s} value={s}>Stall #{s}</option>
                ))}
              </select>
            </div>

            <div className="flex items-center gap-1.5 bg-slate-50 dark:bg-slate-950 px-2.5 py-1.5 rounded-xl border border-slate-200 dark:border-slate-800">
              <select
                value={filterPattern}
                onChange={(e) => setFilterPattern(e.target.value)}
                className="bg-transparent text-xs font-bold text-slate-700 dark:text-slate-300 focus:outline-hidden"
              >
                <option value="all">All Patterns</option>
                <option value="daily">Daily</option>
                <option value="weekly">Weekly</option>
                <option value="custom">Custom</option>
              </select>
            </div>

            {syncedSchedules.length > 0 && (
              <button
                type="button"
                disabled={isDeletingBatch}
                onClick={handleClearAllBlocksForLocation}
                className="px-3 py-1.5 rounded-xl bg-rose-50 dark:bg-rose-950/50 text-rose-600 dark:text-rose-400 text-xs font-extrabold border border-rose-200 dark:border-rose-800 hover:bg-rose-100 cursor-pointer flex items-center gap-1"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>{isDeletingBatch ? 'Clearing...' : 'Clear All'}</span>
              </button>
            )}
          </div>
        </div>

        {/* SCHEDULE BLOCKS TABLE */}
        {filteredSyncedSchedules.length === 0 ? (
          <div className="py-12 text-center text-slate-400 space-y-2">
            <CalendarDays className="w-10 h-10 mx-auto text-slate-300 dark:text-slate-700 stroke-[1.5]" />
            <p className="text-xs font-bold">No shift schedule blocks synced for this location yet.</p>
            <p className="text-[11px] text-slate-400">Use the Shift Builder above to generate availability blocks.</p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 text-[11px] font-black uppercase tracking-wider text-slate-400">
                  <th className="py-3 px-3">Date</th>
                  <th className="py-3 px-3">Stall #</th>
                  <th className="py-3 px-3">Shift Name</th>
                  <th className="py-3 px-3">Time Range</th>
                  <th className="py-3 px-3">Pattern</th>
                  <th className="py-3 px-3">Daily Fee</th>
                  <th className="py-3 px-3">Deposit</th>
                  <th className="py-3 px-3">Surge %</th>
                  <th className="py-3 px-3">Status</th>
                  <th className="py-3 px-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800/60 text-xs font-semibold text-slate-700 dark:text-slate-300">
                {filteredSyncedSchedules.slice(0, 50).map((block) => (
                  <tr key={block.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/40 transition-colors">
                    <td className="py-2.5 px-3 font-mono font-bold text-slate-900 dark:text-white">
                      {block.date}
                    </td>
                    <td className="py-2.5 px-3">
                      <span className="inline-flex items-center px-2 py-0.5 rounded-md bg-indigo-50 dark:bg-indigo-950 text-indigo-600 dark:text-indigo-300 font-extrabold text-[11px] border border-indigo-200 dark:border-indigo-800">
                        Stall #{block.stallNumber}
                      </span>
                    </td>
                    <td className="py-2.5 px-3 font-bold text-slate-900 dark:text-white">
                      {block.shiftName}
                    </td>
                    <td className="py-2.5 px-3 font-mono text-[11px]">
                      {block.startTime} - {block.endTime}
                    </td>
                    <td className="py-2.5 px-3 capitalize text-[11px] text-slate-500">
                      {block.pattern}
                    </td>
                    <td className="py-2.5 px-3">
                      <div className="font-extrabold text-emerald-600 dark:text-emerald-400">
                        {block.dailyFee != null ? `$${block.dailyFee.toFixed(2)}` : 'Default'}
                      </div>
                      <span className="text-[9px] font-semibold text-slate-400">
                        {block.pricingMode === 'fixed_override' ? '🏷️ Override' : '⚡ Dynamic'}
                      </span>
                    </td>
                    <td className="py-2.5 px-3 font-extrabold text-indigo-600 dark:text-indigo-400">
                      {block.depositRequired != null ? `$${block.depositRequired}` : '$0'}
                    </td>
                    <td className="py-2.5 px-3 font-extrabold text-amber-600 dark:text-amber-400">
                      {block.peakHourSurgePercent != null && block.peakHourSurgePercent > 0 ? `+${block.peakHourSurgePercent}%` : '0%'}
                    </td>
                    <td className="py-2.5 px-3">
                      <span
                        className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-black uppercase ${
                          block.status === 'available'
                            ? 'bg-emerald-100 dark:bg-emerald-950 text-emerald-700 dark:text-emerald-300'
                            : block.status === 'booked'
                            ? 'bg-rose-100 dark:bg-rose-950 text-rose-700 dark:text-rose-300'
                            : 'bg-amber-100 dark:bg-amber-950 text-amber-700 dark:text-amber-300'
                        }`}
                      >
                        {block.status === 'available' ? '🟢 Available' : block.status === 'booked' ? '🔴 Booked' : '⏸️ Blocked'}
                      </span>
                    </td>
                    <td className="py-2.5 px-3 text-right">
                      {deleteConfirmId === block.id ? (
                        <div className="flex items-center justify-end gap-1">
                          <button
                            type="button"
                            onClick={() => handleDeleteBlock(block.id)}
                            className="px-2 py-1 rounded bg-rose-600 text-white text-[10px] font-bold cursor-pointer"
                          >
                            Confirm Delete
                          </button>
                          <button
                            type="button"
                            onClick={() => setDeleteConfirmId(null)}
                            className="px-2 py-1 rounded bg-slate-200 dark:bg-slate-700 text-slate-700 dark:text-slate-300 text-[10px] font-bold cursor-pointer"
                          >
                            Cancel
                          </button>
                        </div>
                      ) : (
                        <button
                          type="button"
                          onClick={() => setDeleteConfirmId(block.id)}
                          className="p-1.5 text-slate-400 hover:text-rose-600 dark:hover:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/50 rounded-lg cursor-pointer transition-colors"
                          title="Delete Block"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>

            {filteredSyncedSchedules.length > 50 && (
              <p className="text-[11px] text-slate-400 italic text-center mt-3">
                Showing first 50 of {filteredSyncedSchedules.length} synced blocks. Filter by stall or pattern to narrow down.
              </p>
            )}
          </div>
        )}
      </div>
        </>
      )}

      {/* PROPERTY PRICING STRATEGY MATRIX POPUP MODAL (FULL SCREEN MOBILE POPUP) */}
      {isMatrixModalOpen && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center p-0 sm:p-4 md:p-6 bg-slate-950/90 backdrop-blur-md animate-in fade-in overflow-hidden">
          <div className="bg-white dark:bg-slate-900 border-0 sm:border border-slate-200 dark:border-slate-800 rounded-none sm:rounded-3xl shadow-2xl w-full h-full sm:max-w-5xl sm:h-auto sm:max-h-[92vh] flex flex-col overflow-hidden">
            <div className="px-4 sm:px-6 py-3.5 bg-slate-900 border-b border-slate-800 text-white flex items-center justify-between shrink-0 sticky top-0 z-20">
              <div className="flex items-center gap-2.5">
                <div className="p-2 rounded-xl bg-amber-500/20 text-amber-400 border border-amber-500/30">
                  <Zap className="w-4 h-4 fill-amber-400" />
                </div>
                <div>
                  <h3 className="font-extrabold text-sm text-white flex items-center gap-1.5">
                    <span>Property Pricing Strategy Matrix</span>
                    <span className="hidden sm:inline px-2 py-0.5 rounded-full text-[10px] font-black uppercase bg-indigo-500/20 text-indigo-300 border border-indigo-500/30">Mobile Full Screen</span>
                  </h3>
                  <p className="text-[10px] text-slate-400">Configure rate thresholds & rules for {selectedLocation?.name || 'Selected Location'}</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setIsMatrixModalOpen(false)}
                className="px-3 py-2 rounded-xl bg-rose-500/20 hover:bg-rose-500/30 text-rose-300 hover:text-white border border-rose-500/30 transition-all cursor-pointer flex items-center gap-1.5 text-xs font-black"
                title="Close modal and return to shift coordinator"
              >
                <X className="w-5 h-5 text-rose-400" />
                <span>Close</span>
              </button>
            </div>
            <div className="p-3 sm:p-6 overflow-y-auto flex-1">
              {selectedLocationId ? (
                <SpotFeeManagementPortal
                  locationId={selectedLocationId}
                  isModal={true}
                  onClose={() => setIsMatrixModalOpen(false)}
                  onSaved={(updatedConfig) => {
                    setLocationRateConfig(updatedConfig);
                    setIsMatrixModalOpen(false);
                    setActivePortalTab('builder');
                    setSyncSuccessMsg('⚡ Live Property Strategy Matrix saved! Prices live updated in Shift & Pricing Coordinator.');
                  }}
                />
              ) : (
                <div className="p-8 text-center text-slate-400 font-bold">
                  Please select a valid location hub first.
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* EDIT FAST SHIFT PRESETS MODAL */}
      <EditFastShiftPresetsModal
        isOpen={isEditPresetsModalOpen}
        onClose={() => setIsEditPresetsModalOpen(false)}
        onSaved={(updated, updatedTimeZone) => {
          setFastPresets(updated);
          if (updatedTimeZone) {
            setDefaultTimeZone(updatedTimeZone);
          }
        }}
      />
    </div>
  );
};

export default ShiftBuilder;
