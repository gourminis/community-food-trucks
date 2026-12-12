import React, { useState, useEffect, useMemo, useCallback } from 'react';
import {
  DollarSign,
  Clock,
  Zap,
  Calendar,
  AlertCircle,
  CheckCircle2,
  Save,
  RotateCcw,
  Sliders,
  TrendingUp,
  Percent,
  ShieldAlert,
  ParkingSquare,
  Receipt,
  Plus,
  Trash2,
  Building2,
  RefreshCw,
  Sparkles,
  Layers,
  Tag,
  ChevronRight,
  ChevronDown,
  Info,
  Check,
  X,
  Truck as TruckIcon
} from 'lucide-react';
import { SleekDatePicker, SleekTimePicker } from './common/SleekDatePicker';
import {
  fetchActiveLocationRate,
  saveSpotFeeConfig,
  streamLocationFinancialSummary,
  streamLocationTransactions,
  sanitizeNumber,
  sanitizeString,
  calculateDynamicSpotFee
} from '../services/ledgerService';
import { locationService, RealSpot, getRealSpotsForLocation } from '../services/locationService';
import { truckService } from '../services/truckService';
import { Location, Truck } from '../types';
import type {
  SpotFeeConfig,
  BillingCycleType,
  BillingCycleConfig,
  ChargeTriggerType,
  LedgerTransaction,
  LocationBalance,
  TimeWindowSurgeRule,
  SpecialEventOverride,
  MultiDayDiscountTier,
  SurgeIncreaseType
} from '../types/ledger';

export interface SpotFeeManagementPortalProps {
  locationId: string;
  adminId?: string;
  className?: string;
  onClose?: () => void;
  onSaved?: (config: SpotFeeConfig) => void;
  isModal?: boolean;
}

const DAY_NAMES = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

export function SpotFeeManagementPortal({
  locationId,
  adminId = 'admin',
  className = '',
  onClose,
  onSaved,
  isModal = false
}: SpotFeeManagementPortalProps) {
  // =========================================================================
  // 1. ALL REACT HOOKS AT ABSOLUTE TOP OF COMPONENT (STRICT TOP-LEVEL ORDER)
  // =========================================================================
  const [loading, setLoading] = useState<boolean>(true);
  const [saving, setSaving] = useState<boolean>(false);
  const [feedback, setFeedback] = useState<{ text: string; type: 'success' | 'error' } | null>(null);

  // Core Form State
  const [baseRate, setBaseRate] = useState<number>(50);
  const [billingCycle, setBillingCycle] = useState<BillingCycleType>('daily');
  const [billingCycleRules, setBillingCycleRules] = useState<BillingCycleConfig>({
    weeklyDiscountPercent: 15,
    weeklyAnchorDay: 1,
    monthlyLeaseRate: 1200,
    monthlyBillingDay: 1,
    eventFlatMaxHours: 8,
    overtimeHourlyRate: 25,
    depositRequirementType: 'fixed',
    depositValue: 100
  });
  const [chargeTrigger, setChargeTrigger] = useState<ChargeTriggerType>('immediate_upon_approval');
  const [peakHourSurgePercent, setPeakHourSurgePercent] = useState<number>(0);
  const [weekendMultiplier, setWeekendMultiplier] = useState<number>(1.0);
  const [cancellationPenaltyPercent, setCancellationPenaltyPercent] = useState<number>(15);
  const [depositRequired, setDepositRequired] = useState<number>(0);
  const [stallRates, setStallRates] = useState<Array<{ stall: string; rate: number }>>([]);
  const [newStallNum, setNewStallNum] = useState<string>('');
  const [newStallRate, setNewStallRate] = useState<string>('');

  // Expanded Dynamic Strategy Engine State
  const [dayOfWeekMultipliers, setDayOfWeekMultipliers] = useState<Record<number, number>>({
    0: 1.2,
    1: 1.0,
    2: 1.0,
    3: 1.0,
    4: 1.0,
    5: 1.15,
    6: 1.25
  });
  const [timeWindowSurges, setTimeWindowSurges] = useState<TimeWindowSurgeRule[]>([
    { id: 'tw_lunch', name: 'Lunch Rush', startTime: '11:00', endTime: '14:00', surgeType: 'percentage', surgeValue: 15, active: true },
    { id: 'tw_dinner', name: 'Dinner Rush', startTime: '17:00', endTime: '21:00', surgeType: 'flat_amount', surgeValue: 20, active: true }
  ]);
  const [specialEvents, setSpecialEvents] = useState<SpecialEventOverride[]>([]);
  const [multiDayDiscounts, setMultiDayDiscounts] = useState<MultiDayDiscountTier[]>([
    { minDays: 3, discountPercent: 10 },
    { minDays: 7, discountPercent: 20 }
  ]);
  
  // Early Bird Policy
  const [earlyBirdDiscountPercent, setEarlyBirdDiscountPercent] = useState<number>(5);
  const [earlyBirdDiscountType, setEarlyBirdDiscountType] = useState<SurgeIncreaseType>('percentage');
  const [earlyBirdDiscountValue, setEarlyBirdDiscountValue] = useState<number>(5);

  // Last Minute Policy
  const [lastMinuteSurgePercent, setLastMinuteSurgePercent] = useState<number>(15);
  const [lastMinuteSurgeType, setLastMinuteSurgeType] = useState<SurgeIncreaseType>('percentage');
  const [lastMinuteSurgeValue, setLastMinuteSurgeValue] = useState<number>(15);

  // Input State for New Time Windows & Events
  const [newTwName, setNewTwName] = useState<string>('');
  const [newTwStart, setNewTwStart] = useState<string>('11:00');
  const [newTwEnd, setNewTwEnd] = useState<string>('14:00');
  const [newTwType, setNewTwType] = useState<SurgeIncreaseType>('percentage');
  const [newTwSurge, setNewTwSurge] = useState<string>('15');

  const [newEventName, setNewEventName] = useState<string>('');
  const [newEventDate, setNewEventDate] = useState<string>('');
  const [newEventType, setNewEventType] = useState<'fixed_rate' | 'surge_percent'>('surge_percent');
  const [newEventValue, setNewEventValue] = useState<string>('50');

  // Live Simulator Test Inputs
  const [simDate, setSimDate] = useState<string>(new Date().toISOString().split('T')[0]);
  const [simTime, setSimTime] = useState<string>('12:00');
  const [simStall, setSimStall] = useState<string>('');
  const [simStayDays, setSimStayDays] = useState<number>(1);
  const [simLeadTimeHours, setSimLeadTimeHours] = useState<number>(48);

  // Purge / Reset inline 2-step state
  const [confirmPurgeStep, setConfirmPurgeStep] = useState<boolean>(false);

  // Real Spot Data from Location Entity
  const [locationData, setLocationData] = useState<Location | null>(null);
  const [realSpots, setRealSpots] = useState<RealSpot[]>([]);

  // Streamed Data
  const [financialSummary, setFinancialSummary] = useState<LocationBalance | null>(null);
  const [recentTransactions, setRecentTransactions] = useState<LedgerTransaction[]>([]);
  const [trucks, setTrucks] = useState<Truck[]>([]);
  const [selectedTruckId, setSelectedTruckId] = useState<string>('all');
  const currentLocationId = locationId;

  // Load active rate config and real location spots on mount/currentLocationId change
  useEffect(() => {
    let isMounted = true;
    setLoading(true);

    Promise.all([
      fetchActiveLocationRate(currentLocationId),
      locationService.getLocationById(currentLocationId),
      truckService.getAllTrucks()
    ])
      .then(([cfg, locObj, truckList]) => {
        if (!isMounted) return;

        setTrucks(truckList);
        setLocationData(locObj);
        const spots = getRealSpotsForLocation(locObj);
        setRealSpots(spots);

        if (spots.length > 0) {
          setNewStallNum(spots[0].spotNumber);
          setSimStall(spots[0].spotNumber);
        } else {
          setNewStallNum('');
          setSimStall('');
        }

        setBaseRate(cfg.baseRate || 50);
        setBillingCycle(cfg.billingCycle || 'daily');
        if (cfg.billingCycleRules) {
          setBillingCycleRules(cfg.billingCycleRules);
        }
        setChargeTrigger(cfg.chargeTrigger || 'immediate_upon_approval');
        setPeakHourSurgePercent(cfg.peakHourSurgePercent || 0);
        setWeekendMultiplier(cfg.weekendMultiplier || 1.0);
        setCancellationPenaltyPercent(cfg.cancellationPenaltyPercent || 15);
        setDepositRequired(cfg.depositRequired || 0);

        // Filter stall rates: if spot does NOT exist in real location spots, do NOT allow or load fee override
        if (cfg.parkingStallRates) {
          const validSpotKeys = new Set(spots.map((s) => s.spotNumber));
          const list = Object.entries(cfg.parkingStallRates)
            .filter(([stallKey]) => validSpotKeys.has(stallKey))
            .map(([stall, rate]) => ({
              stall,
              rate: Number(rate) || 50
            }));
          setStallRates(list);
        } else {
          setStallRates([]);
        }

        if (cfg.dayOfWeekMultipliers) setDayOfWeekMultipliers(cfg.dayOfWeekMultipliers);
        if (cfg.timeWindowSurges) setTimeWindowSurges(cfg.timeWindowSurges);
        if (cfg.specialEvents) setSpecialEvents(cfg.specialEvents);
        if (cfg.multiDayDiscounts) setMultiDayDiscounts(cfg.multiDayDiscounts);
        
        if (cfg.earlyBirdDiscountPercent !== undefined) setEarlyBirdDiscountPercent(cfg.earlyBirdDiscountPercent);
        if (cfg.earlyBirdDiscountType) setEarlyBirdDiscountType(cfg.earlyBirdDiscountType);
        if (cfg.earlyBirdDiscountValue !== undefined) setEarlyBirdDiscountValue(cfg.earlyBirdDiscountValue);

        if (cfg.lastMinuteSurgePercent !== undefined) setLastMinuteSurgePercent(cfg.lastMinuteSurgePercent);
        if (cfg.lastMinuteSurgeType) setLastMinuteSurgeType(cfg.lastMinuteSurgeType);
        if (cfg.lastMinuteSurgeValue !== undefined) setLastMinuteSurgeValue(cfg.lastMinuteSurgeValue);
      })
      .catch((err) => {
        console.error('[SpotFeePortal] Error loading rate configuration and location spots:', err);
      })
      .finally(() => {
        if (isMounted) setLoading(false);
      });

    return () => {
      isMounted = false;
    };
  }, [currentLocationId]);

  // Passive Stream 1: Location Financial Summary
  useEffect(() => {
    const unsubscribe = streamLocationFinancialSummary(currentLocationId, (sum) => {
      setFinancialSummary(sum);
    });
    return () => unsubscribe();
  }, [currentLocationId]);

  // Passive Stream 2: Location Transactions
  useEffect(() => {
    const unsubscribe = streamLocationTransactions(currentLocationId, (txs) => {
      setRecentTransactions(txs);
    });
    return () => unsubscribe();
  }, [currentLocationId]);

  // Real-time Strategy Simulator Computation
  const simulatorResult = useMemo(() => {
    const currentConfig: SpotFeeConfig = {
      id: currentLocationId,
      locationId: currentLocationId,
      baseRate,
      billingCycle,
      billingCycleRules,
      chargeTrigger,
      peakHourSurgePercent,
      weekendMultiplier,
      cancellationPenaltyPercent,
      depositRequired,
      parkingStallRates: stallRates.reduce((acc, curr) => {
        acc[curr.stall] = curr.rate;
        return acc;
      }, {} as Record<string, number>),
      dayOfWeekMultipliers,
      timeWindowSurges,
      specialEvents,
      multiDayDiscounts,
      earlyBirdDiscountPercent,
      earlyBirdDiscountType,
      earlyBirdDiscountValue,
      lastMinuteSurgePercent,
      lastMinuteSurgeType,
      lastMinuteSurgeValue
    };

    return calculateDynamicSpotFee(currentConfig, {
      assignedStallNumber: simStall,
      targetDate: simDate,
      startTime: simTime,
      bookingDaysCount: simStayDays,
      leadTimeHours: simLeadTimeHours
    });
  }, [
    locationId,
    baseRate,
    billingCycle,
    chargeTrigger,
    peakHourSurgePercent,
    weekendMultiplier,
    cancellationPenaltyPercent,
    depositRequired,
    stallRates,
    dayOfWeekMultipliers,
    timeWindowSurges,
    specialEvents,
    multiDayDiscounts,
    earlyBirdDiscountPercent,
    earlyBirdDiscountType,
    earlyBirdDiscountValue,
    lastMinuteSurgePercent,
    lastMinuteSurgeType,
    lastMinuteSurgeValue,
    simStall,
    simDate,
    simTime,
    simStayDays,
    simLeadTimeHours,
    currentLocationId
  ]);

  // Handlers for Stall Rates
  const handleAddStallRate = useCallback(() => {
    const stall = sanitizeString(newStallNum);
    const rate = sanitizeNumber(newStallRate, baseRate);
    if (!stall) return;

    setStallRates((prev) => {
      const filtered = prev.filter((item) => item.stall !== stall);
      return [...filtered, { stall, rate }];
    });
    setNewStallNum('');
    setNewStallRate('');
  }, [newStallNum, newStallRate, baseRate]);

  const handleRemoveStallRate = useCallback((stallToRemove: string) => {
    setStallRates((prev) => prev.filter((s) => s.stall !== stallToRemove));
  }, []);

  // Handlers for Day-of-Week Multipliers
  const handleDayMultiplierChange = useCallback((dayIndex: number, val: number) => {
    setDayOfWeekMultipliers((prev) => ({
      ...prev,
      [dayIndex]: Math.max(0.5, Math.min(3.0, val))
    }));
  }, []);

  // Handlers for Time Window Surge Rules
  const handleAddTimeWindowSurge = useCallback(() => {
    if (!newTwName) return;
    const val = sanitizeNumber(newTwSurge, 15);
    const rule: TimeWindowSurgeRule = {
      id: `tw_${Date.now()}`,
      name: newTwName.trim(),
      startTime: newTwStart,
      endTime: newTwEnd,
      surgeType: newTwType,
      surgeValue: val,
      surgePercent: newTwType === 'percentage' ? val : 0,
      active: true
    };
    setTimeWindowSurges((prev) => [...prev, rule]);
    setNewTwName('');
  }, [newTwName, newTwStart, newTwEnd, newTwType, newTwSurge]);

  const handleRemoveTimeWindowSurge = useCallback((id: string) => {
    setTimeWindowSurges((prev) => prev.filter((rule) => rule.id !== id));
  }, []);

  const handleToggleTimeWindowSurge = useCallback((id: string) => {
    setTimeWindowSurges((prev) =>
      prev.map((rule) => (rule.id === id ? { ...rule, active: !rule.active } : rule))
    );
  }, []);

  // Handlers for Special Events
  const handleAddSpecialEvent = useCallback(() => {
    if (!newEventName || !newEventDate) return;
    const event: SpecialEventOverride = {
      id: `evt_${Date.now()}`,
      name: newEventName.trim(),
      date: newEventDate,
      overrideType: newEventType,
      value: sanitizeNumber(newEventValue, 50),
      active: true
    };
    setSpecialEvents((prev) => [...prev, event]);
    setNewEventName('');
    setNewEventDate('');
  }, [newEventName, newEventDate, newEventType, newEventValue]);

  const handleRemoveSpecialEvent = useCallback((id: string) => {
    setSpecialEvents((prev) => prev.filter((e) => e.id !== id));
  }, []);

  // Save All Pricing Strategy Settings
  const handleSaveConfig = useCallback(async () => {
    setSaving(true);
    setFeedback(null);

    const stallRatesObj: Record<string, number> = {};
    stallRates.forEach((item) => {
      stallRatesObj[item.stall] = item.rate;
    });

    try {
      const updatedConfig = await saveSpotFeeConfig(
        currentLocationId,
        {
          baseRate,
          billingCycle,
          billingCycleRules,
          chargeTrigger,
          peakHourSurgePercent,
          weekendMultiplier,
          cancellationPenaltyPercent,
          depositRequired,
          parkingStallRates: stallRatesObj,
          dayOfWeekMultipliers,
          timeWindowSurges,
          specialEvents,
          multiDayDiscounts,
          earlyBirdDiscountPercent: earlyBirdDiscountValue,
          earlyBirdDiscountType,
          earlyBirdDiscountValue,
          lastMinuteSurgePercent: lastMinuteSurgeValue,
          lastMinuteSurgeType,
          lastMinuteSurgeValue
        },
        adminId
      );

      setFeedback({
        text: '⚡ Dynamic Price Strategy & Flat/Percentage Rules saved successfully!',
        type: 'success'
      });

      if (onSaved) onSaved(updatedConfig);
      if (onClose) {
        setTimeout(() => {
          onClose();
        }, 600);
      }
    } catch (err: any) {
      console.error('[SpotFeePortal] Save error:', err);
      setFeedback({
        text: err?.message || 'Failed to save fee configuration. Please check permissions.',
        type: 'error'
      });
    } finally {
      setSaving(false);
    }
  }, [
    currentLocationId,
    baseRate,
    billingCycle,
    chargeTrigger,
    peakHourSurgePercent,
    weekendMultiplier,
    cancellationPenaltyPercent,
    depositRequired,
    stallRates,
    dayOfWeekMultipliers,
    timeWindowSurges,
    specialEvents,
    multiDayDiscounts,
    earlyBirdDiscountType,
    earlyBirdDiscountValue,
    lastMinuteSurgeType,
    lastMinuteSurgeValue,
    adminId
  ]);

  // Reset Handler
  const handleConfirmPurge = useCallback(() => {
    setBaseRate(50);
    setBillingCycle('daily');
    setChargeTrigger('immediate_upon_approval');
    setPeakHourSurgePercent(0);
    setWeekendMultiplier(1.0);
    setCancellationPenaltyPercent(15);
    setDepositRequired(0);
    setStallRates([]);
    setDayOfWeekMultipliers({ 0: 1.2, 1: 1.0, 2: 1.0, 3: 1.0, 4: 1.0, 5: 1.15, 6: 1.25 });
    setTimeWindowSurges([]);
    setSpecialEvents([]);
    setEarlyBirdDiscountType('percentage');
    setEarlyBirdDiscountValue(5);
    setLastMinuteSurgeType('percentage');
    setLastMinuteSurgeValue(15);
    setConfirmPurgeStep(false);
    setFeedback({
      text: 'Strategy rules reset to baseline defaults.',
      type: 'success'
    });
    setTimeout(() => setFeedback(null), 3000);
  }, []);

  // =========================================================================
  // 2. MAIN COMPONENT RENDER
  // =========================================================================
  return (
    <div className={`space-y-6 text-slate-900 ${className}`}>
      {/* HEADER BANNER */}
      <div className="bg-slate-900 border border-slate-800 rounded-3xl p-5 sm:p-6 text-white shadow-xl">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div>
            <div className="flex items-center gap-2 mb-1">
              <span className="px-2.5 py-0.5 rounded-full text-[10px] font-black uppercase tracking-wider bg-indigo-500/20 text-indigo-300 border border-indigo-500/30">
                Flat ($) & Percentage (%) Dynamic Pricing Engine
              </span>
              <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-500/20 text-emerald-300 border border-emerald-500/30">
                Live Active
              </span>
            </div>
            <h2 className="text-xl sm:text-2xl font-black text-white tracking-tight flex items-center gap-2.5">
              <Sliders className="w-6 h-6 text-indigo-400" />
              Dynamic Spot Fee & Strategy Control Panel
            </h2>
            <p className="text-xs text-slate-400 mt-1">
              Set base rates, day-of-week multipliers, flat dollar or percentage time-window surges, special event overrides, and lead-time policies.
            </p>
          </div>

          <div className="flex items-center gap-3 shrink-0">
            {/* Quick Balance Summary Box */}
            <div className="flex items-center gap-3 bg-slate-950/80 p-3.5 rounded-2xl border border-slate-800">
              <div>
                <span className="block text-[10px] font-extrabold text-slate-400 uppercase tracking-wider">Spot Revenue</span>
                <span className="text-lg font-black text-emerald-400">
                  ${financialSummary?.totalRevenueEarned ? financialSummary.totalRevenueEarned.toFixed(2) : '0.00'}
                </span>
              </div>
              <div className="h-8 w-px bg-slate-800" />
              <div>
                <span className="block text-[10px] font-extrabold text-slate-400 uppercase tracking-wider">Invoices</span>
                <span className="text-lg font-black text-indigo-300">
                  {recentTransactions.length} Total
                </span>
              </div>
            </div>

            {/* Modal / Overlay Close Button */}
            {onClose && (
              <button
                type="button"
                onClick={onClose}
                className="p-3 rounded-2xl bg-rose-500/20 hover:bg-rose-500/30 text-rose-300 hover:text-white border border-rose-500/30 transition-all cursor-pointer flex items-center gap-1.5 text-xs font-black"
                title="Close and return to Shift & Pricing Coordinator"
              >
                <X className="w-5 h-5 text-rose-400" />
                <span className="hidden sm:inline">Close</span>
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Target Hub & Truck Scope Control Bar */}
      <div className="bg-slate-900 border border-indigo-500/30 rounded-3xl p-5 sm:p-6 grid grid-cols-1 md:grid-cols-2 gap-6 shadow-xl">
        {/* Active Hub / Location Indicator */}
        <div className="flex items-start gap-3.5">
          <div className="p-3 rounded-2xl bg-indigo-500/20 text-indigo-300 border border-indigo-500/30 shrink-0 mt-0.5">
            <Building2 className="w-6 h-6" />
          </div>
          <div className="flex-1 min-w-0">
            <label className="block text-xs font-black text-indigo-300 uppercase tracking-wider mb-1">
              Active Location Hub
            </label>
            <p className="text-[11px] text-slate-400 mb-2">
              Configuring spot fees for currently selected hub.
            </p>
            <div className="w-full bg-slate-950 border border-indigo-500/40 rounded-2xl px-4 py-3 text-sm font-extrabold text-white flex items-center justify-between shadow-inner">
              <span>🏢 {locationData?.name || currentLocationId}</span>
              <span className="text-[10px] bg-indigo-500/20 text-indigo-300 px-2.5 py-1 rounded-full uppercase tracking-wider font-black">Active Hub</span>
            </div>
          </div>
        </div>

        {/* Food Truck Scope Selector */}
        <div className="flex items-start gap-3.5">
          <div className="p-3 rounded-2xl bg-indigo-500/20 text-indigo-300 border border-indigo-500/30 shrink-0 mt-0.5">
            <TruckIcon className="w-6 h-6" />
          </div>
          <div className="flex-1 min-w-0">
            <label className="block text-xs font-black text-indigo-300 uppercase tracking-wider mb-1">
              Target Food Truck Scope
            </label>
            <p className="text-[11px] text-slate-400 mb-2">
              Configure universal baseline rates or select an individual food truck partner.
            </p>
            <select
              value={selectedTruckId}
              onChange={(e) => setSelectedTruckId(e.target.value)}
              className="w-full bg-slate-950 border border-slate-700 rounded-2xl px-4 py-3 text-sm font-bold text-white focus:outline-none focus:border-indigo-500 transition-colors shadow-inner"
            >
              <option value="all">🌍 All Trucks (Default Hub Global Rule)</option>
              {trucks.map((t) => (
                <option key={t.id} value={t.id}>
                  🚚 {t.name} {t.cuisine ? `(${t.cuisine})` : ''}
                </option>
              ))}
            </select>
          </div>
        </div>
      </div>

      {/* FEEDBACK BANNER */}
      {feedback && (
        <div
          className={`p-4 rounded-2xl border flex items-center justify-between text-sm font-bold shadow-md animate-in fade-in slide-in-from-top-2 ${
            feedback.type === 'success'
              ? 'bg-emerald-950/90 border-emerald-500/50 text-emerald-300'
              : 'bg-rose-950/90 border-rose-500/50 text-rose-300'
          }`}
        >
          <div className="flex items-center gap-2.5">
            {feedback.type === 'success' ? (
              <CheckCircle2 className="w-5 h-5 text-emerald-400 shrink-0" />
            ) : (
              <AlertCircle className="w-5 h-5 text-rose-400 shrink-0" />
            )}
            <span>{feedback.text}</span>
          </div>
          <button
            onClick={() => setFeedback(null)}
            className="text-xs hover:underline cursor-pointer opacity-80 hover:opacity-100"
          >
            Dismiss
          </button>
        </div>
      )}

      {loading ? (
        <div className="p-12 text-center text-slate-400 bg-white border border-slate-200/80 rounded-3xl shadow-xs">
          <RefreshCw className="w-8 h-8 animate-spin mx-auto text-indigo-600 mb-3" />
          <p className="text-sm font-semibold">Loading pricing strategy configuration...</p>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          {/* MAIN CONFIGURATION FORM (2 COLS) */}
          <div className="lg:col-span-2 space-y-6">

            {/* CARD 1: BASE RATE & BILLING SCHEDULER */}
            <div className="bg-white border border-slate-200/90 rounded-3xl p-5 sm:p-6 shadow-xs space-y-5">
              <div className="flex items-center gap-2 border-b border-slate-100 pb-3">
                <DollarSign className="w-5 h-5 text-indigo-600" />
                <h3 className="text-base font-extrabold text-slate-900">Base Pricing & Billing Schedule</h3>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                {/* Base Rate with Touch Slider & Nudge Buttons */}
                <div>
                  <div className="flex items-center justify-between mb-1.5">
                    <label className="block text-xs font-black text-slate-800">
                      Standard Base Spot Fee ($ / Booking) *
                    </label>
                    <span className="px-2.5 py-0.5 rounded-full text-xs font-black bg-indigo-100 text-indigo-800 font-mono border border-indigo-200">
                      ${baseRate.toFixed(2)} / shift
                    </span>
                  </div>

                  <div className="space-y-2">
                    <div className="flex items-center gap-3">
                      <input
                        type="range"
                        min="0"
                        max="300"
                        step="5"
                        value={baseRate}
                        onChange={(e) => setBaseRate(sanitizeNumber(e.target.value, 0))}
                        className="w-full h-2.5 bg-slate-200 rounded-lg appearance-none cursor-pointer accent-indigo-600 focus:outline-none"
                      />
                      <div className="relative shrink-0 w-24">
                        <span className="absolute inset-y-0 left-0 pl-2.5 flex items-center text-slate-400 font-black text-xs">$</span>
                        <input
                          type="number"
                          step="1"
                          min="0"
                          value={baseRate}
                          onChange={(e) => setBaseRate(sanitizeNumber(e.target.value, 0))}
                          className="w-full pl-6 pr-2 py-1.5 border border-slate-300 rounded-xl font-extrabold text-xs text-slate-900 focus:ring-2 focus:ring-indigo-500 focus:outline-none"
                        />
                      </div>
                    </div>

                    {/* Touch Nudge Buttons */}
                    <div className="flex items-center justify-between gap-1 pt-0.5">
                      {[-25, -10, -5, +5, +10, +25].map((nudge) => (
                        <button
                          key={nudge}
                          type="button"
                          onClick={() => setBaseRate((prev) => Math.max(0, Math.round((prev + nudge) * 100) / 100))}
                          className="flex-1 py-1 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 text-[10px] font-black transition-colors cursor-pointer border border-slate-200 text-center"
                        >
                          {nudge > 0 ? `+${nudge}` : nudge}
                        </button>
                      ))}
                    </div>
                  </div>
                  <span className="text-[10px] text-slate-500 mt-1 block">
                    Default daily rental fee charged to food truck operators upon booking approval.
                  </span>
                </div>

                {/* Billing Cycle */}
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Billing Cycle Recurrence Mode
                  </label>
                  <select
                    value={billingCycle}
                    onChange={(e) => setBillingCycle(e.target.value as BillingCycleType)}
                    className="w-full py-2.5 px-3 border border-slate-300 rounded-xl font-bold text-slate-800 focus:ring-2 focus:ring-indigo-500 focus:outline-none cursor-pointer"
                  >
                    <option value="daily">Daily Shift Rental Rate</option>
                    <option value="weekly">Weekly Recurring Commitment</option>
                    <option value="monthly">Monthly Residency Master Lease</option>
                    <option value="per_event">Per Event Schedule (Flat Access)</option>
                    <option value="flat_rate">Fixed Seasonal Flat Rate</option>
                  </select>
                  <span className="text-[11px] text-slate-500 mt-1 block">
                    Determines how invoice amounts scale across long-term booking reservations.
                  </span>
                </div>
              </div>

              {/* DYNAMIC BILLING CYCLE RECURRENCE CONFIGURATION CARD */}
              <div className="p-4 rounded-2xl bg-indigo-950 text-white border border-indigo-800/80 space-y-4 shadow-inner">
                <div className="flex items-center justify-between border-b border-indigo-800/60 pb-2.5">
                  <div className="flex items-center gap-2">
                    <Receipt className="w-4 h-4 text-indigo-400" />
                    <span className="text-xs font-black uppercase tracking-wider text-indigo-200">
                      Manage {billingCycle.toUpperCase().replace('_', ' ')} Recurrence Parameters
                    </span>
                  </div>
                  <span className="px-2 py-0.5 rounded-full text-[10px] font-extrabold bg-indigo-500/30 text-indigo-300 border border-indigo-400/30">
                    Ledger Linked
                  </span>
                </div>

                {/* Option 1: Weekly Recurring Controls */}
                {billingCycle === 'weekly' && (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                    <div>
                      <label className="block font-bold text-indigo-200 mb-1">Weekly Package Discount (%)</label>
                      <input
                        type="number"
                        min="0"
                        max="100"
                        value={billingCycleRules.weeklyDiscountPercent ?? 15}
                        onChange={(e) =>
                          setBillingCycleRules((prev) => ({
                            ...prev,
                            weeklyDiscountPercent: sanitizeNumber(e.target.value, 0)
                          }))
                        }
                        className="w-full bg-slate-900 border border-indigo-700/80 rounded-xl px-3 py-2 text-white font-extrabold focus:outline-none focus:border-indigo-400"
                        placeholder="15"
                      />
                      <span className="text-[10px] text-indigo-300/70 mt-1 block">
                        Discount applied when operator books a full 7-day or weekly recurring spot.
                      </span>
                    </div>

                    <div>
                      <label className="block font-bold text-indigo-200 mb-1">Weekly Invoice Anchor Day</label>
                      <select
                        value={billingCycleRules.weeklyAnchorDay ?? 1}
                        onChange={(e) =>
                          setBillingCycleRules((prev) => ({
                            ...prev,
                            weeklyAnchorDay: parseInt(e.target.value, 10)
                          }))
                        }
                        className="w-full bg-slate-900 border border-indigo-700/80 rounded-xl px-3 py-2 text-white font-bold focus:outline-none focus:border-indigo-400 cursor-pointer"
                      >
                        {DAY_NAMES.map((d, i) => (
                          <option key={d} value={i}>
                            Every {d} (Weekly Billing Cycle)
                          </option>
                        ))}
                      </select>
                      <span className="text-[10px] text-indigo-300/70 mt-1 block">
                        Day of week when recurring invoices trigger for upcoming week shifts.
                      </span>
                    </div>
                  </div>
                )}

                {/* Option 2: Monthly Residency Controls */}
                {billingCycle === 'monthly' && (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                    <div>
                      <label className="block font-bold text-indigo-200 mb-1">Monthly Residency Flat Rate ($)</label>
                      <input
                        type="number"
                        step="10"
                        min="0"
                        value={billingCycleRules.monthlyLeaseRate ?? 1200}
                        onChange={(e) =>
                          setBillingCycleRules((prev) => ({
                            ...prev,
                            monthlyLeaseRate: sanitizeNumber(e.target.value, 1200)
                          }))
                        }
                        className="w-full bg-slate-900 border border-indigo-700/80 rounded-xl px-3 py-2 text-white font-black focus:outline-none focus:border-indigo-400"
                        placeholder="1200.00"
                      />
                      <span className="text-[10px] text-indigo-300/70 mt-1 block">
                        Flat monthly lease rate for long-term residency vendor stalls.
                      </span>
                    </div>

                    <div>
                      <label className="block font-bold text-indigo-200 mb-1">Monthly Billing Anchor Day (1–31)</label>
                      <input
                        type="number"
                        min="1"
                        max="31"
                        value={billingCycleRules.monthlyBillingDay ?? 1}
                        onChange={(e) =>
                          setBillingCycleRules((prev) => ({
                            ...prev,
                            monthlyBillingDay: Math.min(31, Math.max(1, parseInt(e.target.value, 10) || 1))
                          }))
                        }
                        className="w-full bg-slate-900 border border-indigo-700/80 rounded-xl px-3 py-2 text-white font-bold focus:outline-none focus:border-indigo-400"
                      />
                      <span className="text-[10px] text-indigo-300/70 mt-1 block">
                        Day of the month (e.g. 1st of month) when monthly master invoice is issued.
                      </span>
                    </div>
                  </div>
                )}

                {/* Option 3: Per Event / Flat Rate Controls */}
                {(billingCycle === 'per_event' || billingCycle === 'flat_rate') && (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                    <div>
                      <label className="block font-bold text-indigo-200 mb-1">Included Hours per Event</label>
                      <input
                        type="number"
                        min="1"
                        max="24"
                        value={billingCycleRules.eventFlatMaxHours ?? 8}
                        onChange={(e) =>
                          setBillingCycleRules((prev) => ({
                            ...prev,
                            eventFlatMaxHours: sanitizeNumber(e.target.value, 8)
                          }))
                        }
                        className="w-full bg-slate-900 border border-indigo-700/80 rounded-xl px-3 py-2 text-white font-extrabold focus:outline-none focus:border-indigo-400"
                      />
                      <span className="text-[10px] text-indigo-300/70 mt-1 block">
                        Maximum shift hours covered under the base flat event fee.
                      </span>
                    </div>

                    <div>
                      <label className="block font-bold text-indigo-200 mb-1">Overtime Hourly Rate ($ / hr)</label>
                      <input
                        type="number"
                        min="0"
                        value={billingCycleRules.overtimeHourlyRate ?? 25}
                        onChange={(e) =>
                          setBillingCycleRules((prev) => ({
                            ...prev,
                            overtimeHourlyRate: sanitizeNumber(e.target.value, 25)
                          }))
                        }
                        className="w-full bg-slate-900 border border-indigo-700/80 rounded-xl px-3 py-2 text-white font-extrabold focus:outline-none focus:border-indigo-400"
                      />
                      <span className="text-[10px] text-indigo-300/70 mt-1 block">
                        Hourly charge for every hour exceeding the included event duration.
                      </span>
                    </div>
                  </div>
                )}

                {/* Option 4: Daily Shift Info */}
                {billingCycle === 'daily' && (
                  <div className="text-xs text-indigo-200 leading-relaxed bg-indigo-900/60 p-3 rounded-xl border border-indigo-700/50">
                    💡 <strong className="text-white">Daily Shift Rental Mode:</strong> Food truck operators are billed ${baseRate.toFixed(2)} per individual shift reserved. Surge multipliers, weekend rates, and time window rules apply dynamically to each daily booking request.
                  </div>
                )}

                {/* LEDGER BILLING LINKAGE PIPELINE INFOGRAPHIC */}
                <div className="p-3 bg-slate-900/90 rounded-xl border border-indigo-800/60 text-[11px] text-indigo-200 space-y-2">
                  <span className="block font-black text-indigo-300 uppercase tracking-wider text-[10px]">
                    🔗 How {billingCycle.toUpperCase()} Recurrence Links to Financial Ledger:
                  </span>
                  <div className="grid grid-cols-1 sm:grid-cols-4 gap-2 text-center text-[10px]">
                    <div className="p-2 rounded-lg bg-indigo-950 border border-indigo-800">
                      <span className="block font-black text-white">1. Booking Request</span>
                      <span className="text-indigo-300/70">Operator selects spot date & shift time</span>
                    </div>
                    <div className="p-2 rounded-lg bg-indigo-950 border border-indigo-800">
                      <span className="block font-black text-amber-300">2. Recurrence Formula</span>
                      <span className="text-indigo-300/70">Evaluates {billingCycle} rates & discounts</span>
                    </div>
                    <div className="p-2 rounded-lg bg-indigo-950 border border-indigo-800">
                      <span className="block font-black text-sky-300">3. Ledger Invoice</span>
                      <span className="text-indigo-300/70">Creates transaction in `transactions`</span>
                    </div>
                    <div className="p-2 rounded-lg bg-indigo-950 border border-indigo-800">
                      <span className="block font-black text-emerald-300">4. Location Balance</span>
                      <span className="text-indigo-300/70">Updates `location_balances` revenue</span>
                    </div>
                  </div>
                </div>
              </div>

              {/* Charge Trigger Schedule */}
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Automated Invoice Charge Trigger Timeline
                </label>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 mt-1.5">
                  {[
                    {
                      id: 'immediate_upon_approval',
                      label: '⚡ Immediate Upon Approval',
                      desc: 'Generates unpaid invoice instantly when request is approved'
                    },
                    {
                      id: 'event_start',
                      label: '⏰ Event Start Time',
                      desc: 'Triggers fee invoice at official check-in time'
                    },
                    {
                      id: 'event_end',
                      label: '🏁 Event Completion',
                      desc: 'Bills truck operator after parking shift concludes'
                    },
                    {
                      id: 'scheduled_cron',
                      label: '📅 Scheduled Batch Cycle',
                      desc: 'Aggregates fees into weekly consolidated invoice'
                    }
                  ].map((trig) => (
                    <button
                      key={trig.id}
                      type="button"
                      onClick={() => setChargeTrigger(trig.id as ChargeTriggerType)}
                      className={`p-3 rounded-2xl border text-left transition-all cursor-pointer ${
                        chargeTrigger === trig.id
                          ? 'border-indigo-600 bg-indigo-50/70 ring-2 ring-indigo-500/20'
                          : 'border-slate-200 bg-slate-50/50 hover:bg-slate-100/80'
                      }`}
                    >
                      <span className="block font-black text-xs text-slate-900">{trig.label}</span>
                      <span className="block text-[10px] text-slate-500 mt-0.5">{trig.desc}</span>
                    </button>
                  ))}
                </div>
              </div>
            </div>

            {/* CARD 2: FLEXIBLE DAY-OF-WEEK MULTIPLIERS */}
            <div className="bg-white border border-slate-200/90 rounded-3xl p-5 sm:p-6 shadow-xs space-y-4">
              <div className="flex items-center justify-between border-b border-slate-100 pb-3">
                <div className="flex items-center gap-2">
                  <Calendar className="w-5 h-5 text-indigo-600" />
                  <h3 className="text-base font-extrabold text-slate-900">Flexible Day-of-Week Multipliers (Mon–Sun)</h3>
                </div>
                <span className="text-xs font-bold text-slate-500">7-Day Matrix</span>
              </div>

              <p className="text-xs text-slate-500">
                Customize specific pricing multipliers for every day of the week to encourage midweek bookings or capture peak weekend demand.
              </p>

              <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-2 pt-1">
                {DAY_NAMES.map((day, idx) => {
                  const currentMult = dayOfWeekMultipliers[idx] ?? 1.0;
                  const isSurge = currentMult > 1.0;
                  const isDiscount = currentMult < 1.0;

                  return (
                    <div
                      key={day}
                      className={`p-3 rounded-2xl border flex flex-col items-center justify-between text-center transition-all ${
                        isSurge
                          ? 'border-indigo-300 bg-indigo-50/50'
                          : isDiscount
                          ? 'border-emerald-300 bg-emerald-50/50'
                          : 'border-slate-200 bg-slate-50/30'
                      }`}
                    >
                      <span className="text-[11px] font-black uppercase text-slate-700">{day.slice(0, 3)}</span>
                      <div className="my-1 font-black text-sm text-slate-900">
                        {currentMult.toFixed(2)}x
                      </div>

                      {/* Touch Range Slider */}
                      <input
                        type="range"
                        min="0.5"
                        max="2.5"
                        step="0.05"
                        value={currentMult}
                        onChange={(e) => handleDayMultiplierChange(idx, parseFloat(e.target.value))}
                        className="w-full h-1.5 bg-slate-200 rounded-lg appearance-none cursor-pointer accent-indigo-600 focus:outline-none my-1"
                      />

                      <div className="w-full flex items-center justify-center gap-1">
                        <button
                          type="button"
                          onClick={() => handleDayMultiplierChange(idx, currentMult - 0.05)}
                          className="w-6 h-6 rounded-lg bg-white border border-slate-300 text-slate-700 font-black text-xs hover:bg-slate-100 cursor-pointer"
                        >
                          -
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDayMultiplierChange(idx, currentMult + 0.05)}
                          className="w-6 h-6 rounded-lg bg-white border border-slate-300 text-slate-700 font-black text-xs hover:bg-slate-100 cursor-pointer"
                        >
                          +
                        </button>
                      </div>
                      <span className="text-[10px] font-bold text-slate-500 mt-1">
                        ${(baseRate * currentMult).toFixed(2)}
                      </span>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* CARD 3: TIME-OF-DAY SURGE RULES (WITH SLEEK TIME PICKERS) */}
            <div className="bg-white border border-slate-200/90 rounded-3xl p-5 sm:p-6 shadow-xs space-y-4">
              <div className="flex items-center justify-between border-b border-slate-100 pb-3">
                <div className="flex items-center gap-2">
                  <Clock className="w-5 h-5 text-emerald-600" />
                  <h3 className="text-base font-extrabold text-slate-900">Time-of-Day Window Surge Rules</h3>
                </div>
                <span className="text-xs font-bold text-emerald-600 bg-emerald-50 px-2.5 py-1 rounded-full border border-emerald-200">
                  {timeWindowSurges.filter((w) => w.active).length} Active Rules
                </span>
              </div>

              <p className="text-xs text-slate-500">
                Set time-window surges as either a <strong>Percentage (%) increase</strong> or a <strong>Flat Dollar ($) amount</strong>.
              </p>

              {/* Add Time Window Form with Sleek Custom Time Pickers */}
              <div className="grid grid-cols-1 sm:grid-cols-6 gap-2 bg-slate-50 p-3.5 rounded-2xl border border-slate-200 items-end">
                <div className="sm:col-span-2">
                  <label className="block text-[11px] font-bold text-slate-700 mb-1">Rule Name</label>
                  <input
                    type="text"
                    placeholder="e.g. Lunch Rush"
                    value={newTwName}
                    onChange={(e) => setNewTwName(e.target.value)}
                    className="w-full px-3 py-2 border border-slate-300 rounded-xl text-xs font-bold text-slate-900 bg-white"
                  />
                </div>

                <div className="sm:col-span-2 flex items-center gap-1.5">
                  <SleekTimePicker
                    label="Start Time"
                    value={newTwStart}
                    onChange={(val) => setNewTwStart(val)}
                    className="w-1/2"
                  />
                  <span className="text-xs font-bold text-slate-400 mt-5 shrink-0">-</span>
                  <SleekTimePicker
                    label="End Time"
                    value={newTwEnd}
                    onChange={(val) => setNewTwEnd(val)}
                    className="w-1/2"
                  />
                </div>

                <div>
                  <label className="block text-[11px] font-bold text-slate-700 mb-1">Surge Type</label>
                  <select
                    value={newTwType}
                    onChange={(e) => setNewTwType(e.target.value as SurgeIncreaseType)}
                    className="w-full px-2 py-2 border border-slate-300 rounded-xl text-xs font-bold text-slate-900 bg-white"
                  >
                    <option value="percentage">% Percent</option>
                    <option value="flat_amount">$ Flat Addition</option>
                  </select>
                </div>

                <div>
                  <label className="block text-[11px] font-bold text-slate-700 mb-1">Value</label>
                  <div className="relative">
                    <span className="absolute inset-y-0 left-0 pl-2.5 flex items-center text-xs font-black text-slate-400">
                      {newTwType === 'flat_amount' ? '$' : '+'}
                    </span>
                    <input
                      type="number"
                      placeholder="Val"
                      value={newTwSurge}
                      onChange={(e) => setNewTwSurge(e.target.value)}
                      className="w-full pr-6 pl-5 py-2 border border-slate-300 rounded-xl text-xs font-bold text-slate-900 bg-white"
                    />
                    <span className="absolute inset-y-0 right-0 pr-2 flex items-center text-xs font-black text-slate-400">
                      {newTwType === 'percentage' ? '%' : ''}
                    </span>
                  </div>
                </div>

                <div className="sm:col-span-6 flex justify-end pt-1">
                  <button
                    type="button"
                    onClick={handleAddTimeWindowSurge}
                    className="px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-xs font-extrabold flex items-center justify-center gap-1.5 transition-all cursor-pointer shadow-xs"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>Add Time Surge Rule</span>
                  </button>
                </div>
              </div>

              {/* Time Windows List */}
              {timeWindowSurges.length > 0 ? (
                <div className="space-y-2">
                  {timeWindowSurges.map((rule) => {
                    const isFlat = rule.surgeType === 'flat_amount';
                    const val = rule.surgeValue !== undefined ? rule.surgeValue : (rule.surgePercent || 0);

                    return (
                      <div
                        key={rule.id}
                        className={`p-3.5 rounded-2xl border flex items-center justify-between transition-all ${
                          rule.active
                            ? 'border-emerald-200 bg-emerald-50/30'
                            : 'border-slate-200 bg-slate-50/50 opacity-60'
                        }`}
                      >
                        <div className="flex items-center gap-3">
                          <button
                            type="button"
                            onClick={() => handleToggleTimeWindowSurge(rule.id)}
                            className={`p-1.5 rounded-xl border transition-all cursor-pointer ${
                              rule.active ? 'bg-emerald-600 text-white border-emerald-600' : 'bg-slate-200 text-slate-600 border-slate-300'
                            }`}
                          >
                            <Check className="w-3.5 h-3.5" />
                          </button>
                          <div>
                            <span className="block font-black text-xs text-slate-900">{rule.name}</span>
                            <span className="block text-[11px] font-bold text-slate-500">
                              🕒 {rule.startTime} - {rule.endTime} •{' '}
                              <strong className="text-emerald-700">
                                {isFlat ? `+$${val.toFixed(2)} Flat Addition` : `+${val}% Surge`}
                              </strong>
                            </span>
                          </div>
                        </div>

                        <button
                          type="button"
                          onClick={() => handleRemoveTimeWindowSurge(rule.id)}
                          className="p-1.5 hover:bg-rose-50 text-slate-400 hover:text-rose-600 rounded-lg transition-all cursor-pointer"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    );
                  })}
                </div>
              ) : (
                <div className="text-center py-4 bg-slate-50/50 rounded-2xl border border-dashed border-slate-200 text-xs text-slate-400 font-medium">
                  No time-window surge rules configured.
                </div>
              )}
            </div>

            {/* CARD 4: SPECIAL EVENT & DATE-SPECIFIC OVERRIDES */}
            <div className="bg-white border border-slate-200/90 rounded-3xl p-5 sm:p-6 shadow-xs space-y-4">
              <div className="flex items-center justify-between border-b border-slate-100 pb-3">
                <div className="flex items-center gap-2">
                  <Sparkles className="w-5 h-5 text-amber-600" />
                  <h3 className="text-base font-extrabold text-slate-900">Special Event & Date-Specific Price Overrides</h3>
                </div>
                <span className="text-xs font-bold text-slate-500">{specialEvents.length} Event Dates</span>
              </div>

              <p className="text-xs text-slate-500">
                Override spot fees for specific calendar dates (e.g. Concerts, Festivals, Sports Games, Holidays).
              </p>

              {/* Add Special Event Form */}
              <div className="grid grid-cols-1 sm:grid-cols-5 gap-2 bg-slate-50 p-3 rounded-2xl border border-slate-200">
                <input
                  type="text"
                  placeholder="Event Name (e.g. Rally)"
                  value={newEventName}
                  onChange={(e) => setNewEventName(e.target.value)}
                  className="sm:col-span-2 px-3 py-2 border border-slate-300 rounded-xl text-xs font-bold text-slate-900 bg-white"
                />
                <SleekDatePicker
                  value={newEventDate}
                  onChange={(val) => setNewEventDate(val)}
                  placeholder="Event Date"
                  darkTheme={false}
                />
                <div className="flex items-center gap-1">
                  <select
                    value={newEventType}
                    onChange={(e) => setNewEventType(e.target.value as any)}
                    className="w-1/2 px-1 py-2 border border-slate-300 rounded-xl text-[11px] font-bold text-slate-900 bg-white"
                  >
                    <option value="surge_percent">+ Surge %</option>
                    <option value="fixed_rate">Fixed $ Rate</option>
                  </select>
                  <input
                    type="number"
                    placeholder="Value"
                    value={newEventValue}
                    onChange={(e) => setNewEventValue(e.target.value)}
                    className="w-1/2 px-2 py-2 border border-slate-300 rounded-xl text-xs font-bold text-slate-900 bg-white"
                  />
                </div>
                <button
                  type="button"
                  onClick={handleAddSpecialEvent}
                  className="px-3 py-2 bg-amber-600 hover:bg-amber-700 text-white rounded-xl text-xs font-extrabold flex items-center justify-center gap-1 transition-all cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Add Override</span>
                </button>
              </div>

              {/* Special Events List */}
              {specialEvents.length > 0 ? (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {specialEvents.map((evt) => (
                    <div
                      key={evt.id}
                      className="p-3 bg-amber-50/40 border border-amber-200/80 rounded-2xl flex items-center justify-between"
                    >
                      <div>
                        <span className="block font-black text-xs text-slate-900">{evt.name}</span>
                        <span className="block text-[11px] font-bold text-slate-600">
                          📅 {evt.date} •{' '}
                          <strong className="text-amber-800">
                            {evt.overrideType === 'fixed_rate' ? `$${evt.value.toFixed(2)} Fixed Rate` : `+${evt.value}% Surge`}
                          </strong>
                        </span>
                      </div>
                      <button
                        type="button"
                        onClick={() => handleRemoveSpecialEvent(evt.id)}
                        className="p-1.5 hover:bg-rose-50 text-slate-400 hover:text-rose-600 rounded-lg transition-all cursor-pointer"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  ))}
                </div>
              ) : (
                <div className="text-center py-4 bg-slate-50/50 rounded-2xl border border-dashed border-slate-200 text-xs text-slate-400 font-medium">
                  No date-specific overrides defined.
                </div>
              )}
            </div>

            {/* CARD 5: PARKING STALL OVERRIDES & LEAD-TIME DISCOUNTS */}
            <div className="bg-white border border-slate-200/90 rounded-3xl p-5 sm:p-6 shadow-xs space-y-5">
              {/* Lead Time & Multi-day policies */}
              <div className="space-y-3">
                <div className="flex items-center gap-2 border-b border-slate-100 pb-2">
                  <Tag className="w-5 h-5 text-indigo-600" />
                  <h3 className="text-base font-extrabold text-slate-900">Lead-Time Policies (Flat Amount vs Percentage)</h3>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  {/* Early Bird Policy */}
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between">
                      <label className="block text-xs font-bold text-slate-700">
                        Early Bird Discount (&gt;14 Days Advance)
                      </label>
                      <span className="text-xs font-extrabold text-indigo-600 bg-indigo-50 px-2 py-0.5 rounded-md border border-indigo-200">
                        {earlyBirdDiscountType === 'flat_amount' ? `$${earlyBirdDiscountValue}` : `-${earlyBirdDiscountValue}%`}
                      </span>
                    </div>
                    <div className="flex items-center gap-2">
                      <select
                        value={earlyBirdDiscountType}
                        onChange={(e) => setEarlyBirdDiscountType(e.target.value as SurgeIncreaseType)}
                        className="w-1/3 py-2 px-2 border border-slate-300 rounded-xl text-xs font-bold text-slate-900 bg-white cursor-pointer"
                      >
                        <option value="percentage">% Percent</option>
                        <option value="flat_amount">$ Flat Off</option>
                      </select>
                      <input
                        type="range"
                        min="0"
                        max="50"
                        step="1"
                        value={earlyBirdDiscountValue}
                        onChange={(e) => setEarlyBirdDiscountValue(sanitizeNumber(e.target.value, 0))}
                        className="w-2/3 h-2.5 bg-slate-200 rounded-lg appearance-none cursor-pointer accent-indigo-600 focus:outline-none"
                      />
                    </div>
                  </div>

                  {/* Last Minute Policy */}
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between">
                      <label className="block text-xs font-bold text-slate-700">
                        Last-Minute Surge (&lt;24 Hours Lead Time)
                      </label>
                      <span className="text-xs font-extrabold text-rose-600 bg-rose-50 px-2 py-0.5 rounded-md border border-rose-200">
                        {lastMinuteSurgeType === 'flat_amount' ? `+$${lastMinuteSurgeValue}` : `+${lastMinuteSurgeValue}%`}
                      </span>
                    </div>
                    <div className="flex items-center gap-2">
                      <select
                        value={lastMinuteSurgeType}
                        onChange={(e) => setLastMinuteSurgeType(e.target.value as SurgeIncreaseType)}
                        className="w-1/3 py-2 px-2 border border-slate-300 rounded-xl text-xs font-bold text-slate-900 bg-white cursor-pointer"
                      >
                        <option value="percentage">% Percent</option>
                        <option value="flat_amount">$ Flat Fee</option>
                      </select>
                      <input
                        type="range"
                        min="0"
                        max="50"
                        step="1"
                        value={lastMinuteSurgeValue}
                        onChange={(e) => setLastMinuteSurgeValue(sanitizeNumber(e.target.value, 0))}
                        className="w-2/3 h-2.5 bg-slate-200 rounded-lg appearance-none cursor-pointer accent-rose-600 focus:outline-none"
                      />
                    </div>
                  </div>
                </div>
              </div>

              {/* Stall Specific Overrides */}
              <div className="space-y-3 pt-3 border-t border-slate-100">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <ParkingSquare className="w-5 h-5 text-amber-600" />
                    <h4 className="text-sm font-extrabold text-slate-900">Parking Stall-Specific Fee Overrides</h4>
                  </div>
                  <span className="text-xs font-bold text-slate-500">{stallRates.length} Custom Stalls</span>
                </div>

                <p className="text-xs text-slate-500">
                  Assign custom shift pricing overrides to real parking stalls defined at <strong>{locationData?.name || 'this location'}</strong>.
                </p>

                {realSpots.length > 0 ? (
                  <div className="flex flex-col sm:flex-row items-end gap-2 bg-slate-50 p-3 rounded-2xl border border-slate-200">
                    <div className="w-full sm:w-1/2">
                      <label className="block text-[11px] font-bold text-slate-700 mb-1">
                        Select Real Parking Spot
                      </label>
                      <select
                        value={newStallNum}
                        onChange={(e) => setNewStallNum(e.target.value)}
                        className="w-full px-3 py-2 border border-slate-300 rounded-xl text-xs font-bold text-slate-900 bg-white focus:ring-2 focus:ring-indigo-500 focus:outline-none cursor-pointer"
                      >
                        {realSpots.map((spot) => (
                          <option key={spot.spotNumber} value={spot.spotNumber}>
                            {spot.label}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div className="w-full sm:w-1/3">
                      <label className="block text-[11px] font-bold text-slate-700 mb-1">
                        Custom Rate ($)
                      </label>
                      <div className="relative">
                        <span className="absolute inset-y-0 left-0 pl-3 flex items-center text-xs font-black text-slate-400">$</span>
                        <input
                          type="number"
                          placeholder={`Default ${baseRate}`}
                          value={newStallRate}
                          onChange={(e) => setNewStallRate(e.target.value)}
                          className="w-full pl-7 pr-3 py-2 border border-slate-300 rounded-xl text-xs font-bold text-slate-900 bg-white focus:ring-2 focus:ring-indigo-500 focus:outline-none"
                        />
                      </div>
                    </div>

                    <div className="w-full sm:w-1/4">
                      <button
                        type="button"
                        onClick={handleAddStallRate}
                        className="w-full px-3 py-2 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl text-xs font-extrabold flex items-center justify-center gap-1 transition-all cursor-pointer shadow-xs"
                      >
                        <Plus className="w-3.5 h-3.5" />
                        <span>Add Override</span>
                      </button>
                    </div>
                  </div>
                ) : (
                  <div className="p-4 rounded-2xl bg-amber-50 border border-amber-200 text-xs text-amber-900 space-y-1">
                    <div className="flex items-center gap-2 font-bold text-amber-800">
                      <AlertCircle className="w-4 h-4 text-amber-600 shrink-0" />
                      <span>No Real Parking Spots Exist</span>
                    </div>
                    <p className="text-[11px] text-amber-700 leading-relaxed">
                      This location currently has no active parking spots configured. A stall fee override cannot be created because no real spot exists. Configure spots in Location Management first.
                    </p>
                  </div>
                )}

                {stallRates.length > 0 && (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 mt-2">
                    {stallRates.map((item) => {
                      const spotMatch = realSpots.find((s) => s.spotNumber === item.stall);
                      return (
                        <div
                          key={item.stall}
                          className="p-3 bg-white border border-slate-200 rounded-2xl flex items-center justify-between"
                        >
                          <div className="flex items-center gap-2">
                            <span className="px-2 py-1 rounded-lg bg-amber-100 text-amber-800 text-xs font-black">
                              {spotMatch ? spotMatch.label : `Stall #${item.stall}`}
                            </span>
                            <span className="text-xs font-bold text-slate-900">${item.rate.toFixed(2)}</span>
                          </div>
                          <button
                            type="button"
                            onClick={() => handleRemoveStallRate(item.stall)}
                            className="p-1.5 hover:bg-rose-50 text-slate-400 hover:text-rose-600 rounded-lg transition-all cursor-pointer"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            </div>

            {/* ACTION BUTTONS & PURGE SAFETY FRAMEWORK */}
            <div className="flex flex-col sm:flex-row items-center justify-between gap-3 pt-2">
              {confirmPurgeStep ? (
                <div className="flex items-center gap-2 bg-rose-50 border border-rose-200 p-2 rounded-2xl">
                  <span className="text-xs font-bold text-rose-800 px-2">Reset strategy to defaults?</span>
                  <button
                    type="button"
                    onClick={handleConfirmPurge}
                    className="px-3 py-1.5 bg-rose-600 hover:bg-rose-700 text-white rounded-xl text-xs font-extrabold cursor-pointer"
                  >
                    Confirm Reset
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmPurgeStep(false)}
                    className="px-3 py-1.5 bg-slate-200 hover:bg-slate-300 text-slate-700 rounded-xl text-xs font-bold cursor-pointer"
                  >
                    Cancel
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => setConfirmPurgeStep(true)}
                  className="px-4 py-2.5 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-2xl text-xs font-bold flex items-center gap-2 transition-all cursor-pointer"
                >
                  <RotateCcw className="w-4 h-4 text-slate-500" />
                  <span>Reset Strategy Defaults</span>
                </button>
              )}

              <button
                type="button"
                onClick={handleSaveConfig}
                disabled={saving}
                className="w-full sm:w-auto px-6 py-3 bg-gradient-to-r from-indigo-600 to-indigo-700 hover:from-indigo-500 hover:to-indigo-600 text-white rounded-2xl text-xs font-black shadow-lg shadow-indigo-600/30 flex items-center justify-center gap-2 transition-all cursor-pointer hover:scale-[1.02] active:scale-[0.98] disabled:opacity-50"
              >
                {saving ? (
                  <RefreshCw className="w-4 h-4 animate-spin" />
                ) : (
                  <Save className="w-4 h-4" />
                )}
                <span>{saving ? 'Saving Strategy Rules...' : 'Save Price Strategy Rules'}</span>
              </button>
            </div>
          </div>

          {/* RIGHT COLUMN: INTERACTIVE PRICE SIMULATOR (WITH SLEEK TIME PICKER) */}
          <div className="space-y-6">
            <div className="bg-slate-900 border border-slate-800 rounded-3xl p-5 sm:p-6 text-white shadow-xl space-y-5 sticky top-6">
              <div className="flex items-center gap-2 border-b border-slate-800 pb-3">
                <Zap className="w-5 h-5 text-indigo-400 fill-indigo-400" />
                <div>
                  <h3 className="text-base font-extrabold text-white">Live Strategy Price Simulator</h3>
                  <p className="text-[11px] text-slate-400">Test how flat $ and % rules calculate spot rates</p>
                </div>
              </div>

              {/* Simulator Inputs */}
              <div className="space-y-3">
                <div>
                  <SleekDatePicker
                    label="Target Booking Date"
                    value={simDate}
                    onChange={(val) => setSimDate(val)}
                    darkTheme={true}
                  />
                </div>

                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <SleekTimePicker
                      label="Start Time"
                      value={simTime}
                      onChange={(val) => setSimTime(val)}
                      darkTheme={true}
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-bold text-slate-300 mb-1">Target Parking Spot</label>
                    {realSpots.length > 0 ? (
                      <select
                        value={simStall}
                        onChange={(e) => setSimStall(e.target.value)}
                        className="w-full px-3 py-2 bg-slate-950 border border-slate-800 rounded-xl text-xs font-bold text-white focus:ring-2 focus:ring-indigo-500 cursor-pointer"
                      >
                        <option value="">Default (Standard Spot)</option>
                        {realSpots.map((spot) => (
                          <option key={spot.spotNumber} value={spot.spotNumber}>
                            {spot.label}
                          </option>
                        ))}
                      </select>
                    ) : (
                      <div className="text-xs text-slate-400 py-2 italic font-mono">No real spots</div>
                    )}
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="block text-[11px] font-bold text-slate-300 mb-1">Stay Duration</label>
                    <select
                      value={simStayDays}
                      onChange={(e) => setSimStayDays(Number(e.target.value))}
                      className="w-full px-3 py-2 bg-slate-950 border border-slate-800 rounded-xl text-xs font-bold text-white focus:ring-2 focus:ring-indigo-500"
                    >
                      <option value={1}>1 Day</option>
                      <option value={3}>3 Days (10% Off)</option>
                      <option value={7}>7 Days (20% Off)</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-[11px] font-bold text-slate-300 mb-1">Lead Time</label>
                    <select
                      value={simLeadTimeHours}
                      onChange={(e) => setSimLeadTimeHours(Number(e.target.value))}
                      className="w-full px-3 py-2 bg-slate-950 border border-slate-800 rounded-xl text-xs font-bold text-white focus:ring-2 focus:ring-indigo-500"
                    >
                      <option value={12}>&lt; 24h (Last-Minute)</option>
                      <option value={48}>2 Days Standard</option>
                      <option value={400}>&gt; 14d (Early Bird)</option>
                    </select>
                  </div>
                </div>
              </div>

              {/* Calculated Result Box */}
              <div className="bg-slate-950 border border-indigo-500/30 rounded-2xl p-4 space-y-3">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-slate-400 uppercase tracking-wider">Calculated Rate</span>
                  <span className="px-2 py-0.5 rounded-full text-[10px] font-black bg-indigo-500/20 text-indigo-300 border border-indigo-500/30">
                    Live Output
                  </span>
                </div>
                <div className="text-3xl font-black text-emerald-400 tracking-tight">
                  ${simulatorResult.finalFee.toFixed(2)}
                  <span className="text-xs text-slate-400 font-normal ml-1">/ booking</span>
                </div>

                {/* Calculation Breakdown Steps */}
                <div className="space-y-1.5 pt-2 border-t border-slate-800/80">
                  <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block">Strategy Formula Pipeline:</span>
                  {simulatorResult.calculationSteps.map((step, i) => (
                    <div key={i} className="text-[11px] text-slate-300 flex items-center gap-1.5 font-medium">
                      <ChevronRight className="w-3 h-3 text-indigo-400 shrink-0" />
                      <span>{step}</span>
                    </div>
                  ))}
                </div>
              </div>

              <div className="p-3 bg-indigo-950/40 border border-indigo-500/20 rounded-2xl text-[11px] text-indigo-200 flex items-start gap-2">
                <Info className="w-4 h-4 text-indigo-400 shrink-0 mt-0.5" />
                <span>
                  The simulator tests flat dollar ($) additions alongside percentage (%) increases to calculate exact spot fees for food truck booking approvals.
                </span>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
