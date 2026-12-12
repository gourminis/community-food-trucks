import React, { useState, useMemo } from 'react';
import { 
  Calendar, Clock, MapPin, Navigation, Truck as TruckIcon, 
  Sparkles, ChevronRight, ArrowUpDown, Filter, Compass, Eye,
  Building2, Utensils, Grid, List
} from 'lucide-react';
import { Schedule, Location, Truck } from '../../types';
import { getTruckCoverImage, getTruckLogoImage } from '../../utils/defaultImages';
import { DirectionsModal } from './DirectionsModal';
import { RemindMeButton } from '../calendar/RemindMeButton';
import { formatTimeRange12h } from '../../utils/timeUtils';

// Haversine formula to compute distance in miles
function computeDistanceMiles(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const R = 3958.8; // Radius of Earth in miles
  const dLat = (lat2 - lat1) * (Math.PI / 180);
  const dLon = (lon2 - lon1) * (Math.PI / 180);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(lat1 * (Math.PI / 180)) *
      Math.cos(lat2 * (Math.PI / 180)) *
      Math.sin(dLon / 2) *
      Math.sin(dLon / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return Math.round(R * c * 10) / 10;
}

export interface UpcomingEventsDistanceRadarProps {
  schedules: Schedule[];
  locations: Record<string, Location>;
  trucks: Record<string, Truck>;
  userCoords: { lat: number; lng: number } | null;
  baseAddressLabel?: string;
  onShowOnMap: (scheduleId: string, location: Location) => void;
  onSelectShift: (schedule: Schedule, truck: Truck | null, location: Location | null) => void;
}

export function UpcomingEventsDistanceRadar({
  schedules,
  locations,
  trucks,
  userCoords,
  baseAddressLabel,
  onShowOnMap,
  onSelectShift
}: UpcomingEventsDistanceRadarProps) {
  const [maxDistanceFilter, setMaxDistanceFilter] = useState<number | null>(null);
  const [sortBy, setSortBy] = useState<'distance' | 'date'>('distance');
  const [layoutMode, setLayoutMode] = useState<'cards' | 'list'>('cards');
  const [isRadarCollapsed, setIsRadarCollapsed] = useState<boolean>(false);
  const [directionsLocation, setDirectionsLocation] = useState<Location | null>(null);

  const todayStr = useMemo(() => new Date().toISOString().split('T')[0], []);

  // Filter and enrich upcoming events
  const enrichedEvents = useMemo(() => {
    return schedules
      .filter(s => s.date >= todayStr && s.status !== 'cancelled' && s.status !== 'rejected')
      .map(s => {
        const loc = locations[s.locationId];
        const truck = trucks[s.truckId];

        let distanceMiles: number | null = null;
        if (userCoords && loc && typeof loc.latitude === 'number' && typeof loc.longitude === 'number') {
          distanceMiles = computeDistanceMiles(userCoords.lat, userCoords.lng, loc.latitude, loc.longitude);
        }

        return {
          schedule: s,
          location: loc || null,
          truck: truck || null,
          distanceMiles
        };
      })
      .filter(item => item.location !== null);
  }, [schedules, locations, trucks, userCoords, todayStr]);

  // Apply distance filter
  const filteredEvents = useMemo(() => {
    if (maxDistanceFilter === null || !userCoords) return enrichedEvents;
    const withinRadius = enrichedEvents.filter(item => item.distanceMiles !== null && item.distanceMiles <= maxDistanceFilter);
    // Safety fallback: if no events within radius, return all events sorted by distance
    return withinRadius.length > 0 ? withinRadius : enrichedEvents;
  }, [enrichedEvents, maxDistanceFilter, userCoords]);

  // Sort events
  const sortedEvents = useMemo(() => {
    return [...filteredEvents].sort((a, b) => {
      if (sortBy === 'distance') {
        if (a.distanceMiles !== null && b.distanceMiles !== null) {
          return a.distanceMiles - b.distanceMiles;
        }
        if (a.distanceMiles !== null) return -1;
        if (b.distanceMiles !== null) return 1;
      }
      // Secondary / Default sort by Date then Start Time
      if (a.schedule.date !== b.schedule.date) {
        return a.schedule.date.localeCompare(b.schedule.date);
      }
      return (a.schedule.startTime || '').localeCompare(b.schedule.startTime || '');
    });
  }, [filteredEvents, sortBy]);

  return (
    <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-3 sm:p-4 space-y-3 shadow-2xs overflow-hidden">
      
      {/* Stacked & Condensed Header Bar for Easy Phone Navigation */}
      <div className="flex flex-col gap-2 pb-2.5 border-b border-slate-100 dark:border-slate-800">
        {/* Top Micro Row: Radar Badge + Event Count Pill + Collapse Button */}
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-1.5 min-w-0 flex-wrap">
            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-black uppercase tracking-wider bg-amber-500 text-slate-950 shrink-0">
              <Compass className="w-3 h-3 animate-spin-slow shrink-0" />
              <span>Radar</span>
            </span>
            <span className="text-[11px] bg-amber-500/15 text-amber-700 dark:text-amber-300 font-extrabold px-2 py-0.5 rounded-full border border-amber-500/30 shrink-0">
              {sortedEvents.length} {sortedEvents.length === 1 ? 'Event' : 'Events'}
            </span>
          </div>

          {/* Expand / Collapse Toggle Button */}
          <button
            type="button"
            onClick={() => setIsRadarCollapsed(!isRadarCollapsed)}
            className="px-2.5 py-1 bg-amber-500 hover:bg-amber-400 text-slate-950 font-black rounded-xl text-[11px] transition-all flex items-center gap-1 cursor-pointer shadow-2xs shrink-0"
            title={isRadarCollapsed ? 'Expand Radar to view event list' : 'Collapse Radar to save vertical screen space'}
          >
            <span>{isRadarCollapsed ? '▼ Expand' : '▲ Collapse'}</span>
          </button>
        </div>

        {/* Full-Width Readable Title Row (Scales down cleanly on any phone screen without truncation) */}
        <div className="min-w-0">
          <h3 className="text-[clamp(0.95rem,4.3vw,1.15rem)] sm:text-base font-black text-slate-900 dark:text-white leading-snug">
            Upcoming Food Truck Events
          </h3>
        </div>

        {/* Bottom Condensed Controls Row: View Switcher + Sort + Radius */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pt-0.5">
          <div className="flex items-center justify-between sm:justify-start gap-1.5 w-full sm:w-auto">
            {/* Compact Layout Mode Switcher */}
            <div className="inline-flex bg-slate-100 dark:bg-slate-800 p-0.5 rounded-xl text-[11px] border border-slate-200 dark:border-slate-700 shrink-0">
              <button
                type="button"
                onClick={() => setLayoutMode('cards')}
                className={`px-2.5 py-1 font-bold rounded-lg transition-all flex items-center gap-1 cursor-pointer ${
                  layoutMode === 'cards'
                    ? 'bg-amber-500 text-slate-950 font-black shadow-2xs'
                    : 'text-slate-600 dark:text-slate-300 hover:text-slate-900'
                }`}
                title="Cards Grid View"
              >
                <Grid className="w-3 h-3 shrink-0" />
                <span>Cards</span>
              </button>
              <button
                type="button"
                onClick={() => setLayoutMode('list')}
                className={`px-2.5 py-1 font-bold rounded-lg transition-all flex items-center gap-1 cursor-pointer ${
                  layoutMode === 'list'
                    ? 'bg-amber-500 text-slate-950 font-black shadow-2xs'
                    : 'text-slate-600 dark:text-slate-300 hover:text-slate-900'
                }`}
                title="Compact List View"
              >
                <List className="w-3 h-3 shrink-0" />
                <span>List</span>
              </button>
            </div>

            {/* Compact Sort Toggle */}
            <button
              type="button"
              onClick={() => setSortBy(prev => prev === 'distance' ? 'date' : 'distance')}
              className="px-2.5 py-1.5 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 text-slate-800 dark:text-slate-200 border border-slate-200 dark:border-slate-700 rounded-xl text-[11px] font-bold transition-all flex items-center justify-center gap-1 cursor-pointer shrink-0"
              title="Toggle sort order between Distance and Date"
            >
              <ArrowUpDown className="w-3 h-3 text-amber-500 shrink-0" />
              <span className="whitespace-nowrap">{sortBy === 'distance' ? 'Nearest First' : 'Soonest Date'}</span>
            </button>
          </div>

          {/* Balanced Full-Width Distance Radius Pills */}
          {userCoords && (
            <div className="flex items-center justify-between gap-1 bg-slate-100 dark:bg-slate-800 p-1 rounded-xl text-[11px] border border-slate-200 dark:border-slate-700 w-full sm:w-auto">
              <span className="text-[9px] font-black uppercase text-slate-400 pl-1.5 pr-0.5 shrink-0">Radius:</span>
              {[
                { label: 'All', val: null },
                { label: '< 5 Mi', val: 5 },
                { label: '< 10 Mi', val: 10 },
                { label: '< 20 Mi', val: 20 },
              ].map(r => (
                <button
                  key={r.label}
                  type="button"
                  onClick={() => setMaxDistanceFilter(r.val)}
                  className={`flex-1 sm:flex-initial px-2 py-1 rounded-lg font-extrabold transition-all cursor-pointer text-center whitespace-nowrap text-[clamp(10px,2.8vw,11px)] ${
                    maxDistanceFilter === r.val
                      ? 'bg-amber-500 text-slate-950 shadow-2xs'
                      : 'text-slate-600 dark:text-slate-300 hover:text-slate-900'
                  }`}
                >
                  {r.label}
                </button>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Events Display */}
      {isRadarCollapsed ? (
        <div className="py-1 px-2 text-center text-xs font-bold text-slate-500 dark:text-slate-400 flex items-center justify-between bg-slate-50 dark:bg-slate-800/40 rounded-xl border border-slate-200 dark:border-slate-800">
          <span>{sortedEvents.length} upcoming food truck events sorted by distance.</span>
          <button
            type="button"
            onClick={() => setIsRadarCollapsed(false)}
            className="text-amber-600 dark:text-amber-400 font-black hover:underline cursor-pointer"
          >
            Expand Events List
          </button>
        </div>
      ) : sortedEvents.length === 0 ? (
        <div className="p-8 text-center bg-slate-50 dark:bg-slate-800/50 rounded-2xl border border-dashed border-slate-300 dark:border-slate-700 space-y-2">
          <Calendar className="w-10 h-10 text-slate-400 mx-auto" />
          <h4 className="text-sm font-black text-slate-800 dark:text-slate-200">No upcoming events match your distance radius</h4>
          <p className="text-xs text-slate-500">Try selecting "All" distances to view all upcoming food truck stops across the region.</p>
          <button
            type="button"
            onClick={() => setMaxDistanceFilter(null)}
            className="px-3.5 py-1.5 bg-amber-500 text-slate-950 font-black rounded-xl text-xs cursor-pointer"
          >
            Show All Distances
          </button>
        </div>
      ) : layoutMode === 'cards' ? (
        /* ================= CARDS GRID VIEW ================= */
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {sortedEvents.map(({ schedule, location, truck, distanceMiles }) => {
            if (!location) return null;

            const coverImage = getTruckCoverImage(truck);
            const logoImage = getTruckLogoImage(truck);
            const isToday = schedule.date === todayStr;

            const formattedDateStr = new Date(schedule.date + 'T00:00:00').toLocaleDateString('en-US', {
              weekday: 'short',
              month: 'short',
              day: 'numeric'
            });

            return (
              <div
                key={schedule.id}
                className="group bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-750 hover:border-amber-400 dark:hover:border-amber-500 rounded-3xl p-4 transition-all duration-300 shadow-2xs hover:shadow-md flex flex-col justify-between space-y-3.5"
              >
                <div className="space-y-3">
                  
                  {/* Top Image Strip (Clean truck photo — distance badge moved off photo) */}
                  <div className="relative h-36 w-full rounded-2xl overflow-hidden bg-slate-200 dark:bg-slate-700">
                    <img
                      src={coverImage}
                      alt={truck?.name || location.name}
                      className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500"
                      loading="lazy"
                    />
                    <div className="absolute inset-0 bg-gradient-to-t from-slate-950/75 via-transparent to-transparent" />

                    {/* Top-Right Remind Me Pill Only */}
                    <div className="absolute top-2.5 right-2.5 z-10" onClick={(e) => e.stopPropagation()}>
                      <RemindMeButton
                        event={{
                          eventId: schedule.id,
                          title: `${truck?.name || 'Food Truck'} at ${location.name}`,
                          truckName: truck?.name || 'Gourmet Food Truck',
                          cuisine: truck?.cuisine,
                          locationName: location.name,
                          address: location.address,
                          date: schedule.date,
                          startTime: schedule.startTime,
                          endTime: schedule.endTime,
                          description: schedule.notes
                        }}
                        variant="pill"
                      />
                    </div>

                    {/* Service Date & Hours Strip */}
                    <div className="absolute bottom-2.5 left-2.5 right-2.5 flex items-center justify-between text-xs text-white font-bold">
                      <span className={`px-2 py-0.5 rounded-lg text-[11px] font-black uppercase ${
                        isToday ? 'bg-emerald-500 text-white' : 'bg-slate-900/80 text-amber-300 backdrop-blur-md'
                      }`}>
                        {isToday ? 'Serving Today' : formattedDateStr}
                      </span>
                      <span className="text-[11px] bg-slate-950/75 px-2 py-0.5 rounded-lg backdrop-blur-md">
                        {formatTimeRange12h(schedule.startTime, schedule.endTime)}
                      </span>
                    </div>
                  </div>

                  {/* Truck & Spot Details (with Miles Away badge off the photo & Larger Spot Name) */}
                  <div className="space-y-2.5">
                    <div className="flex flex-col items-start gap-2">
                      <div className="flex items-center gap-2.5 min-w-0 w-full">
                        <img
                          src={logoImage}
                          alt={truck?.name || 'Truck'}
                          className="w-10 h-10 rounded-xl object-cover border border-white dark:border-slate-700 shadow-2xs shrink-0"
                          onError={(e) => { (e.target as HTMLElement).style.display = 'none'; }}
                        />
                        <div className="min-w-0 flex-1">
                          <h4 className="text-[clamp(0.9rem,3.8vw,1rem)] font-black text-slate-900 dark:text-white leading-snug break-words">
                            {truck?.name || 'Gourmet Food Truck'}
                          </h4>
                          <p className="text-xs text-amber-600 dark:text-amber-400 font-bold leading-snug break-words">
                            {truck?.cuisine || 'Street Food'}
                          </p>
                        </div>
                      </div>

                      {/* Distance Badge Below Food Truck Name */}
                      {distanceMiles !== null && (
                        <span className="px-2.5 py-1 rounded-xl text-xs font-black bg-amber-500 text-slate-950 shadow-2xs inline-flex items-center gap-1 shrink-0">
                          <MapPin className="w-3.5 h-3.5 text-slate-950 shrink-0" />
                          <span>{distanceMiles} mi away</span>
                        </span>
                      )}
                    </div>

                    {/* Prominent Spot Name & Address Block */}
                    <div className="pt-2 border-t border-slate-200/70 dark:border-slate-700/70 space-y-1">
                      <div className="flex items-start justify-between gap-2">
                        <div className="flex items-start gap-1.5 min-w-0">
                          <Building2 className="w-4 h-4 text-indigo-500 shrink-0 mt-0.5" />
                          <span className="text-[clamp(0.85rem,3.6vw,1rem)] font-black text-slate-900 dark:text-white leading-snug break-words">
                            {location.name}
                          </span>
                        </div>
                        <button
                          type="button"
                          onClick={() => setDirectionsLocation(location)}
                          className="px-2.5 py-1 bg-indigo-50 dark:bg-indigo-950/60 hover:bg-indigo-600 hover:text-white text-indigo-600 dark:text-indigo-400 font-extrabold rounded-lg text-[11px] transition-all flex items-center gap-1 shrink-0 border border-indigo-200 dark:border-indigo-800 cursor-pointer"
                          title="Get turn-by-turn directions via Google or Apple Maps"
                        >
                          <Navigation className="w-3 h-3 shrink-0" />
                          <span className="whitespace-nowrap">Map It</span>
                        </button>
                      </div>
                      <button
                        type="button"
                        onClick={() => setDirectionsLocation(location)}
                        className="text-xs font-semibold text-slate-500 dark:text-slate-400 hover:text-indigo-600 dark:hover:text-amber-400 hover:underline pl-5 block text-left w-full cursor-pointer leading-snug break-words"
                        title="Click to open Google or Apple Maps directions"
                      >
                        {location.address} ↗
                      </button>
                    </div>
                  </div>
                </div>

                {/* Bottom Interactive Buttons */}
                <div className="pt-2 border-t border-slate-200/80 dark:border-slate-700/80 grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => onShowOnMap(schedule.id, location)}
                    className="px-2.5 py-2 bg-slate-200 dark:bg-slate-700 hover:bg-amber-500 hover:text-slate-950 text-slate-800 dark:text-slate-200 rounded-xl text-[clamp(10.5px,3vw,12px)] font-black transition-all flex items-center justify-center gap-1 cursor-pointer shadow-2xs min-w-0"
                    title="Pan map to this exact food truck location"
                  >
                    <Navigation className="w-3.5 h-3.5 shrink-0" />
                    <span className="whitespace-nowrap">Show on Map</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => onSelectShift(schedule, truck, location)}
                    className="px-2.5 py-2 bg-amber-500 hover:bg-amber-400 text-slate-950 rounded-xl text-[clamp(10.5px,3vw,12px)] font-black transition-all flex items-center justify-center gap-1 cursor-pointer shadow-2xs min-w-0"
                    title="Open full spot details & truck menu"
                  >
                    <Eye className="w-3.5 h-3.5 shrink-0" />
                    <span className="whitespace-nowrap">Spot & Truck Info</span>
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      ) : (
        /* ================= COMPACT LIST VIEW ================= */
        <div className="divide-y divide-slate-200 dark:divide-slate-800 text-xs w-full max-w-full">
          {sortedEvents.map(({ schedule, location, truck, distanceMiles }) => {
            if (!location) return null;

            const logoImage = getTruckLogoImage(truck);
            const isToday = schedule.date === todayStr;

            const formattedDateStr = new Date(schedule.date + 'T00:00:00').toLocaleDateString('en-US', {
              weekday: 'short',
              month: 'short',
              day: 'numeric'
            });

            return (
              <div
                key={schedule.id}
                className="p-3.5 sm:p-4 hover:bg-amber-50/50 dark:hover:bg-slate-800/60 transition-colors rounded-2xl flex flex-col md:flex-row md:items-center justify-between gap-3 border border-transparent hover:border-amber-300 dark:hover:border-slate-700"
              >
                {/* Left Info: Truck Logo, Name, Cuisine & Distance */}
                <div className="flex items-start sm:items-center gap-3 min-w-0 flex-1">
                  <img
                    src={logoImage}
                    alt={truck?.name || 'Truck'}
                    className="w-11 h-11 rounded-2xl object-cover border border-slate-200 dark:border-slate-700 shrink-0 shadow-2xs"
                    onError={(e) => { (e.target as HTMLElement).style.display = 'none'; }}
                  />

                  <div className="min-w-0 flex-1 space-y-1">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="font-black text-sm text-slate-900 dark:text-white leading-snug break-words">
                        {truck?.name || 'Gourmet Food Truck'}
                      </span>
                      <span className="text-xs font-bold text-amber-600 dark:text-amber-400">
                        ({truck?.cuisine || 'Street Food'})
                      </span>

                      {/* Distance Badge */}
                      {distanceMiles !== null && (
                        <span className="bg-amber-500 text-slate-950 text-[11px] font-black px-2 py-0.5 rounded-full shadow-2xs flex items-center gap-1 shrink-0">
                          <MapPin className="w-3 h-3 text-slate-950 shrink-0" />
                          <span>{distanceMiles} mi away</span>
                        </span>
                      )}

                      {/* Date Badge */}
                      <span className={`px-2 py-0.5 rounded-md text-[10px] font-black uppercase shrink-0 ${
                        isToday
                          ? 'bg-emerald-500 text-white'
                          : 'bg-slate-200 dark:bg-slate-700 text-slate-700 dark:text-slate-300'
                      }`}>
                        {isToday ? 'Serving Today' : formattedDateStr}
                      </span>
                    </div>

                    {/* Schedule Time & Location Address */}
                    <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-slate-600 dark:text-slate-300 text-xs">
                      <div className="flex items-center gap-1 font-bold">
                        <Clock className="w-3.5 h-3.5 text-amber-500 shrink-0" />
                        <span>{formatTimeRange12h(schedule.startTime, schedule.endTime)}</span>
                      </div>
                      <div className="flex items-center gap-1.5 font-black text-sm text-slate-900 dark:text-white min-w-0">
                        <Building2 className="w-4 h-4 text-indigo-500 shrink-0" />
                        <span className="break-words">{location.name}</span>
                        <button
                          type="button"
                          onClick={() => setDirectionsLocation(location)}
                          className="text-[11px] font-semibold text-slate-500 dark:text-slate-400 hover:text-indigo-600 dark:hover:text-amber-400 hover:underline hidden lg:inline truncate max-w-[200px] cursor-pointer"
                          title="Click for Google or Apple Maps directions"
                        >
                          • {location.address} ↗
                        </button>
                      </div>
                    </div>
                  </div>
                </div>

                {/* Right Actions */}
                <div className="flex flex-wrap items-center gap-1.5 pt-2 md:pt-0 border-t md:border-t-0 border-slate-100 dark:border-slate-800 w-full md:w-auto">
                  <div onClick={(e) => e.stopPropagation()}>
                    <RemindMeButton
                      event={{
                        eventId: schedule.id,
                        title: `${truck?.name || 'Food Truck'} at ${location.name}`,
                        truckName: truck?.name || 'Gourmet Food Truck',
                        cuisine: truck?.cuisine,
                        locationName: location.name,
                        address: location.address,
                        date: schedule.date,
                        startTime: schedule.startTime,
                        endTime: schedule.endTime,
                        description: schedule.notes
                      }}
                      variant="compact"
                    />
                  </div>

                  <button
                    type="button"
                    onClick={() => setDirectionsLocation(location)}
                    className="px-2.5 py-1.5 bg-indigo-50 dark:bg-indigo-950/60 hover:bg-indigo-600 hover:text-white text-indigo-700 dark:text-indigo-300 border border-indigo-200 dark:border-indigo-800 rounded-xl text-[11px] font-extrabold transition-all flex items-center gap-1 cursor-pointer whitespace-nowrap"
                    title="Get directions via Google Maps or Apple Maps"
                  >
                    <Navigation className="w-3 h-3 shrink-0" />
                    <span>Map It</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => onShowOnMap(schedule.id, location)}
                    className="px-2.5 py-1.5 bg-slate-100 dark:bg-slate-800 hover:bg-amber-500 hover:text-slate-950 text-slate-800 dark:text-slate-200 border border-slate-200 dark:border-slate-700 rounded-xl text-[11px] font-black transition-all flex items-center gap-1 cursor-pointer whitespace-nowrap"
                    title="Pan map to this exact location"
                  >
                    <Navigation className="w-3 h-3 text-amber-500 shrink-0" />
                    <span>Pan Map</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => onSelectShift(schedule, truck, location)}
                    className="flex-1 sm:flex-initial justify-center px-2.5 py-1.5 bg-amber-500 hover:bg-amber-400 text-slate-950 rounded-xl text-[11px] font-black transition-all flex items-center gap-1 cursor-pointer shadow-2xs whitespace-nowrap"
                    title="View spot & truck menu"
                  >
                    <Eye className="w-3 h-3 shrink-0" />
                    <span>Spot & Truck Info</span>
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Directions Choice Popup Modal */}
      <DirectionsModal
        isOpen={Boolean(directionsLocation)}
        onClose={() => setDirectionsLocation(null)}
        locationName={directionsLocation?.name}
        address={directionsLocation?.address}
        lat={directionsLocation?.latitude}
        lng={directionsLocation?.longitude}
      />
    </div>
  );
}

