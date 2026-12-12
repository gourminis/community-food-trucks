import React, { useState, useMemo } from 'react';
import { 
  Calendar as CalendarIcon, Clock, ChevronLeft, ChevronRight, 
  MapPin, Truck as TruckIcon, DollarSign, Filter, Sparkles, 
  Layers, Info, CheckCircle2, AlertCircle, X, ArrowUpRight
} from 'lucide-react';
import { LiveShiftRecord } from '../../services/analyticsAggregationService';

interface ShiftCalendarHeatmapWidgetProps {
  shifts: LiveShiftRecord[];
  className?: string;
  onSelectDate?: (dateStr: string) => void;
}

const TIME_BLOCKS = [
  { key: 'morning', label: 'Morning (7am–10am)', hours: [7, 8, 9, 10], sampleTime: '8:30 AM' },
  { key: 'lunch', label: 'Lunch (11am–2pm)', hours: [11, 12, 13, 14], sampleTime: '12:00 PM' },
  { key: 'afternoon', label: 'Afternoon (2pm–5pm)', hours: [14, 15, 16, 17], sampleTime: '3:30 PM' },
  { key: 'dinner', label: 'Dinner (5pm–8pm)', hours: [17, 18, 19, 20], sampleTime: '6:30 PM' },
  { key: 'late_night', label: 'Late Night (8pm–11pm)', hours: [20, 21, 22, 23], sampleTime: '9:30 PM' }
];

const DAYS_OF_WEEK = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

export function ShiftCalendarHeatmapWidget({ shifts = [], className = '', onSelectDate }: ShiftCalendarHeatmapWidgetProps) {
  // Navigation state for month view
  const [currentDate, setCurrentDate] = useState(() => new Date());
  const [viewType, setViewType] = useState<'month_calendar' | 'time_matrix'>('month_calendar');
  const [selectedDayDetails, setSelectedDayDetails] = useState<string | null>(null);
  const [locationFilter, setLocationFilter] = useState<string>('All');
  const [statusFilter, setStatusFilter] = useState<string>('All');

  // Month navigation helpers
  const currentYear = currentDate.getFullYear();
  const currentMonth = currentDate.getMonth(); // 0-indexed

  const monthName = currentDate.toLocaleDateString('en-US', { month: 'long', year: 'numeric' });

  const handlePrevMonth = () => {
    setCurrentDate(new Date(currentYear, currentMonth - 1, 1));
  };

  const handleNextMonth = () => {
    setCurrentDate(new Date(currentYear, currentMonth + 1, 1));
  };

  const handleToday = () => {
    setCurrentDate(new Date());
  };

  // Extract unique locations for filtering
  const uniqueLocations = useMemo(() => {
    const set = new Set<string>();
    shifts.forEach(s => {
      if (s.locationName) set.add(s.locationName);
    });
    return Array.from(set).sort();
  }, [shifts]);

  // Filtered shifts based on location and status
  const filteredShifts = useMemo(() => {
    return shifts.filter(s => {
      const matchLoc = locationFilter === 'All' || s.locationName === locationFilter;
      const matchStatus = statusFilter === 'All' || s.status?.toLowerCase() === statusFilter.toLowerCase();
      return matchLoc && matchStatus;
    });
  }, [shifts, locationFilter, statusFilter]);

  // Aggregate shifts by Date (YYYY-MM-DD)
  const shiftDensityByDate = useMemo(() => {
    const map = new Map<string, { count: number; shifts: LiveShiftRecord[]; totalFee: number; locations: Set<string> }>();

    filteredShifts.forEach(s => {
      if (!s.date) return;
      // Normalize date to YYYY-MM-DD
      const dateStr = s.date.substring(0, 10);
      const existing = map.get(dateStr) || { count: 0, shifts: [], totalFee: 0, locations: new Set<string>() };
      existing.count += 1;
      existing.shifts.push(s);
      existing.totalFee += Number(s.fee || 0);
      if (s.locationName) existing.locations.add(s.locationName);
      map.set(dateStr, existing);
    });

    return map;
  }, [filteredShifts]);

  // Aggregate Day-of-Week x Time Block Matrix
  const matrixData = useMemo(() => {
    // Array of 7 days, each having counts for the 5 time blocks
    const matrix: Record<string, Record<string, { count: number; shifts: LiveShiftRecord[] }>> = {};

    DAYS_OF_WEEK.forEach(day => {
      matrix[day] = {};
      TIME_BLOCKS.forEach(block => {
        matrix[day][block.key] = { count: 0, shifts: [] };
      });
    });

    filteredShifts.forEach(s => {
      if (!s.date) return;
      const d = new Date(s.date + 'T00:00:00');
      if (isNaN(d.getTime())) return;
      const dayName = DAYS_OF_WEEK[d.getDay()];

      // Determine time block
      const slot = (s.timeSlot || '').toLowerCase();
      const start = (s.startTime || '').toLowerCase();

      let matchedBlockKey = 'lunch'; // default
      if (slot.includes('morn') || start.includes('7:') || start.includes('8:') || start.includes('9:') || start.includes('10:')) {
        matchedBlockKey = 'morning';
      } else if (slot.includes('lunch') || start.includes('11:') || start.includes('12:') || start.includes('1:') || start.includes('13:')) {
        matchedBlockKey = 'lunch';
      } else if (slot.includes('afternoon') || start.includes('2:') || start.includes('3:') || start.includes('4:') || start.includes('14:') || start.includes('15:')) {
        matchedBlockKey = 'afternoon';
      } else if (slot.includes('dinner') || slot.includes('eve') || start.includes('5:') || start.includes('6:') || start.includes('7:') || start.includes('17:') || start.includes('18:')) {
        matchedBlockKey = 'dinner';
      } else if (slot.includes('night') || slot.includes('late') || start.includes('8:') || start.includes('9:') || start.includes('10:') || start.includes('20:') || start.includes('21:')) {
        matchedBlockKey = 'late_night';
      }

      if (matrix[dayName] && matrix[dayName][matchedBlockKey]) {
        matrix[dayName][matchedBlockKey].count += 1;
        matrix[dayName][matchedBlockKey].shifts.push(s);
      }
    });

    return matrix;
  }, [filteredShifts]);

  // Overall Peak Insights
  const peakInsights = useMemo(() => {
    const dayCounts: Record<string, number> = { Sun: 0, Mon: 0, Tue: 0, Wed: 0, Thu: 0, Fri: 0, Sat: 0 };
    const slotCounts: Record<string, number> = { morning: 0, lunch: 0, afternoon: 0, dinner: 0, late_night: 0 };
    const locCounts: Record<string, number> = {};

    filteredShifts.forEach(s => {
      if (s.date) {
        const d = new Date(s.date + 'T00:00:00');
        if (!isNaN(d.getTime())) {
          dayCounts[DAYS_OF_WEEK[d.getDay()]]++;
        }
      }

      const slot = (s.timeSlot || '').toLowerCase();
      if (slot.includes('morn')) slotCounts.morning++;
      else if (slot.includes('dinner')) slotCounts.dinner++;
      else if (slot.includes('afternoon')) slotCounts.afternoon++;
      else if (slot.includes('night')) slotCounts.late_night++;
      else slotCounts.lunch++;

      if (s.locationName) {
        locCounts[s.locationName] = (locCounts[s.locationName] || 0) + 1;
      }
    });

    let topDay = 'Friday';
    let maxDayCount = -1;
    Object.entries(dayCounts).forEach(([d, c]) => {
      if (c > maxDayCount) {
        maxDayCount = c;
        topDay = d;
      }
    });

    let topSlot = 'Lunch (11am–2pm)';
    let maxSlotCount = -1;
    Object.entries(slotCounts).forEach(([k, c]) => {
      if (c > maxSlotCount) {
        maxSlotCount = c;
        const b = TIME_BLOCKS.find(tb => tb.key === k);
        if (b) topSlot = b.label;
      }
    });

    let topLocation = 'Bellevue Hub';
    let maxLocCount = -1;
    Object.entries(locCounts).forEach(([loc, c]) => {
      if (c > maxLocCount) {
        maxLocCount = c;
        topLocation = loc;
      }
    });

    const total = filteredShifts.length;
    const topDayPct = total > 0 ? Math.round((maxDayCount / total) * 100) : 0;
    const topSlotPct = total > 0 ? Math.round((maxSlotCount / total) * 100) : 0;

    return {
      topDay,
      topDayPct,
      topSlot,
      topSlotPct,
      topLocation,
      totalShifts: total
    };
  }, [filteredShifts]);

  // Calendar Day Generation for Current Month
  const calendarDays = useMemo(() => {
    const firstDayOfMonth = new Date(currentYear, currentMonth, 1);
    const lastDayOfMonth = new Date(currentYear, currentMonth + 1, 0);

    const daysInMonth = lastDayOfMonth.getDate();
    const startingDayOfWeek = firstDayOfMonth.getDay(); // 0 for Sunday

    const days = [];

    // Padding for previous month days
    const prevMonthLastDay = new Date(currentYear, currentMonth, 0).getDate();
    for (let i = startingDayOfWeek - 1; i >= 0; i--) {
      const pDay = prevMonthLastDay - i;
      const pMonth = currentMonth === 0 ? 11 : currentMonth - 1;
      const pYear = currentMonth === 0 ? currentYear - 1 : currentYear;
      const dateStr = `${pYear}-${String(pMonth + 1).padStart(2, '0')}-${String(pDay).padStart(2, '0')}`;
      days.push({
        dayNumber: pDay,
        dateStr,
        isCurrentMonth: false,
        isToday: false,
        data: shiftDensityByDate.get(dateStr)
      });
    }

    // Current month days
    const todayStr = new Date().toISOString().split('T')[0];
    for (let d = 1; d <= daysInMonth; d++) {
      const dateStr = `${currentYear}-${String(currentMonth + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
      days.push({
        dayNumber: d,
        dateStr,
        isCurrentMonth: true,
        isToday: dateStr === todayStr,
        data: shiftDensityByDate.get(dateStr)
      });
    }

    // Padding for next month days to complete 35 or 42 grid cells
    const remainingCells = (7 - (days.length % 7)) % 7;
    for (let n = 1; n <= remainingCells; n++) {
      const nMonth = currentMonth === 11 ? 0 : currentMonth + 1;
      const nYear = currentMonth === 11 ? currentYear + 1 : currentYear;
      const dateStr = `${nYear}-${String(nMonth + 1).padStart(2, '0')}-${String(n).padStart(2, '0')}`;
      days.push({
        dayNumber: n,
        dateStr,
        isCurrentMonth: false,
        isToday: false,
        data: shiftDensityByDate.get(dateStr)
      });
    }

    return days;
  }, [currentYear, currentMonth, shiftDensityByDate]);

  // Helper for Density Color (Tailwind classes)
  const getDensityClass = (count: number = 0, isCurrentMonth = true) => {
    if (!isCurrentMonth) {
      return count > 0 
        ? 'bg-emerald-50 text-slate-400 border-dashed border-emerald-200' 
        : 'bg-slate-50/50 text-slate-300 border-transparent';
    }

    if (count === 0) {
      return 'bg-white text-slate-700 hover:bg-slate-50 border-slate-200/80';
    }
    if (count === 1) {
      return 'bg-emerald-50 text-emerald-900 border-emerald-200 hover:bg-emerald-100 font-semibold';
    }
    if (count === 2 || count === 3) {
      return 'bg-emerald-100 text-emerald-950 border-emerald-300 hover:bg-emerald-200 font-bold';
    }
    if (count === 4 || count === 5) {
      return 'bg-emerald-500 text-white border-emerald-600 hover:bg-emerald-600 font-extrabold shadow-xs';
    }
    // 6+ High Peak
    return 'bg-indigo-600 text-white border-indigo-700 hover:bg-indigo-700 font-extrabold shadow-xs';
  };

  const getMatrixIntensityClass = (count: number) => {
    if (count === 0) return 'bg-slate-50 text-slate-400 border-slate-100';
    if (count === 1) return 'bg-emerald-100 text-emerald-900 border-emerald-200 font-bold';
    if (count === 2 || count === 3) return 'bg-emerald-300 text-emerald-950 border-emerald-400 font-bold';
    if (count === 4 || count === 5) return 'bg-emerald-500 text-white border-emerald-600 font-extrabold';
    return 'bg-indigo-600 text-white border-indigo-700 font-extrabold';
  };

  const selectedDayInfo = selectedDayDetails ? shiftDensityByDate.get(selectedDayDetails) : null;

  return (
    <div className={`bg-white border border-slate-200/90 rounded-2xl shadow-xs overflow-hidden ${className}`}>
      
      {/* Header Bar */}
      <div className="p-5 border-b border-slate-100 flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2 mb-1">
            <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-bold uppercase tracking-wider bg-emerald-100 text-emerald-800">
              <CalendarIcon className="w-3.5 h-3.5 text-emerald-600" />
              Shift Traffic Heatmap
            </span>
            <span className="text-xs text-slate-500 font-mono">
              {peakInsights.totalShifts} Total Bookings
            </span>
          </div>
          <h2 className="text-lg font-extrabold text-slate-900 tracking-tight">
            Peak Shift Occupancy & High-Traffic Calendar
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Visualize shift spot density, peak lunch/dinner rushes, and location occupancy patterns across Washington venues.
          </p>
        </div>

        {/* View Switcher & Filters */}
        <div className="flex flex-wrap items-center gap-2.5">
          {/* View Toggle */}
          <div className="inline-flex rounded-xl bg-slate-100 p-1 border border-slate-200 text-xs font-bold">
            <button
              onClick={() => setViewType('month_calendar')}
              className={`px-3 py-1.5 rounded-lg transition-all cursor-pointer flex items-center gap-1.5 ${
                viewType === 'month_calendar'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <CalendarIcon className="w-3.5 h-3.5" />
              <span>Month Calendar</span>
            </button>
            <button
              onClick={() => setViewType('time_matrix')}
              className={`px-3 py-1.5 rounded-lg transition-all cursor-pointer flex items-center gap-1.5 ${
                viewType === 'time_matrix'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <Clock className="w-3.5 h-3.5" />
              <span>Time x Day Matrix</span>
            </button>
          </div>

          {/* Location Filter */}
          {uniqueLocations.length > 0 && (
            <select
              value={locationFilter}
              onChange={(e) => setLocationFilter(e.target.value)}
              className="text-xs font-semibold bg-slate-50 border border-slate-200 rounded-xl px-2.5 py-1.5 text-slate-700 focus:outline-none focus:ring-2 focus:ring-emerald-500"
            >
              <option value="All">All Locations ({uniqueLocations.length})</option>
              {uniqueLocations.map(loc => (
                <option key={loc} value={loc}>{loc}</option>
              ))}
            </select>
          )}

          {/* Status Filter */}
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="text-xs font-semibold bg-slate-50 border border-slate-200 rounded-xl px-2.5 py-1.5 text-slate-700 focus:outline-none focus:ring-2 focus:ring-emerald-500"
          >
            <option value="All">All Statuses</option>
            <option value="confirmed">Confirmed Only</option>
            <option value="pending">Pending Only</option>
            <option value="completed">Completed Only</option>
          </select>
        </div>
      </div>

      {/* Peak Insights Banner */}
      <div className="bg-slate-50/80 border-b border-slate-100 px-5 py-3 grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
        <div className="flex items-center gap-2">
          <div className="w-7 h-7 rounded-lg bg-emerald-100 text-emerald-800 flex items-center justify-center shrink-0">
            <CalendarIcon className="w-3.5 h-3.5" />
          </div>
          <div>
            <span className="text-slate-400 block text-[10px] font-medium uppercase">Peak Shift Day</span>
            <span className="font-bold text-slate-900">{peakInsights.topDay} ({peakInsights.topDayPct}%)</span>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <div className="w-7 h-7 rounded-lg bg-sky-100 text-sky-800 flex items-center justify-center shrink-0">
            <Clock className="w-3.5 h-3.5" />
          </div>
          <div>
            <span className="text-slate-400 block text-[10px] font-medium uppercase">Busiest Time Slot</span>
            <span className="font-bold text-slate-900">{peakInsights.topSlot}</span>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <div className="w-7 h-7 rounded-lg bg-purple-100 text-purple-800 flex items-center justify-center shrink-0">
            <MapPin className="w-3.5 h-3.5" />
          </div>
          <div>
            <span className="text-slate-400 block text-[10px] font-medium uppercase">Top Venue Hub</span>
            <span className="font-bold text-slate-900 truncate max-w-[120px]">{peakInsights.topLocation}</span>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <div className="w-7 h-7 rounded-lg bg-amber-100 text-amber-800 flex items-center justify-center shrink-0">
            <Sparkles className="w-3.5 h-3.5" />
          </div>
          <div>
            <span className="text-slate-400 block text-[10px] font-medium uppercase">Traffic Index</span>
            <span className="font-bold text-slate-900">
              {peakInsights.totalShifts > 10 ? 'High Demand' : peakInsights.totalShifts > 0 ? 'Active' : 'Awaiting Shifts'}
            </span>
          </div>
        </div>
      </div>

      {/* VIEW 1: MONTH CALENDAR HEATMAP */}
      {viewType === 'month_calendar' && (
        <div className="p-5 space-y-4">
          {/* Month Nav Controls */}
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <h3 className="text-base font-bold text-slate-900 font-mono">
                {monthName}
              </h3>
              <button
                onClick={handleToday}
                className="px-2.5 py-1 text-[11px] font-bold text-slate-600 hover:text-slate-900 bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors cursor-pointer"
              >
                Today
              </button>
            </div>

            <div className="flex items-center gap-1">
              <button
                onClick={handlePrevMonth}
                aria-label="Previous Month"
                className="p-1.5 text-slate-600 hover:text-slate-900 hover:bg-slate-100 rounded-lg transition-colors cursor-pointer"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>
              <button
                onClick={handleNextMonth}
                aria-label="Next Month"
                className="p-1.5 text-slate-600 hover:text-slate-900 hover:bg-slate-100 rounded-lg transition-colors cursor-pointer"
              >
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>
          </div>

          {/* Calendar Grid Header (Days of week) */}
          <div className="grid grid-cols-7 gap-1.5 text-center text-xs font-bold text-slate-500 pb-1">
            {DAYS_OF_WEEK.map(d => (
              <div key={d} className="py-1 uppercase tracking-wider text-[11px]">
                {d}
              </div>
            ))}
          </div>

          {/* Calendar Grid Cells */}
          <div className="grid grid-cols-7 gap-1.5">
            {calendarDays.map((cell, idx) => {
              const count = cell.data?.count || 0;
              const isSelected = selectedDayDetails === cell.dateStr;
              const densityClasses = getDensityClass(count, cell.isCurrentMonth);

              return (
                <button
                  key={`${cell.dateStr}-${idx}`}
                  onClick={() => {
                    setSelectedDayDetails(cell.dateStr);
                    if (onSelectDate) onSelectDate(cell.dateStr);
                  }}
                  className={`min-h-[72px] sm:min-h-[84px] p-2 rounded-xl border text-left flex flex-col justify-between transition-all cursor-pointer relative group ${densityClasses} ${
                    isSelected ? 'ring-2 ring-indigo-600 ring-offset-1' : ''
                  }`}
                >
                  <div className="flex items-center justify-between w-full">
                    <span className={`text-xs font-mono font-bold ${cell.isToday ? 'bg-indigo-600 text-white w-5 h-5 rounded-full flex items-center justify-center -ml-1 -mt-1' : ''}`}>
                      {cell.dayNumber}
                    </span>

                    {count > 0 && (
                      <span className={`text-[10px] px-1.5 py-0.2 rounded-full font-bold font-mono ${
                        count >= 4 ? 'bg-white/20 text-white' : 'bg-emerald-200/80 text-emerald-900'
                      }`}>
                        {count} {count === 1 ? 'shift' : 'shifts'}
                      </span>
                    )}
                  </div>

                  {/* Locations / Status mini tags */}
                  {count > 0 && (
                    <div className="mt-1 space-y-0.5">
                      <div className="text-[10px] truncate max-w-full font-medium opacity-90">
                        {Array.from(cell.data?.locations || [])[0] || 'Venue Spot'}
                      </div>
                      {cell.data && cell.data.totalFee > 0 && (
                        <div className="text-[9px] font-mono opacity-80">
                          ${cell.data.totalFee.toFixed(0)} spot fees
                        </div>
                      )}
                    </div>
                  )}

                  {count === 0 && cell.isCurrentMonth && (
                    <span className="text-[10px] text-slate-300 font-medium self-end">
                      Free
                    </span>
                  )}
                </button>
              );
            })}
          </div>

          {/* Heatmap Legend */}
          <div className="flex flex-wrap items-center justify-between gap-3 pt-2 text-xs border-t border-slate-100">
            <span className="text-slate-500 font-medium">Shift Density Legend:</span>
            <div className="flex items-center gap-2 font-medium text-[11px] text-slate-600">
              <div className="flex items-center gap-1">
                <span className="w-3.5 h-3.5 rounded bg-white border border-slate-200 inline-block" />
                <span>0 Free</span>
              </div>
              <div className="flex items-center gap-1">
                <span className="w-3.5 h-3.5 rounded bg-emerald-100 border border-emerald-300 inline-block" />
                <span>1–3 Light</span>
              </div>
              <div className="flex items-center gap-1">
                <span className="w-3.5 h-3.5 rounded bg-emerald-500 border border-emerald-600 inline-block" />
                <span>4–5 Active</span>
              </div>
              <div className="flex items-center gap-1">
                <span className="w-3.5 h-3.5 rounded bg-indigo-600 border border-indigo-700 inline-block" />
                <span>6+ Peak Traffic</span>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* VIEW 2: TIME OF DAY X DAY OF WEEK MATRIX */}
      {viewType === 'time_matrix' && (
        <div className="p-5 space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-bold text-slate-900">
              Weekly Time Slot Concentration Matrix
            </h3>
            <span className="text-xs text-slate-500">Peak operational booking slots</span>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-slate-600 font-semibold uppercase tracking-wider">
                  <th className="py-3 px-3 w-32">Operating Slot</th>
                  {DAYS_OF_WEEK.map(d => (
                    <th key={d} className="py-3 px-2 text-center font-bold">{d}</th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 bg-white font-medium">
                {TIME_BLOCKS.map(block => (
                  <tr key={block.key} className="hover:bg-slate-50/50 transition-colors">
                    <td className="py-3 px-3 font-bold text-slate-900">
                      <div>{block.label}</div>
                      <span className="text-[10px] text-slate-400 font-normal">e.g. {block.sampleTime}</span>
                    </td>

                    {DAYS_OF_WEEK.map(day => {
                      const count = matrixData[day]?.[block.key]?.count || 0;
                      const intensityClass = getMatrixIntensityClass(count);

                      return (
                        <td key={`${day}-${block.key}`} className="p-1.5 text-center">
                          <div className={`p-2.5 rounded-xl border text-center transition-all ${intensityClass}`}>
                            <div className="font-mono text-sm font-extrabold">{count}</div>
                            <span className="text-[9px] uppercase tracking-wider block opacity-80">
                              {count === 0 ? 'Quiet' : count === 1 ? '1 Truck' : `${count} Trucks`}
                            </span>
                          </div>
                        </td>
                      );
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <p className="text-xs text-slate-500 leading-relaxed pt-1">
            💡 <strong>Operational Takeaway:</strong> Tech campus locations across Redmond, Bellevue, and Downtown Seattle experience the highest concentration of food truck bookings during weekday <strong>Lunch (11:00 AM – 2:00 PM)</strong>, while community event spots peak on Friday and Saturday <strong>Dinner (5:00 PM – 8:00 PM)</strong>.
          </p>
        </div>
      )}

      {/* SELECTED DAY DETAILS DRAWER / MODAL */}
      {selectedDayDetails && (
        <div className="border-t border-slate-200 bg-slate-50/90 p-5 space-y-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <CalendarIcon className="w-4 h-4 text-indigo-600" />
              <h3 className="text-sm font-extrabold text-slate-900">
                Shift Schedule Details for {new Date(selectedDayDetails + 'T00:00:00').toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' })}
              </h3>
              <span className="px-2 py-0.5 rounded-full text-xs font-bold bg-indigo-100 text-indigo-800">
                {selectedDayInfo?.count || 0} {(selectedDayInfo?.count || 0) === 1 ? 'Shift' : 'Shifts'}
              </span>
            </div>

            <button
              onClick={() => setSelectedDayDetails(null)}
              className="p-1.5 text-slate-400 hover:text-slate-700 hover:bg-slate-200 rounded-lg transition-colors cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          {!selectedDayInfo || selectedDayInfo.shifts.length === 0 ? (
            <div className="p-6 bg-white border border-slate-200 rounded-xl text-center space-y-2">
              <p className="text-xs text-slate-500 font-medium">
                No food truck shifts scheduled on this date.
              </p>
              <span className="text-[11px] text-indigo-600 font-semibold">
                Spot capacity available for vendor reservation.
              </span>
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
              {selectedDayInfo.shifts.map((s) => (
                <div key={s.id} className="p-3.5 bg-white border border-slate-200 rounded-xl shadow-xs space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="font-bold text-slate-900 text-xs flex items-center gap-1.5">
                      <TruckIcon className="w-3.5 h-3.5 text-indigo-600" />
                      {s.truckName || 'Assigned Food Truck'}
                    </span>
                    <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider ${
                      s.status?.toLowerCase() === 'confirmed' ? 'bg-emerald-100 text-emerald-800' : 'bg-amber-100 text-amber-800'
                    }`}>
                      {s.status || 'Confirmed'}
                    </span>
                  </div>

                  <div className="text-xs text-slate-600 space-y-1">
                    <div className="flex items-center gap-1.5 text-slate-700 font-medium">
                      <MapPin className="w-3 h-3 text-slate-400 shrink-0" />
                      <span className="truncate">{s.locationName || 'Venue Hub'}</span>
                    </div>
                    <div className="flex items-center gap-1.5 text-slate-500 text-[11px]">
                      <Clock className="w-3 h-3 text-slate-400 shrink-0" />
                      <span>{s.timeSlot || 'Lunch'} ({s.startTime} – {s.endTime})</span>
                    </div>
                    {s.fee !== undefined && s.fee > 0 && (
                      <div className="flex items-center gap-1.5 text-emerald-700 font-mono text-[11px] font-bold pt-1 border-t border-slate-100">
                        <DollarSign className="w-3 h-3" />
                        <span>${s.fee.toFixed(2)} Spot Fee</span>
                      </div>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
