import React, { useState, useEffect, useMemo, useRef } from 'react';
import { 
  MapPin, LocateFixed, Navigation, Compass, Sparkles, X, 
  Building2, Check, ChevronRight, Sliders, RefreshCw, Loader2, Search
} from 'lucide-react';
import { Location, Schedule } from '../../types';
import { calculateDistanceMiles } from '../../utils/distanceUtils';
import { fetchPhotonDirect, AddressSuggestion } from './LiveAddressLookup';
import { foodieGpsCacheService } from '../../services/foodieGpsCacheService';

// Known central GPS coordinates for Washington State regional cities
const CITY_CENTERS: Record<string, { lat: number; lng: number }> = {
  'Bellevue': { lat: 47.6101, lng: -122.2015 },
  'Seattle': { lat: 47.6062, lng: -122.3321 },
  'Redmond': { lat: 47.6740, lng: -122.1215 },
  'Kirkland': { lat: 47.6769, lng: -122.2060 },
  'Renton': { lat: 47.4829, lng: -122.2171 },
  'Bothell': { lat: 47.7601, lng: -122.2054 },
  'Tacoma': { lat: 47.2529, lng: -122.4443 },
  'Issaquah': { lat: 47.5301, lng: -122.0326 },
  'Lynnwood': { lat: 47.8209, lng: -122.3151 },
  'Mercer Island': { lat: 47.5707, lng: -122.2221 },
  'Woodinville': { lat: 47.7543, lng: -122.1635 },
  'Sammamish': { lat: 47.6163, lng: -122.0356 },
  'Everett': { lat: 47.9790, lng: -122.2021 },
};

export interface SmartCityFilterBarProps {
  locations: Location[] | Record<string, Location>;
  schedules?: Schedule[];
  selectedCity: string; // 'ALL' or city name e.g. 'Bellevue'
  onSelectCity: (city: string) => void;
  onUserCoordsChange?: (coords: { lat: number; lng: number; addressLabel?: string } | null) => void;
  className?: string;
}

export function SmartCityFilterBar({
  locations,
  schedules = [],
  selectedCity,
  onSelectCity,
  onUserCoordsChange,
  className = ''
}: SmartCityFilterBarProps) {
  // 1. Normalize locations to array
  const locationList = useMemo(() => {
    if (Array.isArray(locations)) return locations;
    return Object.values(locations || {});
  }, [locations]);

  // 2. Persistent User Coords & Base Address from localStorage
  const [userCoords, setUserCoords] = useState<{ lat: number; lng: number; label?: string } | null>(() => {
    try {
      const saved = localStorage.getItem('bellevue_smart_user_coords');
      if (saved) return JSON.parse(saved);
    } catch (e) {}
    return null;
  });

  const [baseAddressInput, setBaseAddressInput] = useState<string>(() => {
    try {
      return localStorage.getItem('bellevue_smart_base_address') || '';
    } catch (e) {
      return '';
    }
  });

  const [isAddressInputOpen, setIsAddressInputOpen] = useState(false);
  const [isGeocoding, setIsGeocoding] = useState(false);
  const [gpsLoading, setGpsLoading] = useState(false);
  const [addressSuggestions, setAddressSuggestions] = useState<AddressSuggestion[]>([]);
  const [showSuggestions, setShowSuggestions] = useState(false);
  const addressContainerRef = useRef<HTMLDivElement>(null);

  const onUserCoordsChangeRef = useRef(onUserCoordsChange);
  useEffect(() => {
    onUserCoordsChangeRef.current = onUserCoordsChange;
  }, [onUserCoordsChange]);

  const prevCoordsKeyRef = useRef<string | null>(null);

  // Sync userCoords with parent ONLY when coordinates actually change
  useEffect(() => {
    const currentKey = userCoords ? `${userCoords.lat}_${userCoords.lng}` : 'null';
    if (prevCoordsKeyRef.current !== currentKey) {
      prevCoordsKeyRef.current = currentKey;
      if (onUserCoordsChangeRef.current) {
        onUserCoordsChangeRef.current(userCoords);
      }
    }
  }, [userCoords]);

  // Handle GPS browser geolocation lookup
  const handleRequestGps = () => {
    if (!navigator.geolocation) {
      return;
    }
    setGpsLoading(true);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const coords = {
          lat: pos.coords.latitude,
          lng: pos.coords.longitude,
          label: 'Current Geolocation'
        };
        setUserCoords(coords);
        setBaseAddressInput('Current GPS Location');
        foodieGpsCacheService.saveUserGpsSearchLocation({
          lat: coords.lat,
          lng: coords.lng,
          label: 'Current GPS Location',
          source: 'gps_search'
        });
        setGpsLoading(false);
        setIsAddressInputOpen(false);
      },
      (err) => {
        console.warn('GPS location error:', err);
        setGpsLoading(false);
      },
      { enableHighAccuracy: true, timeout: 8000 }
    );
  };

  // Address lookup suggestions search effect
  useEffect(() => {
    if (!baseAddressInput || baseAddressInput.trim().length < 3 || baseAddressInput === 'Current GPS Location') {
      setAddressSuggestions([]);
      setShowSuggestions(false);
      return;
    }

    const controller = new AbortController();
    const timer = setTimeout(async () => {
      setIsGeocoding(true);
      try {
        const suggestions = await fetchPhotonDirect(baseAddressInput, controller.signal);
        setAddressSuggestions(suggestions);
        setShowSuggestions(suggestions.length > 0);
      } catch (e) {
        setAddressSuggestions([]);
      } finally {
        setIsGeocoding(false);
      }
    }, 300);

    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [baseAddressInput]);

  // Handle selecting an address suggestion from dropdown
  const handleSelectAddressSuggestion = (suggestion: AddressSuggestion) => {
    if (typeof suggestion.lat === 'number' && typeof suggestion.lng === 'number') {
      const label = suggestion.city ? `${suggestion.street || ''}, ${suggestion.city}` : (suggestion.displayLabel || suggestion.fullAddress || '');
      const coords = {
        lat: suggestion.lat,
        lng: suggestion.lng,
        label: suggestion.displayLabel || suggestion.fullAddress || label
      };
      setUserCoords(coords);
      setBaseAddressInput(label);
      foodieGpsCacheService.saveUserGpsSearchLocation({
        lat: coords.lat,
        lng: coords.lng,
        label: coords.label,
        source: 'address_search'
      });
    }
    setShowSuggestions(false);
    setIsAddressInputOpen(false);
  };

  // Clear saved user base address & coords
  const handleClearBaseAddress = (e: React.MouseEvent) => {
    e.stopPropagation();
    setUserCoords(null);
    setBaseAddressInput('');
    try {
      localStorage.removeItem('bellevue_smart_user_coords');
      localStorage.removeItem('bellevue_smart_base_address');
    } catch (e) {}
  };

  // Extract all available cities dynamically from database locations
  const availableCities = useMemo(() => {
    const cityMap: Record<string, { count: number; lat: number; lng: number }> = {};

    locationList.forEach(loc => {
      if (loc.status === 'closed') return;

      let city = (loc.city || '').trim();
      if (!city && loc.zone) city = loc.zone.trim();
      if (!city && loc.address) {
        const parts = loc.address.split(',');
        if (parts.length >= 2) city = parts[1].trim();
      }
      if (!city) city = 'Bellevue';

      if (!cityMap[city]) {
        // Find center coordinates for this city from location coordinates or known centers
        const knownCenter = CITY_CENTERS[city];
        const locLat = typeof loc.latitude === 'number' && loc.latitude !== 0 ? loc.latitude : (knownCenter?.lat || 47.6101);
        const locLng = typeof loc.longitude === 'number' && loc.longitude !== 0 ? loc.longitude : (knownCenter?.lng || -122.2015);

        cityMap[city] = { count: 0, lat: locLat, lng: locLng };
      }
      cityMap[city].count += 1;
    });

    // Ensure default core cities are present even if dataset is small
    const defaultRegionalCities = ['Bellevue', 'Seattle', 'Redmond', 'Kirkland', 'Renton', 'Bothell', 'Tacoma', 'Issaquah'];
    defaultRegionalCities.forEach(c => {
      if (!cityMap[c]) {
        const known = CITY_CENTERS[c] || { lat: 47.6101, lng: -122.2015 };
        cityMap[c] = { count: 0, lat: known.lat, lng: known.lng };
      }
    });

    // Calculate distance from userCoords to each city if userCoords exists
    const result = Object.entries(cityMap).map(([cityName, data]) => {
      let distanceMiles: number | null = null;
      if (userCoords) {
        distanceMiles = calculateDistanceMiles(userCoords.lat, userCoords.lng, data.lat, data.lng);
      }
      return {
        name: cityName,
        count: data.count,
        lat: data.lat,
        lng: data.lng,
        distanceMiles
      };
    });

    // If userCoords exists, sort cities by proximity (closest first)
    if (userCoords) {
      result.sort((a, b) => {
        if (a.distanceMiles === null) return 1;
        if (b.distanceMiles === null) return -1;
        return a.distanceMiles - b.distanceMiles;
      });
    } else {
      // Sort alphabetically with Bellevue & Seattle first
      result.sort((a, b) => {
        if (a.name === 'Bellevue') return -1;
        if (b.name === 'Bellevue') return 1;
        if (a.name === 'Seattle') return -1;
        if (b.name === 'Seattle') return 1;
        return a.name.localeCompare(b.name);
      });
    }

    return result;
  }, [locationList, userCoords]);

  // Identify nearest city automatically
  const nearestCity = useMemo(() => {
    if (!userCoords || availableCities.length === 0) return null;
    const closest = availableCities.find(c => c.distanceMiles !== null && c.distanceMiles !== undefined);
    return closest || availableCities[0];
  }, [userCoords, availableCities]);

  return (
    <div className={`bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-3.5 sm:p-4 shadow-2xs space-y-3 ${className}`}>
      {/* HEADER: Smart Regional City Title + Geolocation / Base Address Trigger */}
      <div className="flex flex-wrap items-center justify-between gap-2.5">
        <div className="flex items-center gap-2">
          <div className="p-1.5 rounded-xl bg-amber-500/10 text-amber-600 dark:text-amber-400 font-extrabold flex items-center justify-center">
            <Building2 className="w-4 h-4" />
          </div>
          <div>
            <div className="flex items-center gap-1.5">
              <h3 className="text-xs font-black uppercase tracking-wider text-slate-800 dark:text-slate-100 flex items-center gap-1">
                <span>Smart City & Region Filter</span>
              </h3>
              {nearestCity && userCoords && (
                <span className="px-2 py-0.5 rounded-md text-[10px] font-extrabold bg-amber-100 dark:bg-amber-950/80 text-amber-800 dark:text-amber-300 border border-amber-300/40">
                  ⚡ Auto-Detected Region: {nearestCity.name} ({nearestCity.distanceMiles} mi)
                </span>
              )}
            </div>
            <p className="text-[11px] text-slate-500 dark:text-slate-400 font-medium">
              Instant food truck hub filtering by city and proximity
            </p>
          </div>
        </div>

        {/* User Base Location & Address Set Button */}
        <div className="relative" ref={addressContainerRef}>
          <button
            type="button"
            onClick={() => setIsAddressInputOpen(!isAddressInputOpen)}
            className={`px-3 py-1.5 rounded-xl text-xs font-extrabold transition-all cursor-pointer flex items-center gap-1.5 border ${
              userCoords 
                ? 'bg-amber-50 dark:bg-amber-950/60 text-amber-900 dark:text-amber-200 border-amber-300 dark:border-amber-700/60 shadow-2xs'
                : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:bg-slate-200/80'
            }`}
            title="Set your location or base address for smart city auto-filtering"
          >
            <LocateFixed className={`w-3.5 h-3.5 ${userCoords ? 'text-amber-500 animate-pulse' : 'text-slate-400'}`} />
            <span className="truncate max-w-[170px]">
              {userCoords ? (userCoords.label || baseAddressInput || 'Location Set') : 'Set Base Location / GPS'}
            </span>
            {userCoords && (
              <span 
                onClick={handleClearBaseAddress}
                className="p-0.5 rounded-md hover:bg-amber-200/60 dark:hover:bg-amber-800/60 ml-0.5 cursor-pointer text-amber-700 dark:text-amber-300"
                title="Clear saved location"
              >
                <X className="w-3 h-3" />
              </span>
            )}
          </button>

          {/* Location Input Dropdown Modal */}
          {isAddressInputOpen && (
            <div className="absolute right-0 top-full mt-2 w-80 sm:w-96 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-2xl p-4 shadow-xl z-50 space-y-3 animate-in fade-in slide-in-from-top-2 duration-200">
              <div className="flex items-center justify-between pb-2 border-b border-slate-100 dark:border-slate-800">
                <span className="text-xs font-black uppercase text-slate-800 dark:text-slate-200 flex items-center gap-1.5">
                  <MapPin className="w-4 h-4 text-amber-500" />
                  Set Your Smart Region
                </span>
                <button
                  type="button"
                  onClick={() => setIsAddressInputOpen(false)}
                  className="p-1 text-slate-400 hover:text-slate-600 rounded-lg cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              {/* GPS Instant Button */}
              <button
                type="button"
                onClick={handleRequestGps}
                disabled={gpsLoading}
                className="w-full py-2.5 px-3 bg-amber-500 hover:bg-amber-400 text-slate-950 font-black rounded-xl text-xs flex items-center justify-center gap-2 shadow-sm transition-all cursor-pointer disabled:opacity-50"
              >
                {gpsLoading ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <LocateFixed className="w-4 h-4" />
                )}
                <span>{gpsLoading ? 'Detecting GPS Location...' : 'Use My Current GPS Location'}</span>
              </button>

              <div className="relative text-center my-1">
                <span className="bg-white dark:bg-slate-900 px-2 text-[10px] uppercase font-bold text-slate-400">
                  Or enter street / city address
                </span>
              </div>

              {/* Address Search Box */}
              <div className="relative">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
                <input
                  type="text"
                  value={baseAddressInput}
                  onChange={(e) => setBaseAddressInput(e.target.value)}
                  placeholder="e.g. 10800 NE 8th St, Bellevue, WA"
                  className="w-full bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white placeholder-slate-400 text-xs pl-9 pr-8 py-2 rounded-xl border border-slate-200 dark:border-slate-700 focus:outline-none focus:ring-2 focus:ring-amber-500/40"
                />
                {isGeocoding && (
                  <Loader2 className="absolute right-2.5 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-amber-500 animate-spin" />
                )}
              </div>

              {/* Address Dropdown Suggestions */}
              {showSuggestions && addressSuggestions.length > 0 && (
                <div className="max-h-48 overflow-y-auto rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 shadow-lg divide-y divide-slate-100 dark:divide-slate-700">
                  {addressSuggestions.map(s => (
                    <button
                      key={s.id || Math.random().toString()}
                      type="button"
                      onClick={() => handleSelectAddressSuggestion(s)}
                      className="w-full p-2.5 text-left text-xs hover:bg-amber-50 dark:hover:bg-slate-700 transition-colors flex items-start gap-2 cursor-pointer"
                    >
                      <MapPin className="w-3.5 h-3.5 text-amber-500 shrink-0 mt-0.5" />
                      <div className="min-w-0">
                        <span className="font-bold text-slate-900 dark:text-white block truncate">
                          {s.formatted || s.displayLabel}
                        </span>
                        {s.secondaryLabel && (
                          <span className="text-[10px] text-slate-500 dark:text-slate-400 block truncate">
                            {s.secondaryLabel}
                          </span>
                        )}
                      </div>
                    </button>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>
      </div>

      {/* SMART CITY CHIP BAR: Responsive Horizontal Scrolling Chips */}
      <div className="flex items-center gap-1.5 overflow-x-auto pb-1.5 pt-0.5 no-scrollbar text-xs">
        {/* ALL CITIES CHIP */}
        <button
          type="button"
          onClick={() => onSelectCity('ALL')}
          className={`px-3 py-1.5 rounded-xl font-extrabold transition-all cursor-pointer shrink-0 flex items-center gap-1.5 text-xs ${
            selectedCity === 'ALL' || !selectedCity
              ? 'bg-amber-500 text-slate-950 shadow-xs scale-102 font-black'
              : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700'
          }`}
        >
          <Sparkles className="w-3.5 h-3.5" />
          <span>All Regional Hubs</span>
        </button>

        {/* AUTO-DETECTED NEAREST CITY CHIP (if user location set) */}
        {nearestCity && userCoords && (
          <button
            type="button"
            onClick={() => onSelectCity(nearestCity.name)}
            className={`px-3 py-1.5 rounded-xl font-black transition-all cursor-pointer shrink-0 flex items-center gap-1.5 text-xs border ${
              selectedCity === nearestCity.name
                ? 'bg-emerald-500 text-white border-emerald-400 shadow-sm'
                : 'bg-emerald-50 dark:bg-emerald-950/60 text-emerald-800 dark:text-emerald-300 border-emerald-300 dark:border-emerald-800/80 hover:bg-emerald-100'
            }`}
            title={`Auto-detected closest city to your location (${nearestCity.distanceMiles} mi away)`}
          >
            <Navigation className="w-3.5 h-3.5 fill-current" />
            <span>Near You ({nearestCity.name})</span>
            <span className="px-1.5 py-0.2 rounded bg-black/20 text-[10px] font-black">
              {nearestCity.distanceMiles} mi
            </span>
          </button>
        )}

        {/* INDIVIDUAL CITY CHIPS */}
        {availableCities.map(city => {
          const isSelected = selectedCity.toLowerCase() === city.name.toLowerCase();

          return (
            <button
              key={city.name}
              type="button"
              onClick={() => onSelectCity(city.name)}
              className={`px-3 py-1.5 rounded-xl font-extrabold transition-all cursor-pointer shrink-0 flex items-center gap-1.5 text-xs ${
                isSelected
                  ? 'bg-indigo-600 dark:bg-amber-500 text-white dark:text-slate-950 shadow-xs font-black'
                  : 'bg-slate-100 dark:bg-slate-800/90 text-slate-700 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700'
              }`}
            >
              <Building2 className="w-3.5 h-3.5 opacity-80 shrink-0" />
              <span>{city.name}</span>

              {/* Show event/location count badge */}
              {city.count > 0 && (
                <span className={`px-1.5 py-0.2 rounded-md text-[10px] font-black ${
                  isSelected 
                    ? 'bg-white/20 text-white dark:text-slate-950' 
                    : 'bg-slate-200 dark:bg-slate-700 text-slate-600 dark:text-slate-300'
                }`}>
                  {city.count}
                </span>
              )}

              {/* Show distance in miles if user location is available */}
              {city.distanceMiles !== null && city.distanceMiles !== undefined && (
                <span className="text-[10px] opacity-75 font-semibold">
                  · {city.distanceMiles}mi
                </span>
              )}
            </button>
          );
        })}

        {/* CLEAR FILTER BUTTON (if specific city selected) */}
        {selectedCity && selectedCity !== 'ALL' && (
          <button
            type="button"
            onClick={() => onSelectCity('ALL')}
            className="px-2.5 py-1.5 rounded-xl font-bold text-slate-500 hover:text-slate-800 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800 transition-all shrink-0 cursor-pointer flex items-center gap-1 text-xs"
            title="Reset city filter to show all hubs"
          >
            <X className="w-3.5 h-3.5" />
            <span>Reset City</span>
          </button>
        )}
      </div>
    </div>
  );
}
