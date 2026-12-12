import React from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { 
  Clock, MapPin, Truck as TruckIcon, Navigation, 
  ChevronRight, Tag, Calendar as CalendarIcon, Sparkles, RefreshCw
} from 'lucide-react';
import { Location, Schedule, Truck } from '../../types';
import { AddToCalendarButton } from '../calendar/AddToCalendarButton';
import { RemindMeButton } from '../calendar/RemindMeButton';
import { getTruckLogoImage } from '../../utils/defaultImages';
import { formatTimeRange12h } from '../../utils/timeUtils';
import { getActiveSpecialOfferLabel } from '../../utils/specialOfferUtils';

export interface DailyRosterBoxProps {
  selectedDateStr: string;
  schedules: Schedule[];
  locations: Record<string, Location>;
  trucks: Record<string, Truck>;
  onSelectShift?: (schedule: Schedule, truck: Truck | null, location: Location | null) => void;
  onSelectLocation?: (location: Location) => void;
  onResetToday?: () => void;
}

// Framer Motion staggered variants for Daily Roster items
const containerVariants = {
  hidden: { opacity: 0 },
  show: {
    opacity: 1,
    transition: {
      staggerChildren: 0.06,
      delayChildren: 0.03
    }
  }
};

const itemVariants = {
  hidden: { 
    opacity: 0, 
    y: 12,
    scale: 0.98
  },
  show: { 
    opacity: 1, 
    y: 0,
    scale: 1,
    transition: {
      type: 'spring' as const,
      stiffness: 350,
      damping: 25
    }
  }
};

export function DailyRosterBox({
  selectedDateStr,
  schedules,
  locations,
  trucks,
  onSelectShift,
  onSelectLocation,
  onResetToday
}: DailyRosterBoxProps) {
  // Format the selected date for human display (e.g., "Monday, Oct 12, 2026")
  const selectedDateFormatted = React.useMemo(() => {
    if (!selectedDateStr) return '';
    const parts = selectedDateStr.split('-');
    if (parts.length !== 3) return selectedDateStr;
    const dateObj = new Date(parseInt(parts[0], 10), parseInt(parts[1], 10) - 1, parseInt(parts[2], 10));
    return dateObj.toLocaleDateString('en-US', {
      weekday: 'short',
      month: 'short',
      day: 'numeric',
      year: 'numeric'
    });
  }, [selectedDateStr]);

  // Filter schedules for the selected date
  const daySchedules = React.useMemo(() => {
    return schedules.filter(s => s.date === selectedDateStr);
  }, [schedules, selectedDateStr]);

  const isToday = React.useMemo(() => {
    const todayStr = new Date().toISOString().split('T')[0];
    return selectedDateStr === todayStr;
  }, [selectedDateStr]);

  return (
    <div className="bg-white dark:bg-slate-900 rounded-3xl border border-slate-200 dark:border-slate-800 shadow-md p-4 sm:p-5 flex flex-col gap-3">
      {/* Header Bar */}
      <div className="flex flex-wrap items-center justify-between pb-3 border-b border-slate-200 dark:border-slate-800 gap-2">
        <div className="flex items-center gap-2">
          <div className="p-2 bg-amber-500 text-slate-950 rounded-xl font-bold shrink-0 shadow-2xs">
            <TruckIcon className="w-4 h-4" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <span className="text-[10px] font-black uppercase tracking-wider text-amber-600 dark:text-amber-400 bg-amber-500/10 px-2 py-0.5 rounded-md">
                Daily Roster
              </span>
              {isToday && (
                <span className="text-[10px] font-black text-indigo-600 dark:text-indigo-400 bg-indigo-500/10 px-2 py-0.5 rounded-md">
                  Today
                </span>
              )}
            </div>
            <h3 className="text-sm sm:text-base font-black text-slate-900 dark:text-white leading-tight mt-0.5">
              {selectedDateFormatted || 'Selected Date'}
            </h3>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <span className="px-2.5 py-1 bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-xs font-black text-slate-700 dark:text-slate-300 shadow-2xs">
            {daySchedules.length} {daySchedules.length === 1 ? 'Shift' : 'Shifts'}
          </span>

          {!isToday && onResetToday && (
            <button
              onClick={onResetToday}
              className="text-xs text-amber-600 dark:text-amber-400 font-bold hover:underline cursor-pointer flex items-center gap-1 bg-amber-500/10 px-2.5 py-1 rounded-xl"
              title="Reset view to today's date"
            >
              <RefreshCw className="w-3 h-3" />
              <span>Today</span>
            </button>
          )}
        </div>
      </div>

      {/* Animated Roster List with Staggered Entrance */}
      <AnimatePresence mode="wait">
        {daySchedules.length === 0 ? (
          <motion.div
            key={`empty-${selectedDateStr}`}
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -8 }}
            transition={{ duration: 0.2 }}
            className="py-6 text-center text-slate-400 dark:text-slate-500 space-y-1.5 bg-slate-50/50 dark:bg-slate-800/30 rounded-2xl border border-slate-200/80 dark:border-slate-800/60 p-4"
          >
            <Clock className="w-7 h-7 mx-auto text-slate-300 dark:text-slate-600" />
            <p className="text-xs sm:text-sm font-bold text-slate-700 dark:text-slate-300">No food trucks scheduled for this date</p>
            <p className="text-[11px] text-slate-400 dark:text-slate-500">Select another date on the calendar matrix to view active shifts.</p>
          </motion.div>
        ) : (
          <motion.div
            key={`list-${selectedDateStr}`}
            variants={containerVariants}
            initial="hidden"
            animate="show"
            exit="hidden"
            className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 max-h-[380px] overflow-y-auto pr-1"
          >
            {daySchedules.map((sched) => {
              const truck = trucks[sched.truckId];
              const loc = locations[sched.locationId];
              const truckName = truck?.name || 'Food Truck';
              const cuisine = truck?.cuisine || 'Street Food';
              const logoImage = getTruckLogoImage(truck);

              const promoBadge = getActiveSpecialOfferLabel(truck, sched);

              const calendarEvent = {
                title: `${truckName} at ${loc?.name || 'Bellevue Hub'}`,
                description: `${truckName} (${cuisine}) serving at ${loc?.name || 'Location'}. Address: ${loc?.address || ''}.${sched.notes ? ` Special: ${sched.notes}` : ''}`,
                location: `${loc?.name || ''}, ${loc?.address || ''}`,
                date: sched.date,
                startTime: sched.startTime,
                endTime: sched.endTime
              };

              const googleMapsUrl = loc ? `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(`${loc.name}, ${loc.address}`)}` : '#';

              return (
                <motion.div
                  key={sched.id}
                  variants={itemVariants}
                  whileHover={{ scale: 1.01, x: 2 }}
                  whileTap={{ scale: 0.99 }}
                  onClick={() => {
                    if (onSelectShift) {
                      onSelectShift(sched, truck || null, loc || null);
                    } else if (loc && onSelectLocation) {
                      onSelectLocation(loc);
                    }
                  }}
                  className="bg-slate-50/80 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700/80 hover:border-amber-400 dark:hover:border-amber-500/70 rounded-2xl p-3 shadow-2xs hover:shadow-sm transition-colors flex flex-col gap-2 cursor-pointer group/item"
                >
                  <div className="flex items-start gap-2.5">
                    <img
                      src={logoImage}
                      alt={truckName}
                      className="w-10 h-10 rounded-xl object-cover border border-slate-200 dark:border-slate-700 shrink-0"
                      onError={(e) => {
                        (e.target as HTMLElement).style.display = 'none';
                      }}
                    />

                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between gap-1">
                        <span className="font-black text-xs sm:text-sm text-slate-900 dark:text-white group-hover/item:text-amber-500 transition-colors truncate">
                          {truckName}
                        </span>

                        <span className="text-[10px] font-bold text-indigo-600 dark:text-indigo-400 bg-indigo-50 dark:bg-indigo-950/60 px-1.5 py-0.5 rounded shrink-0">
                          {cuisine}
                        </span>
                      </div>

                      <div className="mt-0.5 flex flex-wrap items-center gap-2 text-[11px] text-slate-600 dark:text-slate-300">
                        <span className="flex items-center gap-1 font-bold text-slate-800 dark:text-slate-200">
                          <Clock className="w-3 h-3 text-amber-500" />
                          {formatTimeRange12h(sched.startTime, sched.endTime)}
                        </span>
                        {sched.spotNumber && (
                          <span className="bg-amber-100 dark:bg-amber-900/60 text-amber-900 dark:text-amber-200 font-extrabold px-1.5 py-0.2 rounded text-[10px]">
                            Spot #{sched.spotNumber}
                          </span>
                        )}
                      </div>

                      {loc && (
                        <div className="mt-1 text-[11px] text-slate-500 dark:text-slate-400 flex items-center gap-1 truncate">
                          <MapPin className="w-3 h-3 text-slate-400 shrink-0" />
                          <span className="truncate font-medium">{loc.name}</span>
                        </div>
                      )}
                    </div>
                  </div>

                  {promoBadge && (
                    <div className="px-2 py-0.5 bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-900/60 rounded-lg text-[10px] text-rose-800 dark:text-rose-300 font-bold flex items-center gap-1">
                      <Tag className="w-3 h-3 text-rose-600 shrink-0" />
                      <span className="truncate">{promoBadge}</span>
                    </div>
                  )}

                  <div className="flex items-center justify-between pt-1.5 border-t border-slate-200/60 dark:border-slate-700/60" onClick={(e) => e.stopPropagation()}>
                    <a
                      href={googleMapsUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-[11px] font-bold text-indigo-600 dark:text-indigo-400 hover:underline flex items-center gap-1"
                    >
                      <Navigation className="w-3 h-3" />
                      <span>Directions</span>
                    </a>

                    <div className="flex items-center gap-1.5">
                      <RemindMeButton
                        event={{
                          eventId: sched.id,
                          title: calendarEvent.title,
                          truckName: truckName,
                          cuisine: cuisine,
                          locationName: loc?.name || 'Bellevue Spot',
                          address: loc?.address || '',
                          date: sched.date,
                          startTime: sched.startTime,
                          endTime: sched.endTime,
                          description: sched.notes
                        }}
                        variant="compact"
                        buttonText="Remind"
                      />
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          if (onSelectShift) {
                            onSelectShift(sched, truck || null, loc || null);
                          } else if (loc && onSelectLocation) {
                            onSelectLocation(loc);
                          }
                        }}
                        className="px-2 py-0.5 bg-amber-50 dark:bg-amber-950/60 hover:bg-amber-100 dark:hover:bg-amber-900/60 text-amber-900 dark:text-amber-200 border border-amber-200 dark:border-amber-800 rounded-md text-[10px] font-bold transition-colors cursor-pointer flex items-center gap-0.5 shadow-2xs"
                        title="Click to view full shift details"
                      >
                        <span>Info</span>
                        <ChevronRight className="w-3 h-3 text-amber-600 dark:text-amber-400" />
                      </button>
                    </div>
                  </div>
                </motion.div>
              );
            })}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

