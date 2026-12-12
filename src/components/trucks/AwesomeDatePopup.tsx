import React, { useState, useRef, useEffect } from 'react';
import { Calendar as CalendarIcon, ChevronLeft, ChevronRight, Clock, Check, X } from 'lucide-react';

interface AwesomeDatePopupProps {
  label: string;
  value: string; // YYYY-MM-DD
  onChange: (newValue: string) => void;
  mode?: 'prep' | 'exp';
  baseDate?: string; // used by 'exp' mode to calculate offset from prep date
  className?: string;
  accentColor?: 'sky' | 'rose' | 'amber' | 'emerald';
}

export const AwesomeDatePopup: React.FC<AwesomeDatePopupProps> = ({
  label,
  value,
  onChange,
  mode = 'prep',
  baseDate,
  className = '',
  accentColor = mode === 'exp' ? 'rose' : 'sky'
}) => {
  const [isOpen, setIsOpen] = useState<boolean>(false);
  const containerRef = useRef<HTMLDivElement>(null);

  // Parse current value or fallback to today
  const parseDate = (dStr?: string): Date => {
    if (!dStr) return new Date();
    const parts = dStr.split('-').map(Number);
    if (parts.length === 3 && !isNaN(parts[0]) && !isNaN(parts[1]) && !isNaN(parts[2])) {
      return new Date(parts[0], parts[1] - 1, parts[2]);
    }
    return new Date();
  };

  const currentDate = parseDate(value);
  const [viewYear, setViewYear] = useState<number>(currentDate.getFullYear());
  const [viewMonth, setViewMonth] = useState<number>(currentDate.getMonth()); // 0-11

  // Synchronize view month/year when opening or value changes
  useEffect(() => {
    const d = parseDate(value);
    setViewYear(d.getFullYear());
    setViewMonth(d.getMonth());
  }, [value, isOpen]);

  // Click outside listener to close popup
  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setIsOpen(false);
      }
    };
    if (isOpen) {
      document.addEventListener('mousedown', handleClickOutside);
    }
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
    };
  }, [isOpen]);

  const monthNames = [
    'January', 'February', 'March', 'April', 'May', 'June',
    'July', 'August', 'September', 'October', 'November', 'December'
  ];

  const daysOfWeek = ['Su', 'Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa'];

  const handlePrevMonth = (e: React.MouseEvent) => {
    e.stopPropagation();
    if (viewMonth === 0) {
      setViewMonth(11);
      setViewYear(prev => prev - 1);
    } else {
      setViewMonth(prev => prev - 1);
    }
  };

  const handleNextMonth = (e: React.MouseEvent) => {
    e.stopPropagation();
    if (viewMonth === 11) {
      setViewMonth(0);
      setViewYear(prev => prev + 1);
    } else {
      setViewMonth(prev => prev + 1);
    }
  };

  const formatDateYMD = (d: Date): string => {
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    return `${y}-${m}-${day}`;
  };

  const handleSelectDay = (day: number) => {
    const target = new Date(viewYear, viewMonth, day);
    onChange(formatDateYMD(target));
    setIsOpen(false);
  };

  const handleSetOffset = (daysOffset: number) => {
    const startStr = (mode === 'exp' && baseDate) ? baseDate : value || formatDateYMD(new Date());
    const base = parseDate(startStr);
    base.setDate(base.getDate() + daysOffset);
    onChange(formatDateYMD(base));
    setIsOpen(false);
  };

  // Build calendar matrix
  const firstDayOfWeek = new Date(viewYear, viewMonth, 1).getDay(); // 0 for Sunday
  const daysInMonth = new Date(viewYear, viewMonth + 1, 0).getDate();
  const todayStr = formatDateYMD(new Date());

  const friendlyDisplay = (() => {
    if (!value) return 'Select Date';
    try {
      const d = parseDate(value);
      return d.toLocaleDateString('en-US', {
        weekday: 'short',
        month: 'short',
        day: 'numeric'
      });
    } catch (_) {
      return value;
    }
  })();

  const colorThemes = {
    sky: {
      text: 'text-sky-400',
      border: 'border-sky-500/40',
      bg: 'bg-sky-500/10',
      activeDay: 'bg-sky-500 text-slate-950 font-black',
      hoverDay: 'hover:bg-sky-500/20 text-sky-200'
    },
    rose: {
      text: 'text-rose-400',
      border: 'border-rose-500/40',
      bg: 'bg-rose-500/10',
      activeDay: 'bg-rose-500 text-white font-black',
      hoverDay: 'hover:bg-rose-500/20 text-rose-200'
    },
    amber: {
      text: 'text-amber-400',
      border: 'border-amber-500/40',
      bg: 'bg-amber-500/10',
      activeDay: 'bg-amber-500 text-slate-950 font-black',
      hoverDay: 'hover:bg-amber-500/20 text-amber-200'
    },
    emerald: {
      text: 'text-emerald-400',
      border: 'border-emerald-500/40',
      bg: 'bg-emerald-500/10',
      activeDay: 'bg-emerald-500 text-slate-950 font-black',
      hoverDay: 'hover:bg-emerald-500/20 text-emerald-200'
    }
  };

  const theme = colorThemes[accentColor] || colorThemes.sky;

  return (
    <div ref={containerRef} className={`relative ${className}`}>
      {/* Trigger Button with Friendly Display */}
      <div className="flex items-center justify-between text-[11px] mb-1">
        <label className="text-slate-400 font-bold flex items-center space-x-1.5">
          {mode === 'exp' ? (
            <Clock className={`w-3.5 h-3.5 ${theme.text}`} />
          ) : (
            <CalendarIcon className={`w-3.5 h-3.5 ${theme.text}`} />
          )}
          <span>{label}</span>
        </label>
        <button
          type="button"
          onClick={() => setIsOpen(!isOpen)}
          className={`font-mono font-bold text-xs ${theme.text} hover:underline cursor-pointer`}
        >
          {friendlyDisplay}
        </button>
      </div>

      {/* Button Input Click Target */}
      <button
        type="button"
        onClick={() => setIsOpen(!isOpen)}
        className={`w-full bg-slate-950 border ${isOpen ? theme.border : 'border-slate-800'} hover:border-slate-700 rounded-xl px-3 py-2 text-white font-mono text-xs flex items-center justify-between transition cursor-pointer shadow-inner`}
      >
        <span className="font-bold flex items-center space-x-2">
          <span>{value || 'YYYY-MM-DD'}</span>
          <span className="text-[10px] text-slate-500 font-normal">({friendlyDisplay})</span>
        </span>
        <CalendarIcon className={`w-4 h-4 ${theme.text}`} />
      </button>

      {/* Quick Shift Chips (Always accessible below input) */}
      <div className="flex flex-wrap items-center gap-1.5 mt-1.5">
        {mode === 'prep' ? (
          <>
            <button
              type="button"
              onClick={() => handleSetOffset(0)}
              className="px-2 py-0.5 bg-slate-950 hover:bg-slate-800 border border-slate-800 rounded-lg text-[10px] font-bold text-sky-300 transition cursor-pointer"
            >
              Today
            </button>
            <button
              type="button"
              onClick={() => handleSetOffset(-1)}
              className="px-2 py-0.5 bg-slate-950 hover:bg-slate-800 border border-slate-800 rounded-lg text-[10px] font-bold text-slate-400 transition cursor-pointer"
            >
              Yesterday
            </button>
            <button
              type="button"
              onClick={() => handleSetOffset(-2)}
              className="px-2 py-0.5 bg-slate-950 hover:bg-slate-800 border border-slate-800 rounded-lg text-[10px] font-bold text-slate-400 transition cursor-pointer"
            >
              -2 Days
            </button>
          </>
        ) : (
          <>
            <button
              type="button"
              onClick={() => handleSetOffset(1)}
              className="px-2 py-0.5 bg-slate-950 hover:bg-slate-800 border border-slate-800 rounded-lg text-[10px] font-bold text-rose-300 transition cursor-pointer"
              title="+24 hours from prep date"
            >
              +1d (24h)
            </button>
            <button
              type="button"
              onClick={() => handleSetOffset(3)}
              className="px-2 py-0.5 bg-slate-950 hover:bg-slate-800 border border-slate-800 rounded-lg text-[10px] font-bold text-rose-300 transition cursor-pointer"
            >
              +3 Days
            </button>
            <button
              type="button"
              onClick={() => handleSetOffset(7)}
              className="px-2 py-0.5 bg-slate-950 hover:bg-slate-800 border border-slate-800 rounded-lg text-[10px] font-bold text-rose-300 transition cursor-pointer"
            >
              +7d (1 Wk)
            </button>
            <button
              type="button"
              onClick={() => handleSetOffset(14)}
              className="px-2 py-0.5 bg-slate-950 hover:bg-slate-800 border border-slate-800 rounded-lg text-[10px] font-bold text-slate-400 transition cursor-pointer"
            >
              +14 Days
            </button>
          </>
        )}
      </div>

      {/* POPUP CALENDAR MODAL / POPOVER */}
      {isOpen && (
        <div className="absolute left-0 top-full mt-2 w-72 bg-slate-950 border border-slate-800 rounded-3xl p-4 shadow-2xl z-50 animate-fade-in text-white space-y-3">
          {/* Calendar Header with Month/Year Navigation */}
          <div className="flex items-center justify-between border-b border-slate-800/80 pb-2.5">
            <button
              type="button"
              onClick={handlePrevMonth}
              className="p-1.5 hover:bg-slate-900 rounded-xl text-slate-400 hover:text-white transition cursor-pointer"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>

            <div className="text-center">
              <span className="font-black text-xs text-white">
                {monthNames[viewMonth]} {viewYear}
              </span>
            </div>

            <button
              type="button"
              onClick={handleNextMonth}
              className="p-1.5 hover:bg-slate-900 rounded-xl text-slate-400 hover:text-white transition cursor-pointer"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>

          {/* Days of Week Row */}
          <div className="grid grid-cols-7 gap-1 text-center text-[10px] font-mono text-slate-500">
            {daysOfWeek.map(d => (
              <span key={d}>{d}</span>
            ))}
          </div>

          {/* Day Grid */}
          <div className="grid grid-cols-7 gap-1 text-center text-xs">
            {/* Empty slots before first day */}
            {Array.from({ length: firstDayOfWeek }).map((_, i) => (
              <span key={`empty_${i}`} className="p-1 text-slate-800 pointer-events-none" />
            ))}

            {/* Days in Month */}
            {Array.from({ length: daysInMonth }).map((_, i) => {
              const day = i + 1;
              const dateObj = new Date(viewYear, viewMonth, day);
              const dateStr = formatDateYMD(dateObj);
              const isSelected = dateStr === value;
              const isToday = dateStr === todayStr;

              return (
                <button
                  key={day}
                  type="button"
                  onClick={() => handleSelectDay(day)}
                  className={`p-1.5 rounded-xl font-bold transition cursor-pointer text-xs relative ${
                    isSelected
                      ? theme.activeDay
                      : isToday
                      ? 'border border-amber-500/60 text-amber-300 hover:bg-slate-900'
                      : 'text-slate-300 hover:bg-slate-900'
                  }`}
                >
                  <span>{day}</span>
                  {isToday && !isSelected && (
                    <span className="absolute bottom-0.5 left-1/2 -translate-x-1/2 w-1 h-1 rounded-full bg-amber-400" />
                  )}
                </button>
              );
            })}
          </div>

          {/* Preset Buttons for Quick Jumps */}
          <div className="pt-2 border-t border-slate-800 space-y-1.5">
            <div className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">
              {mode === 'prep' ? 'Quick Prep Timestamps' : 'Shelf-Life Presets'}
            </div>
            <div className="grid grid-cols-3 gap-1">
              {mode === 'prep' ? (
                <>
                  <button
                    type="button"
                    onClick={() => handleSetOffset(0)}
                    className="px-2 py-1 bg-slate-900 hover:bg-slate-800 rounded-lg text-[10px] font-bold text-sky-300 text-center cursor-pointer"
                  >
                    Today
                  </button>
                  <button
                    type="button"
                    onClick={() => handleSetOffset(-1)}
                    className="px-2 py-1 bg-slate-900 hover:bg-slate-800 rounded-lg text-[10px] font-bold text-slate-300 text-center cursor-pointer"
                  >
                    Yesterday
                  </button>
                  <button
                    type="button"
                    onClick={() => handleSetOffset(-2)}
                    className="px-2 py-1 bg-slate-900 hover:bg-slate-800 rounded-lg text-[10px] font-bold text-slate-300 text-center cursor-pointer"
                  >
                    -2 Days
                  </button>
                </>
              ) : (
                <>
                  <button
                    type="button"
                    onClick={() => handleSetOffset(1)}
                    className="px-2 py-1 bg-slate-900 hover:bg-slate-800 rounded-lg text-[10px] font-bold text-rose-300 text-center cursor-pointer"
                  >
                    +24 Hours
                  </button>
                  <button
                    type="button"
                    onClick={() => handleSetOffset(3)}
                    className="px-2 py-1 bg-slate-900 hover:bg-slate-800 rounded-lg text-[10px] font-bold text-rose-300 text-center cursor-pointer"
                  >
                    +3 Days
                  </button>
                  <button
                    type="button"
                    onClick={() => handleSetOffset(5)}
                    className="px-2 py-1 bg-slate-900 hover:bg-slate-800 rounded-lg text-[10px] font-bold text-rose-300 text-center cursor-pointer"
                  >
                    +5 Days
                  </button>
                  <button
                    type="button"
                    onClick={() => handleSetOffset(7)}
                    className="px-2 py-1 bg-slate-900 hover:bg-slate-800 rounded-lg text-[10px] font-bold text-rose-300 text-center cursor-pointer"
                  >
                    +7 Days
                  </button>
                  <button
                    type="button"
                    onClick={() => handleSetOffset(14)}
                    className="px-2 py-1 bg-slate-900 hover:bg-slate-800 rounded-lg text-[10px] font-bold text-rose-300 text-center cursor-pointer"
                  >
                    +14 Days
                  </button>
                  <button
                    type="button"
                    onClick={() => handleSetOffset(30)}
                    className="px-2 py-1 bg-slate-900 hover:bg-slate-800 rounded-lg text-[10px] font-bold text-slate-400 text-center cursor-pointer"
                  >
                    +30 Days
                  </button>
                </>
              )}
            </div>
          </div>

          {/* Footer with Manual Input Option & Close Button */}
          <div className="flex items-center justify-between pt-2 border-t border-slate-800/80">
            <input
              type="date"
              value={value}
              onChange={e => onChange(e.target.value)}
              className="bg-slate-900 border border-slate-800 rounded-lg px-2 py-1 text-[11px] font-mono text-slate-300 focus:outline-none focus:border-amber-500"
            />
            <button
              type="button"
              onClick={() => setIsOpen(false)}
              className="px-3 py-1 bg-slate-800 hover:bg-slate-700 text-white rounded-lg text-xs font-bold transition cursor-pointer"
            >
              Done
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
