import React, { useState, useMemo } from 'react';
import { 
  Calendar, Clock, MapPin, Truck as TruckIcon, Filter, Compass, 
  ChevronRight, Sparkles, Navigation, ArrowUpDown, Tag, Info, CheckCircle2
} from 'lucide-react';
import { Location, Schedule, Truck } from '../../types';
import { getTruckLogoImage, getTruckCoverImage } from '../../utils/defaultImages';

export interface UpcomingTrucksSidePanelProps {
  schedules: Schedule[];
  locations: Record<string, Location>;
  trucks: Record<string, Truck>;
  selectedScheduleId?: string | null;
  onSelectSchedule?: (scheduleId: string) => void;
  onSelectShift?: (schedule: Schedule, truck: Truck | null, location: Location | null) => void;
  onSelectLocation?: (location: Location) => void;
  userCoords?: { lat: number; lng: number } | null;
}

type DateFilterOption = 'ALL' | 'TODAY' | 'TOMORROW' | 'WEEKEND';
type ShiftFilterOption = 'ALL' | 'BREAKFAST' | 'LUNCH' | 'DINNER' | 'LATE_NIGHT';

function calculateDistanceMiles(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const R = 3958.8; // Earth's radius in miles
  const dLat = (lat2 - lat1) * (Math.PI / 180);
  const dLon = (lon2 - lon1) * (Math.PI / 180);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(lat1 * (Math.PI / 180)) *
      Math.cos(lat2 * (Math.PI / 180)) *
      Math.sin(dLon / 2) *
      Math.sin(dLon / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return R * c;
}

function parseTimeMinutes(timeStr: string) {
  if (!timeStr) return 0;
  const match = timeStr.match(/(\d+):(\d+)\s*(AM|PM)/i);
  if (!match) return 0;
  let hours = parseInt(match[1], 10);
  const minutes = parseInt(match[2], 10);
  const period = match[3].toUpperCase();
  if (period === 'PM' && hours < 12) hours += 12;
  if (period === 'AM' && hours === 12) hours = 0;
  return hours * 60 + minutes;
}

function getShiftCategory(startTime: string): 'BREAKFAST' | 'LUNCH' | 'DINNER' | 'LATE_NIGHT' {
  const startMins = parseTimeMinutes(startTime);
  if (startMins < 630) return 'BREAKFAST'; // Before 10:30 AM
  if (startMins < 900) return 'LUNCH';     // 10:30 AM - 3:00 PM
  if (startMins < 1260) return 'DINNER';   // 3:00 PM - 9:00 PM
  return 'LATE_NIGHT';                     // After 9:00 PM
}

export function UpcomingTrucksSidePanel({
  schedules,
  locations,
  trucks,
  selectedScheduleId,
  onSelectSchedule,
  onSelectShift,
  onSelectLocation,
  userCoords
}: UpcomingTrucksSidePanelProps) {
  const [dateFilter, setDateFilter] = useState<DateFilterOption>('ALL');
  const [shiftFilter, setShiftFilter] = useState<ShiftFilterOption>('ALL');
  const [sortByDistance, setSortByDistance] = useState<boolean>(Boolean(userCoords));

  const todayStr = useMemo(() => new Date().toISOString().split('T')[0], []);
  const tomorrowStr = useMemo(() => {
    const d = new Date();
    d.setDate(d.getDate() + 1);
    return d.toISOString().split('T')[0];
  }, []);

  const weekendDates = useMemo(() => {
    const dates: string[] = [];
    const d = new Date();
    for (let i = 0; i < 7; i++) {
      const day = d.getDay();
      if (day === 5 || day === 6 || day === 0) { // Fri, Sat, Sun
        dates.push(d.toISOString().split('T')[0]);
      }
      d.setDate(d.getDate() + 1);
    }
    return dates;
  }, []);

  // Filter schedules
  const filteredRoster = useMemo(() => {
    return schedules.filter(sched => {
      if ((sched as any).eventType === 'private_catering') return false;
      
      // Date Filter
      if (dateFilter === 'TODAY' && sched.date !== todayStr) return false;
      if (dateFilter === 'TOMORROW' && sched.date !== tomorrowStr) return false;
      if (dateFilter === 'WEEKEND' && !weekendDates.includes(sched.date)) return false;

      // Shift Time Filter
      if (shiftFilter !== 'ALL') {
        const cat = getShiftCategory(sched.startTime);
        if (cat !== shiftFilter) return false;
      }

      return true;
    }).map(sched => {
      const loc = locations[sched.locationId];
      const truck = trucks[sched.truckId];
      let distMiles: number | null = null;

      if (userCoords && loc && typeof loc.latitude === 'number' && typeof loc.longitude === 'number') {
        distMiles = calculateDistanceMiles(userCoords.lat, userCoords.lng, loc.latitude, loc.longitude);
      }

      const now = new Date();
      const currentMins = now.getHours() * 60 + now.getMinutes();
      const isToday = sched.date === todayStr;
      const startMins = parseTimeMinutes(sched.startTime);
      const endMins = parseTimeMinutes(sched.endTime);
      
      let isServingNow = false;
      if (isToday && currentMins >= startMins && currentMins <= endMins) {
        isServingNow = true;
      }

      return {
        schedule: sched,
        location: loc,
        truck,
        distMiles,
        isServingNow
      };
    }).sort((a, b) => {
      // Prioritize serving now
      if (a.isServingNow && !b.isServingNow) return -1;
      if (!a.isServingNow && b.isServingNow) return 1;

      if (sortByDistance && a.distMiles !== null && b.distMiles !== null) {
        return a.distMiles - b.distMiles;
      }

      // Sort by date and time
      if (a.schedule.date !== b.schedule.date) {
        return a.schedule.date.localeCompare(b.schedule.date);
      }
      return parseTimeMinutes(a.schedule.startTime) - parseTimeMinutes(b.schedule.startTime);
    });
  }, [schedules, locations, trucks, dateFilter, shiftFilter, sortByDistance, todayStr, tomorrowStr, weekendDates, userCoords]);

  return (
    <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200/80 dark:border-slate-800 shadow-sm flex flex-col h-full overflow-hidden">
      {/* Panel Sticky Header */}
      <div className="p-4 bg-slate-900 text-white border-b border-slate-800 space-y-3 shrink-0">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <div className="p-1.5 bg-amber-500/20 text-amber-400 rounded-lg">
              <TruckIcon className="w-4 h-4" />
            </div>
            <div>
              <h3 className="font-black text-sm text-white flex items-center gap-2">
                <span>Upcoming Trucks & Spots</span>
                <span className="text-[10px] bg-amber-500 text-slate-950 font-black px-2 py-0.2 rounded-full">
                  {filteredRoster.length}
                </span>
              </h3>
              <p className="text-2xs text-slate-400">
                {userCoords ? 'Distances calculated from your entered address' : 'Real-time schedule radar'}
              </p>
            </div>
          </div>

          {userCoords && (
            <button
              type="button"
              onClick={() => setSortByDistance(prev => !prev)}
              className={`text-2xs font-extrabold px-2.5 py-1 rounded-lg border transition-all cursor-pointer flex items-center gap-1 ${
                sortByDistance 
                  ? 'bg-amber-500 text-slate-950 border-amber-400 shadow-2xs' 
                  : 'bg-slate-800 text-slate-300 border-slate-700 hover:bg-slate-700'
              }`}
              title="Sort by distance from your entered address"
            >
              <ArrowUpDown className="w-3 h-3" />
              <span>{sortByDistance ? 'Nearest First' : 'By Date/Time'}</span>
            </button>
          )}
        </div>

        {/* Date Filter Tabs */}
        <div className="space-y-2">
          <div className="flex items-center justify-between text-2xs text-slate-400 font-bold uppercase tracking-wider">
            <span>Filter by Date:</span>
            {userCoords && (
              <span className="text-amber-400 flex items-center gap-1">
                <Navigation className="w-2.5 h-2.5" /> GPS Active
              </span>
            )}
          </div>

          <div className="grid grid-cols-4 gap-1 p-1 bg-slate-950/80 rounded-xl border border-slate-800 text-2xs font-bold">
            <button
              type="button"
              onClick={() => setDateFilter('ALL')}
              className={`py-1 rounded-lg transition-all cursor-pointer text-center ${
                dateFilter === 'ALL' ? 'bg-amber-500 text-slate-950 font-black shadow-xs' : 'text-slate-400 hover:text-white'
              }`}
            >
              All Dates
            </button>
            <button
              type="button"
              onClick={() => setDateFilter('TODAY')}
              className={`py-1 rounded-lg transition-all cursor-pointer text-center ${
                dateFilter === 'TODAY' ? 'bg-amber-500 text-slate-950 font-black shadow-xs' : 'text-slate-400 hover:text-white'
              }`}
            >
              Today
            </button>
            <button
              type="button"
              onClick={() => setDateFilter('TOMORROW')}
              className={`py-1 rounded-lg transition-all cursor-pointer text-center ${
                dateFilter === 'TOMORROW' ? 'bg-amber-500 text-slate-950 font-black shadow-xs' : 'text-slate-400 hover:text-white'
              }`}
            >
              Tomorrow
            </button>
            <button
              type="button"
              onClick={() => setDateFilter('WEEKEND')}
              className={`py-1 rounded-lg transition-all cursor-pointer text-center ${
                dateFilter === 'WEEKEND' ? 'bg-amber-500 text-slate-950 font-black shadow-xs' : 'text-slate-400 hover:text-white'
              }`}
            >
              Weekend
            </button>
          </div>
        </div>

        {/* Shift Time Filter Chips */}
        <div className="flex items-center gap-1 overflow-x-auto pb-0.5 custom-scrollbar text-2xs font-bold">
          <span className="text-slate-400 shrink-0 mr-1">Shift:</span>
          {(['ALL', 'BREAKFAST', 'LUNCH', 'DINNER', 'LATE_NIGHT'] as ShiftFilterOption[]).map(shift => {
            const labels: Record<ShiftFilterOption, string> = {
              ALL: 'All Shifts',
              BREAKFAST: '🌅 Morning',
              LUNCH: '☀️ Lunch',
              DINNER: '🌙 Dinner',
              LATE_NIGHT: '🌌 Late Night'
            };
            return (
              <button
                key={shift}
                type="button"
                onClick={() => setShiftFilter(shift)}
                className={`px-2.5 py-1 rounded-lg shrink-0 transition-all cursor-pointer ${
                  shiftFilter === shift 
                    ? 'bg-emerald-500 text-white font-black shadow-2xs' 
                    : 'bg-slate-800 text-slate-300 hover:bg-slate-700'
                }`}
              >
                {labels[shift]}
              </button>
            );
          })}
        </div>
      </div>

      {/* Scrollable Roster Container */}
      <div className="flex-1 overflow-y-auto p-3 space-y-2.5 custom-scrollbar min-h-0 bg-slate-50/50 dark:bg-slate-900/50">
        {filteredRoster.length > 0 ? (
          filteredRoster.map(({ schedule, location, truck, distMiles, isServingNow }) => {
            const isSelected = selectedScheduleId === schedule.id;
            const logoSrc = getTruckLogoImage(truck);

            return (
              <div
                key={`side-roster-${schedule.id}`}
                onClick={() => {
                  if (onSelectSchedule) onSelectSchedule(schedule.id);
                }}
                className={`p-3 rounded-2xl border transition-all cursor-pointer flex flex-col gap-2 relative ${
                  isSelected
                    ? 'bg-amber-500/10 border-amber-500/80 ring-2 ring-amber-500/40 dark:bg-amber-950/30'
                    : 'bg-white dark:bg-slate-800/90 hover:bg-slate-100/80 dark:hover:bg-slate-800 border-slate-200/80 dark:border-slate-700 shadow-2xs'
                }`}
              >
                {/* Top Row: Truck info + Serving badge */}
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <img
                      src={logoSrc}
                      alt={truck?.name || 'Food Truck'}
                      className="w-10 h-10 rounded-xl object-cover border border-slate-200 dark:border-slate-700 shrink-0 bg-white"
                    />
                    <div className="min-w-0">
                      <h4 className="font-black text-sm text-slate-900 dark:text-white truncate flex items-center gap-1.5">
                        <span>{truck?.name || 'Food Truck'}</span>
                      </h4>
                      <p className="text-2xs font-extrabold text-indigo-600 dark:text-indigo-400 truncate">
                        {truck?.cuisine || 'Gourmet Cuisine'}
                      </p>
                    </div>
                  </div>

                  <div className="flex flex-col items-end gap-1 shrink-0">
                    {isServingNow ? (
                      <span className="bg-emerald-500 text-white font-black text-3xs px-2 py-0.5 rounded-full flex items-center gap-1 shadow-2xs">
                        <span className="w-1.5 h-1.5 rounded-full bg-white animate-pulse" />
                        Serving Now
                      </span>
                    ) : (
                      <span className="bg-amber-100 dark:bg-amber-950/80 text-amber-800 dark:text-amber-300 border border-amber-200 dark:border-amber-800 font-bold text-3xs px-2 py-0.5 rounded-full">
                        Scheduled
                      </span>
                    )}

                    {distMiles !== null && (
                      <span className="bg-amber-500/20 text-amber-900 dark:text-amber-300 font-black text-3xs px-2 py-0.5 rounded-full flex items-center gap-0.5">
                        <MapPin className="w-2.5 h-2.5 text-amber-600" />
                        {distMiles.toFixed(1)} mi away
                      </span>
                    )}
                  </div>
                </div>

                {/* Spot Location & Time details */}
                <div className="bg-slate-50 dark:bg-slate-900/60 p-2 rounded-xl border border-slate-100 dark:border-slate-800/80 text-2xs space-y-1">
                  <div className="flex items-center justify-between text-slate-700 dark:text-slate-300 font-bold">
                    <span className="flex items-center gap-1 truncate text-slate-900 dark:text-white font-black">
                      <MapPin className="w-3 h-3 text-amber-500 shrink-0" />
                      {location?.name || 'Location Spot'}
                    </span>
                    <span className="text-slate-500 shrink-0">
                      Spot #{schedule.spotNumber || 1}
                    </span>
                  </div>

                  <div className="flex items-center justify-between text-slate-500 dark:text-slate-400">
                    <span className="flex items-center gap-1 font-semibold">
                      <Calendar className="w-3 h-3 text-indigo-500 shrink-0" />
                      {schedule.date === todayStr ? 'Today' : (schedule.date === tomorrowStr ? 'Tomorrow' : schedule.date)}
                    </span>
                    <span className="flex items-center gap-1 font-bold text-slate-800 dark:text-slate-200">
                      <Clock className="w-3 h-3 text-emerald-500 shrink-0" />
                      {schedule.startTime} - {schedule.endTime}
                    </span>
                  </div>
                </div>

                {/* Action buttons */}
                <div className="flex items-center justify-between pt-1 gap-2">
                  {onSelectLocation && location && (
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        onSelectLocation(location);
                      }}
                      className="text-3xs font-bold text-emerald-700 dark:text-emerald-300 hover:underline flex items-center gap-1"
                    >
                      <span>📍 Spot Hub Modal</span>
                    </button>
                  )}

                  <div className="flex items-center gap-1.5 ml-auto">
                    {onSelectShift && (
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          onSelectShift(schedule, truck || null, location || null);
                        }}
                        className="px-2.5 py-1 bg-amber-500 hover:bg-amber-400 text-slate-950 font-black text-3xs rounded-lg transition-colors flex items-center gap-1 cursor-pointer"
                      >
                        <Sparkles className="w-3 h-3" />
                        <span>Inspect Shift</span>
                      </button>
                    )}
                  </div>
                </div>
              </div>
            );
          })
        ) : (
          <div className="p-8 text-center space-y-2">
            <Compass className="w-8 h-8 text-slate-400 mx-auto" />
            <h5 className="font-bold text-xs text-slate-700 dark:text-slate-300">No Food Trucks Found</h5>
            <p className="text-2xs text-slate-500 max-w-xs mx-auto">
              No upcoming schedules match your selected Date or Shift filters. Try selecting "All Dates" or "All Shifts".
            </p>
            <button
              type="button"
              onClick={() => {
                setDateFilter('ALL');
                setShiftFilter('ALL');
              }}
              className="mt-2 text-2xs font-extrabold text-indigo-600 dark:text-indigo-400 hover:underline cursor-pointer"
            >
              Reset Filters
            </button>
          </div>
        )}
      </div>

      {/* Footer */}
      <div className="p-2.5 bg-slate-100 dark:bg-slate-950 border-t border-slate-200 dark:border-slate-800 text-3xs text-slate-500 text-center font-bold">
        <span>Click any card to focus & highlight pin on the map</span>
      </div>
    </div>
  );
}
