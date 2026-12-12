import React, { useState, useEffect, useMemo } from 'react';
import {
  Truck as TruckIcon,
  MapPin,
  Calendar,
  Upload,
  Globe,
  CheckCircle2,
  AlertTriangle,
  Plus,
  Search,
  RefreshCw,
  Trash2,
  Edit2,
  ExternalLink,
  Download,
  FileSpreadsheet,
  ShieldCheck,
  Clock,
  History,
  Check,
  X,
  Building2,
  Link as LinkIcon,
  Filter,
  Image as ImageIcon,
  Eye,
  RotateCcw,
  UserCheck,
  HelpCircle,
  Sparkles,
  Phone,
  Mail
} from 'lucide-react';
import {
  Truck,
  Location,
  Schedule,
  UserProfile,
  GhostClaimRequest,
  GhostClaimVerificationChecklist,
  TruckBookingHistoryEntry,
  BookingHistorySourceType
} from '../../types';
import {
  ghostNetworkService,
  parseSpreadsheetRows,
  normalizeGoogleSheetToCsvUrl
} from '../../services/ghostNetworkService';
import { truckService } from '../../services/truckService';
import { locationService } from '../../services/locationService';
import { scheduleService } from '../../services/scheduleService';
import { MAJOR_CITIES_GHOST_PACKS } from '../../data/majorCitiesGhostData';
import { ImageUpload } from '../ImageUpload';
import { UnsplashPhotoPicker } from '../common/UnsplashPhotoPicker';
import { getDefaultCoverBanner } from '../../utils/defaultImages';
import { LiveAddressLookup, resolveAddressCoordinates, AddressSuggestion } from '../common/LiveAddressLookup';
import { MapContainer, TileLayer, Marker, useMap, useMapEvents } from 'react-leaflet';
import 'leaflet/dist/leaflet.css';
import L from 'leaflet';

const ghostMapPinIcon = new L.DivIcon({
  html: `<div style="background-color: #f59e0b; border: 3px solid #ffffff; box-shadow: 0 0 0 3px #d97706, 0 4px 12px rgba(0,0,0,0.45); width: 32px; height: 32px; border-radius: 50%; display: flex; align-items: center; justify-content: center; color: #0f172a; font-size: 15px; font-weight: 900;">📍</div>`,
  className: 'ghost-preview-pin',
  iconSize: [32, 32],
  iconAnchor: [16, 16]
});

function GhostMapPreviewUpdater({
  center,
  onPickCoords
}: {
  center: [number, number];
  onPickCoords: (lat: number, lng: number) => void;
}) {
  const map = useMap();
  useEffect(() => {
    if (!isNaN(center[0]) && !isNaN(center[1])) {
      map.setView(center, map.getZoom() < 14 ? 15 : map.getZoom(), { animate: true });
    }
  }, [center[0], center[1], map]);

  useMapEvents({
    click(e) {
      onPickCoords(Number(e.latlng.lat.toFixed(6)), Number(e.latlng.lng.toFixed(6)));
    }
  });
  return null;
}

interface GhostNetworkStudioProps {
  trucks: Truck[];
  locations: Location[];
  schedules: Schedule[];
  users?: UserProfile[];
  currentUserUid?: string;
  currentUserEmail?: string;
  onRefreshPlatformData: () => Promise<void>;
}

type StudioSubTab =
  | 'trucks'
  | 'locations'
  | 'importer'
  | 'city-seeder'
  | 'claims-and-history';

export const GhostNetworkStudio: React.FC<GhostNetworkStudioProps> = ({
  trucks,
  locations,
  schedules,
  users = [],
  currentUserUid = '',
  currentUserEmail = 'Gourminis@gmail.com',
  onRefreshPlatformData
}) => {
  const [activeSubTab, setActiveSubTab] = useState<StudioSubTab>('trucks');
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; message: string } | null>(null);
  const [busyAction, setBusyAction] = useState<string | null>(null);

  // Claim Requests & Booking History Archive state
  const [claimRequests, setClaimRequests] = useState<GhostClaimRequest[]>([]);
  const [bookingHistory, setBookingHistory] = useState<TruckBookingHistoryEntry[]>([]);
  const [loadingArchive, setLoadingArchive] = useState(false);

  // ---------------------------------------------------------------------------
  // 1. GHOST TRUCKS STATE
  // ---------------------------------------------------------------------------
  const [truckSearch, setTruckSearch] = useState('');
  const [truckCityFilter, setTruckCityFilter] = useState('ALL');
  const [truckModeFilter, setTruckModeFilter] = useState<'ghost_only' | 'claim_pending' | 'all'>('ghost_only');
  const [showAddGhostTruckModal, setShowAddGhostTruckModal] = useState(false);
  const [editingTruck, setEditingTruck] = useState<Truck | null>(null);
  const [showUnsplashPickerFor, setShowUnsplashPickerFor] = useState<'truckPhoto' | 'logo' | 'menuPhoto' | null>(null);

  const [truckForm, setTruckForm] = useState({
    name: '',
    cuisine: '',
    city: 'Seattle',
    state: 'WA',
    priceCategory: '$$',
    description: '',
    phone: '',
    website: '',
    instagram: '',
    promoBannerText: '',
    rating: '4.8',
    truckPhoto: '',
    logo: '',
    menuPhoto: ''
  });

  // ---------------------------------------------------------------------------
  // 2. GHOST LOCATIONS & CALENDAR SYNC STATE
  // ---------------------------------------------------------------------------
  const [locSearch, setLocSearch] = useState('');
  const [locCityFilter, setLocCityFilter] = useState('ALL');
  const [locModeFilter, setLocModeFilter] = useState<'ghost_only' | 'with_calendar' | 'all'>('ghost_only');
  const [showAddGhostLocModal, setShowAddGhostLocModal] = useState(false);
  const [editingLocation, setEditingLocation] = useState<Location | null>(null);

  const [locForm, setLocForm] = useState({
    name: '',
    address: '',
    city: 'Seattle',
    state: 'WA',
    zipCode: '98101',
    zone: 'Downtown Hub',
    latitude: '47.6114',
    longitude: '-122.3375',
    maxTruckCapacity: '6',
    operatingHours: '11:00 AM - 3:00 PM',
    parkingInstructions: '',
    publicCalendarEmbedUrl: '',
    externalScheduleUrl: '',
    icalFeedUrl: ''
  });

  // Manual Shift Builder Modal State
  const [shiftBuilderLocation, setShiftBuilderLocation] = useState<Location | null>(null);
  const [shiftForm, setShiftForm] = useState({
    truckId: '',
    date: new Date().toISOString().split('T')[0],
    startTime: '11:00',
    endTime: '14:30',
    spotNumber: '1',
    notes: ''
  });

  // iCal / ICS Importer Modal State
  const [icalTargetLocation, setIcalTargetLocation] = useState<Location | null>(null);
  const [icalFeedUrlInput, setIcalFeedUrlInput] = useState('');
  const [icalRawTextInput, setIcalRawTextInput] = useState('');
  const [autoCreateTrucksFromIcal, setAutoCreateTrucksFromIcal] = useState(true);

  // Embedded Google Calendar Preview Modal
  const [calendarPreviewLocation, setCalendarPreviewLocation] = useState<Location | null>(null);

  // Scheduled Shifts Drill-Down & Management Modal State (supports Location or Truck drill-down)
  const [shiftDrilldownTarget, setShiftDrilldownTarget] = useState<
    { mode: 'location'; location: Location } | { mode: 'truck'; truck: Truck } | null
  >(null);
  const [drilldownTimeFilter, setDrilldownTimeFilter] = useState<'upcoming' | 'past' | 'all'>('all');
  const [drilldownStatusFilter, setDrilldownStatusFilter] = useState<
    'ALL' | 'confirmed' | 'pending' | 'completed' | 'cancelled' | 'rejected'
  >('ALL');
  const [drilldownSearch, setDrilldownSearch] = useState('');
  const [showInlineAddShift, setShowInlineAddShift] = useState(false);
  const [inlineAddShiftForm, setInlineAddShiftForm] = useState({
    truckId: '',
    locationId: '',
    date: new Date().toISOString().split('T')[0],
    startTime: '11:00',
    endTime: '14:30',
    spotNumber: '1',
    status: 'confirmed' as Schedule['status'],
    notes: ''
  });
  const [editingShiftId, setEditingShiftId] = useState<string | null>(null);
  const [editShiftForm, setEditShiftForm] = useState<{
    scheduleId: string;
    historyId?: string;
    truckId: string;
    locationId: string;
    date: string;
    startTime: string;
    endTime: string;
    spotNumber: string;
    status: Schedule['status'];
    notes: string;
  }>({
    scheduleId: '',
    truckId: '',
    locationId: '',
    date: '',
    startTime: '11:00',
    endTime: '14:30',
    spotNumber: '1',
    status: 'confirmed',
    notes: ''
  });

  // ---------------------------------------------------------------------------
  // 3. SPREADSHEET / GOOGLE SHEET IMPORTER STATE
  // ---------------------------------------------------------------------------
  const [importTargetType, setImportTargetType] = useState<'trucks' | 'locations'>('trucks');
  const [googleSheetUrl, setGoogleSheetUrl] = useState('');
  const [rawSpreadsheetText, setRawSpreadsheetText] = useState('');
  const [parsedHeaders, setParsedHeaders] = useState<string[]>([]);
  const [parsedRows, setParsedRows] = useState<Record<string, string>[]>([]);
  const [columnMap, setColumnMap] = useState<Record<string, string>>({});

  // ---------------------------------------------------------------------------
  // 4. CLAIMS & BOOKING HISTORY ARCHIVE FILTERS
  // ---------------------------------------------------------------------------
  const [claimStatusFilter, setClaimStatusFilter] = useState<
    'pending' | 'needs_info' | 'approved' | 'rejected' | 'revoked' | 'all'
  >('pending');
  const [claimTargetTypeFilter, setClaimTargetTypeFilter] = useState<'ALL' | 'truck' | 'location'>('ALL');
  const [claimPriorityFilter, setClaimPriorityFilter] = useState<'ALL' | 'urgent' | 'high' | 'normal'>('ALL');
  const [claimSortOrder, setClaimSortOrder] = useState<'newest' | 'oldest' | 'priority'>('newest');
  const [claimSearchQuery, setClaimSearchQuery] = useState('');
  const [selectedClaimIds, setSelectedClaimIds] = useState<string[]>([]);
  const [claimReviewNotes, setClaimReviewNotes] = useState<Record<string, string>>({});
  const [claimAssignedUidMap, setClaimAssignedUidMap] = useState<Record<string, string>>({});
  const [claimTransferSchedulesMap, setClaimTransferSchedulesMap] = useState<Record<string, boolean>>({});
  const [inspectingClaim, setInspectingClaim] = useState<GhostClaimRequest | null>(null);
  const [dossierAuditNoteInput, setDossierAuditNoteInput] = useState('');
  const [showManualClaimModal, setShowManualClaimModal] = useState(false);
  const [manualClaimForm, setManualClaimForm] = useState({
    targetType: 'truck' as 'truck' | 'location',
    targetId: '',
    claimantName: '',
    claimantEmail: '',
    claimantPhone: '',
    businessRole: 'Food Truck Owner / Operator',
    verificationProofUrl: '',
    permitNumber: '',
    instagramOrSocial: '',
    priority: 'normal' as 'normal' | 'high' | 'urgent',
    notes: ''
  });

  const [historySearch, setHistorySearch] = useState('');
  const [historyTruckFilter, setHistoryTruckFilter] = useState('ALL');
  const [historyLocationFilter, setHistoryLocationFilter] = useState('ALL');
  const [historyCityFilter, setHistoryCityFilter] = useState('ALL');
  const [historySourceFilter, setHistorySourceFilter] = useState<BookingHistorySourceType | 'ALL'>('ALL');
  const [historyStartDate, setHistoryStartDate] = useState('');
  const [historyEndDate, setHistoryEndDate] = useState('');
  const [showAddHistoryModal, setShowAddHistoryModal] = useState(false);
  const [manualHistoryForm, setManualHistoryForm] = useState({
    truckId: '',
    locationId: '',
    date: new Date().toISOString().split('T')[0],
    startTime: '11:00',
    endTime: '14:30',
    notes: ''
  });

  const showNotice = (type: 'success' | 'error', message: string) => {
    setFeedback({ type, message });
    setTimeout(() => setFeedback(null), 5500);
  };

  const loadClaimsAndHistory = async () => {
    setLoadingArchive(true);
    try {
      const [claims, hist] = await Promise.all([
        ghostNetworkService.getClaimRequests(),
        ghostNetworkService.getBookingHistoryLog()
      ]);
      setClaimRequests(claims);
      setBookingHistory(hist);
    } catch (err: any) {
      showNotice('error', 'Failed to load claims and archival history: ' + (err?.message || 'Unknown error'));
    } finally {
      setLoadingArchive(false);
    }
  };

  useEffect(() => {
    loadClaimsAndHistory();
  }, []);

  // Compute counts
  const ghostTrucksCount = useMemo(
    () => trucks.filter(t => t.isGhost || t.ownerId === 'GHOST_UNCLAIMED').length,
    [trucks]
  );
  const ghostLocationsCount = useMemo(
    () => locations.filter(l => l.isGhost || l.managerUserId === 'GHOST_UNCLAIMED').length,
    [locations]
  );
  const pendingClaimsCount = useMemo(
    () => claimRequests.filter(c => c.status === 'pending').length,
    [claimRequests]
  );

  // Unified shift list combining live 'booking_requests' schedules and archival 'truck_booking_history'
  const allUnifiedShifts = useMemo(() => {
    const truckMap = new Map<string, Truck>(trucks.map(t => [t.id, t]));
    const locMap = new Map<string, Location>(locations.map(l => [l.id, l]));
    const histBySchedId = new Map<string, TruckBookingHistoryEntry>();
    bookingHistory.forEach(h => {
      if (h.scheduleId) histBySchedId.set(h.scheduleId, h);
      histBySchedId.set(h.id, h);
    });

    const seenScheduleIds = new Set<string>();
    const items: {
      scheduleId: string;
      historyId?: string;
      truckId: string;
      truckName: string;
      truckCuisine: string;
      locationId: string;
      locationName: string;
      locationAddress: string;
      city: string;
      state: string;
      date: string;
      startTime: string;
      endTime: string;
      spotNumber: number;
      status: Schedule['status'];
      notes: string;
      sourceType: BookingHistorySourceType;
      isFromScheduleCollection: boolean;
    }[] = [];

    schedules.forEach(s => {
      seenScheduleIds.add(s.id);
      const t = truckMap.get(s.truckId);
      const l = locMap.get(s.locationId);
      const linkedHist = histBySchedId.get(s.id);
      if (linkedHist) {
        seenScheduleIds.add(linkedHist.id);
      }

      items.push({
        scheduleId: s.id,
        historyId: linkedHist?.id,
        truckId: s.truckId,
        truckName: t?.name || s.eventName || linkedHist?.truckName || 'Food Truck',
        truckCuisine: t?.cuisine || linkedHist?.truckCuisine || 'Street Food',
        locationId: s.locationId,
        locationName: l?.name || linkedHist?.locationName || 'Location Hub',
        locationAddress: l?.address || linkedHist?.locationAddress || '',
        city: l?.city || linkedHist?.city || t?.city || 'Seattle',
        state: l?.state || linkedHist?.state || t?.state || 'WA',
        date: s.date || linkedHist?.date || '',
        startTime: s.startTime || linkedHist?.startTime || '11:00',
        endTime: s.endTime || linkedHist?.endTime || '14:30',
        spotNumber: Number(s.spotNumber || linkedHist?.spotNumber) || 1,
        status: s.status || 'confirmed',
        notes: s.notes || linkedHist?.notes || '',
        sourceType: linkedHist?.sourceType || (s.isGhostShift ? 'manual_ghost_shift' : 'platform_booking'),
        isFromScheduleCollection: true
      });
    });

    bookingHistory.forEach(h => {
      if ((h.scheduleId && seenScheduleIds.has(h.scheduleId)) || seenScheduleIds.has(h.id)) {
        return;
      }
      const t = truckMap.get(h.truckId);
      const l = locMap.get(h.locationId);
      items.push({
        scheduleId: h.scheduleId || h.id,
        historyId: h.id,
        truckId: h.truckId,
        truckName: t?.name || h.truckName || 'Food Truck',
        truckCuisine: t?.cuisine || h.truckCuisine || 'Street Food',
        locationId: h.locationId,
        locationName: l?.name || h.locationName || 'Location Hub',
        locationAddress: l?.address || h.locationAddress || '',
        city: l?.city || h.city || t?.city || 'Seattle',
        state: l?.state || h.state || t?.state || 'WA',
        date: h.date || '',
        startTime: h.startTime || '11:00',
        endTime: h.endTime || '14:30',
        spotNumber: Number(h.spotNumber) || 1,
        status: 'confirmed',
        notes: h.notes || '',
        sourceType: h.sourceType || 'manual_ghost_shift',
        isFromScheduleCollection: false
      });
    });

    return items.sort((a, b) => {
      const cmp = (b.date || '').localeCompare(a.date || '');
      if (cmp !== 0) return cmp;
      return (a.startTime || '').localeCompare(b.startTime || '');
    });
  }, [schedules, bookingHistory, trucks, locations]);

  // Booking count lookup per truck
  const bookingCountByTruck = useMemo(() => {
    const counts: Record<string, number> = {};
    allUnifiedShifts.forEach(item => {
      if (item.truckId) {
        counts[item.truckId] = (counts[item.truckId] || 0) + 1;
      }
    });
    return counts;
  }, [allUnifiedShifts]);

  // Scheduled shift count lookup per location
  const shiftCountByLocation = useMemo(() => {
    const counts: Record<string, number> = {};
    allUnifiedShifts.forEach(item => {
      if (item.locationId) {
        counts[item.locationId] = (counts[item.locationId] || 0) + 1;
      }
    });
    return counts;
  }, [allUnifiedShifts]);

  // Available cities across trucks & locations
  const availableTruckCities = useMemo(() => {
    const set = new Set<string>();
    trucks.forEach(t => {
      const c = t.city || t.homeBaseCity;
      if (c) set.add(c);
    });
    return Array.from(set).sort();
  }, [trucks]);

  const availableLocationCities = useMemo(() => {
    const set = new Set<string>();
    locations.forEach(l => {
      if (l.city) set.add(l.city);
    });
    return Array.from(set).sort();
  }, [locations]);

  // Filtered Ghost Trucks
  const filteredTrucks = useMemo(() => {
    return trucks.filter(t => {
      const isGhostItem = Boolean(t.isGhost || t.ownerId === 'GHOST_UNCLAIMED');
      if (truckModeFilter === 'ghost_only' && !isGhostItem) return false;
      if (truckModeFilter === 'claim_pending' && t.verificationStatus !== 'claim_pending') return false;

      const truckCity = t.city || t.homeBaseCity || 'Bellevue';
      if (truckCityFilter !== 'ALL' && truckCity.toLowerCase() !== truckCityFilter.toLowerCase()) return false;

      if (truckSearch.trim()) {
        const q = truckSearch.toLowerCase();
        const matchName = t.name.toLowerCase().includes(q);
        const matchCuisine = (t.cuisine || '').toLowerCase().includes(q);
        const matchCity = truckCity.toLowerCase().includes(q);
        if (!matchName && !matchCuisine && !matchCity) return false;
      }
      return true;
    });
  }, [trucks, truckModeFilter, truckCityFilter, truckSearch]);

  // Filtered Ghost Locations
  const filteredLocations = useMemo(() => {
    return locations.filter(l => {
      const isGhostItem = Boolean(l.isGhost || l.managerUserId === 'GHOST_UNCLAIMED');
      if (locModeFilter === 'ghost_only' && !isGhostItem) return false;
      if (
        locModeFilter === 'with_calendar' &&
        !l.publicCalendarEmbedUrl &&
        !l.externalScheduleUrl &&
        !l.icalFeedUrl
      ) {
        return false;
      }

      const locCity = l.city || 'Bellevue';
      if (locCityFilter !== 'ALL' && locCity.toLowerCase() !== locCityFilter.toLowerCase()) return false;

      if (locSearch.trim()) {
        const q = locSearch.toLowerCase();
        const matchName = l.name.toLowerCase().includes(q);
        const matchAddr = (l.address || '').toLowerCase().includes(q);
        const matchCity = locCity.toLowerCase().includes(q);
        if (!matchName && !matchAddr && !matchCity) return false;
      }
      return true;
    });
  }, [locations, locModeFilter, locCityFilter, locSearch]);

  // Filtered Booking History Archive
  const filteredHistory = useMemo(() => {
    return bookingHistory.filter(entry => {
      if (historyTruckFilter !== 'ALL' && entry.truckId !== historyTruckFilter) return false;
      if (historyLocationFilter !== 'ALL' && entry.locationId !== historyLocationFilter) return false;
      if (historyCityFilter !== 'ALL' && (entry.city || '').toLowerCase() !== historyCityFilter.toLowerCase()) {
        return false;
      }
      if (historySourceFilter !== 'ALL' && entry.sourceType !== historySourceFilter) return false;
      if (historyStartDate && entry.date < historyStartDate) return false;
      if (historyEndDate && entry.date > historyEndDate) return false;

      if (historySearch.trim()) {
        const q = historySearch.toLowerCase();
        const matchTruck = (entry.truckName || '').toLowerCase().includes(q);
        const matchLoc = (entry.locationName || '').toLowerCase().includes(q);
        const matchCity = (entry.city || '').toLowerCase().includes(q);
        const matchNotes = (entry.notes || '').toLowerCase().includes(q);
        if (!matchTruck && !matchLoc && !matchCity && !matchNotes) return false;
      }
      return true;
    });
  }, [
    bookingHistory,
    historyTruckFilter,
    historyLocationFilter,
    historyCityFilter,
    historySourceFilter,
    historyStartDate,
    historyEndDate,
    historySearch
  ]);

  // ---------------------------------------------------------------------------
  // HANDLERS: GHOST TRUCKS
  // ---------------------------------------------------------------------------
  const openCreateGhostTruck = () => {
    setEditingTruck(null);
    setShowUnsplashPickerFor(null);
    setTruckForm({
      name: '',
      cuisine: '',
      city: 'Seattle',
      state: 'WA',
      priceCategory: '$$',
      description: '',
      phone: '',
      website: '',
      instagram: '',
      promoBannerText: '',
      rating: '4.8',
      truckPhoto: '',
      logo: '',
      menuPhoto: ''
    });
    setShowAddGhostTruckModal(true);
  };

  const openEditGhostTruck = (truck: Truck) => {
    setEditingTruck(truck);
    setShowUnsplashPickerFor(null);
    setTruckForm({
      name: truck.name || '',
      cuisine: truck.cuisine || '',
      city: truck.city || truck.homeBaseCity || 'Seattle',
      state: truck.state || truck.homeBaseState || 'WA',
      priceCategory: truck.priceCategory || '$$',
      description: truck.description || '',
      phone: truck.phone || '',
      website: truck.website || '',
      instagram: truck.instagram || '',
      promoBannerText: truck.promoBannerText || '',
      rating: String(truck.rating ?? 4.8),
      truckPhoto: truck.truckPhoto || truck.profileImage || truck.image || '',
      logo: truck.logo || '',
      menuPhoto: truck.menuPhoto || ''
    });
    setShowAddGhostTruckModal(true);
  };

  const handleSaveGhostTruck = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!truckForm.name.trim() || !truckForm.cuisine.trim()) {
      showNotice('error', 'Truck name and cuisine are required.');
      return;
    }

    setBusyAction('save_truck');
    try {
      const cleanedPhoto = truckForm.truckPhoto.trim();
      const cleanedLogo = truckForm.logo.trim();
      const cleanedMenuPhoto = truckForm.menuPhoto.trim();

      if (editingTruck) {
        await truckService.updateTruck(editingTruck.id, {
          name: truckForm.name.trim(),
          cuisine: truckForm.cuisine.trim(),
          city: truckForm.city.trim(),
          state: truckForm.state.trim(),
          homeBaseCity: truckForm.city.trim(),
          homeBaseState: truckForm.state.trim(),
          priceCategory: truckForm.priceCategory,
          description: truckForm.description.trim(),
          phone: truckForm.phone.trim(),
          website: truckForm.website.trim(),
          instagram: truckForm.instagram.trim(),
          promoBannerText: truckForm.promoBannerText.trim(),
          rating: parseFloat(truckForm.rating) || 4.8,
          truckPhoto: cleanedPhoto,
          profileImage: cleanedPhoto,
          image: cleanedPhoto,
          logo: cleanedLogo,
          menuPhoto: cleanedMenuPhoto
        });
        showNotice('success', `Updated Ghost Truck "${truckForm.name}" with media assets.`);
      } else {
        await ghostNetworkService.createGhostTruck({
          name: truckForm.name,
          cuisine: truckForm.cuisine,
          city: truckForm.city,
          state: truckForm.state,
          priceCategory: truckForm.priceCategory,
          description: truckForm.description,
          phone: truckForm.phone,
          website: truckForm.website,
          instagram: truckForm.instagram,
          promoBannerText: truckForm.promoBannerText,
          rating: parseFloat(truckForm.rating) || 4.8,
          truckPhoto: cleanedPhoto,
          profileImage: cleanedPhoto,
          image: cleanedPhoto,
          logo: cleanedLogo,
          menuPhoto: cleanedMenuPhoto,
          ghostSource: 'manual'
        });
        showNotice('success', `Created Ghost Truck "${truckForm.name}".`);
      }
      setShowAddGhostTruckModal(false);
      await onRefreshPlatformData();
    } catch (err: any) {
      showNotice('error', err?.message || 'Failed to save Ghost Truck.');
    } finally {
      setBusyAction(null);
    }
  };

  const handleToggleTruckGhostStatus = async (truck: Truck) => {
    setBusyAction(`toggle_truck_${truck.id}`);
    try {
      const nextIsGhost = !truck.isGhost;
      await truckService.updateTruck(truck.id, {
        isGhost: nextIsGhost,
        verificationStatus: nextIsGhost ? 'unverified' : 'verified',
        ownerId: nextIsGhost ? 'GHOST_UNCLAIMED' : truck.ownerId === 'GHOST_UNCLAIMED' ? currentUserUid : truck.ownerId
      });
      showNotice(
        'success',
        `"${truck.name}" marked as ${nextIsGhost ? 'Ghost (Community Unverified)' : 'Verified Partner'}.`
      );
      await onRefreshPlatformData();
    } catch (err: any) {
      showNotice('error', 'Status update failed: ' + (err?.message || 'Unknown error'));
    } finally {
      setBusyAction(null);
    }
  };

  // ---------------------------------------------------------------------------
  // HANDLERS: GHOST LOCATIONS & SCHEDULES
  // ---------------------------------------------------------------------------
  const openCreateGhostLocation = () => {
    setEditingLocation(null);
    setLocForm({
      name: '',
      address: '',
      city: 'Seattle',
      state: 'WA',
      zipCode: '98101',
      zone: 'Downtown Hub',
      latitude: '47.6114',
      longitude: '-122.3375',
      maxTruckCapacity: '6',
      operatingHours: '11:00 AM - 3:00 PM',
      parkingInstructions: '',
      publicCalendarEmbedUrl: '',
      externalScheduleUrl: '',
      icalFeedUrl: ''
    });
    setShowAddGhostLocModal(true);
  };

  const openEditGhostLocation = (loc: Location) => {
    setEditingLocation(loc);
    setLocForm({
      name: loc.name || '',
      address: loc.address || '',
      city: loc.city || 'Seattle',
      state: loc.state || 'WA',
      zipCode: loc.zipCode || '',
      zone: loc.zone || '',
      latitude: String(loc.latitude ?? 47.6114),
      longitude: String(loc.longitude ?? -122.3375),
      maxTruckCapacity: String(loc.maxTruckCapacity ?? 6),
      operatingHours: loc.operatingHours || '11:00 AM - 3:00 PM',
      parkingInstructions: loc.parkingInstructions || '',
      publicCalendarEmbedUrl: loc.publicCalendarEmbedUrl || '',
      externalScheduleUrl: loc.externalScheduleUrl || '',
      icalFeedUrl: loc.icalFeedUrl || ''
    });
    setShowAddGhostLocModal(true);
  };

  const [ghostMapTileMode, setGhostMapTileMode] = useState<'street' | 'satellite'>('street');
  const [geocodingAddress, setGeocodingAddress] = useState(false);

  const handleManualGeocodeGhostAddress = async () => {
    if (!locForm.address.trim()) {
      showNotice('error', 'Please enter a street address first.');
      return;
    }
    setGeocodingAddress(true);
    try {
      const resolved = await resolveAddressCoordinates(
        locForm.address.trim(),
        locForm.city.trim(),
        locForm.state.trim(),
        locForm.zipCode.trim()
      );
      if (resolved) {
        setLocForm(prev => ({
          ...prev,
          latitude: String(Number(resolved.lat.toFixed(6))),
          longitude: String(Number(resolved.lng.toFixed(6))),
          city: resolved.city || prev.city,
          state: resolved.state || prev.state,
          zipCode: resolved.zip || prev.zipCode
        }));
        showNotice('success', `Coordinates verified: ${resolved.lat.toFixed(5)}, ${resolved.lng.toFixed(5)}`);
      } else {
        showNotice('error', 'Could not resolve coordinates automatically. You can drag or click the map pin directly.');
      }
    } catch {
      showNotice('error', 'Address coordinate lookup failed.');
    } finally {
      setGeocodingAddress(false);
    }
  };

  const handleSaveGhostLocation = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!locForm.name.trim() || !locForm.address.trim()) {
      showNotice('error', 'Location name and street address are required.');
      return;
    }

    setBusyAction('save_loc');
    try {
      let finalLat = parseFloat(locForm.latitude);
      let finalLng = parseFloat(locForm.longitude);
      let finalCity = locForm.city.trim();
      let finalState = locForm.state.trim();
      let finalZip = locForm.zipCode.trim();

      const isDefaultFallbackCoords =
        isNaN(finalLat) ||
        isNaN(finalLng) ||
        (Math.abs(finalLat - 47.6114) < 0.0001 && Math.abs(finalLng - -122.3375) < 0.0001);

      if (isDefaultFallbackCoords && locForm.address.trim()) {
        const resolved = await resolveAddressCoordinates(
          locForm.address.trim(),
          finalCity,
          finalState,
          finalZip
        );
        if (resolved) {
          finalLat = Number(resolved.lat.toFixed(6));
          finalLng = Number(resolved.lng.toFixed(6));
          if (!finalCity && resolved.city) finalCity = resolved.city;
          if (!finalState && resolved.state) finalState = resolved.state;
          if (!finalZip && resolved.zip) finalZip = resolved.zip;
        }
      }

      if (isNaN(finalLat)) finalLat = 47.6114;
      if (isNaN(finalLng)) finalLng = -122.3375;

      if (editingLocation) {
        await locationService.updateLocation(editingLocation.id, {
          name: locForm.name.trim(),
          address: locForm.address.trim(),
          city: finalCity,
          state: finalState,
          zipCode: finalZip,
          zone: locForm.zone.trim() || `${finalCity || 'Metro'} Hub`,
          latitude: finalLat,
          longitude: finalLng,
          maxTruckCapacity: parseInt(locForm.maxTruckCapacity, 10) || 6,
          operatingHours: locForm.operatingHours.trim(),
          parkingInstructions: locForm.parkingInstructions.trim(),
          publicCalendarEmbedUrl: locForm.publicCalendarEmbedUrl.trim(),
          externalScheduleUrl: locForm.externalScheduleUrl.trim(),
          icalFeedUrl: locForm.icalFeedUrl.trim()
        });
        showNotice('success', `Updated Ghost Location "${locForm.name}" (${finalLat.toFixed(4)}, ${finalLng.toFixed(4)}).`);
      } else {
        await ghostNetworkService.createGhostLocation({
          name: locForm.name,
          address: locForm.address,
          city: finalCity,
          state: finalState,
          zipCode: finalZip,
          zone: locForm.zone || `${finalCity || 'Metro'} Hub`,
          latitude: finalLat,
          longitude: finalLng,
          maxTruckCapacity: parseInt(locForm.maxTruckCapacity, 10) || 6,
          operatingHours: locForm.operatingHours,
          parkingInstructions: locForm.parkingInstructions,
          publicCalendarEmbedUrl: locForm.publicCalendarEmbedUrl,
          externalScheduleUrl: locForm.externalScheduleUrl,
          icalFeedUrl: locForm.icalFeedUrl,
          ghostSource: 'manual'
        });
        showNotice('success', `Created Ghost Location "${locForm.name}" (${finalLat.toFixed(4)}, ${finalLng.toFixed(4)}).`);
      }
      setShowAddGhostLocModal(false);
      await onRefreshPlatformData();
    } catch (err: any) {
      showNotice('error', err?.message || 'Failed to save Ghost Location.');
    } finally {
      setBusyAction(null);
    }
  };

  const handleCreateManualGhostShift = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!shiftBuilderLocation || !shiftForm.truckId || !shiftForm.date) {
      showNotice('error', 'Please select a food truck and date.');
      return;
    }

    const selectedTruck = trucks.find(t => t.id === shiftForm.truckId);
    if (!selectedTruck) {
      showNotice('error', 'Selected food truck not found.');
      return;
    }

    setBusyAction('create_shift');
    try {
      await ghostNetworkService.createGhostShiftAndLog({
        truckId: selectedTruck.id,
        truckName: selectedTruck.name,
        truckCuisine: selectedTruck.cuisine,
        isGhostTruck: Boolean(selectedTruck.isGhost || selectedTruck.ownerId === 'GHOST_UNCLAIMED'),
        locationId: shiftBuilderLocation.id,
        locationName: shiftBuilderLocation.name,
        locationAddress: shiftBuilderLocation.address,
        city: shiftBuilderLocation.city || 'Seattle',
        state: shiftBuilderLocation.state || 'WA',
        date: shiftForm.date,
        startTime: shiftForm.startTime,
        endTime: shiftForm.endTime,
        spotNumber: parseInt(shiftForm.spotNumber, 10) || 1,
        notes: shiftForm.notes || `Scheduled at ${shiftBuilderLocation.name}`,
        sourceType: 'manual_ghost_shift',
        recordedByUid: currentUserUid,
        recordedByEmail: currentUserEmail
      });

      showNotice(
        'success',
        `Scheduled "${selectedTruck.name}" at "${shiftBuilderLocation.name}" on ${shiftForm.date} and recorded in Booking Archive.`
      );
      setShiftForm(prev => ({ ...prev, notes: '' }));
      await onRefreshPlatformData();
      await loadClaimsAndHistory();
    } catch (err: any) {
      showNotice('error', err?.message || 'Failed to create shift.');
    } finally {
      setBusyAction(null);
    }
  };

  // ---------------------------------------------------------------------------
  // HANDLERS: SCHEDULED SHIFTS DRILL-DOWN & MANAGEMENT MODAL
  // ---------------------------------------------------------------------------
  const openShiftDrilldownForLocation = (loc: Location) => {
    setShiftDrilldownTarget({ mode: 'location', location: loc });
    setDrilldownTimeFilter('all');
    setDrilldownStatusFilter('ALL');
    setDrilldownSearch('');
    setEditingShiftId(null);
    setShowInlineAddShift(false);
    setInlineAddShiftForm({
      truckId: trucks[0]?.id || '',
      locationId: loc.id,
      date: new Date().toISOString().split('T')[0],
      startTime: '11:00',
      endTime: '14:30',
      spotNumber: '1',
      status: 'confirmed',
      notes: ''
    });
  };

  const openShiftDrilldownForTruck = (truck: Truck) => {
    setShiftDrilldownTarget({ mode: 'truck', truck });
    setDrilldownTimeFilter('all');
    setDrilldownStatusFilter('ALL');
    setDrilldownSearch('');
    setEditingShiftId(null);
    setShowInlineAddShift(false);
    setInlineAddShiftForm({
      truckId: truck.id,
      locationId: locations[0]?.id || '',
      date: new Date().toISOString().split('T')[0],
      startTime: '11:00',
      endTime: '14:30',
      spotNumber: '1',
      status: 'confirmed',
      notes: ''
    });
  };

  const handleCreateDrilldownShift = async (e: React.FormEvent) => {
    e.preventDefault();
    const targetTruckId =
      shiftDrilldownTarget?.mode === 'truck'
        ? shiftDrilldownTarget.truck.id
        : inlineAddShiftForm.truckId;
    const targetLocId =
      shiftDrilldownTarget?.mode === 'location'
        ? shiftDrilldownTarget.location.id
        : inlineAddShiftForm.locationId;

    const selectedTruck = trucks.find(t => t.id === targetTruckId);
    const selectedLoc = locations.find(l => l.id === targetLocId);

    if (!selectedTruck || !selectedLoc || !inlineAddShiftForm.date) {
      showNotice('error', 'Please select a valid food truck, location hub, and date.');
      return;
    }

    setBusyAction('create_drilldown_shift');
    try {
      const created = await ghostNetworkService.createGhostShiftAndLog({
        truckId: selectedTruck.id,
        truckName: selectedTruck.name,
        truckCuisine: selectedTruck.cuisine,
        isGhostTruck: Boolean(selectedTruck.isGhost || selectedTruck.ownerId === 'GHOST_UNCLAIMED'),
        locationId: selectedLoc.id,
        locationName: selectedLoc.name,
        locationAddress: selectedLoc.address,
        city: selectedLoc.city || selectedTruck.city || 'Seattle',
        state: selectedLoc.state || selectedTruck.state || 'WA',
        date: inlineAddShiftForm.date,
        startTime: inlineAddShiftForm.startTime || '11:00',
        endTime: inlineAddShiftForm.endTime || '14:30',
        spotNumber: parseInt(inlineAddShiftForm.spotNumber, 10) || 1,
        notes: inlineAddShiftForm.notes || `Scheduled at ${selectedLoc.name}`,
        sourceType: 'manual_ghost_shift',
        recordedByUid: currentUserUid,
        recordedByEmail: currentUserEmail
      });

      if (inlineAddShiftForm.status && inlineAddShiftForm.status !== 'confirmed') {
        await ghostNetworkService.updateManagedShift(created.scheduleId, {
          status: inlineAddShiftForm.status,
          historyId: created.historyId
        });
      }

      showNotice(
        'success',
        `Added shift for "${selectedTruck.name}" at "${selectedLoc.name}" on ${inlineAddShiftForm.date}.`
      );
      setInlineAddShiftForm(prev => ({ ...prev, notes: '' }));
      setShowInlineAddShift(false);
      await onRefreshPlatformData();
      await loadClaimsAndHistory();
    } catch (err: any) {
      showNotice('error', err?.message || 'Failed to schedule shift.');
    } finally {
      setBusyAction(null);
    }
  };

  const handleQuickUpdateShiftField = async (
    item: (typeof allUnifiedShifts)[number],
    updates: { status?: Schedule['status']; spotNumber?: number }
  ) => {
    setBusyAction(`quick_shift_${item.scheduleId}`);
    try {
      await ghostNetworkService.updateManagedShift(item.scheduleId, {
        ...updates,
        truckId: item.truckId,
        truckName: item.truckName,
        truckCuisine: item.truckCuisine,
        locationId: item.locationId,
        locationName: item.locationName,
        locationAddress: item.locationAddress,
        city: item.city,
        state: item.state,
        date: item.date,
        startTime: item.startTime,
        endTime: item.endTime,
        notes: item.notes,
        historyId: item.historyId
      });
      showNotice(
        'success',
        updates.status
          ? `Updated shift status to "${updates.status.toUpperCase()}" for ${item.truckName}.`
          : `Reassigned ${item.truckName} to Stall #${updates.spotNumber}.`
      );
      await onRefreshPlatformData();
      await loadClaimsAndHistory();
    } catch (err: any) {
      showNotice('error', err?.message || 'Failed to update shift.');
    } finally {
      setBusyAction(null);
    }
  };

  const handleStartEditShift = (item: (typeof allUnifiedShifts)[number]) => {
    setEditingShiftId(item.scheduleId);
    setEditShiftForm({
      scheduleId: item.scheduleId,
      historyId: item.historyId,
      truckId: item.truckId,
      locationId: item.locationId,
      date: item.date,
      startTime: item.startTime || '11:00',
      endTime: item.endTime || '14:30',
      spotNumber: String(item.spotNumber || 1),
      status: item.status || 'confirmed',
      notes: item.notes || ''
    });
  };

  const handleSaveEditedShift = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingShiftId) return;

    const selectedTruck = trucks.find(t => t.id === editShiftForm.truckId);
    const selectedLoc = locations.find(l => l.id === editShiftForm.locationId);

    setBusyAction(`save_edit_${editingShiftId}`);
    try {
      await ghostNetworkService.updateManagedShift(editingShiftId, {
        truckId: editShiftForm.truckId,
        truckName: selectedTruck?.name || 'Food Truck',
        truckCuisine: selectedTruck?.cuisine || 'Street Food',
        locationId: editShiftForm.locationId,
        locationName: selectedLoc?.name || 'Location Hub',
        locationAddress: selectedLoc?.address || '',
        city: selectedLoc?.city || selectedTruck?.city || 'Seattle',
        state: selectedLoc?.state || selectedTruck?.state || 'WA',
        date: editShiftForm.date,
        startTime: editShiftForm.startTime,
        endTime: editShiftForm.endTime,
        spotNumber: parseInt(editShiftForm.spotNumber, 10) || 1,
        status: editShiftForm.status,
        notes: editShiftForm.notes,
        historyId: editShiftForm.historyId
      });

      showNotice('success', 'Shift details updated.');
      setEditingShiftId(null);
      await onRefreshPlatformData();
      await loadClaimsAndHistory();
    } catch (err: any) {
      showNotice('error', err?.message || 'Failed to save shift changes.');
    } finally {
      setBusyAction(null);
    }
  };

  const handleDeleteManagedShift = async (item: (typeof allUnifiedShifts)[number]) => {
    setBusyAction(`delete_shift_${item.scheduleId}`);
    try {
      await ghostNetworkService.deleteManagedShift(item.scheduleId, item.historyId);
      showNotice('success', `Removed shift for "${item.truckName}" on ${item.date}.`);
      if (editingShiftId === item.scheduleId) {
        setEditingShiftId(null);
      }
      await onRefreshPlatformData();
      await loadClaimsAndHistory();
    } catch (err: any) {
      showNotice('error', err?.message || 'Failed to delete shift.');
    } finally {
      setBusyAction(null);
    }
  };

  const handleFetchAndSyncIcal = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!icalTargetLocation) return;

    setBusyAction('sync_ical');
    try {
      let icsContent = icalRawTextInput.trim();

      if (!icsContent && icalFeedUrlInput.trim()) {
        const res = await fetch(icalFeedUrlInput.trim());
        if (!res.ok) {
          throw new Error(`Could not fetch iCal URL directly (HTTP ${res.status}). Paste the .ics content below.`);
        }
        icsContent = await res.text();
      }

      if (!icsContent) {
        throw new Error('Provide an iCal (.ics) URL or paste raw VEVENT calendar content.');
      }

      const result = await ghostNetworkService.importIcalEventsToLocation({
        location: icalTargetLocation,
        icsText: icsContent,
        existingTrucks: trucks,
        autoCreateMissingTrucks: autoCreateTrucksFromIcal,
        adminUid: currentUserUid,
        adminEmail: currentUserEmail
      });

      showNotice(
        'success',
        `Imported ${result.shiftsCreated} shifts (${result.newTrucksCreated} new Ghost Trucks created) for "${icalTargetLocation.name}".`
      );
      setIcalTargetLocation(null);
      setIcalRawTextInput('');
      await onRefreshPlatformData();
      await loadClaimsAndHistory();
    } catch (err: any) {
      showNotice('error', err?.message || 'iCal import failed.');
    } finally {
      setBusyAction(null);
    }
  };

  const loadSampleIcsForLocation = (loc: Location) => {
    const today = new Date();
    const d1 = new Date(today);
    d1.setDate(today.getDate() + 1);
    const d2 = new Date(today);
    d2.setDate(today.getDate() + 2);
    const fmt = (d: Date) => d.toISOString().split('T')[0].replace(/-/g, '');

    const sampleTruck1 = trucks[0]?.name || 'Marination Mobile (Ma Kai)';
    const sampleTruck2 = trucks[1]?.name || 'Where Ya At Matt';

    const sampleIcs = [
      'BEGIN:VCALENDAR',
      'VERSION:2.0',
      'PRODID:-//FoodTruckNetwork//PublicSchedule//EN',
      'BEGIN:VEVENT',
      `UID:sample_1_${Date.now()}@foodtrucks`,
      `DTSTART:${fmt(d1)}T110000`,
      `DTEND:${fmt(d1)}T143000`,
      `SUMMARY:${sampleTruck1} at ${loc.name}`,
      `DESCRIPTION:Lunch rotation at ${loc.name}`,
      `LOCATION:${loc.address}`,
      'END:VEVENT',
      'BEGIN:VEVENT',
      `UID:sample_2_${Date.now()}@foodtrucks`,
      `DTSTART:${fmt(d2)}T110000`,
      `DTEND:${fmt(d2)}T150000`,
      `SUMMARY:${sampleTruck2} at ${loc.name}`,
      `DESCRIPTION:Midday food truck pod schedule`,
      `LOCATION:${loc.address}`,
      'END:VEVENT',
      'END:VCALENDAR'
    ].join('\n');

    setIcalRawTextInput(sampleIcs);
  };

  // ---------------------------------------------------------------------------
  // HANDLERS: SPREADSHEET & GOOGLE SHEET IMPORTER
  // ---------------------------------------------------------------------------
  const autoMapColumns = (headers: string[], targetType: 'trucks' | 'locations') => {
    const nextMap: Record<string, string> = {};
    const lowerHeaders = headers.map(h => ({ raw: h, lower: h.toLowerCase().trim() }));

    const findMatch = (keywords: string[]) => {
      const hit = lowerHeaders.find(h => keywords.some(k => h.lower.includes(k)));
      return hit ? hit.raw : '';
    };

    if (targetType === 'trucks') {
      nextMap.name = findMatch(['truck name', 'name', 'vendor', 'business', 'truck']);
      nextMap.cuisine = findMatch(['cuisine', 'category', 'food type', 'type', 'style']);
      nextMap.city = findMatch(['city', 'metro', 'town']);
      nextMap.state = findMatch(['state', 'province', 'st']);
      nextMap.priceCategory = findMatch(['price', 'tier', 'cost']);
      nextMap.description = findMatch(['description', 'bio', 'about', 'menu', 'summary']);
      nextMap.phone = findMatch(['phone', 'tel', 'contact', 'mobile']);
      nextMap.website = findMatch(['website', 'url', 'link', 'site']);
      nextMap.instagram = findMatch(['instagram', 'ig', 'social']);
      nextMap.scheduledLocationName = findMatch(['location', 'hub', 'pod', 'spot', 'venue']);
      nextMap.scheduledDate = findMatch(['date', 'schedule date', 'shift date', 'day']);
      nextMap.scheduledStartTime = findMatch(['start', 'open']);
      nextMap.scheduledEndTime = findMatch(['end', 'close']);
    } else {
      nextMap.name = findMatch(['location name', 'hub', 'name', 'venue', 'pod', 'property']);
      nextMap.address = findMatch(['address', 'street', 'location']);
      nextMap.city = findMatch(['city', 'town']);
      nextMap.state = findMatch(['state', 'st']);
      nextMap.zipCode = findMatch(['zip', 'postal']);
      nextMap.latitude = findMatch(['lat', 'latitude']);
      nextMap.longitude = findMatch(['lng', 'lon', 'longitude']);
      nextMap.operatingHours = findMatch(['hours', 'operating', 'schedule', 'time']);
      nextMap.externalScheduleUrl = findMatch(['schedule url', 'website', 'link', 'url']);
      nextMap.publicCalendarEmbedUrl = findMatch(['google calendar', 'calendar', 'embed']);
      nextMap.icalFeedUrl = findMatch(['ical', 'ics', 'feed']);
    }

    setColumnMap(nextMap);
  };

  const handleParseTextInput = (text: string, targetType = importTargetType) => {
    setRawSpreadsheetText(text);
    const { headers, rows } = parseSpreadsheetRows(text);
    setParsedHeaders(headers);
    setParsedRows(rows);
    if (headers.length > 0) {
      autoMapColumns(headers, targetType);
    }
  };

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (ev) => {
      const content = String(ev.target?.result || '');
      handleParseTextInput(content, importTargetType);
      showNotice('success', `Loaded ${file.name} for column mapping.`);
    };
    reader.onerror = () => {
      showNotice('error', 'Failed to read spreadsheet file.');
    };
    reader.readAsText(file);
  };

  const handleFetchGoogleSheet = async () => {
    if (!googleSheetUrl.trim()) {
      showNotice('error', 'Paste a public Google Sheet URL first.');
      return;
    }
    setBusyAction('fetch_gsheet');
    try {
      const csvUrl = normalizeGoogleSheetToCsvUrl(googleSheetUrl);
      const res = await fetch(csvUrl);
      if (!res.ok) {
        throw new Error(
          `Could not fetch Google Sheet (HTTP ${res.status}). Make sure the sheet is shared as "Anyone with the link can view".`
        );
      }
      const csvText = await res.text();
      handleParseTextInput(csvText, importTargetType);
      showNotice('success', 'Successfully fetched rows from Google Sheet.');
    } catch (err: any) {
      showNotice('error', err?.message || 'Failed to load Google Sheet.');
    } finally {
      setBusyAction(null);
    }
  };

  const loadSampleSpreadsheet = (targetType: 'trucks' | 'locations') => {
    setImportTargetType(targetType);
    const tomorrow = new Date(Date.now() + 86400000).toISOString().split('T')[0];
    if (targetType === 'trucks') {
      const sample = [
        'Truck Name,Cuisine,City,State,Price,Website,Instagram,Phone,Description,Location Name,Schedule Date,Start Time,End Time',
        `"Off The Rez Native Kitchen","Native American Tacos & Frybread","Seattle","WA","$$","https://offthereztruck.com","offtherez","(206) 555-0142","Handmade sweet & savory Indian frybread tacos braised bison and pulled pork","Westlake Park Food Truck Plaza","${tomorrow}","11:00","14:30"`,
        `"El Camión Seattle","Authentic Mexican Street Tacos","Seattle","WA","$","https://elcamionseattle.com","elcamionseattle","(206) 555-0188","Slow-cooked carnitas, mole negro burritos, and fresh ceviche tostadas","South Lake Union Discovery Center Pod","${tomorrow}","11:00","14:30"`,
        `"Kurbside Guerilla Grill","Filipino-Hawaiian BBQ","Austin","TX","$$","https://guerillagrill.example.com","guerillagrillatx","(512) 555-0164","Char-grilled chicken adobo bowls, lumpia, and garlic fried rice","The Picnic Barton Springs Food Trailer Park","${tomorrow}","11:30","15:00"`,
        `"Lobsterdamus Coastal Grill","Maine & Wild Caught Lobster","Los Angeles","CA","$$$","https://lobsterdamus.com","lobsterdamus","(323) 555-0190","Mesquite-grilled wild lobster nachos, garlic noodles, and buttered rolls","Wilshire Miracle Mile Food Truck Row (LACMA)","${tomorrow}","11:00","15:00"`
      ].join('\n');
      handleParseTextInput(sample, 'trucks');
    } else {
      const sample = [
        'Location Name,Address,City,State,Zip,Latitude,Longitude,Operating Hours,Schedule URL',
        '"Ballard Brewery District Truck Row","5300 17th Ave NW, Seattle, WA 98107","Seattle","WA","98107","47.6672","-122.3788","12:00 PM - 9:00 PM","https://www.seattlefoodtruck.com"',
        '"Domain NORTHSIDE Lawn Pod","11821 Rock Rose Ave, Austin, TX 78758","Austin","TX","78758","30.4021","-97.7245","11:00 AM - 10:00 PM","https://www.domainnorthside.com"',
        '"Venice Abbot Kinney First Friday Lot","1300 Abbot Kinney Blvd, Venice, CA 90291","Los Angeles","CA","90291","33.9912","-118.4682","5:00 PM - 10:00 PM","https://abbotkinneyblvd.com"'
      ].join('\n');
      handleParseTextInput(sample, 'locations');
    }
  };

  const handleRunBatchSpreadsheetImport = async () => {
    if (parsedRows.length === 0) {
      showNotice('error', 'No parsed spreadsheet rows to import.');
      return;
    }

    setBusyAction('batch_import');
    try {
      if (importTargetType === 'trucks') {
        const nameCol = columnMap.name;
        if (!nameCol) {
          throw new Error('Please map the "Truck Name" column before importing.');
        }

        const existingByName = new Map(trucks.map(t => [t.name.toLowerCase().trim(), t]));
        const locByName = new Map(locations.map(l => [l.name.toLowerCase().trim(), l]));

        let createdTrucks = 0;
        let createdShifts = 0;

        for (const row of parsedRows) {
          const rawName = (row[nameCol] || '').trim();
          if (!rawName) continue;

          const cuisine = (row[columnMap.cuisine] || 'Street Food').trim();
          const city = (row[columnMap.city] || 'Seattle').trim();
          const state = (row[columnMap.state] || 'WA').trim();
          const priceCategory = (row[columnMap.priceCategory] || '$$').trim();
          const description = (row[columnMap.description] || '').trim();
          const phone = (row[columnMap.phone] || '').trim();
          const website = (row[columnMap.website] || '').trim();
          const instagram = (row[columnMap.instagram] || '').trim();

          let targetTruck = existingByName.get(rawName.toLowerCase());
          let truckId = targetTruck?.id || '';

          if (!truckId) {
            truckId = await ghostNetworkService.createGhostTruck({
              name: rawName,
              cuisine,
              city,
              state,
              priceCategory,
              description,
              phone,
              website,
              instagram,
              ghostSource: googleSheetUrl ? 'google_sheet' : 'spreadsheet_import'
            });
            createdTrucks++;
            existingByName.set(rawName.toLowerCase(), {
              id: truckId,
              name: rawName,
              cuisine,
              description,
              city,
              state,
              ownerId: 'GHOST_UNCLAIMED',
              isGhost: true,
              createdAt: new Date().toISOString() as any,
              updatedAt: new Date().toISOString() as any
            });
          }

          // Optional schedule creation if spreadsheet row includes Location Name + Date
          const schedLocName = (row[columnMap.scheduledLocationName] || '').trim();
          const schedDate = (row[columnMap.scheduledDate] || '').trim();
          if (schedLocName && schedDate && truckId) {
            let matchedLoc = locByName.get(schedLocName.toLowerCase());
            let locId = matchedLoc?.id || '';
            if (!locId) {
              locId = await ghostNetworkService.createGhostLocation({
                name: schedLocName,
                address: `${city}, ${state}`,
                city,
                state,
                ghostSource: 'spreadsheet_import'
              });
              locByName.set(schedLocName.toLowerCase(), {
                id: locId,
                name: schedLocName,
                address: `${city}, ${state}`,
                city,
                state,
                createdAt: new Date().toISOString() as any,
                updatedAt: new Date().toISOString() as any
              });
            }

            await ghostNetworkService.createGhostShiftAndLog({
              truckId,
              truckName: rawName,
              truckCuisine: cuisine,
              isGhostTruck: true,
              locationId: locId,
              locationName: schedLocName,
              locationAddress: matchedLoc?.address || `${city}, ${state}`,
              city,
              state,
              date: schedDate,
              startTime: (row[columnMap.scheduledStartTime] || '11:00').trim(),
              endTime: (row[columnMap.scheduledEndTime] || '14:30').trim(),
              notes: 'Imported via Spreadsheet Bulk Importer',
              sourceType: 'spreadsheet_import',
              recordedByUid: currentUserUid,
              recordedByEmail: currentUserEmail
            });
            createdShifts++;
          }
        }

        showNotice(
          'success',
          `Batch Import Complete: Added ${createdTrucks} Ghost Trucks and ${createdShifts} scheduled stops.`
        );
      } else {
        const nameCol = columnMap.name;
        if (!nameCol) {
          throw new Error('Please map the "Location Name" column before importing.');
        }

        const existingLocs = new Set(locations.map(l => l.name.toLowerCase().trim()));
        let createdLocs = 0;

        for (const row of parsedRows) {
          const rawName = (row[nameCol] || '').trim();
          if (!rawName || existingLocs.has(rawName.toLowerCase())) continue;

          const city = (row[columnMap.city] || 'Seattle').trim();
          const state = (row[columnMap.state] || 'WA').trim();
          const address = (row[columnMap.address] || `${city}, ${state}`).trim();

          await ghostNetworkService.createGhostLocation({
            name: rawName,
            address,
            city,
            state,
            zipCode: (row[columnMap.zipCode] || '').trim(),
            latitude: parseFloat(row[columnMap.latitude]) || 47.6114,
            longitude: parseFloat(row[columnMap.longitude]) || -122.3375,
            operatingHours: (row[columnMap.operatingHours] || '11:00 AM - 3:00 PM').trim(),
            externalScheduleUrl: (row[columnMap.externalScheduleUrl] || '').trim(),
            publicCalendarEmbedUrl: (row[columnMap.publicCalendarEmbedUrl] || '').trim(),
            icalFeedUrl: (row[columnMap.icalFeedUrl] || '').trim(),
            ghostSource: googleSheetUrl ? 'google_sheet' : 'spreadsheet_import'
          });
          existingLocs.add(rawName.toLowerCase());
          createdLocs++;
        }

        showNotice('success', `Batch Import Complete: Added ${createdLocs} Ghost Locations.`);
      }

      await onRefreshPlatformData();
      await loadClaimsAndHistory();
    } catch (err: any) {
      showNotice('error', err?.message || 'Batch import failed.');
    } finally {
      setBusyAction(null);
    }
  };

  // ---------------------------------------------------------------------------
  // HANDLERS: MAJOR CITY SEEDER
  // ---------------------------------------------------------------------------
  const handleSeedCityPack = async (packId: string) => {
    setBusyAction(`seed_${packId}`);
    try {
      const res = await ghostNetworkService.seedMajorCityPack(
        packId,
        trucks,
        locations,
        currentUserEmail
      );
      showNotice(
        'success',
        `Seeded ${res.locationsAdded} Ghost Locations, ${res.trucksAdded} Ghost Trucks, and ${res.shiftsAdded} schedules.`
      );
      await onRefreshPlatformData();
      await loadClaimsAndHistory();
    } catch (err: any) {
      showNotice('error', err?.message || 'Failed to seed city pack.');
    } finally {
      setBusyAction(null);
    }
  };

  const handleSeedAllCities = async () => {
    setBusyAction('seed_all_cities');
    try {
      let totalLocs = 0;
      let totalTrucks = 0;
      let totalShifts = 0;

      for (const pack of MAJOR_CITIES_GHOST_PACKS) {
        const res = await ghostNetworkService.seedMajorCityPack(
          pack.id,
          trucks,
          locations,
          currentUserEmail
        );
        totalLocs += res.locationsAdded;
        totalTrucks += res.trucksAdded;
        totalShifts += res.shiftsAdded;
      }

      showNotice(
        'success',
        `Seeded all 8 US Metro Packs: +${totalLocs} Locations, +${totalTrucks} Trucks, and +${totalShifts} schedules.`
      );
      await onRefreshPlatformData();
      await loadClaimsAndHistory();
    } catch (err: any) {
      showNotice('error', err?.message || 'Failed to seed all cities.');
    } finally {
      setBusyAction(null);
    }
  };

  // ---------------------------------------------------------------------------
  // HANDLERS: CLAIM APPROVALS, VERIFICATION CHECKLIST & ARCHIVAL HISTORY
  // ---------------------------------------------------------------------------
  const findMatchedUserForClaim = (claim: GhostClaimRequest): UserProfile | undefined => {
    if (!users || users.length === 0) return undefined;
    if (claim.assignedOwnerUid) {
      const byAssigned = users.find(u => u.uid === claim.assignedOwnerUid);
      if (byAssigned) return byAssigned;
    }
    if (claim.claimantUid && claim.claimantUid !== 'guest_claimant') {
      const byUid = users.find(u => u.uid === claim.claimantUid);
      if (byUid) return byUid;
    }
    if (claim.claimantEmail) {
      const emailLower = claim.claimantEmail.trim().toLowerCase();
      return users.find(u => (u.email || '').trim().toLowerCase() === emailLower);
    }
    return undefined;
  };

  const getChecklistScore = (checklist?: GhostClaimVerificationChecklist): number => {
    if (!checklist) return 0;
    let score = 0;
    if (checklist.emailVerified) score += 1;
    if (checklist.proofUrlVerified) score += 1;
    if (checklist.permitVerified) score += 1;
    if (checklist.phoneVerified) score += 1;
    return score;
  };

  const filteredClaims = useMemo(() => {
    const priorityRank: Record<string, number> = { urgent: 3, high: 2, normal: 1 };
    return claimRequests
      .filter(c => {
        if (claimStatusFilter !== 'all' && c.status !== claimStatusFilter) return false;
        if (claimTargetTypeFilter !== 'ALL' && c.targetType !== claimTargetTypeFilter) return false;
        const p = c.priority || 'normal';
        if (claimPriorityFilter !== 'ALL' && p !== claimPriorityFilter) return false;

        if (claimSearchQuery.trim()) {
          const q = claimSearchQuery.toLowerCase();
          const hay = [
            c.targetName,
            c.targetCity,
            c.claimantName,
            c.claimantEmail,
            c.claimantPhone,
            c.verificationProofUrl,
            c.permitNumber,
            c.instagramOrSocial,
            c.notes
          ]
            .filter(Boolean)
            .join(' ')
            .toLowerCase();
          if (!hay.includes(q)) return false;
        }
        return true;
      })
      .sort((a, b) => {
        if (claimSortOrder === 'priority') {
          const diff = (priorityRank[b.priority || 'normal'] || 1) - (priorityRank[a.priority || 'normal'] || 1);
          if (diff !== 0) return diff;
        }
        const timeA = a.createdAt ? new Date(a.createdAt).getTime() || 0 : 0;
        const timeB = b.createdAt ? new Date(b.createdAt).getTime() || 0 : 0;
        return claimSortOrder === 'oldest' ? timeA - timeB : timeB - timeA;
      });
  }, [claimRequests, claimStatusFilter, claimTargetTypeFilter, claimPriorityFilter, claimSearchQuery, claimSortOrder]);

  const handleToggleChecklistItem = async (
    claim: GhostClaimRequest,
    key: keyof GhostClaimVerificationChecklist
  ) => {
    const current = claim.verificationChecklist || {
      emailVerified: false,
      proofUrlVerified: false,
      permitVerified: false,
      phoneVerified: false
    };
    const nextChecklist: GhostClaimVerificationChecklist = {
      ...current,
      [key]: !current[key]
    };

    try {
      await ghostNetworkService.updateClaimMetadata(claim.id, {
        verificationChecklist: nextChecklist
      });
      setClaimRequests(prev =>
        prev.map(c => (c.id === claim.id ? { ...c, verificationChecklist: nextChecklist } : c))
      );
      if (inspectingClaim?.id === claim.id) {
        setInspectingClaim(prev => (prev ? { ...prev, verificationChecklist: nextChecklist } : null));
      }
    } catch (err: any) {
      showNotice('error', err?.message || 'Failed to update verification checklist.');
    }
  };

  const handleChangeClaimPriority = async (
    claim: GhostClaimRequest,
    priority: 'normal' | 'high' | 'urgent'
  ) => {
    try {
      await ghostNetworkService.updateClaimMetadata(claim.id, { priority });
      setClaimRequests(prev => prev.map(c => (c.id === claim.id ? { ...c, priority } : c)));
      if (inspectingClaim?.id === claim.id) {
        setInspectingClaim(prev => (prev ? { ...prev, priority } : null));
      }
    } catch (err: any) {
      showNotice('error', err?.message || 'Failed to update claim priority.');
    }
  };

  const handleApproveClaim = async (claim: GhostClaimRequest) => {
    setBusyAction(`approve_${claim.id}`);
    try {
      const matchedUser = findMatchedUserForClaim(claim);
      const overrideUid =
        claimAssignedUidMap[claim.id] ||
        claim.assignedOwnerUid ||
        matchedUser?.uid ||
        (claim.claimantUid && claim.claimantUid !== 'guest_claimant' ? claim.claimantUid : currentUserUid);
      const transferSchedules =
        claimTransferSchedulesMap[claim.id] !== undefined ? claimTransferSchedulesMap[claim.id] : true;

      await ghostNetworkService.approveClaimRequest(
        claim,
        currentUserUid,
        currentUserEmail,
        claimReviewNotes[claim.id] || 'Verified and approved by Super Admin',
        {
          overrideTargetUid: overrideUid,
          transferSchedules,
          verificationChecklist: claim.verificationChecklist
        }
      );
      showNotice(
        'success',
        `Approved claim for "${claim.targetName}". Listing converted to Verified and linked to ${claim.claimantEmail}.`
      );
      setSelectedClaimIds(prev => prev.filter(id => id !== claim.id));
      await onRefreshPlatformData();
      await loadClaimsAndHistory();
      if (inspectingClaim?.id === claim.id) setInspectingClaim(null);
    } catch (err: any) {
      showNotice('error', err?.message || 'Failed to approve claim.');
    } finally {
      setBusyAction(null);
    }
  };

  const handleRejectClaim = async (claim: GhostClaimRequest) => {
    setBusyAction(`reject_${claim.id}`);
    try {
      await ghostNetworkService.rejectClaimRequest(
        claim,
        currentUserUid,
        currentUserEmail,
        claimReviewNotes[claim.id] || 'Verification proof insufficient',
        claim.verificationChecklist
      );
      showNotice('success', `Declined claim request for "${claim.targetName}".`);
      setSelectedClaimIds(prev => prev.filter(id => id !== claim.id));
      await onRefreshPlatformData();
      await loadClaimsAndHistory();
      if (inspectingClaim?.id === claim.id) setInspectingClaim(null);
    } catch (err: any) {
      showNotice('error', err?.message || 'Failed to reject claim.');
    } finally {
      setBusyAction(null);
    }
  };

  const handleRequestMoreInfoClaim = async (claim: GhostClaimRequest) => {
    setBusyAction(`needs_info_${claim.id}`);
    try {
      const note =
        claimReviewNotes[claim.id] ||
        'Please provide a copy of your Health Permit / Business License or reply from your official business email domain.';
      await ghostNetworkService.requestMoreInfoOnClaim(
        claim,
        currentUserUid,
        currentUserEmail,
        note,
        claim.verificationChecklist
      );
      showNotice('success', `Marked "${claim.targetName}" claim as Needs Info and logged follow-up note.`);
      await loadClaimsAndHistory();
      if (inspectingClaim?.id === claim.id) {
        setInspectingClaim(prev => (prev ? { ...prev, status: 'needs_info', reviewNotes: note } : null));
      }
    } catch (err: any) {
      showNotice('error', err?.message || 'Failed to request more info.');
    } finally {
      setBusyAction(null);
    }
  };

  const handleRevokeApprovedClaim = async (claim: GhostClaimRequest) => {
    setBusyAction(`revoke_${claim.id}`);
    try {
      await ghostNetworkService.revokeClaimRequest(
        claim,
        currentUserUid,
        currentUserEmail,
        claimReviewNotes[claim.id] || 'Ownership revoked by Super Admin; listing reverted to Ghost Network.'
      );
      showNotice('success', `Revoked ownership for "${claim.targetName}" and reverted listing to Ghost status.`);
      await onRefreshPlatformData();
      await loadClaimsAndHistory();
      if (inspectingClaim?.id === claim.id) setInspectingClaim(null);
    } catch (err: any) {
      showNotice('error', err?.message || 'Failed to revoke claim.');
    } finally {
      setBusyAction(null);
    }
  };

  const handleDeleteClaim = async (claim: GhostClaimRequest) => {
    setBusyAction(`delete_claim_${claim.id}`);
    try {
      await ghostNetworkService.deleteClaimRequest(claim.id);
      showNotice('success', `Removed claim record for "${claim.targetName}".`);
      setSelectedClaimIds(prev => prev.filter(id => id !== claim.id));
      await loadClaimsAndHistory();
      if (inspectingClaim?.id === claim.id) setInspectingClaim(null);
    } catch (err: any) {
      showNotice('error', err?.message || 'Failed to delete claim.');
    } finally {
      setBusyAction(null);
    }
  };

  const handleBulkClaimAction = async (action: 'approve' | 'reject' | 'needs_info') => {
    const targets = claimRequests.filter(c => selectedClaimIds.includes(c.id));
    if (targets.length === 0) return;

    setBusyAction(`bulk_${action}`);
    try {
      for (const claim of targets) {
        if (action === 'approve') {
          const matchedUser = findMatchedUserForClaim(claim);
          const overrideUid =
            claimAssignedUidMap[claim.id] ||
            claim.assignedOwnerUid ||
            matchedUser?.uid ||
            (claim.claimantUid && claim.claimantUid !== 'guest_claimant' ? claim.claimantUid : currentUserUid);
          await ghostNetworkService.approveClaimRequest(
            claim,
            currentUserUid,
            currentUserEmail,
            claimReviewNotes[claim.id] || 'Batch approved by Super Admin',
            { overrideTargetUid: overrideUid, transferSchedules: true }
          );
        } else if (action === 'reject') {
          await ghostNetworkService.rejectClaimRequest(
            claim,
            currentUserUid,
            currentUserEmail,
            claimReviewNotes[claim.id] || 'Batch declined by Super Admin'
          );
        } else if (action === 'needs_info') {
          await ghostNetworkService.requestMoreInfoOnClaim(
            claim,
            currentUserUid,
            currentUserEmail,
            claimReviewNotes[claim.id] || 'Additional verification documentation requested by Super Admin'
          );
        }
      }
      showNotice('success', `Completed batch "${action}" across ${targets.length} claim(s).`);
      setSelectedClaimIds([]);
      await onRefreshPlatformData();
      await loadClaimsAndHistory();
    } catch (err: any) {
      showNotice('error', err?.message || 'Batch claim action failed.');
    } finally {
      setBusyAction(null);
    }
  };

  const handleAddDossierAuditNote = async (claim: GhostClaimRequest) => {
    if (!dossierAuditNoteInput.trim()) return;
    const newEntry = {
      timestamp: new Date().toISOString(),
      adminEmail: currentUserEmail,
      action: 'ADMIN_AUDIT_NOTE',
      note: dossierAuditNoteInput.trim()
    };
    const nextLog = [...(claim.adminCommunicationLog || []), newEntry];
    try {
      await ghostNetworkService.updateClaimMetadata(claim.id, {
        adminCommunicationLog: nextLog,
        reviewNotes: dossierAuditNoteInput.trim()
      });
      setDossierAuditNoteInput('');
      setClaimRequests(prev =>
        prev.map(c =>
          c.id === claim.id
            ? { ...c, adminCommunicationLog: nextLog, reviewNotes: newEntry.note }
            : c
        )
      );
      setInspectingClaim(prev =>
        prev ? { ...prev, adminCommunicationLog: nextLog, reviewNotes: newEntry.note } : null
      );
      showNotice('success', 'Saved audit note to claim dossier.');
    } catch (err: any) {
      showNotice('error', err?.message || 'Could not save audit note.');
    }
  };

  const handleCreateManualClaim = async (e: React.FormEvent) => {
    e.preventDefault();
    const targetItem =
      manualClaimForm.targetType === 'truck'
        ? trucks.find(t => t.id === manualClaimForm.targetId)
        : locations.find(l => l.id === manualClaimForm.targetId);

    if (!targetItem) {
      showNotice('error', 'Please select a target Ghost Truck or Location.');
      return;
    }
    if (!manualClaimForm.claimantName.trim() || !manualClaimForm.claimantEmail.trim()) {
      showNotice('error', 'Claimant name and email are required.');
      return;
    }

    setBusyAction('create_manual_claim');
    try {
      const matchedUser = users.find(
        u => (u.email || '').trim().toLowerCase() === manualClaimForm.claimantEmail.trim().toLowerCase()
      );
      await ghostNetworkService.submitClaimRequest({
        targetType: manualClaimForm.targetType,
        targetId: targetItem.id,
        targetName: targetItem.name,
        targetCity: targetItem.city || 'Seattle',
        claimantUid: matchedUser?.uid || 'guest_claimant',
        claimantName: manualClaimForm.claimantName,
        claimantEmail: manualClaimForm.claimantEmail,
        claimantPhone: manualClaimForm.claimantPhone || '(206) 555-0100',
        businessRole: manualClaimForm.businessRole,
        verificationProofUrl:
          manualClaimForm.verificationProofUrl ||
          manualClaimForm.instagramOrSocial ||
          manualClaimForm.permitNumber ||
          'Logged by Super Admin',
        permitNumber: manualClaimForm.permitNumber,
        instagramOrSocial: manualClaimForm.instagramOrSocial,
        priority: manualClaimForm.priority,
        notes: manualClaimForm.notes
      });
      showNotice('success', `Logged ownership claim for "${targetItem.name}".`);
      setShowManualClaimModal(false);
      setManualClaimForm({
        targetType: 'truck',
        targetId: '',
        claimantName: '',
        claimantEmail: '',
        claimantPhone: '',
        businessRole: 'Food Truck Owner / Operator',
        verificationProofUrl: '',
        permitNumber: '',
        instagramOrSocial: '',
        priority: 'normal',
        notes: ''
      });
      await onRefreshPlatformData();
      await loadClaimsAndHistory();
    } catch (err: any) {
      showNotice('error', err?.message || 'Failed to log manual claim.');
    } finally {
      setBusyAction(null);
    }
  };

  const handleExportClaimsCsv = () => {
    if (filteredClaims.length === 0) {
      showNotice('error', 'No claims match current filters.');
      return;
    }
    const headers = [
      'Claim ID',
      'Status',
      'Priority',
      'Target Type',
      'Target Name',
      'City',
      'Claimant Name',
      'Role',
      'Email',
      'Phone',
      'Proof URL',
      'Permit #',
      'Social Handle',
      'Verification Score',
      'Reviewed By',
      'Reviewed At',
      'Review Notes'
    ];
    const rows = [
      headers.join(','),
      ...filteredClaims.map(c =>
        [
          `"${c.id}"`,
          `"${c.status}"`,
          `"${c.priority || 'normal'}"`,
          `"${c.targetType}"`,
          `"${(c.targetName || '').replace(/"/g, '""')}"`,
          `"${(c.targetCity || '').replace(/"/g, '""')}"`,
          `"${(c.claimantName || '').replace(/"/g, '""')}"`,
          `"${(c.businessRole || '').replace(/"/g, '""')}"`,
          `"${(c.claimantEmail || '').replace(/"/g, '""')}"`,
          `"${(c.claimantPhone || '').replace(/"/g, '""')}"`,
          `"${(c.verificationProofUrl || '').replace(/"/g, '""')}"`,
          `"${(c.permitNumber || '').replace(/"/g, '""')}"`,
          `"${(c.instagramOrSocial || '').replace(/"/g, '""')}"`,
          `"${getChecklistScore(c.verificationChecklist)}/4"`,
          `"${(c.reviewedByEmail || '').replace(/"/g, '""')}"`,
          `"${c.reviewedAt || ''}"`,
          `"${(c.reviewNotes || '').replace(/"/g, '""')}"`
        ].join(',')
      )
    ].join('\n');

    const blob = new Blob([rows], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `ownership_claims_queue_${new Date().toISOString().split('T')[0]}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleSyncPlatformSchedulesToArchive = async () => {
    setBusyAction('sync_archive');
    try {
      const added = await ghostNetworkService.syncExistingSchedulesToHistoryArchive(
        schedules,
        trucks,
        locations,
        currentUserEmail
      );
      showNotice('success', `Synced ${added} platform schedule entries into the permanent Booking History Archive.`);
      await loadClaimsAndHistory();
    } catch (err: any) {
      showNotice('error', err?.message || 'Failed to sync schedules to archive.');
    } finally {
      setBusyAction(null);
    }
  };

  const handleLogManualHistoryEntry = async (e: React.FormEvent) => {
    e.preventDefault();
    const t = trucks.find(item => item.id === manualHistoryForm.truckId);
    const l = locations.find(item => item.id === manualHistoryForm.locationId);
    if (!t || !l || !manualHistoryForm.date) {
      showNotice('error', 'Select a truck, location, and date.');
      return;
    }

    setBusyAction('manual_history');
    try {
      await ghostNetworkService.logBookingHistoryEntry({
        truckId: t.id,
        truckName: t.name,
        truckCuisine: t.cuisine,
        isGhostTruck: Boolean(t.isGhost),
        locationId: l.id,
        locationName: l.name,
        locationAddress: l.address,
        city: l.city || t.city || 'Seattle',
        state: l.state || t.state || 'WA',
        date: manualHistoryForm.date,
        startTime: manualHistoryForm.startTime,
        endTime: manualHistoryForm.endTime,
        timeSlot: `${manualHistoryForm.startTime} - ${manualHistoryForm.endTime}`,
        spotNumber: 1,
        sourceType: 'manual_ghost_shift',
        notes: manualHistoryForm.notes || 'Logged directly into Archival Booking Ledger',
        recordedByUid: currentUserUid,
        recordedByEmail: currentUserEmail
      });
      showNotice('success', `Logged archival booking record for "${t.name}" at "${l.name}".`);
      setShowAddHistoryModal(false);
      await loadClaimsAndHistory();
    } catch (err: any) {
      showNotice('error', err?.message || 'Failed to log archival record.');
    } finally {
      setBusyAction(null);
    }
  };

  const handleExportHistoryCsv = () => {
    if (filteredHistory.length === 0) {
      showNotice('error', 'No booking history records match your current filters.');
      return;
    }
    const headers = [
      'Date',
      'Start Time',
      'End Time',
      'Truck Name',
      'Cuisine',
      'Ghost Truck',
      'Location Name',
      'City',
      'State',
      'Source Type',
      'Notes'
    ];
    const csvRows = [
      headers.join(','),
      ...filteredHistory.map(h =>
        [
          `"${h.date || ''}"`,
          `"${h.startTime || ''}"`,
          `"${h.endTime || ''}"`,
          `"${(h.truckName || '').replace(/"/g, '""')}"`,
          `"${(h.truckCuisine || '').replace(/"/g, '""')}"`,
          `"${h.isGhostTruck ? 'Yes' : 'No'}"`,
          `"${(h.locationName || '').replace(/"/g, '""')}"`,
          `"${(h.city || '').replace(/"/g, '""')}"`,
          `"${(h.state || '').replace(/"/g, '""')}"`,
          `"${h.sourceType}"`,
          `"${(h.notes || '').replace(/"/g, '""')}"`
        ].join(',')
      )
    ].join('\n');

    const blob = new Blob([csvRows], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `truck_booking_history_archive_${new Date().toISOString().split('T')[0]}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-6">
      {/* Top Banner & Metrics Strip */}
      <div className="bg-slate-950 border border-slate-800 rounded-2xl p-6 text-white">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 pb-5 border-b border-slate-800">
          <div>
            <div className="text-xs text-amber-400 font-medium">
              Super Admin Expansion Studio · Community Presence & Archival Ledger
            </div>
            <h2 className="text-2xl font-bold tracking-tight text-white mt-0.5">
              Ghost Locations &amp; Ghost Food Trucks Command Center
            </h2>
            <p className="text-xs text-slate-400 mt-1 max-w-3xl">
              Publish unclaimed community food trucks and third-party public hubs, embed Google Calendars or sync iCal feeds, batch-import spreadsheets, seed major US cities, and audit historical truck sightings.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={openCreateGhostTruck}
              className="px-3.5 py-2 bg-amber-500 hover:bg-amber-400 text-slate-950 rounded-xl text-xs font-bold transition-colors flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Add Ghost Truck</span>
            </button>

            <button
              type="button"
              onClick={openCreateGhostLocation}
              className="px-3.5 py-2 bg-indigo-600 hover:bg-indigo-500 text-white rounded-xl text-xs font-bold transition-colors flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Add Ghost Location</span>
            </button>
          </div>
        </div>

        {/* 4-Column Tabular KPI Row */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 pt-5">
          <div className="bg-slate-900/90 border border-slate-800 rounded-xl p-3.5">
            <div className="text-xs text-slate-400">Ghost Food Trucks</div>
            <div className="text-2xl font-bold font-mono tabular-nums text-white mt-1">
              {ghostTrucksCount}
            </div>
            <div className="text-[11px] text-slate-500 mt-0.5">
              Unclaimed · Community Listed
            </div>
          </div>

          <div className="bg-slate-900/90 border border-slate-800 rounded-xl p-3.5">
            <div className="text-xs text-slate-400">Ghost Locations &amp; Pods</div>
            <div className="text-2xl font-bold font-mono tabular-nums text-white mt-1">
              {ghostLocationsCount}
            </div>
            <div className="text-[11px] text-slate-500 mt-0.5">
              Public Schedules &amp; Hubs
            </div>
          </div>

          <div className="bg-slate-900/90 border border-slate-800 rounded-xl p-3.5">
            <div className="text-xs text-slate-400">Pending Ownership Claims</div>
            <div className="text-2xl font-bold font-mono tabular-nums text-amber-400 mt-1">
              {pendingClaimsCount}
            </div>
            <div className="text-[11px] text-slate-500 mt-0.5">
              Awaiting Super Admin Approval
            </div>
          </div>

          <div className="bg-slate-900/90 border border-slate-800 rounded-xl p-3.5">
            <div className="text-xs text-slate-400">Archival Booking Log</div>
            <div className="text-2xl font-bold font-mono tabular-nums text-emerald-400 mt-1">
              {bookingHistory.length}
            </div>
            <div className="text-[11px] text-slate-500 mt-0.5">
              Searchable Historical Stops
            </div>
          </div>
        </div>
      </div>

      {/* Feedback Banner */}
      {feedback && (
        <div
          className={`p-3.5 rounded-xl text-xs font-semibold flex items-center justify-between gap-3 border ${
            feedback.type === 'success'
              ? 'bg-emerald-50 text-emerald-900 border-emerald-200'
              : 'bg-rose-50 text-rose-900 border-rose-200'
          }`}
        >
          <div className="flex items-center gap-2">
            {feedback.type === 'success' ? (
              <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
            ) : (
              <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0" />
            )}
            <span>{feedback.message}</span>
          </div>
          <button
            type="button"
            onClick={() => setFeedback(null)}
            className="text-slate-500 hover:text-slate-800 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Segmented Navigation Bar */}
      <div className="flex flex-wrap items-center gap-1.5 p-1.5 bg-slate-900 border border-slate-800 rounded-xl">
        <button
          type="button"
          onClick={() => setActiveSubTab('trucks')}
          className={`px-3.5 py-2 rounded-lg text-xs font-semibold transition-colors flex items-center gap-2 cursor-pointer whitespace-nowrap shrink-0 ${
            activeSubTab === 'trucks'
              ? 'bg-amber-500 text-slate-950 font-bold'
              : 'text-slate-300 hover:text-white hover:bg-slate-800'
          }`}
        >
          <TruckIcon className="w-3.5 h-3.5" />
          <span>Ghost Trucks ({ghostTrucksCount})</span>
        </button>

        <button
          type="button"
          onClick={() => setActiveSubTab('locations')}
          className={`px-3.5 py-2 rounded-lg text-xs font-semibold transition-colors flex items-center gap-2 cursor-pointer whitespace-nowrap shrink-0 ${
            activeSubTab === 'locations'
              ? 'bg-amber-500 text-slate-950 font-bold'
              : 'text-slate-300 hover:text-white hover:bg-slate-800'
          }`}
        >
          <MapPin className="w-3.5 h-3.5" />
          <span>Ghost Locations &amp; Calendars ({ghostLocationsCount})</span>
        </button>

        <button
          type="button"
          onClick={() => setActiveSubTab('importer')}
          className={`px-3.5 py-2 rounded-lg text-xs font-semibold transition-colors flex items-center gap-2 cursor-pointer whitespace-nowrap shrink-0 ${
            activeSubTab === 'importer'
              ? 'bg-amber-500 text-slate-950 font-bold'
              : 'text-slate-300 hover:text-white hover:bg-slate-800'
          }`}
        >
          <FileSpreadsheet className="w-3.5 h-3.5" />
          <span>Spreadsheet &amp; Google Sheet Importer</span>
        </button>

        <button
          type="button"
          onClick={() => setActiveSubTab('city-seeder')}
          className={`px-3.5 py-2 rounded-lg text-xs font-semibold transition-colors flex items-center gap-2 cursor-pointer whitespace-nowrap shrink-0 ${
            activeSubTab === 'city-seeder'
              ? 'bg-amber-500 text-slate-950 font-bold'
              : 'text-slate-300 hover:text-white hover:bg-slate-800'
          }`}
        >
          <Globe className="w-3.5 h-3.5" />
          <span>Major US Cities Seeder (8 Metros)</span>
        </button>

        <button
          type="button"
          onClick={() => setActiveSubTab('claims-and-history')}
          className={`px-3.5 py-2 rounded-lg text-xs font-semibold transition-colors flex items-center gap-2 cursor-pointer whitespace-nowrap shrink-0 ${
            activeSubTab === 'claims-and-history'
              ? 'bg-amber-500 text-slate-950 font-bold'
              : 'text-slate-300 hover:text-white hover:bg-slate-800'
          }`}
        >
          <History className="w-3.5 h-3.5" />
          <span>
            Claim Approvals ({pendingClaimsCount}) &amp; Booking Archive ({bookingHistory.length})
          </span>
        </button>
      </div>

      {/* ===================================================================== */}
      {/* TAB 1: GHOST FOOD TRUCKS DIRECTORY                                    */}
      {/* ===================================================================== */}
      {activeSubTab === 'trucks' && (
        <div className="bg-white border border-slate-200 rounded-2xl p-5 space-y-4">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2 flex-1">
              <div className="relative flex-1 min-w-[220px] max-w-md">
                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
                <input
                  type="text"
                  value={truckSearch}
                  onChange={(e) => setTruckSearch(e.target.value)}
                  placeholder="Search Ghost Trucks by name, cuisine, or city..."
                  className="w-full pl-9 pr-3 py-2 text-xs rounded-xl border border-slate-300 focus:outline-none focus:border-indigo-500"
                />
              </div>

              <select
                value={truckCityFilter}
                onChange={(e) => setTruckCityFilter(e.target.value)}
                className="px-3 py-2 text-xs rounded-xl border border-slate-300 bg-white text-slate-700 font-medium"
              >
                <option value="ALL">All Cities ({availableTruckCities.length})</option>
                {availableTruckCities.map(c => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>

              <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-xl">
                <button
                  type="button"
                  onClick={() => setTruckModeFilter('ghost_only')}
                  className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                    truckModeFilter === 'ghost_only'
                      ? 'bg-white text-slate-900 shadow-2xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  Ghost Only
                </button>
                <button
                  type="button"
                  onClick={() => setTruckModeFilter('claim_pending')}
                  className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                    truckModeFilter === 'claim_pending'
                      ? 'bg-white text-slate-900 shadow-2xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  Claim Pending
                </button>
                <button
                  type="button"
                  onClick={() => setTruckModeFilter('all')}
                  className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                    truckModeFilter === 'all'
                      ? 'bg-white text-slate-900 shadow-2xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  All Trucks ({trucks.length})
                </button>
              </div>
            </div>

            <button
              type="button"
              onClick={openCreateGhostTruck}
              className="px-4 py-2 bg-slate-900 hover:bg-slate-800 text-white rounded-xl text-xs font-bold flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>New Ghost Truck</span>
            </button>
          </div>

          {filteredTrucks.length === 0 ? (
            <div className="py-12 text-center border border-dashed border-slate-200 rounded-xl space-y-3">
              <TruckIcon className="w-8 h-8 text-slate-400 mx-auto" />
              <div className="text-sm font-bold text-slate-800">No Ghost Food Trucks Found</div>
              <p className="text-xs text-slate-500 max-w-md mx-auto">
                Add a Ghost Truck manually, upload a CSV/Google Sheet in the Importer tab, or seed real data from 8 major US cities.
              </p>
              <div className="flex items-center justify-center gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => setActiveSubTab('city-seeder')}
                  className="px-3.5 py-2 bg-amber-500 hover:bg-amber-400 text-slate-950 rounded-xl text-xs font-bold cursor-pointer"
                >
                  Seed Major US Cities
                </button>
                <button
                  type="button"
                  onClick={() => setActiveSubTab('importer')}
                  className="px-3.5 py-2 bg-slate-100 hover:bg-slate-200 text-slate-800 rounded-xl text-xs font-semibold cursor-pointer"
                >
                  Import Spreadsheet
                </button>
              </div>
            </div>
          ) : (
            <div className="overflow-x-auto border border-slate-200 rounded-xl">
              <table className="w-full text-left text-xs text-slate-700">
                <thead className="bg-slate-50 text-slate-600 border-b border-slate-200 uppercase tracking-wider text-[11px] font-bold">
                  <tr>
                    <th className="px-4 py-3">Food Truck</th>
                    <th className="px-4 py-3">Cuisine &amp; City</th>
                    <th className="px-4 py-3">Listing Status</th>
                    <th className="px-4 py-3 text-right">Booking History</th>
                    <th className="px-4 py-3 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  {filteredTrucks.map(truck => {
                    const isGhostItem = Boolean(truck.isGhost || truck.ownerId === 'GHOST_UNCLAIMED');
                    const histCount = bookingCountByTruck[truck.id] || 0;
                    const customPhoto = truck.truckPhoto || truck.profileImage || truck.image || '';
                    const displayThumb = customPhoto || getDefaultCoverBanner(truck.cuisine);

                    return (
                      <tr key={truck.id} className="hover:bg-slate-50/90 transition-colors">
                        <td className="px-4 py-3">
                          <div className="flex items-center gap-3">
                            <div className="relative w-14 h-10 rounded-lg overflow-hidden border border-slate-200 bg-slate-100 shrink-0 group">
                              <img
                                src={displayThumb}
                                alt={truck.name}
                                referrerPolicy="no-referrer"
                                className="w-full h-full object-cover"
                              />
                              <button
                                type="button"
                                onClick={() => openEditGhostTruck(truck)}
                                title="Upload or change Ghost Truck image"
                                className="absolute inset-0 bg-slate-950/60 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center text-white cursor-pointer"
                              >
                                <ImageIcon className="w-4 h-4" />
                              </button>
                            </div>
                            <div className="min-w-0">
                              <div className="font-bold text-slate-900 flex items-center gap-1.5">
                                <span className="truncate">{truck.name}</span>
                                {customPhoto && (
                                  <span className="px-1.5 py-0.5 text-[10px] font-semibold bg-indigo-50 text-indigo-700 border border-indigo-200 rounded">
                                    Custom Photo
                                  </span>
                                )}
                                {truck.menuPhoto && (
                                  <span className="px-1.5 py-0.5 text-[10px] font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200 rounded">
                                    Menu Photo
                                  </span>
                                )}
                              </div>
                              <div className="text-[11px] text-slate-500 line-clamp-1 max-w-xs">
                                {truck.description || 'Community food truck profile'}
                              </div>
                            </div>
                          </div>
                        </td>
                        <td className="px-4 py-3">
                          <div className="font-semibold text-slate-800">
                            {truck.cuisine || 'Street Food'} · {truck.priceCategory || '$$'}
                          </div>
                          <div className="text-[11px] text-slate-500">
                            {truck.city || truck.homeBaseCity || 'Seattle'}, {truck.state || truck.homeBaseState || 'WA'}
                          </div>
                        </td>
                        <td className="px-4 py-3">
                          <div className="text-xs text-slate-700">
                            {truck.verificationStatus === 'claim_pending' ? (
                              <span className="text-amber-700 font-bold">
                                Claim Pending Approval · Community Listed
                              </span>
                            ) : isGhostItem ? (
                              <span className="text-slate-600 font-medium">
                                Ghost Truck · Unverified · No Owner Account
                              </span>
                            ) : (
                              <span className="text-emerald-700 font-semibold">
                                Verified Account · Owner Linked
                              </span>
                            )}
                          </div>
                        </td>
                        <td className="px-4 py-3 text-right font-mono tabular-nums font-bold text-slate-900">
                          <button
                            type="button"
                            onClick={() => openShiftDrilldownForTruck(truck)}
                            title={`View and manage scheduled shifts for ${truck.name}`}
                            className="inline-flex items-center justify-end gap-1.5 px-2.5 py-1 rounded-lg bg-indigo-50/80 hover:bg-indigo-100 text-indigo-700 border border-indigo-200/80 font-mono tabular-nums font-bold transition-colors cursor-pointer whitespace-nowrap"
                          >
                            <Calendar className="w-3.5 h-3.5 text-indigo-600 shrink-0" />
                            <span>
                              {histCount} {histCount === 1 ? 'stop' : 'stops'}
                            </span>
                          </button>
                        </td>
                        <td className="px-4 py-3 text-right">
                          <div className="inline-flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => openEditGhostTruck(truck)}
                              className="px-2.5 py-1.5 rounded-lg border border-indigo-200 bg-indigo-50/70 hover:bg-indigo-100 text-indigo-700 font-semibold cursor-pointer whitespace-nowrap shrink-0 flex items-center gap-1"
                            >
                              <ImageIcon className="w-3.5 h-3.5" />
                              <span>Photo &amp; Edit</span>
                            </button>
                            <button
                              type="button"
                              disabled={busyAction === `toggle_truck_${truck.id}`}
                              onClick={() => handleToggleTruckGhostStatus(truck)}
                              className="px-2.5 py-1.5 rounded-lg border border-slate-200 hover:bg-slate-100 text-slate-700 font-semibold cursor-pointer whitespace-nowrap shrink-0"
                            >
                              {isGhostItem ? 'Mark Verified' : 'Set as Ghost'}
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* ===================================================================== */}
      {/* TAB 2: GHOST LOCATIONS, SHIFT BUILDER & PUBLIC CALENDARS              */}
      {/* ===================================================================== */}
      {activeSubTab === 'locations' && (
        <div className="bg-white border border-slate-200 rounded-2xl p-5 space-y-4">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2 flex-1">
              <div className="relative flex-1 min-w-[220px] max-w-md">
                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
                <input
                  type="text"
                  value={locSearch}
                  onChange={(e) => setLocSearch(e.target.value)}
                  placeholder="Search Ghost Locations by name, address, or city..."
                  className="w-full pl-9 pr-3 py-2 text-xs rounded-xl border border-slate-300 focus:outline-none focus:border-indigo-500"
                />
              </div>

              <select
                value={locCityFilter}
                onChange={(e) => setLocCityFilter(e.target.value)}
                className="px-3 py-2 text-xs rounded-xl border border-slate-300 bg-white text-slate-700 font-medium"
              >
                <option value="ALL">All Cities ({availableLocationCities.length})</option>
                {availableLocationCities.map(c => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>

              <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-xl">
                <button
                  type="button"
                  onClick={() => setLocModeFilter('ghost_only')}
                  className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                    locModeFilter === 'ghost_only'
                      ? 'bg-white text-slate-900 shadow-2xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  Ghost Hubs
                </button>
                <button
                  type="button"
                  onClick={() => setLocModeFilter('with_calendar')}
                  className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                    locModeFilter === 'with_calendar'
                      ? 'bg-white text-slate-900 shadow-2xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  Connected Public Calendar
                </button>
                <button
                  type="button"
                  onClick={() => setLocModeFilter('all')}
                  className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                    locModeFilter === 'all'
                      ? 'bg-white text-slate-900 shadow-2xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  All Hubs ({locations.length})
                </button>
              </div>
            </div>

            <button
              type="button"
              onClick={openCreateGhostLocation}
              className="px-4 py-2 bg-slate-900 hover:bg-slate-800 text-white rounded-xl text-xs font-bold flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>New Ghost Location</span>
            </button>
          </div>

          {filteredLocations.length === 0 ? (
            <div className="py-12 text-center border border-dashed border-slate-200 rounded-xl space-y-3">
              <MapPin className="w-8 h-8 text-slate-400 mx-auto" />
              <div className="text-sm font-bold text-slate-800">No Ghost Locations Found</div>
              <p className="text-xs text-slate-500 max-w-md mx-auto">
                Create a Ghost Location to post external truck schedules, embed a public Google Calendar, or import an iCal (.ics) feed.
              </p>
            </div>
          ) : (
            <div className="overflow-x-auto border border-slate-200 rounded-xl">
              <table className="w-full text-left text-xs text-slate-700">
                <thead className="bg-slate-50 text-slate-600 border-b border-slate-200 uppercase tracking-wider text-[11px] font-bold">
                  <tr>
                    <th className="px-4 py-3">Location Hub</th>
                    <th className="px-4 py-3">City &amp; Hours</th>
                    <th className="px-4 py-3">Public Schedule / Calendar Connection</th>
                    <th className="px-4 py-3 text-right">Scheduled Shifts</th>
                    <th className="px-4 py-3 text-right">Schedule &amp; Hub Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  {filteredLocations.map(loc => {
                    const locShiftCount = shiftCountByLocation[loc.id] || 0;
                    const hasEmbed = Boolean(loc.publicCalendarEmbedUrl);
                    const hasExtUrl = Boolean(loc.externalScheduleUrl);
                    const hasIcal = Boolean(loc.icalFeedUrl);

                    return (
                      <tr key={loc.id} className="hover:bg-slate-50/90 transition-colors">
                        <td className="px-4 py-3">
                          <div className="font-bold text-slate-900">{loc.name}</div>
                          <div className="text-[11px] text-slate-500">{loc.address}</div>
                        </td>
                        <td className="px-4 py-3">
                          <div className="font-semibold text-slate-800">
                            {loc.city || 'Seattle'}, {loc.state || 'WA'}
                          </div>
                          <div className="text-[11px] text-slate-500">
                            {loc.operatingHours || '11:00 AM - 3:00 PM'}
                          </div>
                        </td>
                        <td className="px-4 py-3">
                          <div className="flex flex-wrap items-center gap-2 text-[11px] text-slate-600">
                            <span>{loc.isGhost ? 'Ghost Hub · Unclaimed' : 'Managed Hub'}</span>
                            {hasEmbed && (
                              <>
                                <span>·</span>
                                <button
                                  type="button"
                                  onClick={() => setCalendarPreviewLocation(loc)}
                                  className="text-indigo-600 font-semibold hover:underline cursor-pointer"
                                >
                                  Google Calendar Embedded
                                </button>
                              </>
                            )}
                            {hasExtUrl && (
                              <>
                                <span>·</span>
                                <a
                                  href={loc.externalScheduleUrl}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="text-amber-700 font-semibold hover:underline inline-flex items-center gap-0.5"
                                >
                                  <span>Public Schedule Link</span>
                                  <ExternalLink className="w-3 h-3" />
                                </a>
                              </>
                            )}
                            {hasIcal && (
                              <>
                                <span>·</span>
                                <span className="text-emerald-700 font-semibold">iCal Feed Configured</span>
                              </>
                            )}
                          </div>
                        </td>
                        <td
                          onClick={() => openShiftDrilldownForLocation(loc)}
                          className="px-4 py-3 text-right font-mono tabular-nums font-bold text-slate-900 cursor-pointer"
                        >
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              openShiftDrilldownForLocation(loc);
                            }}
                            title={`Click to view and manage scheduled shifts at ${loc.name}`}
                            className="inline-flex items-center justify-end gap-1.5 px-2.5 py-1 rounded-lg bg-indigo-50/80 hover:bg-indigo-100 text-indigo-700 border border-indigo-200/80 font-mono tabular-nums font-bold transition-colors cursor-pointer whitespace-nowrap"
                          >
                            <Calendar className="w-3.5 h-3.5 text-indigo-600 shrink-0" />
                            <span>
                              {locShiftCount} {locShiftCount === 1 ? 'shift' : 'shifts'}
                            </span>
                          </button>
                        </td>
                        <td className="px-4 py-3 text-right">
                          <div className="inline-flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => {
                                setShiftBuilderLocation(loc);
                                setShiftForm(prev => ({
                                  ...prev,
                                  truckId: trucks[0]?.id || ''
                                }));
                              }}
                              className="px-2.5 py-1.5 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold cursor-pointer whitespace-nowrap shrink-0"
                            >
                              + Assign Truck Shift
                            </button>

                            <button
                              type="button"
                              onClick={() => {
                                setIcalTargetLocation(loc);
                                setIcalFeedUrlInput(loc.icalFeedUrl || '');
                                setIcalRawTextInput('');
                              }}
                              className="px-2.5 py-1.5 rounded-lg bg-indigo-50 hover:bg-indigo-100 text-indigo-700 border border-indigo-200 font-semibold cursor-pointer whitespace-nowrap shrink-0"
                            >
                              Sync iCal / .ICS
                            </button>

                            <button
                              type="button"
                              onClick={() => openEditGhostLocation(loc)}
                              className="px-2.5 py-1.5 rounded-lg border border-slate-200 hover:bg-slate-100 text-slate-700 font-semibold cursor-pointer whitespace-nowrap shrink-0"
                            >
                              Edit
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* ===================================================================== */}
      {/* TAB 3: SPREADSHEET & GOOGLE SHEET BULK IMPORTER WITH COLUMN MAPPING   */}
      {/* ===================================================================== */}
      {activeSubTab === 'importer' && (
        <div className="bg-white border border-slate-200 rounded-2xl p-6 space-y-6">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-slate-200">
            <div>
              <h3 className="text-base font-bold text-slate-900">
                Spreadsheet &amp; Google Sheet Bulk Importer
              </h3>
              <p className="text-xs text-slate-500 mt-0.5">
                Upload a CSV/TSV file exported from Excel, connect a public Google Sheet URL, or paste rows directly and map columns to Ghost Trucks or Ghost Locations.
              </p>
            </div>

            <div className="flex items-center gap-1.5 p-1 bg-slate-100 rounded-xl shrink-0">
              <button
                type="button"
                onClick={() => {
                  setImportTargetType('trucks');
                  if (parsedHeaders.length > 0) autoMapColumns(parsedHeaders, 'trucks');
                }}
                className={`px-3.5 py-1.5 rounded-lg text-xs font-bold transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                  importTargetType === 'trucks'
                    ? 'bg-slate-900 text-white'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Import Ghost Food Trucks
              </button>
              <button
                type="button"
                onClick={() => {
                  setImportTargetType('locations');
                  if (parsedHeaders.length > 0) autoMapColumns(parsedHeaders, 'locations');
                }}
                className={`px-3.5 py-1.5 rounded-lg text-xs font-bold transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                  importTargetType === 'locations'
                    ? 'bg-slate-900 text-white'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Import Ghost Locations
              </button>
            </div>
          </div>

          {/* 3 Input Sources: File Upload, Google Sheet URL, or Sample Loader */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            <div className="p-4 rounded-xl border border-slate-200 bg-slate-50/60 space-y-3">
              <div className="flex items-center justify-between">
                <label className="text-xs font-bold text-slate-800 flex items-center gap-1.5">
                  <Upload className="w-4 h-4 text-amber-600" />
                  <span>1. Upload CSV / Excel Text Export (.csv, .tsv)</span>
                </label>
                <button
                  type="button"
                  onClick={() => loadSampleSpreadsheet(importTargetType)}
                  className="text-xs font-semibold text-indigo-600 hover:underline cursor-pointer"
                >
                  Load Sample {importTargetType === 'trucks' ? 'Trucks' : 'Locations'} Sheet
                </button>
              </div>
              <input
                type="file"
                accept=".csv,.tsv,.txt"
                onChange={handleFileUpload}
                className="block w-full text-xs text-slate-600 file:mr-3 file:py-2 file:px-3.5 file:rounded-lg file:border-0 file:text-xs file:font-bold file:bg-slate-900 file:text-white hover:file:bg-slate-800 cursor-pointer"
              />
            </div>

            <div className="p-4 rounded-xl border border-slate-200 bg-slate-50/60 space-y-3">
              <label className="text-xs font-bold text-slate-800 flex items-center gap-1.5">
                <LinkIcon className="w-4 h-4 text-emerald-600" />
                <span>2. Or Connect Public Google Sheet URL</span>
              </label>
              <div className="flex items-center gap-2">
                <input
                  type="url"
                  value={googleSheetUrl}
                  onChange={(e) => setGoogleSheetUrl(e.target.value)}
                  placeholder="https://docs.google.com/spreadsheets/d/1BxiMVs0XRA5nFMdKvBdBZjgmUUqptlbs74OgvE2upms/edit"
                  className="flex-1 px-3 py-2 text-xs rounded-xl border border-slate-300 bg-white focus:outline-none focus:border-indigo-500"
                />
                <button
                  type="button"
                  disabled={busyAction === 'fetch_gsheet'}
                  onClick={handleFetchGoogleSheet}
                  className="px-3.5 py-2 bg-emerald-600 hover:bg-emerald-500 text-white rounded-xl text-xs font-bold cursor-pointer whitespace-nowrap shrink-0 disabled:opacity-50"
                >
                  {busyAction === 'fetch_gsheet' ? 'Fetching...' : 'Fetch Sheet'}
                </button>
              </div>
            </div>
          </div>

          {/* Raw Spreadsheet Paste Box */}
          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1.5">
              3. Or Paste Spreadsheet Cells Directly (CSV or Tab-Separated from Excel / Google Sheets)
            </label>
            <textarea
              rows={4}
              value={rawSpreadsheetText}
              onChange={(e) => handleParseTextInput(e.target.value, importTargetType)}
              placeholder={
                importTargetType === 'trucks'
                  ? 'Truck Name,Cuisine,City,State,Price,Website,Instagram,Phone,Description,Location Name,Schedule Date\n"Marination Mobile","Hawaiian-Korean","Seattle","WA","$$","https://marinationmobile.com","curbsidehawaii","(206) 327-9860","Kalbi beef tacos & sliders","Westlake Park Plaza","2026-10-30"'
                  : 'Location Name,Address,City,State,Zip,Latitude,Longitude,Operating Hours,Schedule URL\n"Westlake Park Food Truck Plaza","401 Pine St, Seattle, WA 98101","Seattle","WA","98101","47.6114","-122.3375","11:00 AM - 2:30 PM","https://www.seattlefoodtruck.com"'
              }
              className="w-full px-3.5 py-2.5 text-xs font-mono rounded-xl border border-slate-300 focus:outline-none focus:border-indigo-500"
            />
          </div>

          {/* Interactive Column Mapper */}
          {parsedHeaders.length > 0 && (
            <div className="space-y-4 pt-2 border-t border-slate-200">
              <div className="flex items-center justify-between">
                <h4 className="text-sm font-bold text-slate-900">
                  Interactive Column Mapping ({parsedRows.length} rows detected)
                </h4>
                <span className="text-xs text-slate-500 font-mono tabular-nums">
                  {parsedHeaders.length} source columns
                </span>
              </div>

              {importTargetType === 'trucks' ? (
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 bg-slate-50 p-4 rounded-xl border border-slate-200">
                  {[
                    { key: 'name', label: 'Truck Name *' },
                    { key: 'cuisine', label: 'Cuisine Category' },
                    { key: 'city', label: 'City' },
                    { key: 'state', label: 'State' },
                    { key: 'priceCategory', label: 'Price Tier ($, $$, $$$)' },
                    { key: 'description', label: 'Description / Bio' },
                    { key: 'website', label: 'Website URL' },
                    { key: 'instagram', label: 'Instagram Handle' },
                    { key: 'phone', label: 'Phone Number' },
                    { key: 'scheduledLocationName', label: 'Scheduled Location (Optional)' },
                    { key: 'scheduledDate', label: 'Schedule Date YYYY-MM-DD (Opt)' },
                    { key: 'scheduledStartTime', label: 'Start Time HH:MM (Opt)' }
                  ].map(field => (
                    <div key={field.key}>
                      <label className="block text-[11px] font-bold text-slate-700 mb-1">
                        {field.label}
                      </label>
                      <select
                        value={columnMap[field.key] || ''}
                        onChange={(e) =>
                          setColumnMap(prev => ({ ...prev, [field.key]: e.target.value }))
                        }
                        className="w-full px-2.5 py-1.5 text-xs rounded-lg border border-slate-300 bg-white"
                      >
                        <option value="">-- Unmapped --</option>
                        {parsedHeaders.map(h => (
                          <option key={h} value={h}>
                            {h}
                          </option>
                        ))}
                      </select>
                    </div>
                  ))}
                </div>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 bg-slate-50 p-4 rounded-xl border border-slate-200">
                  {[
                    { key: 'name', label: 'Location Name *' },
                    { key: 'address', label: 'Street Address *' },
                    { key: 'city', label: 'City' },
                    { key: 'state', label: 'State' },
                    { key: 'zipCode', label: 'Zip Code' },
                    { key: 'latitude', label: 'Latitude' },
                    { key: 'longitude', label: 'Longitude' },
                    { key: 'operatingHours', label: 'Operating Hours' },
                    { key: 'externalScheduleUrl', label: 'Public Schedule URL' },
                    { key: 'publicCalendarEmbedUrl', label: 'Google Calendar Embed URL' },
                    { key: 'icalFeedUrl', label: 'iCal (.ics) Feed URL' }
                  ].map(field => (
                    <div key={field.key}>
                      <label className="block text-[11px] font-bold text-slate-700 mb-1">
                        {field.label}
                      </label>
                      <select
                        value={columnMap[field.key] || ''}
                        onChange={(e) =>
                          setColumnMap(prev => ({ ...prev, [field.key]: e.target.value }))
                        }
                        className="w-full px-2.5 py-1.5 text-xs rounded-lg border border-slate-300 bg-white"
                      >
                        <option value="">-- Unmapped --</option>
                        {parsedHeaders.map(h => (
                          <option key={h} value={h}>
                            {h}
                          </option>
                        ))}
                      </select>
                    </div>
                  ))}
                </div>
              )}

              {/* Preview Table */}
              <div className="overflow-x-auto border border-slate-200 rounded-xl max-h-64">
                <table className="w-full text-left text-xs text-slate-700">
                  <thead className="bg-slate-100 text-slate-700 font-bold sticky top-0">
                    <tr>
                      <th className="px-3 py-2">#</th>
                      {parsedHeaders.map(h => (
                        <th key={h} className="px-3 py-2 whitespace-nowrap">
                          {h}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200">
                    {parsedRows.slice(0, 10).map((r, i) => (
                      <tr key={i} className="hover:bg-slate-50">
                        <td className="px-3 py-2 font-mono tabular-nums text-slate-400">
                          {i + 1}
                        </td>
                        {parsedHeaders.map(h => (
                          <td key={h} className="px-3 py-2 max-w-[200px] truncate">
                            {r[h]}
                          </td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              <div className="flex items-center justify-end gap-3">
                <button
                  type="button"
                  onClick={() => {
                    setRawSpreadsheetText('');
                    setParsedHeaders([]);
                    setParsedRows([]);
                  }}
                  className="px-4 py-2 rounded-xl text-xs font-semibold text-slate-600 hover:bg-slate-100 cursor-pointer"
                >
                  Clear Preview
                </button>
                <button
                  type="button"
                  disabled={busyAction === 'batch_import'}
                  onClick={handleRunBatchSpreadsheetImport}
                  className="px-5 py-2.5 rounded-xl text-xs font-bold bg-amber-500 hover:bg-amber-400 text-slate-950 transition-colors flex items-center gap-2 cursor-pointer disabled:opacity-50"
                >
                  <CheckCircle2 className="w-4 h-4" />
                  <span>
                    {busyAction === 'batch_import'
                      ? 'Importing Rows to Firestore...'
                      : `Import ${parsedRows.length} ${
                          importTargetType === 'trucks' ? 'Ghost Trucks' : 'Ghost Locations'
                        }`}
                  </span>
                </button>
              </div>
            </div>
          )}
        </div>
      )}

      {/* ===================================================================== */}
      {/* TAB 4: MAJOR US CITIES REAL DATA SEEDER                               */}
      {/* ===================================================================== */}
      {activeSubTab === 'city-seeder' && (
        <div className="bg-white border border-slate-200 rounded-2xl p-6 space-y-5">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-slate-200">
            <div>
              <h3 className="text-base font-bold text-slate-900">
                Real-World Major US Metro Data Packs
              </h3>
              <p className="text-xs text-slate-500 mt-0.5">
                Populate your marketplace with real food truck pods, breweries, plazas, and iconic street food trucks across 8 major US cities, complete with active schedules and archival booking logs.
              </p>
            </div>

            <button
              type="button"
              disabled={busyAction === 'seed_all_cities'}
              onClick={handleSeedAllCities}
              className="px-4 py-2.5 bg-amber-500 hover:bg-amber-400 text-slate-950 rounded-xl text-xs font-bold transition-colors flex items-center gap-2 cursor-pointer whitespace-nowrap shrink-0 disabled:opacity-50"
            >
              <Globe className="w-4 h-4" />
              <span>
                {busyAction === 'seed_all_cities'
                  ? 'Seeding All 8 Major Cities...'
                  : 'Seed All 8 Major US Cities'}
              </span>
            </button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {MAJOR_CITIES_GHOST_PACKS.map(pack => (
              <div
                key={pack.id}
                className="border border-slate-200 rounded-xl p-5 flex flex-col justify-between gap-4 hover:border-slate-300 transition-colors"
              >
                <div className="space-y-2.5">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <h4 className="text-base font-bold text-slate-900">{pack.metroLabel}</h4>
                      <p className="text-xs text-slate-500">{pack.tagline}</p>
                    </div>
                    <span className="text-xs font-mono tabular-nums text-slate-600 shrink-0">
                      {pack.locations.length} Hubs · {pack.trucks.length} Trucks
                    </span>
                  </div>

                  <div className="space-y-1 pt-1">
                    <div className="text-[11px] font-bold text-slate-700">Included Ghost Locations:</div>
                    <div className="text-xs text-slate-600">
                      {pack.locations.map(l => l.name).join(' · ')}
                    </div>
                  </div>

                  <div className="space-y-1">
                    <div className="text-[11px] font-bold text-slate-700">Included Ghost Food Trucks:</div>
                    <div className="text-xs text-slate-600">
                      {pack.trucks.map(t => `${t.name} (${t.cuisine})`).join(' · ')}
                    </div>
                  </div>
                </div>

                <div className="pt-3 border-t border-slate-100 flex items-center justify-between">
                  <span className="text-[11px] text-slate-400">
                    Idempotent seed · Skips existing names
                  </span>
                  <button
                    type="button"
                    disabled={busyAction === `seed_${pack.id}`}
                    onClick={() => handleSeedCityPack(pack.id)}
                    className="px-3.5 py-1.5 bg-slate-900 hover:bg-slate-800 text-white rounded-lg text-xs font-bold cursor-pointer whitespace-nowrap shrink-0 disabled:opacity-50"
                  >
                    {busyAction === `seed_${pack.id}` ? 'Seeding...' : `Seed ${pack.city}`}
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* ===================================================================== */}
      {/* TAB 5: SUPER ADMIN CLAIM APPROVAL QUEUE & ARCHIVAL BOOKING HISTORY    */}
      {/* ===================================================================== */}
      {activeSubTab === 'claims-and-history' && (
        <div className="space-y-6">
          {/* SECTION A: EXPANDED SUPER ADMIN OWNERSHIP CLAIM APPROVAL QUEUE */}
          <div className="bg-white border border-slate-200 rounded-2xl p-6 space-y-5">
            {/* Header & Primary Actions */}
            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 pb-4 border-b border-slate-200">
              <div>
                <h3 className="text-base font-bold text-slate-900 flex items-center gap-2">
                  <ShieldCheck className="w-4 h-4 text-amber-500" />
                  <span>Super Admin Ownership Claim Approval Queue</span>
                </h3>
                <p className="text-xs text-slate-500 mt-0.5 max-w-3xl">
                  Audit ownership credentials, verify business permits and domain emails, link claimant accounts to existing or new vendor profiles, and transfer historical schedules in-place.
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => setShowManualClaimModal(true)}
                  className="px-3 py-1.5 bg-amber-500 hover:bg-amber-400 text-slate-950 rounded-xl text-xs font-bold flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Log Manual Claim</span>
                </button>
                <button
                  type="button"
                  onClick={handleExportClaimsCsv}
                  className="px-3 py-1.5 bg-slate-900 hover:bg-slate-800 text-white rounded-xl text-xs font-bold flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>Export Claims CSV</span>
                </button>
                <button
                  type="button"
                  onClick={loadClaimsAndHistory}
                  className="px-2.5 py-1.5 border border-slate-200 hover:bg-slate-50 text-slate-700 rounded-xl text-xs font-semibold flex items-center gap-1 cursor-pointer"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${loadingArchive ? 'animate-spin' : ''}`} />
                  <span>Refresh</span>
                </button>
              </div>
            </div>

            {/* 5-Card Claim Queue KPI Summary Strip */}
            <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
              <div className="p-3 rounded-xl border border-slate-200 bg-slate-50/70">
                <div className="text-[11px] font-semibold text-slate-500">Total Claims</div>
                <div className="text-xl font-bold font-mono tabular-nums text-slate-900 mt-0.5">
                  {claimRequests.length}
                </div>
              </div>
              <div className="p-3 rounded-xl border border-amber-200 bg-amber-50/60">
                <div className="text-[11px] font-semibold text-amber-800">Pending Review</div>
                <div className="text-xl font-bold font-mono tabular-nums text-amber-900 mt-0.5">
                  {claimRequests.filter(c => c.status === 'pending').length}
                </div>
              </div>
              <div className="p-3 rounded-xl border border-indigo-200 bg-indigo-50/60">
                <div className="text-[11px] font-semibold text-indigo-800">Needs Clarification</div>
                <div className="text-xl font-bold font-mono tabular-nums text-indigo-900 mt-0.5">
                  {claimRequests.filter(c => c.status === 'needs_info').length}
                </div>
              </div>
              <div className="p-3 rounded-xl border border-emerald-200 bg-emerald-50/60">
                <div className="text-[11px] font-semibold text-emerald-800">Approved &amp; Linked</div>
                <div className="text-xl font-bold font-mono tabular-nums text-emerald-900 mt-0.5">
                  {claimRequests.filter(c => c.status === 'approved').length}
                </div>
              </div>
              <div className="p-3 rounded-xl border border-rose-200 bg-rose-50/60">
                <div className="text-[11px] font-semibold text-rose-800">Declined / Revoked</div>
                <div className="text-xl font-bold font-mono tabular-nums text-rose-900 mt-0.5">
                  {claimRequests.filter(c => c.status === 'rejected' || c.status === 'revoked').length}
                </div>
              </div>
            </div>

            {/* Filter & Search Bar */}
            <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-3">
              {/* Status Tabs */}
              <div className="flex flex-wrap items-center gap-1 p-1 bg-slate-100 rounded-xl">
                {(
                  [
                    { id: 'pending', label: 'Pending' },
                    { id: 'needs_info', label: 'Needs Info' },
                    { id: 'approved', label: 'Approved' },
                    { id: 'rejected', label: 'Declined' },
                    { id: 'revoked', label: 'Revoked' },
                    { id: 'all', label: 'All Claims' }
                  ] as const
                ).map(tab => {
                  const count =
                    tab.id === 'all'
                      ? claimRequests.length
                      : claimRequests.filter(c => c.status === tab.id).length;
                  return (
                    <button
                      key={tab.id}
                      type="button"
                      onClick={() => setClaimStatusFilter(tab.id)}
                      className={`px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer whitespace-nowrap flex items-center gap-1.5 ${
                        claimStatusFilter === tab.id
                          ? 'bg-white text-slate-900 shadow-2xs'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      <span>{tab.label}</span>
                      <span className="px-1.5 py-0.2 rounded-full text-[10px] font-mono bg-slate-200/80 text-slate-700">
                        {count}
                      </span>
                    </button>
                  );
                })}
              </div>

              {/* Search, Target Type, Priority, Sort */}
              <div className="grid grid-cols-1 sm:grid-cols-4 gap-2 flex-1 xl:max-w-2xl">
                <div className="relative sm:col-span-2">
                  <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-2.5" />
                  <input
                    type="text"
                    value={claimSearchQuery}
                    onChange={(e) => setClaimSearchQuery(e.target.value)}
                    placeholder="Search claimant, truck, email, permit #..."
                    className="w-full pl-8 pr-3 py-1.5 text-xs rounded-xl border border-slate-300"
                  />
                </div>

                <select
                  value={claimTargetTypeFilter}
                  onChange={(e) => setClaimTargetTypeFilter(e.target.value as any)}
                  className="px-2.5 py-1.5 text-xs rounded-xl border border-slate-300 bg-white"
                >
                  <option value="ALL">All Types (Trucks &amp; Hubs)</option>
                  <option value="truck">Ghost Trucks Only</option>
                  <option value="location">Ghost Locations Only</option>
                </select>

                <select
                  value={claimSortOrder}
                  onChange={(e) => setClaimSortOrder(e.target.value as any)}
                  className="px-2.5 py-1.5 text-xs rounded-xl border border-slate-300 bg-white"
                >
                  <option value="newest">Sort: Newest First</option>
                  <option value="oldest">Sort: Oldest Pending First</option>
                  <option value="priority">Sort: Highest Priority First</option>
                </select>
              </div>
            </div>

            {/* Bulk Selection Action Bar */}
            {filteredClaims.length > 0 && (
              <div className="flex flex-wrap items-center justify-between gap-2 px-3.5 py-2 rounded-xl bg-slate-50 border border-slate-200 text-xs">
                <label className="inline-flex items-center gap-2 font-semibold text-slate-700 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={
                      filteredClaims.length > 0 &&
                      filteredClaims.every(c => selectedClaimIds.includes(c.id))
                    }
                    onChange={(e) => {
                      if (e.target.checked) {
                        setSelectedClaimIds(filteredClaims.map(c => c.id));
                      } else {
                        setSelectedClaimIds([]);
                      }
                    }}
                    className="rounded border-slate-300"
                  />
                  <span>
                    Select All Visible ({selectedClaimIds.length} of {filteredClaims.length} selected)
                  </span>
                </label>

                {selectedClaimIds.length > 0 && (
                  <div className="flex flex-wrap items-center gap-1.5">
                    <button
                      type="button"
                      disabled={Boolean(busyAction)}
                      onClick={() => handleBulkClaimAction('approve')}
                      className="px-2.5 py-1 bg-emerald-600 hover:bg-emerald-500 text-white rounded-lg font-bold cursor-pointer"
                    >
                      Batch Approve ({selectedClaimIds.length})
                    </button>
                    <button
                      type="button"
                      disabled={Boolean(busyAction)}
                      onClick={() => handleBulkClaimAction('needs_info')}
                      className="px-2.5 py-1 bg-indigo-600 hover:bg-indigo-500 text-white rounded-lg font-bold cursor-pointer"
                    >
                      Batch Request Info
                    </button>
                    <button
                      type="button"
                      disabled={Boolean(busyAction)}
                      onClick={() => handleBulkClaimAction('reject')}
                      className="px-2.5 py-1 bg-rose-600 hover:bg-rose-500 text-white rounded-lg font-bold cursor-pointer"
                    >
                      Batch Decline
                    </button>
                    <button
                      type="button"
                      onClick={() => setSelectedClaimIds([])}
                      className="px-2 py-1 text-slate-600 hover:text-slate-900 font-semibold cursor-pointer"
                    >
                      Clear
                    </button>
                  </div>
                )}
              </div>
            )}

            {/* Claims List */}
            {filteredClaims.length === 0 ? (
              <div className="py-10 text-center text-xs text-slate-500 border border-dashed border-slate-200 rounded-xl">
                No ownership claim requests match your current filter criteria.
              </div>
            ) : (
              <div className="space-y-3">
                {filteredClaims.map(claim => {
                  const matchedUser = findMatchedUserForClaim(claim);
                  const checklist = claim.verificationChecklist || {
                    emailVerified: false,
                    proofUrlVerified: false,
                    permitVerified: false,
                    phoneVerified: false
                  };
                  const score = getChecklistScore(checklist);
                  const targetStopsCount =
                    claim.targetType === 'truck' ? bookingCountByTruck[claim.targetId] || 0 : 0;
                  const selectedOwnerUid =
                    claimAssignedUidMap[claim.id] ??
                    claim.assignedOwnerUid ??
                    matchedUser?.uid ??
                    (claim.claimantUid !== 'guest_claimant' ? claim.claimantUid : '');
                  const shouldTransferScheds =
                    claimTransferSchedulesMap[claim.id] !== undefined
                      ? claimTransferSchedulesMap[claim.id]
                      : true;

                  return (
                    <div
                      key={claim.id}
                      className={`p-4 rounded-2xl border transition-colors space-y-3.5 ${
                        selectedClaimIds.includes(claim.id)
                          ? 'border-amber-400 bg-amber-50/20'
                          : 'border-slate-200 bg-slate-50/60'
                      }`}
                    >
                      {/* Top Row: Checkbox, Target Info, Badges & Dossier Trigger */}
                      <div className="flex flex-col lg:flex-row lg:items-start justify-between gap-3">
                        <div className="flex items-start gap-3">
                          <input
                            type="checkbox"
                            checked={selectedClaimIds.includes(claim.id)}
                            onChange={(e) => {
                              if (e.target.checked) {
                                setSelectedClaimIds(prev => [...prev, claim.id]);
                              } else {
                                setSelectedClaimIds(prev => prev.filter(id => id !== claim.id));
                              }
                            }}
                            className="mt-1 rounded border-slate-300 cursor-pointer"
                          />

                          <div className="space-y-1">
                            <div className="flex flex-wrap items-center gap-1.5 text-xs">
                              <span className="px-2 py-0.5 rounded-md font-bold uppercase text-[10px] bg-slate-900 text-white">
                                {claim.targetType === 'truck' ? 'Ghost Food Truck' : 'Ghost Location'}
                              </span>

                              <span
                                className={`px-2 py-0.5 rounded-md font-bold uppercase text-[10px] ${
                                  claim.status === 'approved'
                                    ? 'bg-emerald-100 text-emerald-800 border border-emerald-200'
                                    : claim.status === 'needs_info'
                                    ? 'bg-indigo-100 text-indigo-800 border border-indigo-200'
                                    : claim.status === 'rejected' || claim.status === 'revoked'
                                    ? 'bg-rose-100 text-rose-800 border border-rose-200'
                                    : 'bg-amber-100 text-amber-900 border border-amber-200'
                                }`}
                              >
                                {(claim.status || 'pending').replace(/_/g, ' ')}
                              </span>

                              <select
                                value={claim.priority || 'normal'}
                                onChange={(e) =>
                                  handleChangeClaimPriority(claim, e.target.value as any)
                                }
                                className={`px-2 py-0.5 rounded-md text-[10px] font-bold uppercase border cursor-pointer ${
                                  claim.priority === 'urgent'
                                    ? 'bg-rose-50 text-rose-700 border-rose-200'
                                    : claim.priority === 'high'
                                    ? 'bg-amber-50 text-amber-800 border-amber-200'
                                    : 'bg-white text-slate-600 border-slate-200'
                                }`}
                              >
                                <option value="normal">Priority: Normal</option>
                                <option value="high">Priority: High</option>
                                <option value="urgent">Priority: Urgent</option>
                              </select>

                              <span
                                className={`px-2 py-0.5 rounded-md font-mono text-[10px] font-bold ${
                                  score >= 3
                                    ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                                    : score >= 1
                                    ? 'bg-amber-50 text-amber-800 border border-amber-200'
                                    : 'bg-slate-100 text-slate-600 border border-slate-200'
                                }`}
                              >
                                Verification: {score}/4 Checked
                              </span>

                              {claim.targetCity && (
                                <span className="text-slate-500 font-medium">· {claim.targetCity}</span>
                              )}

                              {claim.targetType === 'truck' && (
                                <span className="text-indigo-600 font-mono text-[11px] font-semibold">
                                  · {targetStopsCount} historical {targetStopsCount === 1 ? 'stop' : 'stops'}
                                </span>
                              )}
                            </div>

                            <div className="text-base font-bold text-slate-900 flex items-center gap-2">
                              <span>{claim.targetName}</span>
                            </div>

                            <div className="text-xs text-slate-700 flex flex-wrap items-center gap-x-3 gap-y-1">
                              <span>
                                Claimant: <strong>{claim.claimantName}</strong> ({claim.businessRole})
                              </span>
                              <a
                                href={`mailto:${claim.claimantEmail}`}
                                className="inline-flex items-center gap-1 text-indigo-600 hover:underline font-medium"
                              >
                                <Mail className="w-3 h-3" />
                                <span>{claim.claimantEmail}</span>
                              </a>
                              {claim.claimantPhone && (
                                <a
                                  href={`tel:${claim.claimantPhone}`}
                                  className="inline-flex items-center gap-1 text-slate-700 hover:text-indigo-600 font-medium"
                                >
                                  <Phone className="w-3 h-3" />
                                  <span>{claim.claimantPhone}</span>
                                </a>
                              )}
                            </div>

                            <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs pt-0.5">
                              {claim.verificationProofUrl && (
                                <div className="text-indigo-600">
                                  Proof URL:{' '}
                                  <a
                                    href={
                                      claim.verificationProofUrl.startsWith('http')
                                        ? claim.verificationProofUrl
                                        : `https://${claim.verificationProofUrl}`
                                    }
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    className="underline font-semibold inline-flex items-center gap-1"
                                  >
                                    <span>{claim.verificationProofUrl}</span>
                                    <ExternalLink className="w-3 h-3" />
                                  </a>
                                </div>
                              )}
                              {claim.permitNumber && (
                                <div className="text-slate-700">
                                  Permit / License #: <strong className="font-mono">{claim.permitNumber}</strong>
                                </div>
                              )}
                              {claim.instagramOrSocial && (
                                <div className="text-slate-700">
                                  Social: <strong>{claim.instagramOrSocial}</strong>
                                </div>
                              )}
                            </div>

                            {claim.notes && (
                              <div className="text-xs text-slate-600 italic bg-white px-2.5 py-1.5 rounded-lg border border-slate-200/80 mt-1">
                                “{claim.notes}”
                              </div>
                            )}
                          </div>
                        </div>

                        {/* Right Side Quick Dossier & Delete */}
                        <div className="flex items-center gap-1.5 shrink-0">
                          <button
                            type="button"
                            onClick={() => setInspectingClaim(claim)}
                            className="px-3 py-1.5 rounded-xl border border-slate-300 bg-white hover:bg-slate-100 text-slate-800 text-xs font-bold flex items-center gap-1.5 cursor-pointer"
                          >
                            <Eye className="w-3.5 h-3.5 text-indigo-600" />
                            <span>Inspect Dossier</span>
                          </button>
                          <button
                            type="button"
                            disabled={busyAction === `delete_claim_${claim.id}`}
                            onClick={() => handleDeleteClaim(claim)}
                            title="Delete claim record"
                            className="p-1.5 rounded-xl border border-slate-200 bg-white hover:bg-rose-50 text-slate-400 hover:text-rose-600 cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>

                      {/* Middle Row: Interactive 4-Point Verification Checklist & User Account Linking */}
                      <div className="grid grid-cols-1 xl:grid-cols-2 gap-3 pt-2 border-t border-slate-200/80">
                        {/* Interactive Verification Checklist */}
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="text-[11px] font-bold text-slate-500 mr-1">
                            Verify Credentials:
                          </span>
                          {(
                            [
                              { key: 'emailVerified', label: 'Domain / Email Match' },
                              { key: 'proofUrlVerified', label: 'Web / Social Proof' },
                              { key: 'permitVerified', label: 'Permit / License' },
                              { key: 'phoneVerified', label: 'Phone Contact' }
                            ] as const
                          ).map(item => {
                            const checked = Boolean(checklist[item.key]);
                            return (
                              <button
                                key={item.key}
                                type="button"
                                onClick={() => handleToggleChecklistItem(claim, item.key)}
                                className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold border flex items-center gap-1 cursor-pointer transition-colors ${
                                  checked
                                    ? 'bg-emerald-50 border-emerald-300 text-emerald-800'
                                    : 'bg-white border-slate-200 text-slate-600 hover:bg-slate-100'
                                }`}
                              >
                                <CheckCircle2
                                  className={`w-3 h-3 ${
                                    checked ? 'text-emerald-600' : 'text-slate-300'
                                  }`}
                                />
                                <span>{item.label}</span>
                              </button>
                            );
                          })}
                        </div>

                        {/* Account Match & Target Owner Selector */}
                        <div className="flex flex-wrap items-center justify-between gap-2 bg-white px-3 py-1.5 rounded-xl border border-slate-200">
                          <div className="flex items-center gap-1.5 text-xs min-w-0">
                            <UserCheck className="w-3.5 h-3.5 text-indigo-600 shrink-0" />
                            <span className="font-semibold text-slate-700 shrink-0">Link Owner Account:</span>
                            {matchedUser ? (
                              <span className="px-1.5 py-0.5 rounded bg-emerald-50 text-emerald-700 border border-emerald-200 text-[10px] font-bold truncate">
                                Matched User: {matchedUser.name || matchedUser.email} ({matchedUser.role})
                              </span>
                            ) : (
                              <span className="px-1.5 py-0.5 rounded bg-amber-50 text-amber-800 border border-amber-200 text-[10px] font-semibold">
                                Guest / Unregistered Email
                              </span>
                            )}
                          </div>

                          <div className="flex items-center gap-2">
                            {users.length > 0 && (
                              <select
                                value={selectedOwnerUid}
                                onChange={(e) =>
                                  setClaimAssignedUidMap(prev => ({
                                    ...prev,
                                    [claim.id]: e.target.value
                                  }))
                                }
                                className="px-2 py-1 text-[11px] rounded-lg border border-slate-300 bg-slate-50 max-w-[210px]"
                              >
                                <option value="">
                                  {claim.claimantUid && claim.claimantUid !== 'guest_claimant'
                                    ? `Claimant UID (${claim.claimantUid.slice(0, 8)}...)`
                                    : 'Assign to Claimant / Admin UID'}
                                </option>
                                {users.map(u => (
                                  <option key={u.uid} value={u.uid}>
                                    {u.name || u.email} ({u.email}) [{u.role}]
                                  </option>
                                ))}
                              </select>
                            )}

                            {claim.targetType === 'truck' && (
                              <label className="inline-flex items-center gap-1 text-[11px] font-medium text-slate-600 cursor-pointer whitespace-nowrap">
                                <input
                                  type="checkbox"
                                  checked={shouldTransferScheds}
                                  onChange={(e) =>
                                    setClaimTransferSchedulesMap(prev => ({
                                      ...prev,
                                      [claim.id]: e.target.checked
                                    }))
                                  }
                                  className="rounded border-slate-300"
                                />
                                <span>Transfer Shifts</span>
                              </label>
                            )}
                          </div>
                        </div>
                      </div>

                      {/* Bottom Row: Review Notes & Workflow Actions */}
                      <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-2 pt-2 border-t border-slate-200/60">
                        <input
                          type="text"
                          value={claimReviewNotes[claim.id] ?? claim.reviewNotes ?? ''}
                          onChange={(e) =>
                            setClaimReviewNotes(prev => ({ ...prev, [claim.id]: e.target.value }))
                          }
                          placeholder="Add admin verification note, permit check result, or follow-up message..."
                          className="flex-1 px-3 py-1.5 text-xs rounded-xl border border-slate-300 bg-white"
                        />

                        <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                          {(claim.status === 'pending' || claim.status === 'needs_info') && (
                            <>
                              <button
                                type="button"
                                disabled={busyAction === `approve_${claim.id}`}
                                onClick={() => handleApproveClaim(claim)}
                                className="px-3.5 py-1.5 bg-emerald-600 hover:bg-emerald-500 text-white rounded-xl text-xs font-bold flex items-center gap-1 cursor-pointer whitespace-nowrap"
                              >
                                <Check className="w-3.5 h-3.5" />
                                <span>Approve &amp; Transfer</span>
                              </button>
                              <button
                                type="button"
                                disabled={busyAction === `needs_info_${claim.id}`}
                                onClick={() => handleRequestMoreInfoClaim(claim)}
                                className="px-3 py-1.5 bg-indigo-50 hover:bg-indigo-100 text-indigo-700 border border-indigo-200 rounded-xl text-xs font-bold flex items-center gap-1 cursor-pointer whitespace-nowrap"
                              >
                                <HelpCircle className="w-3.5 h-3.5" />
                                <span>Request Info</span>
                              </button>
                              <button
                                type="button"
                                disabled={busyAction === `reject_${claim.id}`}
                                onClick={() => handleRejectClaim(claim)}
                                className="px-3 py-1.5 bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 rounded-xl text-xs font-bold cursor-pointer whitespace-nowrap"
                              >
                                Decline
                              </button>
                            </>
                          )}

                          {claim.status === 'approved' && (
                            <div className="flex items-center gap-2">
                              <span className="text-[11px] text-emerald-700 font-mono">
                                Approved {claim.reviewedAt ? new Date(claim.reviewedAt).toLocaleDateString() : ''}
                                {claim.assignedOwnerUid ? ` · UID: ${claim.assignedOwnerUid.slice(0, 8)}` : ''}
                              </span>
                              <button
                                type="button"
                                disabled={busyAction === `revoke_${claim.id}`}
                                onClick={() => handleRevokeApprovedClaim(claim)}
                                className="px-3 py-1.5 bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 rounded-xl text-xs font-bold flex items-center gap-1 cursor-pointer whitespace-nowrap"
                              >
                                <RotateCcw className="w-3.5 h-3.5" />
                                <span>Revoke &amp; Revert to Ghost</span>
                              </button>
                            </div>
                          )}

                          {(claim.status === 'rejected' || claim.status === 'revoked') && (
                            <div className="flex items-center gap-2">
                              <span className="text-[11px] text-slate-500 font-mono">
                                {claim.status.toUpperCase()}{' '}
                                {claim.reviewedAt ? new Date(claim.reviewedAt).toLocaleDateString() : ''}
                              </span>
                              <button
                                type="button"
                                disabled={busyAction === `approve_${claim.id}`}
                                onClick={() => handleApproveClaim(claim)}
                                className="px-3 py-1.5 bg-emerald-50 hover:bg-emerald-100 text-emerald-700 border border-emerald-200 rounded-xl text-xs font-bold cursor-pointer whitespace-nowrap"
                              >
                                Re-Approve &amp; Transfer
                              </button>
                            </div>
                          )}
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* SECTION B: SEARCHABLE & FILTERABLE TRUCK BOOKING HISTORY ARCHIVE */}
          <div className="bg-white border border-slate-200 rounded-2xl p-6 space-y-4">
            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 pb-4 border-b border-slate-200">
              <div>
                <h3 className="text-base font-bold text-slate-900 flex items-center gap-2">
                  <History className="w-4 h-4 text-indigo-600" />
                  <span>Truck Booking History Archive (Searchable Sighting &amp; Shift Log)</span>
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  Permanent archival log tracking every location and date where any Ghost Truck or partner food truck was booked or sighted.
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => {
                    setManualHistoryForm({
                      truckId: trucks[0]?.id || '',
                      locationId: locations[0]?.id || '',
                      date: new Date().toISOString().split('T')[0],
                      startTime: '11:00',
                      endTime: '14:30',
                      notes: ''
                    });
                    setShowAddHistoryModal(true);
                  }}
                  className="px-3 py-2 bg-slate-900 hover:bg-slate-800 text-white rounded-xl text-xs font-bold flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Log Historical Sighting</span>
                </button>

                <button
                  type="button"
                  disabled={busyAction === 'sync_archive'}
                  onClick={handleSyncPlatformSchedulesToArchive}
                  className="px-3 py-2 bg-slate-100 hover:bg-slate-200 text-slate-800 rounded-xl text-xs font-semibold flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${busyAction === 'sync_archive' ? 'animate-spin' : ''}`} />
                  <span>Sync Active Schedules to Archive</span>
                </button>

                <button
                  type="button"
                  onClick={handleExportHistoryCsv}
                  className="px-3 py-2 bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border border-emerald-200 rounded-xl text-xs font-bold flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>Export CSV ({filteredHistory.length})</span>
                </button>
              </div>
            </div>

            {/* Multi-Facet Search & Filter Bar */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-2.5 bg-slate-50 p-3.5 rounded-xl border border-slate-200">
              <div className="lg:col-span-2 relative">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-2.5" />
                <input
                  type="text"
                  value={historySearch}
                  onChange={(e) => setHistorySearch(e.target.value)}
                  placeholder="Search truck, location, city, notes..."
                  className="w-full pl-8 pr-3 py-1.5 text-xs rounded-lg border border-slate-300 bg-white"
                />
              </div>

              <select
                value={historyTruckFilter}
                onChange={(e) => setHistoryTruckFilter(e.target.value)}
                className="px-2.5 py-1.5 text-xs rounded-lg border border-slate-300 bg-white"
              >
                <option value="ALL">All Trucks</option>
                {trucks.map(t => (
                  <option key={t.id} value={t.id}>
                    {t.name}
                  </option>
                ))}
              </select>

              <select
                value={historyLocationFilter}
                onChange={(e) => setHistoryLocationFilter(e.target.value)}
                className="px-2.5 py-1.5 text-xs rounded-lg border border-slate-300 bg-white"
              >
                <option value="ALL">All Locations</option>
                {locations.map(l => (
                  <option key={l.id} value={l.id}>
                    {l.name}
                  </option>
                ))}
              </select>

              <select
                value={historySourceFilter}
                onChange={(e) => setHistorySourceFilter(e.target.value as any)}
                className="px-2.5 py-1.5 text-xs rounded-lg border border-slate-300 bg-white"
              >
                <option value="ALL">All Sources</option>
                <option value="manual_ghost_shift">Manual Ghost Shift</option>
                <option value="ical_import">iCal / ICS Import</option>
                <option value="spreadsheet_import">Spreadsheet Import</option>
                <option value="city_seed">City Data Seed</option>
                <option value="platform_booking">Platform Booking</option>
              </select>

              <div className="flex items-center gap-1">
                <input
                  type="date"
                  value={historyStartDate}
                  onChange={(e) => setHistoryStartDate(e.target.value)}
                  title="From Date"
                  className="w-1/2 px-2 py-1.5 text-[11px] font-mono rounded-lg border border-slate-300 bg-white"
                />
                <input
                  type="date"
                  value={historyEndDate}
                  onChange={(e) => setHistoryEndDate(e.target.value)}
                  title="To Date"
                  className="w-1/2 px-2 py-1.5 text-[11px] font-mono rounded-lg border border-slate-300 bg-white"
                />
              </div>
            </div>

            {filteredHistory.length === 0 ? (
              <div className="py-10 text-center text-xs text-slate-500 border border-dashed border-slate-200 rounded-xl space-y-2">
                <div>No archival booking history entries match your current filters.</div>
                <button
                  type="button"
                  onClick={handleSyncPlatformSchedulesToArchive}
                  className="px-3.5 py-1.5 bg-slate-900 text-white rounded-lg text-xs font-bold cursor-pointer"
                >
                  Sync Existing Platform Schedules Now
                </button>
              </div>
            ) : (
              <div className="overflow-x-auto border border-slate-200 rounded-xl">
                <table className="w-full text-left text-xs text-slate-700">
                  <thead className="bg-slate-50 text-slate-600 border-b border-slate-200 uppercase tracking-wider text-[11px] font-bold">
                    <tr>
                      <th className="px-4 py-3">Date &amp; Time Window</th>
                      <th className="px-4 py-3">Food Truck</th>
                      <th className="px-4 py-3">Booked Location Hub</th>
                      <th className="px-4 py-3">City / State</th>
                      <th className="px-4 py-3">Source &amp; Notes</th>
                      <th className="px-4 py-3 text-right">Archive Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200">
                    {filteredHistory.map(item => (
                      <tr key={item.id} className="hover:bg-slate-50/90">
                        <td className="px-4 py-3 font-mono tabular-nums">
                          <div className="font-bold text-slate-900">{item.date}</div>
                          <div className="text-[11px] text-slate-500">
                            {item.startTime} - {item.endTime}
                          </div>
                        </td>
                        <td className="px-4 py-3">
                          <div className="font-bold text-slate-900">{item.truckName}</div>
                          <div className="text-[11px] text-slate-500">
                            {item.truckCuisine || 'Street Food'} ·{' '}
                            {item.isGhostTruck ? 'Ghost Truck' : 'Partner Truck'}
                          </div>
                        </td>
                        <td className="px-4 py-3">
                          <div className="font-semibold text-slate-800">{item.locationName}</div>
                          <div className="text-[11px] text-slate-500 truncate max-w-xs">
                            {item.locationAddress}
                          </div>
                        </td>
                        <td className="px-4 py-3 font-medium text-slate-700">
                          {item.city}, {item.state}
                        </td>
                        <td className="px-4 py-3">
                          <div className="font-semibold text-slate-700">
                            {item.sourceType.replace(/_/g, ' ')}
                          </div>
                          {item.notes && (
                            <div className="text-[11px] text-slate-500 line-clamp-1 max-w-xs">
                              {item.notes}
                            </div>
                          )}
                        </td>
                        <td className="px-4 py-3 text-right">
                          <button
                            type="button"
                            onClick={async () => {
                              try {
                                await ghostNetworkService.deleteBookingHistoryEntry(item.id);
                                await loadClaimsAndHistory();
                              } catch (err: any) {
                                showNotice('error', err?.message || 'Failed to delete entry.');
                              }
                            }}
                            className="p-1.5 text-rose-600 hover:bg-rose-50 rounded-lg cursor-pointer"
                            title="Delete archival record"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}

      {/* ===================================================================== */}
      {/* MODAL 1: ADD / EDIT GHOST FOOD TRUCK                                  */}
      {/* ===================================================================== */}
      {showAddGhostTruckModal && (
        <div className="fixed inset-0 z-50 bg-slate-950/70 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto">
          <div className="bg-white rounded-2xl border border-slate-200 max-w-2xl w-full overflow-hidden shadow-2xl my-8">
            <div className="bg-slate-950 px-6 py-4 text-white flex items-center justify-between">
              <div>
                <div className="text-[11px] text-amber-400 font-semibold">
                  Ghost Food Truck Profile &amp; Media Studio
                </div>
                <h3 className="text-base font-bold">
                  {editingTruck ? `Edit Ghost Truck: ${editingTruck.name}` : 'Add Unclaimed Ghost Food Truck'}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setShowAddGhostTruckModal(false)}
                className="text-slate-400 hover:text-white cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSaveGhostTruck} className="p-6 space-y-5 max-h-[82vh] overflow-y-auto">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">Truck Name *</label>
                  <input
                    type="text"
                    required
                    value={truckForm.name}
                    onChange={(e) => setTruckForm(prev => ({ ...prev, name: e.target.value }))}
                    placeholder="e.g. Kogi BBQ Taco Truck"
                    className="w-full px-3 py-2 text-xs rounded-xl border border-slate-300"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">Cuisine *</label>
                  <input
                    type="text"
                    required
                    value={truckForm.cuisine}
                    onChange={(e) => setTruckForm(prev => ({ ...prev, cuisine: e.target.value }))}
                    placeholder="e.g. Korean-Mexican Street Fusion"
                    className="w-full px-3 py-2 text-xs rounded-xl border border-slate-300"
                  />
                </div>
              </div>

              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">City *</label>
                  <input
                    type="text"
                    required
                    value={truckForm.city}
                    onChange={(e) => setTruckForm(prev => ({ ...prev, city: e.target.value }))}
                    className="w-full px-3 py-2 text-xs rounded-xl border border-slate-300"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">State *</label>
                  <input
                    type="text"
                    required
                    value={truckForm.state}
                    onChange={(e) => setTruckForm(prev => ({ ...prev, state: e.target.value }))}
                    className="w-full px-3 py-2 text-xs rounded-xl border border-slate-300"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">Price Tier</label>
                  <select
                    value={truckForm.priceCategory}
                    onChange={(e) => setTruckForm(prev => ({ ...prev, priceCategory: e.target.value }))}
                    className="w-full px-3 py-2 text-xs rounded-xl border border-slate-300 bg-white"
                  >
                    <option value="$">$ (Under $12)</option>
                    <option value="$$">$$ ($12–$18)</option>
                    <option value="$$$">$$$ ($18+)</option>
                  </select>
                </div>
              </div>

              {/* IMAGE UPLOAD & MEDIA GALLERY SECTION FOR GHOST TRUCKS */}
              <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200 space-y-4">
                <div className="flex items-center justify-between flex-wrap gap-2">
                  <div>
                    <h4 className="text-xs font-bold text-slate-900 flex items-center gap-1.5">
                      <ImageIcon className="w-4 h-4 text-indigo-600" />
                      <span>Ghost Truck Images &amp; Visual Assets</span>
                    </h4>
                    <p className="text-[11px] text-slate-500">
                      Upload a custom exterior photo, brand logo, or window menu photo, paste a direct URL, or search Unsplash below.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() =>
                      setShowUnsplashPickerFor(prev => (prev ? null : 'truckPhoto'))
                    }
                    className={`px-3 py-1.5 rounded-xl text-[11px] font-bold flex items-center gap-1.5 cursor-pointer shrink-0 transition-colors ${
                      showUnsplashPickerFor
                        ? 'bg-amber-500 text-slate-950 shadow-2xs'
                        : 'bg-indigo-50 hover:bg-indigo-100 text-indigo-700 border border-indigo-200'
                    }`}
                  >
                    <Sparkles className="w-3.5 h-3.5" />
                    <span>
                      {showUnsplashPickerFor ? 'Hide Unsplash Image Search' : 'Search Unsplash Photos'}
                    </span>
                  </button>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                  {/* 1. Primary Truck / Banner Photo */}
                  <div className="space-y-2 bg-white p-3 rounded-xl border border-slate-200">
                    <ImageUpload
                      label="Primary Truck Photo (16:9)"
                      currentImage={truckForm.truckPhoto}
                      onImageChange={(base64) =>
                        setTruckForm(prev => ({ ...prev, truckPhoto: base64 }))
                      }
                      aspectRatio={16 / 9}
                      helperText="Upload & crop truck exterior"
                    />
                    <input
                      type="text"
                      value={truckForm.truckPhoto}
                      onChange={(e) =>
                        setTruckForm(prev => ({ ...prev, truckPhoto: e.target.value }))
                      }
                      placeholder="Or paste direct image URL..."
                      className="w-full px-2.5 py-1.5 text-[11px] rounded-lg border border-slate-300"
                    />
                    <button
                      type="button"
                      onClick={() => setShowUnsplashPickerFor('truckPhoto')}
                      className={`w-full py-1.5 px-2 rounded-lg text-[11px] font-bold flex items-center justify-center gap-1 cursor-pointer transition-colors ${
                        showUnsplashPickerFor === 'truckPhoto'
                          ? 'bg-amber-500 text-slate-950'
                          : 'bg-slate-100 hover:bg-slate-200 text-slate-700'
                      }`}
                    >
                      <Search className="w-3 h-3" />
                      <span>Search Unsplash for Truck</span>
                    </button>
                  </div>

                  {/* 2. Brand Logo */}
                  <div className="space-y-2 bg-white p-3 rounded-xl border border-slate-200">
                    <ImageUpload
                      label="Brand Logo (1:1 Square)"
                      currentImage={truckForm.logo}
                      onImageChange={(base64) =>
                        setTruckForm(prev => ({ ...prev, logo: base64 }))
                      }
                      aspectRatio={1}
                      helperText="Upload square logo"
                    />
                    <input
                      type="text"
                      value={truckForm.logo}
                      onChange={(e) =>
                        setTruckForm(prev => ({ ...prev, logo: e.target.value }))
                      }
                      placeholder="Or paste logo URL..."
                      className="w-full px-2.5 py-1.5 text-[11px] rounded-lg border border-slate-300"
                    />
                    <button
                      type="button"
                      onClick={() => setShowUnsplashPickerFor('logo')}
                      className={`w-full py-1.5 px-2 rounded-lg text-[11px] font-bold flex items-center justify-center gap-1 cursor-pointer transition-colors ${
                        showUnsplashPickerFor === 'logo'
                          ? 'bg-amber-500 text-slate-950'
                          : 'bg-slate-100 hover:bg-slate-200 text-slate-700'
                      }`}
                    >
                      <Search className="w-3 h-3" />
                      <span>Search Unsplash for Logo</span>
                    </button>
                  </div>

                  {/* 3. Window Menu Board Photo */}
                  <div className="space-y-2 bg-white p-3 rounded-xl border border-slate-200">
                    <ImageUpload
                      label="Menu Board Photo (4:3)"
                      currentImage={truckForm.menuPhoto}
                      onImageChange={(base64) =>
                        setTruckForm(prev => ({ ...prev, menuPhoto: base64 }))
                      }
                      aspectRatio={4 / 3}
                      helperText="Optional photo of truck's menu"
                    />
                    <input
                      type="text"
                      value={truckForm.menuPhoto}
                      onChange={(e) =>
                        setTruckForm(prev => ({ ...prev, menuPhoto: e.target.value }))
                      }
                      placeholder="Or paste menu photo URL..."
                      className="w-full px-2.5 py-1.5 text-[11px] rounded-lg border border-slate-300"
                    />
                    <button
                      type="button"
                      onClick={() => setShowUnsplashPickerFor('menuPhoto')}
                      className={`w-full py-1.5 px-2 rounded-lg text-[11px] font-bold flex items-center justify-center gap-1 cursor-pointer transition-colors ${
                        showUnsplashPickerFor === 'menuPhoto'
                          ? 'bg-amber-500 text-slate-950'
                          : 'bg-slate-100 hover:bg-slate-200 text-slate-700'
                      }`}
                    >
                      <Search className="w-3 h-3" />
                      <span>Search Unsplash for Menu</span>
                    </button>
                  </div>
                </div>

                {/* EMBEDDED UNSPLASH IMAGE SEARCH PANEL INSIDE GHOST FOOD TRUCK SETUP */}
                {showUnsplashPickerFor && (
                  <div className="p-4 rounded-xl bg-white border border-amber-300 shadow-sm space-y-3">
                    <div className="flex items-center justify-between flex-wrap gap-2 pb-2 border-b border-slate-100">
                      <div className="flex items-center gap-2">
                        <span className="text-xs font-bold text-slate-900">
                          Assigning Unsplash Photo To:
                        </span>
                        <div className="inline-flex rounded-lg bg-slate-100 p-0.5 border border-slate-200">
                          {[
                            { id: 'truckPhoto', label: 'Primary Truck Photo' },
                            { id: 'logo', label: 'Brand Logo' },
                            { id: 'menuPhoto', label: 'Menu Board Photo' }
                          ].map(tab => (
                            <button
                              key={tab.id}
                              type="button"
                              onClick={() => setShowUnsplashPickerFor(tab.id as any)}
                              className={`px-2.5 py-1 rounded-md text-[11px] font-bold cursor-pointer transition-colors ${
                                showUnsplashPickerFor === tab.id
                                  ? 'bg-amber-500 text-slate-950 shadow-2xs'
                                  : 'text-slate-600 hover:text-slate-900'
                              }`}
                            >
                              {tab.label}
                            </button>
                          ))}
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => setShowUnsplashPickerFor(null)}
                        className="text-xs font-semibold text-slate-500 hover:text-slate-800 flex items-center gap-1 cursor-pointer"
                      >
                        <X className="w-3.5 h-3.5" />
                        <span>Close Search</span>
                      </button>
                    </div>

                    <UnsplashPhotoPicker
                      initialQuery={
                        truckForm.cuisine
                          ? `${truckForm.cuisine} food truck`
                          : 'gourmet food truck'
                      }
                      selectedUrl={truckForm[showUnsplashPickerFor]}
                      onSelectPhoto={(_photo, optimizedUrl) => {
                        setTruckForm(prev => ({
                          ...prev,
                          [showUnsplashPickerFor]: optimizedUrl
                        }));
                        showNotice(
                          'success',
                          `Applied Unsplash photo to ${
                            showUnsplashPickerFor === 'truckPhoto'
                              ? 'Primary Truck Photo'
                              : showUnsplashPickerFor === 'logo'
                              ? 'Brand Logo'
                              : 'Menu Board Photo'
                          }.`
                        );
                      }}
                    />
                  </div>
                )}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">Website URL</label>
                  <input
                    type="text"
                    value={truckForm.website}
                    onChange={(e) => setTruckForm(prev => ({ ...prev, website: e.target.value }))}
                    placeholder="https://..."
                    className="w-full px-3 py-2 text-xs rounded-xl border border-slate-300"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">Instagram</label>
                  <input
                    type="text"
                    value={truckForm.instagram}
                    onChange={(e) => setTruckForm(prev => ({ ...prev, instagram: e.target.value }))}
                    placeholder="@truckhandle"
                    className="w-full px-3 py-2 text-xs rounded-xl border border-slate-300"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">Phone</label>
                  <input
                    type="text"
                    value={truckForm.phone}
                    onChange={(e) => setTruckForm(prev => ({ ...prev, phone: e.target.value }))}
                    placeholder="(206) 555-0100"
                    className="w-full px-3 py-2 text-xs rounded-xl border border-slate-300"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">Description &amp; Signature Dishes</label>
                <textarea
                  rows={3}
                  value={truckForm.description}
                  onChange={(e) => setTruckForm(prev => ({ ...prev, description: e.target.value }))}
                  placeholder="Describe signature dishes, style, and neighborhood presence..."
                  className="w-full px-3 py-2 text-xs rounded-xl border border-slate-300"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2 border-t border-slate-200">
                <button
                  type="button"
                  onClick={() => setShowAddGhostTruckModal(false)}
                  className="px-4 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-100 rounded-xl cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={busyAction === 'save_truck'}
                  className="px-4 py-2 text-xs font-bold bg-amber-500 hover:bg-amber-400 text-slate-950 rounded-xl cursor-pointer"
                >
                  {busyAction === 'save_truck' ? 'Saving...' : 'Save Ghost Truck'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ===================================================================== */}
      {/* MODAL 2: ADD / EDIT GHOST LOCATION & PUBLIC CALENDARS                 */}
      {/* ===================================================================== */}
      {showAddGhostLocModal && (
        <div className="fixed inset-0 z-50 bg-slate-950/70 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto">
          <div className="bg-white rounded-2xl border border-slate-200 max-w-xl w-full overflow-hidden shadow-2xl my-8">
            <div className="bg-slate-950 px-6 py-4 text-white flex items-center justify-between">
              <h3 className="text-base font-bold">
                {editingLocation ? `Edit Ghost Location: ${editingLocation.name}` : 'Add Ghost Location & Public Schedule'}
              </h3>
              <button
                type="button"
                onClick={() => setShowAddGhostLocModal(false)}
                className="text-slate-400 hover:text-white cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSaveGhostLocation} className="p-6 space-y-4">
              <div className="space-y-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">Location Hub Name *</label>
                  <input
                    type="text"
                    required
                    value={locForm.name}
                    onChange={(e) => setLocForm(prev => ({ ...prev, name: e.target.value }))}
                    placeholder="e.g. Westlake Park Food Truck Plaza"
                    className="w-full px-3 py-2 text-xs rounded-xl border border-slate-300"
                  />
                </div>

                <div>
                  <LiveAddressLookup
                    label="Verified Street Address *"
                    required
                    value={locForm.address}
                    placeholder="Search or paste street address (e.g. 401 Pine St, Seattle, WA 98101)"
                    onChange={(val) => setLocForm(prev => ({ ...prev, address: val }))}
                    onAddressSelect={(suggestion: AddressSuggestion) => {
                      const nextLat = suggestion.lat ?? suggestion.lon;
                      const nextLng = suggestion.lng ?? suggestion.lon;
                      setLocForm(prev => ({
                        ...prev,
                        address: suggestion.formatted || suggestion.fullAddress || suggestion.street || prev.address,
                        city: suggestion.city || prev.city,
                        state: suggestion.state || prev.state,
                        zipCode: suggestion.zip || prev.zipCode,
                        zone: suggestion.city ? `${suggestion.city} Hub` : prev.zone,
                        ...(typeof suggestion.lat === 'number' && !isNaN(suggestion.lat)
                          ? { latitude: String(Number(suggestion.lat.toFixed(6))) }
                          : {}),
                        ...(typeof nextLng === 'number' && !isNaN(nextLng)
                          ? { longitude: String(Number(nextLng.toFixed(6))) }
                          : {})
                      }));
                    }}
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">City *</label>
                  <input
                    type="text"
                    required
                    value={locForm.city}
                    onChange={(e) => setLocForm(prev => ({ ...prev, city: e.target.value }))}
                    className="w-full px-3 py-2 text-xs rounded-xl border border-slate-300"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">State *</label>
                  <input
                    type="text"
                    required
                    value={locForm.state}
                    onChange={(e) => setLocForm(prev => ({ ...prev, state: e.target.value.toUpperCase() }))}
                    maxLength={2}
                    className="w-full px-3 py-2 text-xs rounded-xl border border-slate-300"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">Zip Code</label>
                  <input
                    type="text"
                    value={locForm.zipCode}
                    onChange={(e) => setLocForm(prev => ({ ...prev, zipCode: e.target.value }))}
                    placeholder="98101"
                    className="w-full px-3 py-2 text-xs rounded-xl border border-slate-300"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">Operating Hours</label>
                  <input
                    type="text"
                    value={locForm.operatingHours}
                    onChange={(e) => setLocForm(prev => ({ ...prev, operatingHours: e.target.value }))}
                    placeholder="11:00 AM - 3:00 PM"
                    className="w-full px-3 py-2 text-xs rounded-xl border border-slate-300"
                  />
                </div>
              </div>

              <div className="grid grid-cols-3 gap-3 items-end">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">Latitude</label>
                  <input
                    type="text"
                    value={locForm.latitude}
                    onChange={(e) => setLocForm(prev => ({ ...prev, latitude: e.target.value }))}
                    className="w-full px-3 py-2 text-xs font-mono rounded-xl border border-slate-300 bg-slate-50"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">Longitude</label>
                  <input
                    type="text"
                    value={locForm.longitude}
                    onChange={(e) => setLocForm(prev => ({ ...prev, longitude: e.target.value }))}
                    className="w-full px-3 py-2 text-xs font-mono rounded-xl border border-slate-300 bg-slate-50"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">Spot Capacity</label>
                  <input
                    type="number"
                    value={locForm.maxTruckCapacity}
                    onChange={(e) => setLocForm(prev => ({ ...prev, maxTruckCapacity: e.target.value }))}
                    className="w-full px-3 py-2 text-xs font-mono rounded-xl border border-slate-300"
                  />
                </div>
              </div>

              {/* Interactive Map Pin Preview & Coordinate Verification */}
              <div className="rounded-xl border border-slate-200 overflow-hidden bg-slate-50">
                <div className="px-3.5 py-2 bg-slate-900 text-white flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5 text-xs font-bold">
                    <MapPin className="w-3.5 h-3.5 text-amber-400" />
                    <span>Interactive Map Pin Preview</span>
                    <span className="text-[10px] text-slate-400 font-normal">
                      (Drag pin or click map to fine-tune)
                    </span>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={handleManualGeocodeGhostAddress}
                      disabled={geocodingAddress}
                      className="px-2.5 py-1 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 font-extrabold text-[11px] flex items-center gap-1 cursor-pointer disabled:opacity-50"
                    >
                      <RefreshCw className={`w-3 h-3 ${geocodingAddress ? 'animate-spin' : ''}`} />
                      <span>{geocodingAddress ? 'Geocoding...' : 'Sync Pin to Address'}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setGhostMapTileMode(prev => (prev === 'street' ? 'satellite' : 'street'))}
                      className="px-2 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 text-[10px] font-bold cursor-pointer"
                    >
                      {ghostMapTileMode === 'street' ? 'Satellite View' : 'Street View'}
                    </button>
                  </div>
                </div>
                <div className="h-48 w-full relative">
                  {(() => {
                    const previewLat = parseFloat(locForm.latitude) || 47.6114;
                    const previewLng = parseFloat(locForm.longitude) || -122.3375;
                    return (
                      <MapContainer
                        center={[previewLat, previewLng]}
                        zoom={15}
                        style={{ height: '100%', width: '100%' }}
                        scrollWheelZoom={true}
                      >
                        {ghostMapTileMode === 'satellite' ? (
                          <TileLayer
                            attribution="Tiles &copy; Esri"
                            url="https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}"
                          />
                        ) : (
                          <TileLayer
                            attribution="&copy; OpenStreetMap contributors"
                            url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
                          />
                        )}
                        <GhostMapPreviewUpdater
                          center={[previewLat, previewLng]}
                          onPickCoords={(lat, lng) =>
                            setLocForm(prev => ({
                              ...prev,
                              latitude: String(lat),
                              longitude: String(lng)
                            }))
                          }
                        />
                        <Marker
                          position={[previewLat, previewLng]}
                          icon={ghostMapPinIcon}
                          draggable={true}
                          eventHandlers={{
                            dragend: (e) => {
                              const marker = e.target;
                              const pos = marker.getLatLng();
                              if (pos) {
                                setLocForm(prev => ({
                                  ...prev,
                                  latitude: String(Number(pos.lat.toFixed(6))),
                                  longitude: String(Number(pos.lng.toFixed(6)))
                                }));
                              }
                            }
                          }}
                        />
                      </MapContainer>
                    );
                  })()}
                </div>
              </div>

              <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 space-y-3">
                <div className="text-xs font-bold text-slate-800">
                  Public Schedule &amp; Calendar Integrations (Optional)
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                    Public Google Calendar Embed URL (iframe src or Calendar URL)
                  </label>
                  <input
                    type="url"
                    value={locForm.publicCalendarEmbedUrl}
                    onChange={(e) => setLocForm(prev => ({ ...prev, publicCalendarEmbedUrl: e.target.value }))}
                    placeholder="https://calendar.google.com/calendar/embed?src=..."
                    className="w-full px-3 py-1.5 text-xs rounded-lg border border-slate-300 bg-white"
                  />
                </div>

                <div>
                  <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                    External Public Schedule Website Link
                  </label>
                  <input
                    type="url"
                    value={locForm.externalScheduleUrl}
                    onChange={(e) => setLocForm(prev => ({ ...prev, externalScheduleUrl: e.target.value }))}
                    placeholder="https://www.seattlefoodtruck.com/schedule/..."
                    className="w-full px-3 py-1.5 text-xs rounded-lg border border-slate-300 bg-white"
                  />
                </div>

                <div>
                  <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                    iCal / ICS Feed URL (for importing shifts into platform schedule)
                  </label>
                  <input
                    type="url"
                    value={locForm.icalFeedUrl}
                    onChange={(e) => setLocForm(prev => ({ ...prev, icalFeedUrl: e.target.value }))}
                    placeholder="https://calendar.google.com/calendar/ical/.../public/basic.ics"
                    className="w-full px-3 py-1.5 text-xs rounded-lg border border-slate-300 bg-white"
                  />
                </div>
              </div>

              <div className="flex justify-end gap-2 pt-2 border-t border-slate-200">
                <button
                  type="button"
                  onClick={() => setShowAddGhostLocModal(false)}
                  className="px-4 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-100 rounded-xl cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={busyAction === 'save_loc'}
                  className="px-4 py-2 text-xs font-bold bg-amber-500 hover:bg-amber-400 text-slate-950 rounded-xl cursor-pointer"
                >
                  {busyAction === 'save_loc' ? 'Saving...' : 'Save Ghost Location'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ===================================================================== */}
      {/* MODAL 3: MANUAL SHIFT BUILDER FOR GHOST LOCATION                      */}
      {/* ===================================================================== */}
      {shiftBuilderLocation && (
        <div className="fixed inset-0 z-50 bg-slate-950/70 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl border border-slate-200 max-w-md w-full overflow-hidden shadow-2xl">
            <div className="bg-slate-950 px-6 py-4 text-white flex items-center justify-between">
              <div>
                <div className="text-[11px] text-amber-400 font-semibold">Manual Ghost Shift Builder</div>
                <h3 className="text-sm font-bold">{shiftBuilderLocation.name}</h3>
              </div>
              <button
                type="button"
                onClick={() => setShiftBuilderLocation(null)}
                className="text-slate-400 hover:text-white cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleCreateManualGhostShift} className="p-6 space-y-4">
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Select Ghost Truck (or Partner Truck) *
                </label>
                <select
                  required
                  value={shiftForm.truckId}
                  onChange={(e) => setShiftForm(prev => ({ ...prev, truckId: e.target.value }))}
                  className="w-full px-3 py-2 text-xs rounded-xl border border-slate-300 bg-white"
                >
                  <option value="">-- Choose Food Truck --</option>
                  {trucks.map(t => (
                    <option key={t.id} value={t.id}>
                      {t.name} ({t.cuisine}) {t.isGhost ? '[Ghost]' : ''}
                    </option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">Date *</label>
                  <input
                    type="date"
                    required
                    value={shiftForm.date}
                    onChange={(e) => setShiftForm(prev => ({ ...prev, date: e.target.value }))}
                    className="w-full px-3 py-2 text-xs font-mono rounded-xl border border-slate-300"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">Spot / Bay #</label>
                  <input
                    type="number"
                    min={1}
                    value={shiftForm.spotNumber}
                    onChange={(e) => setShiftForm(prev => ({ ...prev, spotNumber: e.target.value }))}
                    className="w-full px-3 py-2 text-xs font-mono rounded-xl border border-slate-300"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">Start Time</label>
                  <input
                    type="time"
                    value={shiftForm.startTime}
                    onChange={(e) => setShiftForm(prev => ({ ...prev, startTime: e.target.value }))}
                    className="w-full px-3 py-2 text-xs font-mono rounded-xl border border-slate-300"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">End Time</label>
                  <input
                    type="time"
                    value={shiftForm.endTime}
                    onChange={(e) => setShiftForm(prev => ({ ...prev, endTime: e.target.value }))}
                    className="w-full px-3 py-2 text-xs font-mono rounded-xl border border-slate-300"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">Shift Notes</label>
                <input
                  type="text"
                  value={shiftForm.notes}
                  onChange={(e) => setShiftForm(prev => ({ ...prev, notes: e.target.value }))}
                  placeholder="e.g. Lunch rotation on Pine St plaza"
                  className="w-full px-3 py-2 text-xs rounded-xl border border-slate-300"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2 border-t border-slate-200">
                <button
                  type="button"
                  onClick={() => setShiftBuilderLocation(null)}
                  className="px-4 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-100 rounded-xl cursor-pointer"
                >
                  Close
                </button>
                <button
                  type="submit"
                  disabled={busyAction === 'create_shift'}
                  className="px-4 py-2 text-xs font-bold bg-amber-500 hover:bg-amber-400 text-slate-950 rounded-xl cursor-pointer"
                >
                  {busyAction === 'create_shift' ? 'Publishing...' : 'Publish Shift & Log Archive'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ===================================================================== */}
      {/* MODAL 4: ICAL / ICS FEED IMPORTER FOR GHOST LOCATION                  */}
      {/* ===================================================================== */}
      {icalTargetLocation && (
        <div className="fixed inset-0 z-50 bg-slate-950/70 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl border border-slate-200 max-w-lg w-full overflow-hidden shadow-2xl">
            <div className="bg-slate-950 px-6 py-4 text-white flex items-center justify-between">
              <div>
                <div className="text-[11px] text-indigo-400 font-semibold">iCal / .ICS Public Schedule Sync</div>
                <h3 className="text-sm font-bold">{icalTargetLocation.name}</h3>
              </div>
              <button
                type="button"
                onClick={() => setIcalTargetLocation(null)}
                className="text-slate-400 hover:text-white cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleFetchAndSyncIcal} className="p-6 space-y-4">
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Public iCal (.ics) Feed URL
                </label>
                <input
                  type="url"
                  value={icalFeedUrlInput}
                  onChange={(e) => setIcalFeedUrlInput(e.target.value)}
                  placeholder="https://calendar.google.com/calendar/ical/.../public/basic.ics"
                  className="w-full px-3 py-2 text-xs rounded-xl border border-slate-300"
                />
              </div>

              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="text-xs font-bold text-slate-700">
                    Or Paste Raw .ICS Calendar VEVENT Content
                  </label>
                  <button
                    type="button"
                    onClick={() => loadSampleIcsForLocation(icalTargetLocation)}
                    className="text-xs font-semibold text-indigo-600 hover:underline cursor-pointer"
                  >
                    Load Sample .ICS Feed
                  </button>
                </div>
                <textarea
                  rows={6}
                  value={icalRawTextInput}
                  onChange={(e) => setIcalRawTextInput(e.target.value)}
                  placeholder="BEGIN:VCALENDAR..."
                  className="w-full px-3 py-2 text-xs font-mono rounded-xl border border-slate-300"
                />
              </div>

              <label className="flex items-center gap-2 text-xs font-semibold text-slate-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={autoCreateTrucksFromIcal}
                  onChange={(e) => setAutoCreateTrucksFromIcal(e.target.checked)}
                  className="rounded border-slate-300"
                />
                <span>Automatically create new Ghost Trucks if event summary does not match an existing truck</span>
              </label>

              <div className="flex justify-end gap-2 pt-2 border-t border-slate-200">
                <button
                  type="button"
                  onClick={() => setIcalTargetLocation(null)}
                  className="px-4 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-100 rounded-xl cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={busyAction === 'sync_ical'}
                  className="px-4 py-2 text-xs font-bold bg-indigo-600 hover:bg-indigo-500 text-white rounded-xl cursor-pointer"
                >
                  {busyAction === 'sync_ical' ? 'Importing Events...' : 'Import iCal Events into Shifts'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ===================================================================== */}
      {/* MODAL 5: EMBEDDED GOOGLE CALENDAR PREVIEW                             */}
      {/* ===================================================================== */}
      {calendarPreviewLocation && (
        <div className="fixed inset-0 z-50 bg-slate-950/75 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl border border-slate-200 max-w-3xl w-full overflow-hidden shadow-2xl">
            <div className="bg-slate-950 px-6 py-4 text-white flex items-center justify-between">
              <div>
                <div className="text-[11px] text-amber-400 font-semibold">Connected Public Google Calendar</div>
                <h3 className="text-sm font-bold">{calendarPreviewLocation.name}</h3>
              </div>
              <button
                type="button"
                onClick={() => setCalendarPreviewLocation(null)}
                className="text-slate-400 hover:text-white cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="p-4 bg-slate-50">
              <iframe
                src={calendarPreviewLocation.publicCalendarEmbedUrl}
                title={`${calendarPreviewLocation.name} Public Calendar`}
                className="w-full h-96 rounded-xl border border-slate-200 bg-white"
              />
            </div>
          </div>
        </div>
      )}

      {/* ===================================================================== */}
      {/* MODAL 6: LOG MANUAL ARCHIVAL SIGHTING                                 */}
      {/* ===================================================================== */}
      {showAddHistoryModal && (
        <div className="fixed inset-0 z-50 bg-slate-950/70 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl border border-slate-200 max-w-md w-full overflow-hidden shadow-2xl">
            <div className="bg-slate-950 px-6 py-4 text-white flex items-center justify-between">
              <h3 className="text-sm font-bold">Log Archival Truck Sighting / Past Booking</h3>
              <button
                type="button"
                onClick={() => setShowAddHistoryModal(false)}
                className="text-slate-400 hover:text-white cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleLogManualHistoryEntry} className="p-6 space-y-4">
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">Food Truck *</label>
                <select
                  required
                  value={manualHistoryForm.truckId}
                  onChange={(e) => setManualHistoryForm(prev => ({ ...prev, truckId: e.target.value }))}
                  className="w-full px-3 py-2 text-xs rounded-xl border border-slate-300 bg-white"
                >
                  <option value="">-- Select Food Truck --</option>
                  {trucks.map(t => (
                    <option key={t.id} value={t.id}>
                      {t.name}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">Location Hub *</label>
                <select
                  required
                  value={manualHistoryForm.locationId}
                  onChange={(e) => setManualHistoryForm(prev => ({ ...prev, locationId: e.target.value }))}
                  className="w-full px-3 py-2 text-xs rounded-xl border border-slate-300 bg-white"
                >
                  <option value="">-- Select Location --</option>
                  {locations.map(l => (
                    <option key={l.id} value={l.id}>
                      {l.name} ({l.city || 'Seattle'})
                    </option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-3 gap-2.5">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">Date *</label>
                  <input
                    type="date"
                    required
                    value={manualHistoryForm.date}
                    onChange={(e) => setManualHistoryForm(prev => ({ ...prev, date: e.target.value }))}
                    className="w-full px-2.5 py-2 text-xs font-mono rounded-xl border border-slate-300"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">Start</label>
                  <input
                    type="time"
                    value={manualHistoryForm.startTime}
                    onChange={(e) => setManualHistoryForm(prev => ({ ...prev, startTime: e.target.value }))}
                    className="w-full px-2.5 py-2 text-xs font-mono rounded-xl border border-slate-300"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">End</label>
                  <input
                    type="time"
                    value={manualHistoryForm.endTime}
                    onChange={(e) => setManualHistoryForm(prev => ({ ...prev, endTime: e.target.value }))}
                    className="w-full px-2.5 py-2 text-xs font-mono rounded-xl border border-slate-300"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">Archival Notes</label>
                <input
                  type="text"
                  value={manualHistoryForm.notes}
                  onChange={(e) => setManualHistoryForm(prev => ({ ...prev, notes: e.target.value }))}
                  placeholder="e.g. Observed on public pod calendar"
                  className="w-full px-3 py-2 text-xs rounded-xl border border-slate-300"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2 border-t border-slate-200">
                <button
                  type="button"
                  onClick={() => setShowAddHistoryModal(false)}
                  className="px-4 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-100 rounded-xl cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={busyAction === 'manual_history'}
                  className="px-4 py-2 text-xs font-bold bg-amber-500 hover:bg-amber-400 text-slate-950 rounded-xl cursor-pointer"
                >
                  Save to Archive
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ===================================================================== */}
      {/* MODAL 7: CLAIM VERIFICATION DOSSIER (SIDE-BY-SIDE COMPARISON & AUDIT) */}
      {/* ===================================================================== */}
      {inspectingClaim && (
        <div className="fixed inset-0 z-50 bg-slate-950/75 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto">
          <div className="bg-white rounded-2xl border border-slate-200 max-w-4xl w-full overflow-hidden shadow-2xl my-8">
            <div className="bg-slate-950 px-6 py-4 text-white flex items-center justify-between">
              <div>
                <div className="text-[11px] text-amber-400 font-semibold uppercase">
                  Super Admin Ownership Verification Dossier · Claim #{inspectingClaim.id.slice(0, 8)}
                </div>
                <h3 className="text-base font-bold">
                  {inspectingClaim.targetName} ({inspectingClaim.targetType === 'truck' ? 'Food Truck' : 'Location Hub'})
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setInspectingClaim(null)}
                className="text-slate-400 hover:text-white cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-6 space-y-6 max-h-[82vh] overflow-y-auto">
              {/* Side-by-Side Comparison Grid */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                {/* Left Column: Current Platform Listing Snapshot */}
                <div className="p-4 rounded-2xl border border-slate-200 bg-slate-50 space-y-3">
                  <div className="text-xs font-bold uppercase text-slate-500 flex items-center justify-between">
                    <span>Current Platform Ghost Profile</span>
                    <span className="px-2 py-0.5 rounded bg-slate-200 text-slate-800 text-[10px]">
                      ID: {inspectingClaim.targetId.slice(0, 12)}
                    </span>
                  </div>

                  {(() => {
                    if (inspectingClaim.targetType === 'truck') {
                      const t = trucks.find(item => item.id === inspectingClaim.targetId);
                      if (!t) {
                        return <div className="text-xs text-slate-500">Target truck record not found in active catalog.</div>;
                      }
                      const thumb =
                        t.truckPhoto || t.profileImage || t.image || getDefaultCoverBanner(t.cuisine);
                      const stops = bookingCountByTruck[t.id] || 0;
                      return (
                        <div className="space-y-3">
                          <div className="flex items-center gap-3">
                            <img
                              src={thumb}
                              alt={t.name}
                              referrerPolicy="no-referrer"
                              className="w-20 h-14 rounded-xl object-cover border border-slate-200 shrink-0"
                            />
                            <div>
                              <div className="text-sm font-bold text-slate-900">{t.name}</div>
                              <div className="text-xs text-slate-600">
                                {t.cuisine} · {t.priceCategory || '$$'} · {t.city || 'Seattle'}, {t.state || 'WA'}
                              </div>
                              <div className="text-[11px] text-indigo-600 font-semibold mt-0.5">
                                {stops} recorded schedule sightings
                              </div>
                            </div>
                          </div>
                          <div className="text-xs text-slate-600 bg-white p-3 rounded-xl border border-slate-200 space-y-1">
                            <div>
                              <strong>Current Owner UID:</strong>{' '}
                              <span className="font-mono">{t.ownerId || 'GHOST_UNCLAIMED'}</span>
                            </div>
                            <div>
                              <strong>Website:</strong> {t.website || 'Not listed'}
                            </div>
                            <div>
                              <strong>Instagram:</strong> {t.instagram || 'Not listed'}
                            </div>
                            <div>
                              <strong>Phone:</strong> {t.phone || 'Not listed'}
                            </div>
                          </div>
                        </div>
                      );
                    } else {
                      const l = locations.find(item => item.id === inspectingClaim.targetId);
                      if (!l) {
                        return <div className="text-xs text-slate-500">Target location record not found in active catalog.</div>;
                      }
                      return (
                        <div className="space-y-2 text-xs text-slate-700 bg-white p-3 rounded-xl border border-slate-200">
                          <div className="text-sm font-bold text-slate-900">{l.name}</div>
                          <div>
                            <strong>Address:</strong> {l.address}, {l.city}, {l.state}
                          </div>
                          <div>
                            <strong>Current Manager UID:</strong>{' '}
                            <span className="font-mono">{l.managerUserId || 'GHOST_UNCLAIMED'}</span>
                          </div>
                          <div>
                            <strong>Operating Hours:</strong> {l.operatingHours || 'Standard'}
                          </div>
                        </div>
                      );
                    }
                  })()}
                </div>

                {/* Right Column: Claimant Submitted Proof & Credentials */}
                <div className="p-4 rounded-2xl border border-indigo-200 bg-indigo-50/40 space-y-3">
                  <div className="text-xs font-bold uppercase text-indigo-900 flex items-center justify-between">
                    <span>Claimant Submitted Credentials</span>
                    <span className="px-2 py-0.5 rounded bg-indigo-100 text-indigo-800 text-[10px]">
                      Status: {inspectingClaim.status.toUpperCase()}
                    </span>
                  </div>

                  <div className="bg-white p-3 rounded-xl border border-indigo-100 space-y-1.5 text-xs text-slate-700">
                    <div>
                      <strong>Full Name:</strong> {inspectingClaim.claimantName}
                    </div>
                    <div>
                      <strong>Business Role:</strong> {inspectingClaim.businessRole}
                    </div>
                    <div>
                      <strong>Business Email:</strong>{' '}
                      <a href={`mailto:${inspectingClaim.claimantEmail}`} className="text-indigo-600 underline">
                        {inspectingClaim.claimantEmail}
                      </a>
                    </div>
                    <div>
                      <strong>Direct Phone:</strong>{' '}
                      <a href={`tel:${inspectingClaim.claimantPhone}`} className="text-indigo-600 underline">
                        {inspectingClaim.claimantPhone}
                      </a>
                    </div>
                    <div>
                      <strong>Verification URL:</strong>{' '}
                      <a
                        href={
                          inspectingClaim.verificationProofUrl.startsWith('http')
                            ? inspectingClaim.verificationProofUrl
                            : `https://${inspectingClaim.verificationProofUrl}`
                        }
                        target="_blank"
                        rel="noopener noreferrer"
                        className="text-indigo-600 underline break-all"
                      >
                        {inspectingClaim.verificationProofUrl}
                      </a>
                    </div>
                    {inspectingClaim.permitNumber && (
                      <div>
                        <strong>Health Permit / License #:</strong>{' '}
                        <span className="font-mono font-bold">{inspectingClaim.permitNumber}</span>
                      </div>
                    )}
                    {inspectingClaim.instagramOrSocial && (
                      <div>
                        <strong>Instagram / Social:</strong> {inspectingClaim.instagramOrSocial}
                      </div>
                    )}
                    {inspectingClaim.notes && (
                      <div className="pt-1 text-slate-600 italic">“{inspectingClaim.notes}”</div>
                    )}
                  </div>
                </div>
              </div>

              {/* Audit & Communication Log */}
              <div className="p-4 rounded-2xl border border-slate-200 bg-slate-50 space-y-3">
                <h4 className="text-xs font-bold uppercase text-slate-700">
                  Verification Audit Trail &amp; Admin Communication Log
                </h4>

                <div className="space-y-2 max-h-44 overflow-y-auto">
                  {(inspectingClaim.adminCommunicationLog || []).length === 0 ? (
                    <div className="text-xs text-slate-500 italic">No audit log entries recorded yet.</div>
                  ) : (
                    (inspectingClaim.adminCommunicationLog || []).map((entry, idx) => (
                      <div
                        key={idx}
                        className="p-2.5 rounded-xl bg-white border border-slate-200 text-xs flex flex-col sm:flex-row sm:items-center justify-between gap-2"
                      >
                        <div>
                          <span className="px-1.5 py-0.5 rounded bg-slate-100 text-slate-800 font-mono text-[10px] font-bold mr-2">
                            {entry.action}
                          </span>
                          <span className="text-slate-800 font-medium">{entry.note}</span>
                        </div>
                        <div className="text-[10px] text-slate-500 font-mono shrink-0">
                          {entry.adminEmail} · {new Date(entry.timestamp).toLocaleString()}
                        </div>
                      </div>
                    ))
                  )}
                </div>

                <div className="flex items-center gap-2 pt-1">
                  <input
                    type="text"
                    value={dossierAuditNoteInput}
                    onChange={(e) => setDossierAuditNoteInput(e.target.value)}
                    placeholder="Append internal verification audit note..."
                    className="flex-1 px-3 py-1.5 text-xs rounded-xl border border-slate-300 bg-white"
                  />
                  <button
                    type="button"
                    onClick={() => handleAddDossierAuditNote(inspectingClaim)}
                    className="px-3 py-1.5 bg-slate-900 hover:bg-slate-800 text-white rounded-xl text-xs font-bold cursor-pointer"
                  >
                    Add Audit Note
                  </button>
                </div>
              </div>

              {/* Dossier Footer Actions */}
              <div className="flex flex-wrap items-center justify-between gap-2 pt-3 border-t border-slate-200">
                <button
                  type="button"
                  onClick={() => setInspectingClaim(null)}
                  className="px-4 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-100 rounded-xl cursor-pointer"
                >
                  Close Dossier
                </button>

                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    disabled={busyAction === `needs_info_${inspectingClaim.id}`}
                    onClick={() => handleRequestMoreInfoClaim(inspectingClaim)}
                    className="px-3.5 py-2 bg-indigo-50 hover:bg-indigo-100 text-indigo-700 border border-indigo-200 rounded-xl text-xs font-bold cursor-pointer"
                  >
                    Request Clarification
                  </button>
                  <button
                    type="button"
                    disabled={busyAction === `reject_${inspectingClaim.id}`}
                    onClick={() => handleRejectClaim(inspectingClaim)}
                    className="px-3.5 py-2 bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 rounded-xl text-xs font-bold cursor-pointer"
                  >
                    Decline Claim
                  </button>
                  <button
                    type="button"
                    disabled={busyAction === `approve_${inspectingClaim.id}`}
                    onClick={() => handleApproveClaim(inspectingClaim)}
                    className="px-4 py-2 bg-emerald-600 hover:bg-emerald-500 text-white rounded-xl text-xs font-bold flex items-center gap-1.5 cursor-pointer"
                  >
                    <Check className="w-4 h-4" />
                    <span>Approve &amp; Transfer Ownership</span>
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ===================================================================== */}
      {/* MODAL 8: LOG MANUAL OWNERSHIP CLAIM (SUPER ADMIN TOOL)                */}
      {/* ===================================================================== */}
      {showManualClaimModal && (
        <div className="fixed inset-0 z-50 bg-slate-950/70 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl border border-slate-200 max-w-lg w-full overflow-hidden shadow-2xl">
            <div className="bg-slate-950 px-6 py-4 text-white flex items-center justify-between">
              <div>
                <div className="text-[11px] text-amber-400 font-semibold">
                  Super Admin Manual Claim Entry
                </div>
                <h3 className="text-base font-bold">Log Incoming Ownership Claim Request</h3>
              </div>
              <button
                type="button"
                onClick={() => setShowManualClaimModal(false)}
                className="text-slate-400 hover:text-white cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleCreateManualClaim} className="p-6 space-y-4">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">Target Type *</label>
                  <select
                    value={manualClaimForm.targetType}
                    onChange={(e) =>
                      setManualClaimForm(prev => ({
                        ...prev,
                        targetType: e.target.value as 'truck' | 'location',
                        targetId: ''
                      }))
                    }
                    className="w-full px-3 py-2 text-xs rounded-xl border border-slate-300 bg-white"
                  >
                    <option value="truck">Ghost Food Truck</option>
                    <option value="location">Ghost Location Hub</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">Priority</label>
                  <select
                    value={manualClaimForm.priority}
                    onChange={(e) =>
                      setManualClaimForm(prev => ({ ...prev, priority: e.target.value as any }))
                    }
                    className="w-full px-3 py-2 text-xs rounded-xl border border-slate-300 bg-white"
                  >
                    <option value="normal">Normal</option>
                    <option value="high">High</option>
                    <option value="urgent">Urgent</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Select Target {manualClaimForm.targetType === 'truck' ? 'Food Truck' : 'Location'} *
                </label>
                <select
                  required
                  value={manualClaimForm.targetId}
                  onChange={(e) =>
                    setManualClaimForm(prev => ({ ...prev, targetId: e.target.value }))
                  }
                  className="w-full px-3 py-2 text-xs rounded-xl border border-slate-300 bg-white"
                >
                  <option value="">-- Choose Listing --</option>
                  {manualClaimForm.targetType === 'truck'
                    ? trucks.map(t => (
                        <option key={t.id} value={t.id}>
                          {t.name} ({t.city || 'Seattle'}) {t.isGhost ? '[Ghost]' : '[Verified]'}
                        </option>
                      ))
                    : locations.map(l => (
                        <option key={l.id} value={l.id}>
                          {l.name} ({l.city || 'Seattle'}) {l.isGhost ? '[Ghost]' : '[Verified]'}
                        </option>
                      ))}
                </select>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">Claimant Name *</label>
                  <input
                    type="text"
                    required
                    value={manualClaimForm.claimantName}
                    onChange={(e) =>
                      setManualClaimForm(prev => ({ ...prev, claimantName: e.target.value }))
                    }
                    placeholder="Jane Doe"
                    className="w-full px-3 py-2 text-xs rounded-xl border border-slate-300"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">Business Role</label>
                  <input
                    type="text"
                    value={manualClaimForm.businessRole}
                    onChange={(e) =>
                      setManualClaimForm(prev => ({ ...prev, businessRole: e.target.value }))
                    }
                    className="w-full px-3 py-2 text-xs rounded-xl border border-slate-300"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">Claimant Email *</label>
                  <input
                    type="email"
                    required
                    value={manualClaimForm.claimantEmail}
                    onChange={(e) =>
                      setManualClaimForm(prev => ({ ...prev, claimantEmail: e.target.value }))
                    }
                    placeholder="owner@foodtruck.com"
                    className="w-full px-3 py-2 text-xs rounded-xl border border-slate-300"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">Direct Phone</label>
                  <input
                    type="text"
                    value={manualClaimForm.claimantPhone}
                    onChange={(e) =>
                      setManualClaimForm(prev => ({ ...prev, claimantPhone: e.target.value }))
                    }
                    placeholder="(206) 555-0199"
                    className="w-full px-3 py-2 text-xs rounded-xl border border-slate-300"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">Website / Proof URL</label>
                  <input
                    type="text"
                    value={manualClaimForm.verificationProofUrl}
                    onChange={(e) =>
                      setManualClaimForm(prev => ({ ...prev, verificationProofUrl: e.target.value }))
                    }
                    placeholder="https://..."
                    className="w-full px-3 py-2 text-xs rounded-xl border border-slate-300"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">Permit / License #</label>
                  <input
                    type="text"
                    value={manualClaimForm.permitNumber}
                    onChange={(e) =>
                      setManualClaimForm(prev => ({ ...prev, permitNumber: e.target.value }))
                    }
                    placeholder="e.g. KC-PR0094821"
                    className="w-full px-3 py-2 text-xs rounded-xl border border-slate-300"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">Admin / Verification Notes</label>
                <textarea
                  rows={2}
                  value={manualClaimForm.notes}
                  onChange={(e) =>
                    setManualClaimForm(prev => ({ ...prev, notes: e.target.value }))
                  }
                  placeholder="Notes from phone/email verification request..."
                  className="w-full px-3 py-2 text-xs rounded-xl border border-slate-300"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2 border-t border-slate-200">
                <button
                  type="button"
                  onClick={() => setShowManualClaimModal(false)}
                  className="px-4 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-100 rounded-xl cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={busyAction === 'create_manual_claim'}
                  className="px-4 py-2 text-xs font-bold bg-amber-500 hover:bg-amber-400 text-slate-950 rounded-xl cursor-pointer"
                >
                  {busyAction === 'create_manual_claim' ? 'Saving...' : 'Add to Approval Queue'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ===================================================================== */}
      {/* MODAL 9: SCHEDULED SHIFTS DRILL-DOWN & FULL SHIFT MANAGEMENT MODAL     */}
      {/* ===================================================================== */}
      {shiftDrilldownTarget && (() => {
        const isLocMode = shiftDrilldownTarget.mode === 'location';
        const activeLoc = isLocMode
          ? locations.find(l => l.id === shiftDrilldownTarget.location.id) || shiftDrilldownTarget.location
          : null;
        const activeTruck = !isLocMode
          ? trucks.find(t => t.id === shiftDrilldownTarget.truck.id) || shiftDrilldownTarget.truck
          : null;

        const maxStalls = activeLoc?.maxTruckCapacity ? Math.max(Number(activeLoc.maxTruckCapacity), 6) : 10;
        const todayYmd = new Date().toISOString().split('T')[0];

        const scopedShifts = allUnifiedShifts.filter(item =>
          isLocMode ? item.locationId === activeLoc?.id : item.truckId === activeTruck?.id
        );

        const upcomingShiftsCount = scopedShifts.filter(s => s.date >= todayYmd).length;
        const pastShiftsCount = scopedShifts.filter(s => s.date < todayYmd).length;
        const confirmedShiftsCount = scopedShifts.filter(s => s.status === 'confirmed').length;

        const visibleShifts = scopedShifts
          .filter(item => {
            if (drilldownTimeFilter === 'upcoming' && item.date < todayYmd) return false;
            if (drilldownTimeFilter === 'past' && item.date >= todayYmd) return false;
            if (drilldownStatusFilter !== 'ALL' && item.status !== drilldownStatusFilter) return false;
            if (drilldownSearch.trim()) {
              const q = drilldownSearch.toLowerCase();
              const hay = [
                item.truckName,
                item.truckCuisine,
                item.locationName,
                item.locationAddress,
                item.city,
                item.date,
                item.startTime,
                item.endTime,
                item.notes,
                `stall ${item.spotNumber}`,
                `spot ${item.spotNumber}`
              ]
                .filter(Boolean)
                .join(' ')
                .toLowerCase();
              if (!hay.includes(q)) return false;
            }
            return true;
          })
          .sort((a, b) => {
            if (drilldownTimeFilter === 'upcoming') {
              const cmp = (a.date || '').localeCompare(b.date || '');
              if (cmp !== 0) return cmp;
              return (a.startTime || '').localeCompare(b.startTime || '');
            }
            const cmp = (b.date || '').localeCompare(a.date || '');
            if (cmp !== 0) return cmp;
            return (a.startTime || '').localeCompare(b.startTime || '');
          });

        return (
          <div className="fixed inset-0 z-50 bg-slate-950/75 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto">
            <div className="bg-white rounded-2xl border border-slate-200 max-w-5xl w-full overflow-hidden shadow-2xl my-8">
              {/* Modal Header */}
              <div className="bg-slate-950 px-6 py-4 text-white flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-slate-800">
                <div className="space-y-1">
                  <div className="flex items-center gap-2 text-xs text-amber-400 font-semibold">
                    <Calendar className="w-3.5 h-3.5" />
                    <span>
                      {isLocMode
                        ? 'Location Hub Scheduled Shifts & Stall Roster'
                        : 'Food Truck Scheduled Shifts & Stop History'}
                    </span>
                  </div>
                  <h3 className="text-lg font-bold tracking-tight text-white">
                    {isLocMode ? activeLoc?.name : activeTruck?.name}
                  </h3>
                  <div className="text-xs text-slate-400 flex flex-wrap items-center gap-2">
                    {isLocMode ? (
                      <>
                        <span>{activeLoc?.address}</span>
                        <span>·</span>
                        <span>
                          {activeLoc?.city || 'Seattle'}, {activeLoc?.state || 'WA'}
                        </span>
                        <span>·</span>
                        <span>Hours: {activeLoc?.operatingHours || '11:00 AM - 3:00 PM'}</span>
                        <span>·</span>
                        <span className="font-mono tabular-nums">
                          Capacity: {activeLoc?.maxTruckCapacity || 6} stalls
                        </span>
                      </>
                    ) : (
                      <>
                        <span>{activeTruck?.cuisine || 'Street Food'}</span>
                        <span>·</span>
                        <span>
                          {activeTruck?.city || activeTruck?.homeBaseCity || 'Seattle'},{' '}
                          {activeTruck?.state || activeTruck?.homeBaseState || 'WA'}
                        </span>
                        <span>·</span>
                        <span>
                          {activeTruck?.isGhost ? 'Ghost Truck (Unclaimed)' : 'Verified Partner Truck'}
                        </span>
                      </>
                    )}
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => {
                      setShowInlineAddShift(prev => !prev);
                      setEditingShiftId(null);
                    }}
                    className="px-3.5 py-2 bg-amber-500 hover:bg-amber-400 text-slate-950 rounded-xl text-xs font-bold transition-colors flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>{showInlineAddShift ? 'Hide Shift Form' : '+ Schedule New Shift'}</span>
                  </button>

                  {isLocMode && activeLoc && (
                    <button
                      type="button"
                      onClick={() => {
                        setShiftDrilldownTarget(null);
                        setIcalTargetLocation(activeLoc);
                        setIcalFeedUrlInput(activeLoc.icalFeedUrl || '');
                        setIcalRawTextInput('');
                      }}
                      className="px-3 py-2 bg-slate-800 hover:bg-slate-700 text-slate-200 rounded-xl text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap shrink-0"
                    >
                      Sync iCal / .ICS
                    </button>
                  )}

                  {!isLocMode && activeTruck && (
                    <button
                      type="button"
                      onClick={() => {
                        setShiftDrilldownTarget(null);
                        setHistoryTruckFilter(activeTruck.id);
                        setActiveSubTab('claims-and-history');
                      }}
                      className="px-3 py-2 bg-slate-800 hover:bg-slate-700 text-slate-200 rounded-xl text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap shrink-0"
                    >
                      Open in Full Archive Tab
                    </button>
                  )}

                  <button
                    type="button"
                    onClick={() => setShiftDrilldownTarget(null)}
                    className="p-2 text-slate-400 hover:text-white rounded-xl hover:bg-slate-800 cursor-pointer"
                    title="Close window"
                  >
                    <X className="w-5 h-5" />
                  </button>
                </div>
              </div>

              {/* Modal Body */}
              <div className="p-6 space-y-5 max-h-[80vh] overflow-y-auto">
                {/* 4-Column Summary KPI Strip */}
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                  <div className="p-3 rounded-xl border border-slate-200 bg-slate-50/70">
                    <div className="text-[11px] font-semibold text-slate-500">Total Scheduled Shifts</div>
                    <div className="text-xl font-bold font-mono tabular-nums text-slate-900 mt-0.5">
                      {scopedShifts.length}
                    </div>
                  </div>
                  <div className="p-3 rounded-xl border border-indigo-200 bg-indigo-50/50">
                    <div className="text-[11px] font-semibold text-indigo-800">Upcoming &amp; Today</div>
                    <div className="text-xl font-bold font-mono tabular-nums text-indigo-900 mt-0.5">
                      {upcomingShiftsCount}
                    </div>
                  </div>
                  <div className="p-3 rounded-xl border border-slate-200 bg-slate-50/70">
                    <div className="text-[11px] font-semibold text-slate-600">Past / Historical</div>
                    <div className="text-xl font-bold font-mono tabular-nums text-slate-800 mt-0.5">
                      {pastShiftsCount}
                    </div>
                  </div>
                  <div className="p-3 rounded-xl border border-emerald-200 bg-emerald-50/50">
                    <div className="text-[11px] font-semibold text-emerald-800">Confirmed Shifts</div>
                    <div className="text-xl font-bold font-mono tabular-nums text-emerald-900 mt-0.5">
                      {confirmedShiftsCount}
                    </div>
                  </div>
                </div>

                {/* Collapsible Inline New Shift Builder */}
                {showInlineAddShift && (
                  <form
                    onSubmit={handleCreateDrilldownShift}
                    className="p-4 rounded-xl border border-amber-300 bg-amber-50/40 space-y-3"
                  >
                    <div className="flex items-center justify-between">
                      <div className="text-xs font-bold text-slate-900 flex items-center gap-1.5">
                        <Plus className="w-3.5 h-3.5 text-amber-600" />
                        <span>
                          Schedule New Shift for{' '}
                          {isLocMode ? activeLoc?.name : activeTruck?.name}
                        </span>
                      </div>
                      <button
                        type="button"
                        onClick={() => setShowInlineAddShift(false)}
                        className="text-xs text-slate-500 hover:text-slate-800 font-semibold cursor-pointer"
                      >
                        Cancel
                      </button>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-3">
                      <div className="lg:col-span-2">
                        <label className="block text-[11px] font-bold text-slate-700 mb-1">
                          {isLocMode ? 'Assign Food Truck *' : 'Assign Location Hub *'}
                        </label>
                        {isLocMode ? (
                          <select
                            required
                            value={inlineAddShiftForm.truckId}
                            onChange={(e) =>
                              setInlineAddShiftForm(prev => ({ ...prev, truckId: e.target.value }))
                            }
                            className="w-full px-2.5 py-2 text-xs rounded-xl border border-slate-300 bg-white"
                          >
                            <option value="">-- Choose Food Truck --</option>
                            {trucks.map(t => (
                              <option key={t.id} value={t.id}>
                                {t.name} ({t.cuisine}) {t.isGhost ? '[Ghost]' : ''}
                              </option>
                            ))}
                          </select>
                        ) : (
                          <select
                            required
                            value={inlineAddShiftForm.locationId}
                            onChange={(e) =>
                              setInlineAddShiftForm(prev => ({ ...prev, locationId: e.target.value }))
                            }
                            className="w-full px-2.5 py-2 text-xs rounded-xl border border-slate-300 bg-white"
                          >
                            <option value="">-- Choose Location Hub --</option>
                            {locations.map(l => (
                              <option key={l.id} value={l.id}>
                                {l.name} ({l.city || 'Seattle'}) {l.isGhost ? '[Ghost]' : ''}
                              </option>
                            ))}
                          </select>
                        )}
                      </div>

                      <div>
                        <label className="block text-[11px] font-bold text-slate-700 mb-1">Date *</label>
                        <input
                          type="date"
                          required
                          value={inlineAddShiftForm.date}
                          onChange={(e) =>
                            setInlineAddShiftForm(prev => ({ ...prev, date: e.target.value }))
                          }
                          className="w-full px-2.5 py-2 text-xs font-mono rounded-xl border border-slate-300 bg-white"
                        />
                      </div>

                      <div>
                        <label className="block text-[11px] font-bold text-slate-700 mb-1">Start Time</label>
                        <input
                          type="time"
                          value={inlineAddShiftForm.startTime}
                          onChange={(e) =>
                            setInlineAddShiftForm(prev => ({ ...prev, startTime: e.target.value }))
                          }
                          className="w-full px-2.5 py-2 text-xs font-mono rounded-xl border border-slate-300 bg-white"
                        />
                      </div>

                      <div>
                        <label className="block text-[11px] font-bold text-slate-700 mb-1">End Time</label>
                        <input
                          type="time"
                          value={inlineAddShiftForm.endTime}
                          onChange={(e) =>
                            setInlineAddShiftForm(prev => ({ ...prev, endTime: e.target.value }))
                          }
                          className="w-full px-2.5 py-2 text-xs font-mono rounded-xl border border-slate-300 bg-white"
                        />
                      </div>

                      <div>
                        <label className="block text-[11px] font-bold text-slate-700 mb-1">
                          Spot / Stall #
                        </label>
                        <select
                          value={inlineAddShiftForm.spotNumber}
                          onChange={(e) =>
                            setInlineAddShiftForm(prev => ({ ...prev, spotNumber: e.target.value }))
                          }
                          className="w-full px-2.5 py-2 text-xs font-mono rounded-xl border border-slate-300 bg-white"
                        >
                          {Array.from({ length: maxStalls }, (_, i) => i + 1).map(num => (
                            <option key={num} value={String(num)}>
                              Stall #{num}
                            </option>
                          ))}
                        </select>
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-4 gap-3 items-end">
                      <div>
                        <label className="block text-[11px] font-bold text-slate-700 mb-1">
                          Initial Shift Status
                        </label>
                        <select
                          value={inlineAddShiftForm.status || 'confirmed'}
                          onChange={(e) =>
                            setInlineAddShiftForm(prev => ({
                              ...prev,
                              status: e.target.value as Schedule['status']
                            }))
                          }
                          className="w-full px-2.5 py-2 text-xs rounded-xl border border-slate-300 bg-white"
                        >
                          <option value="confirmed">Confirmed</option>
                          <option value="pending">Pending</option>
                          <option value="completed">Completed</option>
                          <option value="cancelled">Cancelled</option>
                          <option value="rejected">Rejected</option>
                        </select>
                      </div>

                      <div className="sm:col-span-2">
                        <label className="block text-[11px] font-bold text-slate-700 mb-1">
                          Shift Notes / Instructions
                        </label>
                        <input
                          type="text"
                          value={inlineAddShiftForm.notes}
                          onChange={(e) =>
                            setInlineAddShiftForm(prev => ({ ...prev, notes: e.target.value }))
                          }
                          placeholder="e.g. Lunch service rotation, courtyard bay"
                          className="w-full px-3 py-2 text-xs rounded-xl border border-slate-300 bg-white"
                        />
                      </div>

                      <div className="flex justify-end">
                        <button
                          type="submit"
                          disabled={busyAction === 'create_drilldown_shift'}
                          className="w-full sm:w-auto px-4 py-2 bg-slate-900 hover:bg-slate-800 text-white rounded-xl text-xs font-bold cursor-pointer whitespace-nowrap"
                        >
                          {busyAction === 'create_drilldown_shift' ? 'Saving...' : 'Save & Publish Shift'}
                        </button>
                      </div>
                    </div>
                  </form>
                )}

                {/* Filter & Search Toolbar: Upcoming | Past | All + Status + Search */}
                <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
                  <div className="flex flex-wrap items-center gap-1 p-1 bg-slate-100 rounded-xl">
                    <button
                      type="button"
                      onClick={() => setDrilldownTimeFilter('upcoming')}
                      className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                        drilldownTimeFilter === 'upcoming'
                          ? 'bg-white text-slate-900 shadow-2xs'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      Upcoming ({upcomingShiftsCount})
                    </button>
                    <button
                      type="button"
                      onClick={() => setDrilldownTimeFilter('past')}
                      className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                        drilldownTimeFilter === 'past'
                          ? 'bg-white text-slate-900 shadow-2xs'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      Past ({pastShiftsCount})
                    </button>
                    <button
                      type="button"
                      onClick={() => setDrilldownTimeFilter('all')}
                      className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                        drilldownTimeFilter === 'all'
                          ? 'bg-white text-slate-900 shadow-2xs'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      All Shifts ({scopedShifts.length})
                    </button>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 flex-1 lg:max-w-xl justify-end">
                    <div className="relative flex-1 min-w-[200px]">
                      <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-2.5" />
                      <input
                        type="text"
                        value={drilldownSearch}
                        onChange={(e) => setDrilldownSearch(e.target.value)}
                        placeholder={
                          isLocMode
                            ? 'Search shifts by truck, cuisine, date, stall, or notes...'
                            : 'Search shifts by location, city, date, stall, or notes...'
                        }
                        className="w-full pl-8 pr-3 py-1.5 text-xs rounded-xl border border-slate-300 focus:outline-none focus:border-indigo-500"
                      />
                    </div>

                    <select
                      value={drilldownStatusFilter}
                      onChange={(e) => setDrilldownStatusFilter(e.target.value as any)}
                      className="px-3 py-1.5 text-xs rounded-xl border border-slate-300 bg-white font-medium text-slate-700"
                    >
                      <option value="ALL">All Statuses</option>
                      <option value="confirmed">Confirmed</option>
                      <option value="pending">Pending</option>
                      <option value="completed">Completed</option>
                      <option value="cancelled">Cancelled</option>
                      <option value="rejected">Rejected</option>
                    </select>
                  </div>
                </div>

                {/* Shifts Table */}
                {visibleShifts.length === 0 ? (
                  <div className="py-12 text-center border border-dashed border-slate-200 rounded-xl space-y-3">
                    <Calendar className="w-8 h-8 text-slate-400 mx-auto" />
                    <div className="text-sm font-bold text-slate-800">
                      No Scheduled Shifts Match Current View
                    </div>
                    <p className="text-xs text-slate-500 max-w-md mx-auto">
                      {scopedShifts.length === 0
                        ? `No shifts have been scheduled for ${
                            isLocMode ? activeLoc?.name : activeTruck?.name
                          } yet.`
                        : 'Try switching between Upcoming, Past, and All Shifts or clearing your search filter.'}
                    </p>
                    <div className="pt-1">
                      <button
                        type="button"
                        onClick={() => setShowInlineAddShift(true)}
                        className="px-4 py-2 bg-amber-500 hover:bg-amber-400 text-slate-950 rounded-xl text-xs font-bold cursor-pointer"
                      >
                        + Schedule First Shift
                      </button>
                    </div>
                  </div>
                ) : (
                  <div className="overflow-x-auto border border-slate-200 rounded-xl">
                    <table className="w-full text-left text-xs text-slate-700">
                      <thead className="bg-slate-50 text-slate-600 border-b border-slate-200 uppercase tracking-wider text-[11px] font-bold">
                        <tr>
                          <th className="px-4 py-3">Date &amp; Time Window</th>
                          <th className="px-4 py-3">
                            {isLocMode ? 'Assigned Food Truck' : 'Assigned Location Hub'}
                          </th>
                          <th className="px-4 py-3">Spot / Stall #</th>
                          <th className="px-4 py-3">Shift Status</th>
                          <th className="px-4 py-3">Notes &amp; Source</th>
                          <th className="px-4 py-3 text-right">Manage</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-200">
                        {visibleShifts.map(item => {
                          const isEditingThis = editingShiftId === item.scheduleId;
                          const isUpcoming = item.date >= todayYmd;
                          const isToday = item.date === todayYmd;

                          if (isEditingThis) {
                            return (
                              <tr key={item.scheduleId} className="bg-indigo-50/50">
                                <td colSpan={6} className="p-4">
                                  <form onSubmit={handleSaveEditedShift} className="space-y-3">
                                    <div className="flex items-center justify-between">
                                      <div className="text-xs font-bold text-indigo-950 flex items-center gap-1.5">
                                        <Edit2 className="w-3.5 h-3.5 text-indigo-600" />
                                        <span>Edit Shift Details · {item.date}</span>
                                      </div>
                                      <button
                                        type="button"
                                        onClick={() => setEditingShiftId(null)}
                                        className="text-xs text-slate-500 hover:text-slate-800 font-semibold cursor-pointer"
                                      >
                                        Cancel
                                      </button>
                                    </div>

                                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-3">
                                      <div>
                                        <label className="block text-[11px] font-bold text-slate-700 mb-1">
                                          Food Truck *
                                        </label>
                                        <select
                                          required
                                          value={editShiftForm.truckId}
                                          onChange={(e) =>
                                            setEditShiftForm(prev => ({
                                              ...prev,
                                              truckId: e.target.value
                                            }))
                                          }
                                          className="w-full px-2.5 py-1.5 text-xs rounded-lg border border-slate-300 bg-white"
                                        >
                                          {trucks.map(t => (
                                            <option key={t.id} value={t.id}>
                                              {t.name} ({t.cuisine})
                                            </option>
                                          ))}
                                        </select>
                                      </div>

                                      <div>
                                        <label className="block text-[11px] font-bold text-slate-700 mb-1">
                                          Location Hub *
                                        </label>
                                        <select
                                          required
                                          value={editShiftForm.locationId}
                                          onChange={(e) =>
                                            setEditShiftForm(prev => ({
                                              ...prev,
                                              locationId: e.target.value
                                            }))
                                          }
                                          className="w-full px-2.5 py-1.5 text-xs rounded-lg border border-slate-300 bg-white"
                                        >
                                          {locations.map(l => (
                                            <option key={l.id} value={l.id}>
                                              {l.name} ({l.city || 'Seattle'})
                                            </option>
                                          ))}
                                        </select>
                                      </div>

                                      <div>
                                        <label className="block text-[11px] font-bold text-slate-700 mb-1">
                                          Date *
                                        </label>
                                        <input
                                          type="date"
                                          required
                                          value={editShiftForm.date}
                                          onChange={(e) =>
                                            setEditShiftForm(prev => ({
                                              ...prev,
                                              date: e.target.value
                                            }))
                                          }
                                          className="w-full px-2.5 py-1.5 text-xs font-mono rounded-lg border border-slate-300 bg-white"
                                        />
                                      </div>

                                      <div>
                                        <label className="block text-[11px] font-bold text-slate-700 mb-1">
                                          Start / End Time
                                        </label>
                                        <div className="grid grid-cols-2 gap-1.5">
                                          <input
                                            type="time"
                                            value={editShiftForm.startTime}
                                            onChange={(e) =>
                                              setEditShiftForm(prev => ({
                                                ...prev,
                                                startTime: e.target.value
                                              }))
                                            }
                                            className="w-full px-2 py-1.5 text-xs font-mono rounded-lg border border-slate-300 bg-white"
                                          />
                                          <input
                                            type="time"
                                            value={editShiftForm.endTime}
                                            onChange={(e) =>
                                              setEditShiftForm(prev => ({
                                                ...prev,
                                                endTime: e.target.value
                                              }))
                                            }
                                            className="w-full px-2 py-1.5 text-xs font-mono rounded-lg border border-slate-300 bg-white"
                                          />
                                        </div>
                                      </div>

                                      <div>
                                        <label className="block text-[11px] font-bold text-slate-700 mb-1">
                                          Spot / Stall #
                                        </label>
                                        <select
                                          value={editShiftForm.spotNumber}
                                          onChange={(e) =>
                                            setEditShiftForm(prev => ({
                                              ...prev,
                                              spotNumber: e.target.value
                                            }))
                                          }
                                          className="w-full px-2.5 py-1.5 text-xs font-mono rounded-lg border border-slate-300 bg-white"
                                        >
                                          {Array.from({ length: maxStalls }, (_, i) => i + 1).map(num => (
                                            <option key={num} value={String(num)}>
                                              Stall #{num}
                                            </option>
                                          ))}
                                        </select>
                                      </div>

                                      <div>
                                        <label className="block text-[11px] font-bold text-slate-700 mb-1">
                                          Shift Status
                                        </label>
                                        <select
                                          value={editShiftForm.status || 'confirmed'}
                                          onChange={(e) =>
                                            setEditShiftForm(prev => ({
                                              ...prev,
                                              status: e.target.value as Schedule['status']
                                            }))
                                          }
                                          className="w-full px-2.5 py-1.5 text-xs rounded-lg border border-slate-300 bg-white"
                                        >
                                          <option value="confirmed">Confirmed</option>
                                          <option value="pending">Pending</option>
                                          <option value="completed">Completed</option>
                                          <option value="cancelled">Cancelled</option>
                                          <option value="rejected">Rejected</option>
                                        </select>
                                      </div>
                                    </div>

                                    <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3">
                                      <input
                                        type="text"
                                        value={editShiftForm.notes}
                                        onChange={(e) =>
                                          setEditShiftForm(prev => ({ ...prev, notes: e.target.value }))
                                        }
                                        placeholder="Shift notes..."
                                        className="flex-1 px-3 py-1.5 text-xs rounded-lg border border-slate-300 bg-white"
                                      />
                                      <div className="flex items-center gap-2 shrink-0">
                                        <button
                                          type="button"
                                          onClick={() => setEditingShiftId(null)}
                                          className="px-3 py-1.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-100 text-xs font-semibold text-slate-700 cursor-pointer"
                                        >
                                          Cancel
                                        </button>
                                        <button
                                          type="submit"
                                          disabled={busyAction === `save_edit_${item.scheduleId}`}
                                          className="px-4 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-bold cursor-pointer"
                                        >
                                          {busyAction === `save_edit_${item.scheduleId}`
                                            ? 'Saving...'
                                            : 'Save Shift Changes'}
                                        </button>
                                      </div>
                                    </div>
                                  </form>
                                </td>
                              </tr>
                            );
                          }

                          return (
                            <tr key={item.scheduleId} className="hover:bg-slate-50/90 transition-colors">
                              <td className="px-4 py-3 font-mono tabular-nums">
                                <div className="font-bold text-slate-900 flex items-center gap-1.5">
                                  <span>{item.date || 'Unscheduled'}</span>
                                  <span
                                    className={`text-[10px] font-sans font-semibold ${
                                      isToday
                                        ? 'text-amber-700'
                                        : isUpcoming
                                        ? 'text-indigo-600'
                                        : 'text-slate-400'
                                    }`}
                                  >
                                    · {isToday ? 'Today' : isUpcoming ? 'Upcoming' : 'Past'}
                                  </span>
                                </div>
                                <div className="text-[11px] text-slate-500 flex items-center gap-1 mt-0.5">
                                  <Clock className="w-3 h-3 text-slate-400" />
                                  <span>
                                    {item.startTime} - {item.endTime}
                                  </span>
                                </div>
                              </td>

                              <td className="px-4 py-3">
                                {isLocMode ? (
                                  <div>
                                    <button
                                      type="button"
                                      onClick={() => {
                                        const foundTruck = trucks.find(t => t.id === item.truckId);
                                        if (foundTruck) openShiftDrilldownForTruck(foundTruck);
                                      }}
                                      className="font-bold text-slate-900 hover:text-indigo-600 hover:underline text-left cursor-pointer"
                                      title="Click to inspect all stops for this Food Truck"
                                    >
                                      {item.truckName}
                                    </button>
                                    <div className="text-[11px] text-slate-500">{item.truckCuisine}</div>
                                  </div>
                                ) : (
                                  <div>
                                    <button
                                      type="button"
                                      onClick={() => {
                                        const foundLoc = locations.find(l => l.id === item.locationId);
                                        if (foundLoc) openShiftDrilldownForLocation(foundLoc);
                                      }}
                                      className="font-bold text-slate-900 hover:text-indigo-600 hover:underline text-left cursor-pointer"
                                      title="Click to inspect all shifts at this Location Hub"
                                    >
                                      {item.locationName}
                                    </button>
                                    <div className="text-[11px] text-slate-500">
                                      {item.locationAddress ? `${item.locationAddress} · ` : ''}
                                      {item.city}, {item.state}
                                    </div>
                                  </div>
                                )}
                              </td>

                              {/* Quick Spot / Stall Reassignment */}
                              <td className="px-4 py-3">
                                <select
                                  value={String(item.spotNumber || 1)}
                                  disabled={busyAction === `quick_shift_${item.scheduleId}`}
                                  onChange={(e) =>
                                    handleQuickUpdateShiftField(item, {
                                      spotNumber: parseInt(e.target.value, 10) || 1
                                    })
                                  }
                                  className="px-2.5 py-1 text-xs font-mono tabular-nums font-semibold rounded-lg border border-slate-200 bg-slate-50 hover:bg-white text-slate-800 cursor-pointer"
                                >
                                  {Array.from(
                                    { length: Math.max(maxStalls, item.spotNumber || 1) },
                                    (_, i) => i + 1
                                  ).map(num => (
                                    <option key={num} value={String(num)}>
                                      Stall #{num}
                                    </option>
                                  ))}
                                </select>
                              </td>

                              {/* Quick Shift Status Reassignment */}
                              <td className="px-4 py-3">
                                <select
                                  value={item.status || 'confirmed'}
                                  disabled={busyAction === `quick_shift_${item.scheduleId}`}
                                  onChange={(e) =>
                                    handleQuickUpdateShiftField(item, {
                                      status: e.target.value as Schedule['status']
                                    })
                                  }
                                  className={`px-2.5 py-1 text-xs font-bold rounded-lg border cursor-pointer ${
                                    item.status === 'confirmed'
                                      ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                                      : item.status === 'pending'
                                      ? 'bg-amber-50 text-amber-800 border-amber-200'
                                      : item.status === 'completed'
                                      ? 'bg-indigo-50 text-indigo-800 border-indigo-200'
                                      : 'bg-rose-50 text-rose-800 border-rose-200'
                                  }`}
                                >
                                  <option value="confirmed">Confirmed</option>
                                  <option value="pending">Pending</option>
                                  <option value="completed">Completed</option>
                                  <option value="cancelled">Cancelled</option>
                                  <option value="rejected">Rejected</option>
                                </select>
                              </td>

                              <td className="px-4 py-3 max-w-xs">
                                <div className="text-xs text-slate-700 truncate">
                                  {item.notes || 'Standard scheduled shift'}
                                </div>
                                <div className="text-[10px] text-slate-400">
                                  Source: {(item.sourceType || 'manual_ghost_shift').replace(/_/g, ' ')}
                                </div>
                              </td>

                              <td className="px-4 py-3 text-right">
                                <div className="inline-flex items-center gap-1.5">
                                  <button
                                    type="button"
                                    onClick={() => handleStartEditShift(item)}
                                    className="px-2.5 py-1.5 rounded-lg border border-slate-200 hover:bg-slate-100 text-slate-700 font-semibold flex items-center gap-1 cursor-pointer whitespace-nowrap shrink-0"
                                  >
                                    <Edit2 className="w-3.5 h-3.5 text-indigo-600" />
                                    <span>Edit</span>
                                  </button>
                                  <button
                                    type="button"
                                    disabled={busyAction === `delete_shift_${item.scheduleId}`}
                                    onClick={() => handleDeleteManagedShift(item)}
                                    title="Delete this scheduled shift"
                                    className="px-2.5 py-1.5 rounded-lg border border-rose-200 bg-rose-50/60 hover:bg-rose-100 text-rose-700 font-semibold flex items-center gap-1 cursor-pointer whitespace-nowrap shrink-0 disabled:opacity-50"
                                  >
                                    <Trash2 className="w-3.5 h-3.5" />
                                    <span>Delete</span>
                                  </button>
                                </div>
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>

              {/* Modal Footer */}
              <div className="px-6 py-3.5 bg-slate-50 border-t border-slate-200 flex items-center justify-between text-xs text-slate-500">
                <span>
                  Showing {visibleShifts.length} of {scopedShifts.length} total shifts
                </span>
                <button
                  type="button"
                  onClick={() => setShiftDrilldownTarget(null)}
                  className="px-4 py-1.5 bg-slate-900 hover:bg-slate-800 text-white font-bold rounded-xl cursor-pointer"
                >
                  Done
                </button>
              </div>
            </div>
          </div>
        );
      })()}
    </div>
  );
};
