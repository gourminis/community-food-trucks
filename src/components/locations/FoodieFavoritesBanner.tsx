import React from 'react';
import { Star, Truck as TruckIcon, MapPin, Clock, ChevronRight, Heart, Sparkles, Navigation } from 'lucide-react';
import { Truck, Schedule, Location } from '../../types';
import { Link } from 'react-router-dom';
import { getTruckLogoImage } from '../../utils/defaultImages';

interface FoodieFavoritesBannerProps {
  favoriteIds: string[];
  trucks: Record<string, Truck>;
  schedules: Schedule[];
  locations: Record<string, Location>;
  isFilterActive: boolean;
  onToggleFilter: () => void;
  onSelectLocation?: (location: Location) => void;
}

export function FoodieFavoritesBanner({
  favoriteIds,
  trucks,
  schedules,
  locations,
  isFilterActive,
  onToggleFilter,
  onSelectLocation
}: FoodieFavoritesBannerProps) {
  if (favoriteIds.length === 0) return null;

  const todayStr = new Date().toISOString().split('T')[0];

  // Active schedules today for favorited trucks
  const activeFavoriteSchedules = schedules.filter(
    s => favoriteIds.includes(s.truckId) && s.date === todayStr
  );

  const favoritedTrucksList = favoriteIds.map(id => trucks[id]).filter(Boolean);

  if (favoritedTrucksList.length === 0) return null;

  return (
    <div className="bg-gradient-to-r from-amber-500/10 via-amber-400/5 to-transparent dark:from-amber-950/40 dark:via-amber-900/10 dark:to-transparent border border-amber-300/80 dark:border-amber-700/60 rounded-3xl p-4 sm:p-5 shadow-2xs overflow-hidden transition-all">
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        {/* Left: Headline & Fav Avatar Cluster */}
        <div className="flex items-start sm:items-center gap-3.5">
          <div className="p-3 bg-amber-500 text-slate-950 rounded-2xl shadow-xs shrink-0 mt-0.5 sm:mt-0">
            <Star className="w-5 h-5 fill-slate-950" />
          </div>

          <div>
            <div className="flex items-center gap-2 flex-wrap">
              <span className="text-[10px] font-black uppercase tracking-wider bg-amber-200 dark:bg-amber-900 text-amber-900 dark:text-amber-200 px-2 py-0.5 rounded-full border border-amber-300 dark:border-amber-800">
                VIP Foodie Tracker
              </span>
              <span className="text-xs font-black text-amber-800 dark:text-amber-300">
                {activeFavoriteSchedules.length > 0 
                  ? `⭐ ${activeFavoriteSchedules.length} of your favorite trucks serving today!`
                  : `You follow ${favoritedTrucksList.length} favorite trucks`}
              </span>
            </div>

            <h3 className="text-base sm:text-lg font-black text-slate-900 dark:text-white mt-0.5">
              Locate My Favorite Food Trucks
            </h3>

            {/* Favorite Truck Logo Avatars */}
            <div className="mt-2 flex items-center gap-1.5 flex-wrap">
              {favoritedTrucksList.slice(0, 5).map(truck => {
                const logo = getTruckLogoImage(truck);
                const hasShiftToday = activeFavoriteSchedules.some(s => s.truckId === truck.id);

                return (
                  <Link
                    key={truck.id}
                    to={`/trucks/${truck.id}`}
                    className="relative group shrink-0"
                    title={`${truck.name} (${truck.cuisine})`}
                  >
                    <img
                      src={logo}
                      alt={truck.name}
                      className={`w-8 h-8 rounded-full object-cover border-2 shadow-xs transition-transform group-hover:scale-110 ${
                        hasShiftToday 
                          ? 'border-emerald-500 ring-2 ring-emerald-400/50' 
                          : 'border-white dark:border-slate-800'
                      }`}
                      onError={(e) => {
                        (e.target as HTMLElement).style.display = 'none';
                      }}
                    />
                    {hasShiftToday && (
                      <span className="absolute -bottom-0.5 -right-0.5 w-2.5 h-2.5 bg-emerald-500 border-2 border-white rounded-full"></span>
                    )}
                  </Link>
                );
              })}

              {favoritedTrucksList.length > 5 && (
                <span className="text-xs font-bold text-slate-500 dark:text-slate-400 pl-1">
                  +{favoritedTrucksList.length - 5} more
                </span>
              )}
            </div>
          </div>
        </div>

        {/* Right: Quick Filter Toggle Button */}
        <div className="flex items-center gap-2 self-start md:self-center">
          <button
            onClick={onToggleFilter}
            className={`px-4 py-2.5 rounded-2xl text-xs font-black transition-all cursor-pointer flex items-center gap-2 shadow-2xs ${
              isFilterActive
                ? 'bg-amber-500 text-slate-950 shadow-md ring-2 ring-amber-300 font-black'
                : 'bg-white dark:bg-slate-800 hover:bg-amber-50 dark:hover:bg-slate-700 text-slate-800 dark:text-white border border-amber-200 dark:border-slate-700'
            }`}
          >
            <Heart className={`w-4 h-4 ${isFilterActive ? 'fill-slate-950 text-slate-950' : 'text-rose-500'}`} />
            <span>{isFilterActive ? 'Showing Favorites Only (Active)' : 'Filter to My Favorites'}</span>
          </button>
        </div>
      </div>

      {/* If favorites have shifts today, show mini roster pills */}
      {activeFavoriteSchedules.length > 0 && (
        <div className="mt-3.5 pt-3 border-t border-amber-200/60 dark:border-amber-800/40 flex items-center gap-2 overflow-x-auto no-scrollbar pb-1 text-xs">
          <span className="text-[11px] font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wide shrink-0">
            Serving Today:
          </span>
          {activeFavoriteSchedules.map(s => {
            const truck = trucks[s.truckId];
            const loc = locations[s.locationId];
            if (!truck || !loc) return null;

            return (
              <div
                key={`fav-strip-${s.id}`}
                className="bg-white dark:bg-slate-800/90 border border-amber-200 dark:border-slate-700 px-3 py-1.5 rounded-xl flex items-center gap-2 shrink-0 shadow-2xs"
              >
                <span className="font-black text-slate-900 dark:text-white truncate max-w-[120px]">
                  {truck.name}
                </span>
                <span className="text-slate-400">·</span>
                <button
                  onClick={() => onSelectLocation && onSelectLocation(loc)}
                  className="text-amber-600 dark:text-amber-400 hover:underline font-bold truncate max-w-[140px] cursor-pointer"
                >
                  {loc.name}
                </button>
                <span className="text-[10px] text-slate-500 dark:text-slate-400">
                  {s.startTime}
                </span>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
