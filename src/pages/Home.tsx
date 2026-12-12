import { useState, useMemo, useEffect } from 'react';
import { motion } from 'motion/react';
import { Calendar, MapPin, Clock, Truck as TruckIcon, ArrowRight, Utensils, Map as MapIcon, Grid as GridIcon, Layers, Search, X, Filter, Sparkles, Mic, MicOff } from 'lucide-react';
import { Schedule, Location, Truck } from '../types';
import { Link } from 'react-router-dom';
import { FoodTruckMap } from '../components/FoodTruckMap';
import { CorporateBiddingCallout } from '../components/landing/CorporateBiddingCallout';
import { FavoriteButton } from '../components/trucks/FavoriteButton';
import { ShareButton } from '../components/common/ShareButton';
import { ShiftBookingDetailModal } from '../components/locations/ShiftBookingDetailModal';
import { useSchedules, useLocations, useTrucks, SkeletonHeader, SkeletonMapBanner, SkeletonGrid } from '../hooks/useFirestore';
import { EditableText } from '../components/common/EditableText';
import { SmartCityFilterBar } from '../components/common/SmartCityFilterBar';
import { useSpeechRecognition, parseFoodTruckVoiceCommand } from '../hooks/useSpeechRecognition';

export function Home() {
  const { data: schedules, loading: schedLoading } = useSchedules();
  const { data: rawLocations, loading: locLoading } = useLocations();
  const { data: rawTrucks, loading: truckLoading } = useTrucks();

  const [filterMode, setFilterMode] = useState<'today' | 'upcoming'>('today');
  const [displayView, setDisplayView] = useState<'split' | 'map' | 'cards'>('split');
  const [selectedScheduleId, setSelectedScheduleId] = useState<string | null>(null);
  const [selectedShiftForModal, setSelectedShiftForModal] = useState<{ schedule: Schedule; truck: Truck | null; location: Location | null } | null>(null);

  // Real-time search, cuisine & smart city filtering states
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCuisine, setSelectedCuisine] = useState<string>('All');
  const [selectedCity, setSelectedCity] = useState<string>('ALL');
  const [userCoords, setUserCoords] = useState<{ lat: number; lng: number } | null>(null);

  // Web Speech API Voice Search
  const {
    isListening,
    transcript: voiceTranscript,
    startListening,
    stopListening,
  } = useSpeechRecognition();

  useEffect(() => {
    if (voiceTranscript && voiceTranscript.trim()) {
      const parsed = parseFoodTruckVoiceCommand(voiceTranscript.trim());
      if (parsed.isResetIntent) {
        setSearchQuery('');
        setSelectedCuisine('All');
        setSelectedCity('ALL');
        return;
      }
      if (parsed.detectedCity) {
        setSelectedCity(parsed.detectedCity.toUpperCase());
      }
      if (parsed.detectedCraving) {
        setSelectedCuisine(parsed.detectedCraving);
      }
      if (parsed.detectedKeyword) {
        setSearchQuery(parsed.detectedKeyword);
      }
    }
  }, [voiceTranscript]);

  const todayStr = new Date().toISOString().split('T')[0];

  const locations = useMemo(() => {
    const map: Record<string, Location> = {};
    rawLocations.forEach(l => { map[l.id] = l; });
    return map;
  }, [rawLocations]);

  const trucks = useMemo(() => {
    const map: Record<string, Truck> = {};
    rawTrucks.forEach(t => { map[t.id] = t; });
    return map;
  }, [rawTrucks]);

  // Extract available cuisine list dynamically from Firestore trucks (exclude internal test trucks & normalize typos)
  const availableCuisines = useMemo(() => {
    const set = new Set<string>();
    rawTrucks
      .filter((t) => !/^test\s+truck$/i.test((t.name || '').trim()))
      .forEach((t) => {
        if (t.cuisine) {
          set.add(t.cuisine.replace(/\bBBW\b/g, 'BBQ'));
        }
      });
    return ['All', ...Array.from(set).sort()];
  }, [rawTrucks]);

  const loading = schedLoading || locLoading || truckLoading;

  const todaySchedules = schedules.filter(s => s.date === todayStr);
  const upcomingSchedules = schedules.filter(s => s.date >= todayStr);

  const baseSchedules = filterMode === 'today' ? todaySchedules : upcomingSchedules;

  // Real-time filtered schedules based on searchQuery, selectedCuisine, selectedCity, and tags
  const filteredSchedules = useMemo(() => {
    const queryLower = searchQuery.trim().toLowerCase();

    return baseSchedules.filter(sched => {
      const truck = trucks[sched.truckId];
      if (!truck) return false;

      // Filter out schedules at closed locations
      const loc = locations[sched.locationId];
      if (loc && loc.status === 'closed') {
        return false;
      }

      // Filter by selected Smart City
      if (selectedCity && selectedCity !== 'ALL') {
        if (!loc) return false;
        const locCity = (loc.city || loc.zone || loc.address || '').toLowerCase();
        if (!locCity.includes(selectedCity.toLowerCase())) {
          return false;
        }
      }

      // Filter by selected cuisine chip
      if (selectedCuisine !== 'All' && truck.cuisine !== selectedCuisine) {
        return false;
      }

      // Filter by query string across name, cuisine, tags, and description
      if (queryLower) {
        const nameMatch = truck.name?.toLowerCase().includes(queryLower);
        const cuisineMatch = truck.cuisine?.toLowerCase().includes(queryLower);
        const descriptionMatch = truck.description?.toLowerCase().includes(queryLower);
        const priceMatch = truck.priceCategory?.toLowerCase().includes(queryLower);
        const tagsMatch = Array.isArray(truck.tags) && truck.tags.some((tag: string) => tag.toLowerCase().includes(queryLower));
        const locationMatch = loc && (loc.name?.toLowerCase().includes(queryLower) || loc.address?.toLowerCase().includes(queryLower));

        return Boolean(nameMatch || cuisineMatch || descriptionMatch || priceMatch || tagsMatch || locationMatch);
      }

      return true;
    });
  }, [baseSchedules, trucks, locations, searchQuery, selectedCuisine, selectedCity]);

  if (loading) {
    return (
      <div className="space-y-8 max-w-7xl mx-auto px-4 sm:px-6">
        <SkeletonHeader />
        <SkeletonMapBanner />
        <SkeletonGrid count={6} />
      </div>
    );
  }

  return (
    <div className="space-y-8">
      <header className="flex flex-col md:flex-row md:items-end md:justify-between gap-4">
        <div className="space-y-1">
          <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-indigo-50 dark:bg-indigo-950/60 text-indigo-600 dark:text-indigo-400 text-xs font-bold border border-indigo-200 dark:border-indigo-800">
            <Sparkles className="w-3.5 h-3.5" />
            <EditableText
              copyKey="home.hero_badge"
              defaultText="Live Schedule Updates & Verified Health Permits"
              as="span"
              label="Homepage Hero Badge"
            />
          </div>
          <EditableText
            copyKey="home.hero_title"
            defaultText="Bellevue's Premier Food Truck Network"
            as="h1"
            className="text-2xl sm:text-4xl font-black tracking-tight text-slate-900 dark:text-white"
            label="Homepage Main Title"
          />
          <EditableText
            copyKey="home.hero_subtitle"
            defaultText="Discover top-rated gourmet mobile kitchens, daily park schedules, and private event catering across Greater Bellevue."
            as="p"
            className="mt-1 text-sm sm:text-base text-slate-600 dark:text-slate-400 block max-w-2xl"
            label="Homepage Main Subtitle"
          />
        </div>

        <div className="flex flex-wrap items-center gap-3">
          {/* View Mode Toggle */}
          <div className="inline-flex bg-slate-200/80 dark:bg-slate-800 p-1 rounded-xl border border-slate-200 dark:border-slate-700">
            <button
              onClick={() => setDisplayView('split')}
              className={`px-3 py-1.5 text-xs font-bold rounded-lg transition-all flex items-center gap-1.5 cursor-pointer whitespace-nowrap ${
                displayView === 'split' ? 'bg-indigo-600 text-white shadow-sm' : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              <Layers className="w-3.5 h-3.5" />
              <span>Map &amp; Cards</span>
            </button>
            <button
              onClick={() => setDisplayView('map')}
              className={`px-3 py-1.5 text-xs font-bold rounded-lg transition-all flex items-center gap-1.5 cursor-pointer whitespace-nowrap ${
                displayView === 'map' ? 'bg-indigo-600 text-white shadow-sm' : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              <MapIcon className="w-3.5 h-3.5" />
              <span>Map Only</span>
            </button>
            <button
              onClick={() => setDisplayView('cards')}
              className={`px-3 py-1.5 text-xs font-bold rounded-lg transition-all flex items-center gap-1.5 cursor-pointer whitespace-nowrap ${
                displayView === 'cards' ? 'bg-indigo-600 text-white shadow-sm' : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              <GridIcon className="w-3.5 h-3.5" />
              <span>Cards Only</span>
            </button>
          </div>

          {/* Today / Upcoming Toggle */}
          <div className="inline-flex bg-slate-100 dark:bg-slate-800 p-1 rounded-xl border border-slate-200 dark:border-slate-700">
            <button
              onClick={() => setFilterMode('today')}
              className={`px-3.5 py-1.5 text-xs font-bold rounded-lg transition-all cursor-pointer whitespace-nowrap tabular-nums ${
                filterMode === 'today' ? 'bg-indigo-600 text-white shadow-sm' : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              Today's Stops ({todaySchedules.length})
            </button>
            <button
              onClick={() => setFilterMode('upcoming')}
              className={`px-3.5 py-1.5 text-xs font-bold rounded-lg transition-all cursor-pointer whitespace-nowrap tabular-nums ${
                filterMode === 'upcoming' ? 'bg-indigo-600 text-white shadow-sm' : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              Upcoming ({upcomingSchedules.length})
            </button>
          </div>
        </div>
      </header>

      {/* Real-time Search & Filter Component */}
      <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-5 space-y-3.5 shadow-xs">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
          {/* Search Input Box */}
          <div className="relative flex-1">
            <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400 pointer-events-none" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search trucks by name, cuisine, tacos, seafood, BBQ, tags..."
              className="w-full bg-slate-50 dark:bg-slate-800 hover:bg-slate-100/80 dark:hover:bg-slate-750 focus:bg-white dark:focus:bg-slate-900 text-slate-900 dark:text-white placeholder-slate-400 text-sm pl-10 pr-20 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 focus:outline-none focus:ring-2 focus:ring-indigo-500/40 focus:border-indigo-500 transition-all"
            />
            <div className="absolute right-2.5 top-1/2 -translate-y-1/2 flex items-center gap-1">
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery('')}
                  className="p-1 text-slate-400 hover:text-slate-600 rounded-lg cursor-pointer"
                  title="Clear search query"
                >
                  <X className="w-4 h-4" />
                </button>
              )}
              <button
                type="button"
                onClick={() => {
                  if (isListening) {
                    stopListening();
                  } else {
                    startListening();
                  }
                }}
                className={`p-1.5 rounded-lg transition-all cursor-pointer ${
                  isListening
                    ? 'bg-rose-500 text-white animate-pulse ring-2 ring-rose-400'
                    : 'text-slate-400 hover:text-indigo-600 hover:bg-slate-100 dark:hover:bg-slate-700'
                }`}
                title={isListening ? 'Listening... click to stop' : 'Search by voice (e.g. "Show me taco trucks in Bellevue")'}
              >
                <Mic className="w-4 h-4" />
              </button>
            </div>
          </div>

          {/* Active Filter Counter & Clear Actions */}
          <div className="flex items-center justify-between md:justify-end gap-3 text-xs font-semibold">
            <span className="text-slate-600 bg-slate-100 px-3 py-1.5 rounded-lg border border-slate-200 shrink-0">
              {filteredSchedules.length} match{filteredSchedules.length === 1 ? '' : 'es'}
            </span>
            {(searchQuery || selectedCuisine !== 'All' || selectedCity !== 'ALL') && (
              <button
                type="button"
                onClick={() => {
                  setSearchQuery('');
                  setSelectedCuisine('All');
                  setSelectedCity('ALL');
                }}
                className="text-indigo-600 hover:text-indigo-800 hover:underline cursor-pointer flex items-center gap-1"
              >
                <X className="w-3.5 h-3.5" />
                <span>Reset Filters</span>
              </button>
            )}
          </div>
        </div>

        {/* Cuisine Quick Filter Chips */}
        {availableCuisines.length > 1 && (
          <div className="flex items-center gap-1.5 overflow-x-auto pb-1 text-xs no-scrollbar">
            <span className="text-slate-400 font-bold uppercase tracking-wider text-[10px] pr-1 shrink-0 flex items-center gap-1">
              <Filter className="w-3 h-3 text-indigo-500" />
              Cuisines:
            </span>
            {availableCuisines.map((c) => (
              <button
                key={c}
                type="button"
                onClick={() => setSelectedCuisine(c)}
                className={`px-3 py-1 rounded-xl font-bold transition-all shrink-0 cursor-pointer text-xs ${
                  selectedCuisine === c
                    ? 'bg-indigo-600 text-white shadow-xs scale-102'
                    : 'bg-slate-100 hover:bg-slate-200/80 text-slate-700'
                }`}
              >
                {c}
              </button>
            ))}
          </div>
        )}
      </div>

      {/* Interactive Google Map Section */}
      {(displayView === 'split' || displayView === 'map') && (
        <div className="space-y-2 animate-in fade-in duration-300">
          <FoodTruckMap
            schedules={filteredSchedules}
            locations={locations}
            trucks={trucks}
            selectedCity={selectedCity}
            selectedScheduleId={selectedScheduleId}
            onSelectSchedule={(schedId) => setSelectedScheduleId(schedId)}
            onSelectShift={(schedule, truck, location) => setSelectedShiftForModal({ schedule, truck, location })}
            height={displayView === 'map' ? '580px' : '420px'}
          />
        </div>
      )}

      {/* Smart City Filter Chip Bar with Geo-Location Auto Detection (Moved Below Map) */}
      <SmartCityFilterBar
        locations={rawLocations}
        schedules={schedules}
        selectedCity={selectedCity}
        onSelectCity={(city) => setSelectedCity(city)}
        onUserCoordsChange={(coords) => {
          if (coords) {
            setUserCoords(prev => {
              if (prev && prev.lat === coords.lat && prev.lng === coords.lng) return prev;
              return { lat: coords.lat, lng: coords.lng };
            });
          }
        }}
      />

      {/* Cards List Section */}
      {(displayView === 'split' || displayView === 'cards') && (
        <>
          {filteredSchedules.length === 0 ? (
            <div className="bg-white dark:bg-slate-900 rounded-xl shadow-sm border border-stone-200 dark:border-slate-800 overflow-hidden">
              <div className="p-12 text-center max-w-md mx-auto">
                <Calendar className="mx-auto h-12 w-12 text-stone-300 dark:text-slate-600" />
                <h3 className="mt-4 text-base font-semibold text-stone-900 dark:text-white">
                  {searchQuery || selectedCuisine !== 'All' 
                    ? `No food trucks found matching "${searchQuery || selectedCuisine}"`
                    : filterMode === 'today' ? 'No food trucks scheduled today' : 'No upcoming stops on the schedule'}
                </h3>
                <p className="mt-1 text-sm text-slate-500">
                  {(searchQuery || selectedCuisine !== 'All')
                    ? 'Try adjusting your search terms or clearing the active cuisine filters.'
                    : filterMode === 'today'
                    ? 'Check out the upcoming schedule or browse the trucks directory.'
                    : 'Truck owners update their stops frequently. Check back soon!'}
                </p>
                <div className="mt-6 flex justify-center gap-3">
                  {(searchQuery || selectedCuisine !== 'All') ? (
                    <button
                      onClick={() => {
                        setSearchQuery('');
                        setSelectedCuisine('All');
                      }}
                      className="px-4 py-2 bg-indigo-600 text-white rounded-md text-sm font-medium hover:bg-indigo-700 transition-colors cursor-pointer"
                    >
                      Clear Search Filters
                    </button>
                  ) : filterMode === 'today' && upcomingSchedules.length > 0 && (
                    <button
                      onClick={() => setFilterMode('upcoming')}
                      className="px-4 py-2 bg-indigo-600 text-white rounded-md text-sm font-medium hover:bg-indigo-700 transition-colors cursor-pointer"
                    >
                      View Upcoming Stops ({upcomingSchedules.length})
                    </button>
                  )}
                  <Link
                    to="/trucks"
                    className="px-4 py-2 border border-slate-300 bg-white text-slate-700 rounded-md text-sm font-medium hover:bg-slate-50 transition-colors"
                  >
                    Browse All Trucks
                  </Link>
                </div>
              </div>
            </div>
          ) : (
            <div className="space-y-4">
              <div className="flex items-center justify-between">
                <h2 className="text-lg font-bold text-slate-900 flex items-center gap-2">
                  <TruckIcon className="w-5 h-5 text-indigo-600" />
                  <span>Scheduled Stops ({filteredSchedules.length})</span>
                </h2>
                {selectedScheduleId && (
                  <button
                    onClick={() => setSelectedScheduleId(null)}
                    className="text-xs font-semibold text-indigo-600 hover:underline cursor-pointer"
                  >
                    Clear Map Selection
                  </button>
                )}
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                {filteredSchedules.map((schedule, idx) => {
                  const truck = trucks[schedule.truckId];
                  const loc = locations[schedule.locationId];
                  const date = new Date(schedule.date);
                  const isToday = schedule.date === todayStr;
                  const isSelected = schedule.id === selectedScheduleId;

                  return (
                    <motion.div 
                      key={schedule.id}
                      initial={{ opacity: 0, y: 16 }}
                      animate={{ opacity: 1, y: 0 }}
                      transition={{
                        duration: 0.3,
                        delay: Math.min(idx * 0.05, 0.3),
                        ease: [0.21, 0.47, 0.32, 0.98]
                      }}
                      whileHover={{ y: -3 }}
                      onClick={() => setSelectedScheduleId(schedule.id)}
                      className={`bg-white rounded-xl shadow-sm border overflow-hidden hover:shadow-md transition-all flex flex-col justify-between cursor-pointer ${
                        isSelected ? 'border-amber-500 ring-2 ring-amber-400' : 'border-slate-200 hover:border-slate-300'
                      }`}
                    >
                      <div>
                        <div className="p-5">
                          <div className="flex items-start justify-between gap-3">
                            <div className="flex items-center gap-3">
                              {truck?.logo ? (
                                <img src={truck.logo} alt={truck.name} className="h-12 w-12 rounded-lg object-cover border border-slate-100" />
                              ) : (
                                <div className="h-12 w-12 rounded-lg bg-indigo-50 text-indigo-600 flex items-center justify-center font-bold text-lg">
                                  {truck?.name?.charAt(0) || <TruckIcon className="h-6 w-6" />}
                                </div>
                              )}
                              <div>
                                <h3 className="font-bold text-slate-900 text-base leading-tight">
                                  {truck?.name || 'Food Truck'}
                                </h3>
                                {truck?.cuisine && (
                                  <span className="inline-block mt-0.5 text-xs text-indigo-600 font-medium bg-indigo-50 px-2 py-0.5 rounded">
                                    {truck.cuisine}
                                  </span>
                                )}
                              </div>
                            </div>
                            <div className="flex items-center gap-2 flex-shrink-0">
                              {isToday && (
                                <span className="bg-emerald-100 text-emerald-800 text-xs font-bold px-2 py-0.5 rounded-full">
                                  Today
                                </span>
                              )}
                              {truck?.id && (
                                <>
                                  <FavoriteButton truckId={truck.id} variant="icon" />
                                  <ShareButton
                                    title={`${truck.name} - Bellevue Food Trucks`}
                                    text={`Check out ${truck.name} on Bellevue Food Trucks directory!`}
                                    url={`${window.location.origin}/trucks/${truck.id}`}
                                    variant="icon"
                                  />
                                </>
                              )}
                            </div>
                          </div>

                          <div className="mt-5 space-y-2 text-sm text-slate-600 border-t border-slate-100 pt-4">
                            <div className="flex items-center gap-2">
                              <Calendar className="h-4 w-4 text-slate-400 flex-shrink-0" />
                              <span>
                                {date.toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' })}
                              </span>
                            </div>
                            <div className="flex items-center gap-2">
                              <Clock className="h-4 w-4 text-slate-400 flex-shrink-0" />
                              <span>{schedule.startTime} - {schedule.endTime}</span>
                            </div>
                            <div className="flex items-start gap-2">
                              <MapPin className="h-4 w-4 text-indigo-500 flex-shrink-0 mt-0.5" />
                              <div>
                                <p className="font-medium text-slate-900">{loc?.name || 'Bellevue Location'}</p>
                                <p className="text-xs text-slate-500">{loc?.address}</p>
                              </div>
                            </div>
                          </div>
                        </div>
                      </div>

                      <div className="bg-slate-50 p-4 border-t border-slate-100 flex items-center justify-between">
                        {truck ? (
                          <Link
                            to={`/trucks/${truck.id}`}
                            className="text-sm font-semibold text-indigo-600 hover:text-indigo-800 inline-flex items-center gap-1 group"
                          >
                            View Menu & Details
                            <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-1" />
                          </Link>
                        ) : (
                          <span></span>
                        )}
                        {loc && (
                          <a
                            href={`https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(`${loc.name}, ${loc.address}`)}`}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="text-xs text-slate-500 hover:text-slate-800 font-medium"
                          >
                            Directions ↗
                          </a>
                        )}
                      </div>
                    </motion.div>
                  );
                })}
              </div>
            </div>
          )}
        </>
      )}

      {/* Dynamic Corporate Bidding Callout Block (Admin CMS Managed) */}
      <CorporateBiddingCallout />

      {/* SHIFT BOOKING DEEP-DIVE MODAL */}
      <ShiftBookingDetailModal
        isOpen={Boolean(selectedShiftForModal)}
        schedule={selectedShiftForModal?.schedule || null}
        truck={selectedShiftForModal?.truck || null}
        location={selectedShiftForModal?.location || null}
        onClose={() => setSelectedShiftForModal(null)}
      />
    </div>
  );
}
