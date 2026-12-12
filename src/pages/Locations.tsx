import React, { useState, useMemo, useEffect, useRef } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { 
  MapPin, Navigation, Calendar, Clock, Truck as TruckIcon, Settings, 
  Plus, Info, ChevronRight, Map as MapIcon, Grid as GridIcon, Layers, 
  Search, Compass, X, Loader2, Sparkles, CheckCircle2, LocateFixed, 
  Filter, Heart, Star, ChevronDown, ChevronUp, Check, Building2, Table, CalendarDays,
  SlidersHorizontal, ArrowRight, Radio, Volume2, VolumeX, Dices, Utensils,
  Flame, Award, Eye, EyeOff, Edit3, Megaphone, HelpCircle, Smartphone, Maximize2, Minimize2, ArrowUp, RotateCcw,
  Mic, MicOff
} from 'lucide-react';
import { Location, Schedule, Truck, TickerAnnouncement, CravingPreset } from '../types';
import { Link, useSearchParams } from 'react-router-dom';
import { collection, query, orderBy, onSnapshot } from 'firebase/firestore';
import { db, useAuth } from '../firebase';
import { LocationDetailsModal } from '../components/locations/LocationDetailsModal';
import { ShiftBookingDetailModal } from '../components/locations/ShiftBookingDetailModal';
import { PrintableLocationCalendarModal } from '../components/locations/PrintableLocationCalendarModal';
import { FoodTruckMap } from '../components/FoodTruckMap';
import { LocationFoodTruckCard } from '../components/locations/LocationFoodTruckCard';
import { MonthlyScheduleCalendar } from '../components/locations/MonthlyScheduleCalendar';
import { DailyRosterBox } from '../components/locations/DailyRosterBox';
import { BookedScheduleTableView } from '../components/locations/BookedScheduleTableView';
import { FoodieFavoritesBanner } from '../components/locations/FoodieFavoritesBanner';
import { UpcomingEventsDistanceRadar } from '../components/locations/UpcomingEventsDistanceRadar';
import { CartoonFoodTrucksMapGraphic } from '../components/common/CartoonFoodTrucksMapGraphic';
import { TickerManagerModal } from '../components/admin/TickerManagerModal';
import { CravingPresetEditorModal, DEFAULT_CRAVING_PRESETS } from '../components/locations/CravingPresetEditorModal';
import { AddressSuggestion, fetchPhotonDirect } from '../components/common/LiveAddressLookup';
import { useLocations, useSchedules, useTrucks, SkeletonHeader, SkeletonLocationCard } from '../hooks/useFirestore';
import { useFavorites } from '../hooks/useFavorites';
import { EditableText } from '../components/common/EditableText';
import { audioChime } from '../utils/audioChime';
import { SmartCityFilterBar } from '../components/common/SmartCityFilterBar';
import { useSpeechRecognition, parseFoodTruckVoiceCommand } from '../hooks/useSpeechRecognition';
import { VoiceSearchModal } from '../components/locations/VoiceSearchModal';
import { foodieGpsCacheService } from '../services/foodieGpsCacheService';
import { siteCopyService, DEFAULT_SITE_COPY_BLOCKS } from '../services/siteCopyService';

// Haversine formula to compute great-circle distance between two GPS coordinates in miles
function calculateDistanceMiles(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const R = 3958.8; // Radius of the Earth in miles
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

// Helper to extract city from location object
function extractLocationCity(loc: Location): string {
  if (loc.city && loc.city.trim()) return loc.city.trim();
  if (loc.zone && loc.zone.trim()) return loc.zone.trim();
  const parts = (loc.address || '').split(',');
  if (parts.length >= 2) {
    const candidate = parts[1].trim();
    if (candidate) return candidate;
  }
  return 'Bellevue';
}

export function Locations() {
  // =========================================================================
  // 1. TOP-LEVEL HOOK LAWS: ALL REACT HOOKS AT ABSOLUTE TOP OF COMPONENT
  // =========================================================================
  const { data: rawLocations, loading: locLoading } = useLocations();
  const { data: rawSchedules, loading: schedLoading } = useSchedules();
  const { data: rawTrucks, loading: truckLoading } = useTrucks();
  const { favoriteIds, toggleFavorite, isFavorite } = useFavorites();
  const { currentUser, isSuperAdmin, isLocationAdmin, userProfile } = useAuth();
  const loading = locLoading || schedLoading || truckLoading;

  // Selected Location for Full Hub Modal
  const [selectedLocationForModal, setSelectedLocationForModal] = useState<Location | null>(null);

  // Selected Shift for Deep-Dive Modal
  const [selectedShiftForModal, setSelectedShiftForModal] = useState<{
    schedule: Schedule;
    truck: Truck | null;
    location: Location | null;
  } | null>(null);

  // Printable Monthly & Weekly Location Calendar Modal State
  const [printCalendarModalOpen, setPrintCalendarModalOpen] = useState(false);
  const [printCalendarTargetLocation, setPrintCalendarTargetLocation] = useState<Location | null>(null);

  const handleOpenPrintCalendar = (loc?: Location | null) => {
    setPrintCalendarTargetLocation(loc || null);
    setPrintCalendarModalOpen(true);
  };

  const [searchParams] = useSearchParams();
  const requestedView = searchParams.get('view');

  // Active section ID for the quick nav bar ('section-ledger', 'section-calendar', 'section-map', 'section-cards')
  const [activeSection, setActiveSection] = useState<string>('section-ledger');

  // Status Filter: active only vs all
  const [filterStatus, setFilterStatus] = useState<'active_only' | 'all'>('active_only');

  // Primary Directory Filter: Show All Locations even if no trucks are booked (Default: true)
  const [showAllLocations, setShowAllLocations] = useState(true);
  const [bookedOnlyFilter, setBookedOnlyFilter] = useState(false);

  // Selected schedule on map
  const [selectedScheduleId, setSelectedScheduleId] = useState<string | null>(null);

  // User GPS Coordinates & Permission State (hydrated from saved Foodie / GPS search cache if available)
  const [userCoords, setUserCoords] = useState<{ lat: number; lng: number } | null>(() => {
    const cached = foodieGpsCacheService.getSavedFoodieOrSearchGps();
    return cached ? { lat: cached.lat, lng: cached.lng } : null;
  });
  const [gpsLoading, setGpsLoading] = useState(false);
  const [gpsError, setGpsError] = useState<string | null>(null);
  const [gpsPermissionModalOpen, setGpsPermissionModalOpen] = useState(false);

  // Proximity-based Sorting Toggle State (Browser Geolocation API)
  const [sortByProximity, setSortByProximity] = useState(false);

  // Distance Radius Filter (miles)
  const [maxDistanceMiles, setMaxDistanceMiles] = useState<number | null>(null);

  // Audio Sound Chime State
  const [isAudioMuted, setIsAudioMuted] = useState(() => audioChime.isAudioMuted());

  // Craving Mood Categories & Editor Modal State
  const [cravingPresets, setCravingPresets] = useState<CravingPreset[]>(DEFAULT_CRAVING_PRESETS);
  const [selectedCraving, setSelectedCraving] = useState<string>('All');
  const [isCravingEditorOpen, setIsCravingEditorOpen] = useState(false);
  const [isSpinning, setIsSpinning] = useState(false);

  // Floating Back to Top button visibility state
  const [showBackToTop, setShowBackToTop] = useState(false);

  useEffect(() => {
    const handleScroll = () => {
      setShowBackToTop(window.scrollY > 300);
    };
    window.addEventListener('scroll', handleScroll, { passive: true });
    return () => window.removeEventListener('scroll', handleScroll);
  }, []);

  // Ticker Announcements State & Manager Modal State
  const [tickerAnnouncements, setTickerAnnouncements] = useState<TickerAnnouncement[]>([]);
  const [isTickerManagerOpen, setIsTickerManagerOpen] = useState(false);
  const [isTickerPaused, setIsTickerPaused] = useState(false);
  const [defaultTickerBadge, setDefaultTickerBadge] = useState(
    DEFAULT_SITE_COPY_BLOCKS['locations.ticker_default_badge']?.content || 'BELLEVUE HUB'
  );
  const [defaultTickerText, setDefaultTickerText] = useState(
    DEFAULT_SITE_COPY_BLOCKS['locations.ticker_default_text']?.content ||
      '🚚 Welcome to Bellevue Food Truck Directory! Browse active spots, live maps & monthly schedules.'
  );

  // City & Keyword Search State
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCities, setSelectedCities] = useState<string[]>([]);
  const [isCityDropdownOpen, setIsCityDropdownOpen] = useState(false);
  const [citySearchTerm, setCitySearchTerm] = useState('');
  const cityDropdownRef = useRef<HTMLDivElement>(null);

  // Mobile Filter Drawer State
  const [isMobileFilterDrawerOpen, setIsMobileFilterDrawerOpen] = useState(false);

  // Date Preset Filters (Default: All Upcoming)
  type DateFilterPreset = 'today_tomorrow' | 'today' | 'tomorrow' | 'this_week' | 'next_week' | 'this_month' | 'custom' | 'all';
  const [datePreset, setDatePreset] = useState<DateFilterPreset>('all');
  const [customStartDate, setCustomStartDate] = useState<string>('');
  const [customEndDate, setCustomEndDate] = useState<string>('');
  const [isDateDropdownOpen, setIsDateDropdownOpen] = useState(false);
  const dateDropdownRef = useRef<HTMLDivElement>(null);

  // Favorites-only filter toggle
  const [favoritesOnlyFilter, setFavoritesOnlyFilter] = useState(false);

  // Active filters count for mobile indicator badges
  const activeFiltersCount = useMemo(() => {
    let count = 0;
    if (sortByProximity) count++;
    if (selectedCities.length > 0) count++;
    if (selectedCraving !== 'All') count++;
    if (bookedOnlyFilter) count++;
    if (favoritesOnlyFilter) count++;
    if (!showAllLocations) count++;
    if (datePreset !== 'all') count++;
    if (maxDistanceMiles !== null) count++;
    return count;
  }, [sortByProximity, selectedCities, selectedCraving, bookedOnlyFilter, favoritesOnlyFilter, showAllLocations, datePreset, maxDistanceMiles]);

  // Pagination for large dataset rendering optimization
  const [visibleCardsCount, setVisibleCardsCount] = useState<number>(12);

  // Address suggestions state for full-width unified search bar
  const [addressSuggestions, setAddressSuggestions] = useState<AddressSuggestion[]>([]);
  const [isSearchingAddress, setIsSearchingAddress] = useState(false);
  const [showAddressDropdown, setShowAddressDropdown] = useState(false);
  const searchContainerRef = useRef<HTMLDivElement>(null);

  // Browser Web Speech API Voice Search Hook & State
  const {
    isListening,
    isSupported: isSpeechSupported,
    transcript: voiceTranscript,
    interimTranscript: voiceInterimTranscript,
    error: speechError,
    startListening: startVoiceSearch,
    stopListening: stopVoiceSearch,
    clearError: clearSpeechError,
  } = useSpeechRecognition();

  const [voiceFeedbackMessage, setVoiceFeedbackMessage] = useState<{
    type: 'success' | 'info' | 'error';
    text: string;
    details?: string;
  } | null>(null);
  const [isVoiceHelpModalOpen, setIsVoiceHelpModalOpen] = useState(false);

  // Super Admin Hide Toggle for Booked Shifts & Spot Ledger
  const [isLedgerHidden, setIsLedgerHidden] = useState(() => {
    try {
      return localStorage.getItem('bellevue_hide_ledger_section') === 'true';
    } catch (e) {
      return false;
    }
  });

  const toggleHideLedger = () => {
    setIsLedgerHidden(prev => {
      const next = !prev;
      try {
        localStorage.setItem('bellevue_hide_ledger_section', String(next));
      } catch (e) {}
      return next;
    });
  };

  // Section Collapse Toggles State (Persisted in localStorage)
  const [collapsedSections, setCollapsedSections] = useState<Record<string, boolean>>(() => {
    try {
      const saved = localStorage.getItem('bellevue_collapsed_sections');
      if (saved) return JSON.parse(saved);
    } catch (e) {}
    return {
      calendar: false,
      map: false,
      cards: false,
      ledger: false,
    };
  });

  const toggleSectionCollapse = (sectionKey: string) => {
    setCollapsedSections(prev => {
      const updated = { ...prev, [sectionKey]: !prev[sectionKey] };
      try {
        localStorage.setItem('bellevue_collapsed_sections', JSON.stringify(updated));
      } catch (e) {}
      return updated;
    });
  };

  const setAllSectionsCollapsed = (collapsed: boolean) => {
    const updated = {
      calendar: collapsed,
      map: collapsed,
      cards: collapsed,
      ledger: collapsed,
    };
    setCollapsedSections(updated);
    try {
      localStorage.setItem('bellevue_collapsed_sections', JSON.stringify(updated));
    } catch (e) {}
  };

  const areAllSectionsCollapsed = useMemo(() => {
    return Object.values(collapsedSections).every(Boolean);
  }, [collapsedSections]);

  const [selectedDateForRoster, setSelectedDateForRoster] = useState<string>(() => new Date().toISOString().split('T')[0]);
  const [geocodedTarget, setGeocodedTarget] = useState<{ lat: number; lng: number; label: string } | null>(null);
  const [selectedMapCity, setSelectedMapCity] = useState<string>('ALL');

  // FORCE PAGE SCROLL TO VERY TOP ON INITIAL PAGE LOAD & AFTER DATA LOAD
  useEffect(() => {
    if (!loading && !requestedView) {
      window.scrollTo({ top: 0, left: 0, behavior: 'instant' });
      const timer = setTimeout(() => {
        window.scrollTo({ top: 0, left: 0, behavior: 'instant' });
      }, 80);
      return () => clearTimeout(timer);
    }
  }, [loading, requestedView]);

  // Firestore live listener for custom ticker announcements
  useEffect(() => {
    const q = query(collection(db, 'ticker_announcements'), orderBy('createdAt', 'desc'));
    const unsubscribe = onSnapshot(q, (snapshot) => {
      const docs = snapshot.docs.map(docSnap => ({
        id: docSnap.id,
        ...docSnap.data()
      })) as TickerAnnouncement[];
      setTickerAnnouncements(docs);
    }, (err) => {
      console.debug('Ticker snapshot error:', err);
    });

    return () => unsubscribe();
  }, []);

  // Subscribe to CMS default fallback ticker badge & message
  useEffect(() => {
    const unsubBadge = siteCopyService.subscribeToCopyBlock('locations.ticker_default_badge', (block) => {
      if (block?.content) setDefaultTickerBadge(block.content);
    });
    const unsubText = siteCopyService.subscribeToCopyBlock('locations.ticker_default_text', (block) => {
      if (block?.content) setDefaultTickerText(block.content);
    });
    return () => {
      unsubBadge();
      unsubText();
    };
  }, []);

  // IntersectionObserver to sync activeSection with user scroll position
  useEffect(() => {
    const sections = ['section-radar', 'section-ledger', 'section-calendar', 'section-map', 'section-cards'];
    const handleScroll = () => {
      const scrollPosition = window.scrollY + 220;
      for (const sectionId of sections) {
        const el = document.getElementById(sectionId);
        if (el) {
          const top = el.offsetTop;
          const height = el.offsetHeight;
          if (scrollPosition >= top && scrollPosition < top + height) {
            setActiveSection(sectionId);
            break;
          }
        }
      }
    };

    window.addEventListener('scroll', handleScroll, { passive: true });
    return () => window.removeEventListener('scroll', handleScroll);
  }, []);

  // Handle URL view query if present
  useEffect(() => {
    if (requestedView) {
      const viewToSectionMap: Record<string, string> = {
        'table_list': 'section-ledger',
        'month_calendar': 'section-calendar',
        'split': 'section-map',
        'cards': 'section-cards'
      };
      const targetId = viewToSectionMap[requestedView];
      if (targetId) {
        setTimeout(() => {
          document.getElementById(targetId)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
        }, 150);
      }
    }
  }, [requestedView]);

  // Reset visibleCardsCount pagination when filters change
  useEffect(() => {
    setVisibleCardsCount(12);
  }, [datePreset, customStartDate, customEndDate, searchQuery, selectedCities, selectedCraving, filterStatus, maxDistanceMiles]);

  // Close dropdowns on outside click
  useEffect(() => {
    const handleOutsideClick = (e: MouseEvent) => {
      if (cityDropdownRef.current && !cityDropdownRef.current.contains(e.target as Node)) {
        setIsCityDropdownOpen(false);
      }
      if (dateDropdownRef.current && !dateDropdownRef.current.contains(e.target as Node)) {
        setIsDateDropdownOpen(false);
      }
      if (searchContainerRef.current && !searchContainerRef.current.contains(e.target as Node)) {
        setShowAddressDropdown(false);
      }
    };
    document.addEventListener('mousedown', handleOutsideClick);
    return () => document.removeEventListener('mousedown', handleOutsideClick);
  }, []);

  // Debounced address suggestions fetch
  useEffect(() => {
    const query = searchQuery.trim();
    if (query.length < 3) {
      setAddressSuggestions([]);
      setShowAddressDropdown(false);
      return;
    }

    const hasAddressSigns = /\d/.test(query) || /st|ave|rd|blvd|dr|way|hwy|ne|nw|se|sw|street|avenue|road|boulevard|park|wa|98/i.test(query);
    if (!hasAddressSigns) {
      setAddressSuggestions([]);
      setShowAddressDropdown(false);
      return;
    }

    const timer = setTimeout(async () => {
      try {
        setIsSearchingAddress(true);
        const results = await fetchPhotonDirect(query);
        setAddressSuggestions(results.slice(0, 5));
        setShowAddressDropdown(results.length > 0);
      } catch (err) {
        console.debug('Autocomplete fetch error:', err);
      } finally {
        setIsSearchingAddress(false);
      }
    }, 300);

    return () => clearTimeout(timer);
  }, [searchQuery]);

  // Today string
  const today = useMemo(() => new Date().toISOString().split('T')[0], []);

  // Date Range bounds calculation based on datePreset
  const dateRangeBounds = useMemo(() => {
    const now = new Date();
    const getFormatted = (d: Date) => {
      const year = d.getFullYear();
      const month = String(d.getMonth() + 1).padStart(2, '0');
      const day = String(d.getDate()).padStart(2, '0');
      return `${year}-${month}-${day}`;
    };

    const todayStr = getFormatted(now);

    const tomorrow = new Date(now);
    tomorrow.setDate(tomorrow.getDate() + 1);
    const tomorrowStr = getFormatted(tomorrow);

    if (datePreset === 'today') {
      return { start: todayStr, end: todayStr, label: 'Today' };
    }
    if (datePreset === 'tomorrow') {
      return { start: tomorrowStr, end: tomorrowStr, label: 'Tomorrow' };
    }
    if (datePreset === 'today_tomorrow') {
      return { start: todayStr, end: tomorrowStr, label: 'Today & Tomorrow' };
    }
    if (datePreset === 'this_week') {
      const dayOfWeek = now.getDay();
      const start = new Date(now);
      start.setDate(now.getDate() - dayOfWeek);
      const end = new Date(start);
      end.setDate(start.getDate() + 6);
      return { start: getFormatted(start), end: getFormatted(end), label: 'This Week' };
    }
    if (datePreset === 'next_week') {
      const dayOfWeek = now.getDay();
      const start = new Date(now);
      start.setDate(now.getDate() + (7 - dayOfWeek));
      const end = new Date(start);
      end.setDate(start.getDate() + 6);
      return { start: getFormatted(start), end: getFormatted(end), label: 'Next Week' };
    }
    if (datePreset === 'this_month') {
      const start = new Date(now.getFullYear(), now.getMonth(), 1);
      const end = new Date(now.getFullYear(), now.getMonth() + 1, 0);
      return { start: getFormatted(start), end: getFormatted(end), label: 'This Month' };
    }
    if (datePreset === 'custom') {
      return {
        start: customStartDate || todayStr,
        end: customEndDate || '2099-12-31',
        label: customStartDate && customEndDate ? `${customStartDate} to ${customEndDate}` : 'Custom Range'
      };
    }
    return { start: todayStr, end: '2099-12-31', label: 'All Upcoming' };
  }, [datePreset, customStartDate, customEndDate]);

  // Schedules filter by selected date range bounds
  const schedules = useMemo(() => {
    const { start, end } = dateRangeBounds;
    return rawSchedules.filter(s => {
      if (s.status === 'cancelled' || s.status === 'rejected') return false;
      if (s.date < start) return false;
      if (end && s.date > end) return false;
      return true;
    });
  }, [rawSchedules, dateRangeBounds]);

  // All upcoming schedules (always used for Monthly Schedule Calendar so all upcoming shifts remain visible across the month)
  const allUpcomingSchedules = useMemo(() => {
    const now = new Date();
    const todayStr = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
    return rawSchedules.filter(s => {
      if (s.status === 'cancelled' || s.status === 'rejected') return false;
      if (s.date < todayStr) return false;
      return true;
    });
  }, [rawSchedules]);

  // Lookup maps
  const trucksMap = useMemo(() => {
    const map: Record<string, Truck> = {};
    rawTrucks.forEach(t => { map[t.id] = t; });
    return map;
  }, [rawTrucks]);

  const locationsMap = useMemo(() => {
    const map: Record<string, Location> = {};
    rawLocations.forEach(loc => { map[loc.id] = loc; });
    return map;
  }, [rawLocations]);

  // Ticker Configuration State
  const [tickerConfig, setTickerConfig] = useState(() => {
    try {
      const saved = localStorage.getItem('bellevue_ticker_config');
      if (saved) return JSON.parse(saved);
    } catch (e) {}
    return { speed: 'slow', shiftScope: 'today', locationFilter: 'ALL', maxShiftsCount: 10 };
  });

  useEffect(() => {
    const handleConfigUpdate = () => {
      try {
        const saved = localStorage.getItem('bellevue_ticker_config');
        if (saved) setTickerConfig(JSON.parse(saved));
      } catch (e) {}
    };
    window.addEventListener('ticker_config_updated', handleConfigUpdate);
    return () => window.removeEventListener('ticker_config_updated', handleConfigUpdate);
  }, []);

  // Merged Ticker Items: Custom Firestore Announcements + Live Schedule Items with Date & Standard AM/PM Time
  const mergedTickerItems = useMemo(() => {
    const list: { id: string; badge: string; text: string; truckId?: string; isPinned?: boolean }[] = [];

    // Helper: 12-Hour AM/PM Time Formatter
    const formatTime12H = (timeStr: string) => {
      if (!timeStr) return '';
      const clean = timeStr.trim();
      if (/am|pm/i.test(clean)) return clean;
      const parts = clean.split(':');
      let hours = parseInt(parts[0], 10);
      const minutes = parts[1] ? parts[1].padStart(2, '0') : '00';
      if (isNaN(hours)) return timeStr;
      const ampm = hours >= 12 ? 'PM' : 'AM';
      hours = hours % 12;
      if (hours === 0) hours = 12;
      return `${hours}:${minutes} ${ampm}`;
    };

    // Helper: Formatted Date Tagline
    const formatDateTagline = (dateStr: string) => {
      if (!dateStr) return '';
      const parts = dateStr.split('-');
      if (parts.length !== 3) return dateStr;
      const year = parseInt(parts[0], 10);
      const month = parseInt(parts[1], 10) - 1;
      const day = parseInt(parts[2], 10);
      const d = new Date(year, month, day);
      return d.toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' });
    };

    // 1. Pinned custom announcements
    tickerAnnouncements.forEach(a => {
      list.push({
        id: a.id,
        badge: a.badge || 'PROMO',
        text: a.text,
        truckId: a.truckId,
        isPinned: true
      });
    });

    // 2. Filter live/upcoming shifts according to shiftScope and locationFilter
    const now = new Date();
    const todayStr = now.toISOString().split('T')[0];

    let maxCutoffDateStr = todayStr;
    if (tickerConfig.shiftScope === '3days') {
      const d = new Date(now);
      d.setDate(d.getDate() + 3);
      maxCutoffDateStr = d.toISOString().split('T')[0];
    } else if (tickerConfig.shiftScope === 'week') {
      const d = new Date(now);
      d.setDate(d.getDate() + 7);
      maxCutoffDateStr = d.toISOString().split('T')[0];
    } else if (tickerConfig.shiftScope === '14days') {
      const d = new Date(now);
      d.setDate(d.getDate() + 14);
      maxCutoffDateStr = d.toISOString().split('T')[0];
    } else if (tickerConfig.shiftScope === 'all') {
      maxCutoffDateStr = '2099-12-31';
    }

    const filteredShifts = rawSchedules.filter(s => {
      if (s.status === 'cancelled' || s.status === 'rejected') return false;
      if (s.date < todayStr || s.date > maxCutoffDateStr) return false;
      if (tickerConfig.locationFilter && tickerConfig.locationFilter !== 'ALL' && s.locationId !== tickerConfig.locationFilter) {
        return false;
      }
      return true;
    });

    const maxCount = tickerConfig.maxShiftsCount || 10;
    filteredShifts.slice(0, maxCount).forEach(s => {
      const truck = trucksMap[s.truckId];
      const loc = locationsMap[s.locationId];
      if (truck && loc) {
        const dateTag = formatDateTagline(s.date);
        const start12 = formatTime12H(s.startTime);
        const end12 = formatTime12H(s.endTime);
        const isServingToday = s.date === todayStr;

        list.push({
          id: s.id,
          badge: isServingToday ? 'LIVE TODAY' : 'UPCOMING',
          text: `🚚 ${truck.name} at ${loc.name} • ${dateTag} (${start12} - ${end12})`,
          truckId: s.truckId
        });
      }
    });

    if (list.length === 0) {
      list.push({
        id: 'default_ticker',
        badge: defaultTickerBadge,
        text: defaultTickerText
      });
    }

    return list;
  }, [tickerAnnouncements, rawSchedules, trucksMap, locationsMap, tickerConfig, defaultTickerBadge, defaultTickerText]);

  // Active location counts
  const locationsWithBookingsCount = useMemo(() => {
    const locIdsWithScheds = new Set(schedules.map(s => s.locationId));
    return rawLocations.filter(l => !l.isArchived && locIdsWithScheds.has(l.id)).length;
  }, [rawLocations, schedules]);

  const locationsWithFavoritesCount = useMemo(() => {
    if (favoriteIds.length === 0) return 0;
    const favSet = new Set(favoriteIds);
    const locIdsWithFavs = new Set(schedules.filter(s => favSet.has(s.truckId)).map(s => s.locationId));
    return rawLocations.filter(l => !l.isArchived && locIdsWithFavs.has(l.id)).length;
  }, [rawLocations, schedules, favoriteIds]);

  // Cities
  const availableCities = useMemo(() => {
    const counts: Record<string, number> = {};
    rawLocations.forEach(loc => {
      if (loc.isArchived) return;
      const city = extractLocationCity(loc);
      counts[city] = (counts[city] || 0) + 1;
    });

    return Object.entries(counts)
      .map(([name, count]) => ({ name, count }))
      .sort((a, b) => b.count - a.count || a.name.localeCompare(b.name));
  }, [rawLocations]);

  const filteredAvailableCities = useMemo(() => {
    if (!citySearchTerm.trim()) return availableCities;
    const q = citySearchTerm.toLowerCase();
    return availableCities.filter(c => c.name.toLowerCase().includes(q));
  }, [availableCities, citySearchTerm]);

  // Map coordinates lookup for cities
  const cityCenterCoordinates = useMemo(() => {
    const coordsMap: Record<string, { lat: number; lng: number }> = {};
    rawLocations.forEach(loc => {
      if (loc.isArchived) return;
      const city = extractLocationCity(loc);
      if (!coordsMap[city] && typeof loc.latitude === 'number' && typeof loc.longitude === 'number' && loc.latitude !== 0) {
        coordsMap[city] = { lat: loc.latitude, lng: loc.longitude };
      }
    });
    return coordsMap;
  }, [rawLocations]);

  // Filtered schedules for Interactive Map based on quick city selection
  const mapSchedules = useMemo(() => {
    if (selectedMapCity === 'ALL') return schedules;
    return schedules.filter(s => {
      const loc = locationsMap[s.locationId];
      return loc && extractLocationCity(loc) === selectedMapCity;
    });
  }, [schedules, locationsMap, selectedMapCity]);

  // Filtered locations map for Interactive Map based on quick city selection
  const mapLocations = useMemo(() => {
    if (selectedMapCity === 'ALL') return locationsMap;
    const filtered: Record<string, Location> = {};
    Object.values(locationsMap).forEach(loc => {
      if (extractLocationCity(loc) === selectedMapCity) {
        filtered[loc.id] = loc;
      }
    });
    return filtered;
  }, [locationsMap, selectedMapCity]);

  // Audio Toggle
  const handleToggleAudio = () => {
    const muted = audioChime.toggleAudioMute();
    setIsAudioMuted(muted);
    if (!muted) {
      audioChime.playApprovalChime();
    }
  };

  // 1-TAP GPS LOCATOR WITH EXPLICIT PERMISSION DEBUGGING & MOBILE SETTINGS MODAL
  const handleGetLocation = () => {
    if (!navigator.geolocation) {
      setGpsError('Geolocation is not supported on this device browser. Please type your street address or zip code in the search bar.');
      return;
    }

    audioChime.unlockAudio();
    setGpsLoading(true);
    setGpsError(null);

    navigator.geolocation.getCurrentPosition(
      (position) => {
        const coords = {
          lat: position.coords.latitude,
          lng: position.coords.longitude
        };
        setUserCoords(coords);
        setSortByProximity(true);
        setGeocodedTarget({
          lat: coords.lat,
          lng: coords.lng,
          label: 'Your Current GPS Location'
        });
        foodieGpsCacheService.saveUserGpsSearchLocation({
          lat: coords.lat,
          lng: coords.lng,
          label: 'Locations Near Me GPS Search',
          source: 'gps_search',
          uid: currentUser?.uid
        });
        setGpsLoading(false);
        audioChime.playBookingRequestChime();
      },
      (error) => {
        console.warn('Geolocation access failed:', error.message, error.code);
        setGpsLoading(false);
        if (error.code === error.PERMISSION_DENIED) {
          setGpsError('Location access was denied. Please enable location permissions in your mobile browser settings to search nearby.');
          setGpsPermissionModalOpen(true);
        } else if (error.code === error.POSITION_UNAVAILABLE) {
          setGpsError('GPS signal is currently unavailable. Try typing your city or zip code in the search bar.');
        } else {
          setGpsError('GPS request timed out. Please tap Near Me again or enter a zip code.');
        }
      },
      { timeout: 12000, enableHighAccuracy: true, maximumAge: 300000 }
    );
  };

  // PROXIMITY-BASED SORTING TOGGLE HANDLER (BROWSER GEOLOCATION API)
  const handleToggleProximitySort = () => {
    if (sortByProximity) {
      // Turn OFF proximity-based sorting
      setSortByProximity(false);
      audioChime.playApprovalChime();
    } else {
      // Turn ON proximity-based sorting
      if (userCoords) {
        setSortByProximity(true);
        audioChime.playApprovalChime();
      } else {
        // Request GPS coordinates using Browser Geolocation API
        if (!navigator.geolocation) {
          setGpsError('Geolocation is not supported by your browser.');
          return;
        }

        audioChime.unlockAudio();
        setGpsLoading(true);
        setGpsError(null);

        navigator.geolocation.getCurrentPosition(
          (position) => {
            const coords = {
              lat: position.coords.latitude,
              lng: position.coords.longitude
            };
            setUserCoords(coords);
            setSortByProximity(true);
            setGeocodedTarget({
              lat: coords.lat,
              lng: coords.lng,
              label: 'Your Current GPS Location'
            });
            foodieGpsCacheService.saveUserGpsSearchLocation({
              lat: coords.lat,
              lng: coords.lng,
              label: 'Locations Proximity GPS Search',
              source: 'gps_search',
              uid: currentUser?.uid
            });
            setGpsLoading(false);
            audioChime.playBookingRequestChime();
          },
          (error) => {
            console.warn('Browser Geolocation request failed:', error.message, error.code);
            setGpsLoading(false);
            setSortByProximity(false);
            if (error.code === error.PERMISSION_DENIED) {
              setGpsError('Location access was denied. Please enable location permissions in your browser settings to sort by distance.');
              setGpsPermissionModalOpen(true);
            } else if (error.code === error.POSITION_UNAVAILABLE) {
              setGpsError('GPS position unavailable on this device right now.');
            } else {
              setGpsError('GPS request timed out. Please tap again or enter an address.');
            }
          },
          { timeout: 12000, enableHighAccuracy: true, maximumAge: 300000 }
        );
      }
    }
  };

  // Clear and reset all filters to default state
  const handleClearAllFilters = () => {
    setSelectedCities([]);
    setBookedOnlyFilter(false);
    setFavoritesOnlyFilter(false);
    setSelectedCraving('All');
    setDatePreset('all');
    setShowAllLocations(true);
    setSortByProximity(false);
    setMaxDistanceMiles(null);
    setSearchQuery('');
    setAddressSuggestions([]);
    setShowAddressDropdown(false);
    audioChime.playApprovalChime();
  };

  const handleAddressSelected = (suggestion: AddressSuggestion) => {
    let lat = suggestion.lat;
    let lng = suggestion.lng ?? suggestion.lon;

    if (typeof lat !== 'number' || typeof lng !== 'number') {
      const cityLower = (suggestion.city || suggestion.formatted || suggestion.displayLabel || '').toLowerCase();
      const CITY_COORDS: Record<string, { lat: number; lng: number }> = {
        'bellevue': { lat: 47.6101, lng: -122.2015 },
        'seattle': { lat: 47.6062, lng: -122.3321 },
        'kirkland': { lat: 47.6815, lng: -122.2087 },
        'redmond': { lat: 47.6740, lng: -122.1215 },
        'renton': { lat: 47.4829, lng: -122.2171 },
        'tacoma': { lat: 47.2529, lng: -122.4443 },
        'bothell': { lat: 47.7601, lng: -122.2054 },
        'issaquah': { lat: 47.5301, lng: -122.0326 },
        'woodinville': { lat: 47.7543, lng: -122.1635 },
      };
      for (const [cName, cCoord] of Object.entries(CITY_COORDS)) {
        if (cityLower.includes(cName)) {
          lat = cCoord.lat;
          lng = cCoord.lng;
          break;
        }
      }
    }

    if (typeof lat === 'number' && typeof lng === 'number') {
      const labelText = suggestion.formatted || suggestion.displayLabel || 'Searched Address';
      setUserCoords({ lat, lng });
      setSortByProximity(true);
      setGeocodedTarget({
        lat,
        lng,
        label: labelText
      });
      foodieGpsCacheService.saveUserGpsSearchLocation({
        lat,
        lng,
        label: labelText,
        source: 'address_search',
        uid: currentUser?.uid
      });
      setGpsError(null);
      audioChime.playApprovalChime();
    }
  };

  const handleSelectSuggestion = (suggestion: AddressSuggestion) => {
    handleAddressSelected(suggestion);
    setSearchQuery(suggestion.formatted || suggestion.displayLabel || '');
    setShowAddressDropdown(false);
  };

  const handleSearchSubmit = (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    setShowAddressDropdown(false);
    const q = searchQuery.trim().toLowerCase();
    if (!q) return;

    if (/^\d{5}$/.test(q)) {
      fetchPhotonDirect(q).then(results => {
        if (results.length > 0) {
          handleAddressSelected(results[0]);
        }
      }).catch(() => {});
      return;
    }

    const CITY_COORDS: Record<string, { lat: number; lng: number }> = {
      'bellevue': { lat: 47.6101, lng: -122.2015 },
      'seattle': { lat: 47.6062, lng: -122.3321 },
      'kirkland': { lat: 47.6815, lng: -122.2087 },
      'redmond': { lat: 47.6740, lng: -122.1215 },
      'renton': { lat: 47.4829, lng: -122.2171 },
      'tacoma': { lat: 47.2529, lng: -122.4443 },
      'bothell': { lat: 47.7601, lng: -122.2054 },
      'issaquah': { lat: 47.5301, lng: -122.0326 },
      'woodinville': { lat: 47.7543, lng: -122.1635 },
    };
    for (const [cName, cCoord] of Object.entries(CITY_COORDS)) {
      if (q.includes(cName)) {
        setUserCoords(cCoord);
        setGeocodedTarget({
          lat: cCoord.lat,
          lng: cCoord.lng,
          label: cName.charAt(0).toUpperCase() + cName.slice(1)
        });
        return;
      }
    }
  };

  const toggleCity = (cityName: string) => {
    setSelectedCities(prev => 
      prev.includes(cityName) ? prev.filter(c => c !== cityName) : [...prev, cityName]
    );
  };

  // =========================================================================
  // BROWSER WEB SPEECH API: VOICE SEARCH COMMAND ENGINE & NATURAL LANGUAGE PARSER
  // =========================================================================
  const executeVoiceCommand = (commandText: string) => {
    if (!commandText || !commandText.trim()) return;

    audioChime.unlockAudio();
    const cityNames = availableCities.map(c => c.name);
    const parsed = parseFoodTruckVoiceCommand(commandText, cityNames, cravingPresets);

    if (parsed.isResetIntent) {
      handleClearAllFilters();
      setVoiceFeedbackMessage({
        type: 'success',
        text: 'Voice Command: Reset all filters to default.'
      });
      audioChime.playApprovalChime();
      return;
    }

    const appliedParts: string[] = [];

    // 1. Filter by City
    if (parsed.detectedCity) {
      setSelectedCities([parsed.detectedCity]);
      appliedParts.push(`City: ${parsed.detectedCity}`);
    }

    // 2. Filter by Craving / Cuisine Mood
    if (parsed.detectedCraving) {
      const matchedPreset = cravingPresets.find(
        p => p.label.toLowerCase() === parsed.detectedCraving?.toLowerCase() ||
             p.id.toLowerCase() === parsed.detectedCraving?.toLowerCase() ||
             (p.categoryKeyword && parsed.detectedCraving?.toLowerCase().includes(p.categoryKeyword.toLowerCase()))
      );
      if (matchedPreset) {
        setSelectedCraving(matchedPreset.id);
        appliedParts.push(`Craving: ${matchedPreset.label}`);
      } else {
        setSelectedCraving(parsed.detectedCraving);
        appliedParts.push(`Craving: ${parsed.detectedCraving}`);
      }
    }

    // 3. Keyword / Query Filter (Truck name, specialty, etc.)
    if (parsed.detectedKeyword) {
      const kw = parsed.detectedKeyword.trim();
      const isAlreadyCraving = parsed.detectedCraving && kw.toLowerCase() === parsed.detectedCraving.toLowerCase();
      const isAlreadyCity = parsed.detectedCity && kw.toLowerCase() === parsed.detectedCity.toLowerCase();
      if (!isAlreadyCraving && !isAlreadyCity) {
        setSearchQuery(kw);
        appliedParts.push(`Search: "${kw}"`);
      } else if (!parsed.detectedCraving && !parsed.detectedCity) {
        setSearchQuery(kw);
        appliedParts.push(`Search: "${kw}"`);
      }
    } else if (!parsed.detectedCraving && !parsed.detectedCity) {
      setSearchQuery(commandText);
      appliedParts.push(`Search: "${commandText}"`);
    }

    // 4. Proximity / GPS Intent (e.g. "near me", "closest", "around me")
    if (parsed.isProximityIntent) {
      if (!sortByProximity) {
        handleToggleProximitySort();
      }
      appliedParts.push('Proximity Distance Sorting');
    }

    // 5. Booked Spots Intent
    if (parsed.isBookedOnlyIntent) {
      setBookedOnlyFilter(true);
      appliedParts.push('Booked Spots Only');
    }

    // 6. Foodie Favorites Intent
    if (parsed.isFavoritesIntent) {
      setFavoritesOnlyFilter(true);
      appliedParts.push('Foodie Favorites');
    }

    setVoiceFeedbackMessage({
      type: 'success',
      text: `Voice Command: "${commandText}"`,
      details: appliedParts.length > 0 ? `Applied: ${appliedParts.join(' • ')}` : 'Filtered food truck directory'
    });
    audioChime.playBookingRequestChime();
  };

  // Automatically execute voice command when transcript completes
  useEffect(() => {
    if (voiceTranscript && voiceTranscript.trim()) {
      executeVoiceCommand(voiceTranscript.trim());
    }
  }, [voiceTranscript]);

  // Toggle Voice Search from Microphone Button
  const handleToggleVoiceSearch = () => {
    if (isListening) {
      stopVoiceSearch();
    } else {
      clearSpeechError();
      setVoiceFeedbackMessage(null);
      if (!isSpeechSupported) {
        setIsVoiceHelpModalOpen(true);
        return;
      }
      audioChime.unlockAudio();
      startVoiceSearch();
    }
  };

  const handleSurpriseSpin = () => {
    setIsSpinning(true);
    audioChime.unlockAudio();

    let count = 0;
    const interval = setInterval(() => {
      const randomIndex = Math.floor(Math.random() * (cravingPresets.length - 1)) + 1;
      setSelectedCraving(cravingPresets[randomIndex]?.id || 'All');
      count++;
      if (count > 10) {
        clearInterval(interval);
        setIsSpinning(false);
        audioChime.playBookingRequestChime();
        document.getElementById('section-ledger')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }
    }, 120);
  };

  const scrollToSection = (sectionId: string) => {
    setActiveSection(sectionId);
    const element = document.getElementById(sectionId);
    if (element) {
      element.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  };

  // Sync calendar day clicks directly to selected date roster & map pins without narrowing the monthly schedule view
  const handleCalendarDateSelect = (dateStr: string) => {
    setSelectedDateForRoster(dateStr);
    setDatePreset('all');
    setCustomStartDate('');
    setCustomEndDate('');

    const dateSchedules = rawSchedules.filter(s => s.date === dateStr && s.status !== 'cancelled' && s.status !== 'rejected');
    const dateLocs = dateSchedules
      .map(s => locationsMap[s.locationId])
      .filter(loc => loc && !loc.isArchived && typeof loc.latitude === 'number' && typeof loc.longitude === 'number');

    if (dateLocs.length > 0) {
      let sumLat = 0;
      let sumLng = 0;
      dateLocs.forEach(l => {
        sumLat += l.latitude!;
        sumLng += l.longitude!;
      });
      const avgLat = sumLat / dateLocs.length;
      const avgLng = sumLng / dateLocs.length;

      const parts = dateStr.split('-');
      const dateFormatted = parts.length === 3 ? new Date(parseInt(parts[0]), parseInt(parts[1]) - 1, parseInt(parts[2])).toLocaleDateString('en-US', { month: 'short', day: 'numeric' }) : dateStr;

      setGeocodedTarget({
        lat: avgLat,
        lng: avgLng,
        label: `Active Spots on ${dateFormatted} (${dateLocs.length} ${dateLocs.length === 1 ? 'spot' : 'spots'})`
      });

      audioChime.playApprovalChime();
    }
  };

  // Processed Locations with Smart Proximity Distance Ranking
  const processedLocations = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();

    // Check if searchQuery is an address, street, or zip query vs a truck name/cuisine
    const isAddressOrZipQuery = Boolean(
      userCoords || 
      geocodedTarget || 
      /^\d{5}$/.test(q) || 
      /\d/.test(q) || 
      /st|ave|rd|blvd|dr|way|hwy|ne|nw|se|sw|street|avenue|road|boulevard|park|wa|98/i.test(q)
    );

    const baseList = rawLocations
      .filter(loc => {
        if (loc.isArchived) return false;

        if (filterStatus === 'active_only' && loc.status === 'closed') return false;

        if (favoritesOnlyFilter) {
          const locScheds = schedules.filter(s => s.locationId === loc.id);
          const hasFavorite = locScheds.some(s => favoriteIds.includes(s.truckId));
          if (!hasFavorite) return false;
        }

        if (bookedOnlyFilter) {
          const locScheds = schedules.filter(s => s.locationId === loc.id);
          if (locScheds.length === 0) return false;
        }

        if (!showAllLocations && !favoritesOnlyFilter && !bookedOnlyFilter) {
          const locScheds = schedules.filter(s => s.locationId === loc.id);
          if (locScheds.length === 0) return false;
        }

        if (selectedCities.length > 0) {
          const locCity = extractLocationCity(loc);
          if (!selectedCities.includes(locCity)) return false;
        }

        if (selectedCraving !== 'All') {
          const preset = cravingPresets.find(p => p.id === selectedCraving);
          const keyword = (preset?.categoryKeyword || selectedCraving).toLowerCase();
          
          const locScheds = schedules.filter(s => s.locationId === loc.id);
          const matchCraving = locScheds.some(s => {
            const t = trucksMap[s.truckId];
            if (!t) return false;
            const cuisine = (t.cuisine || '').toLowerCase();
            const tags = Array.isArray(t.tags) ? t.tags.join(' ').toLowerCase() : '';
            return cuisine.includes(keyword) || tags.includes(keyword);
          });
          if (!matchCraving) return false;
        }

        // Apply string search filter ONLY if NOT an address/zip lookup
        if (q && !isAddressOrZipQuery) {
          const matchLoc = loc.name.toLowerCase().includes(q) || loc.address.toLowerCase().includes(q);
          const locScheds = schedules.filter(s => s.locationId === loc.id);
          const matchTruck = locScheds.some(s => {
            const t = trucksMap[s.truckId];
            return (
              (t?.name || '').toLowerCase().includes(q) ||
              (t?.cuisine || '').toLowerCase().includes(q)
            );
          });

          if (!matchLoc && !matchTruck) return false;
        }

        return true;
      })
      .map(loc => {
        let distanceMiles: number | null = null;
        if (userCoords && typeof loc.latitude === 'number' && typeof loc.longitude === 'number') {
          distanceMiles = calculateDistanceMiles(userCoords.lat, userCoords.lng, loc.latitude, loc.longitude);
        }
        return {
          ...loc,
          distanceMiles
        };
      });

    // Distance Radius Filter check with automatic safety fallback
    let distanceFiltered = baseList;
    if (maxDistanceMiles !== null && userCoords) {
      const withinRadius = baseList.filter(loc => loc.distanceMiles !== null && loc.distanceMiles <= maxDistanceMiles);
      if (withinRadius.length > 0) {
        distanceFiltered = withinRadius;
      }
    }

    // Sort logic: Sort strictly by distance ascending when sortByProximity is active and userCoords is available
    return distanceFiltered.sort((a, b) => {
      if (sortByProximity && userCoords) {
        if (a.distanceMiles !== null && b.distanceMiles !== null) {
          return a.distanceMiles - b.distanceMiles;
        }
        if (a.distanceMiles !== null) return -1;
        if (b.distanceMiles !== null) return 1;
      }

      // Default sorting: locations with today's scheduled stops first, then alphabetically
      const aTodayCount = schedules.filter(s => s.locationId === a.id && s.date === today).length;
      const bTodayCount = schedules.filter(s => s.locationId === b.id && s.date === today).length;
      if (aTodayCount !== bTodayCount) return bTodayCount - aTodayCount;

      return a.name.localeCompare(b.name);
    });
  }, [
    rawLocations, 
    filterStatus, 
    showAllLocations,
    bookedOnlyFilter,
    favoritesOnlyFilter, 
    selectedCities, 
    selectedCraving,
    cravingPresets,
    searchQuery, 
    maxDistanceMiles,
    schedules, 
    favoriteIds, 
    trucksMap, 
    userCoords, 
    geocodedTarget,
    today,
    sortByProximity
  ]);

  // Nearest Spot Proximity Info
  const nearestSpotInfo = useMemo(() => {
    if (!userCoords || processedLocations.length === 0) return null;
    const nearest = processedLocations[0];
    if (nearest && typeof nearest.distanceMiles === 'number') {
      return {
        name: nearest.name,
        city: extractLocationCity(nearest),
        distanceMiles: nearest.distanceMiles
      };
    }
    return null;
  }, [userCoords, processedLocations]);

  const activeCount = useMemo(() => rawLocations.filter(l => l.status !== 'closed' && !l.isArchived).length, [rawLocations]);

  // Address entry condition for showing the Distance Radar section
  const hasAddressEntered = Boolean(
    geocodedTarget || 
    userCoords || 
    (searchQuery && searchQuery.trim().length > 0)
  );

  if (loading) {
    return (
      <div className="space-y-8 max-w-7xl mx-auto px-4 sm:px-6 w-full">
        <SkeletonHeader />
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {[1, 2, 3, 4, 5, 6].map(i => (
            <SkeletonLocationCard key={i} />
          ))}
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-3.5 max-w-7xl mx-auto px-0.5 sm:px-6 w-full relative">
      
      {/* =========================================================================
          UNIFIED HYPER-CONSOLIDATED STICKY HEADER & CONTROL CENTER
          Merges Stock Ticker, Directory Title, Live Address Search, GPS Near Me, 
          Quick Navigation Jump Buttons, and Directory Filters into one space-optimized sticky container.
         ========================================================================= */}
      {/* =========================================================================
          UNIFIED RESPONSIVE HEADER & CONTROL CENTER
          - Mobile: Scrolls naturally with page, compact search + GPS + Filters button (ticker hidden)
          - Desktop (md+): Sticky header with ticker marquee, quick section jumps, and filter pills
         ========================================================================= */}
      <section 
        className="relative md:sticky md:top-16 z-30 bg-white/95 dark:bg-slate-900/95 backdrop-blur-md rounded-2xl border-2 border-amber-500/30 dark:border-amber-500/40 p-2.5 sm:p-3 shadow-xl transition-all space-y-2.5 overflow-visible"
      >
        {/* ROW 1 (Desktop: md:flex): HEADER TITLE + TICKER MARQUEE STRIP + QUICK ADMIN ACTIONS */}
        <div className="hidden md:flex flex-wrap items-center justify-between gap-2 bg-slate-900 text-white rounded-xl px-2.5 py-1 border border-slate-800 shadow-2xs">
          
          {/* Left Title & Status Badge */}
          <div className="flex items-center gap-2 shrink-0">
            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-black uppercase tracking-wider bg-amber-500 text-slate-950 shrink-0">
              <Flame className="w-3 h-3 fill-slate-950" />
              Directory
            </span>
            <EditableText
              copyKey="locations.hero_title"
              defaultText="Find Food Trucks Near You"
              as="h1"
              className="text-xs sm:text-sm font-black tracking-tight text-white inline-block truncate max-w-[170px] sm:max-w-none"
              label="Locations Page Main Title"
            />
            <span className="inline-flex items-center gap-1 text-[11px] font-bold text-amber-400">
              <CheckCircle2 className="w-3 h-3 text-emerald-400 shrink-0" />
              {locationsWithBookingsCount} Active
            </span>
          </div>

          {/* Center Scrolling Ticker Marquee Strip */}
          <div 
            className="overflow-hidden relative flex-1 min-w-[160px] py-0.5 mx-1 sm:mx-2"
            onMouseEnter={() => setIsTickerPaused(true)}
            onMouseLeave={() => setIsTickerPaused(false)}
          >
            {mergedTickerItems.length === 1 && mergedTickerItems[0].id === 'default_ticker' ? (
              <div className="flex items-center justify-between gap-2 text-[11px] font-bold">
                <div className="flex items-center gap-2 truncate">
                  <span className="px-1.5 py-0.2 rounded text-[8px] font-black uppercase tracking-wider bg-slate-800 text-amber-400 border border-slate-700 shrink-0">
                    <EditableText
                      copyKey="locations.ticker_default_badge"
                      defaultText={defaultTickerBadge}
                      label="Default Ticker Badge"
                    />
                  </span>
                  <span className="text-[11px] text-slate-200 truncate">
                    <EditableText
                      copyKey="locations.ticker_default_text"
                      defaultText={defaultTickerText}
                      label="Default Ticker Fallback Message"
                    />
                  </span>
                </div>
                {(isSuperAdmin || isLocationAdmin || userProfile?.role === 'super_admin' || userProfile?.role === 'location_admin') && (
                  <button
                    type="button"
                    onClick={() => setIsTickerManagerOpen(true)}
                    className="px-2 py-0.5 rounded bg-slate-800 hover:bg-amber-500 hover:text-slate-950 text-amber-300 text-[9px] font-black transition cursor-pointer shrink-0 flex items-center gap-1"
                    title="Edit default ticker message"
                  >
                    <Edit3 className="w-2.5 h-2.5" />
                    <span>Edit Default Message</span>
                  </button>
                )}
              </div>
            ) : (
              <div 
                style={{
                  animationDuration: tickerConfig.speed === 'fast' ? '15s' : tickerConfig.speed === 'ultra_slow' ? '85s' : tickerConfig.speed === 'normal' ? '25s' : '50s'
                }}
                className={`flex items-center gap-6 whitespace-nowrap text-[11px] font-bold ${
                  isTickerPaused ? '' : 'animate-marquee'
                }`}
              >
                {mergedTickerItems.concat(mergedTickerItems, mergedTickerItems).map((item, idx) => (
                  <div
                    key={`${item.id}_${idx}`}
                    className="inline-flex items-center gap-1.5 hover:text-amber-400 transition-colors cursor-pointer shrink-0"
                    onClick={() => {
                      if (item.truckId) {
                        scrollToSection('section-ledger');
                      }
                    }}
                  >
                    <span className={`px-1.5 py-0.2 rounded text-[8px] font-black uppercase tracking-wider ${
                      item.isPinned ? 'bg-amber-500 text-slate-950' : 'bg-slate-800 text-amber-400 border border-slate-700'
                    }`}>
                      {item.badge}
                    </span>
                    <span className="text-[11px]">{item.text}</span>
                    <span className="text-slate-700 ml-1.5 font-normal">|</span>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Right Action Controls */}
          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={() => setIsTickerPaused(!isTickerPaused)}
              className="text-[9px] text-slate-300 hover:text-white font-bold transition-colors cursor-pointer px-1.5 py-0.5 rounded bg-slate-800 hover:bg-slate-700"
              title="Pause/Play Ticker"
            >
              {isTickerPaused ? '▶ Play' : '⏸ Pause'}
            </button>

            {(isSuperAdmin || isLocationAdmin || userProfile?.role === 'super_admin' || userProfile?.role === 'location_admin') && (
              <button
                type="button"
                onClick={() => setIsTickerManagerOpen(true)}
                className="px-1.5 py-0.5 bg-amber-500 hover:bg-amber-400 text-slate-950 rounded text-[9px] font-black transition-colors cursor-pointer flex items-center gap-1 shadow-2xs"
                title="Manage Ticker Announcements"
              >
                <Megaphone className="w-2.5 h-2.5" />
                <span className="hidden sm:inline">Ticker</span>
              </button>
            )}

            <Link
              to="/locations/manage"
              className="px-2 py-0.5 bg-slate-800 hover:bg-slate-700 text-slate-200 font-bold rounded text-[10px] transition-colors border border-slate-700 flex items-center gap-1 cursor-pointer"
              title="Manage Locations"
            >
              <Settings className="w-3 h-3 text-amber-400" />
              <span className="hidden sm:inline">Manage</span>
            </Link>

            <button
              type="button"
              onClick={handleToggleAudio}
              className="p-1 bg-slate-800 hover:bg-slate-700 text-slate-200 rounded text-[10px] font-bold transition-all border border-slate-700 flex items-center gap-1 cursor-pointer"
              title={isAudioMuted ? 'Unmute playful audio chimes' : 'Mute audio chimes'}
            >
              {isAudioMuted ? <VolumeX className="w-3 h-3 text-slate-400" /> : <Volume2 className="w-3 h-3 text-amber-400" />}
            </button>
          </div>
        </div>

        {/* ROW 1 (Mobile only: md:hidden): Clean compact title & status header (Ticker hidden to save screen space) */}
        <div className="flex flex-col md:hidden gap-1.5 px-0.5 pb-0.5">
          <div className="flex items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-black uppercase tracking-wider bg-amber-500 text-slate-950 shrink-0">
              <Flame className="w-3 h-3 fill-slate-950" />
              Directory
            </span>

            <div className="flex items-center gap-1.5 shrink-0">
              <button
                type="button"
                onClick={handleToggleAudio}
                className="p-1.5 bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 text-slate-600 dark:text-slate-300 rounded-lg text-[10px] transition-all cursor-pointer"
                title={isAudioMuted ? 'Unmute playful audio chimes' : 'Mute audio chimes'}
              >
                {isAudioMuted ? <VolumeX className="w-3.5 h-3.5 text-slate-400" /> : <Volume2 className="w-3.5 h-3.5 text-amber-500" />}
              </button>

              {(isSuperAdmin || isLocationAdmin || userProfile?.role === 'super_admin' || userProfile?.role === 'location_admin') && (
                <Link
                  to="/locations/manage"
                  className="p-1.5 bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 text-amber-600 dark:text-amber-400 rounded-lg text-[10px] transition-all cursor-pointer"
                  title="Manage Locations"
                >
                  <Settings className="w-3.5 h-3.5" />
                </Link>
              )}
            </div>
          </div>

          <div className="flex flex-wrap items-baseline justify-between gap-x-2 gap-y-0.5 min-w-0">
            <h1 className="text-[clamp(0.95rem,4.3vw,1.15rem)] font-black text-slate-900 dark:text-white leading-snug">
              Food Truck Hubs
            </h1>
            <span className="text-xs font-extrabold text-emerald-600 dark:text-emerald-400 shrink-0">
              ({locationsWithBookingsCount} Booked)
            </span>
          </div>
        </div>

        {/* ROW 2: SEARCH + GPS + COMPACT FILTER BUTTON (Mobile Stacked / Desktop Inline) */}
        <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
          
          {/* Integrated Live Address & Keyword Search Input */}
          <div ref={searchContainerRef} className="w-full sm:flex-1 min-w-0 relative">
            <form onSubmit={handleSearchSubmit} className="relative w-full">
              <div className="relative flex items-center w-full bg-slate-50 dark:bg-slate-800/90 border border-slate-200 dark:border-slate-700 rounded-xl focus-within:ring-2 focus-within:ring-amber-400/40 focus-within:border-amber-500 transition-all shadow-2xs">
                <div className="pl-2.5 pr-1.5 text-amber-500 pointer-events-none shrink-0">
                  <Search className="w-4 h-4 sm:w-3.5 sm:h-3.5" />
                </div>

                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => {
                    setSearchQuery(e.target.value);
                    if (!showAddressDropdown && e.target.value.length >= 3) {
                      setShowAddressDropdown(true);
                    }
                  }}
                  onFocus={() => {
                    if (addressSuggestions.length > 0) setShowAddressDropdown(true);
                  }}
                  placeholder="Search trucks, tacos, BBQ, zip..."
                  className="w-full min-w-0 bg-transparent text-slate-900 dark:text-white placeholder-slate-400 text-[clamp(11.5px,3.3vw,13px)] sm:text-xs py-2 sm:py-1.5 pr-12 focus:outline-none font-medium"
                />

                <div className="absolute right-1.5 flex items-center gap-0.5">
                  {searchQuery && (
                    <button
                      type="button"
                      onClick={() => {
                        setSearchQuery('');
                        setAddressSuggestions([]);
                        setShowAddressDropdown(false);
                      }}
                      className="p-1 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 rounded-lg hover:bg-slate-200 dark:hover:bg-slate-700 transition-colors cursor-pointer"
                      title="Clear search query"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  )}

                  {/* Web Speech API Voice Search Button */}
                  <button
                    type="button"
                    onClick={handleToggleVoiceSearch}
                    className={`p-1.5 sm:p-1 rounded-lg transition-all flex items-center justify-center cursor-pointer ${
                      isListening
                        ? 'bg-rose-500 text-white animate-pulse ring-2 ring-rose-400 shadow-xs'
                        : 'text-slate-400 hover:text-amber-500 hover:bg-slate-200/80 dark:hover:bg-slate-700'
                    }`}
                    title={
                      isListening
                        ? 'Listening to microphone... Tap to stop'
                        : 'Voice search (Web Speech API) - Speak commands like "Show me taco trucks in Bellevue"'
                    }
                  >
                    {isListening ? (
                      <Mic className="w-3.5 h-3.5 animate-bounce text-white" />
                    ) : (
                      <Mic className="w-3.5 h-3.5" />
                    )}
                  </button>
                </div>
              </div>
            </form>

            {showAddressDropdown && addressSuggestions.length > 0 && (
              <div className="absolute left-0 right-0 top-full mt-1.5 bg-white dark:bg-slate-850 border border-slate-200 dark:border-slate-700 rounded-xl shadow-2xl z-50 p-1.5 space-y-1 animate-in fade-in">
                <div className="px-2.5 py-1 text-[10px] font-black uppercase tracking-wider text-slate-400 flex items-center justify-between">
                  <span>Suggested Addresses & Locations</span>
                  <span className="text-[10px] text-amber-500 font-bold">Live Geocode</span>
                </div>
                {addressSuggestions.map(suggestion => (
                  <button
                    key={suggestion.id || suggestion.displayLabel || suggestion.formatted}
                    type="button"
                    onClick={() => handleSelectSuggestion(suggestion)}
                    className="w-full text-left px-2.5 py-2 rounded-lg text-xs hover:bg-amber-50 dark:hover:bg-amber-950/40 text-slate-800 dark:text-slate-200 transition-colors flex items-center justify-between cursor-pointer group"
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <MapPin className="w-3.5 h-3.5 text-amber-500 shrink-0 group-hover:scale-110 transition-transform" />
                      <span className="font-bold break-words">{suggestion.formatted || suggestion.displayLabel}</span>
                    </div>
                    <span className="text-[9px] text-amber-600 dark:text-amber-400 shrink-0 font-black bg-amber-500/10 px-1.5 py-0.5 rounded-full ml-1">
                      Sort Distance
                    </span>
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* Mobile 2-Column Action Buttons (GPS + Filters) / Desktop Inline */}
          <div className="grid grid-cols-2 sm:flex items-center gap-2 w-full sm:w-auto shrink-0">
            {/* Compact 'Near Me' 1-Tap GPS Search Button */}
            <button
              type="button"
              onClick={handleGetLocation}
              disabled={gpsLoading}
              className={`min-h-[36px] sm:min-h-[30px] px-3 sm:px-2.5 py-1.5 sm:py-1 rounded-xl font-black transition-all flex items-center justify-center gap-1.5 cursor-pointer shadow-2xs active:scale-98 w-full sm:w-auto text-xs ${
                userCoords
                  ? 'bg-emerald-600 hover:bg-emerald-700 text-white'
                  : 'bg-gradient-to-r from-amber-400 via-amber-500 to-orange-500 text-slate-950 hover:brightness-105'
              }`}
              title="Find food trucks nearest to my exact GPS coordinates"
            >
              {gpsLoading ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin text-current shrink-0" />
              ) : userCoords ? (
                <CheckCircle2 className="w-3.5 h-3.5 text-white shrink-0" />
              ) : (
                <LocateFixed className="w-3.5 h-3.5 text-slate-950 shrink-0" />
              )}
              <span className="whitespace-nowrap">{gpsLoading ? 'Scanning...' : userCoords ? 'GPS Active' : '1-Tap GPS'}</span>
            </button>

            {/* COMPACT FILTER BUTTON (Visible on Mobile to open Bottom Drawer) */}
            <button
              type="button"
              onClick={() => setIsMobileFilterDrawerOpen(true)}
              className={`md:hidden min-h-[36px] sm:min-h-[30px] px-3 sm:px-2.5 py-1.5 sm:py-1 rounded-xl font-black text-xs transition-all flex items-center justify-center gap-1.5 cursor-pointer shadow-2xs active:scale-98 w-full sm:w-auto ${
                activeFiltersCount > 0
                  ? 'bg-amber-500 text-slate-950 border border-amber-400 shadow-amber-500/20'
                  : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-slate-700 hover:bg-slate-200'
              }`}
              title="Open all directory filters in a bottom drawer"
            >
              <SlidersHorizontal className="w-3.5 h-3.5 text-current shrink-0" />
              <span className="whitespace-nowrap">Filters</span>
              {activeFiltersCount > 0 && (
                <span className="px-1.5 py-0.5 rounded-full bg-slate-950 text-amber-400 text-[10px] font-black leading-none shrink-0">
                  {activeFiltersCount}
                </span>
              )}
            </button>
          </div>

          {/* Quick Section Jump Navigation Buttons (Desktop only: hidden md:inline-flex) */}
          <div className="hidden md:inline-flex bg-slate-100 dark:bg-slate-800 p-0.5 rounded-xl text-xs shrink-0 border border-slate-200 dark:border-slate-755 flex-wrap">
            {hasAddressEntered && (
              <button
                type="button"
                onClick={() => scrollToSection('section-radar')}
                className={`px-2 py-0.5 rounded-lg font-bold transition-all cursor-pointer flex items-center gap-1 text-[11px] ${
                  activeSection === 'section-radar'
                    ? 'bg-amber-400 text-slate-950 shadow-2xs font-black'
                    : 'text-slate-600 dark:text-slate-300 hover:text-slate-900'
                }`}
              >
                <Compass className="w-3 h-3 text-amber-500" />
                <span>Radar</span>
              </button>
            )}

            <button
              type="button"
              onClick={() => scrollToSection('section-calendar')}
              className={`px-2 py-0.5 rounded-lg font-bold transition-all cursor-pointer flex items-center gap-1 text-[11px] ${
                activeSection === 'section-calendar'
                  ? 'bg-amber-400 text-slate-950 shadow-2xs font-black'
                  : 'text-slate-600 dark:text-slate-300 hover:text-slate-900'
              }`}
            >
              <CalendarDays className="w-3 h-3" />
              <span>1. Calendar</span>
            </button>

            <button
              type="button"
              onClick={() => scrollToSection('section-map')}
              className={`px-2 py-0.5 rounded-lg font-bold transition-all cursor-pointer flex items-center gap-1 text-[11px] ${
                activeSection === 'section-map'
                  ? 'bg-amber-400 text-slate-950 shadow-2xs font-black'
                  : 'text-slate-600 dark:text-slate-300 hover:text-slate-900'
              }`}
            >
              <Layers className="w-3 h-3" />
              <span>2. Map</span>
            </button>

            <button
              type="button"
              onClick={() => scrollToSection('section-cards')}
              className={`px-2 py-0.5 rounded-lg font-bold transition-all cursor-pointer flex items-center gap-1 text-[11px] ${
                activeSection === 'section-cards'
                  ? 'bg-amber-400 text-slate-950 shadow-2xs font-black'
                  : 'text-slate-600 dark:text-slate-300 hover:text-slate-900'
              }`}
            >
              <GridIcon className="w-3 h-3" />
              <span>3. Cards</span>
            </button>

            <button
              type="button"
              onClick={() => scrollToSection('section-ledger')}
              className={`px-2 py-0.5 rounded-lg font-bold transition-all cursor-pointer flex items-center gap-1 text-[11px] ${
                activeSection === 'section-ledger'
                  ? 'bg-amber-400 text-slate-950 shadow-2xs font-black'
                  : 'text-slate-600 dark:text-slate-300 hover:text-slate-900'
              }`}
            >
              <Table className="w-3 h-3" />
              <span>4. Ledger</span>
            </button>

            {/* Global Collapse / Expand All Toggles */}
            <button
              type="button"
              onClick={() => setAllSectionsCollapsed(!areAllSectionsCollapsed)}
              className="ml-auto px-2 py-0.5 bg-slate-100 hover:bg-amber-400 hover:text-slate-950 dark:bg-slate-800 text-slate-700 dark:text-slate-200 font-black rounded-lg text-[10px] transition-all flex items-center gap-1 cursor-pointer border border-slate-200 dark:border-slate-700 shadow-2xs"
              title={areAllSectionsCollapsed ? "Expand all sections" : "Collapse all sections to save vertical space"}
            >
              {areAllSectionsCollapsed ? (
                <>
                  <Maximize2 className="w-2.5 h-2.5 text-amber-500" />
                  <span>Expand All</span>
                </>
              ) : (
                <>
                  <Minimize2 className="w-2.5 h-2.5 text-amber-500" />
                  <span>Collapse All</span>
                </>
              )}
            </button>
          </div>
        </div>

        {/* VOICE SEARCH (WEB SPEECH API) STATUS & FEEDBACK BANNERS */}
        <AnimatePresence>
          {/* 1. Live Listening Wave & Interim Transcript Banner */}
          {isListening && (
            <motion.div
              initial={{ opacity: 0, height: 0, y: -6 }}
              animate={{ opacity: 1, height: 'auto', y: 0 }}
              exit={{ opacity: 0, height: 0, y: -6 }}
              className="overflow-hidden"
            >
              <div className="p-2 sm:p-2.5 rounded-xl bg-gradient-to-r from-rose-500/15 via-amber-500/15 to-rose-500/10 border-2 border-rose-500/50 text-slate-900 dark:text-white flex flex-col sm:flex-row items-start sm:items-center justify-between gap-2 shadow-sm">
                <div className="flex items-center gap-2.5 min-w-0">
                  <div className="relative flex items-center justify-center shrink-0">
                    <span className="animate-ping absolute inline-flex h-4 w-4 rounded-full bg-rose-400 opacity-75" />
                    <span className="relative inline-flex rounded-full h-3 w-3 bg-rose-500" />
                  </div>
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5 flex-wrap">
                      <span className="text-xs font-black text-rose-600 dark:text-rose-400 flex items-center gap-1">
                        <Mic className="w-3.5 h-3.5 animate-bounce" />
                        Listening to Microphone...
                      </span>
                      <span className="text-[10px] text-slate-500 dark:text-slate-400 font-medium">
                        (Web Speech API)
                      </span>
                    </div>
                    <p className="text-xs font-bold text-slate-800 dark:text-slate-200 truncate mt-0.5">
                      {voiceInterimTranscript ? (
                        <span className="text-amber-600 dark:text-amber-400 italic">
                          "{voiceInterimTranscript}"
                        </span>
                      ) : (
                        <span className="text-slate-500 dark:text-slate-400">
                          Try saying: "Show me taco trucks in Bellevue" or "Find burgers near me"
                        </span>
                      )}
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-1.5 self-end sm:self-auto shrink-0">
                  <button
                    type="button"
                    onClick={stopVoiceSearch}
                    className="px-2.5 py-1 bg-rose-600 hover:bg-rose-700 text-white rounded-lg text-xs font-bold transition-all shadow-xs cursor-pointer flex items-center gap-1"
                  >
                    <MicOff className="w-3 h-3" />
                    <span>Done Speaking</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setIsVoiceHelpModalOpen(true)}
                    className="px-2 py-1 bg-white/80 dark:bg-slate-800 text-slate-700 dark:text-slate-300 hover:text-amber-500 rounded-lg text-xs font-bold transition-all border border-slate-200 dark:border-slate-700 cursor-pointer"
                  >
                    Examples
                  </button>
                  <button
                    type="button"
                    onClick={stopVoiceSearch}
                    className="p-1 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 rounded-lg cursor-pointer"
                    title="Cancel voice search"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            </motion.div>
          )}

          {/* 2. Voice Command Parsed & Applied Confirmation Banner */}
          {voiceFeedbackMessage && !isListening && (
            <motion.div
              initial={{ opacity: 0, height: 0, y: -4 }}
              animate={{ opacity: 1, height: 'auto', y: 0 }}
              exit={{ opacity: 0, height: 0, y: -4 }}
              className="overflow-hidden"
            >
              <div className={`p-2 rounded-xl text-xs flex items-center justify-between gap-2 border shadow-xs ${
                voiceFeedbackMessage.type === 'error'
                  ? 'bg-rose-50 dark:bg-rose-950/50 border-rose-300 dark:border-rose-800 text-rose-800 dark:text-rose-200'
                  : 'bg-emerald-50 dark:bg-emerald-950/40 border-emerald-300 dark:border-emerald-700 text-emerald-900 dark:text-emerald-200'
              }`}>
                <div className="flex items-center gap-2 min-w-0">
                  <div className="p-1 rounded-lg bg-emerald-500/20 text-emerald-600 dark:text-emerald-400 shrink-0">
                    <Mic className="w-3.5 h-3.5" />
                  </div>
                  <div className="min-w-0">
                    <p className="font-bold truncate text-[11px] sm:text-xs">
                      {voiceFeedbackMessage.text}
                    </p>
                    {voiceFeedbackMessage.details && (
                      <p className="text-[10px] text-emerald-700 dark:text-emerald-300 font-semibold truncate">
                        {voiceFeedbackMessage.details}
                      </p>
                    )}
                  </div>
                </div>

                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    onClick={() => setIsVoiceHelpModalOpen(true)}
                    className="text-[10px] font-bold underline text-emerald-800 dark:text-emerald-300 cursor-pointer"
                  >
                    Try More
                  </button>
                  <button
                    type="button"
                    onClick={() => setVoiceFeedbackMessage(null)}
                    className="p-1 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 rounded-lg cursor-pointer"
                    title="Dismiss voice summary"
                  >
                    <X className="w-3 h-3" />
                  </button>
                </div>
              </div>
            </motion.div>
          )}

          {/* 3. Speech Recognition Error Alert Banner */}
          {speechError && (
            <motion.div
              initial={{ opacity: 0, height: 0 }}
              animate={{ opacity: 1, height: 'auto' }}
              exit={{ opacity: 0, height: 0 }}
              className="overflow-hidden"
            >
              <div className="p-2.5 rounded-xl bg-amber-50 dark:bg-amber-950/40 border border-amber-300 dark:border-amber-700 text-xs text-amber-900 dark:text-amber-200 flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 min-w-0">
                  <Info className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0" />
                  <span className="truncate text-[11px] font-medium">{speechError}</span>
                </div>
                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    onClick={() => setIsVoiceHelpModalOpen(true)}
                    className="text-[11px] font-bold text-amber-700 dark:text-amber-300 underline cursor-pointer"
                  >
                    Voice Guide
                  </button>
                  <button
                    type="button"
                    onClick={clearSpeechError}
                    className="p-1 text-amber-600 hover:text-amber-800 rounded-lg cursor-pointer"
                  >
                    <X className="w-3 h-3" />
                  </button>
                </div>
              </div>
            </motion.div>
          )}
        </AnimatePresence>
        <div className="hidden md:flex flex-wrap items-center justify-between gap-1.5 pt-1 border-t border-slate-100 dark:border-slate-800 text-xs">
          
          <div className="flex items-center gap-1 flex-wrap">
            <button
              type="button"
              onClick={() => setShowAllLocations(prev => !prev)}
              className={`px-2 py-0.5 font-bold rounded-lg transition-all cursor-pointer flex items-center gap-1 border text-[10px] ${
                showAllLocations
                  ? 'bg-amber-400 border-amber-500 text-slate-950 font-black shadow-2xs'
                  : 'bg-white dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-400'
              }`}
            >
              <div className={`w-2.5 h-2.5 rounded-xs border flex items-center justify-center transition-colors ${
                showAllLocations ? 'bg-slate-950 border-slate-950 text-white' : 'border-slate-300 dark:border-slate-600'
              }`}>
                {showAllLocations && <Check className="w-2 h-2 stroke-[3]" />}
              </div>
              <span>All ({rawLocations.filter(l => !l.isArchived).length})</span>
            </button>

            <button
              type="button"
              onClick={() => setBookedOnlyFilter(prev => !prev)}
              className={`px-2 py-0.5 font-bold rounded-lg transition-all cursor-pointer flex items-center gap-1 border text-[10px] ${
                bookedOnlyFilter
                  ? 'bg-emerald-600 border-emerald-700 text-white shadow-2xs font-black'
                  : 'bg-white dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-400'
              }`}
            >
              <TruckIcon className="w-2.5 h-2.5" />
              <span>Booked ({locationsWithBookingsCount})</span>
            </button>

            <button
              type="button"
              onClick={() => setFavoritesOnlyFilter(prev => !prev)}
              className={`px-2 py-0.5 font-bold rounded-lg transition-all cursor-pointer flex items-center gap-1 border text-[10px] ${
                favoritesOnlyFilter
                  ? 'bg-rose-500 border-rose-600 text-white shadow-2xs font-black'
                  : 'bg-white dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-400'
              }`}
            >
              <Heart className={`w-2.5 h-2.5 ${favoritesOnlyFilter ? 'fill-white' : ''}`} />
              <span>Favs ({locationsWithFavoritesCount})</span>
            </button>

            {/* City Dropdown */}
            <div className="relative" ref={cityDropdownRef}>
              <button
                type="button"
                onClick={() => setIsCityDropdownOpen(!isCityDropdownOpen)}
                className="px-2 py-0.5 bg-slate-50 dark:bg-slate-800 text-slate-800 dark:text-slate-200 border border-slate-200 dark:border-slate-700 rounded-lg text-[10px] font-bold transition-all flex items-center gap-1 cursor-pointer"
              >
                <Building2 className="w-2.5 h-2.5 text-amber-500 shrink-0" />
                <span className="truncate max-w-[80px] sm:max-w-none">
                  {selectedCities.length === 0
                    ? 'All Cities'
                    : selectedCities.length === 1
                    ? selectedCities[0]
                    : `${selectedCities.length} Cities`}
                </span>
                <ChevronDown className="w-2.5 h-2.5 text-slate-400" />
              </button>

              {isCityDropdownOpen && (
                <div className="absolute left-0 top-full mt-1.5 w-64 bg-white dark:bg-slate-850 border border-slate-200 dark:border-slate-700 rounded-xl shadow-2xl z-50 p-2.5 space-y-1.5 animate-in fade-in">
                  <div className="flex items-center justify-between pb-1.5 border-b border-slate-100 dark:border-slate-750">
                    <span className="text-[10px] font-black uppercase tracking-wider text-slate-400">
                      Filter by City ({availableCities.length})
                    </span>
                    {selectedCities.length > 0 && (
                      <button
                        type="button"
                        onClick={() => setSelectedCities([])}
                        className="text-[10px] text-amber-600 dark:text-amber-400 font-bold hover:underline cursor-pointer"
                      >
                        Reset
                      </button>
                    )}
                  </div>

                  <div className="relative">
                    <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 w-3 h-3 text-slate-400" />
                    <input
                      type="text"
                      value={citySearchTerm}
                      onChange={(e) => setCitySearchTerm(e.target.value)}
                      placeholder="Search city..."
                      className="w-full bg-slate-50 dark:bg-slate-800 text-xs pl-7 pr-2 py-1 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white"
                    />
                  </div>

                  <div className="max-h-40 overflow-y-auto space-y-0.5 pr-1">
                    {filteredAvailableCities.map(city => {
                      const isChecked = selectedCities.includes(city.name);
                      return (
                        <button
                          key={city.name}
                          type="button"
                          onClick={() => toggleCity(city.name)}
                          className={`w-full px-2 py-1 rounded-lg text-xs flex items-center justify-between transition-colors cursor-pointer ${
                            isChecked 
                              ? 'bg-amber-50 dark:bg-amber-950/50 text-amber-950 dark:text-amber-200 font-bold' 
                              : 'hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-300'
                          }`}
                        >
                          <div className="flex items-center gap-2">
                            <div className={`w-3 h-3 rounded-md border flex items-center justify-center ${
                              isChecked ? 'bg-amber-500 border-amber-500 text-slate-950' : 'border-slate-300 dark:border-slate-600'
                            }`}>
                              {isChecked && <Check className="w-2.5 h-2.5 stroke-[3]" />}
                            </div>
                            <span>{city.name}</span>
                          </div>
                          <span className="text-[10px] text-slate-400 font-bold bg-slate-100 dark:bg-slate-800 px-1.5 py-0.2 rounded-full">
                            {city.count}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>

            {/* Date Range Dropdown Filter */}
            <div className="relative" ref={dateDropdownRef}>
              <button
                type="button"
                onClick={() => setIsDateDropdownOpen(!isDateDropdownOpen)}
                className="px-2 py-0.5 bg-amber-500/15 dark:bg-amber-500/25 text-amber-950 dark:text-amber-200 border border-amber-500/40 rounded-lg text-[10px] font-black transition-all flex items-center gap-1 cursor-pointer shadow-2xs hover:bg-amber-500/25"
                title="Filter food truck schedule dates"
              >
                <Calendar className="w-2.5 h-2.5 text-amber-500 shrink-0" />
                <span>{dateRangeBounds.label}</span>
                <ChevronDown className="w-2.5 h-2.5 text-amber-600 dark:text-amber-400" />
              </button>

              {isDateDropdownOpen && (
                <div className="absolute left-0 top-full mt-1.5 w-64 bg-white dark:bg-slate-850 border border-slate-200 dark:border-slate-700 rounded-xl shadow-2xl z-50 p-2.5 space-y-2 animate-in fade-in">
                  <div className="flex items-center justify-between pb-1.5 border-b border-slate-100 dark:border-slate-750">
                    <span className="text-[10px] font-black uppercase tracking-wider text-slate-400">
                      Schedule Date Range
                    </span>
                    <span className="text-[9px] bg-amber-500/10 text-amber-600 dark:text-amber-400 font-extrabold px-1.5 py-0.2 rounded-full">
                      Default: All Upcoming
                    </span>
                  </div>

                  <div className="grid grid-cols-2 gap-1 text-[10px] font-bold">
                    <button
                      type="button"
                      onClick={() => { setDatePreset('today_tomorrow'); setIsDateDropdownOpen(false); }}
                      className={`px-2 py-1 rounded-lg text-left transition-colors cursor-pointer border ${
                        datePreset === 'today_tomorrow'
                          ? 'bg-amber-500 text-slate-950 border-amber-600 font-black shadow-2xs'
                          : 'hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-700'
                      }`}
                    >
                      Today & Tomorrow
                    </button>

                    <button
                      type="button"
                      onClick={() => { setDatePreset('today'); setIsDateDropdownOpen(false); }}
                      className={`px-2 py-1 rounded-lg text-left transition-colors cursor-pointer border ${
                        datePreset === 'today'
                          ? 'bg-amber-500 text-slate-950 border-amber-600 font-black shadow-2xs'
                          : 'hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-700'
                      }`}
                    >
                      Today Only
                    </button>

                    <button
                      type="button"
                      onClick={() => { setDatePreset('tomorrow'); setIsDateDropdownOpen(false); }}
                      className={`px-2 py-1 rounded-lg text-left transition-colors cursor-pointer border ${
                        datePreset === 'tomorrow'
                          ? 'bg-amber-500 text-slate-950 border-amber-600 font-black shadow-2xs'
                          : 'hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-700'
                      }`}
                    >
                      Tomorrow Only
                    </button>

                    <button
                      type="button"
                      onClick={() => { setDatePreset('this_week'); setIsDateDropdownOpen(false); }}
                      className={`px-2 py-1 rounded-lg text-left transition-colors cursor-pointer border ${
                        datePreset === 'this_week'
                          ? 'bg-amber-500 text-slate-950 border-amber-600 font-black shadow-2xs'
                          : 'hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-700'
                      }`}
                    >
                      This Week
                    </button>

                    <button
                      type="button"
                      onClick={() => { setDatePreset('next_week'); setIsDateDropdownOpen(false); }}
                      className={`px-2 py-1 rounded-lg text-left transition-colors cursor-pointer border ${
                        datePreset === 'next_week'
                          ? 'bg-amber-500 text-slate-950 border-amber-600 font-black shadow-2xs'
                          : 'hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-700'
                      }`}
                    >
                      Next Week
                    </button>

                    <button
                      type="button"
                      onClick={() => { setDatePreset('this_month'); setIsDateDropdownOpen(false); }}
                      className={`px-2 py-1 rounded-lg text-left transition-colors cursor-pointer border ${
                        datePreset === 'this_month'
                          ? 'bg-amber-500 text-slate-950 border-amber-600 font-black shadow-2xs'
                          : 'hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-700'
                      }`}
                    >
                      This Month
                    </button>

                    <button
                      type="button"
                      onClick={() => { setDatePreset('custom'); }}
                      className={`col-span-2 px-2 py-1 rounded-lg text-left transition-colors cursor-pointer border ${
                        datePreset === 'custom'
                          ? 'bg-amber-500 text-slate-950 border-amber-600 font-black shadow-2xs'
                          : 'hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-700'
                      }`}
                    >
                      Custom Range...
                    </button>

                    <button
                      type="button"
                      onClick={() => { setDatePreset('all'); setIsDateDropdownOpen(false); }}
                      className={`col-span-2 px-2 py-1 rounded-lg text-left transition-colors cursor-pointer border ${
                        datePreset === 'all'
                          ? 'bg-amber-500 text-slate-950 border-amber-600 font-black shadow-2xs'
                          : 'hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-700'
                      }`}
                    >
                      All Upcoming
                    </button>
                  </div>

                  {datePreset === 'custom' && (
                    <div className="pt-2 border-t border-slate-100 dark:border-slate-750 space-y-1.5">
                      <div className="text-[9px] font-bold text-slate-400">Custom Date Range Pickers:</div>
                      <div className="flex items-center gap-1.5">
                        <input
                          type="date"
                          value={customStartDate}
                          onChange={(e) => setCustomStartDate(e.target.value)}
                          className="w-full bg-slate-50 dark:bg-slate-800 text-[10px] p-1 rounded border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white"
                        />
                        <span className="text-slate-400 text-[10px]">to</span>
                        <input
                          type="date"
                          value={customEndDate}
                          onChange={(e) => setCustomEndDate(e.target.value)}
                          className="w-full bg-slate-50 dark:bg-slate-800 text-[10px] p-1 rounded border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white"
                        />
                      </div>
                    </div>
                  )}
                </div>
              )}
            </div>
          </div>

          {/* Craving Mood Chips & Surprise Button */}
          <div className="flex items-center gap-1 overflow-x-auto no-scrollbar shrink-0">
            <span className="text-[9px] font-black uppercase text-slate-400 tracking-wider shrink-0 flex items-center gap-0.5">
              <Utensils className="w-2.5 h-2.5 text-amber-500" />
              Mood:
            </span>
            {cravingPresets.map(c => (
              <button
                key={c.id}
                type="button"
                onClick={() => setSelectedCraving(c.id)}
                className={`px-1.5 py-0.5 rounded-md text-[10px] font-bold transition-all shrink-0 cursor-pointer flex items-center gap-0.5 border ${
                  selectedCraving === c.id
                    ? 'bg-amber-500 text-slate-950 border-amber-600 font-black shadow-2xs'
                    : 'bg-slate-50 dark:bg-slate-800/80 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:bg-slate-100'
                }`}
              >
                <span>{c.icon}</span>
                <span>{c.label}</span>
              </button>
            ))}

            <button
              type="button"
              onClick={() => setIsCravingEditorOpen(true)}
              className="p-0.5 bg-slate-100 dark:bg-slate-800 hover:bg-amber-500 hover:text-slate-950 text-slate-500 rounded transition-all shrink-0 cursor-pointer border border-slate-200 dark:border-slate-700"
              title="Edit Craving Mood Presets"
            >
              <Edit3 className="w-2.5 h-2.5" />
            </button>

            <button
              type="button"
              onClick={handleSurpriseSpin}
              disabled={isSpinning}
              className="px-1.5 py-0.5 bg-gradient-to-r from-purple-600 to-indigo-600 hover:from-purple-500 hover:to-indigo-500 text-white rounded text-[10px] font-black transition-all shadow-2xs flex items-center gap-0.5 cursor-pointer shrink-0 ml-0.5"
              title="Pick a random surprise food craving!"
            >
              <Dices className={`w-3 h-3 ${isSpinning ? 'animate-spin' : ''}`} />
              <span>Surprise!</span>
            </button>
          </div>
        </div>

        {/* ROW 3 (Mobile only: active filter summary chips if any active) */}
        {activeFiltersCount > 0 && (
          <div className="flex md:hidden flex-wrap items-center gap-1.5 pt-1.5 border-t border-slate-100 dark:border-slate-800 text-[11px]">
            <span className="text-slate-400 font-bold shrink-0">Active:</span>
            {selectedCities.map(city => (
              <button
                key={city}
                type="button"
                onClick={() => toggleCity(city)}
                className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-amber-100 dark:bg-amber-950/60 text-amber-900 dark:text-amber-200 font-bold shrink-0 border border-amber-300 dark:border-amber-700"
              >
                <span>{city}</span>
                <X className="w-2.5 h-2.5" />
              </button>
            ))}
            {bookedOnlyFilter && (
              <button
                type="button"
                onClick={() => setBookedOnlyFilter(false)}
                className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-emerald-100 dark:bg-emerald-950/60 text-emerald-900 dark:text-emerald-200 font-bold shrink-0 border border-emerald-300 dark:border-emerald-700"
              >
                <span>Booked</span>
                <X className="w-2.5 h-2.5" />
              </button>
            )}
            {favoritesOnlyFilter && (
              <button
                type="button"
                onClick={() => setFavoritesOnlyFilter(false)}
                className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-rose-100 dark:bg-rose-950/60 text-rose-900 dark:text-rose-200 font-bold shrink-0 border border-rose-300 dark:border-rose-700"
              >
                <span>Favorites</span>
                <X className="w-2.5 h-2.5" />
              </button>
            )}
            {selectedCraving !== 'All' && (
              <button
                type="button"
                onClick={() => setSelectedCraving('All')}
                className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-amber-100 dark:bg-amber-950/60 text-amber-900 dark:text-amber-200 font-bold shrink-0 border border-amber-300 dark:border-amber-700"
              >
                <span>{selectedCraving}</span>
                <X className="w-2.5 h-2.5" />
              </button>
            )}
            {sortByProximity && (
              <button
                type="button"
                onClick={() => setSortByProximity(false)}
                className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-amber-100 dark:bg-amber-950/60 text-amber-900 dark:text-amber-200 font-bold shrink-0 border border-amber-300 dark:border-amber-700"
              >
                <LocateFixed className="w-2.5 h-2.5 text-amber-600" />
                <span>GPS Distance</span>
                <X className="w-2.5 h-2.5" />
              </button>
            )}
            {datePreset !== 'all' && (
              <button
                type="button"
                onClick={() => setDatePreset('all')}
                className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-blue-100 dark:bg-blue-950/60 text-blue-900 dark:text-blue-200 font-bold shrink-0 border border-blue-300 dark:border-blue-700"
              >
                <span>{dateRangeBounds.label}</span>
                <X className="w-2.5 h-2.5" />
              </button>
            )}
            <button
              type="button"
              onClick={() => {
                setSelectedCities([]);
                setBookedOnlyFilter(false);
                setFavoritesOnlyFilter(false);
                setSelectedCraving('All');
                setDatePreset('all');
                setShowAllLocations(true);
                setSortByProximity(false);
              }}
              className="text-amber-600 dark:text-amber-400 font-black hover:underline shrink-0 ml-1 cursor-pointer"
            >
              Reset
            </button>
          </div>
        )}
      </section>

      {/* =========================================================================
          5. ALL OPTIONS RENDERED ON ONE SINGLE PAGE
         ========================================================================= */}

      {/* -------------------------------------------------------------------------
          UPCOMING EVENTS & DISTANCE RADAR (#section-radar)
          Only displayed when an address or GPS location is entered
         ------------------------------------------------------------------------- */}
      {hasAddressEntered && (
        <section id="section-radar" className="scroll-mt-24 space-y-4">
          <UpcomingEventsDistanceRadar
            schedules={schedules}
            locations={locationsMap}
            trucks={trucksMap}
            userCoords={userCoords}
            baseAddressLabel={geocodedTarget?.label || searchQuery}
            onShowOnMap={(scheduleId, location) => {
              setSelectedScheduleId(scheduleId);
              if (typeof location.latitude === 'number' && typeof location.longitude === 'number') {
                setGeocodedTarget({
                  lat: location.latitude,
                  lng: location.longitude,
                  label: location.name
                });
              }
              scrollToSection('section-map');
            }}
            onSelectShift={(schedule, truck, location) => {
              setSelectedShiftForModal({ schedule, truck, location });
            }}
          />
        </section>
      )}

      {/* -------------------------------------------------------------------------
          SPOT 1 & 2: SIDE-BY-SIDE SCHEDULE CALENDAR & COMPACT MAP
         ------------------------------------------------------------------------- */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
        {/* SPOT 1: MONTHLY SCHEDULE CALENDAR (#section-calendar) */}
        <section id="section-calendar" className="lg:col-span-7 scroll-mt-24 flex flex-col h-full">
          <MonthlyScheduleCalendar
            schedules={allUpcomingSchedules}
            locations={locationsMap}
            trucks={trucksMap}
            selectedDateStr={selectedDateForRoster}
            onSelectLocation={(loc) => setSelectedLocationForModal(loc)}
            onSelectShift={(schedule, truck, location) => setSelectedShiftForModal({ schedule, truck, location })}
            onDateSelect={(dateStr) => handleCalendarDateSelect(dateStr)}
            isCollapsed={collapsedSections.calendar}
            onToggleCollapse={() => toggleSectionCollapse('calendar')}
            onOpenPrintCalendar={(loc) => handleOpenPrintCalendar(loc)}
          />
        </section>

        {/* SPOT 2: INTERACTIVE FOOD TRUCK MAP (#section-map) */}
        <section id="section-map" className="lg:col-span-5 scroll-mt-24 flex flex-col h-full min-h-[500px]">
          <AnimatePresence>
            {!collapsedSections.map && (
              <motion.div
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: 8 }}
                transition={{ duration: 0.2 }}
                className="bg-white dark:bg-slate-900 rounded-3xl border border-slate-200 dark:border-slate-800 shadow-sm overflow-hidden flex flex-col h-full flex-1 transition-colors"
              >
                {/* Map Canvas Container */}
                <div className="flex-1 w-full min-h-[420px] lg:min-h-[460px] relative">
                  <FoodTruckMap
                    schedules={mapSchedules}
                    locations={mapLocations}
                    trucks={trucksMap}
                    selectedScheduleId={selectedScheduleId}
                    onSelectSchedule={(id) => setSelectedScheduleId(id)}
                    onSelectShift={(schedule, truck, location) => setSelectedShiftForModal({ schedule, truck, location })}
                    onSelectLocation={(loc) => setSelectedLocationForModal(loc)}
                    targetCenter={geocodedTarget}
                    selectedCity={selectedMapCity}
                    height="100%"
                  />
                </div>

                {/* Map Box Footer: Quick City Selector Feature */}
                <div className="p-3.5 bg-slate-900 text-white border-t border-slate-800 shrink-0">
                  <div className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-0.5">
                    <span className="text-[10px] font-black uppercase text-amber-400 tracking-wider shrink-0 flex items-center gap-1 mr-0.5">
                      <Compass className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                      Quick City:
                    </span>

                    <button
                      type="button"
                      onClick={() => setSelectedMapCity('ALL')}
                      className={`px-2.5 py-1 rounded-lg text-xs font-bold transition-all shrink-0 cursor-pointer border ${
                        selectedMapCity === 'ALL'
                          ? 'bg-amber-500 text-slate-950 border-amber-600 font-black shadow-2xs'
                          : 'bg-slate-800 text-slate-300 border-slate-700 hover:bg-slate-700'
                      }`}
                    >
                      All Cities ({availableCities.reduce((acc, c) => acc + c.count, 0)})
                    </button>

                    {availableCities.map(({ name: city, count }) => (
                      <button
                        key={city}
                        type="button"
                        onClick={() => {
                          setSelectedMapCity(city);
                          const coords = cityCenterCoordinates[city];
                          if (coords) {
                            setGeocodedTarget({ lat: coords.lat, lng: coords.lng, label: city });
                          }
                        }}
                        className={`px-2.5 py-1 rounded-lg text-xs font-bold transition-all shrink-0 cursor-pointer flex items-center gap-1 border ${
                          selectedMapCity === city
                            ? 'bg-amber-500 text-slate-950 border-amber-600 font-black shadow-2xs'
                            : 'bg-slate-800 text-slate-300 border-slate-700 hover:bg-slate-700'
                        }`}
                      >
                        <span>📍 {city}</span>
                        <span className={`text-[10px] px-1.5 py-0.2 rounded-full font-extrabold ${
                          selectedMapCity === city ? 'bg-slate-950/20 text-slate-950' : 'bg-slate-700 text-slate-400'
                        }`}>
                          {count}
                        </span>
                      </button>
                    ))}
                  </div>
                </div>
              </motion.div>
            )}
          </AnimatePresence>
        </section>
      </div>

      {/* Smart City Filter Chip Bar with Geo-Location Auto Detection (Moved Below Calendar & Map) */}
      <SmartCityFilterBar
        locations={rawLocations}
        schedules={rawSchedules}
        selectedCity={selectedCities.length === 1 ? selectedCities[0] : (selectedMapCity !== 'ALL' ? selectedMapCity : 'ALL')}
        onSelectCity={(city: string) => {
          if (city === 'ALL') {
            setSelectedCities([]);
            setSelectedMapCity('ALL');
          } else {
            setSelectedCities([city]);
            setSelectedMapCity(city);
          }
        }}
        onUserCoordsChange={(coords: { lat: number; lng: number; addressLabel?: string } | null) => {
          if (coords) {
            setUserCoords(prev => {
              if (prev && prev.lat === coords.lat && prev.lng === coords.lng) return prev;
              return { lat: coords.lat, lng: coords.lng };
            });
            setGeocodedTarget(prev => {
              if (prev && prev.lat === coords.lat && prev.lng === coords.lng) return prev;
              return { lat: coords.lat, lng: coords.lng, label: coords.addressLabel || 'Smart Base Location' };
            });
          }
        }}
      />

      {/* -------------------------------------------------------------------------
          STANDALONE DAILY ROSTER SECTION (BELOW CALENDAR & MAP)
         ------------------------------------------------------------------------- */}
      <section id="section-roster" className="scroll-mt-24">
        <DailyRosterBox
          selectedDateStr={selectedDateForRoster}
          schedules={allUpcomingSchedules}
          locations={locationsMap}
          trucks={trucksMap}
          onSelectShift={(schedule, truck, location) => setSelectedShiftForModal({ schedule, truck, location })}
          onSelectLocation={(loc) => setSelectedLocationForModal(loc)}
          onResetToday={() => {
            const todayStr = new Date().toISOString().split('T')[0];
            handleCalendarDateSelect(todayStr);
          }}
        />
      </section>

      {/* -------------------------------------------------------------------------
          SPOT 3: VISUAL CARDS FEED (#section-cards)
         ------------------------------------------------------------------------- */}
      <section id="section-cards" className="scroll-mt-24 space-y-4">
        <div className="flex flex-wrap items-center justify-between border-b border-slate-200 dark:border-slate-800 pb-3 gap-2">
          <div className="flex items-center gap-2">
            <div className="p-2 bg-amber-500 text-slate-950 rounded-xl font-bold">
              <GridIcon className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-xl font-black text-slate-900 dark:text-white flex items-center gap-2 flex-wrap">
                <span>3. Food Truck Location Cards</span>
                <span className="text-xs text-amber-600 dark:text-amber-400 font-extrabold bg-amber-500/10 px-2.5 py-0.5 rounded-full">
                  {processedLocations.length} Spots
                </span>
                {collapsedSections.cards && (
                  <span className="text-xs text-amber-600 dark:text-amber-400 font-extrabold bg-amber-500/10 px-2 py-0.5 rounded-full border border-amber-500/20">
                    Collapsed
                  </span>
                )}
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Interactive location cards with real-time shifts, favorite truck highlights, and address directions.
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => toggleSectionCollapse('cards')}
              className={`px-3 py-1.5 rounded-xl font-black text-xs transition-all flex items-center gap-1.5 cursor-pointer border shadow-2xs ${
                collapsedSections.cards
                  ? 'bg-amber-500 hover:bg-amber-400 text-slate-950 border-amber-600'
                  : 'bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 border-slate-300 dark:border-slate-700'
              }`}
              title={collapsedSections.cards ? 'Expand location cards feed' : 'Collapse location cards section'}
            >
              {collapsedSections.cards ? (
                <>
                  <ChevronDown className="w-4 h-4 text-slate-950" />
                  <span>Expand Cards ({processedLocations.length})</span>
                </>
              ) : (
                <>
                  <ChevronUp className="w-4 h-4 text-amber-500" />
                  <span>Collapse</span>
                </>
              )}
            </button>

            <button
              type="button"
              onClick={() => scrollToSection('section-ledger')}
              className="text-xs font-bold text-amber-600 dark:text-amber-400 hover:underline flex items-center gap-1 cursor-pointer"
            >
              <span>Next: Spot Ledger</span>
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>
        </div>

        <AnimatePresence>
          {!collapsedSections.cards && (
            <motion.div
              initial={{ opacity: 0, height: 0 }}
              animate={{ opacity: 1, height: 'auto' }}
              exit={{ opacity: 0, height: 0 }}
              transition={{ duration: 0.2 }}
              className="space-y-4"
            >
              <AnimatePresence mode="wait">
                {processedLocations.length === 0 ? (
                  <motion.div 
                    key="empty-state"
                    initial={{ opacity: 0, y: 12 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -12 }}
                    transition={{ duration: 0.2 }}
                    className="bg-white dark:bg-slate-900 rounded-3xl border border-slate-200 dark:border-slate-800 p-12 text-center space-y-3 shadow-xs"
                  >
                    <MapPin className="w-12 h-12 text-slate-300 dark:text-slate-600 mx-auto animate-bounce" />
                    <h3 className="text-lg font-black text-slate-900 dark:text-white">
                      No food truck hubs match your active filters
                    </h3>
                    <p className="text-xs text-slate-500 dark:text-slate-400 max-w-sm mx-auto">
                      Try clearing your search query, selecting a different craving mood, or expanding your distance radius.
                    </p>
                    <button
                      onClick={() => {
                        setSelectedCities([]);
                        setSelectedCraving('All');
                        setSearchQuery('');
                        setFavoritesOnlyFilter(false);
                        setFilterStatus('active_only');
                        setMaxDistanceMiles(null);
                      }}
                      className="mt-2 px-4 py-2 bg-amber-500 text-slate-950 font-black rounded-xl text-xs hover:bg-amber-400 cursor-pointer shadow-xs"
                    >
                      Reset All Filters
                    </button>
                  </motion.div>
                ) : (
                  <motion.div
                    key="cards-grid"
                    initial={{ opacity: 0 }}
                    animate={{ opacity: 1 }}
                    className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6"
                  >
                    <AnimatePresence mode="popLayout">
                      {processedLocations.slice(0, visibleCardsCount).map(loc => (
                        <motion.div
                          key={loc.id}
                          layout="position"
                          initial={{ opacity: 0, y: 12 }}
                          animate={{ opacity: 1, y: 0 }}
                          exit={{ opacity: 0, scale: 0.95 }}
                          className="h-full flex flex-col"
                        >
                          <LocationFoodTruckCard
                            location={loc}
                            schedules={schedules}
                            trucks={trucksMap}
                            distanceMiles={loc.distanceMiles}
                            onOpenDetailsModal={(l) => setSelectedLocationForModal(l)}
                            onSelectShift={(schedule, truck, location) => setSelectedShiftForModal({ schedule, truck, location })}
                            isFavorite={schedules.some(s => s.locationId === loc.id && isFavorite(s.truckId))}
                            onToggleFavorite={(truckId) => toggleFavorite(truckId)}
                            onSelectMapLocation={(l) => {
                              scrollToSection('section-map');
                              if (typeof l.latitude === 'number' && typeof l.longitude === 'number') {
                                setGeocodedTarget({ lat: l.latitude, lng: l.longitude, label: l.name });
                              }
                            }}
                            onOpenPrintCalendar={(l) => handleOpenPrintCalendar(l)}
                          />
                        </motion.div>
                      ))}
                    </AnimatePresence>
                  </motion.div>
                )}
              </AnimatePresence>

              {processedLocations.length > visibleCardsCount && (
                <div className="text-center pt-2 pb-4">
                  <button
                    type="button"
                    onClick={() => setVisibleCardsCount(prev => prev + 12)}
                    className="px-6 py-2.5 bg-amber-500 hover:bg-amber-400 text-slate-950 font-black text-xs rounded-2xl shadow-md transition-all cursor-pointer inline-flex items-center gap-2 hover:scale-[1.02] active:scale-98"
                  >
                    <span>Show More Food Truck Spots ({processedLocations.length - visibleCardsCount} remaining)</span>
                    <ChevronDown className="w-4 h-4" />
                  </button>
                </div>
              )}
            </motion.div>
          )}
        </AnimatePresence>
      </section>

      {/* -------------------------------------------------------------------------
          SPOT 4: BOOKED SHIFTS TABLE LEDGER (#section-ledger) - AT BOTTOM
         ------------------------------------------------------------------------- */}
      {(!isLedgerHidden || isSuperAdmin || isLocationAdmin || userProfile?.role === 'super_admin' || userProfile?.role === 'location_admin') && (
        <section id="section-ledger" className="scroll-mt-24 space-y-4 pb-12">
          <div className="flex flex-wrap items-center justify-between border-b border-slate-200 dark:border-slate-800 pb-3 gap-2">
            <div className="flex items-center gap-2">
              <div className="p-2 bg-amber-500 text-slate-950 rounded-xl font-bold">
                <Table className="w-5 h-5" />
              </div>
              <div>
                <h2 className="text-xl font-black text-slate-900 dark:text-white flex items-center gap-2 flex-wrap">
                  <span>4. Booked Shifts & Spot Ledger</span>
                  {isLedgerHidden && (
                    <span className="text-xs bg-rose-500/20 text-rose-600 dark:text-rose-400 font-extrabold px-2.5 py-0.5 rounded-full border border-rose-500/30 flex items-center gap-1">
                      <EyeOff className="w-3 h-3" />
                      Hidden from Public View
                    </span>
                  )}
                  {collapsedSections.ledger && (
                    <span className="text-xs text-amber-600 dark:text-amber-400 font-extrabold bg-amber-500/10 px-2 py-0.5 rounded-full border border-amber-500/20">
                      Collapsed
                    </span>
                  )}
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Redesigned shift ledger featuring responsive shift cards & compact stacked rows — 100% visible on any screen!
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => toggleSectionCollapse('ledger')}
                className={`px-3 py-1.5 rounded-xl font-black text-xs transition-all flex items-center gap-1.5 cursor-pointer border shadow-2xs ${
                  collapsedSections.ledger
                    ? 'bg-amber-500 hover:bg-amber-400 text-slate-950 border-amber-600'
                    : 'bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 border-slate-300 dark:border-slate-700'
                }`}
                title={collapsedSections.ledger ? 'Expand shift ledger' : 'Collapse ledger section'}
              >
                {collapsedSections.ledger ? (
                  <>
                    <ChevronDown className="w-4 h-4 text-slate-950" />
                    <span>Expand Ledger</span>
                  </>
                ) : (
                  <>
                    <ChevronUp className="w-4 h-4 text-amber-500" />
                    <span>Collapse</span>
                  </>
                )}
              </button>

              {(isSuperAdmin || isLocationAdmin || userProfile?.role === 'super_admin' || userProfile?.role === 'location_admin') && (
                <button
                  type="button"
                  onClick={toggleHideLedger}
                  className={`px-3 py-1.5 text-xs font-bold rounded-xl transition-all flex items-center gap-1.5 cursor-pointer border shadow-2xs ${
                    isLedgerHidden
                      ? 'bg-rose-500 hover:bg-rose-600 text-white border-rose-600'
                      : 'bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 border-slate-300 dark:border-slate-700'
                  }`}
                  title={isLedgerHidden ? 'Unhide Booked Shifts Ledger for all users' : 'Hide Booked Shifts Ledger from public view'}
                >
                  {isLedgerHidden ? (
                    <>
                      <Eye className="w-3.5 h-3.5" />
                      <span>Unhide Ledger</span>
                    </>
                  ) : (
                    <>
                      <EyeOff className="w-3.5 h-3.5 text-amber-500" />
                      <span>Hide Ledger</span>
                    </>
                  )}
                </button>
              )}

              <button
                type="button"
                onClick={() => window.scrollTo({ top: 0, behavior: 'smooth' })}
                className="text-xs font-black text-slate-900 dark:text-white bg-amber-500 hover:bg-amber-400 px-3 py-1.5 rounded-xl transition-all flex items-center gap-1.5 cursor-pointer shadow-xs"
                title="Scroll to top of page"
              >
                <ArrowUp className="w-4 h-4 text-slate-950" />
                <span>Back To Top</span>
              </button>
            </div>
          </div>

          <AnimatePresence>
            {!collapsedSections.ledger && (
              <motion.div
                initial={{ opacity: 0, height: 0 }}
                animate={{ opacity: 1, height: 'auto' }}
                exit={{ opacity: 0, height: 0 }}
                transition={{ duration: 0.2 }}
              >
                <BookedScheduleTableView
                  schedules={schedules}
                  locations={locationsMap}
                  trucks={trucksMap}
                  onSelectLocation={(loc) => setSelectedLocationForModal(loc)}
                  onSelectShift={(schedule, truck, location) => setSelectedShiftForModal({ schedule, truck, location })}
                />
              </motion.div>
            )}
          </AnimatePresence>
        </section>
      )}

      {/* Page Footer Navigation Link */}
      <div className="pt-6 pb-12 text-center border-t border-slate-200 dark:border-slate-800">
        <button
          type="button"
          onClick={() => window.scrollTo({ top: 0, behavior: 'smooth' })}
          className="px-5 py-2.5 bg-slate-100 dark:bg-slate-800 hover:bg-amber-500 hover:text-slate-950 text-slate-700 dark:text-slate-200 font-extrabold text-xs rounded-2xl border border-slate-200 dark:border-slate-700 transition-all inline-flex items-center gap-2 cursor-pointer shadow-2xs hover:shadow-md"
        >
          <ArrowUp className="w-4 h-4 text-amber-500" />
          <span>Back To Top of Locations Page</span>
        </button>
      </div>

      {/* =========================================================================
          6. MODALS & POPUPS
         ========================================================================= */}

      {/* GPS Mobile Settings Instructions Modal */}
      {gpsPermissionModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/70 backdrop-blur-sm animate-in fade-in">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl p-6 max-w-md w-full space-y-4 shadow-2xl">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100 dark:border-slate-800">
              <div className="flex items-center gap-2 font-black text-sm text-slate-900 dark:text-white">
                <Smartphone className="w-5 h-5 text-amber-500" />
                <span>How to Enable GPS Location</span>
              </div>
              <button
                onClick={() => setGpsPermissionModalOpen(false)}
                className="p-1 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="space-y-3 text-xs text-slate-600 dark:text-slate-300">
              <p className="font-medium">
                Your browser or phone currently blocks location access for this site. Follow these quick steps to enable 1-Tap Near Me search:
              </p>

              <div className="bg-slate-50 dark:bg-slate-800 p-3 rounded-xl space-y-1.5 border border-slate-200 dark:border-slate-700">
                <strong className="text-slate-900 dark:text-white font-bold block">iPhone / iOS Safari:</strong>
                <ol className="list-decimal list-inside space-y-1 text-[11px]">
                  <li>Tap the <strong>AA</strong> or lock icon on the left of the browser address bar.</li>
                  <li>Tap <strong>Website Settings</strong>.</li>
                  <li>Set <strong>Location</strong> to <strong>Allow</strong>.</li>
                  <li>Refresh page & tap <strong>Near Me</strong> again.</li>
                </ol>
              </div>

              <div className="bg-slate-50 dark:bg-slate-800 p-3 rounded-xl space-y-1.5 border border-slate-200 dark:border-slate-700">
                <strong className="text-slate-900 dark:text-white font-bold block">Android / Chrome:</strong>
                <ol className="list-decimal list-inside space-y-1 text-[11px]">
                  <li>Tap the lock icon in the Chrome address bar.</li>
                  <li>Tap <strong>Permissions</strong> → <strong>Location</strong>.</li>
                  <li>Select <strong>Allow</strong>.</li>
                  <li>Tap <strong>Near Me</strong> to search nearby food trucks!</li>
                </ol>
              </div>
            </div>

            <button
              type="button"
              onClick={() => setGpsPermissionModalOpen(false)}
              className="w-full py-2.5 bg-amber-500 hover:bg-amber-400 text-slate-950 font-black rounded-xl text-xs cursor-pointer shadow-xs"
            >
              Got It, Thanks!
            </button>
          </div>
        </div>
      )}

      {/* Admin Ticker Manager Modal */}
      <TickerManagerModal
        isOpen={isTickerManagerOpen}
        onClose={() => setIsTickerManagerOpen(false)}
        trucks={trucksMap}
        locations={locationsMap}
      />

      {/* Craving Preset Editor Modal */}
      <CravingPresetEditorModal
        isOpen={isCravingEditorOpen}
        onClose={() => setIsCravingEditorOpen(false)}
        presets={cravingPresets}
        onSavePresets={(updated) => setCravingPresets(updated)}
      />

      {/* Location Details Modal */}
      <LocationDetailsModal
        location={selectedLocationForModal}
        schedules={schedules}
        trucks={trucksMap}
        isOpen={Boolean(selectedLocationForModal)}
        onClose={() => setSelectedLocationForModal(null)}
        onSelectShift={(schedule, truck, location) => setSelectedShiftForModal({ schedule, truck, location })}
        onOpenPrintCalendar={(l) => handleOpenPrintCalendar(l)}
      />

      {/* Printable Monthly & Weekly Location Calendar Modal */}
      <PrintableLocationCalendarModal
        isOpen={printCalendarModalOpen}
        onClose={() => setPrintCalendarModalOpen(false)}
        locations={locationsMap}
        initialLocation={printCalendarTargetLocation}
        schedules={rawSchedules}
        trucks={trucksMap}
      />

      {/* Shift Booking Detail Modal */}
      <ShiftBookingDetailModal
        schedule={selectedShiftForModal?.schedule || null}
        truck={selectedShiftForModal?.truck || null}
        location={selectedShiftForModal?.location || null}
        isOpen={Boolean(selectedShiftForModal)}
        onClose={() => setSelectedShiftForModal(null)}
        isFavorite={selectedShiftForModal?.truck ? isFavorite(selectedShiftForModal.truck.id) : false}
        onToggleFavorite={selectedShiftForModal?.truck ? (id) => toggleFavorite(id) : undefined}
      />

      {/* Voice Search (Web Speech API) Interactive Modal */}
      <VoiceSearchModal
        isOpen={isVoiceHelpModalOpen}
        onClose={() => setIsVoiceHelpModalOpen(false)}
        isListening={isListening}
        isSupported={isSpeechSupported}
        interimTranscript={voiceInterimTranscript}
        transcript={voiceTranscript}
        error={speechError}
        onStartListening={() => {
          clearSpeechError();
          audioChime.unlockAudio();
          startVoiceSearch();
        }}
        onStopListening={stopVoiceSearch}
        onClearError={clearSpeechError}
        onExecuteCommand={executeVoiceCommand}
        lastFeedback={voiceFeedbackMessage}
      />

      {/* Floating Back To Top Button */}
      <AnimatePresence>
        {showBackToTop && (
          <motion.button
            initial={{ opacity: 0, scale: 0.8, y: 20 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.8, y: 20 }}
            type="button"
            onClick={() => window.scrollTo({ top: 0, behavior: 'smooth' })}
            className="fixed bottom-24 right-4 lg:bottom-6 lg:right-6 z-40 min-h-[44px] min-w-[44px] p-3 bg-amber-500 hover:bg-amber-400 text-slate-950 font-black rounded-2xl shadow-xl border border-amber-300 transition-all cursor-pointer flex items-center justify-center gap-1.5 hover:scale-105 active:scale-95"
            title="Scroll back to top of page"
          >
            <ArrowUp className="w-5 h-5 text-slate-950" />
            <span className="text-xs font-black hidden sm:inline">Top</span>
          </motion.button>
        )}
      </AnimatePresence>

      {/* MOBILE BOTTOM DRAWER FOR ADVANCED FILTERS */}
      <AnimatePresence>
        {isMobileFilterDrawerOpen && (
          <div className="fixed inset-0 z-[60] md:hidden flex flex-col justify-end">
            {/* Backdrop */}
            <motion.div 
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="fixed inset-0 bg-slate-950/65 backdrop-blur-xs transition-opacity"
              onClick={() => setIsMobileFilterDrawerOpen(false)}
            />

            {/* Bottom Drawer Sheet */}
            <motion.div 
              initial={{ y: '100%' }}
              animate={{ y: 0 }}
              exit={{ y: '100%' }}
              transition={{ type: 'spring', damping: 25, stiffness: 300 }}
              className="relative z-10 bg-white dark:bg-slate-900 rounded-t-3xl border-t-2 border-amber-500/40 shadow-2xl flex flex-col max-h-[85vh] overflow-hidden"
              onClick={(e) => e.stopPropagation()}
            >
              {/* Drawer Handle */}
              <div className="pt-3 pb-1 flex justify-center cursor-pointer" onClick={() => setIsMobileFilterDrawerOpen(false)}>
                <div className="w-12 h-1.5 bg-slate-300 dark:bg-slate-700 rounded-full" />
              </div>

              {/* Header */}
              <div className="px-4 py-2.5 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between shrink-0">
                <div className="flex items-center gap-2">
                  <div className="p-1 rounded-lg bg-amber-500/10 text-amber-500">
                    <SlidersHorizontal className="w-4 h-4" />
                  </div>
                  <h3 className="font-black text-sm text-slate-900 dark:text-white">
                    Directory Filters & Options
                  </h3>
                  {activeFiltersCount > 0 && (
                    <span className="px-2 py-0.5 rounded-full bg-amber-500 text-slate-950 text-[10px] font-black">
                      {activeFiltersCount} active
                    </span>
                  )}
                </div>

                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => {
                      setIsMobileFilterDrawerOpen(false);
                      handleToggleVoiceSearch();
                    }}
                    className={`px-2 py-1 rounded-xl border flex items-center gap-1 text-[11px] font-bold transition-all cursor-pointer ${
                      isListening
                        ? 'bg-rose-500 text-white border-rose-600 animate-pulse'
                        : 'bg-amber-500/10 text-amber-700 dark:text-amber-300 border-amber-500/30 hover:bg-amber-500/20'
                    }`}
                    title="Speak voice command (Web Speech API)"
                  >
                    <Mic className="w-3 h-3" />
                    <span>Voice</span>
                  </button>

                  {activeFiltersCount > 0 && (
                    <button
                      type="button"
                      onClick={handleClearAllFilters}
                      className="text-xs font-bold text-amber-600 dark:text-amber-400 hover:underline cursor-pointer"
                    >
                      Reset All
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => setIsMobileFilterDrawerOpen(false)}
                    className="p-1.5 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-500 hover:text-slate-800 dark:hover:text-slate-200 transition-colors cursor-pointer"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
              </div>

              {/* Scrollable Filter Content */}
              <div className="overflow-y-auto p-4 space-y-5 flex-1">

                {/* 1. PROXIMITY-BASED SORTING TOGGLE (BROWSER GEOLOCATION API) */}
                <div className="p-3.5 bg-gradient-to-r from-amber-500/10 via-orange-500/10 to-amber-500/5 dark:from-amber-950/40 dark:via-orange-950/30 dark:to-slate-800/60 rounded-2xl border border-amber-500/30 dark:border-amber-500/40 space-y-2 shadow-2xs">
                  <div className="flex items-center justify-between gap-3">
                    <div className="flex items-center gap-3 min-w-0">
                      <div className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 transition-colors ${
                        sortByProximity 
                          ? 'bg-amber-500 text-slate-950 shadow-xs' 
                          : 'bg-slate-100 dark:bg-slate-800 text-slate-500 dark:text-slate-400'
                      }`}>
                        {gpsLoading ? (
                          <Loader2 className="w-4 h-4 animate-spin text-current" />
                        ) : (
                          <LocateFixed className="w-4 h-4" />
                        )}
                      </div>
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <span className="text-xs font-black text-slate-900 dark:text-white">
                            Proximity-Based Sorting
                          </span>
                          {userCoords && sortByProximity && (
                            <span className="text-[9px] px-1.5 py-0.2 rounded-full font-black bg-emerald-100 dark:bg-emerald-950/70 text-emerald-800 dark:text-emerald-300 border border-emerald-300 dark:border-emerald-700">
                              GPS Active
                            </span>
                          )}
                        </div>
                        <p className="text-[10px] text-slate-500 dark:text-slate-400 leading-tight mt-0.5 truncate">
                          {gpsLoading
                            ? 'Requesting browser GPS position...'
                            : sortByProximity && userCoords
                            ? nearestSpotInfo
                              ? `Closest: ${nearestSpotInfo.name} (${nearestSpotInfo.distanceMiles.toFixed(1)} mi)`
                              : 'Sorted nearest to farthest from your GPS'
                            : 'Sort food trucks by distance from your current GPS'}
                        </p>
                      </div>
                    </div>

                    {/* Interactive Switch Toggle */}
                    <button
                      type="button"
                      role="switch"
                      aria-checked={sortByProximity}
                      onClick={handleToggleProximitySort}
                      disabled={gpsLoading}
                      className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 ease-in-out focus:outline-none focus:ring-2 focus:ring-amber-500 focus:ring-offset-2 ${
                        sortByProximity ? 'bg-amber-500' : 'bg-slate-300 dark:bg-slate-700'
                      }`}
                      title={sortByProximity ? 'Turn off proximity sorting' : 'Turn on proximity sorting using Browser Geolocation'}
                    >
                      <span
                        className={`pointer-events-none inline-block h-5 w-5 transform rounded-full bg-white shadow-md ring-0 transition duration-200 ease-in-out ${
                          sortByProximity ? 'translate-x-5' : 'translate-x-0'
                        }`}
                      />
                    </button>
                  </div>

                  {gpsError && (
                    <div className="px-2.5 py-1.5 rounded-xl bg-rose-50 dark:bg-rose-950/50 border border-rose-200 dark:border-rose-800 text-[10px] text-rose-700 dark:text-rose-300 flex items-center justify-between gap-2">
                      <span className="truncate">{gpsError}</span>
                      <button
                        type="button"
                        onClick={() => setGpsPermissionModalOpen(true)}
                        className="text-[10px] font-bold text-rose-800 dark:text-rose-200 underline shrink-0 cursor-pointer"
                      >
                        Help
                      </button>
                    </div>
                  )}
                </div>
                
                {/* 2. Status & Availability */}
                <div className="space-y-2">
                  <div className="text-[11px] font-black uppercase tracking-wider text-slate-400">
                    Location Availability
                  </div>
                  <div className="grid grid-cols-3 gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        setShowAllLocations(true);
                        setBookedOnlyFilter(false);
                        setFavoritesOnlyFilter(false);
                      }}
                      className={`p-2.5 rounded-xl text-xs font-bold border transition-all text-center cursor-pointer ${
                        showAllLocations && !bookedOnlyFilter && !favoritesOnlyFilter
                          ? 'bg-amber-500 text-slate-950 border-amber-600 font-black shadow-xs'
                          : 'bg-slate-50 dark:bg-slate-800 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-700'
                      }`}
                    >
                      All ({rawLocations.filter(l => !l.isArchived).length})
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        setBookedOnlyFilter(prev => !prev);
                      }}
                      className={`p-2.5 rounded-xl text-xs font-bold border transition-all flex flex-col items-center justify-center gap-1 cursor-pointer ${
                        bookedOnlyFilter
                          ? 'bg-emerald-600 text-white border-emerald-700 font-black shadow-xs'
                          : 'bg-slate-50 dark:bg-slate-800 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-700'
                      }`}
                    >
                      <TruckIcon className="w-3.5 h-3.5" />
                      <span>Booked ({locationsWithBookingsCount})</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        setFavoritesOnlyFilter(prev => !prev);
                      }}
                      className={`p-2.5 rounded-xl text-xs font-bold border transition-all flex flex-col items-center justify-center gap-1 cursor-pointer ${
                        favoritesOnlyFilter
                          ? 'bg-rose-500 text-white border-rose-600 font-black shadow-xs'
                          : 'bg-slate-50 dark:bg-slate-800 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-700'
                      }`}
                    >
                      <Heart className={`w-3.5 h-3.5 ${favoritesOnlyFilter ? 'fill-white' : ''}`} />
                      <span>Favs ({locationsWithFavoritesCount})</span>
                    </button>
                  </div>
                </div>

                {/* 2. Schedule Date Range */}
                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="text-[11px] font-black uppercase tracking-wider text-slate-400">
                      Date Range
                    </span>
                    <span className="text-[10px] text-amber-500 font-bold">
                      {dateRangeBounds.label}
                    </span>
                  </div>
                  <div className="grid grid-cols-2 gap-1.5 text-xs font-bold">
                    {[
                      { id: 'all', label: 'All Upcoming (Default)' },
                      { id: 'today_tomorrow', label: 'Today & Tomorrow' },
                      { id: 'today', label: 'Today Only' },
                      { id: 'tomorrow', label: 'Tomorrow Only' },
                      { id: 'this_week', label: 'This Week' },
                      { id: 'next_week', label: 'Next Week' },
                      { id: 'this_month', label: 'This Month' },
                      { id: 'custom', label: 'Custom Range...' },
                    ].map((item) => (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => setDatePreset(item.id as DateFilterPreset)}
                        className={`p-2.5 rounded-xl text-left border transition-all cursor-pointer ${
                          datePreset === item.id
                            ? 'bg-amber-500 text-slate-950 border-amber-600 font-black shadow-xs'
                            : 'bg-slate-50 dark:bg-slate-800 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-700'
                        }`}
                      >
                        {item.label}
                      </button>
                    ))}
                  </div>

                  {datePreset === 'custom' && (
                    <div className="pt-2 border-t border-slate-100 dark:border-slate-800 flex items-center gap-2">
                      <input
                        type="date"
                        value={customStartDate}
                        onChange={(e) => setCustomStartDate(e.target.value)}
                        className="w-full bg-slate-50 dark:bg-slate-800 text-xs p-2 rounded-xl border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white"
                      />
                      <span className="text-slate-400 text-xs">to</span>
                      <input
                        type="date"
                        value={customEndDate}
                        onChange={(e) => setCustomEndDate(e.target.value)}
                        className="w-full bg-slate-50 dark:bg-slate-800 text-xs p-2 rounded-xl border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white"
                      />
                    </div>
                  )}
                </div>

                {/* 3. City Selection */}
                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="text-[11px] font-black uppercase tracking-wider text-slate-400">
                      City & Region ({availableCities.length})
                    </span>
                    {selectedCities.length > 0 && (
                      <button
                        type="button"
                        onClick={() => setSelectedCities([])}
                        className="text-[10px] text-amber-600 dark:text-amber-400 font-bold hover:underline cursor-pointer"
                      >
                        Clear Cities
                      </button>
                    )}
                  </div>

                  <div className="flex flex-wrap gap-1.5 max-h-40 overflow-y-auto p-1.5 bg-slate-50 dark:bg-slate-800/50 rounded-2xl border border-slate-200 dark:border-slate-750">
                    <button
                      type="button"
                      onClick={() => setSelectedCities([])}
                      className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all cursor-pointer ${
                        selectedCities.length === 0
                          ? 'bg-amber-500 text-slate-950 font-black shadow-xs'
                          : 'bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-300 border border-slate-200 dark:border-slate-700'
                      }`}
                    >
                      All Cities
                    </button>
                    {availableCities.map(city => {
                      const isChecked = selectedCities.includes(city.name);
                      return (
                        <button
                          key={city.name}
                          type="button"
                          onClick={() => toggleCity(city.name)}
                          className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all flex items-center gap-1.5 cursor-pointer ${
                            isChecked
                              ? 'bg-amber-500 text-slate-950 font-black shadow-xs'
                              : 'bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-300 border border-slate-200 dark:border-slate-700'
                          }`}
                        >
                          <span>{city.name}</span>
                          <span className="text-[10px] opacity-75 font-normal">({city.count})</span>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* 4. Craving Mood */}
                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="text-[11px] font-black uppercase tracking-wider text-slate-400">
                      Craving Mood
                    </span>
                    <button
                      type="button"
                      onClick={handleSurpriseSpin}
                      disabled={isSpinning}
                      className="text-[10px] text-purple-600 dark:text-purple-400 font-black flex items-center gap-1 cursor-pointer"
                    >
                      <Dices className={`w-3 h-3 ${isSpinning ? 'animate-spin' : ''}`} />
                      <span>Surprise Craving!</span>
                    </button>
                  </div>

                  <div className="flex flex-wrap gap-1.5">
                    {cravingPresets.map(c => (
                      <button
                        key={c.id}
                        type="button"
                        onClick={() => setSelectedCraving(c.id)}
                        className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all flex items-center gap-1.5 border cursor-pointer ${
                          selectedCraving === c.id
                            ? 'bg-amber-500 text-slate-950 border-amber-600 font-black shadow-xs'
                            : 'bg-slate-50 dark:bg-slate-800 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-700'
                        }`}
                      >
                        <span>{c.icon}</span>
                        <span>{c.label}</span>
                      </button>
                    ))}
                  </div>
                </div>

                {/* 5. Quick Section Jump */}
                <div className="space-y-2 pt-2 border-t border-slate-100 dark:border-slate-800">
                  <div className="text-[11px] font-black uppercase tracking-wider text-slate-400">
                    Jump to Directory Section
                  </div>
                  <div className="grid grid-cols-2 gap-2 text-xs font-bold">
                    <button
                      type="button"
                      onClick={() => {
                        setIsMobileFilterDrawerOpen(false);
                        scrollToSection('section-calendar');
                      }}
                      className="p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 hover:bg-amber-400 hover:text-slate-950 text-slate-700 dark:text-slate-300 border border-slate-200 dark:border-slate-700 flex items-center gap-2 cursor-pointer"
                    >
                      <CalendarDays className="w-4 h-4 text-amber-500" />
                      <span>1. Calendar</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setIsMobileFilterDrawerOpen(false);
                        scrollToSection('section-map');
                      }}
                      className="p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 hover:bg-amber-400 hover:text-slate-950 text-slate-700 dark:text-slate-300 border border-slate-200 dark:border-slate-700 flex items-center gap-2 cursor-pointer"
                    >
                      <Layers className="w-4 h-4 text-amber-500" />
                      <span>2. Map</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setIsMobileFilterDrawerOpen(false);
                        scrollToSection('section-cards');
                      }}
                      className="p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 hover:bg-amber-400 hover:text-slate-950 text-slate-700 dark:text-slate-300 border border-slate-200 dark:border-slate-700 flex items-center gap-2 cursor-pointer"
                    >
                      <GridIcon className="w-4 h-4 text-amber-500" />
                      <span>3. Food Cards</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setIsMobileFilterDrawerOpen(false);
                        scrollToSection('section-ledger');
                      }}
                      className="p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 hover:bg-amber-400 hover:text-slate-950 text-slate-700 dark:text-slate-300 border border-slate-200 dark:border-slate-700 flex items-center gap-2 cursor-pointer"
                    >
                      <Table className="w-4 h-4 text-amber-500" />
                      <span>4. Spot Ledger</span>
                    </button>
                  </div>
                </div>

              </div>

              {/* Sticky Drawer Footer with Clear All Filters & Apply Changes CTA */}
              <div className="p-3.5 sm:p-4 border-t border-slate-200 dark:border-slate-800 bg-white/95 dark:bg-slate-900/95 backdrop-blur-md pb-6 shrink-0">
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={handleClearAllFilters}
                    disabled={activeFiltersCount === 0 && !searchQuery}
                    className={`py-3 px-3.5 rounded-2xl border font-bold text-xs sm:text-sm flex items-center justify-center gap-1.5 transition-all active:scale-98 cursor-pointer shrink-0 ${
                      activeFiltersCount > 0 || searchQuery
                        ? 'border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-800 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-750 shadow-2xs'
                        : 'border-slate-200 dark:border-slate-800 bg-slate-100/60 dark:bg-slate-800/40 text-slate-400 dark:text-slate-500 cursor-not-allowed opacity-60'
                    }`}
                    title="Clear and reset all filters"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    <span>Clear All Filters</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setIsMobileFilterDrawerOpen(false);
                      audioChime.playBookingRequestChime();
                    }}
                    className="flex-1 py-3 px-4 bg-gradient-to-r from-amber-400 via-amber-500 to-orange-500 hover:brightness-105 text-slate-950 font-black rounded-2xl text-xs sm:text-sm shadow-md flex items-center justify-center gap-2 cursor-pointer transition-all active:scale-98"
                  >
                    <Check className="w-4 h-4 stroke-[3]" />
                    <span>Apply Changes ({processedLocations.length})</span>
                  </button>
                </div>
              </div>

            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </div>
  );
}
