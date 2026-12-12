import React, { useState, useMemo, useCallback, useEffect, useRef } from 'react';
import {
  Calendar as CalendarIcon,
  ChevronLeft,
  ChevronRight,
  Sparkles,
  X,
  Check,
  ChevronDown,
  Clock,
  Zap,
  RotateCcw,
  Plus,
  Minus,
  Sun,
  Sunset,
  Moon,
  Coffee,
  CalendarDays
} from 'lucide-react';

// ============================================================================
// HELPER UTILITIES FOR CALENDAR DATES & TIMES
// ============================================================================

const MONTH_NAMES = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December'
];

const WEEKDAY_NAMES = ['Su', 'Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa'];

export function formatYYYYMMDD(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function parseYYYYMMDD(str: string): Date | null {
  if (!str) return null;
  const parts = str.split('-');
  if (parts.length !== 3) return null;
  const y = parseInt(parts[0], 10);
  const m = parseInt(parts[1], 10) - 1;
  const d = parseInt(parts[2], 10);
  if (isNaN(y) || isNaN(m) || isNaN(d)) return null;
  return new Date(y, m, d);
}

export function formatPrettyDisplayDate(str: string): string {
  const parsed = parseYYYYMMDD(str);
  if (!parsed) return 'Select Date';
  return parsed.toLocaleDateString('en-US', {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
    year: 'numeric'
  });
}

export function calculateShiftDuration(startTime: string, endTime: string): string {
  if (!startTime || !endTime) return '';
  const [sh, sm] = startTime.split(':').map(Number);
  const [eh, em] = endTime.split(':').map(Number);
  if (isNaN(sh) || isNaN(sm) || isNaN(eh) || isNaN(em)) return '';
  let startMinutes = sh * 60 + sm;
  let endMinutes = eh * 60 + em;
  if (endMinutes <= startMinutes) {
    endMinutes += 24 * 60; // overnight shift handling
  }
  const diff = endMinutes - startMinutes;
  const hours = Math.floor(diff / 60);
  const mins = diff % 60;
  if (hours === 0) return `${mins}m duration`;
  if (mins === 0) return `${hours}h duration`;
  return `${hours}h ${mins}m duration`;
}

// Format 24h string to 12h readable string e.g. "11:00" -> "11:00 AM", "14:30" -> "2:30 PM"
export function formatTime12h(time24: string): string {
  if (!time24) return '';
  const trimmed = time24.trim();
  if (trimmed.toUpperCase().includes('AM') || trimmed.toUpperCase().includes('PM')) {
    return trimmed;
  }
  if (!trimmed.includes(':')) return trimmed;
  const parts = trimmed.split(':');
  let h = parseInt(parts[0], 10);
  if (isNaN(h)) return trimmed;
  const m = parts[1] ? parts[1].slice(0, 2) : '00';
  const period = h >= 12 ? 'PM' : 'AM';
  let h12 = h % 12;
  if (h12 === 0) h12 = 12;
  return `${h12}:${m} ${period}`;
}

// ============================================================================
// 1. SINGLE SLEEK DATE PICKER COMPONENT
// ============================================================================

export interface SleekDatePickerProps {
  value: string; // YYYY-MM-DD
  onChange: (dateStr: string) => void;
  label?: string;
  placeholder?: string;
  className?: string;
  darkTheme?: boolean;
  minDate?: string;
  maxDate?: string;
  required?: boolean;
  name?: string;
  align?: 'left' | 'right';
  showShortcuts?: boolean;
}

export function SleekDatePicker({
  value,
  onChange,
  label,
  placeholder = 'Select date',
  className = '',
  darkTheme = false,
  minDate,
  maxDate,
  required,
  align = 'left',
  showShortcuts = true
}: SleekDatePickerProps) {
  const [isOpen, setIsOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);

  // Active view month & year state
  const initialDate = useMemo(() => parseYYYYMMDD(value) || new Date(), [value]);
  const [viewYear, setViewYear] = useState<number>(initialDate.getFullYear());
  const [viewMonth, setViewMonth] = useState<number>(initialDate.getMonth());

  // Keep view aligned when value changes externally
  useEffect(() => {
    const d = parseYYYYMMDD(value);
    if (d) {
      setViewYear(d.getFullYear());
      setViewMonth(d.getMonth());
    }
  }, [value]);

  // Click outside listener
  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(event.target as Node)) {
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

  const handlePrevMonth = () => {
    if (viewMonth === 0) {
      setViewMonth(11);
      setViewYear((y) => y - 1);
    } else {
      setViewMonth((m) => m - 1);
    }
  };

  const handleNextMonth = () => {
    if (viewMonth === 11) {
      setViewMonth(0);
      setViewYear((y) => y + 1);
    } else {
      setViewMonth((m) => m + 1);
    }
  };

  // Calendar days logic
  const daysInMonth = useMemo(() => {
    return new Date(viewYear, viewMonth + 1, 0).getDate();
  }, [viewYear, viewMonth]);

  const firstDayOfWeek = useMemo(() => {
    return new Date(viewYear, viewMonth, 1).getDay();
  }, [viewYear, viewMonth]);

  const todayStr = useMemo(() => formatYYYYMMDD(new Date()), []);

  const handleSelectDay = (dayNum: number) => {
    const dateStr = formatYYYYMMDD(new Date(viewYear, viewMonth, dayNum));
    if (minDate && dateStr < minDate) return;
    if (maxDate && dateStr > maxDate) return;
    onChange(dateStr);
    setIsOpen(false);
  };

  const handleShortcut = (daysToAdd: number) => {
    const target = new Date();
    target.setDate(target.getDate() + daysToAdd);
    const dateStr = formatYYYYMMDD(target);
    onChange(dateStr);
    setViewYear(target.getFullYear());
    setViewMonth(target.getMonth());
    setIsOpen(false);
  };

  return (
    <div ref={containerRef} className={`relative ${className}`}>
      {label && (
        <label className={`block text-xs font-extrabold uppercase tracking-wider mb-1.5 ${darkTheme ? 'text-white !text-white' : 'text-slate-700 dark:text-white dark:!text-white'}`}>
          {label} {required && <span className="text-rose-500">*</span>}
        </label>
      )}

      {/* Main Trigger Button */}
      <button
        type="button"
        onClick={() => setIsOpen(!isOpen)}
        className={`w-full px-3.5 py-2.5 rounded-xl text-xs font-extrabold flex items-center justify-between border transition-all cursor-pointer ${
          darkTheme
            ? 'bg-slate-950 border-slate-800 text-white hover:border-indigo-500/60 focus:border-indigo-500 shadow-inner'
            : 'bg-white dark:bg-slate-900 border-slate-300 dark:border-slate-700 text-slate-900 dark:text-white hover:border-indigo-500 focus:border-indigo-500 shadow-xs'
        }`}
      >
        <div className="flex items-center gap-2.5 min-w-0">
          <CalendarIcon className="w-4 h-4 text-indigo-500 shrink-0" />
          <span className="truncate">{value ? formatPrettyDisplayDate(value) : placeholder}</span>
        </div>
        <ChevronDown className={`w-4 h-4 text-slate-400 transition-transform duration-200 shrink-0 ${isOpen ? 'rotate-180 text-indigo-500' : ''}`} />
      </button>

      {/* Calendar Popover */}
      {isOpen && (
        <div
          className={`absolute z-50 mt-1.5 p-4 rounded-2xl border shadow-2xl w-80 animate-in fade-in zoom-in-95 ${
            align === 'right' ? 'right-0' : 'left-0'
          } ${
            darkTheme
              ? 'bg-slate-900 border-slate-700 text-white shadow-indigo-950/40'
              : 'bg-white border-slate-200 text-slate-900 shadow-slate-300/60'
          }`}
        >
          {/* Quick Shortcuts */}
          {showShortcuts && (
            <div className="flex items-center gap-1.5 pb-3 mb-3 border-b border-slate-200/20 overflow-x-auto scrollbar-none">
              <button
                type="button"
                onClick={() => handleShortcut(0)}
                className="px-2.5 py-1 rounded-lg bg-indigo-500/10 hover:bg-indigo-500/20 text-indigo-500 dark:text-indigo-300 text-[10px] font-black transition-all cursor-pointer shrink-0"
              >
                Today
              </button>
              <button
                type="button"
                onClick={() => handleShortcut(1)}
                className="px-2.5 py-1 rounded-lg bg-indigo-500/10 hover:bg-indigo-500/20 text-indigo-500 dark:text-indigo-300 text-[10px] font-black transition-all cursor-pointer shrink-0"
              >
                Tomorrow
              </button>
              <button
                type="button"
                onClick={() => handleShortcut(7)}
                className="px-2.5 py-1 rounded-lg bg-indigo-500/10 hover:bg-indigo-500/20 text-indigo-500 dark:text-indigo-300 text-[10px] font-black transition-all cursor-pointer shrink-0"
              >
                +7 Days
              </button>
              <button
                type="button"
                onClick={() => handleShortcut(30)}
                className="px-2.5 py-1 rounded-lg bg-indigo-500/10 hover:bg-indigo-500/20 text-indigo-500 dark:text-indigo-300 text-[10px] font-black transition-all cursor-pointer shrink-0"
              >
                +30 Days
              </button>
            </div>
          )}

          {/* Calendar Header */}
          <div className="flex items-center justify-between mb-3 pb-2 border-b border-slate-200/20">
            <span className="font-black text-xs uppercase tracking-wider text-indigo-500 dark:text-indigo-400">
              {MONTH_NAMES[viewMonth]} {viewYear}
            </span>
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={handlePrevMonth}
                className="p-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white transition-all cursor-pointer"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={handleNextMonth}
                className="p-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white transition-all cursor-pointer"
              >
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>
          </div>

          {/* Weekday Labels */}
          <div className="grid grid-cols-7 gap-1 text-center mb-1.5">
            {WEEKDAY_NAMES.map((wd) => (
              <span key={wd} className="text-[10px] font-black text-slate-400 uppercase">
                {wd}
              </span>
            ))}
          </div>

          {/* Days Grid */}
          <div className="grid grid-cols-7 gap-1 text-center">
            {/* Empty leading cells */}
            {Array.from({ length: firstDayOfWeek }).map((_, idx) => (
              <div key={`empty_${idx}`} className="h-8" />
            ))}

            {/* Day numbers */}
            {Array.from({ length: daysInMonth }).map((_, idx) => {
              const dayNum = idx + 1;
              const dateStr = formatYYYYMMDD(new Date(viewYear, viewMonth, dayNum));
              const isSelected = dateStr === value;
              const isToday = dateStr === todayStr;
              const isDisabled = Boolean((minDate && dateStr < minDate) || (maxDate && dateStr > maxDate));

              return (
                <button
                  key={dayNum}
                  type="button"
                  disabled={isDisabled}
                  onClick={() => handleSelectDay(dayNum)}
                  className={`h-8 w-8 rounded-xl font-bold text-xs flex items-center justify-center transition-all cursor-pointer relative ${
                    isDisabled
                      ? 'opacity-25 cursor-not-allowed text-slate-400'
                      : isSelected
                      ? 'bg-indigo-600 text-white font-black shadow-md shadow-indigo-600/30 scale-105'
                      : isToday
                      ? 'bg-indigo-50 dark:bg-indigo-950/60 text-indigo-600 dark:text-indigo-400 font-black border border-indigo-400/40'
                      : darkTheme
                      ? 'hover:bg-slate-800 text-slate-200 hover:text-white'
                      : 'hover:bg-slate-100 text-slate-800'
                  }`}
                >
                  {dayNum}
                  {isToday && !isSelected && (
                    <span className="absolute bottom-1 w-1 h-1 rounded-full bg-indigo-500" />
                  )}
                </button>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}

// ============================================================================
// 2. SLEEK CUSTOM TIME PICKER COMPONENT
// ============================================================================

export interface SleekTimePickerProps {
  value: string; // HH:MM (24h format e.g. "11:00" or "17:00")
  onChange: (val: string) => void;
  label?: string;
  className?: string;
  darkTheme?: boolean;
  required?: boolean;
  align?: 'left' | 'right';
}

export function SleekTimePicker({
  value,
  onChange,
  label,
  className = '',
  darkTheme = false,
  required,
  align = 'left'
}: SleekTimePickerProps) {
  const [isOpen, setIsOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(event.target as Node)) {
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

  // Parse current HH:MM string to 12-hour representation
  const parsed = useMemo(() => {
    if (!value || !value.includes(':')) return { hour12: 12, minute: '00', period: 'AM' as const };
    const [hStr, mStr] = value.split(':');
    let h = parseInt(hStr, 10);
    if (isNaN(h)) h = 12;
    const period: 'AM' | 'PM' = h >= 12 ? 'PM' : 'AM';
    let h12 = h % 12;
    if (h12 === 0) h12 = 12;
    const minute = ['00', '15', '30', '45'].includes(mStr) ? mStr : (mStr || '00');
    return { hour12: h12, minute, period };
  }, [value]);

  const updateTime = useCallback((h12: number, min: string, p: 'AM' | 'PM') => {
    let h24 = h12 % 12;
    if (p === 'PM') h24 += 12;
    const hStr = String(h24).padStart(2, '0');
    onChange(`${hStr}:${min}`);
  }, [onChange]);

  // Nudge by 15 mins
  const handleNudgeMinutes = (delta: number) => {
    if (!value) return;
    const [hStr, mStr] = value.split(':');
    let totalMins = parseInt(hStr, 10) * 60 + parseInt(mStr, 10) + delta;
    if (totalMins < 0) totalMins += 24 * 60;
    totalMins = totalMins % (24 * 60);
    const newH = Math.floor(totalMins / 60);
    const newM = totalMins % 60;
    onChange(`${String(newH).padStart(2, '0')}:${String(newM).padStart(2, '0')}`);
  };

  const displayString = formatTime12h(value);

  return (
    <div ref={containerRef} className={`relative ${className}`}>
      {label && (
        <label className={`block text-xs font-extrabold uppercase tracking-wider mb-1.5 ${darkTheme ? 'text-white !text-white' : 'text-slate-700 dark:text-white dark:!text-white'}`}>
          {label} {required && <span className="text-rose-500">*</span>}
        </label>
      )}

      {/* Trigger Button */}
      <button
        type="button"
        onClick={() => setIsOpen(!isOpen)}
        className={`w-full px-3.5 py-2.5 rounded-xl text-xs font-black flex items-center justify-between border transition-all cursor-pointer ${
          darkTheme
            ? 'bg-slate-950 border-slate-800 text-white hover:border-purple-500/60 shadow-inner'
            : 'bg-white dark:bg-slate-900 border-slate-300 dark:border-slate-700 text-slate-900 dark:text-white hover:border-purple-500 shadow-xs'
        }`}
      >
        <div className="flex items-center gap-2 min-w-0">
          <Clock className="w-4 h-4 text-purple-500 shrink-0" />
          <span className="truncate">{displayString}</span>
        </div>
        <ChevronDown className={`w-4 h-4 text-slate-400 transition-transform duration-200 shrink-0 ${isOpen ? 'rotate-180 text-purple-500' : ''}`} />
      </button>

      {/* Popover Selection Modal */}
      {isOpen && (
        <div
          className={`absolute z-50 mt-1.5 p-4 rounded-2xl border shadow-2xl w-72 animate-in fade-in zoom-in-95 ${
            align === 'right' ? 'right-0' : 'left-0'
          } ${
            darkTheme
              ? 'bg-slate-900 border-slate-700 text-white shadow-purple-950/40'
              : 'bg-white border-slate-200 text-slate-900 shadow-slate-300/60'
          }`}
        >
          {/* Quick Shift Presets */}
          <div className="mb-3 pb-2.5 border-b border-slate-200/20">
            <span className="block text-[10px] font-black uppercase tracking-wider text-slate-400 mb-1.5">
              Quick Shift Presets
            </span>
            <div className="grid grid-cols-2 gap-1.5">
              {[
                { label: '07:00 AM (Breakfast)', val: '07:00' },
                { label: '11:00 AM (Lunch Rush)', val: '11:00' },
                { label: '02:30 PM (Afternoon)', val: '14:30' },
                { label: '05:00 PM (Dinner Rush)', val: '17:00' }
              ].map((p) => (
                <button
                  key={p.val}
                  type="button"
                  onClick={() => {
                    onChange(p.val);
                    setIsOpen(false);
                  }}
                  className="px-2 py-1 rounded-lg bg-purple-500/10 hover:bg-purple-500/20 text-purple-600 dark:text-purple-300 font-bold text-[10px] transition-all cursor-pointer truncate text-left"
                >
                  {p.label}
                </button>
              ))}
            </div>
          </div>

          {/* AM / PM Toggle Pill & Minute Nudgers */}
          <div className="flex items-center justify-between mb-3">
            <div className="flex p-0.5 bg-slate-100 dark:bg-slate-950 rounded-xl border border-slate-200/20">
              <button
                type="button"
                onClick={() => updateTime(parsed.hour12, parsed.minute, 'AM')}
                className={`px-3 py-1 rounded-lg text-xs font-black transition-all cursor-pointer ${
                  parsed.period === 'AM'
                    ? 'bg-purple-600 text-white shadow-xs'
                    : 'text-slate-400 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                AM
              </button>
              <button
                type="button"
                onClick={() => updateTime(parsed.hour12, parsed.minute, 'PM')}
                className={`px-3 py-1 rounded-lg text-xs font-black transition-all cursor-pointer ${
                  parsed.period === 'PM'
                    ? 'bg-purple-600 text-white shadow-xs'
                    : 'text-slate-400 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                PM
              </button>
            </div>

            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={() => handleNudgeMinutes(-15)}
                className="p-1.5 rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700 text-[10px] font-black cursor-pointer"
                title="-15 mins"
              >
                -15m
              </button>
              <button
                type="button"
                onClick={() => handleNudgeMinutes(15)}
                className="p-1.5 rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700 text-[10px] font-black cursor-pointer"
                title="+15 mins"
              >
                +15m
              </button>
            </div>
          </div>

          {/* Hours Grid (1 to 12) */}
          <div className="mb-3">
            <span className="block text-[10px] font-extrabold text-slate-400 uppercase mb-1">Hour</span>
            <div className="grid grid-cols-6 gap-1">
              {[1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12].map((h) => (
                <button
                  key={h}
                  type="button"
                  onClick={() => updateTime(h, parsed.minute, parsed.period)}
                  className={`py-1.5 rounded-lg text-xs font-extrabold transition-all cursor-pointer ${
                    parsed.hour12 === h
                      ? 'bg-purple-600 text-white shadow-xs font-black'
                      : darkTheme
                      ? 'bg-slate-950 hover:bg-slate-800 text-slate-300'
                      : 'bg-slate-100 hover:bg-slate-200 text-slate-800'
                  }`}
                >
                  {h}
                </button>
              ))}
            </div>
          </div>

          {/* Minutes Grid (:00, :15, :30, :45) */}
          <div>
            <span className="block text-[10px] font-extrabold text-slate-400 uppercase mb-1">Minute</span>
            <div className="grid grid-cols-4 gap-1">
              {['00', '15', '30', '45'].map((m) => (
                <button
                  key={m}
                  type="button"
                  onClick={() => {
                    updateTime(parsed.hour12, m, parsed.period);
                    setIsOpen(false);
                  }}
                  className={`py-1.5 rounded-lg text-xs font-extrabold transition-all cursor-pointer ${
                    parsed.minute === m
                      ? 'bg-emerald-600 text-white shadow-xs font-black'
                      : darkTheme
                      ? 'bg-slate-950 hover:bg-slate-800 text-slate-300'
                      : 'bg-slate-100 hover:bg-slate-200 text-slate-800'
                  }`}
                >
                  :{m}
                </button>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

// ============================================================================
// 3. SLEEK TIME RANGE & SHIFT DURATION PICKER
// ============================================================================

export interface SleekTimeRangePickerProps {
  startTime: string; // "11:00"
  endTime: string;   // "14:30"
  onChange: (start: string, end: string) => void;
  className?: string;
  darkTheme?: boolean;
  hidePresets?: boolean;
}

export function SleekTimeRangePicker({
  startTime,
  endTime,
  onChange,
  className = '',
  darkTheme = false,
  hidePresets = true
}: SleekTimeRangePickerProps) {
  const durationText = useMemo(() => calculateShiftDuration(startTime, endTime), [startTime, endTime]);

  const MEAL_SHIFT_PRESETS = [
    { label: '☀️ Lunch Rush', start: '11:00', end: '14:30', icon: Sun },
    { label: '🌆 Dinner Rush', start: '17:00', end: '21:00', icon: Sunset },
    { label: '🌅 Breakfast', start: '07:00', end: '10:30', icon: Coffee },
    { label: '🌙 Late Night', start: '21:00', end: '01:00', icon: Moon },
    { label: '⚡ Full Day', start: '08:00', end: '20:00', icon: Zap }
  ];

  return (
    <div className={`space-y-3 ${className}`}>
      {/* MEAL SHIFT PRESET CHIPS */}
      {!hidePresets && (
        <div>
          <span className="block text-[11px] font-black uppercase tracking-wider text-slate-400 mb-1.5">
            Fast Shift Presets:
          </span>
          <div className="flex flex-wrap gap-1.5">
          {MEAL_SHIFT_PRESETS.map((p) => {
            const Icon = p.icon;
            const isActive = startTime === p.start && endTime === p.end;
            return (
              <button
                key={p.label}
                type="button"
                onClick={() => onChange(p.start, p.end)}
                className={`px-3 py-1.5 rounded-xl text-xs font-black transition-all flex items-center gap-1.5 cursor-pointer ${
                  isActive
                    ? 'bg-purple-600 text-white shadow-md ring-2 ring-purple-400/40'
                    : darkTheme
                    ? 'bg-slate-900 text-slate-300 border border-slate-800 hover:bg-slate-800 hover:text-white'
                    : 'bg-slate-100 text-slate-700 border border-slate-200 hover:bg-slate-200 hover:text-slate-900'
                }`}
              >
                <Icon className="w-3.5 h-3.5 text-amber-400" />
                <span>{p.label} <span className="opacity-75 font-normal">({formatTime12h(p.start)} - {formatTime12h(p.end)})</span></span>
              </button>
            );
          })}
        </div>
      </div>
      )}

      {/* DUAL TIME PICKERS WITH SHIFT DURATION READOUT */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 items-end">
        <SleekTimePicker
          label="Start Time"
          value={startTime}
          onChange={(val) => onChange(val, endTime)}
          darkTheme={darkTheme}
        />
        <SleekTimePicker
          label="End Time"
          value={endTime}
          onChange={(val) => onChange(startTime, val)}
          darkTheme={darkTheme}
        />
      </div>

      {durationText && (
        <div className="flex items-center justify-between px-3 py-1.5 rounded-xl bg-purple-50 dark:bg-purple-950/40 border border-purple-200 dark:border-purple-800/60 text-purple-700 dark:text-purple-300 text-xs font-black">
          <div className="flex items-center gap-1.5">
            <Clock className="w-3.5 h-3.5 text-purple-500" />
            <span>Active Shift Window: {formatTime12h(startTime)} → {formatTime12h(endTime)}</span>
          </div>
          <span className="px-2 py-0.5 rounded-md bg-purple-600 text-white text-[10px] uppercase font-black tracking-wider">
            {durationText}
          </span>
        </div>
      )}
    </div>
  );
}

// ============================================================================
// 4. SLEEK DATE RANGE PICKER COMPONENT
// ============================================================================

export interface SleekDateRangePickerProps {
  startDate: string; // YYYY-MM-DD
  endDate: string;   // YYYY-MM-DD
  onChange: (start: string, end: string) => void;
  className?: string;
  darkTheme?: boolean;
}

export function SleekDateRangePicker({
  startDate,
  endDate,
  onChange,
  className = '',
  darkTheme = false
}: SleekDateRangePickerProps) {
  const applyPreset = (days: number) => {
    const now = new Date();
    const target = new Date();
    target.setDate(now.getDate() + days);
    onChange(formatYYYYMMDD(now), formatYYYYMMDD(target));
  };

  return (
    <div className={`space-y-3 ${className}`}>
      {/* QUICK PRESET SEGMENT HORIZONS */}
      <div className="flex items-center gap-1.5 overflow-x-auto pb-1 scrollbar-none">
        {[
          { days: 7, label: '+7 Days' },
          { days: 14, label: '+14 Days' },
          { days: 30, label: '+30 Days' },
          { days: 90, label: '+90 Days' }
        ].map((p) => (
          <button
            key={p.days}
            type="button"
            onClick={() => applyPreset(p.days)}
            className={`px-3 py-1.5 rounded-xl text-xs font-extrabold border transition-all cursor-pointer shrink-0 ${
              darkTheme
                ? 'bg-slate-900 border-slate-800 text-slate-300 hover:text-white hover:border-indigo-500/50'
                : 'bg-slate-100 border-slate-200 text-slate-700 hover:text-slate-900 hover:border-indigo-400'
            }`}
          >
            {p.label}
          </button>
        ))}
      </div>

      {/* DUAL DATE PICKER CARDS */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <SleekDatePicker
          label="Availability Start Date"
          value={startDate}
          onChange={(val) => onChange(val, endDate || val)}
          darkTheme={darkTheme}
        />
        <SleekDatePicker
          label="Availability End Date"
          value={endDate}
          onChange={(val) => onChange(startDate || val, val)}
          minDate={startDate}
          darkTheme={darkTheme}
        />
      </div>
    </div>
  );
}

// ============================================================================
// 5. SLEEK MULTI-DATE PICKER FOR CUSTOM SHIFT BLOCKS
// ============================================================================

export interface SleekMultiDatePickerProps {
  selectedDates: string[]; // ['2026-10-01', '2026-10-05']
  onChange: (dates: string[]) => void;
  className?: string;
  darkTheme?: boolean;
}

export function SleekMultiDatePicker({
  selectedDates,
  onChange,
  className = '',
  darkTheme = false
}: SleekMultiDatePickerProps) {
  const [currentInput, setCurrentInput] = useState<string>('');

  const handleAddDate = (d: string) => {
    if (!d) return;
    if (!selectedDates.includes(d)) {
      const updated = [...selectedDates, d].sort();
      onChange(updated);
    }
    setCurrentInput('');
  };

  const handleRemoveDate = (d: string) => {
    onChange(selectedDates.filter((date) => date !== d));
  };

  return (
    <div className={`p-4 rounded-2xl border space-y-3 ${
      darkTheme
        ? 'bg-indigo-950/30 border-indigo-800/60'
        : 'bg-indigo-50/50 border-indigo-200'
    } ${className}`}>
      <label className={`block text-xs font-black uppercase tracking-wider ${
        darkTheme ? 'text-indigo-200' : 'text-indigo-900'
      }`}>
        🎨 Pick Custom Shift Dates:
      </label>

      <div className="flex gap-2 items-center">
        <div className="flex-1">
          <SleekDatePicker
            value={currentInput}
            onChange={(val) => handleAddDate(val)}
            placeholder="Select date to add..."
            darkTheme={darkTheme}
          />
        </div>
      </div>

      {selectedDates.length > 0 && (
        <div className="flex flex-wrap gap-2 pt-1">
          {selectedDates.map((d) => (
            <span
              key={d}
              className="inline-flex items-center gap-1.5 px-3 py-1 rounded-xl bg-indigo-600 text-white text-xs font-extrabold shadow-xs"
            >
              <span>{formatPrettyDisplayDate(d)}</span>
              <button
                type="button"
                onClick={() => handleRemoveDate(d)}
                className="p-0.5 hover:bg-indigo-700 rounded-full cursor-pointer transition-colors"
                title="Remove date"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </span>
          ))}
        </div>
      )}
    </div>
  );
}
