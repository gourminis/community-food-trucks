import { useState, useMemo } from 'react';
import { Link } from 'react-router-dom';
import { Truck as TruckType, Schedule, Location } from '../types';
import { useFavorites } from '../hooks/useFavorites';
import { PublicTruckCard } from '../components/trucks/PublicTruckCard';
import { Heart, Search, Utensils, Calendar, MapPin, Sparkles, ArrowRight, RefreshCw } from 'lucide-react';
import { useTrucks, useSchedules, useLocations } from '../hooks/useFirestore';

export function FavoritesPage() {
  const { favoriteIds, favoritesCount } = useFavorites();
  const { data: trucks, loading: trucksLoading, error: trucksError } = useTrucks();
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
  const error = trucksError ? 'Failed to load favorite food trucks.' : '';

  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCuisine, setSelectedCuisine] = useState('All');

  // Filter trucks to only those favorited
  const favoriteTrucks = useMemo(() => {
    return trucks.filter(truck => favoriteIds.includes(truck.id));
  }, [trucks, favoriteIds]);

  // Available cuisines among favorites
  const availableCuisines = useMemo(() => {
    const set = new Set<string>();
    favoriteTrucks.forEach(t => {
      if (t.cuisine) {
        const parts = t.cuisine.split(',').map(s => s.trim()).filter(Boolean);
        parts.forEach(p => set.add(p));
      }
    });
    return Array.from(set).sort();
  }, [favoriteTrucks]);

  // Filtered favorite trucks based on search & cuisine
  const filteredFavorites = useMemo(() => {
    return favoriteTrucks.filter(truck => {
      const q = searchQuery.toLowerCase().trim();
      const matchesSearch = !q ||
        truck.name.toLowerCase().includes(q) ||
        (truck.cuisine && truck.cuisine.toLowerCase().includes(q)) ||
        (truck.description && truck.description.toLowerCase().includes(q));

      const matchesCuisine = selectedCuisine === 'All' ||
        (truck.cuisine && truck.cuisine.toLowerCase().includes(selectedCuisine.toLowerCase()));

      return matchesSearch && matchesCuisine;
    });
  }, [favoriteTrucks, searchQuery, selectedCuisine]);

  if (loading) {
    return (
      <div className="max-w-7xl mx-auto space-y-8 animate-pulse py-4">
        <div className="h-28 bg-slate-200 rounded-3xl w-full" />
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          <div className="h-64 bg-slate-200 rounded-2xl" />
          <div className="h-64 bg-slate-200 rounded-2xl" />
          <div className="h-64 bg-slate-200 rounded-2xl" />
        </div>
      </div>
    );
  }

  return (
    <div className="max-w-7xl mx-auto space-y-8">
      {/* Hero Banner Section */}
      <div className="bg-gradient-to-br from-slate-900 via-rose-950 to-slate-900 text-white rounded-3xl p-6 sm:p-10 shadow-xl border border-rose-900/30 relative overflow-hidden">
        <div className="absolute right-0 top-0 w-96 h-96 bg-rose-500/10 rounded-full blur-3xl pointer-events-none" />
        
        <div className="relative z-10 flex flex-col md:flex-row md:items-center justify-between gap-6">
          <div className="space-y-3 max-w-2xl">
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full text-xs font-bold bg-rose-500/20 text-rose-300 border border-rose-500/30">
              <Heart className="w-3.5 h-3.5 text-rose-400 fill-rose-400" />
              <span>Personalized Foodie Collection</span>
            </div>
            <h1 className="text-3xl sm:text-4xl font-black tracking-tight text-white">
              My Favorite Food Trucks
            </h1>
            <p className="text-slate-300 text-sm sm:text-base leading-relaxed">
              Your saved collection of gourmet food trucks in Bellevue. Easily track where your favorite trucks are parked today, view their upcoming schedules, and explore daily specials.
            </p>
          </div>

          <div className="flex-shrink-0 flex flex-col items-center gap-3">
            <div className="bg-white/10 backdrop-blur-md p-5 rounded-2xl border border-white/10 text-center min-w-[180px] w-full">
              <div className="text-3xl sm:text-4xl font-black text-rose-400">
                {favoritesCount}
              </div>
              <div className="text-xs font-extrabold uppercase tracking-wider text-slate-300 mt-1">
                Saved Trucks
              </div>
            </div>
            <Link
              to="/profile"
              className="w-full inline-flex items-center justify-center gap-2 py-2 px-3 bg-white/15 hover:bg-white/25 text-white text-xs font-bold rounded-xl border border-white/20 transition-all shadow-xs"
            >
              <Sparkles className="w-3.5 h-3.5 text-amber-400" />
              <span>Full Foodie Hub</span>
            </Link>
          </div>
        </div>
      </div>

      {/* Main Content Area */}
      {favoriteTrucks.length === 0 ? (
        /* Empty State */
        <div className="bg-white rounded-3xl border border-slate-200/90 p-10 sm:p-16 text-center shadow-xs space-y-6 max-w-2xl mx-auto my-8">
          <div className="w-20 h-20 bg-rose-50 text-rose-500 rounded-3xl flex items-center justify-center mx-auto border border-rose-100 shadow-sm">
            <Heart className="w-10 h-10 fill-rose-100 text-rose-500" />
          </div>

          <div className="space-y-2">
            <h3 className="text-xl font-black text-slate-900">No Favorite Food Trucks Saved Yet</h3>
            <p className="text-sm text-slate-600 max-w-md mx-auto leading-relaxed">
              Whenever you discover a food truck you love in Bellevue, click the <Heart className="w-3.5 h-3.5 text-rose-500 fill-rose-500 inline-block mx-0.5" /> heart button on its profile or card to save it here for instant access.
            </p>
          </div>

          <div className="pt-2">
            <Link
              to="/trucks"
              className="inline-flex items-center gap-2 px-6 py-3 bg-indigo-600 hover:bg-indigo-700 text-white font-bold rounded-xl shadow-md transition-all cursor-pointer"
            >
              <Utensils className="w-4 h-4" />
              <span>Explore Food Trucks Directory</span>
              <ArrowRight className="w-4 h-4" />
            </Link>
          </div>
        </div>
      ) : (
        /* Favorites Grid & Filters */
        <div className="space-y-6">
          {/* Filter Bar */}
          <div className="bg-white p-4 rounded-2xl border border-slate-200/80 shadow-xs flex flex-col md:flex-row md:items-center justify-between gap-4">
            {/* Search Input */}
            <div className="relative flex-1 max-w-md">
              <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
              <input
                type="text"
                placeholder="Search saved favorites..."
                value={searchQuery}
                onChange={e => setSearchQuery(e.target.value)}
                className="w-full pl-10 pr-4 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs sm:text-sm font-medium focus:bg-white focus:outline-none focus:ring-2 focus:ring-rose-500/20 focus:border-rose-500 transition-all"
              />
            </div>

            {/* Cuisine Pills */}
            {availableCuisines.length > 0 && (
              <div className="flex items-center gap-1.5 overflow-x-auto pb-1 md:pb-0 scrollbar-none">
                <button
                  onClick={() => setSelectedCuisine('All')}
                  className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer whitespace-nowrap ${
                    selectedCuisine === 'All'
                      ? 'bg-rose-500 text-white shadow-xs'
                      : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                  }`}
                >
                  All Cuisines
                </button>
                {availableCuisines.map(c => (
                  <button
                    key={c}
                    onClick={() => setSelectedCuisine(c)}
                    className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer whitespace-nowrap ${
                      selectedCuisine.toLowerCase() === c.toLowerCase()
                        ? 'bg-rose-500 text-white shadow-xs'
                        : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                    }`}
                  >
                    {c}
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* Cards Grid */}
          {filteredFavorites.length === 0 ? (
            <div className="bg-white rounded-2xl p-8 text-center text-slate-500 border border-slate-200">
              No saved food trucks match "{searchQuery || selectedCuisine}".
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
              {filteredFavorites.map((truck, idx) => (
                <PublicTruckCard
                  key={truck.id}
                  truck={truck}
                  schedules={schedules}
                  locations={locations}
                  index={idx}
                />
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
