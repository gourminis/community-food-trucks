import React, { useState, useMemo } from 'react';
import { 
  ChevronLeft, ChevronRight, Calendar as CalendarIcon, Clock, 
  MapPin, Truck as TruckIcon, Navigation, Sparkles, Tag, ChevronDown, ChevronUp, Printer
} from 'lucide-react';
import { Location, Schedule, Truck } from '../../types';
import { Link } from 'react-router-dom';
import { AddToCalendarButton } from '../calendar/AddToCalendarButton';
import { getTruckCoverImage, getTruckLogoImage } from '../../utils/defaultImages';

interface MonthlyScheduleCalendarProps {
  schedules: Schedule[];
  locations: Record<string, Location>;
  trucks: Record<string, Truck>;
  selectedDateStr?: string;
  onSelectLocation?: (location: Location) => void;
  onSelectShift?: (schedule: Schedule, truck: Truck | null, location: Location | null) => void;
  onDateSelect?: (dateStr: string) => void;
  isCollapsed?: boolean;
  onToggleCollapse?: () => void;
  onOpenPrintCalendar?: (location?: Location | null) => void;
}

export function MonthlyScheduleCalendar({
  schedules,
  locations,
  trucks,
  selectedDateStr: propSelectedDateStr,
  onSelectLocation,
  onSelectShift,
  onDateSelect,
  isCollapsed = false,
  onToggleCollapse,
  onOpenPrintCalendar
}: MonthlyScheduleCalendarProps) {
  // Local YYYY-MM-DD helper
  const formatLocalYMD = (d: Date) => {
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    return `${y}-${m}-${day}`;
  };

  const todayStr = useMemo(() => formatLocalYMD(new Date()), []);

  // Calendar month state
  const [currentDate, setCurrentDate] = useState(() => new Date());
  const [internalSelectedDateStr, setInternalSelectedDateStr] = useState<string>(() => {
    return formatLocalYMD(new Date());
  });
  const [selectedTruckFilter, setSelectedTruckFilter] = useState<string>('ALL');
  const [selectedLocationFilter, setSelectedLocationFilter] = useState<string>('ALL');

  const selectedDateStr = propSelectedDateStr || internalSelectedDateStr;

  const handleSelectDate = (dateStr: string) => {
    setInternalSelectedDateStr(dateStr);
    if (onDateSelect) {
      onDateSelect(dateStr);
    }
  };

  // Month navigation
  const prevMonth = () => {
    setCurrentDate(prev => new Date(prev.getFullYear(), prev.getMonth() - 1, 1));
  };

  const nextMonth = () => {
    setCurrentDate(prev => new Date(prev.getFullYear(), prev.getMonth() + 1, 1));
  };

  const goToToday = () => {
    const now = new Date();
    setCurrentDate(now);
    const today = formatLocalYMD(now);
    handleSelectDate(today);
  };

  const year = currentDate.getFullYear();
  const month = currentDate.getMonth();

  const monthName = currentDate.toLocaleDateString('en-US', { month: 'long', year: 'numeric' });

  // Always filter to all upcoming valid shifts
  const upcomingSchedules = useMemo(() => {
    return schedules.filter(s => {
      if (s.status === 'cancelled' || s.status === 'rejected') return false;
      if (s.date < todayStr) return false;
      return true;
    });
  }, [schedules, todayStr]);

  // Map schedules by date string "YYYY-MM-DD"
  const schedulesByDate = useMemo(() => {
    const map: Record<string, Schedule[]> = {};
    upcomingSchedules.forEach(s => {
      if (!map[s.date]) {
        map[s.date] = [];
      }
      map[s.date].push(s);
    });
    return map;
  }, [upcomingSchedules]);

  // Unique trucks with schedules for filtering
  const scheduledTrucksList = useMemo(() => {
    const set = new Set<string>();
    upcomingSchedules.forEach(s => set.add(s.truckId));
    return Array.from(set).map(id => trucks[id]).filter(Boolean);
  }, [upcomingSchedules, trucks]);

  // Unique locations with schedules for filtering
  const scheduledLocationsList = useMemo(() => {
    const set = new Set<string>();
    upcomingSchedules.forEach(s => set.add(s.locationId));
    return Array.from(set).map(id => locations[id]).filter(Boolean);
  }, [upcomingSchedules, locations]);

  // Helper matching rule for active filters
  const isScheduleMatch = (s: Schedule) => {
    const matchesTruck = selectedTruckFilter === 'ALL' || s.truckId === selectedTruckFilter;
    const matchesLoc = selectedLocationFilter === 'ALL' || s.locationId === selectedLocationFilter;
    return matchesTruck && matchesLoc;
  };

  // Calendar matrix calculations
  const calendarDays = useMemo(() => {
    const firstDayOfMonth = new Date(year, month, 1).getDay(); // 0 = Sun, 1 = Mon ...
    const daysInMonth = new Date(year, month + 1, 0).getDate();
    const daysInPrevMonth = new Date(year, month, 0).getDate();

    const getLocationNames = (scheds: Schedule[]): string[] => {
      const names = scheds
        .map(s => locations[s.locationId]?.name || (s as any).locationName || '')
        .filter(Boolean);
      return Array.from(new Set(names));
    };

    const days: {
      dateStr: string;
      dayNum: number;
      isCurrentMonth: boolean;
      hasSchedules: boolean;
      scheduleCount: number;
      locationNames: string[];
    }[] = [];

    // Prev month padding
    for (let i = firstDayOfMonth - 1; i >= 0; i--) {
      const dayNum = daysInPrevMonth - i;
      const d = new Date(year, month - 1, dayNum);
      const dateStr = formatLocalYMD(d);
      const scheds = (schedulesByDate[dateStr] || []).filter(isScheduleMatch);
      days.push({
        dateStr,
        dayNum,
        isCurrentMonth: false,
        hasSchedules: scheds.length > 0,
        scheduleCount: scheds.length,
        locationNames: getLocationNames(scheds)
      });
    }

    // Current month days
    for (let d = 1; d <= daysInMonth; d++) {
      const monthPadded = String(month + 1).padStart(2, '0');
      const dayPadded = String(d).padStart(2, '0');
      const dateStr = `${year}-${monthPadded}-${dayPadded}`;
      const scheds = (schedulesByDate[dateStr] || []).filter(isScheduleMatch);
      days.push({
        dateStr,
        dayNum: d,
        isCurrentMonth: true,
        hasSchedules: scheds.length > 0,
        scheduleCount: scheds.length,
        locationNames: getLocationNames(scheds)
      });
    }

    // Next month padding to fill out 35 or 42 grid cells
    const remaining = (7 - (days.length % 7)) % 7;
    for (let i = 1; i <= remaining; i++) {
      const d = new Date(year, month + 1, i);
      const dateStr = formatLocalYMD(d);
      const scheds = (schedulesByDate[dateStr] || []).filter(isScheduleMatch);
      days.push({
        dateStr,
        dayNum: i,
        isCurrentMonth: false,
        hasSchedules: scheds.length > 0,
        scheduleCount: scheds.length,
        locationNames: getLocationNames(scheds)
      });
    }

    return days;
  }, [year, month, schedulesByDate, selectedTruckFilter, selectedLocationFilter, locations]);

  return (
    <div className="bg-white dark:bg-slate-900 rounded-3xl border border-slate-200 dark:border-slate-800 shadow-sm overflow-hidden transition-colors">
      {/* Calendar Header Box */}
      <div className="p-4 sm:p-5 bg-slate-900 text-white space-y-3">
        {/* Top Header & Collapse Row */}
        <div className="flex flex-col items-start justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="p-2.5 bg-amber-500/20 text-amber-400 rounded-2xl border border-amber-500/30 shrink-0">
              <CalendarIcon className="w-5 h-5" />
            </div>
            <div>
              <div className="flex flex-col items-start gap-1">
                <span className="text-[10px] bg-slate-800 text-amber-300 font-extrabold px-2 py-0.5 rounded-full border border-slate-700">
                  Monthly Schedule
                </span>
                <h2 className="text-lg sm:text-xl font-black tracking-tight text-white">{monthName}</h2>
              </div>
              <p className="text-xs text-slate-400 mt-0.5">
                Select any date to view scheduled food truck shifts and location map pins
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 w-full sm:w-auto">
            {onOpenPrintCalendar && (
              <button
                type="button"
                onClick={() => {
                  const activeLoc = selectedLocationFilter !== 'ALL' ? locations[selectedLocationFilter] : null;
                  onOpenPrintCalendar(activeLoc || null);
                }}
                className="px-3 py-1.5 rounded-xl font-black text-xs transition-all flex items-center justify-center gap-1.5 cursor-pointer bg-amber-500 hover:bg-amber-400 text-slate-950 shadow-xs shrink-0"
                title="Open printable Monthly & Weekly schedule calendar (Print, PDF, PNG, Email)"
              >
                <Printer className="w-3.5 h-3.5 text-slate-950" />
                <span>Print / Export Calendar</span>
              </button>
            )}

            {/* Collapse Button */}
            {onToggleCollapse && (
              <button
                type="button"
                onClick={onToggleCollapse}
                className={`px-3 py-1.5 rounded-xl font-extrabold text-xs transition-all flex items-center justify-center gap-1.5 cursor-pointer border shrink-0 ${
                  isCollapsed
                    ? 'bg-amber-500 text-slate-950 border-amber-600'
                    : 'bg-slate-800 text-slate-200 border-slate-700 hover:bg-slate-700'
                }`}
                title={isCollapsed ? 'Expand calendar' : 'Collapse calendar'}
              >
                {isCollapsed ? (
                  <>
                    <ChevronDown className="w-4 h-4 text-slate-950" />
                    <span>Expand</span>
                  </>
                ) : (
                  <>
                    <ChevronUp className="w-4 h-4 text-amber-400" />
                    <span>Collapse</span>
                  </>
                )}
              </button>
            )}
          </div>
        </div>

        {/* Dropdowns & Nav Controls */}
        {!isCollapsed && (
          <div className="pt-3 border-t border-slate-800 flex flex-wrap items-center justify-start gap-2">
            {/* Nav Controls */}
            <div className="flex items-center gap-1 bg-slate-800 p-1 rounded-xl border border-slate-700 shrink-0">
              <button
                type="button"
                onClick={prevMonth}
                className="px-2 py-1 hover:bg-slate-700 text-slate-200 hover:text-amber-400 rounded-lg transition-all cursor-pointer flex items-center gap-1 text-xs font-bold shrink-0"
                title="Previous Month"
              >
                <ChevronLeft className="w-3.5 h-3.5 text-amber-400" />
                <span>Prev</span>
              </button>

              <button
                type="button"
                onClick={goToToday}
                className="px-2 py-1 text-xs font-black bg-amber-500 text-slate-950 hover:bg-amber-400 rounded-lg transition-all cursor-pointer shadow-xs shrink-0"
                title="Jump to Today"
              >
                Today
              </button>

              <button
                type="button"
                onClick={nextMonth}
                className="px-2 py-1 hover:bg-slate-700 text-slate-200 hover:text-amber-400 rounded-lg transition-all cursor-pointer flex items-center gap-1 text-xs font-bold shrink-0"
                title="Next Month"
              >
                <span>Next</span>
                <ChevronRight className="w-3.5 h-3.5 text-amber-400" />
              </button>
            </div>

            {/* Location Filter Dropdown */}
            {scheduledLocationsList.length > 0 && (
              <select
                value={selectedLocationFilter}
                onChange={(e) => setSelectedLocationFilter(e.target.value)}
                className="bg-slate-800 text-white text-xs font-semibold px-2.5 py-1.5 rounded-xl border border-slate-700 focus:outline-none focus:ring-2 focus:ring-amber-400 cursor-pointer min-w-[130px] truncate shrink"
              >
                <option value="ALL">All Hub Locations ({scheduledLocationsList.length})</option>
                {scheduledLocationsList.map(loc => (
                  <option key={loc.id} value={loc.id}>📍 {loc.name}</option>
                ))}
              </select>
            )}

            {/* Truck Filter Dropdown */}
            {scheduledTrucksList.length > 0 && (
              <select
                value={selectedTruckFilter}
                onChange={(e) => setSelectedTruckFilter(e.target.value)}
                className="bg-slate-800 text-white text-xs font-semibold px-2.5 py-1.5 rounded-xl border border-slate-700 focus:outline-none focus:ring-2 focus:ring-amber-400 cursor-pointer min-w-[130px] truncate shrink"
              >
                <option value="ALL">All Food Trucks ({scheduledTrucksList.length})</option>
                {scheduledTrucksList.map(t => (
                  <option key={t.id} value={t.id}>🚚 {t.name}</option>
                ))}
              </select>
            )}
          </div>
        )}
      </div>

      {/* Main Calendar Body */}
      {!isCollapsed && (
        <div className="p-3 sm:p-5 space-y-4">
          
          {/* MOBILE TAPE / SCROLLABLE DATE RIBBON (Visible on Mobile Screens) */}
          <div className="sm:hidden space-y-2">
            <span className="text-[10px] font-black uppercase tracking-wider text-slate-400 dark:text-slate-500 block">
              Scroll & Select Operating Date
            </span>
            <div className="flex items-center gap-2 overflow-x-auto pb-2 no-scrollbar">
              {calendarDays.filter(d => d.isCurrentMonth).map((day) => {
                const isSelected = day.dateStr === selectedDateStr;
                const isToday = day.dateStr === todayStr;
                const dateObj = new Date(`${day.dateStr}T00:00:00`);
                const dayNameShort = dateObj.toLocaleDateString('en-US', { weekday: 'short' });

                return (
                  <button
                    key={`mob-${day.dateStr}`}
                    onClick={() => handleSelectDate(day.dateStr)}
                    className={`shrink-0 min-w-[68px] max-w-[84px] p-2 rounded-2xl border flex flex-col items-center justify-center transition-all cursor-pointer relative ${
                      isSelected
                        ? 'border-2 border-amber-500 bg-white dark:bg-slate-900 shadow-md ring-2 ring-amber-400/30'
                        : isToday
                        ? 'border-2 border-indigo-500 bg-white dark:bg-slate-900'
                        : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900'
                    }`}
                  >
                    {/* Colored Left Strip Indicator */}
                    {isSelected && (
                      <span className="absolute left-0 top-2 bottom-2 w-1 bg-amber-500 rounded-r-full" />
                    )}

                    <span className="text-[10px] font-extrabold uppercase text-slate-400 dark:text-slate-500">
                      {dayNameShort}
                    </span>
                    <span className={`text-base font-black ${
                      isToday ? 'text-indigo-600 dark:text-indigo-400' : isSelected ? 'text-amber-600 dark:text-amber-400' : 'text-slate-900 dark:text-white'
                    }`}>
                      {day.dayNum}
                    </span>

                    {/* Indicator Dot & Very Small Location Name */}
                    {day.hasSchedules && (
                      <div className="mt-1 flex flex-col items-center w-full overflow-hidden">
                        <div className="flex items-center gap-1">
                          <span className="h-2 w-2 rounded-full bg-amber-500 shrink-0" />
                          <span className="text-[9px] font-black text-amber-600 dark:text-amber-400">{day.scheduleCount}</span>
                        </div>
                        {day.locationNames[0] && (
                          <span className="text-[8px] leading-tight font-medium text-slate-500 dark:text-slate-400 truncate max-w-full mt-0.5">
                            {day.locationNames[0]}
                          </span>
                        )}
                      </div>
                    )}
                  </button>
                );
              })}
            </div>
          </div>

          {/* DESKTOP / TABLET CRISP 7-COLUMN GRID (Hidden on Mobile) */}
          <div className="hidden sm:block w-full">
            {/* Weekday Labels */}
            <div className="grid grid-cols-7 mb-2 text-center text-xs font-black uppercase tracking-wider text-slate-400 dark:text-slate-500 border-b border-slate-100 dark:border-slate-800/80 pb-2">
              <span>Sun</span>
              <span>Mon</span>
              <span>Tue</span>
              <span>Wed</span>
              <span>Thu</span>
              <span>Fri</span>
              <span>Sat</span>
            </div>

            {/* Days Grid - Clean, crisp white/dark cards with colored border indicators */}
            <div className="grid grid-cols-7 gap-1.5 sm:gap-2">
              {calendarDays.map((day) => {
                const isSelected = day.dateStr === selectedDateStr;
                const isToday = day.dateStr === todayStr;

                return (
                  <button
                    key={day.dateStr}
                    onClick={() => handleSelectDate(day.dateStr)}
                    className={`relative min-h-[82px] sm:min-h-[96px] p-2 rounded-2xl flex flex-col justify-between text-left transition-all cursor-pointer border bg-white dark:bg-slate-900 overflow-hidden ${
                      isSelected
                        ? 'border-2 border-amber-500 ring-2 ring-amber-400/20 shadow-sm border-l-4 border-l-amber-500'
                        : isToday
                        ? 'border-2 border-indigo-500/80 dark:border-indigo-500/80 border-l-4 border-l-indigo-500'
                        : day.isCurrentMonth
                        ? 'border-slate-200/90 dark:border-slate-800 hover:border-amber-400 dark:hover:border-amber-500'
                        : 'border-transparent opacity-35 hover:opacity-75'
                    }`}
                  >
                    {/* Top Row: Date Number & Indicator Dot */}
                    <div className="flex items-center justify-between w-full">
                      <span className={`text-xs sm:text-sm font-black ${
                        isToday 
                          ? 'w-6 h-6 rounded-full bg-indigo-600 text-white flex items-center justify-center -ml-0.5 text-xs' 
                          : isSelected 
                          ? 'text-amber-600 dark:text-amber-400 font-black' 
                          : 'text-slate-900 dark:text-slate-100'
                      }`}>
                        {day.dayNum}
                      </span>

                      {/* Colored Status Dot */}
                      {day.hasSchedules && (
                        <span className="w-2.5 h-2.5 rounded-full bg-amber-500 shadow-2xs shrink-0"></span>
                      )}
                    </div>

                    {/* Bottom Row: Crisp Schedule Count Indicator & Small Location Name */}
                    <div className="mt-1 w-full overflow-hidden">
                      {day.hasSchedules ? (
                        <div className="flex flex-col gap-0.5 w-full overflow-hidden">
                          <div className="flex items-center gap-1 text-[11px] font-black text-amber-600 dark:text-amber-400">
                            <TruckIcon className="w-3 h-3 text-amber-500 shrink-0" />
                            <span className="truncate">{day.scheduleCount} {day.scheduleCount === 1 ? 'truck' : 'trucks'}</span>
                          </div>
                          {day.locationNames.length > 0 && (
                            <div className="flex flex-col w-full overflow-hidden">
                              {day.locationNames.slice(0, 2).map((locName, idx) => (
                                <span
                                  key={idx}
                                  className="text-[9px] leading-tight font-semibold text-slate-500 dark:text-slate-400 truncate block"
                                  title={day.locationNames.join(', ')}
                                >
                                  {locName}
                                </span>
                              ))}
                              {day.locationNames.length > 2 && (
                                <span
                                  className="text-[8px] leading-none font-bold text-slate-400 dark:text-slate-500 truncate block"
                                  title={day.locationNames.join(', ')}
                                >
                                  +{day.locationNames.length - 2} more
                                </span>
                              )}
                            </div>
                          )}
                        </div>
                      ) : (
                        <span className="text-[10px] text-slate-300 dark:text-slate-600 block truncate">—</span>
                      )}
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* SELECTED DATE SHIFT ROSTER FEED (Crisp Clean Cards with Colored Left Border Accent Strips) */}
          <div className="pt-3 border-t border-slate-100 dark:border-slate-800 space-y-3">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <div className="w-2.5 h-2.5 rounded-full bg-amber-500" />
                <h3 className="text-sm font-black text-slate-900 dark:text-white uppercase tracking-wider">
                  Shifts for {new Date(`${selectedDateStr}T00:00:00`).toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric', year: 'numeric' })}
                </h3>
              </div>
              <span className="text-xs font-bold text-slate-500 dark:text-slate-400 tabular-nums">
                {(schedulesByDate[selectedDateStr] || []).filter(isScheduleMatch).length} Food Trucks Scheduled
              </span>
            </div>

            {/* List of Shifts on Selected Date */}
            {((schedulesByDate[selectedDateStr] || []).filter(isScheduleMatch)).length === 0 ? (
              <div className="p-6 text-center bg-slate-50 dark:bg-slate-900/50 rounded-2xl border border-dashed border-slate-200 dark:border-slate-800">
                <p className="text-xs font-bold text-slate-500 dark:text-slate-400">
                  No food truck shifts scheduled for this date. Select another date or filter above.
                </p>
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {((schedulesByDate[selectedDateStr] || []).filter(isScheduleMatch)).map(s => {
                  const trk = trucks[s.truckId];
                  const loc = locations[s.locationId];
                  const isPending = s.status === 'pending_approval' || s.status === 'pending';
                  const isRejected = s.status === 'rejected';

                  return (
                    <div
                      key={s.id}
                      onClick={() => onSelectShift && onSelectShift(s, trk || null, loc || null)}
                      className={`p-4 rounded-2xl bg-white dark:bg-slate-900 border transition-all cursor-pointer flex flex-col justify-between gap-2 shadow-2xs hover:border-amber-400 dark:hover:border-amber-500 ${
                        isPending
                          ? 'border-l-4 border-l-amber-500 border-slate-200 dark:border-slate-800'
                          : isRejected
                          ? 'border-l-4 border-l-rose-500 border-slate-200 dark:border-slate-800'
                          : 'border-l-4 border-l-emerald-500 border-slate-200 dark:border-slate-800'
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="flex items-center gap-3">
                          <img
                            src={trk ? getTruckLogoImage(trk) : 'https://images.unsplash.com/photo-1565123409695-7b5ef3593f88?auto=format&fit=crop&w=120&q=80'}
                            alt={trk?.name || 'Truck'}
                            className="w-10 h-10 rounded-xl object-cover border border-slate-200 dark:border-slate-700"
                          />
                          <div>
                            <h4 className="text-sm font-black text-slate-900 dark:text-white leading-snug">
                              {trk?.name || 'Food Truck'}
                            </h4>
                            <span className="text-xs text-slate-500 dark:text-slate-400 block font-medium">
                              {trk?.cuisine || 'Mobile Food Vendor'}
                            </span>
                          </div>
                        </div>

                        {/* Status Badge */}
                        <span className={`text-[10px] font-extrabold px-2.5 py-1 rounded-full border ${
                          isPending
                            ? 'text-amber-600 dark:text-amber-400 border-amber-300 dark:border-amber-700/60'
                            : isRejected
                            ? 'text-rose-600 dark:text-rose-400 border-rose-300 dark:border-rose-700/60'
                            : 'text-emerald-600 dark:text-emerald-400 border-emerald-300 dark:border-emerald-700/60'
                        }`}>
                          {isPending ? '⏳ Pending' : isRejected ? 'Declined' : 'Confirmed'}
                        </span>
                      </div>

                      <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-100 dark:border-slate-800/80 text-xs">
                        <div className="flex items-center gap-1.5 font-bold text-slate-800 dark:text-slate-200">
                          <MapPin className="w-3.5 h-3.5 text-indigo-500 shrink-0" />
                          <span className="truncate">{loc?.name || 'Bellevue Hub'}</span>
                        </div>

                        <div className="flex items-center gap-1.5 font-bold text-amber-600 dark:text-amber-400">
                          <Clock className="w-3.5 h-3.5 shrink-0" />
                          <span>{s.startTime || '11:00'} – {s.endTime || '14:30'}</span>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

        </div>
      )}
    </div>
  );
}
