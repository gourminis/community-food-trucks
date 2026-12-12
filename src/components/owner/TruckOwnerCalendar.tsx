import React, { useState, useEffect, useMemo } from 'react';
import { 
  Calendar as CalendarIcon, 
  Clock, 
  MapPin, 
  Truck, 
  DollarSign, 
  Users, 
  Sparkles, 
  ChevronLeft, 
  ChevronRight, 
  CheckCircle2, 
  UtensilsCrossed, 
  CalendarCheck,
  ExternalLink,
  Filter,
  Layers,
  Search
} from 'lucide-react';
import { CateringRequest, CateringBid, Schedule, BookingRequest } from '../../types';
import { cateringService, isBidAcceptedOrAwarded } from '../../services/cateringService';
import { useSchedules } from '../../hooks/useFirestore';

export interface TruckOwnerCalendarProps {
  truckId?: string;
  truckName?: string;
  onSelectEvent?: (event: MergedCalendarEvent) => void;
}

export interface MergedCalendarEvent {
  id: string;
  type: 'public_spot' | 'private_catering';
  title: string;
  date: string; // YYYY-MM-DD
  timeSlot: string;
  locationName: string;
  address?: string;
  clientName?: string;
  headcount?: number;
  amount?: number;
  status: string;
  raw: any;
}

export function TruckOwnerCalendar({
  truckId = 'truck-1',
  truckName = 'My Food Truck',
  onSelectEvent
}: TruckOwnerCalendarProps) {
  const [currentDate, setCurrentDate] = useState<Date>(new Date());
  const [viewMode, setViewMode] = useState<'month' | 'agenda'>('month');
  const [filterType, setFilterType] = useState<'ALL' | 'PUBLIC' | 'CATERING'>('ALL');
  const [searchQuery, setSearchQuery] = useState<string>('');

  // Fetch schedules (public spot bookings)
  const { data: schedules = [], loading: schedulesLoading } = useSchedules(truckId);

  // Fetch catering requests & bids
  const [cateringRequests, setCateringRequests] = useState<CateringRequest[]>([]);
  const [bids, setBids] = useState<CateringBid[]>([]);
  const [loadingCatering, setLoadingCatering] = useState<boolean>(true);

  useEffect(() => {
    let isMounted = true;
    async function loadCateringData() {
      try {
        const [reqs, allBids] = await Promise.all([
          cateringService.getAllRequests(),
          cateringService.getAllBids()
        ]);
        if (isMounted) {
          setCateringRequests(reqs);
          setBids(allBids);
          setLoadingCatering(false);
        }
      } catch (err) {
        console.warn('Failed to load catering events for calendar:', err);
        if (isMounted) setLoadingCatering(false);
      }
    }
    loadCateringData();

    // Subscribe to live updates
    const unsub = cateringService.subscribeToRequests((updated) => {
      if (isMounted) setCateringRequests(updated);
    });

    return () => {
      isMounted = false;
      if (typeof unsub === 'function') unsub();
    };
  }, []);

  // Merge public spot bookings and approved private catering events
  const mergedEvents = useMemo(() => {
    const list: MergedCalendarEvent[] = [];

    // 1. Map public spot bookings / schedules
    schedules.forEach((s: any) => {
      const dateStr = s.date || (s.createdAt as any)?.toDate?.().toISOString().split('T')[0] || '';
      if (!dateStr) return;

      list.push({
        id: `public_${s.id}`,
        type: 'public_spot',
        title: s.shiftName || `Parking Spot #${s.stallNumber || 1}`,
        date: dateStr,
        timeSlot: `${s.startTime || '11:00'} - ${s.endTime || '14:30'}`,
        locationName: s.locationName || 'Bellevue Hub',
        amount: s.dailyFee || 0,
        status: s.status || 'approved',
        raw: s
      });
    });

    // 2. Map private catering events for this truck EXCLUSIVELY when its bid status is Accepted or Awarded
    cateringRequests.forEach(req => {
      const reqStatusUpper = String(req.status || '').toUpperCase();
      if (reqStatusUpper === 'CANCELLED' || reqStatusUpper === 'DECLINED') return;

      const winningBid = bids.find(
        b =>
          b.requestId === req.id &&
          b.truckId === truckId &&
          isBidAcceptedOrAwarded(b.status)
      );

      if (winningBid) {
        const dateStr = req.serviceStartTime ? req.serviceStartTime.split('T')[0] : '';
        if (!dateStr) return;

        list.push({
          id: `catering_${req.id}`,
          type: 'private_catering',
          title: req.eventType || 'Private Catering Event',
          date: dateStr,
          timeSlot: req.serviceStartTime ? `${req.serviceStartTime.split('T')[1]?.substring(0, 5) || '11:00'}` : 'Full Day',
          locationName: req.eventAddress || 'Client Venue',
          address: req.eventAddress,
          clientName: req.clientName,
          headcount: req.headcount,
          amount: winningBid.totalBidAmount,
          status: 'awarded',
          raw: { req, bid: winningBid }
        });
      }
    });

    return list.sort((a, b) => a.date.localeCompare(b.date));
  }, [schedules, cateringRequests, bids, truckId]);

  // Filter events
  const filteredEvents = useMemo(() => {
    return mergedEvents.filter(ev => {
      if (filterType === 'PUBLIC' && ev.type !== 'public_spot') return false;
      if (filterType === 'CATERING' && ev.type !== 'private_catering') return false;
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        const matchesTitle = ev.title.toLowerCase().includes(q);
        const matchesLoc = ev.locationName.toLowerCase().includes(q);
        const matchesClient = ev.clientName?.toLowerCase().includes(q) || false;
        if (!matchesTitle && !matchesLoc && !matchesClient) return false;
      }
      return true;
    });
  }, [mergedEvents, filterType, searchQuery]);

  // Month Grid Computation
  const year = currentDate.getFullYear();
  const month = currentDate.getMonth();

  const daysInMonth = new Date(year, month + 1, 0).getDate();
  const firstDayIndex = new Date(year, month, 1).getDay();

  const monthNames = [
    'January', 'February', 'March', 'April', 'May', 'June', 
    'July', 'August', 'September', 'October', 'November', 'December'
  ];

  const handlePrevMonth = () => {
    setCurrentDate(new Date(year, month - 1, 1));
  };

  const handleNextMonth = () => {
    setCurrentDate(new Date(year, month + 1, 1));
  };

  return (
    <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl shadow-xl overflow-hidden">
      {/* Header Controls */}
      <div className="p-4 sm:p-6 bg-slate-900 text-white flex flex-col md:flex-row md:items-center md:justify-between gap-4 border-b border-slate-800">
        <div className="flex items-center gap-3">
          <div className="w-12 h-12 rounded-2xl bg-amber-500/20 text-amber-400 border border-amber-500/30 flex items-center justify-center shrink-0">
            <CalendarCheck className="w-6 h-6" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <span className="text-xs font-black uppercase tracking-wider text-amber-300">
                Unified Operations Calendar
              </span>
              <span className="text-[10px] bg-emerald-500/20 text-emerald-300 border border-emerald-500/30 px-2 py-0.5 rounded-full font-bold">
                Merged Public & Private
              </span>
            </div>
            <h2 className="text-xl sm:text-2xl font-black text-white tracking-tight mt-0.5">
              {truckName} Schedule
            </h2>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {/* Search Box */}
          <div className="relative">
            <Search className="w-3.5 h-3.5 absolute left-3 top-2.5 text-slate-400" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search events..."
              className="bg-slate-800 border border-slate-700 rounded-xl pl-8 pr-3 py-1.5 text-xs text-white placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-amber-500"
            />
          </div>

          {/* Filter Toggle */}
          <div className="flex items-center bg-slate-800 border border-slate-700 rounded-xl p-1 text-xs font-bold">
            {(['ALL', 'PUBLIC', 'CATERING'] as const).map(f => (
              <button
                key={f}
                onClick={() => setFilterType(f)}
                className={`px-3 py-1 rounded-lg transition-all cursor-pointer ${
                  filterType === f ? 'bg-amber-500 text-slate-950 font-black' : 'text-slate-300 hover:text-white'
                }`}
              >
                {f === 'ALL' ? 'All Events' : f === 'PUBLIC' ? '📍 Public Spots' : '🍽️ Private Catering'}
              </button>
            ))}
          </div>

          {/* View Mode Toggle */}
          <div className="flex items-center bg-slate-800 border border-slate-700 rounded-xl p-1 text-xs font-bold">
            <button
              onClick={() => setViewMode('month')}
              className={`px-3 py-1 rounded-lg transition-all cursor-pointer ${viewMode === 'month' ? 'bg-indigo-600 text-white' : 'text-slate-300'}`}
            >
              Month
            </button>
            <button
              onClick={() => setViewMode('agenda')}
              className={`px-3 py-1 rounded-lg transition-all cursor-pointer ${viewMode === 'agenda' ? 'bg-indigo-600 text-white' : 'text-slate-300'}`}
            >
              Agenda
            </button>
          </div>
        </div>
      </div>

      {/* Month Navigation & Title Bar */}
      <div className="p-4 bg-slate-50 dark:bg-slate-800/50 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
        <h3 className="text-base sm:text-lg font-black text-slate-900 dark:text-white font-serif">
          {monthNames[month]} {year}
        </h3>
        <div className="flex items-center gap-1.5">
          <button
            onClick={() => setCurrentDate(new Date())}
            className="px-3 py-1.5 bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 text-xs font-bold rounded-xl transition-colors cursor-pointer"
          >
            Today
          </button>
          <button
            onClick={handlePrevMonth}
            className="p-1.5 bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 rounded-xl transition-colors cursor-pointer"
          >
            <ChevronLeft className="w-4 h-4" />
          </button>
          <button
            onClick={handleNextMonth}
            className="p-1.5 bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 rounded-xl transition-colors cursor-pointer"
          >
            <ChevronRight className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Main Calendar Body */}
      {viewMode === 'month' ? (
        <div className="p-4">
          {/* Weekday Headers */}
          <div className="grid grid-cols-7 gap-2 text-center text-[11px] font-black text-slate-400 uppercase tracking-wider mb-2">
            {['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].map(d => (
              <div key={d} className="py-1">{d}</div>
            ))}
          </div>

          {/* Month Grid Cells */}
          <div className="grid grid-cols-7 gap-2 auto-rows-fr">
            {/* Blank padding for start of month */}
            {Array.from({ length: firstDayIndex }).map((_, idx) => (
              <div key={`blank-${idx}`} className="min-h-[100px] bg-slate-50/50 dark:bg-slate-900/30 rounded-2xl border border-slate-100 dark:border-slate-800/40 opacity-40" />
            ))}

            {/* Days of the Month */}
            {Array.from({ length: daysInMonth }).map((_, idx) => {
              const dayNum = idx + 1;
              const monthStr = String(month + 1).padStart(2, '0');
              const dayStr = String(dayNum).padStart(2, '0');
              const isoDate = `${year}-${monthStr}-${dayStr}`;

              const dayEvents = filteredEvents.filter(ev => ev.date === isoDate);
              const isToday = new Date().toISOString().split('T')[0] === isoDate;

              return (
                <div
                  key={isoDate}
                  className={`min-h-[110px] p-2 rounded-2xl border transition-all flex flex-col justify-between ${
                    isToday
                      ? 'bg-amber-50/40 dark:bg-amber-950/20 border-amber-400 ring-2 ring-amber-400/30 shadow-sm'
                      : 'bg-white dark:bg-slate-900/80 border-slate-200 dark:border-slate-800 hover:border-slate-300'
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <span className={`text-xs font-black font-mono px-1.5 py-0.5 rounded-lg ${
                      isToday ? 'bg-amber-500 text-slate-950' : 'text-slate-700 dark:text-slate-300'
                    }`}>
                      {dayNum}
                    </span>
                    {dayEvents.length > 0 && (
                      <span className="text-[9px] font-bold px-1.5 py-0.2 rounded-full bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400">
                        {dayEvents.length} event{dayEvents.length > 1 ? 's' : ''}
                      </span>
                    )}
                  </div>

                  {/* Day Events Stack */}
                  <div className="space-y-1.5 mt-1.5 overflow-y-auto max-h-[85px] custom-scrollbar">
                    {dayEvents.map(ev => {
                      const isCatering = ev.type === 'private_catering';
                      return (
                        <div
                          key={ev.id}
                          onClick={() => onSelectEvent && onSelectEvent(ev)}
                          className={`p-1.5 rounded-xl text-[10px] font-bold cursor-pointer transition-transform hover:scale-[1.02] shadow-2xs border truncate ${
                            isCatering
                              ? 'bg-indigo-50 dark:bg-indigo-950/80 text-indigo-900 dark:text-indigo-200 border-indigo-200 dark:border-indigo-800'
                              : 'bg-emerald-50 dark:bg-emerald-950/80 text-emerald-900 dark:text-emerald-200 border-emerald-200 dark:border-emerald-800'
                          }`}
                          title={`${ev.title} at ${ev.locationName}`}
                        >
                          <div className="flex items-center gap-1 truncate">
                            <span>{isCatering ? '🍽️' : '📍'}</span>
                            <span className="truncate">{ev.title}</span>
                          </div>
                          <div className="text-[9px] opacity-80 truncate font-mono mt-0.5">
                            {ev.locationName}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      ) : (
        /* Agenda View List */
        <div className="p-6 divide-y divide-slate-100 dark:divide-slate-800">
          {filteredEvents.length === 0 ? (
            <div className="py-12 text-center space-y-2">
              <div className="w-12 h-12 bg-slate-100 dark:bg-slate-800 text-slate-400 rounded-full flex items-center justify-center mx-auto">
                <CalendarIcon className="w-6 h-6" />
              </div>
              <p className="text-sm font-bold text-slate-800 dark:text-slate-200">No Events Found</p>
              <p className="text-xs text-slate-500">
                No public spot bookings or approved catering events match your current filter.
              </p>
            </div>
          ) : (
            filteredEvents.map(ev => {
              const isCatering = ev.type === 'private_catering';
              return (
                <div
                  key={ev.id}
                  onClick={() => onSelectEvent && onSelectEvent(ev)}
                  className="py-4 first:pt-0 last:pb-0 flex flex-col sm:flex-row sm:items-center justify-between gap-4 hover:bg-slate-50 dark:hover:bg-slate-800/40 p-3 rounded-2xl transition-colors cursor-pointer group"
                >
                  <div className="flex items-start gap-3.5">
                    <div className={`w-10 h-10 rounded-2xl flex items-center justify-center shrink-0 font-bold ${
                      isCatering 
                        ? 'bg-indigo-100 dark:bg-indigo-950 text-indigo-700 dark:text-indigo-300 border border-indigo-200 dark:border-indigo-800'
                        : 'bg-emerald-100 dark:bg-emerald-950 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800'
                    }`}>
                      {isCatering ? <UtensilsCrossed className="w-5 h-5" /> : <MapPin className="w-5 h-5" />}
                    </div>
                    <div>
                      <div className="flex items-center gap-2">
                        <span className={`px-2 py-0.5 rounded-full text-[10px] font-black uppercase tracking-wider ${
                          isCatering ? 'bg-indigo-100 text-indigo-800' : 'bg-emerald-100 text-emerald-800'
                        }`}>
                          {isCatering ? '🍽️ Private Catering' : '📍 Public Spot Booking'}
                        </span>
                        <span className="text-xs font-mono text-slate-500 font-bold">
                          {ev.date} • {ev.timeSlot}
                        </span>
                      </div>
                      <h4 className="text-sm font-black text-slate-900 dark:text-white mt-1 group-hover:text-amber-600 transition-colors">
                        {ev.title}
                      </h4>
                      <p className="text-xs text-slate-600 dark:text-slate-400 mt-0.5">
                        {ev.locationName} {ev.clientName ? `• Client: ${ev.clientName}` : ''} {ev.headcount ? `(${ev.headcount} Guests)` : ''}
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center gap-4 self-end sm:self-auto">
                    {ev.amount !== undefined && ev.amount > 0 && (
                      <span className="text-xs font-black text-emerald-600 dark:text-emerald-400 bg-emerald-50 dark:bg-emerald-950/60 border border-emerald-200 dark:border-emerald-800 px-3 py-1 rounded-xl">
                        ${ev.amount.toLocaleString()}
                      </span>
                    )}
                    <span className="text-xs font-bold text-indigo-600 dark:text-indigo-400 flex items-center gap-1 group-hover:translate-x-1 transition-transform">
                      <span>View Details</span>
                      <ChevronRight className="w-4 h-4" />
                    </span>
                  </div>
                </div>
              );
            })
          )}
        </div>
      )}

      {/* Footer Summary */}
      <div className="p-3 bg-slate-50 dark:bg-slate-800/80 border-t border-slate-200 dark:border-slate-800 text-center text-xs font-semibold text-slate-500">
        Showing {filteredEvents.length} merged events ({mergedEvents.filter(e => e.type === 'public_spot').length} public spots, {mergedEvents.filter(e => e.type === 'private_catering').length} private caterings).
      </div>
    </div>
  );
}
