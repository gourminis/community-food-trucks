import React, { useState, useEffect, useRef, useMemo } from 'react';
import {
  CalendarRange,
  ChevronLeft,
  ChevronRight,
  ChevronDown,
  X,
  Check,
  RotateCcw,
  History,
  FastForward
} from 'lucide-react';

export interface CalendarDateRange {
  startDate: string; // YYYY-MM-DD
  endDate: string;   // YYYY-MM-DD
  presetLabel?: string;
}

export interface CalendarDateRangePickerProps {
  value: CalendarDateRange | null;
  onChange: (range: CalendarDateRange | null) => void;
  /** Optional alignment of popover relative to trigger */
  align?: 'left' | 'right';
  /** Optional className for outer wrapper */
  className?: string;
  /** Optional placeholder when no range is active */
  placeholder?: string;
}

const MONTH_NAMES = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December'
];

const SHORT_MONTHS = [
  'Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun',
  'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'
];

const WEEKDAYS = ['Su', 'Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa'];

function toIsoDate(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function parseIsoDate(iso?: string | null): Date | null {
  if (!iso || !/^\d{4}-\d{2}-\d{2}$/.test(iso)) return null;
  const [y, m, d] = iso.split('-').map(Number);
  if (isNaN(y) || isNaN(m) || isNaN(d)) return null;
  return new Date(y, m - 1, d);
}

export function formatDateRangeLabel(range: CalendarDateRange | null): string {
  if (!range || !range.startDate || !range.endDate) return 'Filter Date Range';
  const start = parseIsoDate(range.startDate);
  const end = parseIsoDate(range.endDate);
  if (!start || !end) return 'Filter Date Range';

  const sameYear = start.getFullYear() === end.getFullYear();
  const sameMonth = sameYear && start.getMonth() === end.getMonth();

  if (range.startDate === range.endDate) {
    return `${SHORT_MONTHS[start.getMonth()]} ${start.getDate()}, ${start.getFullYear()}`;
  }
  if (sameMonth) {
    return `${SHORT_MONTHS[start.getMonth()]} ${start.getDate()} – ${end.getDate()}, ${start.getFullYear()}`;
  }
  if (sameYear) {
    return `${SHORT_MONTHS[start.getMonth()]} ${start.getDate()} – ${SHORT_MONTHS[end.getMonth()]} ${end.getDate()}, ${start.getFullYear()}`;
  }
  return `${SHORT_MONTHS[start.getMonth()]} ${start.getDate()}, ${start.getFullYear()} – ${SHORT_MONTHS[end.getMonth()]} ${end.getDate()}, ${end.getFullYear()}`;
}

function countDaysInclusive(startIso: string, endIso: string): number {
  const s = parseIsoDate(startIso);
  const e = parseIsoDate(endIso);
  if (!s || !e) return 0;
  const diffMs = Math.abs(e.getTime() - s.getTime());
  return Math.round(diffMs / (1000 * 60 * 60 * 24)) + 1;
}

interface RangePreset {
  id: string;
  label: string;
  group: 'past' | 'future';
  compute: (now: Date) => { startDate: string; endDate: string };
}

const RANGE_PRESETS: RangePreset[] = [
  {
    id: 'last_month',
    label: 'Last Month',
    group: 'past',
    compute: (now) => {
      const start = new Date(now.getFullYear(), now.getMonth() - 1, 1);
      const end = new Date(now.getFullYear(), now.getMonth(), 0);
      return { startDate: toIsoDate(start), endDate: toIsoDate(end) };
    }
  },
  {
    id: 'past_3_months',
    label: 'Past 3 Months',
    group: 'past',
    compute: (now) => {
      const start = new Date(now.getFullYear(), now.getMonth() - 2, 1);
      const end = new Date(now.getFullYear(), now.getMonth() + 1, 0);
      return { startDate: toIsoDate(start), endDate: toIsoDate(end) };
    }
  },
  {
    id: 'past_6_months',
    label: 'Past 6 Months',
    group: 'past',
    compute: (now) => {
      const start = new Date(now.getFullYear(), now.getMonth() - 5, 1);
      const end = new Date(now.getFullYear(), now.getMonth() + 1, 0);
      return { startDate: toIsoDate(start), endDate: toIsoDate(end) };
    }
  },
  {
    id: 'ytd',
    label: 'Year to Date',
    group: 'past',
    compute: (now) => {
      const start = new Date(now.getFullYear(), 0, 1);
      return { startDate: toIsoDate(start), endDate: toIsoDate(now) };
    }
  },
  {
    id: 'this_month',
    label: 'This Month',
    group: 'future',
    compute: (now) => {
      const start = new Date(now.getFullYear(), now.getMonth(), 1);
      const end = new Date(now.getFullYear(), now.getMonth() + 1, 0);
      return { startDate: toIsoDate(start), endDate: toIsoDate(end) };
    }
  },
  {
    id: 'next_month',
    label: 'Next Month',
    group: 'future',
    compute: (now) => {
      const start = new Date(now.getFullYear(), now.getMonth() + 1, 1);
      const end = new Date(now.getFullYear(), now.getMonth() + 2, 0);
      return { startDate: toIsoDate(start), endDate: toIsoDate(end) };
    }
  },
  {
    id: 'next_3_months',
    label: 'Next 3 Months',
    group: 'future',
    compute: (now) => {
      const start = new Date(now.getFullYear(), now.getMonth(), 1);
      const end = new Date(now.getFullYear(), now.getMonth() + 3, 0);
      return { startDate: toIsoDate(start), endDate: toIsoDate(end) };
    }
  },
  {
    id: 'next_6_months',
    label: 'Next 6 Months',
    group: 'future',
    compute: (now) => {
      const start = new Date(now.getFullYear(), now.getMonth(), 1);
      const end = new Date(now.getFullYear(), now.getMonth() + 6, 0);
      return { startDate: toIsoDate(start), endDate: toIsoDate(end) };
    }
  },
  {
    id: 'full_year',
    label: 'Full Year',
    group: 'future',
    compute: (now) => {
      const start = new Date(now.getFullYear(), 0, 1);
      const end = new Date(now.getFullYear(), 11, 31);
      return { startDate: toIsoDate(start), endDate: toIsoDate(end) };
    }
  }
];

export function CalendarDateRangePicker({
  value,
  onChange,
  align = 'left',
  className = '',
  placeholder = 'Date Range'
}: CalendarDateRangePickerProps) {
  const [isOpen, setIsOpen] = useState(false);
  const [draftStart, setDraftStart] = useState<string>(value?.startDate || '');
  const [draftEnd, setDraftEnd] = useState<string>(value?.endDate || '');
  const [draftPresetLabel, setDraftPresetLabel] = useState<string | undefined>(value?.presetLabel);
  const [selectingPhase, setSelectingPhase] = useState<'start' | 'end'>('start');
  const [hoverIso, setHoverIso] = useState<string | null>(null);
  const [viewDate, setViewDate] = useState<Date>(() => {
    const parsed = parseIsoDate(value?.startDate);
    return parsed ? new Date(parsed.getFullYear(), parsed.getMonth(), 1) : new Date(new Date().getFullYear(), new Date().getMonth(), 1);
  });

  const containerRef = useRef<HTMLDivElement | null>(null);
  const todayIso = useMemo(() => toIsoDate(new Date()), []);

  // Sync draft state when popover opens or value changes externally
  useEffect(() => {
    setDraftStart(value?.startDate || '');
    setDraftEnd(value?.endDate || '');
    setDraftPresetLabel(value?.presetLabel);
    if (value?.startDate) {
      const parsed = parseIsoDate(value.startDate);
      if (parsed) {
        setViewDate(new Date(parsed.getFullYear(), parsed.getMonth(), 1));
      }
    }
  }, [value, isOpen]);

  // Close on click outside or Escape
  useEffect(() => {
    if (!isOpen) return;
    const handleOutsideClick = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setIsOpen(false);
      }
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setIsOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutsideClick);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handleOutsideClick);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [isOpen]);

  const yearOptions = useMemo(() => {
    const baseYear = new Date().getFullYear();
    const years: number[] = [];
    for (let y = baseYear - 4; y <= baseYear + 4; y++) {
      years.push(y);
    }
    return years;
  }, []);

  const miniCalendarDays = useMemo(() => {
    const year = viewDate.getFullYear();
    const month = viewDate.getMonth();
    const firstDay = new Date(year, month, 1);
    const startWeekday = firstDay.getDay();
    const daysInMonth = new Date(year, month + 1, 0).getDate();
    const prevMonthLast = new Date(year, month, 0).getDate();

    const cells: Array<{ iso: string; day: number; isCurrentMonth: boolean }> = [];
    for (let i = startWeekday - 1; i >= 0; i--) {
      const d = new Date(year, month - 1, prevMonthLast - i);
      cells.push({ iso: toIsoDate(d), day: d.getDate(), isCurrentMonth: false });
    }
    for (let day = 1; day <= daysInMonth; day++) {
      const d = new Date(year, month, day);
      cells.push({ iso: toIsoDate(d), day, isCurrentMonth: true });
    }
    const targetCells = cells.length > 35 ? 42 : 35;
    const remaining = targetCells - cells.length;
    for (let i = 1; i <= remaining; i++) {
      const d = new Date(year, month + 1, i);
      cells.push({ iso: toIsoDate(d), day: d.getDate(), isCurrentMonth: false });
    }
    return cells;
  }, [viewDate]);

  const handleDayClick = (iso: string) => {
    setDraftPresetLabel(undefined);
    if (selectingPhase === 'start' || !draftStart) {
      setDraftStart(iso);
      setDraftEnd(iso);
      setSelectingPhase('end');
    } else {
      if (iso < draftStart) {
        setDraftEnd(draftStart);
        setDraftStart(iso);
      } else {
        setDraftEnd(iso);
      }
      setSelectingPhase('start');
    }
  };

  const handlePresetClick = (preset: RangePreset) => {
    const computed = preset.compute(new Date());
    setDraftStart(computed.startDate);
    setDraftEnd(computed.endDate);
    setDraftPresetLabel(preset.label);
    setSelectingPhase('start');
    const parsedStart = parseIsoDate(computed.startDate);
    if (parsedStart) {
      setViewDate(new Date(parsedStart.getFullYear(), parsedStart.getMonth(), 1));
    }
    onChange({
      startDate: computed.startDate,
      endDate: computed.endDate,
      presetLabel: preset.label
    });
    setIsOpen(false);
  };

  const handleApply = () => {
    if (!draftStart && !draftEnd) {
      onChange(null);
      setIsOpen(false);
      return;
    }
    let start = draftStart || draftEnd;
    let end = draftEnd || draftStart;
    if (start > end) {
      const tmp = start;
      start = end;
      end = tmp;
    }
    onChange({
      startDate: start,
      endDate: end,
      presetLabel: draftPresetLabel
    });
    setIsOpen(false);
  };

  const handleClear = (e?: React.MouseEvent) => {
    if (e) e.stopPropagation();
    setDraftStart('');
    setDraftEnd('');
    setDraftPresetLabel(undefined);
    setSelectingPhase('start');
    onChange(null);
    setIsOpen(false);
  };

  // Visual preview bounds while hovering during range selection
  const previewStart = (() => {
    if (selectingPhase === 'end' && draftStart && hoverIso) {
      return hoverIso < draftStart ? hoverIso : draftStart;
    }
    return draftStart;
  })();

  const previewEnd = (() => {
    if (selectingPhase === 'end' && draftStart && hoverIso) {
      return hoverIso < draftStart ? draftStart : hoverIso;
    }
    return draftEnd;
  })();

  const isActive = Boolean(value?.startDate && value?.endDate);
  const pastPresets = RANGE_PRESETS.filter(p => p.group === 'past');
  const futurePresets = RANGE_PRESETS.filter(p => p.group === 'future');

  return (
    <div ref={containerRef} className={`relative inline-block ${className}`}>
      {/* Trigger Button */}
      <div className="inline-flex items-center">
        <button
          type="button"
          onClick={() => setIsOpen(prev => !prev)}
          aria-expanded={isOpen}
          aria-haspopup="dialog"
          className={`inline-flex items-center gap-2 px-3 py-1.5 rounded-xl text-xs font-bold border transition-all cursor-pointer whitespace-nowrap ${
            isActive
              ? 'bg-indigo-600 text-white border-indigo-600 shadow-2xs hover:bg-indigo-700'
              : isOpen
              ? 'bg-indigo-50 text-indigo-800 border-indigo-300'
              : 'bg-white text-neutral-700 border-neutral-200 hover:bg-neutral-100'
          }`}
          title="Filter bookings & leads by past or future date range"
        >
          <CalendarRange className={`w-3.5 h-3.5 shrink-0 ${isActive ? 'text-amber-300' : 'text-indigo-600'}`} />
          <span>{isActive ? formatDateRangeLabel(value) : placeholder}</span>
          {isActive && value?.presetLabel && (
            <span className="hidden sm:inline px-1.5 py-0.5 rounded bg-white/15 text-[10px] font-extrabold text-amber-200">
              {value.presetLabel}
            </span>
          )}
          <ChevronDown className={`w-3.5 h-3.5 shrink-0 transition-transform ${isOpen ? 'rotate-180' : ''}`} />
        </button>

        {isActive && (
          <button
            type="button"
            onClick={handleClear}
            title="Clear date range filter"
            aria-label="Clear date range filter"
            className="ml-1 p-1.5 rounded-lg bg-indigo-50 hover:bg-rose-100 text-indigo-700 hover:text-rose-700 border border-indigo-200 hover:border-rose-300 transition-colors cursor-pointer"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        )}
      </div>

      {/* Popover Panel */}
      {isOpen && (
        <div
          role="dialog"
          aria-label="Select Calendar Date Range"
          className={`absolute top-full mt-2 ${
            align === 'right' ? 'right-0' : 'left-0'
          } z-50 w-[330px] sm:w-[560px] max-w-[calc(100vw-2rem)] bg-white border border-neutral-200 rounded-2xl shadow-2xl overflow-hidden animate-in fade-in zoom-in-95 duration-150`}
        >
          {/* Header */}
          <div className="px-4 py-3 bg-neutral-900 text-white flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 min-w-0">
              <CalendarRange className="w-4 h-4 text-amber-400 shrink-0" />
              <div className="min-w-0">
                <p className="text-xs font-black tracking-tight truncate">Filter Schedule by Date Range</p>
                <p className="text-[10px] text-neutral-400 truncate">
                  Inspect past or upcoming months of bookings, parking spots &amp; catering leads
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setIsOpen(false)}
              className="p-1 text-neutral-400 hover:text-white rounded-lg transition-colors cursor-pointer"
              aria-label="Close date range picker"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-12 divide-y sm:divide-y-0 sm:divide-x divide-neutral-200">
            {/* Left Rail: Past & Future Presets */}
            <div className="sm:col-span-5 p-3.5 bg-neutral-50/80 space-y-3">
              <div>
                <div className="flex items-center gap-1.5 text-[10px] font-black uppercase tracking-wider text-neutral-500 mb-1.5">
                  <History className="w-3 h-3 text-amber-600" />
                  <span>Past Months</span>
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-1 gap-1">
                  {pastPresets.map(preset => {
                    const isSelectedPreset = draftPresetLabel === preset.label;
                    return (
                      <button
                        key={preset.id}
                        type="button"
                        onClick={() => handlePresetClick(preset)}
                        className={`w-full text-left px-2.5 py-1.5 rounded-lg text-xs font-bold transition-all flex items-center justify-between cursor-pointer border ${
                          isSelectedPreset
                            ? 'bg-indigo-600 text-white border-indigo-600 shadow-2xs'
                            : 'bg-white text-neutral-700 border-neutral-200/80 hover:border-indigo-300 hover:text-indigo-700'
                        }`}
                      >
                        <span>{preset.label}</span>
                        {isSelectedPreset && <Check className="w-3.5 h-3.5 text-amber-300 shrink-0" />}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div>
                <div className="flex items-center gap-1.5 text-[10px] font-black uppercase tracking-wider text-neutral-500 mb-1.5">
                  <FastForward className="w-3 h-3 text-indigo-600" />
                  <span>Current &amp; Future Months</span>
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-1 gap-1">
                  {futurePresets.map(preset => {
                    const isSelectedPreset = draftPresetLabel === preset.label;
                    return (
                      <button
                        key={preset.id}
                        type="button"
                        onClick={() => handlePresetClick(preset)}
                        className={`w-full text-left px-2.5 py-1.5 rounded-lg text-xs font-bold transition-all flex items-center justify-between cursor-pointer border ${
                          isSelectedPreset
                            ? 'bg-indigo-600 text-white border-indigo-600 shadow-2xs'
                            : 'bg-white text-neutral-700 border-neutral-200/80 hover:border-indigo-300 hover:text-indigo-700'
                        }`}
                      >
                        <span>{preset.label}</span>
                        {isSelectedPreset && <Check className="w-3.5 h-3.5 text-amber-300 shrink-0" />}
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>

            {/* Right Pane: Interactive Month/Year Picker + Exact Date Inputs */}
            <div className="sm:col-span-7 p-3.5 space-y-3 bg-white">
              {/* Direct Start / End Inputs */}
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block text-[10px] font-extrabold uppercase tracking-wider text-neutral-500 mb-1">
                    Start Date
                  </label>
                  <input
                    type="date"
                    value={draftStart}
                    onChange={(e) => {
                      const val = e.target.value;
                      setDraftStart(val);
                      setDraftPresetLabel(undefined);
                      if (val) {
                        const parsed = parseIsoDate(val);
                        if (parsed) setViewDate(new Date(parsed.getFullYear(), parsed.getMonth(), 1));
                        if (!draftEnd || draftEnd < val) setDraftEnd(val);
                      }
                    }}
                    className="w-full px-2.5 py-1.5 text-xs font-bold text-neutral-900 bg-neutral-50 border border-neutral-200 rounded-lg focus:bg-white focus:outline-none focus:ring-2 focus:ring-indigo-500 tabular-nums"
                  />
                </div>
                <div>
                  <label className="block text-[10px] font-extrabold uppercase tracking-wider text-neutral-500 mb-1">
                    End Date
                  </label>
                  <input
                    type="date"
                    value={draftEnd}
                    min={draftStart || undefined}
                    onChange={(e) => {
                      const val = e.target.value;
                      setDraftEnd(val);
                      setDraftPresetLabel(undefined);
                      if (val && !draftStart) setDraftStart(val);
                    }}
                    className="w-full px-2.5 py-1.5 text-xs font-bold text-neutral-900 bg-neutral-50 border border-neutral-200 rounded-lg focus:bg-white focus:outline-none focus:ring-2 focus:ring-indigo-500 tabular-nums"
                  />
                </div>
              </div>

              {/* Mini Calendar Header with Month + Year Jump Dropdowns */}
              <div className="flex items-center justify-between gap-1.5 pt-1">
                <button
                  type="button"
                  onClick={() => setViewDate(prev => new Date(prev.getFullYear(), prev.getMonth() - 1, 1))}
                  className="p-1.5 rounded-lg hover:bg-neutral-100 text-neutral-700 transition-colors cursor-pointer"
                  aria-label="Previous month"
                >
                  <ChevronLeft className="w-4 h-4" />
                </button>

                <div className="flex items-center gap-1.5">
                  <select
                    value={viewDate.getMonth()}
                    onChange={(e) => setViewDate(prev => new Date(prev.getFullYear(), Number(e.target.value), 1))}
                    aria-label="Jump to month"
                    className="text-xs font-extrabold text-neutral-900 bg-neutral-100 hover:bg-neutral-200/80 border border-neutral-200 rounded-lg px-2 py-1 focus:outline-none focus:ring-2 focus:ring-indigo-500 cursor-pointer"
                  >
                    {MONTH_NAMES.map((name, idx) => (
                      <option key={name} value={idx}>{name}</option>
                    ))}
                  </select>

                  <select
                    value={viewDate.getFullYear()}
                    onChange={(e) => setViewDate(prev => new Date(Number(e.target.value), prev.getMonth(), 1))}
                    aria-label="Jump to year"
                    className="text-xs font-extrabold text-neutral-900 bg-neutral-100 hover:bg-neutral-200/80 border border-neutral-200 rounded-lg px-2 py-1 focus:outline-none focus:ring-2 focus:ring-indigo-500 cursor-pointer tabular-nums"
                  >
                    {yearOptions.map(y => (
                      <option key={y} value={y}>{y}</option>
                    ))}
                  </select>
                </div>

                <button
                  type="button"
                  onClick={() => setViewDate(prev => new Date(prev.getFullYear(), prev.getMonth() + 1, 1))}
                  className="p-1.5 rounded-lg hover:bg-neutral-100 text-neutral-700 transition-colors cursor-pointer"
                  aria-label="Next month"
                >
                  <ChevronRight className="w-4 h-4" />
                </button>
              </div>

              {/* Weekday Labels */}
              <div className="grid grid-cols-7 gap-0.5 text-center text-[10px] font-bold text-neutral-400 uppercase">
                {WEEKDAYS.map(w => (
                  <div key={w} className="py-1">{w}</div>
                ))}
              </div>

              {/* Interactive Day Cells */}
              <div
                className="grid grid-cols-7 gap-y-1"
                onMouseLeave={() => setHoverIso(null)}
              >
                {miniCalendarDays.map((cell, i) => {
                  const isStart = Boolean(previewStart && cell.iso === previewStart);
                  const isEnd = Boolean(previewEnd && cell.iso === previewEnd);
                  const isInRange = Boolean(
                    previewStart &&
                    previewEnd &&
                    cell.iso > previewStart &&
                    cell.iso < previewEnd
                  );
                  const isToday = cell.iso === todayIso;

                  return (
                    <button
                      key={`${cell.iso}-${i}`}
                      type="button"
                      onClick={() => handleDayClick(cell.iso)}
                      onMouseEnter={() => {
                        if (selectingPhase === 'end' && draftStart) {
                          setHoverIso(cell.iso);
                        }
                      }}
                      className={`h-7 text-[11px] font-bold tabular-nums transition-colors cursor-pointer relative flex items-center justify-center ${
                        isStart || isEnd
                          ? 'bg-indigo-600 text-white font-black rounded-lg z-10 shadow-2xs'
                          : isInRange
                          ? 'bg-indigo-100 text-indigo-900 rounded-none'
                          : isToday
                          ? 'bg-amber-100 text-amber-950 font-black rounded-lg ring-1 ring-amber-400'
                          : cell.isCurrentMonth
                          ? 'text-neutral-800 hover:bg-neutral-100 rounded-lg'
                          : 'text-neutral-300 hover:bg-neutral-50 rounded-lg'
                      }`}
                    >
                      {cell.day}
                    </button>
                  );
                })}
              </div>

              {/* Selection Hint */}
              <div className="text-[11px] text-neutral-500 flex items-center justify-between pt-1 border-t border-neutral-100">
                {draftStart && draftEnd ? (
                  <span className="font-semibold text-indigo-700 tabular-nums">
                    {formatDateRangeLabel({ startDate: draftStart, endDate: draftEnd })} ({countDaysInclusive(draftStart, draftEnd)}d)
                  </span>
                ) : (
                  <span>
                    {selectingPhase === 'end' ? 'Click an end date to finish range' : 'Click a start date or choose a preset'}
                  </span>
                )}
              </div>
            </div>
          </div>

          {/* Footer Actions */}
          <div className="px-4 py-2.5 bg-neutral-50 border-t border-neutral-200 flex items-center justify-between gap-2">
            <button
              type="button"
              onClick={handleClear}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold text-neutral-600 hover:text-neutral-900 hover:bg-neutral-200/70 transition-colors cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Reset / All Dates</span>
            </button>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setIsOpen(false)}
                className="px-3 py-1.5 rounded-xl text-xs font-bold text-neutral-600 hover:bg-neutral-200/70 transition-colors cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={!draftStart && !draftEnd}
                onClick={handleApply}
                className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-xl text-xs font-black bg-indigo-600 hover:bg-indigo-700 disabled:opacity-40 disabled:cursor-not-allowed text-white shadow-xs transition-colors cursor-pointer"
              >
                <Check className="w-3.5 h-3.5" />
                <span>Apply Range</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
