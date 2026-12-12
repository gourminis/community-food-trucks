import React, { useState, useMemo, useEffect, useRef } from 'react';
import {
  MapPin,
  Navigation,
  Calendar,
  Clock,
  Search,
  X,
  LocateFixed,
  Heart,
  ChevronLeft,
  ChevronRight,
  CalendarDays,
  List,
  Map as MapIcon,
  Tag,
  Printer,
  Utensils,
  Sparkles,
  ExternalLink,
  ArrowRight,
  Loader2,
  Building2,
  SlidersHorizontal
} from 'lucide-react';
import { Link, useSearchParams } from 'react-router-dom';
import { Location, Schedule, Truck } from '../types';
import { LocationDetailsModal } from '../components/locations/LocationDetailsModal';
import { ShiftBookingDetailModal } from '../components/locations/ShiftBookingDetailModal';
import { PrintableLocationCalendarModal } from '../components/locations/PrintableLocationCalendarModal';
import { FoodTruckMap } from '../components/FoodTruckMap';
import { MonthlyScheduleCalendar } from '../components/locations/MonthlyScheduleCalendar';
import { BookedScheduleTableView } from '../components/locations/BookedScheduleTableView';
import { AddToCalendarButton } from '../components/calendar/AddToCalendarButton';
import { useLocations, useSchedules, useTrucks, SkeletonHeader, SkeletonLocationCard } from '../hooks/useFirestore';
import { useFavorites } from '../hooks/useFavorites';
import { getTruckLogoImage } from '../utils/defaultImages';
import { formatTimeRange12h } from '../utils/timeUtils';
import { getActiveSpecialOfferLabel } from '../utils/specialOfferUtils';
import { foodieGpsCacheService } from '../services/foodieGpsCacheService';

// Haversine great-circle distance in miles
function calculateDistanceMiles(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const R = 3958.8;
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

// Local YYYY-MM-DD formatter (avoids UTC midnight date drift)
function toLocalYMD(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function parseLocalYMD(ymd: string): Date {
  const [y, m, d] = ymd.split('-').map((n) => parseInt(n, 10));
  return new Date(y, (m || 1) - 1, d || 1);
}

function addDaysYMD(ymd: string, delta: number): string {
  const d = parseLocalYMD(ymd);
  d.setDate(d.getDate() + delta);
  return toLocalYMD(d);
}

function extractLocationCity(loc?: Location | null): string {
  if (!loc) return 'Other';
  if (loc.city && loc.city.trim()) return loc.city.trim();
  if (loc.zone && loc.zone.trim()) return loc.zone.trim();
  const parts = (loc.address || '').split(',');
  if (parts.length >= 2 && parts[1].trim()) return parts[1].trim();
  return 'Bellevue';
}

function parseTimeToMinutes(timeStr?: string): number | null {
  if (!timeStr) return null;
  const clean = timeStr.trim().toLowerCase();
  const match = clean.match(/^(\d{1,2})(?::(\d{2}))?\s*(am|pm)?$/);
  if (!match) return null;
  let h = parseInt(match[1], 10);
  const m = parseInt(match[2] || '0', 10);
  const mer = match[3];
  if (mer === 'pm' && h < 12) h += 12;
  if (mer === 'am' && h === 12) h = 0;
  return h * 60 + m;
}

function isShiftCurrentlyOpen(sched: Schedule, todayYMD: string): boolean {
  if (sched.date !== todayYMD) return false;
  const start = parseTimeToMinutes(sched.startTime);
  const end = parseTimeToMinutes(sched.endTime);
  if (start === null || end === null) return false;
  const now = new Date();
  const currentMins = now.getHours() * 60 + now.getMinutes();
  return currentMins >= start && currentMins <= end;
}

type ViewTab = 'daily' | 'calendar' | 'upcoming';

export function Locations() {
  const { data: rawLocations, loading: locLoading } = useLocations();
  const { data: rawSchedules, loading: schedLoading } = useSchedules();
  const { data: rawTrucks, loading: truckLoading } = useTrucks();
  const { favoriteIds, toggleFavorite, isFavorite } = useFavorites();
  const [searchParams, setSearchParams] = useSearchParams();

  const loading = locLoading || schedLoading || truckLoading;
  const todayStr = useMemo(() => toLocalYMD(new Date()), []);

  // View Tab ('daily' | 'calendar' | 'upcoming')
  const [activeTab, setActiveTab] = useState<ViewTab>(() => {
    const v = searchParams.get('view');
    if (v === 'month_calendar' || v === 'calendar') return 'calendar';
    if (v === 'table_list' || v === 'upcoming' || v === 'ledger') return 'upcoming';
    return 'daily';
  });

  // Mobile Daily Finder switch ('list' | 'map')
  const [mobilePane, setMobilePane] = useState<'list' | 'map'>('list');

  // Selected City ('ALL' or exact city name)
  const [selectedCity, setSelectedCity] = useState<string>(() => searchParams.get('city') || 'ALL');

  // Selected Date & 7-Day Strip Window Start
  const initialDateParam = searchParams.get('date');
  const [selectedDate, setSelectedDate] = useState<string>(() =>
    initialDateParam && /^\d{4}-\d{2}-\d{2}$/.test(initialDateParam) ? initialDateParam : todayStr
  );
  const [stripStartDate, setStripStartDate] = useState<string>(() =>
    initialDateParam && /^\d{4}-\d{2}-\d{2}$/.test(initialDateParam) ? initialDateParam : todayStr
  );
  const [autoAdvancedNotice, setAutoAdvancedNotice] = useState<string | null>(null);
  const hasAutoAdvancedRef = useRef<boolean>(Boolean(initialDateParam));

  // Search, Cuisine & Favorites Filters
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCuisine, setSelectedCuisine] = useState<string>('ALL');
  const [favoritesOnly, setFavoritesOnly] = useState(false);
  const [showAllHubsOnMap, setShowAllHubsOnMap] = useState(false);
  const [showPartnerHubsDrawer, setShowPartnerHubsDrawer] = useState(false);

  // GPS Coordinates
  const [userCoords, setUserCoords] = useState<{ lat: number; lng: number } | null>(() => {
    const cached = foodieGpsCacheService.getSavedFoodieOrSearchGps();
    return cached ? { lat: cached.lat, lng: cached.lng } : null;
  });
  const [gpsLoading, setGpsLoading] = useState(false);
  const [gpsError, setGpsError] = useState<string | null>(null);

  // Map Selection & Panning
  const [selectedScheduleId, setSelectedScheduleId] = useState<string | null>(null);
  const [mapTargetCenter, setMapTargetCenter] = useState<{ lat: number; lng: number; label?: string } | null>(null);

  // Modals
  const [selectedLocationForModal, setSelectedLocationForModal] = useState<Location | null>(null);
  const [selectedShiftForModal, setSelectedShiftForModal] = useState<{
    schedule: Schedule;
    truck: Truck | null;
    location: Location | null;
  } | null>(null);
  const [printCalendarModalOpen, setPrintCalendarModalOpen] = useState(false);
  const [printCalendarTargetLocation, setPrintCalendarTargetLocation] = useState<Location | null>(null);

  const dateInputRef = useRef<HTMLInputElement>(null);

  // Clean active data maps
  const activeLocations = useMemo(
    () => rawLocations.filter((l) => !l.isArchived && l.status !== 'closed'),
    [rawLocations]
  );

  const locationsMap = useMemo(() => {
    const map: Record<string, Location> = {};
    rawLocations.forEach((loc) => {
      map[loc.id] = loc;
    });
    return map;
  }, [rawLocations]);

  const trucksMap = useMemo(() => {
    const map: Record<string, Truck> = {};
    rawTrucks.forEach((t) => {
      map[t.id] = t;
    });
    return map;
  }, [rawTrucks]);

  // All valid upcoming schedules (today and forward, excluding cancelled/rejected/archived spots)
  const allUpcomingSchedules = useMemo(() => {
    return rawSchedules
      .filter((s) => {
        if (s.status === 'cancelled' || s.status === 'rejected') return false;
        if (s.date < todayStr) return false;
        const loc = locationsMap[s.locationId];
        if (loc?.isArchived) return false;
        return true;
      })
      .sort((a, b) => (a.date + (a.startTime || '')).localeCompare(b.date + (b.startTime || '')));
  }, [rawSchedules, todayStr, locationsMap]);

  // Cities derived dynamically from active locations (only cities that actually exist)
  const cityOptions = useMemo(() => {
    const cityCounts: Record<string, { hubs: number; upcomingShifts: number }> = {};
    activeLocations.forEach((loc) => {
      const city = extractLocationCity(loc);
      if (!cityCounts[city]) cityCounts[city] = { hubs: 0, upcomingShifts: 0 };
      cityCounts[city].hubs += 1;
    });
    allUpcomingSchedules.forEach((s) => {
      const loc = locationsMap[s.locationId];
      if (!loc || loc.isArchived) return;
      const city = extractLocationCity(loc);
      if (!cityCounts[city]) cityCounts[city] = { hubs: 0, upcomingShifts: 0 };
      cityCounts[city].upcomingShifts += 1;
    });
    return Object.entries(cityCounts)
      .map(([city, stats]) => ({ city, ...stats }))
      .sort((a, b) => b.upcomingShifts - a.upcomingShifts || b.hubs - a.hubs || a.city.localeCompare(b.city));
  }, [activeLocations, allUpcomingSchedules, locationsMap]);

  // Distinct cuisines across upcoming trucks
  const cuisineOptions = useMemo(() => {
    const set = new Set<string>();
    allUpcomingSchedules.forEach((s) => {
      const c = trucksMap[s.truckId]?.cuisine?.trim();
      if (c) set.add(c);
    });
    return Array.from(set).sort((a, b) => a.localeCompare(b));
  }, [allUpcomingSchedules, trucksMap]);

  // Schedules filtered by City, Search, Cuisine & Favorites (across ALL upcoming dates)
  const filteredUpcomingSchedules = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const favSet = new Set(favoriteIds);

    return allUpcomingSchedules.filter((s) => {
      const loc = locationsMap[s.locationId];
      const truck = trucksMap[s.truckId];

      if (selectedCity !== 'ALL') {
        if (extractLocationCity(loc).toLowerCase() !== selectedCity.toLowerCase()) return false;
      }

      if (selectedCuisine !== 'ALL') {
        if ((truck?.cuisine || '').toLowerCase() !== selectedCuisine.toLowerCase()) return false;
      }

      if (favoritesOnly && !favSet.has(s.truckId)) {
        return false;
      }

      if (q) {
        const haystack = [
          truck?.name,
          truck?.cuisine,
          loc?.name,
          loc?.address,
          extractLocationCity(loc)
        ]
          .filter(Boolean)
          .join(' ')
          .toLowerCase();
        if (!haystack.includes(q)) return false;
      }

      return true;
    });
  }, [allUpcomingSchedules, locationsMap, trucksMap, selectedCity, selectedCuisine, favoritesOnly, favoriteIds, searchQuery]);

  // Map of date -> number of scheduled trucks (respecting city/search/cuisine filters)
  const shiftCountByDate = useMemo(() => {
    const counts: Record<string, number> = {};
    filteredUpcomingSchedules.forEach((s) => {
      counts[s.date] = (counts[s.date] || 0) + 1;
    });
    return counts;
  }, [filteredUpcomingSchedules]);

  // Smart Auto-Advance on initial load: if Today has 0 trucks, automatically jump to next open day so visitors never hit an empty page
  useEffect(() => {
    if (loading || hasAutoAdvancedRef.current) return;
    hasAutoAdvancedRef.current = true;

    const todayCount = allUpcomingSchedules.filter((s) => s.date === todayStr).length;
    if (todayCount === 0 && allUpcomingSchedules.length > 0) {
      const nextDate = allUpcomingSchedules[0].date;
      setSelectedDate(nextDate);
      setStripStartDate(nextDate > addDaysYMD(todayStr, 6) ? nextDate : todayStr);
      setAutoAdvancedNotice(nextDate);
    }
  }, [loading, allUpcomingSchedules, todayStr]);

  // Build the 7-day strip starting at stripStartDate
  const sevenDayStrip = useMemo(() => {
    return Array.from({ length: 7 }, (_, i) => {
      const ymd = addDaysYMD(stripStartDate, i);
      const d = parseLocalYMD(ymd);
      return {
        ymd,
        weekday: d.toLocaleDateString('en-US', { weekday: 'short' }),
        month: d.toLocaleDateString('en-US', { month: 'short' }),
        dayNum: d.getDate(),
        isToday: ymd === todayStr,
        count: shiftCountByDate[ymd] || 0
      };
    });
  }, [stripStartDate, todayStr, shiftCountByDate]);

  // Schedules for the currently selected date, sorted by Open Now -> Distance (if GPS) -> Start Time
  const selectedDaySchedules = useMemo(() => {
    const dayList = filteredUpcomingSchedules.filter((s) => s.date === selectedDate);
    return [...dayList].sort((a, b) => {
      const openA = isShiftCurrentlyOpen(a, todayStr) ? 0 : 1;
      const openB = isShiftCurrentlyOpen(b, todayStr) ? 0 : 1;
      if (openA !== openB) return openA - openB;

      if (userCoords) {
        const locA = locationsMap[a.locationId];
        const locB = locationsMap[b.locationId];
        const distA =
          locA?.latitude && locA?.longitude
            ? calculateDistanceMiles(userCoords.lat, userCoords.lng, locA.latitude, locA.longitude)
            : 9999;
        const distB =
          locB?.latitude && locB?.longitude
            ? calculateDistanceMiles(userCoords.lat, userCoords.lng, locB.latitude, locB.longitude)
            : 9999;
        if (distA !== distB) return distA - distB;
      }

      return (a.startTime || '').localeCompare(b.startTime || '');
    });
  }, [filteredUpcomingSchedules, selectedDate, todayStr, userCoords, locationsMap]);

  // Next available upcoming dates (for helpful jump buttons when selected day has 0 shifts)
  const nextAvailableDates = useMemo(() => {
    const seen = new Set<string>();
    const results: Array<{ ymd: string; count: number; label: string }> = [];
    for (const s of filteredUpcomingSchedules) {
      if (s.date === selectedDate || seen.has(s.date)) continue;
      if (s.date < todayStr) continue;
      seen.add(s.date);
      const d = parseLocalYMD(s.date);
      results.push({
        ymd: s.date,
        count: shiftCountByDate[s.date] || 1,
        label: d.toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' })
      });
      if (results.length >= 4) break;
    }
    return results;
  }, [filteredUpcomingSchedules, selectedDate, todayStr, shiftCountByDate]);

  // Active partner locations in the selected city (for map pins & optional hubs strip)
  const cityActiveLocations = useMemo(() => {
    return activeLocations.filter((loc) => {
      if (selectedCity !== 'ALL') {
        if (extractLocationCity(loc).toLowerCase() !== selectedCity.toLowerCase()) return false;
      }
      return true;
    });
  }, [activeLocations, selectedCity]);

  // Map locations dictionary: either just the spots serving on the selected day (clean!) or all hubs in the selected city
  const mapLocationsDict = useMemo(() => {
    const dict: Record<string, Location> = {};
    if (showAllHubsOnMap || selectedDaySchedules.length === 0) {
      cityActiveLocations.forEach((loc) => {
        dict[loc.id] = loc;
      });
    } else {
      selectedDaySchedules.forEach((s) => {
        const loc = locationsMap[s.locationId];
        if (loc && !loc.isArchived) dict[loc.id] = loc;
      });
    }
    return dict;
  }, [showAllHubsOnMap, selectedDaySchedules, cityActiveLocations, locationsMap]);

  // Auto-pan map when selectedDate or selectedCity changes
  useEffect(() => {
    const targetLocs =
      selectedDaySchedules.length > 0
        ? selectedDaySchedules
            .map((s) => locationsMap[s.locationId])
            .filter((l): l is Location => Boolean(l && typeof l.latitude === 'number' && typeof l.longitude === 'number'))
        : cityActiveLocations.filter(
            (l) => typeof l.latitude === 'number' && typeof l.longitude === 'number'
          );

    if (targetLocs.length > 0) {
      const avgLat = targetLocs.reduce((sum, l) => sum + (l.latitude || 0), 0) / targetLocs.length;
      const avgLng = targetLocs.reduce((sum, l) => sum + (l.longitude || 0), 0) / targetLocs.length;
      setMapTargetCenter({
        lat: avgLat,
        lng: avgLng,
        label: selectedCity === 'ALL' ? 'Selected Stops' : selectedCity
      });
    }
  }, [selectedDate, selectedCity, selectedDaySchedules, cityActiveLocations, locationsMap]);

  const handleSelectDate = (ymd: string) => {
    setSelectedDate(ymd);
    setAutoAdvancedNotice(null);
    setSelectedScheduleId(null);

    // Ensure the 7-day strip includes the picked date
    const stripEnd = addDaysYMD(stripStartDate, 6);
    if (ymd < stripStartDate || ymd > stripEnd) {
      setStripStartDate(ymd < todayStr ? ymd : ymd);
    }
  };

  const handleShiftWeek = (deltaDays: number) => {
    const nextStart = addDaysYMD(stripStartDate, deltaDays);
    // Don't scroll earlier than today
    const clampedStart = nextStart < todayStr ? todayStr : nextStart;
    setStripStartDate(clampedStart);
  };

  const handleRequestGps = () => {
    if (!navigator.geolocation) {
      setGpsError('Geolocation is not supported by your browser.');
      return;
    }
    setGpsLoading(true);
    setGpsError(null);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const coords = { lat: pos.coords.latitude, lng: pos.coords.longitude };
        setUserCoords(coords);
        foodieGpsCacheService.saveUserGpsSearchLocation({
          lat: coords.lat,
          lng: coords.lng,
          label: 'Current Location',
          source: 'gps_search'
        });
        setMapTargetCenter({ ...coords, label: 'Near Me' });
        setGpsLoading(false);
      },
      () => {
        setGpsError('Location permission denied. You can still pick your city above.');
        setGpsLoading(false);
      },
      { enableHighAccuracy: false, timeout: 8000 }
    );
  };

  const handleFocusShiftOnMap = (sched: Schedule, loc?: Location | null) => {
    setSelectedScheduleId(sched.id);
    if (loc?.latitude && loc?.longitude) {
      setMapTargetCenter({ lat: loc.latitude, lng: loc.longitude, label: loc.name });
    }
    if (window.innerWidth < 1024) {
      setMobilePane('map');
    }
  };

  const handleClearFilters = () => {
    setSelectedCity('ALL');
    setSelectedCuisine('ALL');
    setSearchQuery('');
    setFavoritesOnly(false);
    setSearchParams({});
  };

  const hasActiveFilters =
    selectedCity !== 'ALL' || selectedCuisine !== 'ALL' || searchQuery.trim() !== '' || favoritesOnly;

  const formattedSelectedDateFull = useMemo(() => {
    const d = parseLocalYMD(selectedDate);
    return d.toLocaleDateString('en-US', {
      weekday: 'long',
      month: 'short',
      day: 'numeric'
    });
  }, [selectedDate]);

  if (loading) {
    return (
      <div className="space-y-6 py-4">
        <SkeletonHeader />
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          <div className="lg:col-span-5 space-y-3">
            <SkeletonLocationCard />
            <SkeletonLocationCard />
          </div>
          <div className="lg:col-span-7 h-[520px] rounded-3xl bg-slate-200/70 dark:bg-slate-800/60 animate-pulse" />
        </div>
      </div>
    );
  }

  return (
    <div className="w-full space-y-4 pb-10">
      {/* ================================================================= */}
      {/* 1. COMPACT HEADER + 3-TAB VIEW SWITCHER                           */}
      {/* ================================================================= */}
      <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-xs p-4 sm:p-5 space-y-4">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
          <div>
            <div className="flex items-center gap-2 flex-wrap">
              <h1 className="text-xl sm:text-2xl font-black tracking-tight text-slate-900 dark:text-white">
                Find Food Trucks Near You
              </h1>
              <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800/60">
                <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
                {allUpcomingSchedules.length} Upcoming {allUpcomingSchedules.length === 1 ? 'Stop' : 'Stops'}
              </span>
            </div>
            <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 mt-0.5">
              Pick your city and day to see exactly which trucks are serving and where they&apos;re parked.
            </p>
          </div>

          {/* Segmented 3-Tab Switcher */}
          <div className="inline-flex items-center bg-slate-100 dark:bg-slate-800 p-1 rounded-xl border border-slate-200/80 dark:border-slate-700 self-start md:self-auto">
            <button
              type="button"
              onClick={() => setActiveTab('daily')}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold flex items-center gap-1.5 transition-all cursor-pointer ${
                activeTab === 'daily'
                  ? 'bg-white dark:bg-slate-900 text-indigo-600 dark:text-indigo-400 shadow-xs'
                  : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              <MapIcon className="w-3.5 h-3.5" />
              <span>Daily Finder</span>
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('calendar')}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold flex items-center gap-1.5 transition-all cursor-pointer ${
                activeTab === 'calendar'
                  ? 'bg-white dark:bg-slate-900 text-indigo-600 dark:text-indigo-400 shadow-xs'
                  : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              <CalendarDays className="w-3.5 h-3.5" />
              <span>Month Calendar</span>
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('upcoming')}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold flex items-center gap-1.5 transition-all cursor-pointer ${
                activeTab === 'upcoming'
                  ? 'bg-white dark:bg-slate-900 text-indigo-600 dark:text-indigo-400 shadow-xs'
                  : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              <List className="w-3.5 h-3.5" />
              <span>All Upcoming</span>
            </button>
          </div>
        </div>

        {/* ================================================================= */}
        {/* ROW 1: CITY PILLS + GPS + SEARCH + CUISINE                        */}
        {/* ================================================================= */}
        <div className="flex flex-col lg:flex-row lg:items-center gap-2.5 pt-1 border-t border-slate-100 dark:border-slate-800">
          {/* City Pills */}
          <div className="flex items-center gap-1.5 overflow-x-auto pb-1 lg:pb-0 no-scrollbar shrink-0">
            <button
              type="button"
              onClick={handleRequestGps}
              disabled={gpsLoading}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold border transition-all shrink-0 cursor-pointer ${
                userCoords
                  ? 'bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300 border-emerald-300 dark:border-emerald-700'
                  : 'bg-amber-50 dark:bg-amber-950/40 text-amber-800 dark:text-amber-300 border-amber-200 dark:border-amber-800 hover:bg-amber-100'
              }`}
              title="Sort stops by distance from your location"
            >
              {gpsLoading ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <LocateFixed className="w-3.5 h-3.5" />
              )}
              <span>{userCoords ? 'Near Me · On' : 'Near Me'}</span>
            </button>

            <button
              type="button"
              onClick={() => setSelectedCity('ALL')}
              className={`px-3 py-1.5 rounded-xl text-xs font-bold border transition-all shrink-0 cursor-pointer ${
                selectedCity === 'ALL'
                  ? 'bg-slate-900 dark:bg-indigo-600 text-white border-slate-900 dark:border-indigo-500 shadow-xs'
                  : 'bg-slate-50 dark:bg-slate-800 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:bg-slate-100'
              }`}
            >
              All Cities
            </button>

            {cityOptions.map(({ city, upcomingShifts }) => (
              <button
                key={city}
                type="button"
                onClick={() => setSelectedCity(city)}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold border transition-all shrink-0 cursor-pointer ${
                  selectedCity === city
                    ? 'bg-slate-900 dark:bg-indigo-600 text-white border-slate-900 dark:border-indigo-500 shadow-xs'
                    : 'bg-slate-50 dark:bg-slate-800 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:bg-slate-100'
                }`}
              >
                <MapPin className="w-3 h-3 opacity-70" />
                <span>{city}</span>
                {upcomingShifts > 0 && (
                  <span
                    className={`text-[10px] px-1.5 py-0.2 rounded-full font-extrabold ${
                      selectedCity === city
                        ? 'bg-white/20 text-white'
                        : 'bg-amber-100 dark:bg-amber-900/50 text-amber-800 dark:text-amber-300'
                    }`}
                  >
                    {upcomingShifts}
                  </span>
                )}
              </button>
            ))}
          </div>

          {/* Search + Cuisine + Favorites */}
          <div className="flex items-center gap-2 flex-1 lg:justify-end min-w-0">
            <div className="relative flex-1 lg:max-w-xs min-w-0">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search truck, cuisine, or spot..."
                className="w-full pl-8 pr-7 py-1.5 text-xs bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-indigo-500/30 focus:border-indigo-500"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery('')}
                  className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>

            {cuisineOptions.length > 1 && (
              <div className="relative shrink-0 hidden sm:block">
                <select
                  value={selectedCuisine}
                  onChange={(e) => setSelectedCuisine(e.target.value)}
                  aria-label="Filter by cuisine"
                  className="pl-2.5 pr-7 py-1.5 text-xs font-semibold bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-slate-700 dark:text-slate-200 focus:outline-none focus:ring-2 focus:ring-indigo-500/30 cursor-pointer"
                >
                  <option value="ALL">All Cuisines</option>
                  {cuisineOptions.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
              </div>
            )}

            {favoriteIds.length > 0 && (
              <button
                type="button"
                onClick={() => setFavoritesOnly((prev) => !prev)}
                className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl text-xs font-bold border transition-all shrink-0 cursor-pointer ${
                  favoritesOnly
                    ? 'bg-rose-50 dark:bg-rose-950/50 text-rose-700 dark:text-rose-300 border-rose-300 dark:border-rose-800'
                    : 'bg-slate-50 dark:bg-slate-800 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700'
                }`}
                title="Show only favorite food trucks"
              >
                <Heart className={`w-3.5 h-3.5 ${favoritesOnly ? 'fill-rose-500 text-rose-500' : ''}`} />
                <span className="hidden sm:inline">Favs</span>
              </button>
            )}

            {hasActiveFilters && (
              <button
                type="button"
                onClick={handleClearFilters}
                className="text-xs font-bold text-indigo-600 dark:text-indigo-400 hover:underline px-1.5 shrink-0 cursor-pointer"
              >
                Reset
              </button>
            )}
          </div>
        </div>

        {gpsError && (
          <div className="text-xs text-amber-700 dark:text-amber-300 bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800 rounded-xl px-3 py-2 flex items-center justify-between">
            <span>{gpsError}</span>
            <button type="button" onClick={() => setGpsError(null)} className="cursor-pointer">
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        )}

        {/* ================================================================= */}
        {/* ROW 2 (Daily Finder): 7-DAY HORIZONTAL DATE STRIP + JUMP TO DATE  */}
        {/* ================================================================= */}
        {activeTab === 'daily' && (
          <div className="pt-2 border-t border-slate-100 dark:border-slate-800 space-y-2">
            <div className="flex items-center gap-1.5 sm:gap-2">
              <button
                type="button"
                onClick={() => handleShiftWeek(-7)}
                disabled={stripStartDate <= todayStr}
                aria-label="Previous 7 days"
                className="p-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:bg-slate-100 disabled:opacity-35 disabled:cursor-not-allowed transition-colors shrink-0 cursor-pointer"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>

              <div className="grid grid-cols-7 gap-1 sm:gap-2 flex-1 min-w-0">
                {sevenDayStrip.map((day) => {
                  const isSelected = day.ymd === selectedDate;
                  const hasTrucks = day.count > 0;
                  return (
                    <button
                      key={day.ymd}
                      type="button"
                      onClick={() => handleSelectDate(day.ymd)}
                      className={`relative flex flex-col items-center justify-center py-2 px-1 sm:px-2 rounded-xl border transition-all cursor-pointer ${
                        isSelected
                          ? 'bg-slate-900 dark:bg-indigo-600 text-white border-slate-900 dark:border-indigo-500 shadow-sm'
                          : hasTrucks
                            ? 'bg-white dark:bg-slate-800/90 text-slate-900 dark:text-white border-amber-300/90 dark:border-amber-600/60 hover:border-amber-400 hover:bg-amber-50/40'
                            : 'bg-slate-50/70 dark:bg-slate-800/40 text-slate-500 dark:text-slate-400 border-slate-200/70 dark:border-slate-800 hover:bg-slate-100 dark:hover:bg-slate-800'
                      }`}
                    >
                      <span
                        className={`text-[10px] font-bold uppercase tracking-wider ${
                          isSelected ? 'text-amber-300 dark:text-indigo-100' : 'text-slate-400 dark:text-slate-500'
                        }`}
                      >
                        {day.isToday ? 'Today' : day.weekday}
                      </span>
                      <span className="text-xs sm:text-sm font-black leading-tight mt-0.5">
                        <span className="hidden sm:inline">{day.month} </span>
                        {day.dayNum}
                      </span>
                      <div className="mt-1 h-4 flex items-center justify-center">
                        {hasTrucks ? (
                          <span
                            className={`inline-flex items-center gap-1 px-1.5 py-0.2 rounded-full text-[9px] sm:text-[10px] font-extrabold ${
                              isSelected
                                ? 'bg-amber-400 text-slate-950'
                                : 'bg-emerald-100 dark:bg-emerald-900/50 text-emerald-800 dark:text-emerald-300'
                            }`}
                          >
                            <span>{day.count}</span>
                            <span className="hidden md:inline">{day.count === 1 ? 'truck' : 'trucks'}</span>
                          </span>
                        ) : (
                          <span className={`text-[10px] ${isSelected ? 'text-slate-400' : 'text-slate-300 dark:text-slate-600'}`}>
                            —
                          </span>
                        )}
                      </div>
                    </button>
                  );
                })}
              </div>

              <button
                type="button"
                onClick={() => handleShiftWeek(7)}
                aria-label="Next 7 days"
                className="p-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:bg-slate-100 transition-colors shrink-0 cursor-pointer"
              >
                <ChevronRight className="w-4 h-4" />
              </button>

              {/* Jump to any date picker */}
              <div className="relative shrink-0 hidden sm:flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => dateInputRef.current?.showPicker?.() || dateInputRef.current?.click()}
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 hover:bg-slate-50 text-xs font-bold text-slate-700 dark:text-slate-200 cursor-pointer"
                  title="Jump to any date"
                >
                  <Calendar className="w-3.5 h-3.5 text-indigo-600 dark:text-indigo-400" />
                  <span className="hidden xl:inline">Pick Date</span>
                </button>
                <input
                  ref={dateInputRef}
                  type="date"
                  min={todayStr}
                  value={selectedDate}
                  onChange={(e) => {
                    if (e.target.value) handleSelectDate(e.target.value);
                  }}
                  className="sr-only"
                  aria-label="Pick a specific date"
                />
              </div>
            </div>

            {/* Smart Auto-Advance Banner when today had 0 shifts */}
            {autoAdvancedNotice && selectedDate === autoAdvancedNotice && (
              <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-1.5 rounded-xl bg-indigo-50 dark:bg-indigo-950/40 border border-indigo-200/80 dark:border-indigo-800/60 text-xs text-indigo-900 dark:text-indigo-200">
                <div className="flex items-center gap-1.5">
                  <Sparkles className="w-3.5 h-3.5 text-indigo-600 dark:text-indigo-400 shrink-0" />
                  <span>
                    No trucks scheduled today — showing the next open day:{' '}
                    <strong>{formattedSelectedDateFull}</strong>
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => handleSelectDate(todayStr)}
                  className="text-[11px] font-bold text-indigo-700 dark:text-indigo-300 hover:underline cursor-pointer"
                >
                  View Today Instead
                </button>
              </div>
            )}
          </div>
        )}
      </div>

      {/* ================================================================= */}
      {/* TAB 1: DAILY FINDER (SPLIT SCHEDULE LIST + SYNCED LIVE MAP)       */}
      {/* ================================================================= */}
      {activeTab === 'daily' && (
        <div className="space-y-3">
          {/* Mobile List / Map Switcher */}
          <div className="flex lg:hidden items-center justify-between gap-2 bg-white dark:bg-slate-900 p-1.5 rounded-xl border border-slate-200 dark:border-slate-800">
            <button
              type="button"
              onClick={() => setMobilePane('list')}
              className={`flex-1 py-2 rounded-lg text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer ${
                mobilePane === 'list'
                  ? 'bg-slate-900 dark:bg-indigo-600 text-white'
                  : 'text-slate-600 dark:text-slate-300'
              }`}
            >
              <List className="w-3.5 h-3.5" />
              <span>Trucks ({selectedDaySchedules.length})</span>
            </button>
            <button
              type="button"
              onClick={() => setMobilePane('map')}
              className={`flex-1 py-2 rounded-lg text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer ${
                mobilePane === 'map'
                  ? 'bg-slate-900 dark:bg-indigo-600 text-white'
                  : 'text-slate-600 dark:text-slate-300'
              }`}
            >
              <MapIcon className="w-3.5 h-3.5" />
              <span>Live Map</span>
            </button>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
            {/* LEFT COLUMN: TRUCKS SERVING ON SELECTED DAY */}
            <div className={`lg:col-span-5 space-y-3 ${mobilePane === 'map' ? 'hidden lg:block' : 'block'}`}>
              <div className="flex items-center justify-between px-1">
                <div>
                  <h2 className="text-sm sm:text-base font-black text-slate-900 dark:text-white">
                    {formattedSelectedDateFull}
                  </h2>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    {selectedDaySchedules.length}{' '}
                    {selectedDaySchedules.length === 1 ? 'food truck' : 'food trucks'} scheduled
                    {selectedCity !== 'ALL' ? ` in ${selectedCity}` : ' across all cities'}
                  </p>
                </div>

                <button
                  type="button"
                  onClick={() => {
                    setPrintCalendarTargetLocation(null);
                    setPrintCalendarModalOpen(true);
                  }}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 hover:bg-slate-50 text-[11px] font-bold text-slate-700 dark:text-slate-200 cursor-pointer"
                  title="Print or export monthly schedule"
                >
                  <Printer className="w-3.5 h-3.5 text-slate-500" />
                  <span>Print</span>
                </button>
              </div>

              {selectedDaySchedules.length === 0 ? (
                <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-6 text-center space-y-4">
                  <div className="w-12 h-12 rounded-2xl bg-slate-100 dark:bg-slate-800 text-slate-400 flex items-center justify-center mx-auto">
                    <Calendar className="w-6 h-6" />
                  </div>
                  <div className="space-y-1">
                    <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                      No food trucks scheduled on {formattedSelectedDateFull}
                      {selectedCity !== 'ALL' ? ` in ${selectedCity}` : ''}
                    </h3>
                    <p className="text-xs text-slate-500 dark:text-slate-400 max-w-xs mx-auto">
                      Jump straight to an upcoming day with confirmed trucks below.
                    </p>
                  </div>

                  {nextAvailableDates.length > 0 ? (
                    <div className="space-y-2 pt-1">
                      <button
                        type="button"
                        onClick={() => handleSelectDate(nextAvailableDates[0].ymd)}
                        className="w-full inline-flex items-center justify-center gap-2 py-2.5 px-4 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold shadow-sm transition-colors cursor-pointer"
                      >
                        <span>
                          Jump to Next Open Day: {nextAvailableDates[0].label} ({nextAvailableDates[0].count}{' '}
                          {nextAvailableDates[0].count === 1 ? 'truck' : 'trucks'})
                        </span>
                        <ArrowRight className="w-3.5 h-3.5" />
                      </button>

                      {nextAvailableDates.length > 1 && (
                        <div className="flex flex-wrap justify-center gap-1.5 pt-1">
                          {nextAvailableDates.slice(1).map((d) => (
                            <button
                              key={d.ymd}
                              type="button"
                              onClick={() => handleSelectDate(d.ymd)}
                              className="px-2.5 py-1 rounded-lg bg-slate-50 dark:bg-slate-800 hover:bg-indigo-50 dark:hover:bg-indigo-950/40 border border-slate-200 dark:border-slate-700 text-[11px] font-semibold text-slate-700 dark:text-slate-200 cursor-pointer"
                            >
                              {d.label} · {d.count}
                            </button>
                          ))}
                        </div>
                      )}
                    </div>
                  ) : hasActiveFilters ? (
                    <button
                      type="button"
                      onClick={handleClearFilters}
                      className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-slate-900 text-white text-xs font-bold cursor-pointer"
                    >
                      <span>Clear Filters</span>
                    </button>
                  ) : null}
                </div>
              ) : (
                <div className="space-y-3">
                  {selectedDaySchedules.map((sched) => {
                    const truck = trucksMap[sched.truckId];
                    const loc = locationsMap[sched.locationId];
                    const truckName = truck?.name || 'Food Truck';
                    const cuisine = truck?.cuisine || 'Street Food';
                    const logoUrl = getTruckLogoImage(truck);
                    const openNow = isShiftCurrentlyOpen(sched, todayStr);
                    const isFocused = selectedScheduleId === sched.id;
                    const promoOffer = getActiveSpecialOfferLabel(truck, sched);
                    const fav = truck ? isFavorite(truck.id) : false;

                    const distanceMiles =
                      userCoords && loc?.latitude && loc?.longitude
                        ? calculateDistanceMiles(userCoords.lat, userCoords.lng, loc.latitude, loc.longitude)
                        : null;

                    const googleMapsUrl = loc
                      ? `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(
                          `${loc.name}, ${loc.address}`
                        )}`
                      : '#';

                    const calendarEvent = {
                      title: `${truckName} at ${loc?.name || 'Food Truck Hub'}`,
                      description: `${truckName} (${cuisine}) serving at ${loc?.name || ''}. Address: ${
                        loc?.address || ''
                      }`,
                      location: `${loc?.name || ''}, ${loc?.address || ''}`,
                      date: sched.date,
                      startTime: sched.startTime,
                      endTime: sched.endTime
                    };

                    return (
                      <div
                        key={sched.id}
                        onClick={() => handleFocusShiftOnMap(sched, loc)}
                        className={`bg-white dark:bg-slate-900 rounded-2xl border p-4 space-y-3 transition-all cursor-pointer ${
                          isFocused
                            ? 'border-indigo-500 ring-2 ring-indigo-500/20 shadow-md'
                            : 'border-slate-200 dark:border-slate-800 hover:border-slate-300 dark:hover:border-slate-700 shadow-2xs hover:shadow-sm'
                        }`}
                      >
                        {/* Top row: Serving window + live status + favorite */}
                        <div className="flex items-center justify-between gap-2">
                          <div className="flex items-center gap-2 flex-wrap">
                            <span className="inline-flex items-center gap-1.5 text-xs font-extrabold text-slate-900 dark:text-white bg-amber-50 dark:bg-amber-950/50 border border-amber-200/80 dark:border-amber-800/60 px-2.5 py-0.5 rounded-lg">
                              <Clock className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400" />
                              {formatTimeRange12h(sched.startTime, sched.endTime)}
                            </span>
                            {openNow && (
                              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-black uppercase bg-emerald-100 dark:bg-emerald-900/60 text-emerald-800 dark:text-emerald-300">
                                <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
                                Serving Now
                              </span>
                            )}
                            {sched.spotNumber && (
                              <span className="text-[10px] font-bold text-slate-500 dark:text-slate-400 bg-slate-100 dark:bg-slate-800 px-2 py-0.5 rounded-md">
                                Spot #{sched.spotNumber}
                              </span>
                            )}
                          </div>

                          {truck && (
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                toggleFavorite(truck.id);
                              }}
                              aria-label={fav ? 'Remove from favorites' : 'Save to favorites'}
                              className="p-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-400 hover:text-rose-500 transition-colors cursor-pointer"
                            >
                              <Heart className={`w-4 h-4 ${fav ? 'fill-rose-500 text-rose-500' : ''}`} />
                            </button>
                          )}
                        </div>

                        {/* Truck identity */}
                        <div className="flex items-center gap-3">
                          <img
                            src={logoUrl}
                            alt={truckName}
                            className="w-12 h-12 rounded-xl object-cover border border-slate-200 dark:border-slate-700 bg-slate-50 shrink-0"
                            onError={(e) => {
                              (e.target as HTMLElement).style.display = 'none';
                            }}
                          />
                          <div className="min-w-0 flex-1">
                            <div className="flex items-center justify-between gap-2">
                              <h3 className="font-black text-base text-slate-900 dark:text-white truncate">
                                {truckName}
                              </h3>
                              {distanceMiles !== null && (
                                <span className="text-[11px] font-bold text-indigo-600 dark:text-indigo-400 shrink-0">
                                  {distanceMiles} mi
                                </span>
                              )}
                            </div>
                            <p className="text-xs font-semibold text-amber-700 dark:text-amber-400 truncate">
                              {cuisine}
                            </p>
                          </div>
                        </div>

                        {/* Location address box */}
                        <div className="bg-slate-50 dark:bg-slate-800/70 rounded-xl p-2.5 border border-slate-200/70 dark:border-slate-700/60 flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <div className="flex items-center gap-1.5 text-xs font-extrabold text-slate-900 dark:text-white">
                              <MapPin className="w-3.5 h-3.5 text-rose-500 shrink-0" />
                              <span className="truncate">{loc?.name || 'Food Truck Spot'}</span>
                            </div>
                            <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5 pl-5 leading-snug">
                              {loc?.address || extractLocationCity(loc)}
                            </p>
                          </div>
                          <span className="text-[10px] font-bold text-slate-500 dark:text-slate-400 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 px-2 py-0.5 rounded-md shrink-0">
                            {extractLocationCity(loc)}
                          </span>
                        </div>

                        {/* Active Special Offer (strictly only when enabled & configured) */}
                        {promoOffer && (
                          <div className="px-3 py-1.5 bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-900/60 rounded-xl text-xs font-bold text-rose-800 dark:text-rose-300 flex items-center gap-1.5">
                            <Tag className="w-3.5 h-3.5 text-rose-600 shrink-0" />
                            <span className="truncate">{promoOffer}</span>
                          </div>
                        )}

                        {/* Action buttons */}
                        <div
                          className="flex items-center justify-between gap-2 pt-1 border-t border-slate-100 dark:border-slate-800"
                          onClick={(e) => e.stopPropagation()}
                        >
                          <div className="flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() =>
                                setSelectedShiftForModal({
                                  schedule: sched,
                                  truck: truck || null,
                                  location: loc || null
                                })
                              }
                              className="px-3 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold transition-colors cursor-pointer"
                            >
                              Shift Details
                            </button>

                            {truck && (
                              <Link
                                to={`/trucks/${truck.id}`}
                                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 text-xs font-bold transition-colors"
                              >
                                <Utensils className="w-3 h-3" />
                                <span>Menu</span>
                              </Link>
                            )}
                          </div>

                          <div className="flex items-center gap-1">
                            <a
                              href={googleMapsUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              title="Get Directions in Google Maps"
                              className="p-1.5 rounded-lg text-slate-500 hover:text-indigo-600 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
                            >
                              <Navigation className="w-4 h-4" />
                            </a>
                            <AddToCalendarButton event={calendarEvent} variant="icon" />
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}

              {/* Optional Collapsible Partner Locations List for Selected City */}
              {cityActiveLocations.length > 0 && (
                <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 overflow-hidden">
                  <button
                    type="button"
                    onClick={() => setShowPartnerHubsDrawer((prev) => !prev)}
                    className="w-full px-4 py-3 flex items-center justify-between text-xs font-bold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800/60 transition-colors cursor-pointer"
                  >
                    <span className="flex items-center gap-2">
                      <Building2 className="w-4 h-4 text-slate-400" />
                      <span>
                        All Partner Spots{selectedCity !== 'ALL' ? ` in ${selectedCity}` : ''} (
                        {cityActiveLocations.length})
                      </span>
                    </span>
                    <span className="text-indigo-600 dark:text-indigo-400">
                      {showPartnerHubsDrawer ? 'Hide' : 'Browse'}
                    </span>
                  </button>

                  {showPartnerHubsDrawer && (
                    <div className="border-t border-slate-100 dark:border-slate-800 divide-y divide-slate-100 dark:divide-slate-800">
                      {cityActiveLocations.map((loc) => {
                        const upcomingAtLoc = allUpcomingSchedules.filter((s) => s.locationId === loc.id).length;
                        return (
                          <button
                            key={loc.id}
                            type="button"
                            onClick={() => setSelectedLocationForModal(loc)}
                            className="w-full px-4 py-2.5 text-left hover:bg-slate-50 dark:hover:bg-slate-800/60 flex items-center justify-between gap-2 transition-colors cursor-pointer"
                          >
                            <div className="min-w-0">
                              <p className="text-xs font-bold text-slate-900 dark:text-white truncate">
                                {loc.name}
                              </p>
                              <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                                {loc.address}
                              </p>
                            </div>
                            <span className="text-[10px] font-bold text-slate-600 dark:text-slate-300 bg-slate-100 dark:bg-slate-800 px-2 py-0.5 rounded-full shrink-0">
                              {upcomingAtLoc} upcoming
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  )}
                </div>
              )}
            </div>

            {/* RIGHT COLUMN: STICKY SYNCED LIVE MAP */}
            <div
              className={`lg:col-span-7 lg:sticky lg:top-20 ${
                mobilePane === 'list' ? 'hidden lg:block' : 'block'
              }`}
            >
              <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-xs overflow-hidden">
                <div className="px-4 py-2.5 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-2 bg-slate-50/70 dark:bg-slate-900">
                  <div className="flex items-center gap-2 min-w-0">
                    <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse shrink-0" />
                    <span className="text-xs font-extrabold text-slate-800 dark:text-white truncate">
                      Live Map · {formattedSelectedDateFull}
                    </span>
                    <span className="text-[11px] font-semibold text-slate-500 dark:text-slate-400 shrink-0">
                      ({Object.keys(mapLocationsDict).length}{' '}
                      {Object.keys(mapLocationsDict).length === 1 ? 'spot' : 'spots'})
                    </span>
                  </div>

                  <button
                    type="button"
                    onClick={() => setShowAllHubsOnMap((prev) => !prev)}
                    className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-bold border transition-colors shrink-0 cursor-pointer ${
                      showAllHubsOnMap
                        ? 'bg-indigo-50 dark:bg-indigo-950/50 text-indigo-700 dark:text-indigo-300 border-indigo-200 dark:border-indigo-800'
                        : 'bg-white dark:bg-slate-800 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:bg-slate-100'
                    }`}
                  >
                    <SlidersHorizontal className="w-3 h-3" />
                    <span>{showAllHubsOnMap ? 'All Partner Spots' : 'Day Pins Only'}</span>
                  </button>
                </div>

                <div className="w-full">
                  <FoodTruckMap
                    schedules={selectedDaySchedules}
                    locations={mapLocationsDict}
                    trucks={trucksMap}
                    selectedScheduleId={selectedScheduleId}
                    onSelectSchedule={(id) => setSelectedScheduleId(id)}
                    onSelectShift={(schedule, truck, location) =>
                      setSelectedShiftForModal({ schedule, truck, location })
                    }
                    onSelectLocation={(loc) => setSelectedLocationForModal(loc)}
                    height="560px"
                    targetCenter={mapTargetCenter}
                    selectedCity={selectedCity === 'ALL' ? null : selectedCity}
                  />
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ================================================================= */}
      {/* TAB 2: MONTH CALENDAR                                             */}
      {/* ================================================================= */}
      {activeTab === 'calendar' && (
        <div className="space-y-3">
          <MonthlyScheduleCalendar
            schedules={filteredUpcomingSchedules}
            locations={locationsMap}
            trucks={trucksMap}
            selectedDateStr={selectedDate}
            onDateSelect={(dateStr) => handleSelectDate(dateStr)}
            onSelectLocation={(loc) => setSelectedLocationForModal(loc)}
            onSelectShift={(schedule, truck, location) =>
              setSelectedShiftForModal({ schedule, truck, location })
            }
            onOpenPrintCalendar={(loc) => {
              setPrintCalendarTargetLocation(loc || null);
              setPrintCalendarModalOpen(true);
            }}
          />
        </div>
      )}

      {/* ================================================================= */}
      {/* TAB 3: ALL UPCOMING SCHEDULE LEDGER                               */}
      {/* ================================================================= */}
      {activeTab === 'upcoming' && (
        <div className="space-y-3">
          <BookedScheduleTableView
            schedules={filteredUpcomingSchedules}
            locations={locationsMap}
            trucks={trucksMap}
            onSelectLocation={(loc) => setSelectedLocationForModal(loc)}
            onSelectShift={(schedule, truck, location) =>
              setSelectedShiftForModal({ schedule, truck, location })
            }
          />
        </div>
      )}

      {/* ================================================================= */}
      {/* MODALS (PRESERVED 100%)                                           */}
      {/* ================================================================= */}
      <LocationDetailsModal
        location={selectedLocationForModal}
        schedules={allUpcomingSchedules}
        trucks={trucksMap}
        isOpen={Boolean(selectedLocationForModal)}
        onClose={() => setSelectedLocationForModal(null)}
        onSelectShift={(schedule, truck, location) =>
          setSelectedShiftForModal({ schedule, truck, location })
        }
        onOpenPrintCalendar={(l) => {
          setPrintCalendarTargetLocation(l);
          setPrintCalendarModalOpen(true);
        }}
      />

      <PrintableLocationCalendarModal
        isOpen={printCalendarModalOpen}
        onClose={() => setPrintCalendarModalOpen(false)}
        locations={locationsMap}
        initialLocation={printCalendarTargetLocation}
        schedules={rawSchedules}
        trucks={trucksMap}
      />

      <ShiftBookingDetailModal
        schedule={selectedShiftForModal?.schedule || null}
        truck={selectedShiftForModal?.truck || null}
        location={selectedShiftForModal?.location || null}
        isOpen={Boolean(selectedShiftForModal)}
        onClose={() => setSelectedShiftForModal(null)}
        isFavorite={selectedShiftForModal?.truck ? isFavorite(selectedShiftForModal.truck.id) : false}
        onToggleFavorite={
          selectedShiftForModal?.truck ? (id) => toggleFavorite(id) : undefined
        }
      />
    </div>
  );
}
