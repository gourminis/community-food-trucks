import React, { useState, useMemo } from 'react';
import { 
  Calendar, Clock, MapPin, Truck as TruckIcon, Navigation, 
  Search, Download, CheckCircle2, Tag, ExternalLink, ArrowUpDown, ChevronRight, X,
  Grid, List, Sparkles, ChevronDown, ChevronUp
} from 'lucide-react';
import { Location, Schedule, Truck } from '../../types';
import { Link } from 'react-router-dom';
import { AddToCalendarButton, downloadLocationScheduleIcs } from '../calendar/AddToCalendarButton';
import { formatTime12h } from '../common/SleekDatePicker';
import { getTruckLogoImage } from '../../utils/defaultImages';
import { getActiveSpecialOfferLabel } from '../../utils/specialOfferUtils';

interface BookedScheduleTableViewProps {
  schedules: Schedule[];
  locations: Record<string, Location>;
  trucks: Record<string, Truck>;
  onSelectLocation?: (location: Location) => void;
  onSelectShift?: (schedule: Schedule, truck: Truck | null, location: Location | null) => void;
}

export function BookedScheduleTableView({
  schedules,
  locations,
  trucks,
  onSelectLocation,
  onSelectShift
}: BookedScheduleTableViewProps) {
  const [searchTerm, setSearchTerm] = useState('');
  const [dateFilter, setDateFilter] = useState<'upcoming' | 'today' | 'week' | 'all'>('upcoming');
  const [sortAscending, setSortAscending] = useState(true);
  const [downloadSuccess, setDownloadSuccess] = useState(false);
  const [layoutMode, setLayoutMode] = useState<'cards' | 'table'>('cards');
  const [expandedShiftId, setExpandedShiftId] = useState<string | null>(null);

  const todayStr = useMemo(() => new Date().toISOString().split('T')[0], []);
  const nextWeekStr = useMemo(() => {
    const d = new Date();
    d.setDate(d.getDate() + 7);
    return d.toISOString().split('T')[0];
  }, []);

  // Filter and sort schedules
  const filteredSchedules = useMemo(() => {
    return schedules
      .filter(s => {
        // Date range filter
        if (dateFilter === 'upcoming' && s.date < todayStr) return false;
        if (dateFilter === 'today' && s.date !== todayStr) return false;
        if (dateFilter === 'week' && (s.date < todayStr || s.date > nextWeekStr)) return false;

        // Search keyword filter
        if (!searchTerm.trim()) return true;
        const q = searchTerm.toLowerCase();

        const truck = trucks[s.truckId];
        const loc = locations[s.locationId];
        const truckName = (truck?.name || '').toLowerCase();
        const cuisine = (truck?.cuisine || '').toLowerCase();
        const locName = (loc?.name || '').toLowerCase();
        const locCity = (loc?.city || loc?.zone || '').toLowerCase();
        const address = (loc?.address || '').toLowerCase();
        const notes = (s.notes || '').toLowerCase();

        return (
          truckName.includes(q) ||
          cuisine.includes(q) ||
          locName.includes(q) ||
          locCity.includes(q) ||
          address.includes(q) ||
          notes.includes(q)
        );
      })
      .sort((a, b) => {
        const orderA = a.date + (a.startTime || '');
        const orderB = b.date + (b.startTime || '');
        return sortAscending ? orderA.localeCompare(orderB) : orderB.localeCompare(orderA);
      });
  }, [schedules, trucks, locations, dateFilter, todayStr, nextWeekStr, searchTerm, sortAscending]);

  // Export filtered schedules to ICS
  const handleExportAllToIcs = () => {
    if (filteredSchedules.length === 0) return;

    const calendarEvents = filteredSchedules.map(s => {
      const truck = trucks[s.truckId];
      const loc = locations[s.locationId];
      const truckName = truck ? truck.name : 'Food Truck';

      return {
        title: `${truckName} at ${loc?.name || 'Food Truck Hub'}`,
        description: `${truckName} (${truck?.cuisine || 'Food Truck'}) scheduled at ${loc?.name || 'Location'}. Address: ${loc?.address || ''}.${s.notes ? ` Special: ${s.notes}` : ''}`,
        location: `${loc?.name || ''}, ${loc?.address || ''}`,
        date: s.date,
        startTime: s.startTime,
        endTime: s.endTime
      };
    });

    downloadLocationScheduleIcs(`Schedule_Export_${dateFilter}`, calendarEvents);
    setDownloadSuccess(true);
    setTimeout(() => setDownloadSuccess(false), 2500);
  };

  return (
    <div className="bg-white dark:bg-slate-900 rounded-3xl border border-slate-200 dark:border-slate-800 shadow-sm overflow-hidden transition-colors w-full max-w-full">
      
      {/* Table Header and Control Toolbar */}
      <div className="p-5 sm:p-6 bg-slate-900 text-white flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <h2 className="text-xl sm:text-2xl font-black tracking-tight text-white">Booked Shifts & Spot Ledger</h2>
            <span className="text-xs bg-amber-500/20 text-amber-300 font-bold px-2.5 py-0.5 rounded-full border border-amber-500/30">
              {filteredSchedules.length} Booked Spots
            </span>
          </div>
          <p className="text-xs text-slate-400 mt-1">
            Complete database of confirmed food truck locations, serving times, and spot allocations
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {/* Layout Switcher */}
          <div className="inline-flex bg-slate-800 p-1 rounded-xl text-xs border border-slate-700">
            <button
              type="button"
              onClick={() => setLayoutMode('cards')}
              className={`px-3 py-1.5 font-bold rounded-lg transition-all flex items-center gap-1.5 cursor-pointer ${
                layoutMode === 'cards' ? 'bg-amber-500 text-slate-950 font-black shadow-xs' : 'text-slate-400 hover:text-white'
              }`}
              title="Stacked Shift Cards View"
            >
              <Grid className="w-3.5 h-3.5" />
              <span>Shift Cards</span>
            </button>
            <button
              type="button"
              onClick={() => setLayoutMode('table')}
              className={`px-3 py-1.5 font-bold rounded-lg transition-all flex items-center gap-1.5 cursor-pointer ${
                layoutMode === 'table' ? 'bg-amber-500 text-slate-950 font-black shadow-xs' : 'text-slate-400 hover:text-white'
              }`}
              title="Compact Ledger Table View"
            >
              <List className="w-3.5 h-3.5" />
              <span>Compact Table</span>
            </button>
          </div>

          {/* Export to ICS button */}
          <button
            onClick={handleExportAllToIcs}
            disabled={filteredSchedules.length === 0}
            className="px-3.5 py-2 bg-amber-500 hover:bg-amber-400 disabled:opacity-50 text-slate-950 rounded-xl text-xs font-black transition-all flex items-center gap-1.5 shadow-2xs cursor-pointer"
            title="Download iCalendar file of all filtered bookings"
          >
            {downloadSuccess ? (
              <>
                <CheckCircle2 className="w-3.5 h-3.5" />
                <span>Exported!</span>
              </>
            ) : (
              <>
                <Download className="w-3.5 h-3.5" />
                <span>Export .ics</span>
              </>
            )}
          </button>
        </div>
      </div>

      {/* Filter and Search Bar */}
      <div className="p-4 sm:p-5 border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-850 flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3">
        {/* Search Input */}
        <div className="relative flex-1 max-w-md">
          <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400 pointer-events-none" />
          <input
            type="text"
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            placeholder="Search by truck, cuisine, hub, city, or address..."
            className="w-full bg-white dark:bg-slate-800 text-slate-900 dark:text-white placeholder-slate-400 text-xs pl-10 pr-8 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 focus:outline-none focus:ring-2 focus:ring-amber-400"
          />
          {searchTerm && (
            <button
              onClick={() => setSearchTerm('')}
              className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 rounded-lg cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}
        </div>

        {/* Date Filter Tabs & Sort Toggle */}
        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex bg-slate-200/80 dark:bg-slate-800 p-1 rounded-xl text-xs">
            <button
              onClick={() => setDateFilter('upcoming')}
              className={`px-3 py-1.5 font-bold rounded-lg transition-all cursor-pointer ${
                dateFilter === 'upcoming' ? 'bg-white dark:bg-slate-700 text-slate-900 dark:text-white shadow-xs font-black' : 'text-slate-600 dark:text-slate-300'
              }`}
            >
              Upcoming
            </button>
            <button
              onClick={() => setDateFilter('today')}
              className={`px-3 py-1.5 font-bold rounded-lg transition-all cursor-pointer ${
                dateFilter === 'today' ? 'bg-white dark:bg-slate-700 text-slate-900 dark:text-white shadow-xs font-black' : 'text-slate-600 dark:text-slate-300'
              }`}
            >
              Today
            </button>
            <button
              onClick={() => setDateFilter('week')}
              className={`px-3 py-1.5 font-bold rounded-lg transition-all cursor-pointer ${
                dateFilter === 'week' ? 'bg-white dark:bg-slate-700 text-slate-900 dark:text-white shadow-xs font-black' : 'text-slate-600 dark:text-slate-300'
              }`}
            >
              7 Days
            </button>
            <button
              onClick={() => setDateFilter('all')}
              className={`px-3 py-1.5 font-bold rounded-lg transition-all cursor-pointer ${
                dateFilter === 'all' ? 'bg-white dark:bg-slate-700 text-slate-900 dark:text-white shadow-xs font-black' : 'text-slate-600 dark:text-slate-300'
              }`}
            >
              All Records
            </button>
          </div>

          <button
            onClick={() => setSortAscending(prev => !prev)}
            className="p-2 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-xs font-bold text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-700 transition-colors flex items-center gap-1.5 cursor-pointer shadow-2xs"
            title={sortAscending ? 'Sorted: Earliest First' : 'Sorted: Latest First'}
          >
            <ArrowUpDown className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">{sortAscending ? 'Earliest' : 'Latest'}</span>
          </button>
        </div>
      </div>

      {/* Content Rendering: Zero Horizontal Scroll Guarantee */}
      {filteredSchedules.length === 0 ? (
        <div className="py-16 text-center text-slate-400 dark:text-slate-500 space-y-2 p-6">
          <Calendar className="w-12 h-12 mx-auto text-slate-300 dark:text-slate-600" />
          <p className="text-base font-bold text-slate-700 dark:text-slate-300">No booked shifts match your filter</p>
          <p className="text-xs max-w-sm mx-auto">
            Try adjusting your search query, switching to "All Records", or checking other dates.
          </p>
          {(searchTerm || dateFilter !== 'upcoming') && (
            <button
              onClick={() => {
                setSearchTerm('');
                setDateFilter('upcoming');
              }}
              className="mt-2 px-3 py-1.5 bg-amber-500 text-slate-950 font-black rounded-xl text-xs cursor-pointer"
            >
              Clear Filters
            </button>
          )}
        </div>
      ) : layoutMode === 'cards' ? (
        
        /* LAYOUT MODE 1: RESPONSIVE SHIFT CARDS GRID (100% HORIZONTAL SCROLL FREE) */
        <div className="p-4 sm:p-6 grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4 w-full">
          {filteredSchedules.map((sched) => {
            const truck = trucks[sched.truckId];
            const loc = locations[sched.locationId];
            const truckName = truck?.name || 'Food Truck';
            const cuisine = truck?.cuisine || 'Street Food';
            const logoUrl = getTruckLogoImage(truck);

            const isToday = sched.date === todayStr;
            const formattedDate = new Date(sched.date + 'T00:00:00').toLocaleDateString('en-US', {
              weekday: 'short',
              month: 'short',
              day: 'numeric'
            });

            const isExpanded = expandedShiftId === sched.id;
            const promoBadge = getActiveSpecialOfferLabel(truck, sched);

            const calendarEvent = {
              title: `${truckName} at ${loc?.name || 'Food Truck Hub'}`,
              description: `${truckName} (${cuisine}) serving at ${loc?.name || 'Location'}. Address: ${loc?.address || ''}.${sched.notes ? ` Special: ${sched.notes}` : ''}`,
              location: `${loc?.name || ''}, ${loc?.address || ''}`,
              date: sched.date,
              startTime: sched.startTime,
              endTime: sched.endTime
            };

            const googleMapsUrl = loc ? `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(`${loc.name}, ${loc.address}`)}` : '#';

            return (
              <div
                key={sched.id}
                className={`bg-white dark:bg-slate-800/90 border rounded-2xl p-4 space-y-3 shadow-xs hover:shadow-md transition-all flex flex-col justify-between ${
                  isToday ? 'border-amber-400 ring-2 ring-amber-400/30' : 'border-slate-200 dark:border-slate-700'
                }`}
              >
                {/* Top Row: Date & Status */}
                <div className="flex items-center justify-between gap-2 border-b border-slate-100 dark:border-slate-750 pb-2.5">
                  <div className="flex items-center gap-2">
                    <span className="font-black text-xs text-slate-900 dark:text-white">
                      {formattedDate}
                    </span>
                    {isToday && (
                      <span className="bg-amber-500 text-slate-950 text-[10px] font-black px-2 py-0.5 rounded-full shadow-2xs">
                        TODAY
                      </span>
                    )}
                  </div>

                  <div className="flex items-center gap-1.5 text-xs text-slate-600 dark:text-slate-300 font-bold">
                    <Clock className="w-3.5 h-3.5 text-amber-500 shrink-0" />
                    <span>{formatTime12h(sched.startTime)} - {formatTime12h(sched.endTime)}</span>
                  </div>
                </div>

                {/* Truck & Cuisine */}
                <div className="flex items-center gap-3">
                  <img
                    src={logoUrl}
                    alt={truckName}
                    className="w-11 h-11 rounded-2xl object-cover border border-slate-200 dark:border-slate-700 shrink-0 shadow-2xs"
                    onError={(e) => {
                      (e.target as HTMLElement).style.display = 'none';
                    }}
                  />
                  <div className="min-w-0 flex-1">
                    <h3 className="font-black text-sm text-slate-900 dark:text-white truncate">
                      {truckName}
                    </h3>
                    <span className="text-xs font-bold text-amber-600 dark:text-amber-400 block truncate">
                      {cuisine}
                    </span>
                  </div>
                </div>

                {/* Location & Spot */}
                <div className="bg-slate-50 dark:bg-slate-850 p-2.5 rounded-xl border border-slate-200/60 dark:border-slate-750 space-y-1 text-xs">
                  <div className="font-black text-slate-900 dark:text-white flex items-center gap-1.5">
                    <MapPin className="w-3.5 h-3.5 text-rose-500 shrink-0" />
                    <span className="truncate">{loc?.name || 'Regional Spot'}</span>
                  </div>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400 leading-tight">
                    {loc?.address || 'Address pending'}
                  </p>
                  
                  <div className="flex items-center justify-between pt-1 text-[10px]">
                    {sched.spotNumber ? (
                      <span className="bg-amber-100 dark:bg-amber-900/60 text-amber-900 dark:text-amber-200 font-bold px-1.5 py-0.2 rounded">
                        Spot #{sched.spotNumber}
                      </span>
                    ) : <span />}
                    <span className="font-bold text-slate-400">{loc?.zone || loc?.city || 'Eastside'}</span>
                  </div>
                </div>

                {/* Promo Badge or Notes if present */}
                {promoBadge && (
                  <div className="p-2 bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-900/60 rounded-xl text-[11px] font-extrabold text-rose-800 dark:text-rose-300 flex items-center gap-1.5">
                    <Tag className="w-3.5 h-3.5 text-rose-600 shrink-0" />
                    <span className="truncate">{promoBadge}</span>
                  </div>
                )}

                {/* Card Actions */}
                <div className="pt-2 border-t border-slate-100 dark:border-slate-750 flex items-center justify-between gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      if (onSelectShift) {
                        onSelectShift(sched, truck || null, loc || null);
                      }
                    }}
                    className="px-3 py-1.5 bg-amber-500 hover:bg-amber-400 text-slate-950 font-black rounded-xl text-xs transition-colors flex items-center gap-1 cursor-pointer shadow-2xs"
                  >
                    <span>View Details</span>
                    <ChevronRight className="w-3.5 h-3.5" />
                  </button>

                  <div className="flex items-center gap-1">
                    <a
                      href={googleMapsUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="p-1.5 bg-slate-100 dark:bg-slate-700 text-slate-700 dark:text-slate-300 hover:text-indigo-600 rounded-xl transition-colors cursor-pointer"
                      title="Directions"
                    >
                      <Navigation className="w-4 h-4" />
                    </a>

                    <AddToCalendarButton
                      event={calendarEvent}
                      variant="icon"
                    />
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      ) : (

        /* LAYOUT MODE 2: COMPACT STACKED TABLE (RESPONSIVE NON-OVERFLOWING) */
        <div className="divide-y divide-slate-200 dark:divide-slate-800 text-xs w-full max-w-full">
          {filteredSchedules.map((sched) => {
            const truck = trucks[sched.truckId];
            const loc = locations[sched.locationId];
            const truckName = truck?.name || 'Food Truck';
            const cuisine = truck?.cuisine || 'Street Food';
            const logoUrl = getTruckLogoImage(truck);

            const isToday = sched.date === todayStr;
            const formattedDate = new Date(sched.date + 'T00:00:00').toLocaleDateString('en-US', {
              weekday: 'short',
              month: 'short',
              day: 'numeric'
            });

            const calendarEvent = {
              title: `${truckName} at ${loc?.name || 'Food Truck Hub'}`,
              description: `${truckName} (${cuisine}) serving at ${loc?.name || 'Location'}. Address: ${loc?.address || ''}.${sched.notes ? ` Special: ${sched.notes}` : ''}`,
              location: `${loc?.name || ''}, ${loc?.address || ''}`,
              date: sched.date,
              startTime: sched.startTime,
              endTime: sched.endTime
            };

            const googleMapsUrl = loc ? `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(`${loc.name}, ${loc.address}`)}` : '#';

            return (
              <div
                key={sched.id}
                onClick={() => {
                  if (onSelectShift) {
                    onSelectShift(sched, truck || null, loc || null);
                  }
                }}
                className="p-4 hover:bg-amber-50/50 dark:hover:bg-slate-800/60 transition-colors cursor-pointer flex flex-col sm:flex-row sm:items-center justify-between gap-3"
              >
                <div className="flex items-start gap-3 min-w-0 flex-1">
                  <img
                    src={logoUrl}
                    alt={truckName}
                    className="w-10 h-10 rounded-xl object-cover border border-slate-200 dark:border-slate-700 shrink-0 shadow-2xs"
                    onError={(e) => {
                      (e.target as HTMLElement).style.display = 'none';
                    }}
                  />

                  <div className="min-w-0 flex-1 space-y-0.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-black text-sm text-slate-900 dark:text-white truncate">
                        {truckName}
                      </span>
                      <span className="text-xs font-bold text-amber-600 dark:text-amber-400">
                        ({cuisine})
                      </span>
                      {isToday && (
                        <span className="bg-amber-500 text-slate-950 text-[10px] font-black px-1.5 py-0.2 rounded">
                          TODAY
                        </span>
                      )}
                    </div>

                    <div className="flex flex-wrap items-center gap-3 text-slate-600 dark:text-slate-300 text-xs">
                      <div className="flex items-center gap-1 font-bold">
                        <Calendar className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                        <span>{formattedDate}</span>
                      </div>
                      <div className="flex items-center gap-1 font-bold">
                        <Clock className="w-3.5 h-3.5 text-amber-500 shrink-0" />
                        <span>{formatTime12h(sched.startTime)} - {formatTime12h(sched.endTime)}</span>
                      </div>
                      {loc && (
                        <div className="flex items-center gap-1 font-extrabold text-slate-900 dark:text-white">
                          <MapPin className="w-3.5 h-3.5 text-rose-500 shrink-0" />
                          <span className="truncate max-w-[200px]">{loc.name}</span>
                        </div>
                      )}
                    </div>
                  </div>
                </div>

                <div className="flex items-center justify-between sm:justify-end gap-2 shrink-0 pt-2 sm:pt-0 border-t sm:border-t-0 border-slate-100 dark:border-slate-800" onClick={(e) => e.stopPropagation()}>
                  <button
                    type="button"
                    onClick={() => {
                      if (onSelectShift) {
                        onSelectShift(sched, truck || null, loc || null);
                      }
                    }}
                    className="px-3 py-1.5 bg-amber-500 hover:bg-amber-400 text-slate-950 font-black rounded-xl text-xs cursor-pointer shadow-xs flex items-center gap-1"
                  >
                    <span>Shift Profile</span>
                    <ChevronRight className="w-3.5 h-3.5" />
                  </button>

                  <div className="flex items-center gap-1">
                    <a
                      href={googleMapsUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="p-1.5 text-slate-500 hover:text-indigo-600 dark:hover:text-indigo-400 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-lg transition-colors inline-flex items-center"
                      title="Get Directions"
                    >
                      <Navigation className="w-4 h-4" />
                    </a>

                    <AddToCalendarButton
                      event={calendarEvent}
                      variant="icon"
                    />
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Table Footer */}
      <div className="p-4 bg-slate-50 dark:bg-slate-850 border-t border-slate-200 dark:border-slate-800 text-xs text-slate-500 dark:text-slate-400 flex flex-col sm:flex-row items-center justify-between gap-2">
        <span>Showing {filteredSchedules.length} confirmed food truck bookings</span>
        <span className="font-semibold text-slate-600 dark:text-slate-300">Click any row or card to view shift details & directions</span>
      </div>
    </div>
  );
}
