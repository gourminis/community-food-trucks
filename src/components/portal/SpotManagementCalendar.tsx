import React, { useState, useMemo } from 'react';
import { ChevronLeft, ChevronRight, ToggleLeft, ToggleRight, ShieldAlert, Sparkles, Calendar as CalendarIcon, Ban, CheckCircle } from 'lucide-react';
import { ShiftSchedule, Location } from '../../types';

interface SpotManagementCalendarProps {
  schedules: ShiftSchedule[];
  locations?: Location[];
  onToggle: (schedule: ShiftSchedule) => void;
  onBulkToggleDate?: (dateStr: string, setAvailable: boolean) => void;
}

export const SpotManagementCalendar: React.FC<SpotManagementCalendarProps> = ({ 
  schedules, 
  locations = [], 
  onToggle,
  onBulkToggleDate 
}) => {
  const [currentDate, setCurrentDate] = useState(new Date());

  const locationsMap = useMemo(() => {
    const map = new Map<string, string>();
    locations.forEach(l => map.set(l.id, l.name));
    return map;
  }, [locations]);

  const { daysInMonth, startPaddingDays } = useMemo(() => {
    const year = currentDate.getFullYear();
    const month = currentDate.getMonth();
    const firstDay = new Date(year, month, 1).getDay(); // 0 for Sun
    const totalDays = new Date(year, month + 1, 0).getDate();
    const days = Array.from({ length: totalDays }, (_, i) => new Date(year, month, i + 1));
    return {
      daysInMonth: days,
      startPaddingDays: Array.from({ length: firstDay }, (_, i) => i)
    };
  }, [currentDate]);

  const toggleMonth = (dir: number) => {
    setCurrentDate(new Date(currentDate.getFullYear(), currentDate.getMonth() + dir, 1));
  };

  const getLocalIsoDate = (d: Date) => {
    const year = d.getFullYear();
    const month = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    return `${year}-${month}-${day}`;
  };

  const todayIso = useMemo(() => {
    const now = new Date();
    return getLocalIsoDate(now);
  }, []);

  return (
    <div className="bg-white dark:bg-slate-900 p-6 rounded-3xl border border-slate-200 dark:border-slate-800 shadow-lg space-y-4">
      {/* Calendar Header with Legend */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-slate-100 dark:border-slate-800 pb-4">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-2xl bg-indigo-500/10 text-indigo-600 dark:text-indigo-400 flex items-center justify-center font-black">
            <CalendarIcon className="w-5 h-5" />
          </div>
          <div>
            <h2 className="text-lg font-black text-slate-900 dark:text-white">
              {currentDate.toLocaleString('default', { month: 'long', year: 'numeric' })}
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Visual Availability & Holiday / Maintenance Block Manager
            </p>
          </div>
        </div>

        {/* Legend & Month Navigation */}
        <div className="flex flex-wrap items-center gap-3">
          <div className="flex items-center gap-2 text-xs font-semibold px-3 py-1.5 rounded-xl bg-slate-50 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700">
            <span className="flex items-center gap-1 text-emerald-600 dark:text-emerald-400">
              <span className="w-2 h-2 rounded-full bg-emerald-500 inline-block" /> Available
            </span>
            <span className="text-slate-300 dark:text-slate-600">|</span>
            <span className="flex items-center gap-1 text-rose-600 dark:text-rose-400">
              <span className="w-2 h-2 rounded-full bg-rose-500 inline-block" /> Blocked
            </span>
          </div>

          <div className="flex gap-1 bg-slate-100 dark:bg-slate-800 p-1 rounded-2xl border border-slate-200 dark:border-slate-700">
            <button 
              type="button"
              onClick={() => toggleMonth(-1)} 
              className="p-1.5 rounded-xl hover:bg-white dark:hover:bg-slate-700 text-slate-700 dark:text-slate-300 transition-colors"
              title="Previous Month"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
            <button 
              type="button"
              onClick={() => setCurrentDate(new Date())} 
              className="px-2.5 py-1 text-xs font-bold rounded-xl hover:bg-white dark:hover:bg-slate-700 text-slate-700 dark:text-slate-300 transition-colors"
              title="Jump to Today"
            >
              Today
            </button>
            <button 
              type="button"
              onClick={() => toggleMonth(1)} 
              className="p-1.5 rounded-xl hover:bg-white dark:hover:bg-slate-700 text-slate-700 dark:text-slate-300 transition-colors"
              title="Next Month"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>
        </div>
      </div>

      {/* Calendar Grid */}
      <div className="grid grid-cols-7 gap-2">
        {['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].map(d => (
          <div key={d} className="text-center text-xs font-black uppercase tracking-wider text-slate-400 py-1">
            {d}
          </div>
        ))}

        {/* Empty padding cells for start of month */}
        {startPaddingDays.map(i => (
          <div key={`padding-${i}`} className="min-h-[96px] rounded-2xl bg-slate-50/50 dark:bg-slate-900/30 border border-transparent" />
        ))}

        {/* Days in Month */}
        {daysInMonth.map((date) => {
          const dateStr = getLocalIsoDate(date);
          const isToday = dateStr === todayIso;
          const isPast = dateStr < todayIso;
          const daySchedules = schedules.filter(s => s.date === dateStr);
          const hasSchedules = daySchedules.length > 0;
          const availableCount = daySchedules.filter(s => s.isAvailable && s.status === 'available').length;
          const blockedCount = daySchedules.filter(s => !s.isAvailable || s.status === 'blocked').length;

          return (
            <div 
              key={dateStr} 
              className={`p-2.5 border rounded-2xl min-h-[96px] flex flex-col justify-between transition-all ${
                isToday 
                  ? 'border-indigo-500 bg-indigo-50/30 dark:bg-indigo-950/20 shadow-xs ring-1 ring-indigo-500/20' 
                  : hasSchedules 
                  ? 'border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 hover:border-slate-300 dark:hover:border-slate-700' 
                  : 'border-slate-100 dark:border-slate-800/60 bg-slate-50/40 dark:bg-slate-950/40 opacity-70'
              }`}
            >
              <div className="flex items-center justify-between">
                <span className={`text-xs font-black ${
                  isToday 
                    ? 'w-6 h-6 rounded-full bg-indigo-600 text-white flex items-center justify-center -ml-1 -mt-1' 
                    : isPast 
                    ? 'text-slate-400' 
                    : 'text-slate-700 dark:text-slate-300'
                }`}>
                  {date.getDate()}
                </span>

                {hasSchedules && onBulkToggleDate && (
                  <button
                    type="button"
                    onClick={() => onBulkToggleDate(dateStr, blockedCount > 0)}
                    title={blockedCount > 0 ? "Unblock all spots on this date" : "Block all spots on this date"}
                    className="text-[10px] text-slate-400 hover:text-indigo-600 dark:hover:text-indigo-400 transition-colors cursor-pointer"
                  >
                    {blockedCount > 0 ? <CheckCircle className="w-3.5 h-3.5 text-emerald-500" /> : <Ban className="w-3.5 h-3.5 text-slate-400 hover:text-rose-500" />}
                  </button>
                )}
              </div>

              {/* Schedules on this day */}
              <div className="space-y-1 mt-1.5 flex-1">
                {daySchedules.length === 0 ? (
                  <div className="h-full flex items-center justify-center text-[10px] text-slate-400 dark:text-slate-600 font-medium">
                    No shifts
                  </div>
                ) : (
                  daySchedules.map(s => {
                    const locName = locationsMap.get(s.locationId);
                    return (
                      <div 
                        key={s.id} 
                        className={`flex items-center justify-between p-1.5 rounded-xl border text-[10px] transition-all ${
                          s.isAvailable && s.status === 'available'
                            ? 'bg-emerald-50 dark:bg-emerald-950/60 border-emerald-200 dark:border-emerald-800/80 shadow-2xs' 
                            : 'bg-rose-50 dark:bg-rose-950/60 border-rose-200 dark:border-rose-800/80'
                        }`}
                      >
                        <div className="truncate pr-1">
                          <span className={`font-black block truncate ${
                            s.isAvailable && s.status === 'available' ? 'text-emerald-900 dark:text-emerald-200' : 'text-rose-900 dark:text-rose-200'
                          }`}>
                            Bay #{s.stallNumber} • {s.shiftName}
                          </span>
                          {locName && (
                            <span className="text-[9px] text-slate-500 dark:text-slate-400 truncate block">
                              {locName}
                            </span>
                          )}
                        </div>
                        <button 
                          type="button"
                          onClick={() => onToggle(s)} 
                          className="cursor-pointer shrink-0 transition-transform active:scale-90"
                          title={s.isAvailable && s.status === 'available' ? "Click to Block this spot" : "Click to Open this spot"}
                        >
                          {s.isAvailable && s.status === 'available' ? (
                            <ToggleRight className="w-4 h-4 text-emerald-500 hover:text-emerald-600" />
                          ) : (
                            <ToggleLeft className="w-4 h-4 text-rose-500 hover:text-rose-600" />
                          )}
                        </button>
                      </div>
                    );
                  })
                )}
              </div>

              {/* Day footer summary */}
              {hasSchedules && (
                <div className="mt-1.5 pt-1 border-t border-slate-100 dark:border-slate-800 text-[9px] font-bold text-slate-400 flex items-center justify-between">
                  <span>{availableCount} open</span>
                  {blockedCount > 0 && <span className="text-rose-500">{blockedCount} blocked</span>}
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
};
