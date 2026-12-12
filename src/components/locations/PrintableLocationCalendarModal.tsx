import React, { useState, useMemo, useRef, useEffect } from 'react';
import { createPortal } from 'react-dom';
import {
  X,
  Printer,
  FileDown,
  Image as ImageIcon,
  Share2,
  Mail,
  Copy,
  Check,
  ChevronLeft,
  ChevronRight,
  Calendar as CalendarIcon,
  Clock,
  MapPin,
  Truck as TruckIcon,
  Loader2
} from 'lucide-react';
import { toPng } from 'html-to-image';
import { jsPDF } from 'jspdf';
import { Location, Schedule, Truck } from '../../types';
import { formatTimeRange12h } from '../../utils/timeUtils';

interface PrintableLocationCalendarModalProps {
  isOpen: boolean;
  onClose: () => void;
  locations: Record<string, Location>;
  initialLocation?: Location | null;
  schedules: Schedule[];
  trucks: Record<string, Truck>;
}

export function PrintableLocationCalendarModal({
  isOpen,
  onClose,
  locations,
  initialLocation,
  schedules,
  trucks
}: PrintableLocationCalendarModalProps) {
  const [selectedLocationId, setSelectedLocationId] = useState<string>(initialLocation?.id || 'ALL');
  const [viewMode, setViewMode] = useState<'monthly' | 'weekly'>('monthly');
  const [currentDate, setCurrentDate] = useState<Date>(() => new Date());
  const [exportingPdf, setExportingPdf] = useState(false);
  const [exportingImage, setExportingImage] = useState(false);
  const [showSharePanel, setShowSharePanel] = useState(false);
  const [copiedSummary, setCopiedSummary] = useState(false);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);

  const printableRef = useRef<HTMLDivElement>(null);

  // Sync initialLocation when modal opens
  useEffect(() => {
    if (isOpen) {
      if (initialLocation?.id) {
        setSelectedLocationId(initialLocation.id);
      } else {
        const allLocs = Object.values(locations).filter(l => !l.isArchived);
        if (allLocs.length > 0 && selectedLocationId === 'ALL') {
          setSelectedLocationId(allLocs[0].id);
        }
      }
    }
  }, [isOpen, initialLocation]);

  const activeLocationsList = useMemo(() => {
    return Object.values(locations)
      .filter(l => !l.isArchived)
      .sort((a, b) => a.name.localeCompare(b.name));
  }, [locations]);

  const activeLocation: Location | null = useMemo(() => {
    if (selectedLocationId === 'ALL') return null;
    return locations[selectedLocationId] || null;
  }, [locations, selectedLocationId]);

  const filteredSchedules = useMemo(() => {
    return schedules
      .filter(s => {
        if (s.status === 'cancelled' || s.status === 'rejected') return false;
        if (selectedLocationId !== 'ALL' && s.locationId !== selectedLocationId) return false;
        return true;
      })
      .sort((a, b) => (a.date + a.startTime).localeCompare(b.date + b.startTime));
  }, [schedules, selectedLocationId]);

  const schedulesByDate = useMemo(() => {
    const map: Record<string, Schedule[]> = {};
    filteredSchedules.forEach(s => {
      if (!map[s.date]) map[s.date] = [];
      map[s.date].push(s);
    });
    return map;
  }, [filteredSchedules]);

  // Navigation helpers
  const handlePrev = () => {
    if (viewMode === 'monthly') {
      setCurrentDate(prev => new Date(prev.getFullYear(), prev.getMonth() - 1, 1));
    } else {
      setCurrentDate(prev => {
        const d = new Date(prev);
        d.setDate(d.getDate() - 7);
        return d;
      });
    }
  };

  const handleNext = () => {
    if (viewMode === 'monthly') {
      setCurrentDate(prev => new Date(prev.getFullYear(), prev.getMonth() + 1, 1));
    } else {
      setCurrentDate(prev => {
        const d = new Date(prev);
        d.setDate(d.getDate() + 7);
        return d;
      });
    }
  };

  const handleToday = () => {
    setCurrentDate(new Date());
  };

  // Monthly grid calculation
  const year = currentDate.getFullYear();
  const month = currentDate.getMonth();
  const monthLabel = currentDate.toLocaleDateString('en-US', { month: 'long', year: 'numeric' });

  const monthlyCells = useMemo(() => {
    const firstDayOfWeek = new Date(year, month, 1).getDay();
    const daysInMonth = new Date(year, month + 1, 0).getDate();
    const prevMonthDays = new Date(year, month, 0).getDate();

    const cells: {
      dateStr: string;
      dayNum: number;
      isCurrentMonth: boolean;
      daySchedules: Schedule[];
    }[] = [];

    for (let i = firstDayOfWeek - 1; i >= 0; i--) {
      const dayNum = prevMonthDays - i;
      const d = new Date(year, month - 1, dayNum);
      const y = d.getFullYear();
      const m = String(d.getMonth() + 1).padStart(2, '0');
      const dayPadded = String(d.getDate()).padStart(2, '0');
      const dateStr = `${y}-${m}-${dayPadded}`;
      cells.push({
        dateStr,
        dayNum,
        isCurrentMonth: false,
        daySchedules: schedulesByDate[dateStr] || []
      });
    }

    for (let d = 1; d <= daysInMonth; d++) {
      const m = String(month + 1).padStart(2, '0');
      const dayPadded = String(d).padStart(2, '0');
      const dateStr = `${year}-${m}-${dayPadded}`;
      cells.push({
        dateStr,
        dayNum: d,
        isCurrentMonth: true,
        daySchedules: schedulesByDate[dateStr] || []
      });
    }

    const remaining = (7 - (cells.length % 7)) % 7;
    for (let i = 1; i <= remaining; i++) {
      const d = new Date(year, month + 1, i);
      const y = d.getFullYear();
      const m = String(d.getMonth() + 1).padStart(2, '0');
      const dayPadded = String(d.getDate()).padStart(2, '0');
      const dateStr = `${y}-${m}-${dayPadded}`;
      cells.push({
        dateStr,
        dayNum: i,
        isCurrentMonth: false,
        daySchedules: schedulesByDate[dateStr] || []
      });
    }

    return cells;
  }, [year, month, schedulesByDate]);

  // Weekly days calculation (Sunday - Saturday)
  const weeklyDays = useMemo(() => {
    const startOfWeek = new Date(currentDate);
    startOfWeek.setDate(currentDate.getDate() - currentDate.getDay());

    const days: {
      dateStr: string;
      dayName: string;
      shortDate: string;
      daySchedules: Schedule[];
    }[] = [];

    for (let i = 0; i < 7; i++) {
      const d = new Date(startOfWeek);
      d.setDate(startOfWeek.getDate() + i);
      const y = d.getFullYear();
      const m = String(d.getMonth() + 1).padStart(2, '0');
      const dayPadded = String(d.getDate()).padStart(2, '0');
      const dateStr = `${y}-${m}-${dayPadded}`;
      days.push({
        dateStr,
        dayName: d.toLocaleDateString('en-US', { weekday: 'long' }),
        shortDate: d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' }),
        daySchedules: schedulesByDate[dateStr] || []
      });
    }

    return days;
  }, [currentDate, schedulesByDate]);

  const weekRangeLabel = useMemo(() => {
    if (weeklyDays.length === 0) return '';
    return `${weeklyDays[0].shortDate} – ${weeklyDays[6].shortDate}, ${currentDate.getFullYear()}`;
  }, [weeklyDays, currentDate]);

  const periodTitle = viewMode === 'monthly' ? monthLabel : `Week of ${weekRangeLabel}`;
  const locationTitle = activeLocation ? activeLocation.name : 'All Food Truck Locations';
  const safeFileName = `${locationTitle.replace(/[^a-z0-9]+/gi, '-')}-${periodTitle.replace(/[^a-z0-9]+/gi, '-')}`;

  // 1. Print via Browser Print Dialog
  const handlePrint = () => {
    window.print();
  };

  // 2. Download PDF
  const handleDownloadPdf = async () => {
    if (!printableRef.current) return;
    setExportingPdf(true);
    setStatusMessage('Generating high-resolution PDF calendar...');
    try {
      const dataUrl = await toPng(printableRef.current, {
        quality: 0.98,
        pixelRatio: 2,
        backgroundColor: '#ffffff'
      });

      const pdf = new jsPDF({
        orientation: 'landscape',
        unit: 'pt',
        format: 'letter'
      });

      const pageWidth = pdf.internal.pageSize.getWidth();
      const pageHeight = pdf.internal.pageSize.getHeight();
      const margin = 24;
      const availWidth = pageWidth - margin * 2;
      const availHeight = pageHeight - margin * 2;

      const imgProps = pdf.getImageProperties(dataUrl);
      const ratio = Math.min(availWidth / imgProps.width, availHeight / imgProps.height);
      const renderW = imgProps.width * ratio;
      const renderH = imgProps.height * ratio;
      const offsetX = margin + (availWidth - renderW) / 2;
      const offsetY = margin + (availHeight - renderH) / 2;

      pdf.addImage(dataUrl, 'PNG', offsetX, offsetY, renderW, renderH);
      pdf.save(`${safeFileName}.pdf`);
      setStatusMessage('PDF downloaded successfully!');
      setTimeout(() => setStatusMessage(null), 3000);
    } catch (err) {
      console.error('PDF generation failed:', err);
      setStatusMessage('Could not generate PDF. Try using the Print button and choosing "Save as PDF".');
      setTimeout(() => setStatusMessage(null), 4000);
    } finally {
      setExportingPdf(false);
    }
  };

  // 3. Save Image (PNG)
  const handleDownloadImage = async () => {
    if (!printableRef.current) return;
    setExportingImage(true);
    setStatusMessage('Rendering PNG calendar image...');
    try {
      const dataUrl = await toPng(printableRef.current, {
        quality: 0.98,
        pixelRatio: 2,
        backgroundColor: '#ffffff'
      });
      const link = document.createElement('a');
      link.download = `${safeFileName}.png`;
      link.href = dataUrl;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      setStatusMessage('PNG image downloaded!');
      setTimeout(() => setStatusMessage(null), 3000);
    } catch (err) {
      console.error('Image export failed:', err);
      setStatusMessage('Failed to export image.');
      setTimeout(() => setStatusMessage(null), 3000);
    } finally {
      setExportingImage(false);
    }
  };

  // Build plain-text schedule summary for Email / Copy / Share
  const scheduleShareSummary = useMemo(() => {
    const lines: string[] = [];
    lines.push(`${locationTitle} — Food Truck Schedule (${periodTitle})`);
    if (activeLocation?.address) {
      lines.push(`Address: ${activeLocation.address}`);
    }
    lines.push('');

    const relevantDays =
      viewMode === 'monthly'
        ? monthlyCells.filter(c => c.isCurrentMonth && c.daySchedules.length > 0)
        : weeklyDays.filter(d => d.daySchedules.length > 0);

    if (relevantDays.length === 0) {
      lines.push('No food truck shifts currently scheduled for this period.');
    } else {
      relevantDays.forEach(d => {
        const dateHeading = new Date(`${d.dateStr}T00:00:00`).toLocaleDateString('en-US', {
          weekday: 'short',
          month: 'short',
          day: 'numeric'
        });
        const items = d.daySchedules.map(s => {
          const tName = trucks[s.truckId]?.name || 'Food Truck';
          const locSuffix = selectedLocationId === 'ALL' && locations[s.locationId] ? ` @ ${locations[s.locationId].name}` : '';
          const spotSuffix = s.spotNumber ? ` (Spot #${s.spotNumber})` : '';
          return `  • ${tName}${locSuffix}${spotSuffix}: ${formatTimeRange12h(s.startTime, s.endTime)}`;
        });
        lines.push(`${dateHeading}:`);
        lines.push(...items);
      });
    }

    lines.push('');
    lines.push(`View Live Map & Menus: ${typeof window !== 'undefined' ? window.location.origin : ''}/locations`);
    return lines.join('\n');
  }, [locationTitle, periodTitle, activeLocation, viewMode, monthlyCells, weeklyDays, trucks, selectedLocationId, locations]);

  const handleNativeShareOrToggle = async () => {
    if (typeof navigator !== 'undefined' && navigator.share) {
      try {
        await navigator.share({
          title: `${locationTitle} Food Truck Schedule (${periodTitle})`,
          text: scheduleShareSummary,
          url: `${window.location.origin}/locations`
        });
        return;
      } catch {
        // User cancelled or share failed, show share panel
      }
    }
    setShowSharePanel(prev => !prev);
  };

  const handleCopySchedule = () => {
    navigator.clipboard.writeText(scheduleShareSummary);
    setCopiedSummary(true);
    setStatusMessage('Schedule copied to clipboard!');
    setTimeout(() => {
      setCopiedSummary(false);
      setStatusMessage(null);
    }, 3000);
  };

  const mailtoHref = useMemo(() => {
    const subject = encodeURIComponent(`${locationTitle} — Food Truck Calendar (${periodTitle})`);
    const body = encodeURIComponent(scheduleShareSummary);
    return `mailto:?subject=${subject}&body=${body}`;
  }, [locationTitle, periodTitle, scheduleShareSummary]);

  if (!isOpen || typeof document === 'undefined') return null;

  return createPortal(
    <div
      className="fixed inset-0 z-[99995] bg-slate-950/80 backdrop-blur-sm flex items-center justify-center p-2 sm:p-4 overflow-y-auto print:bg-white print:p-0"
      onClick={onClose}
    >
      {/* Print media rule to isolate the printable calendar sheet */}
      <style>{`
        @media print {
          body * {
            visibility: hidden !important;
          }
          #printable-location-calendar-sheet,
          #printable-location-calendar-sheet * {
            visibility: visible !important;
          }
          #printable-location-calendar-sheet {
            position: absolute !important;
            left: 0 !important;
            top: 0 !important;
            width: 100% !important;
            margin: 0 !important;
            padding: 16px !important;
            box-shadow: none !important;
            border: none !important;
            background: #ffffff !important;
            color: #0f172a !important;
          }
        }
      `}</style>

      <div
        className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl shadow-2xl w-full max-w-6xl max-h-[94vh] flex flex-col overflow-hidden print:max-h-none print:border-none print:shadow-none"
        onClick={e => e.stopPropagation()}
      >
        {/* Top Action & Filter Toolbar (Hidden in print) */}
        <div className="p-4 sm:p-5 bg-slate-900 text-white border-b border-slate-800 flex flex-col gap-3 print:hidden">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <div className="p-2.5 bg-amber-500 text-slate-950 rounded-2xl shadow-xs">
                <CalendarIcon className="w-5 h-5" />
              </div>
              <div>
                <h2 className="text-lg sm:text-xl font-black tracking-tight text-white">
                  Printable Location Schedule Calendar
                </h2>
                <p className="text-xs text-slate-400">
                  Switch between Monthly &amp; Weekly views, then Print, Download PDF, Save PNG Image, or Email/Share.
                </p>
              </div>
            </div>

            {/* Export & Share Buttons */}
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={handlePrint}
                className="px-3.5 py-2 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-black text-xs flex items-center gap-1.5 shadow-sm transition cursor-pointer"
              >
                <Printer className="w-4 h-4" />
                <span>Print</span>
              </button>

              <button
                type="button"
                onClick={handleDownloadPdf}
                disabled={exportingPdf}
                className="px-3.5 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 disabled:opacity-50 text-white font-black text-xs flex items-center gap-1.5 shadow-sm transition cursor-pointer"
              >
                {exportingPdf ? <Loader2 className="w-4 h-4 animate-spin" /> : <FileDown className="w-4 h-4" />}
                <span>PDF Output</span>
              </button>

              <button
                type="button"
                onClick={handleDownloadImage}
                disabled={exportingImage}
                className="px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-white font-black text-xs flex items-center gap-1.5 shadow-sm transition cursor-pointer"
              >
                {exportingImage ? <Loader2 className="w-4 h-4 animate-spin" /> : <ImageIcon className="w-4 h-4" />}
                <span>Image (PNG)</span>
              </button>

              <button
                type="button"
                onClick={handleNativeShareOrToggle}
                className="px-3.5 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-200 font-bold text-xs flex items-center gap-1.5 transition cursor-pointer"
              >
                <Share2 className="w-4 h-4 text-amber-400" />
                <span>Email / Share</span>
              </button>

              <button
                type="button"
                onClick={onClose}
                className="p-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-400 hover:text-white transition cursor-pointer"
                aria-label="Close calendar modal"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
          </div>

          {/* Filter & Period Controls Bar */}
          <div className="pt-2 border-t border-slate-800 flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2">
              {/* Location Selector */}
              <div className="flex items-center gap-1.5">
                <MapPin className="w-4 h-4 text-amber-400 shrink-0" />
                <select
                  value={selectedLocationId}
                  onChange={e => setSelectedLocationId(e.target.value)}
                  className="bg-slate-800 border border-slate-700 text-white text-xs font-bold rounded-xl px-3 py-2 focus:outline-none focus:ring-2 focus:ring-amber-400 cursor-pointer"
                >
                  <option value="ALL">All Locations ({activeLocationsList.length})</option>
                  {activeLocationsList.map(loc => (
                    <option key={loc.id} value={loc.id}>
                      {loc.name} ({loc.city || 'Bellevue'})
                    </option>
                  ))}
                </select>
              </div>

              {/* Monthly vs Weekly Toggle */}
              <div className="inline-flex bg-slate-800 p-1 rounded-xl border border-slate-700">
                <button
                  type="button"
                  onClick={() => setViewMode('monthly')}
                  className={`px-3 py-1 rounded-lg text-xs font-black transition cursor-pointer ${
                    viewMode === 'monthly'
                      ? 'bg-amber-500 text-slate-950 shadow-2xs'
                      : 'text-slate-300 hover:text-white'
                  }`}
                >
                  Monthly Calendar
                </button>
                <button
                  type="button"
                  onClick={() => setViewMode('weekly')}
                  className={`px-3 py-1 rounded-lg text-xs font-black transition cursor-pointer ${
                    viewMode === 'weekly'
                      ? 'bg-amber-500 text-slate-950 shadow-2xs'
                      : 'text-slate-300 hover:text-white'
                  }`}
                >
                  Weekly View
                </button>
              </div>
            </div>

            {/* Period Navigation */}
            <div className="flex items-center gap-1.5 bg-slate-800 p-1 rounded-xl border border-slate-700">
              <button
                type="button"
                onClick={handlePrev}
                className="px-2.5 py-1 hover:bg-slate-700 rounded-lg text-xs font-bold text-slate-200 flex items-center gap-1 cursor-pointer"
              >
                <ChevronLeft className="w-3.5 h-3.5 text-amber-400" />
                <span>Prev</span>
              </button>
              <button
                type="button"
                onClick={handleToday}
                className="px-3 py-1 bg-amber-500 hover:bg-amber-400 text-slate-950 rounded-lg text-xs font-black cursor-pointer"
              >
                Today
              </button>
              <button
                type="button"
                onClick={handleNext}
                className="px-2.5 py-1 hover:bg-slate-700 rounded-lg text-xs font-bold text-slate-200 flex items-center gap-1 cursor-pointer"
              >
                <span>Next</span>
                <ChevronRight className="w-3.5 h-3.5 text-amber-400" />
              </button>
            </div>
          </div>

          {/* Email / Share Drawer */}
          {showSharePanel && (
            <div className="p-3.5 bg-slate-950 border border-slate-800 rounded-2xl flex flex-wrap items-center justify-between gap-3 animate-in fade-in">
              <div className="text-xs text-slate-300">
                <span className="font-bold text-white block">Share or Email {locationTitle} Schedule</span>
                <span>Send a formatted text schedule via email or copy it to share with your team or building tenants.</span>
              </div>
              <div className="flex items-center gap-2">
                <a
                  href={mailtoHref}
                  className="px-3.5 py-2 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-black text-xs flex items-center gap-1.5 shadow-xs"
                >
                  <Mail className="w-3.5 h-3.5" />
                  <span>Open in Email App</span>
                </a>
                <button
                  type="button"
                  onClick={handleCopySchedule}
                  className="px-3.5 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-700 text-white font-bold text-xs flex items-center gap-1.5 cursor-pointer"
                >
                  {copiedSummary ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5 text-amber-400" />}
                  <span>{copiedSummary ? 'Copied Schedule!' : 'Copy Schedule Text'}</span>
                </button>
              </div>
            </div>
          )}

          {statusMessage && (
            <div className="px-3 py-1.5 rounded-xl bg-emerald-500/20 border border-emerald-500/40 text-emerald-300 text-xs font-bold">
              {statusMessage}
            </div>
          )}
        </div>

        {/* Scrollable Printable Sheet Canvas */}
        <div className="flex-1 overflow-y-auto p-4 sm:p-6 bg-slate-100 dark:bg-slate-950 print:p-0 print:bg-white">
          <div
            id="printable-location-calendar-sheet"
            ref={printableRef}
            className="bg-white text-slate-900 rounded-2xl border border-slate-200 p-6 shadow-md max-w-5xl mx-auto space-y-5"
          >
            {/* Sheet Header */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b-2 border-slate-900 pb-4">
              <div>
                <div className="flex items-center gap-2">
                  <span className="px-2.5 py-0.5 rounded-md bg-amber-500 text-slate-950 text-[10px] font-black uppercase tracking-wider">
                    {viewMode === 'monthly' ? 'Monthly Schedule' : 'Weekly Schedule'}
                  </span>
                  <span className="text-xs font-bold text-slate-500 uppercase tracking-wider">
                    Bellevue Food Trucks Collective
                  </span>
                </div>
                <h1 className="text-2xl sm:text-3xl font-black tracking-tight text-slate-900 mt-1">
                  {locationTitle}
                </h1>
                {activeLocation?.address && (
                  <p className="text-xs font-semibold text-slate-600 flex items-center gap-1 mt-0.5">
                    <MapPin className="w-3.5 h-3.5 text-amber-600 shrink-0" />
                    <span>{activeLocation.address}</span>
                  </p>
                )}
              </div>

              <div className="text-left sm:text-right">
                <div className="text-lg sm:text-xl font-black text-indigo-950">{periodTitle}</div>
                <div className="text-[11px] font-semibold text-slate-500">
                  Live Menus &amp; Updates: {typeof window !== 'undefined' ? window.location.host : 'bellevuefoodtrucks.com'}
                </div>
              </div>
            </div>

            {/* MONTHLY VIEW GRID */}
            {viewMode === 'monthly' ? (
              <div className="w-full">
                <div className="grid grid-cols-7 border-t border-l border-slate-300 bg-slate-900 text-white text-center text-xs font-black uppercase tracking-wider">
                  {['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].map(day => (
                    <div key={day} className="py-2 border-r border-b border-slate-300">
                      {day}
                    </div>
                  ))}
                </div>

                <div className="grid grid-cols-7 border-l border-slate-300">
                  {monthlyCells.map(cell => (
                    <div
                      key={cell.dateStr}
                      className={`min-h-[108px] p-2 border-r border-b border-slate-300 flex flex-col justify-between ${
                        cell.isCurrentMonth ? 'bg-white' : 'bg-slate-50/70 text-slate-400'
                      }`}
                    >
                      <div className="flex items-center justify-between mb-1">
                        <span
                          className={`text-xs font-black ${
                            cell.isCurrentMonth ? 'text-slate-900' : 'text-slate-400'
                          }`}
                        >
                          {cell.dayNum}
                        </span>
                        {cell.daySchedules.length > 0 && (
                          <span className="text-[9px] font-extrabold px-1.5 py-0.2 rounded bg-amber-100 text-amber-900">
                            {cell.daySchedules.length} {cell.daySchedules.length === 1 ? 'truck' : 'trucks'}
                          </span>
                        )}
                      </div>

                      <div className="space-y-1 flex-1">
                        {cell.daySchedules.map(s => {
                          const trk = trucks[s.truckId];
                          const loc = locations[s.locationId];
                          return (
                            <div
                              key={s.id}
                              className="p-1.5 rounded-lg bg-slate-50 border border-slate-200 text-left space-y-0.5"
                            >
                              <div className="text-[11px] font-black text-slate-900 leading-tight truncate">
                                {trk?.name || 'Food Truck'}
                              </div>
                              {selectedLocationId === 'ALL' && loc && (
                                <div className="text-[9px] font-bold text-indigo-700 truncate">
                                  📍 {loc.name}
                                </div>
                              )}
                              <div className="text-[9px] font-bold text-amber-800 flex items-center gap-1">
                                <Clock className="w-2.5 h-2.5 shrink-0" />
                                <span className="truncate">{formatTimeRange12h(s.startTime, s.endTime)}</span>
                              </div>
                              {s.spotNumber && (
                                <div className="text-[9px] font-semibold text-slate-500">
                                  Spot #{s.spotNumber}
                                </div>
                              )}
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            ) : (
              /* WEEKLY VIEW TABLE / CARDS */
              <div className="grid grid-cols-1 md:grid-cols-7 border-t border-l border-slate-300">
                {weeklyDays.map(day => (
                  <div
                    key={day.dateStr}
                    className="border-r border-b border-slate-300 flex flex-col min-h-[260px] bg-white"
                  >
                    <div className="p-2.5 bg-slate-900 text-white border-b border-slate-300">
                      <div className="text-xs font-black uppercase tracking-wider text-amber-400">
                        {day.dayName}
                      </div>
                      <div className="text-sm font-black text-white">{day.shortDate}</div>
                    </div>

                    <div className="p-2.5 space-y-2 flex-1">
                      {day.daySchedules.length === 0 ? (
                        <div className="text-[11px] text-slate-400 italic py-4 text-center">
                          No trucks scheduled
                        </div>
                      ) : (
                        day.daySchedules.map(s => {
                          const trk = trucks[s.truckId];
                          const loc = locations[s.locationId];
                          return (
                            <div
                              key={s.id}
                              className="p-2.5 rounded-xl bg-amber-50/70 border border-amber-200 space-y-1"
                            >
                              <div className="flex items-start justify-between gap-1">
                                <span className="text-xs font-black text-slate-900 leading-snug">
                                  {trk?.name || 'Food Truck'}
                                </span>
                                {s.spotNumber && (
                                  <span className="px-1.5 py-0.5 rounded bg-amber-500 text-slate-950 text-[9px] font-black shrink-0">
                                    #{s.spotNumber}
                                  </span>
                                )}
                              </div>
                              {trk?.cuisine && (
                                <div className="text-[10px] font-bold text-slate-600">
                                  {trk.cuisine}
                                </div>
                              )}
                              {selectedLocationId === 'ALL' && loc && (
                                <div className="text-[10px] font-bold text-indigo-700">
                                  📍 {loc.name}
                                </div>
                              )}
                              <div className="text-[11px] font-extrabold text-amber-900 flex items-center gap-1 pt-0.5">
                                <Clock className="w-3 h-3 text-amber-600 shrink-0" />
                                <span>{formatTimeRange12h(s.startTime, s.endTime)}</span>
                              </div>
                            </div>
                          );
                        })
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}

            {/* Sheet Footer */}
            <div className="pt-3 border-t border-slate-200 flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-500 font-semibold">
              <div className="flex items-center gap-1.5">
                <TruckIcon className="w-3.5 h-3.5 text-amber-600" />
                <span>Schedules subject to weather &amp; operator updates. Scan truck window QR codes on-site for live menus.</span>
              </div>
              <span>Generated {new Date().toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })}</span>
            </div>
          </div>
        </div>
      </div>
    </div>,
    document.body
  );
}
