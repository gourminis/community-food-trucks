import React, { useState, useMemo } from 'react';
import { 
  X, 
  Search, 
  Truck as TruckIcon, 
  Star, 
  MessageSquare, 
  CheckCircle, 
  ChevronRight, 
  Utensils,
  Flame
} from 'lucide-react';
import { Truck } from '../../types';
import { getTruckLogoImage } from '../../utils/defaultImages';

export interface FoodTruckDirectoryDrawerProps {
  isOpen: boolean;
  onClose: () => void;
  trucks: Truck[];
  onSelectTruck: (truck: Truck) => void;
  activeTruckId?: string | null;
  existingTruckIdsWithChat?: Set<string>;
}

const POPULAR_CUISINES = [
  'All Cuisines',
  'Tacos & Mexican',
  'BBQ & Smoked',
  'Burgers & Fries',
  'Asian & Fusion',
  'Pizza & Italian',
  'Seafood',
  'Desserts & Bakery',
  'Vegan & Healthy'
];

export function FoodTruckDirectoryDrawer({
  isOpen,
  onClose,
  trucks = [],
  onSelectTruck,
  activeTruckId,
  existingTruckIdsWithChat = new Set()
}: FoodTruckDirectoryDrawerProps) {
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCuisine, setSelectedCuisine] = useState('All Cuisines');
  const [statusFilter, setStatusFilter] = useState<'all' | 'open' | 'popular'>('all');

  // Filter trucks based on search and cuisine
  const filteredTrucks = useMemo(() => {
    return trucks.filter((t) => {
      const q = searchQuery.toLowerCase().trim();
      const anyTruck = t as any;
      const nameMatch = (t.name || '').toLowerCase().includes(q);
      const cuisineMatch = (t.cuisine || '').toLowerCase().includes(q);
      const descMatch = (t.description || anyTruck.bio || '').toLowerCase().includes(q);
      const locationMatch = (anyTruck.city || anyTruck.location || anyTruck.neighborhood || '').toLowerCase().includes(q);
      
      const matchesSearch = !q || nameMatch || cuisineMatch || descMatch || locationMatch;

      const matchesCuisine =
        selectedCuisine === 'All Cuisines' ||
        (t.cuisine && t.cuisine.toLowerCase().includes(selectedCuisine.split(' ')[0].toLowerCase())) ||
        (anyTruck.category && anyTruck.category.toLowerCase().includes(selectedCuisine.split(' ')[0].toLowerCase()));

      let matchesStatus = true;
      if (statusFilter === 'open') {
        matchesStatus = anyTruck.status === 'open' || anyTruck.status === 'serving' || anyTruck.isLive === true;
      } else if (statusFilter === 'popular') {
        matchesStatus = (t.rating || 0) >= 4.5 || (t.reviewCount || 0) > 20;
      }

      return matchesSearch && matchesCuisine && matchesStatus;
    });
  }, [trucks, searchQuery, selectedCuisine, statusFilter]);

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 overflow-hidden font-sans">
      {/* Backdrop with frosted blur */}
      <div 
        className="absolute inset-0 bg-slate-950/70 backdrop-blur-md transition-opacity duration-300 animate-in fade-in"
        onClick={onClose}
      />

      <div className="absolute inset-y-0 right-0 max-w-full flex pl-10">
        <div className="w-screen max-w-md bg-slate-950/95 border-l border-slate-800/80 shadow-2xl flex flex-col text-slate-100 backdrop-blur-xl animate-in slide-in-from-right duration-300">
          
          {/* HEADER */}
          <div className="p-4 sm:p-5 border-b border-slate-800/80 bg-gradient-to-r from-slate-900/90 via-slate-900/70 to-slate-950/90 flex items-center justify-between shrink-0">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-2xl bg-gradient-to-tr from-emerald-500/20 via-teal-500/10 to-indigo-500/20 border border-emerald-500/30 flex items-center justify-center text-emerald-400 shadow-md">
                <TruckIcon className="w-5 h-5" />
              </div>
              <div>
                <h3 className="text-base font-bold text-white tracking-tight flex items-center gap-2">
                  <span>Food Truck Directory</span>
                  <span className="text-[10px] px-2 py-0.5 rounded-full font-semibold bg-emerald-500/15 text-emerald-300 border border-emerald-500/30">
                    {trucks.length} Trucks
                  </span>
                </h3>
                <p className="text-xs text-slate-400">
                  Search & initiate direct messages with verified chefs
                </p>
              </div>
            </div>

            <button
              onClick={onClose}
              className="p-2 rounded-xl text-slate-400 hover:text-white hover:bg-slate-800/80 transition-colors cursor-pointer border border-transparent hover:border-slate-750"
              title="Close drawer"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          {/* SEARCH & QUICK DROPDOWN SELECTOR */}
          <div className="p-4 border-b border-slate-800/60 bg-slate-900/40 space-y-3 shrink-0">
            {/* Quick dropdown jump */}
            <div className="relative">
              <label className="block text-[10px] font-bold text-slate-400 uppercase tracking-wider mb-1">
                Quick Select Food Truck
              </label>
              <select
                value={activeTruckId || ''}
                onChange={(e) => {
                  const target = trucks.find(t => t.id === e.target.value);
                  if (target) {
                    onSelectTruck(target);
                    onClose();
                  }
                }}
                className="w-full bg-slate-900 border border-slate-800 hover:border-slate-700 rounded-xl px-3 py-2 text-xs text-slate-200 focus:outline-none focus:border-emerald-500/60 transition-colors cursor-pointer"
              >
                <option value="">-- Choose from {trucks.length} trucks --</option>
                {trucks.map(t => (
                  <option key={t.id} value={t.id}>
                    {t.name} {t.cuisine ? `(${t.cuisine})` : ''} {existingTruckIdsWithChat.has(t.id) ? '• Active Chat' : ''}
                  </option>
                ))}
              </select>
            </div>

            {/* Live Search Bar */}
            <div className="relative">
              <Search className="w-4 h-4 absolute left-3 top-3 text-slate-400" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search by truck name, cuisine, tacos, BBQ..."
                className="w-full bg-slate-950/80 border border-slate-800 focus:border-emerald-500/60 rounded-xl pl-9 pr-8 py-2 text-xs text-slate-200 placeholder-slate-500 focus:outline-none transition-all"
              />
              {searchQuery && (
                <button
                  onClick={() => setSearchQuery('')}
                  className="absolute right-2.5 top-2.5 text-slate-500 hover:text-slate-300 p-0.5"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>

            {/* Quick Status / Curated Filters */}
            <div className="flex items-center gap-1.5 pt-1">
              <button
                onClick={() => setStatusFilter('all')}
                className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold transition-all cursor-pointer ${
                  statusFilter === 'all'
                    ? 'bg-slate-800 text-white border border-slate-700'
                    : 'text-slate-400 hover:text-slate-200 bg-slate-950/50'
                }`}
              >
                All Trucks
              </button>
              <button
                onClick={() => setStatusFilter('open')}
                className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold flex items-center gap-1 transition-all cursor-pointer ${
                  statusFilter === 'open'
                    ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/40'
                    : 'text-slate-400 hover:text-slate-200 bg-slate-950/50'
                }`}
              >
                <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" />
                Serving Now
              </button>
              <button
                onClick={() => setStatusFilter('popular')}
                className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold flex items-center gap-1 transition-all cursor-pointer ${
                  statusFilter === 'popular'
                    ? 'bg-amber-500/20 text-amber-300 border border-amber-500/40'
                    : 'text-slate-400 hover:text-slate-200 bg-slate-950/50'
                }`}
              >
                <Flame className="w-3 h-3 text-amber-400" />
                Top Rated
              </button>
            </div>

            {/* Cuisine Category Scroll */}
            <div className="flex items-center gap-1.5 overflow-x-auto pb-1 pt-0.5 no-scrollbar">
              {POPULAR_CUISINES.map((cuisine) => (
                <button
                  key={cuisine}
                  onClick={() => setSelectedCuisine(cuisine)}
                  className={`px-2.5 py-1 rounded-lg text-[10px] font-medium whitespace-nowrap transition-all cursor-pointer ${
                    selectedCuisine === cuisine
                      ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/40 shadow-xs'
                      : 'bg-slate-950/60 text-slate-400 hover:text-slate-200 hover:bg-slate-900 border border-slate-850'
                  }`}
                >
                  {cuisine}
                </button>
              ))}
            </div>
          </div>

          {/* TRUCK CARDS LIST */}
          <div className="flex-1 overflow-y-auto p-4 space-y-2.5">
            {filteredTrucks.length === 0 ? (
              <div className="p-8 text-center space-y-3">
                <div className="w-12 h-12 rounded-2xl bg-slate-900 border border-slate-800 flex items-center justify-center text-slate-500 mx-auto">
                  <TruckIcon className="w-6 h-6 text-slate-600" />
                </div>
                <h4 className="text-sm font-bold text-slate-300">No Food Trucks Found</h4>
                <p className="text-xs text-slate-500 max-w-xs mx-auto leading-relaxed">
                  Try adjusting your search query or reset the cuisine filter to view the entire Bellevue food truck directory.
                </p>
                <button
                  onClick={() => {
                    setSearchQuery('');
                    setSelectedCuisine('All Cuisines');
                    setStatusFilter('all');
                  }}
                  className="px-3.5 py-1.5 bg-slate-800 hover:bg-slate-700 text-xs font-semibold text-emerald-400 rounded-xl border border-slate-700 transition-colors cursor-pointer"
                >
                  Reset Filters
                </button>
              </div>
            ) : (
              filteredTrucks.map((t) => {
                const hasChat = existingTruckIdsWithChat.has(t.id);
                const isSelected = activeTruckId === t.id;
                const anyTruck = t as any;
                const truckImg = getTruckLogoImage(t);

                return (
                  <div
                    key={t.id}
                    className={`p-3.5 rounded-2xl border transition-all duration-200 flex flex-col gap-2.5 ${
                      isSelected
                        ? 'bg-gradient-to-br from-emerald-950/40 via-slate-900 to-slate-950 border-emerald-500/40 shadow-lg shadow-emerald-500/5'
                        : 'bg-slate-900/60 hover:bg-slate-900 border-slate-800/80 hover:border-slate-700/80'
                    }`}
                  >
                    <div className="flex items-start gap-3">
                      {/* Avatar / Logo */}
                      <div className="w-12 h-12 rounded-xl bg-slate-800 border border-slate-700 overflow-hidden flex items-center justify-center shrink-0">
                        {truckImg && truckImg.trim() !== '' ? (
                          <img
                            src={truckImg}
                            alt={t.name}
                            className="w-full h-full object-cover"
                            onError={(e) => {
                              (e.target as HTMLElement).style.display = 'none';
                            }}
                          />
                        ) : (
                          <Utensils className="w-5 h-5 text-emerald-400" />
                        )}
                      </div>

                      {/* Content */}
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center justify-between gap-1.5">
                          <h4 className="text-xs font-bold text-white truncate flex items-center gap-1.5">
                            <span>{t.name}</span>
                            <CheckCircle className="w-3 h-3 text-emerald-400 shrink-0" />
                          </h4>
                          {hasChat && (
                            <span className="text-[9px] font-bold text-emerald-400 bg-emerald-500/10 px-2 py-0.5 rounded-full border border-emerald-500/20">
                              Active Chat
                            </span>
                          )}
                        </div>

                        <p className="text-[11px] text-slate-400 truncate mt-0.5">
                          {t.cuisine || 'Gourmet Street Eats'}
                          {anyTruck.city ? ` · ${anyTruck.city}` : ''}
                        </p>

                        <div className="flex items-center gap-3 mt-1 text-[10px] text-slate-400">
                          <span className="flex items-center gap-0.5 text-amber-400 font-semibold">
                            <Star className="w-3 h-3 fill-amber-400" />
                            {t.rating ? t.rating.toFixed(1) : '4.8'}
                            {t.reviewCount ? ` (${t.reviewCount})` : ''}
                          </span>
                          <span>•</span>
                          <span className="text-slate-400">
                            {t.priceCategory || anyTruck.priceTier || '$$'}
                          </span>
                          {anyTruck.neighborhood && (
                            <>
                              <span>•</span>
                              <span className="truncate max-w-[120px]">{anyTruck.neighborhood}</span>
                            </>
                          )}
                        </div>
                      </div>
                    </div>

                    {/* Short Description */}
                    {(t.description || anyTruck.bio) && (
                      <p className="text-[11px] text-slate-400 line-clamp-2 leading-relaxed bg-slate-950/40 p-2 rounded-xl border border-slate-850">
                        {t.description || anyTruck.bio}
                      </p>
                    )}

                    {/* Action button */}
                    <div className="flex items-center justify-between pt-1 border-t border-slate-800/40">
                      <span className="text-[10px] text-slate-400">
                        Direct Vendor Messaging
                      </span>
                      <button
                        onClick={() => {
                          onSelectTruck(t);
                          onClose();
                        }}
                        className={`px-3 py-1.5 rounded-xl text-xs font-bold flex items-center gap-1.5 transition-all cursor-pointer ${
                          hasChat
                            ? 'bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700'
                            : 'bg-emerald-500 hover:bg-emerald-400 text-slate-950 shadow-md shadow-emerald-500/15'
                        }`}
                      >
                        <MessageSquare className="w-3.5 h-3.5" />
                        <span>{hasChat ? 'Resume Chat' : 'Start DM'}</span>
                        <ChevronRight className="w-3 h-3" />
                      </button>
                    </div>
                  </div>
                );
              })
            )}
          </div>

          {/* FOOTER */}
          <div className="p-3.5 border-t border-slate-800/80 bg-slate-900/60 text-center text-[11px] text-slate-400 shrink-0">
            <span>Direct Foodie-to-Truck live messaging powered by Food Hub</span>
          </div>

        </div>
      </div>
    </div>
  );
}

export default FoodTruckDirectoryDrawer;
