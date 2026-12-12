import React, { useState, useMemo } from 'react';
import { 
  ChevronLeft, 
  ChevronRight, 
  Calendar as CalendarIcon, 
  Clock, 
  MapPin, 
  AlertTriangle, 
  Plus, 
  CheckCircle, 
  Clock3, 
  CheckCircle2, 
  XCircle,
  Truck as TruckIcon
} from 'lucide-react';
import { Schedule, Location, Truck } from '../../types';
import { ScheduleConflict } from '../../utils/scheduleConflictChecker';

interface TruckScheduleCalendarViewProps {
  schedules: Schedule[];
  locations: Location[];
  truck?: Truck | null;
  onSelectBooking: (booking: Schedule) => void;
  onAddBookingAtDate?: (dateStr: string) => void;
  scheduleConflicts?: ScheduleConflict[];
}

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

export function TruckScheduleCalendarView({
  schedules,
  locations,
  truck,
  onSelectBooking,
  onAddBookingAtDate,
  scheduleConflicts = []
}: TruckScheduleCalendarViewProps) {
  // Current viewed month and year
  const [currentDate, setCurrentDate] = useState<Date>(() => {
    // If schedules exist, default to the date of the next or first upcoming schedule
    const todayIso = new Date().toISOString().split('T')[0];
    const upcoming = schedules
      .filter(s => (s.date || '') >= todayIso)
      .sort((a, b) => (a.date || '').localeCompare(b.date || ''))[0];
    if (upcoming?.date) {
      const parts = upcoming.date.split('-');
      if (parts.length === 3) {
        return new Date(parseInt(parts[0], 10), parseInt(parts[1], 10) - 1, 1);
      }
    }
    return new Date();
  });

  const year = currentDate.getFullYear();
  const month = currentDate.getMonth();
  const [hoveredBookingId, setHoveredBookingId] = useState<string | null>(null);
  const hoverCloseTimeoutRef = React.useRef<ReturnType<typeof setTimeout> | null>(null);

  const handleBookingMouseEnter = (bookingId: string) => {
    if (hoverCloseTimeoutRef.current) {
      clearTimeout(hoverCloseTimeoutRef.current);
      hoverCloseTimeoutRef.current = null;
    }
    setHoveredBookingId(bookingId);
  };

  const handleBookingMouseLeave = () => {
    if (hoverCloseTimeoutRef.current) {
      clearTimeout(hoverCloseTimeoutRef.current);
    }
    hoverCloseTimeoutRef.current = setTimeout(() => {
      setHoveredBookingId(null);
    }, 140);
  };

  const handlePrevMonth = () => {
    setCurrentDate(new Date(year, month - 1, 1));
  };

  const handleNextMonth = () => {
    setCurrentDate(new Date(year, month + 1, 1));
  };

  const handleToday = () => {
    setCurrentDate(new Date());
  };

  // Generate calendar days for the current month
  const calendarDays = useMemo(() => {
    const firstDayOfMonth = new Date(year, month, 1).getDay(); // 0 = Sunday
    const daysInMonth = new Date(year, month + 1, 0).getDate();
    const daysInPrevMonth = new Date(year, month, 0).getDate();

    const days = [];

    // Preceding days from previous month
    for (let i = firstDayOfMonth - 1; i >= 0; i--) {
      const dayNum = daysInPrevMonth - i;
      const prevDate = new Date(year, month - 1, dayNum);
      const iso = `${prevDate.getFullYear()}-${String(prevDate.getMonth() + 1).padStart(2, '0')}-${String(dayNum).padStart(2, '0')}`;
      days.push({
        dateObj: prevDate,
        dayNumber: dayNum,
        isoDate: iso,
        isCurrentMonth: false,
        isToday: false
      });
    }

    const todayIso = new Date().toISOString().split('T')[0];

    // Current month days
    for (let i = 1; i <= daysInMonth; i++) {
      const dateObj = new Date(year, month, i);
      const iso = `${year}-${String(month + 1).padStart(2, '0')}-${String(i).padStart(2, '0')}`;
      days.push({
        dateObj,
        dayNumber: i,
        isoDate: iso,
        isCurrentMonth: true,
        isToday: iso === todayIso
      });
    }

    // Trailing days from next month to fill grid (up to multiple of 7)
    const remainingDays = 7 - (days.length % 7);
    if (remainingDays < 7) {
      for (let i = 1; i <= remainingDays; i++) {
        const nextDate = new Date(year, month + 1, i);
        const iso = `${nextDate.getFullYear()}-${String(nextDate.getMonth() + 1).padStart(2, '0')}-${String(i).padStart(2, '0')}`;
        days.push({
          dateObj: nextDate,
          dayNumber: i,
          isoDate: iso,
          isCurrentMonth: false,
          isToday: false
        });
      }
    }

    return days;
  }, [year, month]);

  // Map schedules by isoDate for fast lookup (Deduplicated by ID)
  const schedulesByDate = useMemo(() => {
    const map = new Map<string, Schedule[]>();
    const seenIds = new Set<string>();
    schedules.forEach(s => {
      if (!s.date || !s.id) return;
      if (seenIds.has(s.id)) return;
      seenIds.add(s.id);
      const cleanDate = s.date.split('T')[0];
      const list = map.get(cleanDate) || [];
      list.push(s);
      map.set(cleanDate, list);
    });
    // Sort items in each day by startTime
    map.forEach(list => {
      list.sort((a, b) => (a.startTime || '').localeCompare(b.startTime || ''));
    });
    return map;
  }, [schedules]);

  // Conflict set for fast lookup
  const conflictScheduleIds = useMemo(() => {
    const set = new Set<string>();
    scheduleConflicts.forEach(c => {
      set.add(c.bookingA.id);
      set.add(c.bookingB.id);
    });
    return set;
  }, [scheduleConflicts]);

  const monthName = currentDate.toLocaleDateString('en-US', { month: 'long', year: 'numeric' });
  const countInMonth = schedules.filter(s => {
    if (!s.date) return false;
    const parts = s.date.split('-');
    return parseInt(parts[0], 10) === year && parseInt(parts[1], 10) === month + 1;
  }).length;

  return (
    <div className="bg-white border border-slate-200 rounded-xl shadow-xs relative">
      {/* CALENDAR HEADER & MONTH CONTROLS */}
      <div className="p-4 sm:p-5 border-b border-slate-200 rounded-t-xl flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-slate-50/70">
        <div className="flex items-center gap-3">
          <div className="p-2 bg-indigo-600 text-white rounded-lg shadow-2xs">
            <CalendarIcon className="h-5 w-5" />
          </div>
          <div>
            <h3 className="text-lg font-bold text-slate-900 tracking-tight">{monthName}</h3>
            <p className="text-xs text-slate-500">
              <span className="font-semibold text-indigo-600">{countInMonth}</span> scheduled stop{countInMonth !== 1 ? 's' : ''} this month • Click any stop to view event details & contact info
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 self-start sm:self-center flex-wrap">
          {/* Status Legend */}
          <div className="hidden lg:flex items-center gap-3 mr-3 text-[11px] font-medium text-slate-600 border-r border-slate-200 pr-3">
            <span className="flex items-center gap-1">
              <span className="h-2.5 w-2.5 rounded-full bg-emerald-500"></span> Confirmed
            </span>
            <span className="flex items-center gap-1">
              <span className="h-2.5 w-2.5 rounded-full bg-amber-500"></span> Pending
            </span>
            <span className="flex items-center gap-1">
              <span className="h-2.5 w-2.5 rounded-full bg-blue-500"></span> Completed
            </span>
          </div>

          <button
            type="button"
            onClick={handleToday}
            className="px-3 py-1.5 text-xs font-semibold rounded-lg bg-white border border-slate-300 text-slate-700 hover:bg-slate-50 shadow-2xs transition-colors"
          >
            Today
          </button>
          <div className="inline-flex rounded-lg border border-slate-300 bg-white shadow-2xs overflow-hidden">
            <button
              type="button"
              onClick={handlePrevMonth}
              className="p-1.5 text-slate-600 hover:bg-slate-100 hover:text-slate-900 transition-colors"
              title="Previous month"
            >
              <ChevronLeft className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={handleNextMonth}
              className="p-1.5 text-slate-600 hover:bg-slate-100 hover:text-slate-900 transition-colors border-l border-slate-200"
              title="Next month"
            >
              <ChevronRight className="h-4 w-4" />
            </button>
          </div>
        </div>
      </div>

      {/* WEEKDAY LABELS */}
      <div className="grid grid-cols-7 border-b border-slate-200 bg-slate-100/60 text-center text-xs font-bold text-slate-600 uppercase tracking-wider py-2">
        <span className="text-rose-600">Sun</span>
        <span>Mon</span>
        <span>Tue</span>
        <span>Wed</span>
        <span>Thu</span>
        <span>Fri</span>
        <span className="text-indigo-600">Sat</span>
      </div>

      {/* CALENDAR DAYS GRID */}
      <div className="grid grid-cols-7 auto-rows-fr divide-x divide-y divide-slate-100 bg-slate-100 rounded-b-xl">
        {calendarDays.map((day, idx) => {
          const daySchedules = schedulesByDate.get(day.isoDate) || [];
          const isToday = day.isToday;
          const hasHoveredChild = daySchedules.some(s => s.id === hoveredBookingId);
          const colIndex = idx % 7;
          const rowIndex = Math.floor(idx / 7);
          const tooltipHorizontalClass =
            colIndex <= 1
              ? 'left-0'
              : colIndex >= 5
              ? 'right-0'
              : 'left-1/2 -translate-x-1/2';
          const tooltipVerticalClass =
            rowIndex === 0
              ? 'top-full mt-2'
              : 'bottom-full mb-2';

          return (
            <div
              key={day.isoDate}
              className={`min-h-[110px] sm:min-h-[125px] p-1.5 sm:p-2 flex flex-col justify-between transition-colors relative group ${
                hasHoveredChild ? 'z-40' : 'z-0'
              } ${
                day.isCurrentMonth ? 'bg-white hover:bg-indigo-50/20' : 'bg-slate-50/50 text-slate-400'
              } ${isToday ? 'ring-2 ring-indigo-500/80 ring-inset bg-indigo-50/30' : ''}`}
            >
              {/* Day Cell Header */}
              <div className="flex items-center justify-between mb-1">
                <span
                  className={`inline-flex items-center justify-center text-xs font-bold rounded-full w-6 h-6 ${
                    isToday
                      ? 'bg-indigo-600 text-white shadow-xs'
                      : day.isCurrentMonth
                      ? 'text-slate-800'
                      : 'text-slate-400'
                  }`}
                >
                  {day.dayNumber}
                </span>

                {/* Add stop button on hover */}
                {onAddBookingAtDate && day.isCurrentMonth && (
                  <button
                    type="button"
                    onClick={() => onAddBookingAtDate(day.isoDate)}
                    title={`Add stop on ${day.isoDate}`}
                    className="opacity-0 group-hover:opacity-100 p-1 text-slate-400 hover:text-indigo-600 hover:bg-indigo-50 rounded transition-all"
                  >
                    <Plus className="h-3 w-3" />
                  </button>
                )}
              </div>

              {/* Day Events Container */}
              <div className="space-y-1 pr-0.5 flex-1">
                {daySchedules.map(item => {
                  const location = locations.find(l => l.id === item.locationId);
                  const isConflict = conflictScheduleIds.has(item.id);
                  const status = item.status || 'confirmed';
                  const isHovered = hoveredBookingId === item.id;

                  let badgeBg = 'bg-emerald-50 hover:bg-emerald-100 text-emerald-950 border-emerald-300';
                  let dotColor = 'bg-emerald-500';

                  if (isConflict) {
                    badgeBg = 'bg-rose-100 hover:bg-rose-200 text-rose-950 border-rose-400 ring-1 ring-rose-400';
                    dotColor = 'bg-rose-600 animate-pulse';
                  } else if (status === 'pending') {
                    badgeBg = 'bg-amber-50 hover:bg-amber-100 text-amber-950 border-amber-300';
                    dotColor = 'bg-amber-500';
                  } else if (status === 'completed') {
                    badgeBg = 'bg-blue-50 hover:bg-blue-100 text-blue-950 border-blue-200';
                    dotColor = 'bg-blue-500';
                  } else if (status === 'cancelled') {
                    badgeBg = 'bg-slate-100 hover:bg-slate-200 text-slate-600 border-slate-300 line-through opacity-70';
                    dotColor = 'bg-slate-400';
                  }

                  return (
                    <div
                      key={item.id}
                      onMouseEnter={() => handleBookingMouseEnter(item.id)}
                      onMouseLeave={handleBookingMouseLeave}
                      className="relative"
                    >
                      <button
                        type="button"
                        onClick={() => onSelectBooking(item)}
                        className={`w-full text-left p-1 rounded-md border text-[11px] font-semibold leading-tight shadow-2xs transition-all flex items-start gap-1 cursor-pointer select-none ${badgeBg}`}
                      >
                        <span className={`h-2 w-2 rounded-full mt-0.5 shrink-0 ${dotColor}`}></span>
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center justify-between gap-1">
                            <span className="font-bold text-[10px] text-slate-800 truncate">
                              {formatTime12h(item.startTime)}
                            </span>
                            {item.spotNumber && (
                              <span className="text-[9px] px-1 bg-white/80 rounded font-black text-slate-700">
                                #{item.spotNumber}
                              </span>
                            )}
                          </div>
                          <p className="text-[10px] truncate text-slate-700 font-medium">
                            {item.eventName || location?.name || 'Scheduled Stop'}
                          </p>
                        </div>
                      </button>

                      {/* Interactive Hover Tooltip */}
                      {isHovered && (
                        <div
                          role="tooltip"
                          onMouseEnter={() => handleBookingMouseEnter(item.id)}
                          onMouseLeave={handleBookingMouseLeave}
                          onClick={(e) => e.stopPropagation()}
                          className={`absolute ${tooltipVerticalClass} ${tooltipHorizontalClass} w-72 bg-slate-900 text-white rounded-xl p-3.5 shadow-2xl border border-slate-700 z-50 text-left cursor-default animate-in fade-in duration-150`}
                        >
                          <div className="flex items-center justify-between gap-2 pb-2 border-b border-slate-800">
                            <span
                              className={`inline-flex items-center gap-1.5 px-2 py-0.5 rounded-md text-[10px] font-black uppercase ${
                                status === 'confirmed'
                                  ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-400/40'
                                  : status === 'pending'
                                  ? 'bg-amber-500/20 text-amber-300 border border-amber-400/40'
                                  : 'bg-slate-800 text-slate-300'
                              }`}
                            >
                              <span className={`w-1.5 h-1.5 rounded-full ${dotColor}`} />
                              {status.toUpperCase()}
                            </span>
                            <span className="text-[10px] font-mono text-slate-400 tabular-nums">
                              {day.isoDate}
                            </span>
                          </div>

                          <div className="mt-2">
                            <h5 className="text-xs font-extrabold text-white leading-snug">
                              {item.eventName || location?.name || 'Scheduled Stop'}
                            </h5>
                          </div>

                          <div className="mt-2 space-y-1.5 bg-slate-950/70 rounded-lg p-2.5 border border-slate-800 text-[11px] tabular-nums">
                            <div className="flex items-start gap-2 text-slate-200">
                              <MapPin className="w-3.5 h-3.5 text-rose-400 shrink-0 mt-0.5" />
                              <span className="leading-tight">
                                {location?.address || location?.name || (item as any).address || 'Location Address on File'}
                              </span>
                            </div>
                            <div className="flex items-center gap-2 text-slate-200">
                              <Clock className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                              <span>
                                {formatTime12h(item.startTime)} – {formatTime12h(item.endTime)}
                              </span>
                            </div>
                          </div>

                          <div className="mt-2.5 pt-2 border-t border-slate-800 flex justify-end">
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                setHoveredBookingId(null);
                                onSelectBooking(item);
                              }}
                              className="px-2.5 py-1 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white text-[10px] font-bold transition-colors cursor-pointer"
                            >
                              View Booking Details
                            </button>
                          </div>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>

              {/* Bottom day indicator if empty */}
              {daySchedules.length === 0 && day.isCurrentMonth && (
                <div className="h-4"></div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}
