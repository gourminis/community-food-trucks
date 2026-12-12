import { useState, useMemo } from 'react';
import { Link } from 'react-router-dom';
import { Truck as TruckType, Schedule, Location } from '../types';
import { useTrucks, useSchedules, useLocations, SkeletonHeader, SkeletonGrid } from '../hooks/useFirestore';
import { 
  Truck, 
  Search, 
  X, 
  Settings, 
  SlidersHorizontal,
  Calendar,
  AlertCircle,
  Heart
} from 'lucide-react';
import { PublicTruckCard } from '../components/trucks/PublicTruckCard';
import { useFavorites } from '../hooks/useFavorites';

export function Trucks() {
  const { favoriteIds, favoritesCount } = useFavorites();
  const { data: rawTrucks, loading: trucksLoading, error: trucksError } = useTrucks();
  const trucks = useMemo(
    () =>
      rawTrucks
        .filter((t) => !/^test\s+truck$/i.test((t.name || '').trim()))
        .map((t) => ({
          ...t,
          cuisine: typeof t.cuisine === 'string' ? t.cuisine.replace(/\bBBW\b/g, 'BBQ') : t.cuisine,
        })),
    [rawTrucks]
  );
  const { data: schedules } = useSchedules();
  const { data: rawLocations } = useLocations();

  const locations = useMemo(() => {
    const locMap: Record<string, Location> = {};
    rawLocations.forEach(loc => {
      locMap[loc.id] = loc;
    });
    return locMap;
  }, [rawLocations]);

  const loading = trucksLoading;
  const error = trucksError ? 'Failed to load food trucks directory.' : '';

  // Filtering & Search
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCuisine, setSelectedCuisine] = useState<string>('All');
  const [showOnlyFavorites, setShowOnlyFavorites] = useState(false);

  // Compute unique cuisines for filter pills
  const availableCuisines = useMemo(() => {
    const set = new Set<string>();
    trucks.forEach(t => {
      if (t.cuisine) {
        // Split if comma separated or use as is
        const parts = t.cuisine.split(',').map(s => s.trim()).filter(Boolean);
        parts.forEach(p => set.add(p));
      }
    });
    return Array.from(set).sort();
  }, [trucks]);

  // Filter trucks based on search, cuisine, and favorites
  const filteredTrucks = useMemo(() => {
    return trucks.filter(truck => {
      if (showOnlyFavorites && !favoriteIds.includes(truck.id)) {
        return false;
      }

      const q = searchQuery.toLowerCase().trim();
      const matchesSearch = !q || 
        truck.name.toLowerCase().includes(q) ||
        (truck.cuisine && truck.cuisine.toLowerCase().includes(q)) ||
        (truck.description && truck.description.toLowerCase().includes(q));

      const matchesCuisine = selectedCuisine === 'All' ||
        (truck.cuisine && truck.cuisine.toLowerCase().includes(selectedCuisine.toLowerCase()));

      return matchesSearch && matchesCuisine;
    });
  }, [trucks, searchQuery, selectedCuisine, showOnlyFavorites, favoriteIds]);

  if (loading) {
    return (
      <div className="space-y-8">
        <SkeletonHeader />
        <div className="h-12 bg-slate-200/70 rounded-2xl animate-pulse" />
        <SkeletonGrid count={6} />
      </div>
    );
  }

  return (
    <div className="space-y-8">
      {/* Header with Quick Actions */}
      <header className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <div className="flex items-center gap-3 flex-wrap">
            <h1 className="font-display text-3xl sm:text-4xl font-bold tracking-tight text-stone-950 dark:text-white">Food Trucks</h1>
            <span className="inline-flex items-center px-3 py-1 rounded-full text-xs font-bold bg-amber-50 dark:bg-amber-500/15 text-amber-800 dark:text-amber-300 border border-amber-200 dark:border-amber-500/30">
              {trucks.length} Registered
            </span>
          </div>
          <p className="mt-1.5 text-sm sm:text-base text-stone-600 dark:text-slate-400">
            Discover mobile kitchens, artisan street cuisine, and upcoming stops across Seattle, Bellevue &amp; Puget Sound.
          </p>
        </div>

        <Link
          to="/portal"
          className="min-h-[44px] inline-flex items-center gap-2 px-4 py-2.5 bg-stone-950 hover:bg-stone-800 dark:bg-amber-400 dark:hover:bg-amber-300 text-white dark:text-stone-950 rounded-xl text-sm font-bold transition-colors shadow-xs self-start"
        >
          <Settings className="h-4 w-4 text-amber-400 dark:text-stone-950" />
          <span>Owner Portal</span>
        </Link>
      </header>

      {/* Search & Filter Controls */}
      <div className="bg-white dark:bg-slate-900 p-4 rounded-2xl border border-stone-200 dark:border-slate-800 shadow-xs space-y-3.5">
        <div className="flex flex-col sm:flex-row gap-3">
          {/* Search Input */}
          <div className="relative flex-1">
            <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
            <input
              type="text"
              value={searchQuery}
              onChange={e => setSearchQuery(e.target.value)}
              placeholder="Search trucks by name, cuisine, or flavor (e.g., Tacos, Korean, BBQ)..."
              className="w-full min-h-[44px] pl-10 pr-10 py-2.5 bg-stone-50 dark:bg-slate-800 border border-stone-200 dark:border-slate-700 rounded-xl text-base sm:text-sm text-stone-900 dark:text-white placeholder:text-stone-400 dark:placeholder:text-slate-400 focus:outline-hidden focus:ring-2 focus:ring-amber-500 focus:bg-white dark:focus:bg-slate-800 transition-all"
            />
            {searchQuery && (
              <button
                onClick={() => setSearchQuery('')}
                className="absolute right-2 top-1/2 -translate-y-1/2 min-h-[36px] min-w-[36px] flex items-center justify-center text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 rounded-lg cursor-pointer"
                aria-label="Clear search"
              >
                <X className="h-4 w-4" />
              </button>
            )}
          </div>

          {/* Quick Favorites Filter Toggle */}
          <button
            onClick={() => setShowOnlyFavorites(!showOnlyFavorites)}
            className={`min-h-[44px] inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl text-xs sm:text-sm font-bold transition-all cursor-pointer border ${
              showOnlyFavorites
                ? 'bg-rose-500 text-white border-rose-600 shadow-rose-200 shadow-sm'
                : 'bg-stone-50 dark:bg-slate-800 text-stone-700 dark:text-slate-200 hover:bg-rose-50 dark:hover:bg-rose-950/40 hover:text-rose-600 border-stone-200 dark:border-slate-700 hover:border-rose-200'
            }`}
          >
            <Heart className={`w-4 h-4 ${showOnlyFavorites || favoritesCount > 0 ? 'fill-current' : ''}`} />
            <span>Favorites</span>
            {favoritesCount > 0 && (
              <span className={`px-1.5 py-0.2 text-[11px] rounded-full font-black ${
                showOnlyFavorites ? 'bg-white text-rose-600' : 'bg-rose-500 text-white'
              }`}>
                {favoritesCount}
              </span>
            )}
          </button>
        </div>

        {/* Cuisine Filter Pills */}
        {availableCuisines.length > 0 && (
          <div className="flex items-center gap-2 pt-1 overflow-x-auto pb-1 no-scrollbar">
            <span className="text-xs font-semibold text-stone-500 dark:text-slate-400 flex items-center gap-1 shrink-0 mr-1">
              <SlidersHorizontal className="h-3.5 w-3.5" />
              Cuisine:
            </span>
            <button
              onClick={() => setSelectedCuisine('All')}
              className={`min-h-[38px] px-3.5 py-1.5 rounded-full text-xs font-bold shrink-0 transition-colors cursor-pointer ${
                selectedCuisine === 'All'
                  ? 'bg-stone-950 text-white dark:bg-amber-400 dark:text-stone-950 shadow-xs'
                  : 'bg-stone-100 dark:bg-slate-800 text-stone-700 dark:text-slate-300 hover:bg-stone-200 dark:hover:bg-slate-700'
              }`}
            >
              All ({trucks.length})
            </button>
            {availableCuisines.map(cuisine => (
              <button
                key={cuisine}
                onClick={() => setSelectedCuisine(cuisine)}
                className={`min-h-[38px] px-3.5 py-1.5 rounded-full text-xs font-semibold shrink-0 transition-colors cursor-pointer ${
                  selectedCuisine === cuisine
                    ? 'bg-stone-950 text-white dark:bg-amber-400 dark:text-stone-950 shadow-xs font-bold'
                    : 'bg-stone-100 dark:bg-slate-800 text-stone-700 dark:text-slate-300 hover:bg-stone-200 dark:hover:bg-slate-700'
                }`}
              >
                {cuisine}
              </button>
            ))}
          </div>
        )}
      </div>

      {error ? (
        <div className="bg-red-50 dark:bg-rose-950/40 border border-red-200 dark:border-rose-800 p-4 rounded-xl flex items-center gap-3 text-red-700 dark:text-rose-300 text-sm">
          <AlertCircle className="h-5 w-5 shrink-0" />
          <span>{error}</span>
        </div>
      ) : trucks.length === 0 ? (
        <div className="bg-white dark:bg-slate-900 rounded-2xl border border-stone-200 dark:border-slate-800 p-12 text-center max-w-lg mx-auto shadow-xs">
          <div className="w-16 h-16 rounded-2xl bg-amber-50 dark:bg-amber-500/15 text-amber-600 dark:text-amber-400 flex items-center justify-center mx-auto mb-4">
            <Truck className="h-8 w-8" />
          </div>
          <h3 className="text-lg font-bold text-stone-900 dark:text-white">No Food Trucks Registered Yet</h3>
          <p className="mt-1.5 text-sm text-stone-600 dark:text-slate-400 leading-relaxed">
            Be the first food truck operator to join the Community Food Trucks directory. Register your truck to post schedules and reach local customers.
          </p>
          <Link
            to="/portal"
            className="mt-6 min-h-[44px] inline-flex items-center gap-2 px-5 py-2.5 bg-stone-950 dark:bg-amber-400 text-white dark:text-stone-950 text-sm font-bold rounded-xl hover:bg-stone-800 dark:hover:bg-amber-300 shadow-xs transition-colors"
          >
            <Settings className="h-4 w-4" />
            <span>Go to Food Truck Owner Dashboard</span>
          </Link>
        </div>
      ) : filteredTrucks.length === 0 ? (
        <div className="bg-white dark:bg-slate-900 rounded-2xl border border-stone-200 dark:border-slate-800 p-10 text-center max-w-md mx-auto shadow-xs">
          <Search className="h-8 w-8 text-stone-400 mx-auto mb-2" />
          <h3 className="text-base font-bold text-stone-900 dark:text-white">No food trucks match your criteria</h3>
          <p className="text-xs text-stone-500 dark:text-slate-400 mt-1">
            Try adjusting your search query or switching to another cuisine category.
          </p>
          <button
            onClick={() => {
              setSearchQuery('');
              setSelectedCuisine('All');
            }}
            className="mt-4 min-h-[40px] px-4 py-2 bg-stone-100 dark:bg-slate-800 hover:bg-stone-200 dark:hover:bg-slate-700 text-stone-800 dark:text-slate-200 rounded-lg text-xs font-semibold transition-colors cursor-pointer"
          >
            Reset Filters
          </button>
        </div>
      ) : (
        <div>
          <div className="flex items-center justify-between mb-4 px-1">
            <p className="text-xs font-medium text-stone-500 dark:text-slate-400">
              Showing <span className="font-semibold text-stone-900 dark:text-white">{filteredTrucks.length}</span> of {trucks.length} trucks
            </p>
            {selectedCuisine !== 'All' && (
              <span className="text-xs text-amber-700 dark:text-amber-400 font-semibold">
                Filtered by &quot;{selectedCuisine}&quot;
              </span>
            )}
          </div>

          {/* Cards Grid using the upgraded card design */}
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {filteredTrucks.map((truck, idx) => (
              <PublicTruckCard
                key={truck.id}
                truck={truck}
                schedules={schedules}
                locations={locations}
                index={idx}
              />
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
