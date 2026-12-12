import React, { useState, useEffect, useMemo, useRef, useCallback } from 'react';
import { 
  Building2, MapPin, KeyRound, Eye, EyeOff, 
  Copy, Check, CheckCircle2, AlertCircle, AlertTriangle, Car, Truck, 
  User, Phone, ShieldCheck, Tag, Zap, Clock, 
  Plus, Search, RefreshCw, SlidersHorizontal, 
  Save, CheckSquare, X, Info, FileText,
  Shield, Compass, DoorOpen, Trash2, Users,
  Lock, Layers, Globe, Settings, ChevronDown, ChevronUp, RotateCcw,
  Camera, UploadCloud, Edit3, ExternalLink, Link2, Share2, Mail, UserPlus, Sparkles, Archive
} from 'lucide-react';
import { doc, setDoc, serverTimestamp } from 'firebase/firestore';
import { ref as fbRef, uploadBytes, getDownloadURL } from 'firebase/storage';
import { MapContainer, TileLayer, Marker, Rectangle, Popup, useMap } from 'react-leaflet';
import 'leaflet/dist/leaflet.css';
import L from 'leaflet';

import { db, storage, useAuth } from '../../firebase';
import { 
  Location, 
  LocationStatus, 
  LocationSiteContact, 
  UserProfile, 
  ParkingLocationConfig, 
  ParkingLocationBoundingBox,
  SponsoredPerk,
  HostLocationApplication,
  LocationManagerInvite
} from '../../types';
import { locationService } from '../../services/locationService';
import { userService } from '../../services/userService';
import { LiveAddressLookup, resolveAddressCoordinates, AddressSuggestion } from '../common/LiveAddressLookup';
import { SponsoredPerksManager, compileSponsoredPerksSummary, normalizeLocationPerks } from '../portal/SponsoredPerksManager';

// Leaflet default icon fix
import markerIcon2x from 'leaflet/dist/images/marker-icon-2x.png';
import markerIcon from 'leaflet/dist/images/marker-icon.png';
import markerShadow from 'leaflet/dist/images/marker-shadow.png';

delete (L.Icon.Default.prototype as any)._getIconUrl;
L.Icon.Default.mergeOptions({
  iconUrl: markerIcon,
  iconRetinaUrl: markerIcon2x,
  shadowUrl: markerShadow,
});

// Custom Leaflet DivIcons
const createHubInspectorIcon = (status: string, isSelected: boolean) => {
  const bg = status === 'active' ? '#4f46e5' : status === 'maintenance' ? '#f59e0b' : '#64748b';
  return new L.DivIcon({
    html: `<div style="background-color: ${bg}; border: ${isSelected ? '3px solid #ffffff' : '2px solid #ffffff'}; box-shadow: ${isSelected ? '0 0 0 3px #4f46e5, 0 4px 12px rgba(0,0,0,0.45)' : '0 3px 8px rgba(0,0,0,0.3)'}; width: ${isSelected ? 34 : 26}px; height: ${isSelected ? 34 : 26}px; border-radius: 50%; display: flex; align-items: center; justify-content: center; color: white; font-size: 11px; font-weight: 900;">H</div>`,
    className: 'custom-hub-pin',
    iconSize: [isSelected ? 34 : 26, isSelected ? 34 : 26],
    iconAnchor: [isSelected ? 17 : 13, isSelected ? 17 : 13]
  });
};

const createStallMarkerIcon = (spotNumber: number, isSelected: boolean) => new L.DivIcon({
  html: `<div style="background-color: #059669; border: ${isSelected ? '3px solid #ffffff' : '2px solid #ffffff'}; box-shadow: ${isSelected ? '0 0 0 3px #10b981, 0 4px 12px rgba(0,0,0,0.5)' : '0 3px 8px rgba(0,0,0,0.35)'}; width: ${isSelected ? 34 : 28}px; height: ${isSelected ? 34 : 28}px; border-radius: 50%; display: flex; align-items: center; justify-content: center; color: white; font-size: ${isSelected ? 13 : 11}px; font-weight: 900;">${spotNumber}</div>`,
  className: 'custom-stall-pin',
  iconSize: [isSelected ? 34 : 28, isSelected ? 34 : 28],
  iconAnchor: [isSelected ? 17 : 14, isSelected ? 17 : 14]
});

const createStaffMarkerIcon = (isSelected: boolean) => new L.DivIcon({
  html: `<div style="background-color: #4f46e5; border: ${isSelected ? '3px solid #ffffff' : '2px solid #ffffff'}; box-shadow: ${isSelected ? '0 0 0 3px #6366f1, 0 4px 12px rgba(0,0,0,0.5)' : '0 3px 8px rgba(0,0,0,0.35)'}; width: ${isSelected ? 34 : 28}px; height: ${isSelected ? 34 : 28}px; border-radius: 50%; display: flex; align-items: center; justify-content: center; color: white; font-size: ${isSelected ? 13 : 11}px; font-weight: 900;">P</div>`,
  className: 'custom-staff-pin',
  iconSize: [isSelected ? 34 : 28, isSelected ? 34 : 28],
  iconAnchor: [isSelected ? 17 : 14, isSelected ? 17 : 14]
});

function computeSpotBounds(
  lat: number,
  lng: number,
  lengthFeet: number = 30,
  widthFeet: number = 12,
  orientation: 'north-south' | 'east-west' = 'north-south'
): [[number, number], [number, number]] {
  const lengthMeters = lengthFeet * 0.3048;
  const widthMeters = widthFeet * 0.3048;
  const metersNS = orientation === 'north-south' ? lengthMeters : widthMeters;
  const metersEW = orientation === 'north-south' ? widthMeters : lengthMeters;
  const latDelta = (metersNS / 2) / 111111;
  const cosLat = Math.cos((lat * Math.PI) / 180);
  const lngDelta = (metersEW / 2) / (111111 * (Math.abs(cosLat) > 0.001 ? Math.abs(cosLat) : 1));
  return [
    [lat - latDelta, lng - lngDelta],
    [lat + latDelta, lng + lngDelta]
  ];
}

function boundsToStruct(bounds: [[number, number], [number, number]]): ParkingLocationBoundingBox {
  return {
    south: bounds[0][0],
    west: bounds[0][1],
    north: bounds[1][0],
    east: bounds[1][1]
  };
}

function MapViewSync({ center, zoom = 16 }: { center: [number, number]; zoom?: number }) {
  const map = useMap();
  useEffect(() => {
    map.setView(center, zoom, { animate: true });
  }, [center, zoom, map]);
  return null;
}

export interface UnifiedLocationManagerProps {
  initialLocationId?: string;
  initialTab?: 'core' | 'stalls' | 'amenities' | 'contacts' | 'perks' | 'delegation' | 'applications';
  onSaved?: (location: Location) => void;
  onNavigateToCalendar?: (locationId: string) => void;
  onOpenStandalonePerks?: (locationId: string) => void;
}

export function UnifiedLocationManager({
  initialLocationId,
  initialTab,
  onSaved,
  onNavigateToCalendar,
  onOpenStandalonePerks
}: UnifiedLocationManagerProps) {
  const { currentUser, isSuperAdmin } = useAuth();

  // Core Data
  const [locations, setLocations] = useState<Location[]>([]);
  const [selectedLocationId, setSelectedLocationId] = useState<string>(initialLocationId || '');
  const [allUsers, setAllUsers] = useState<UserProfile[]>([]);
  const [pendingApplications, setPendingApplications] = useState<HostLocationApplication[]>([]);
  const [subManagerInvites, setSubManagerInvites] = useState<LocationManagerInvite[]>([]);
  
  // UI States
  const [loading, setLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);
  const [viewMode, setViewMode] = useState<'editor' | 'inspector'>('editor');
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | LocationStatus>('all');
  const [locationTypeFilter, setLocationTypeFilter] = useState<'verified' | 'ghost' | 'all'>('verified');
  const [activeTab, setActiveTab] = useState<'core' | 'stalls' | 'amenities' | 'contacts' | 'perks' | 'delegation' | 'applications'>(initialTab || 'core');
  
  // Map controls & Inspector Filters
  const [mapTileType, setMapTileType] = useState<'satellite' | 'street'>('satellite');
  const [inspectorTileType, setInspectorTileType] = useState<'satellite' | 'street'>('satellite');
  const [inspectorFilter50Amp, setInspectorFilter50Amp] = useState(false);
  const [inspectorFilter30Amp, setInspectorFilter30Amp] = useState(false);
  const [inspectorFilterRestroom, setInspectorFilterRestroom] = useState(false);
  const [selectedStallIndex, setSelectedStallIndex] = useState<number | 'staff'>(0);
  const [revealGateCode, setRevealGateCode] = useState(false);
  const [isUploadingStaffPhoto, setIsUploadingStaffPhoto] = useState(false);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; message: string } | null>(null);
  
  // Invite Generator Modal
  const [isGeneratingInvite, setIsGeneratingInvite] = useState(false);
  const [inviteEmailTarget, setInviteEmailTarget] = useState('');
  const [createdInviteCode, setCreatedInviteCode] = useState<string | null>(null);

  // Form State for Active Location
  const [formValues, setFormValues] = useState<{
    id: string;
    name: string;
    address: string;
    city: string;
    state: string;
    zipCode: string;
    zone: string;
    latitude: number;
    longitude: number;
    maxTruckCapacity: number;
    operatingHours: string;
    status: LocationStatus;
    has50AmpPower: boolean;
    has30AmpPower: boolean;
    hasPublicRestroom: boolean;
    hasPrivateRestroom: boolean;
    gateAccessCode: string;
    bathroomLocation: string;
    parkingInstructions: string;
    complianceNotes: string;
    truckStalls: ParkingLocationConfig[];
    staffParkingCount: number;
    staffParkingLat: number;
    staffParkingLng: number;
    staffParkingInstructions: string;
    staffParkingPhotoUrl: string;
    staffContactOverrideName: string;
    sponsoredPerks: SponsoredPerk[];
    sponsoredDiscountTerms: string;
    siteContacts: LocationSiteContact[];
    managerUserId: string;
    managerEmail: string;
    coManagerUserIds: string[];
    banner_url: string;
  }>({
    id: '',
    name: '',
    address: '',
    city: 'Bellevue',
    state: 'WA',
    zipCode: '',
    zone: 'Downtown Bellevue',
    latitude: 47.6101,
    longitude: -122.2015,
    maxTruckCapacity: 4,
    operatingHours: '11:00 AM - 2:30 PM',
    status: 'active',
    has50AmpPower: true,
    has30AmpPower: true,
    hasPublicRestroom: true,
    hasPrivateRestroom: false,
    gateAccessCode: '',
    bathroomLocation: '',
    parkingInstructions: '',
    complianceNotes: 'Valid health permit and fire clearance required.',
    truckStalls: [],
    staffParkingCount: 4,
    staffParkingLat: 47.6108,
    staffParkingLng: -122.2008,
    staffParkingInstructions: 'Support vehicles park in subterranean garage stalls.',
    staffParkingPhotoUrl: '',
    staffContactOverrideName: '',
    sponsoredPerks: [],
    sponsoredDiscountTerms: '',
    siteContacts: [],
    managerUserId: '',
    managerEmail: '',
    coManagerUserIds: [],
    banner_url: ''
  });

  const showNotify = (type: 'success' | 'error', message: string) => {
    setFeedback({ type, message });
    setTimeout(() => setFeedback(null), 4500);
  };

  // Load all locations, users, and applications
  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const [allLocs, usersList, appsList] = await Promise.all([
        locationService.getAllLocations({ includeArchived: true, includeClosed: true }),
        isSuperAdmin ? userService.getAllUsers().catch(() => []) : Promise.resolve([]),
        isSuperAdmin ? locationService.getHostLocationApplications({ status: 'pending' }).catch(() => []) : Promise.resolve([])
      ]);

      setLocations(allLocs);
      setAllUsers(usersList);
      setPendingApplications(appsList);

      // Filter available locations based on role:
      // Unclaimed Ghost Locations are strictly visible only to Super Admins.
      // Once claimed (not isGhost and assigned to a user), that assigned user can see it too.
      const authorizedLocs = isSuperAdmin
        ? allLocs
        : allLocs.filter(l => {
            const isUnclaimedGhost = Boolean(l.isGhost || l.managerUserId === 'GHOST_UNCLAIMED');
            if (isUnclaimedGhost) return false;
            return (
              l.managerUserId === currentUser?.uid ||
              l.primaryManagerUid === currentUser?.uid ||
              (Array.isArray(l.coManagerUserIds) && l.coManagerUserIds.includes(currentUser?.uid || ''))
            );
          });

      // Select initial location (prefer Verified Hubs by default for Super Admins)
      if (authorizedLocs.length > 0) {
        const defaultPool = isSuperAdmin
          ? authorizedLocs.filter(l => !l.isGhost && l.managerUserId !== 'GHOST_UNCLAIMED')
          : authorizedLocs;
        const pool = defaultPool.length > 0 ? defaultPool : authorizedLocs;
        const found = authorizedLocs.find(l => l.id === selectedLocationId) || pool[0];
        setSelectedLocationId(found.id);
        populateForm(found);
      }
    } catch (err: any) {
      console.error('[UnifiedLocationManager] Load error:', err);
      showNotify('error', `Failed to load locations: ${err.message}`);
    } finally {
      setLoading(false);
    }
  }, [isSuperAdmin, currentUser, selectedLocationId]);

  useEffect(() => {
    loadData();
  }, []);

  // Sync with external initialLocationId or initialTab updates
  useEffect(() => {
    if (initialTab) {
      setActiveTab(initialTab);
      setViewMode('editor');
    }
  }, [initialTab]);

  useEffect(() => {
    if (initialLocationId && locations.length > 0) {
      const target = locations.find(l => l.id === initialLocationId);
      if (target) {
        setSelectedLocationId(target.id);
        populateForm(target);
      }
    }
  }, [initialLocationId, locations]);

  // Load sub-manager invites when location changes
  useEffect(() => {
    if (!selectedLocationId || selectedLocationId === 'new_location_draft') return;
    locationService.getSubManagerInvitesForLocation(selectedLocationId).then(invites => {
      setSubManagerInvites(invites);
    }).catch(() => {});
  }, [selectedLocationId]);

  // Populate active form
  const populateForm = (loc: Location) => {
    const baseLat = loc.latitude || 47.6101;
    const baseLng = loc.longitude || -122.2015;

    // Normalize stalls
    let stalls: ParkingLocationConfig[] = [];
    if (Array.isArray(loc.parkingLocationConfigs) && loc.parkingLocationConfigs.length > 0) {
      stalls = loc.parkingLocationConfigs.map(s => ({
        ...s,
        latitude: s.latitude || baseLat,
        longitude: s.longitude || baseLng,
        spotLengthFeet: s.spotLengthFeet || 30,
        spotWidthFeet: s.spotWidthFeet || 12,
      }));
    } else {
      const cap = loc.maxTruckCapacity || 4;
      stalls = Array.from({ length: cap }, (_, i) => ({
        spotNumber: i + 1,
        name: `Stall #${i + 1}`,
        latitude: baseLat + (i * 0.00015),
        longitude: baseLng + (i * 0.00018),
        spotLengthFeet: 30,
        spotWidthFeet: 12,
        parkingInstructions: `Designated food truck bay #${i + 1}`
      }));
    }

    const normalizedPerks = normalizeLocationPerks(loc);

    setFormValues({
      id: loc.id,
      name: loc.name || '',
      address: loc.address || '',
      city: loc.city || 'Bellevue',
      state: loc.state || 'WA',
      zipCode: loc.zipCode || '',
      zone: loc.zone || 'Downtown Bellevue',
      latitude: baseLat,
      longitude: baseLng,
      maxTruckCapacity: stalls.length,
      operatingHours: loc.operatingHours || '11:00 AM - 2:30 PM',
      status: loc.status || 'active',
      has50AmpPower: Boolean(loc.has50AmpPower ?? loc.amenities?.has50AmpPower ?? true),
      has30AmpPower: Boolean(loc.has30AmpPower ?? loc.amenities?.has30AmpPower ?? true),
      hasPublicRestroom: Boolean(loc.hasPublicRestroom ?? loc.amenities?.hasPublicRestroom ?? true),
      hasPrivateRestroom: Boolean(loc.hasPrivateRestroom ?? loc.amenities?.hasPrivateRestroom ?? false),
      gateAccessCode: loc.gateAccessCode ?? loc.amenities?.gateAccessCode ?? '',
      bathroomLocation: loc.bathroomLocation ?? loc.amenities?.bathroomLocation ?? '',
      parkingInstructions: loc.parkingInstructions || '',
      complianceNotes: loc.complianceNotes || 'Valid permit required.',
      truckStalls: stalls,
      staffParkingCount: loc.staffParkingCount ?? loc.amenities?.staffParkingCount ?? 4,
      staffParkingLat: loc.staffParkingLat ?? loc.amenities?.staffParkingLat ?? (baseLat + 0.0005),
      staffParkingLng: loc.staffParkingLng ?? loc.amenities?.staffParkingLng ?? (baseLng + 0.0006),
      staffParkingInstructions: loc.staffParkingInstructions ?? loc.amenities?.staffParkingInstructions ?? 'Staff garage parking.',
      staffParkingPhotoUrl: loc.staffParkingPhotoUrl || (loc.amenities as any)?.staffParkingPhotoUrl || '',
      staffContactOverrideName: loc.staffContactOverrideName ?? loc.amenities?.staffContactOverrideName ?? '',
      sponsoredPerks: normalizedPerks,
      sponsoredDiscountTerms: loc.sponsoredDiscountTerms ?? loc.amenities?.sponsoredDiscountTerms ?? '',
      siteContacts: loc.siteContacts || [],
      managerUserId: loc.managerUserId || loc.assignedAdminUid || '',
      managerEmail: loc.managerEmail || loc.assignedAdminEmail || '',
      coManagerUserIds: Array.isArray(loc.coManagerUserIds) ? loc.coManagerUserIds : [],
      banner_url: loc.banner_url || ''
    });
  };

  // Counts for Super Admin hub type toggle
  const locationTypeCounts = useMemo(() => {
    let verified = 0;
    let ghost = 0;
    locations.forEach(loc => {
      const isGhostLoc = Boolean(loc.isGhost || loc.managerUserId === 'GHOST_UNCLAIMED');
      if (isGhostLoc) ghost++;
      else verified++;
    });
    return { verified, ghost, all: locations.length };
  }, [locations]);

  // Filtered Locations List
  const visibleLocations = useMemo(() => {
    return locations.filter(loc => {
      const isGhostLoc = Boolean(loc.isGhost || loc.managerUserId === 'GHOST_UNCLAIMED');

      // 1. Role Authorization: Only Super Admins can see unclaimed Ghost Locations.
      // If a Ghost Location is claimed (!isGhostLoc) and assigned to a user, that user sees it.
      if (!isSuperAdmin) {
        if (isGhostLoc) return false;
        const isAssigned = 
          loc.managerUserId === currentUser?.uid || 
          loc.primaryManagerUid === currentUser?.uid ||
          (Array.isArray(loc.coManagerUserIds) && loc.coManagerUserIds.includes(currentUser?.uid || ''));
        if (!isAssigned) return false;
      } else {
        // Super Admin filter by Verified Hubs vs Ghost Locations (default 'verified')
        if (locationTypeFilter === 'verified' && isGhostLoc) return false;
        if (locationTypeFilter === 'ghost' && !isGhostLoc) return false;
      }

      // 2. Search
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        const match = 
          (loc.name || '').toLowerCase().includes(q) ||
          (loc.address || '').toLowerCase().includes(q) ||
          (loc.city || '').toLowerCase().includes(q) ||
          (loc.managerEmail || '').toLowerCase().includes(q);
        if (!match) return false;
      }

      // 3. Status filter
      if (statusFilter !== 'all' && loc.status !== statusFilter) {
        return false;
      }

      return true;
    });
  }, [locations, isSuperAdmin, currentUser, locationTypeFilter, searchQuery, statusFilter]);

  // Current active location object
  const activeLocation = useMemo(() => {
    return locations.find(l => l.id === selectedLocationId) || null;
  }, [locations, selectedLocationId]);

  // Handle stall drag on Leaflet Map
  const handleStallDrag = (index: number, newLat: number, newLng: number) => {
    setFormValues(v => {
      const updated = [...v.truckStalls];
      if (updated[index]) {
        updated[index] = {
          ...updated[index],
          latitude: newLat,
          longitude: newLng
        };
      }
      return { ...v, truckStalls: updated };
    });
  };

  // Handle staff parking pin drag
  const handleStaffDrag = (newLat: number, newLng: number) => {
    setFormValues(v => ({
      ...v,
      staffParkingLat: newLat,
      staffParkingLng: newLng
    }));
  };

  // Add / Remove Stalls
  const handleAddStall = () => {
    const nextSpot = formValues.truckStalls.length + 1;
    const baseLat = formValues.latitude || 47.6101;
    const baseLng = formValues.longitude || -122.2015;
    const newStall: ParkingLocationConfig = {
      spotNumber: nextSpot,
      name: `Stall #${nextSpot}`,
      latitude: baseLat + ((nextSpot - 1) * 0.00015),
      longitude: baseLng + ((nextSpot - 1) * 0.00018),
      spotLengthFeet: 30,
      spotWidthFeet: 12,
      parkingInstructions: `Designated food truck bay #${nextSpot}`
    };
    setFormValues(v => ({
      ...v,
      truckStalls: [...v.truckStalls, newStall],
      maxTruckCapacity: v.truckStalls.length + 1
    }));
    setSelectedStallIndex(formValues.truckStalls.length);
  };

  const handleRemoveStall = (index: number) => {
    if (formValues.truckStalls.length <= 1) return;
    const updated = formValues.truckStalls
      .filter((_, i) => i !== index)
      .map((s, i) => ({
        ...s,
        spotNumber: i + 1,
        name: `Stall #${i + 1}`
      }));
    setFormValues(v => ({
      ...v,
      truckStalls: updated,
      maxTruckCapacity: updated.length
    }));
    setSelectedStallIndex(0);
  };

  // Photo upload for stall diagram
  const handleStallPhotoUpload = async (file: File) => {
    if (!file || typeof selectedStallIndex !== 'number') return;
    try {
      const fileExt = file.name.split('.').pop() || 'jpg';
      const cleanPath = `locations/${formValues.id || 'draft'}/stalls/stall_${selectedStallIndex + 1}_${Date.now()}.${fileExt}`;
      const storageRef = fbRef(storage, cleanPath);
      await uploadBytes(storageRef, file, { contentType: file.type });
      const downloadUrl = await getDownloadURL(storageRef);

      setFormValues(v => {
        const copy = [...v.truckStalls];
        if (copy[selectedStallIndex]) {
          copy[selectedStallIndex] = { ...copy[selectedStallIndex], photoUrl: downloadUrl };
        }
        return { ...v, truckStalls: copy };
      });
      showNotify('success', `Stall #${selectedStallIndex + 1} diagram uploaded.`);
    } catch (err: any) {
      showNotify('error', `Photo upload failed: ${err.message}`);
    }
  };

  // Photo upload for staff parking entrance
  const handleStaffPhotoUpload = async (file: File) => {
    if (!file) return;
    setIsUploadingStaffPhoto(true);
    try {
      const fileExt = file.name.split('.').pop() || 'jpg';
      const cleanPath = `locations/staff_parking/${formValues.id || 'draft'}_staff_${Date.now()}.${fileExt}`;
      const storageRef = fbRef(storage, cleanPath);
      await uploadBytes(storageRef, file, { contentType: file.type });
      const downloadUrl = await getDownloadURL(storageRef);

      setFormValues(v => ({
        ...v,
        staffParkingPhotoUrl: downloadUrl
      }));
      showNotify('success', 'Staff parking entrance photo uploaded.');
    } catch (err: any) {
      showNotify('error', `Staff photo upload failed: ${err.message}`);
    } finally {
      setIsUploadingStaffPhoto(false);
    }
  };

  // =========================================================================
  // SAVE CANONICAL LOCATION RECORD
  // =========================================================================
  const handleSaveLocation = async () => {
    if (!formValues.name.trim()) {
      showNotify('error', 'Property Name is required.');
      setActiveTab('core');
      return;
    }
    if (!formValues.address.trim()) {
      showNotify('error', 'Street address is required.');
      setActiveTab('core');
      return;
    }

    setIsSaving(true);
    try {
      const targetId = formValues.id || `loc_${Date.now()}`;
      
      // Calculate physical bounding boxes for stalls
      const formattedStalls: ParkingLocationConfig[] = formValues.truckStalls.map((s, idx) => {
        const bounds = computeSpotBounds(
          s.latitude,
          s.longitude,
          s.spotLengthFeet || 30,
          s.spotWidthFeet || 12,
          'north-south'
        );
        return {
          spotNumber: idx + 1,
          name: (s.name || '').trim() || `Stall #${idx + 1}`,
          latitude: Number(s.latitude),
          longitude: Number(s.longitude),
          spotLengthFeet: Number(s.spotLengthFeet) || 30,
          spotWidthFeet: Number(s.spotWidthFeet) || 12,
          parkingInstructions: s.parkingInstructions?.trim() || '',
          photoUrl: s.photoUrl || '',
          boxBounds: boundsToStruct(bounds),
          updatedAt: new Date().toISOString()
        };
      });

      const keyedStalls: Record<string, ParkingLocationConfig> = {};
      formattedStalls.forEach(st => {
        keyedStalls[`spot_${st.spotNumber}`] = st;
      });

      let finalLat = Number(formValues.latitude) || 47.6101;
      let finalLng = Number(formValues.longitude) || -122.2015;
      let finalCity = formValues.city.trim() || 'Bellevue';
      let finalState = formValues.state.trim() || 'WA';
      let finalZip = formValues.zipCode.trim();

      if (formValues.address.trim() && (Math.abs(finalLat - 47.6101) < 0.0001 && Math.abs(finalLng - -122.2015) < 0.0001)) {
        const resolved = await resolveAddressCoordinates(formValues.address.trim(), finalCity, finalState, finalZip);
        if (resolved) {
          finalLat = Number(resolved.lat.toFixed(6));
          finalLng = Number(resolved.lng.toFixed(6));
          if (resolved.city) finalCity = resolved.city;
          if (resolved.state) finalState = resolved.state;
          if (resolved.zip && !finalZip) finalZip = resolved.zip;
        }
      }

      const existingLoc = locations.find(l => l.id === targetId);
      const hasClaimedManager = Boolean(
        formValues.managerUserId &&
        formValues.managerUserId !== 'GHOST_UNCLAIMED'
      );
      const preserveGhostFlag = existingLoc?.isGhost ? !hasClaimedManager : false;

      const compiledPerkSummary =
        compileSponsoredPerksSummary(formValues.sponsoredPerks) || formValues.sponsoredDiscountTerms.trim();

      const canonicalPayload: Partial<Location> = {
        id: targetId,
        name: formValues.name.trim(),
        address: formValues.address.trim(),
        city: finalCity,
        state: finalState,
        zipCode: finalZip,
        zone: formValues.zone.trim() || `${finalCity} Hub`,
        latitude: finalLat,
        longitude: finalLng,
        maxTruckCapacity: formattedStalls.length,
        operatingHours: formValues.operatingHours.trim(),
        status: formValues.status,
        has50AmpPower: Boolean(formValues.has50AmpPower),
        has30AmpPower: Boolean(formValues.has30AmpPower),
        hasPublicRestroom: Boolean(formValues.hasPublicRestroom),
        hasPrivateRestroom: Boolean(formValues.hasPrivateRestroom),
        gateAccessCode: formValues.gateAccessCode.trim(),
        bathroomLocation: formValues.bathroomLocation.trim(),
        parkingInstructions: formValues.parkingInstructions.trim(),
        complianceNotes: formValues.complianceNotes.trim(),
        parkingLocationConfigs: formattedStalls,
        parkingLocations: keyedStalls,
        staffParkingCount: Number(formValues.staffParkingCount) || 4,
        staffParkingLat: Number(formValues.staffParkingLat) || (finalLat + 0.0005),
        staffParkingLng: Number(formValues.staffParkingLng) || (finalLng + 0.0006),
        staffParkingInstructions: formValues.staffParkingInstructions.trim(),
        staffParkingPhotoUrl: formValues.staffParkingPhotoUrl,
        staffContactOverrideName: formValues.staffContactOverrideName.trim(),
        sponsoredPerks: formValues.sponsoredPerks,
        sponsoredDiscountTerms: compiledPerkSummary,
        siteContacts: formValues.siteContacts,
        managerUserId: preserveGhostFlag ? 'GHOST_UNCLAIMED' : formValues.managerUserId,
        managerEmail: formValues.managerEmail,
        primaryManagerUid: preserveGhostFlag ? '' : formValues.managerUserId,
        coManagerUserIds: formValues.coManagerUserIds,
        assignedAdminUid: preserveGhostFlag ? '' : formValues.managerUserId,
        assignedAdminEmail: formValues.managerEmail,
        banner_url: formValues.banner_url,
        ...(existingLoc?.isGhost !== undefined
          ? {
              isGhost: preserveGhostFlag,
              verificationStatus: preserveGhostFlag ? (existingLoc.verificationStatus || 'unverified') : 'verified',
              ...(existingLoc.ghostSource ? { ghostSource: existingLoc.ghostSource } : {}),
              ...(existingLoc.publicCalendarEmbedUrl ? { publicCalendarEmbedUrl: existingLoc.publicCalendarEmbedUrl } : {}),
              ...(existingLoc.externalScheduleUrl ? { externalScheduleUrl: existingLoc.externalScheduleUrl } : {}),
              ...(existingLoc.icalFeedUrl ? { icalFeedUrl: existingLoc.icalFeedUrl } : {})
            }
          : {}),
        amenities: {
          has50AmpPower: Boolean(formValues.has50AmpPower),
          has30AmpPower: Boolean(formValues.has30AmpPower),
          hasPublicRestroom: Boolean(formValues.hasPublicRestroom),
          hasPrivateRestroom: Boolean(formValues.hasPrivateRestroom),
          gateAccessCode: formValues.gateAccessCode.trim(),
          bathroomLocation: formValues.bathroomLocation.trim(),
          staffParkingCount: Number(formValues.staffParkingCount) || 4,
          staffParkingLat: Number(formValues.staffParkingLat) || (finalLat + 0.0005),
          staffParkingLng: Number(formValues.staffParkingLng) || (finalLng + 0.0006),
          staffParkingInstructions: formValues.staffParkingInstructions.trim(),
          staffParkingPhotoUrl: formValues.staffParkingPhotoUrl,
          staffContactOverrideName: formValues.staffContactOverrideName.trim(),
          sponsoredPerks: formValues.sponsoredPerks,
          sponsoredDiscountTerms: compiledPerkSummary
        }
      };

      const locRef = doc(db, 'locations', targetId);
      await setDoc(locRef, {
        ...canonicalPayload,
        updatedAt: serverTimestamp(),
        createdAt: formValues.id ? serverTimestamp() : serverTimestamp()
      }, { merge: true });

      await locationService.updateLocation(targetId, canonicalPayload);

      // If Super Admin reassigned the manager, sync the user doc
      if (isSuperAdmin && formValues.managerUserId) {
        const assignedUser = allUsers.find(u => u.uid === formValues.managerUserId);
        if (assignedUser) {
          const updatedAssigned = Array.from(new Set([...(assignedUser.assignedLocations || []), targetId]));
          const nextRole = assignedUser.role === 'super_admin' ? 'super_admin' : 'location_admin';
          await userService.updateUserRole(assignedUser.uid, nextRole, updatedAssigned);
        }
      }

      showNotify('success', `Saved location configuration for "${canonicalPayload.name}".`);
      await loadData();
      if (onSaved) onSaved(canonicalPayload as Location);
    } catch (err: any) {
      console.error('[UnifiedLocationManager] Save error:', err);
      showNotify('error', `Failed to save location: ${err.message}`);
    } finally {
      setIsSaving(false);
    }
  };

  // =========================================================================
  // SUB-MANAGER INVITE ACTIONS (Privacy-preserving delegation)
  // =========================================================================
  const handleGenerateInvite = async () => {
    if (!activeLocation) return;
    setIsGeneratingInvite(true);
    try {
      const { code } = await locationService.createSubManagerInvite(
        activeLocation.id,
        activeLocation.name,
        currentUser?.uid || 'manager',
        currentUser?.email || '',
        inviteEmailTarget.trim() || undefined
      );

      setCreatedInviteCode(code);
      setInviteEmailTarget('');
      const updatedInvites = await locationService.getSubManagerInvitesForLocation(activeLocation.id);
      setSubManagerInvites(updatedInvites);
      showNotify('success', `Created invite code: ${code}`);
    } catch (err: any) {
      showNotify('error', `Failed to generate invite: ${err.message}`);
    } finally {
      setIsGeneratingInvite(false);
    }
  };

  const handleCopyInviteLink = (code: string) => {
    const link = `${window.location.origin}/auth?invite=${code}`;
    navigator.clipboard.writeText(link);
    setCopiedKey(code);
    setTimeout(() => setCopiedKey(null), 2500);
    showNotify('success', 'Invite link copied to clipboard.');
  };

  const handleRemoveSubManager = async (subManagerUid: string) => {
    if (!activeLocation) return;
    try {
      await locationService.removeSubManager(activeLocation.id, subManagerUid);
      setFormValues(v => ({
        ...v,
        coManagerUserIds: v.coManagerUserIds.filter(id => id !== subManagerUid)
      }));
      showNotify('success', 'Sub-manager removed from this location.');
      await loadData();
    } catch (err: any) {
      showNotify('error', `Failed to remove sub-manager: ${err.message}`);
    }
  };

  // =========================================================================
  // APPLICATION APPROVAL & DECLINE (Super Admin Only)
  // =========================================================================
  const handleApproveApplication = async (app: HostLocationApplication) => {
    if (!confirm(`Approve "${app.propertyName}" and onboard as an active location?`)) return;
    try {
      const newLocId = await locationService.approveHostLocationApplication(app.id, currentUser?.uid || 'admin');
      showNotify('success', `Approved "${app.propertyName}". Added to active locations.`);
      await loadData();
      setSelectedLocationId(newLocId);
      setActiveTab('core');
    } catch (err: any) {
      showNotify('error', `Approval failed: ${err.message}`);
    }
  };

  const handleDeclineApplication = async (appId: string) => {
    const reason = prompt('Please enter a brief note for declining:');
    if (reason === null) return;
    try {
      await locationService.declineHostLocationApplication(appId, reason, currentUser?.uid || 'admin');
      showNotify('success', 'Application marked as declined.');
      await loadData();
    } catch (err: any) {
      showNotify('error', `Decline failed: ${err.message}`);
    }
  };

  return (
    <div className="w-full space-y-6">
      {/* Top Banner / Feedback Message */}
      {feedback && (
        <div className={`p-4 rounded-2xl text-xs font-semibold flex items-center justify-between border ${
          feedback.type === 'success' 
            ? 'bg-emerald-50 text-emerald-900 border-emerald-200 dark:bg-emerald-950/60 dark:text-emerald-200 dark:border-emerald-800' 
            : 'bg-rose-50 text-rose-900 border-rose-200 dark:bg-rose-950/60 dark:text-rose-200 dark:border-rose-800'
        }`}>
          <div className="flex items-center gap-2">
            {feedback.type === 'success' ? <CheckCircle2 className="w-4 h-4 text-emerald-600" /> : <AlertTriangle className="w-4 h-4 text-rose-600" />}
            <span>{feedback.message}</span>
          </div>
          <button type="button" onClick={() => setFeedback(null)} className="p-1 hover:opacity-70">
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Main Header & Property Switcher */}
      <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl p-6 sm:p-8 shadow-xs">
        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-6 pb-6 border-b border-slate-100 dark:border-slate-800">
          <div>
            <div className="flex items-center gap-2 mb-1.5">
              <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-black uppercase tracking-wider bg-indigo-50 dark:bg-indigo-950 text-indigo-700 dark:text-indigo-300 border border-indigo-200 dark:border-indigo-800">
                <Building2 className="w-3.5 h-3.5" />
                {isSuperAdmin ? 'Master Regional Locations Management' : 'Property Location Manager'}
              </span>
              <span className="text-xs text-slate-400">
                {isSuperAdmin ? 'Super Admin Full Authority' : 'Assigned Location Admin'}
              </span>
            </div>
            <h1 className="text-2xl sm:text-3xl font-black text-slate-900 dark:text-white tracking-tight">
              Locations & Stalls Console
            </h1>
            <p className="mt-1 text-xs sm:text-sm text-slate-600 dark:text-slate-400 max-w-2xl">
              Configure food truck hubs, drag-and-drop satellite stall boundaries, access gates, restrooms, and manage location delegation.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            {/* Console Editor vs Regional Satellite Inspector Switcher */}
            <div className="inline-flex items-center bg-slate-100 dark:bg-slate-800 p-1 rounded-2xl border border-slate-200 dark:border-slate-700">
              <button
                type="button"
                onClick={() => setViewMode('editor')}
                className={`px-3.5 py-2 rounded-xl text-xs font-extrabold transition-colors flex items-center gap-1.5 cursor-pointer ${
                  viewMode === 'editor'
                    ? 'bg-indigo-600 text-white shadow-xs'
                    : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                <SlidersHorizontal className="w-3.5 h-3.5" />
                <span>Console Editor</span>
              </button>
              <button
                type="button"
                onClick={() => setViewMode('inspector')}
                className={`px-3.5 py-2 rounded-xl text-xs font-extrabold transition-colors flex items-center gap-1.5 cursor-pointer ${
                  viewMode === 'inspector'
                    ? 'bg-indigo-600 text-white shadow-xs'
                    : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                <Globe className="w-3.5 h-3.5" />
                <span>Satellite Inspector</span>
              </button>
            </div>

            {isSuperAdmin && (
              <button
                type="button"
                onClick={() => {
                  setViewMode('editor');
                  setActiveTab('applications');
                }}
                className={`relative inline-flex items-center gap-2 px-4 py-2.5 rounded-2xl text-xs font-bold transition-all border cursor-pointer ${
                  activeTab === 'applications' && viewMode === 'editor'
                    ? 'bg-amber-500 text-slate-950 border-amber-600 shadow-sm'
                    : 'bg-amber-50 dark:bg-amber-950/40 text-amber-900 dark:text-amber-200 border-amber-300 dark:border-amber-800 hover:bg-amber-100'
                }`}
              >
                <Clock className="w-4 h-4 text-amber-700" />
                <span>Host Signups</span>
                {pendingApplications.length > 0 && (
                  <span className="px-2 py-0.5 rounded-full text-[10px] font-black bg-rose-600 text-white animate-pulse tabular-nums">
                    {pendingApplications.length}
                  </span>
                )}
              </button>
            )}

            {isSuperAdmin && (
              <button
                type="button"
                onClick={() => {
                  const draftId = `loc_${Date.now()}`;
                  setSelectedLocationId(draftId);
                  setFormValues({
                    id: draftId,
                    name: 'New Food Truck Hub',
                    address: '1000 108th Ave NE',
                    city: 'Bellevue',
                    state: 'WA',
                    zipCode: '98004',
                    zone: 'Downtown Bellevue',
                    latitude: 47.6101,
                    longitude: -122.2015,
                    maxTruckCapacity: 4,
                    operatingHours: '11:00 AM - 2:30 PM',
                    status: 'active',
                    has50AmpPower: true,
                    has30AmpPower: true,
                    hasPublicRestroom: true,
                    hasPrivateRestroom: false,
                    gateAccessCode: '',
                    bathroomLocation: '',
                    parkingInstructions: 'Designated bays on site.',
                    complianceNotes: 'Valid permit required.',
                    truckStalls: [
                      { spotNumber: 1, name: 'Stall #1', latitude: 47.6101, longitude: -122.2015, spotLengthFeet: 30, spotWidthFeet: 12 },
                      { spotNumber: 2, name: 'Stall #2', latitude: 47.61025, longitude: -122.20132, spotLengthFeet: 30, spotWidthFeet: 12 }
                    ],
                    staffParkingCount: 4,
                    staffParkingLat: 47.6106,
                    staffParkingLng: -122.2009,
                    staffParkingInstructions: 'Support vehicles park in subterranean garage stalls.',
                    staffParkingPhotoUrl: '',
                    staffContactOverrideName: '',
                    sponsoredPerks: [],
                    sponsoredDiscountTerms: '',
                    siteContacts: [],
                    managerUserId: currentUser?.uid || '',
                    managerEmail: currentUser?.email || '',
                    coManagerUserIds: [],
                    banner_url: ''
                  });
                  setViewMode('editor');
                  setActiveTab('core');
                }}
                className="inline-flex items-center gap-2 px-4 py-2.5 bg-indigo-600 hover:bg-indigo-700 text-white rounded-2xl text-xs font-bold transition-all shadow-xs cursor-pointer"
              >
                <Plus className="w-4 h-4" />
                <span>Add Property</span>
              </button>
            )}

            <button
              type="button"
              onClick={handleSaveLocation}
              disabled={isSaving}
              className="inline-flex items-center gap-2 px-5 py-2.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-2xl text-xs font-extrabold transition-all shadow-sm cursor-pointer disabled:opacity-50"
            >
              {isSaving ? <RefreshCw className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
              <span>{isSaving ? 'Saving...' : 'Save Changes'}</span>
            </button>
          </div>
        </div>

        {/* Property Selector Strip */}
        <div className="mt-6 space-y-3">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
            <div className="relative flex-1 max-w-md">
              <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search by property, city, or address..."
                className="w-full pl-10 pr-4 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-xs text-slate-800 dark:text-slate-100 placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-indigo-500"
              />
            </div>

            <div className="flex flex-wrap items-center gap-2 text-xs">
              {isSuperAdmin && (
                <div className="inline-flex items-center bg-slate-100 dark:bg-slate-800 p-1 rounded-xl border border-slate-200 dark:border-slate-700 mr-2">
                  <button
                    type="button"
                    onClick={() => setLocationTypeFilter('verified')}
                    className={`px-3 py-1 rounded-lg text-xs font-extrabold transition-colors cursor-pointer ${
                      locationTypeFilter === 'verified'
                        ? 'bg-emerald-600 text-white shadow-2xs'
                        : 'text-slate-600 dark:text-slate-300 hover:text-slate-900'
                    }`}
                  >
                    Verified Hubs ({locationTypeCounts.verified})
                  </button>
                  <button
                    type="button"
                    onClick={() => setLocationTypeFilter('ghost')}
                    className={`px-3 py-1 rounded-lg text-xs font-extrabold transition-colors cursor-pointer flex items-center gap-1 ${
                      locationTypeFilter === 'ghost'
                        ? 'bg-amber-500 text-slate-950 shadow-2xs'
                        : 'text-slate-600 dark:text-slate-300 hover:text-slate-900'
                    }`}
                  >
                    <span>Ghost Locations ({locationTypeCounts.ghost})</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setLocationTypeFilter('all')}
                    className={`px-3 py-1 rounded-lg text-xs font-extrabold transition-colors cursor-pointer ${
                      locationTypeFilter === 'all'
                        ? 'bg-indigo-600 text-white shadow-2xs'
                        : 'text-slate-600 dark:text-slate-300 hover:text-slate-900'
                    }`}
                  >
                    All ({locationTypeCounts.all})
                  </button>
                </div>
              )}

              <span className="text-slate-500 font-semibold mr-1">Status:</span>
              {(['all', 'active', 'maintenance', 'closed'] as const).map(st => (
                <button
                  key={st}
                  type="button"
                  onClick={() => setStatusFilter(st)}
                  className={`px-3 py-1 rounded-lg text-xs font-bold capitalize transition-colors cursor-pointer ${
                    statusFilter === st
                      ? 'bg-indigo-600 text-white'
                      : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200'
                  }`}
                >
                  {st}
                </button>
              ))}
            </div>
          </div>

          {/* Cards for available locations */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 pt-2">
            {visibleLocations.map(loc => {
              const isSelected = selectedLocationId === loc.id;
              const stallsCount = loc.parkingLocationConfigs?.length || loc.maxTruckCapacity || 4;
              const isGhostLoc = Boolean(loc.isGhost || loc.managerUserId === 'GHOST_UNCLAIMED');
              return (
                <button
                  key={loc.id}
                  type="button"
                  onClick={() => {
                    setSelectedLocationId(loc.id);
                    populateForm(loc);
                    if (activeTab === 'applications') setActiveTab('core');
                  }}
                  className={`p-4 rounded-2xl border text-left transition-all cursor-pointer flex flex-col justify-between ${
                    isSelected
                      ? 'bg-indigo-600 text-white border-indigo-600 shadow-sm ring-2 ring-indigo-300 dark:ring-indigo-800'
                      : isGhostLoc
                      ? 'bg-amber-50/40 dark:bg-amber-950/20 text-slate-800 dark:text-slate-100 border-amber-300/80 dark:border-amber-800 hover:border-amber-400'
                      : 'bg-white dark:bg-slate-950 text-slate-800 dark:text-slate-100 border-slate-200 dark:border-slate-800 hover:border-indigo-300'
                  }`}
                >
                  <div className="flex items-center justify-between gap-1 mb-1.5">
                    <span className={`text-[10px] font-black uppercase tracking-wider truncate ${isSelected ? 'text-indigo-200' : 'text-slate-400'}`}>
                      {loc.city || 'Bellevue'}, {loc.state || 'WA'}
                    </span>
                    <div className="flex items-center gap-1 shrink-0">
                      {isGhostLoc && (
                        <span className={`px-2 py-0.5 rounded-full text-[9px] font-black uppercase tracking-wider ${
                          isSelected
                            ? 'bg-amber-300 text-slate-950'
                            : 'bg-amber-100 text-amber-900 border border-amber-300'
                        }`}>
                          Unclaimed Ghost
                        </span>
                      )}
                      <span className={`px-2 py-0.5 rounded-full text-[10px] font-black capitalize ${
                        loc.status === 'active' 
                          ? (isSelected ? 'bg-emerald-400 text-slate-950' : 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300')
                          : 'bg-slate-200 text-slate-700'
                      }`}>
                        {loc.status || 'active'}
                      </span>
                    </div>
                  </div>
                  <div className="font-extrabold text-sm truncate" title={loc.name}>
                    {loc.name}
                  </div>
                  <div className={`text-[11px] mt-1.5 flex items-center justify-between font-medium ${isSelected ? 'text-indigo-100' : 'text-slate-500 dark:text-slate-400'}`}>
                    <span className="truncate max-w-[140px]">{loc.address.split(',')[0]}</span>
                    <span className="font-bold">{stallsCount} Stalls</span>
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      </section>

      {/* Detail Workspace Viewport */}
      {viewMode === 'inspector' ? (
        /* REGIONAL SATELLITE INSPECTOR VIEWPORT */
        <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl p-6 sm:p-8 space-y-6">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 border-b border-slate-100 dark:border-slate-800 pb-4">
            <div>
              <h2 className="text-xl font-black text-slate-900 dark:text-white flex items-center gap-2">
                <Globe className="w-5 h-5 text-indigo-600" />
                <span>Regional Multi-Hub Satellite Inspector</span>
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                Inspect all managed location hubs across the region, filter by electrical or restroom amenities, and jump directly to stall configuration.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <div className="flex items-center bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl p-1 text-xs">
                <button
                  type="button"
                  onClick={() => setInspectorTileType('satellite')}
                  className={`px-3 py-1 rounded-lg font-bold transition-colors cursor-pointer ${
                    inspectorTileType === 'satellite' ? 'bg-indigo-600 text-white' : 'text-slate-600 dark:text-slate-400'
                  }`}
                >
                  Satellite
                </button>
                <button
                  type="button"
                  onClick={() => setInspectorTileType('street')}
                  className={`px-3 py-1 rounded-lg font-bold transition-colors cursor-pointer ${
                    inspectorTileType === 'street' ? 'bg-indigo-600 text-white' : 'text-slate-600 dark:text-slate-400'
                  }`}
                >
                  Street Vector
                </button>
              </div>

              <button
                type="button"
                onClick={() => setInspectorFilter50Amp(v => !v)}
                className={`px-3 py-1.5 rounded-xl text-xs font-bold border transition-colors cursor-pointer ${
                  inspectorFilter50Amp
                    ? 'bg-amber-500 text-slate-950 border-amber-600'
                    : 'bg-slate-50 dark:bg-slate-800 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700'
                }`}
              >
                ⚡ 50A Power
              </button>
              <button
                type="button"
                onClick={() => setInspectorFilter30Amp(v => !v)}
                className={`px-3 py-1.5 rounded-xl text-xs font-bold border transition-colors cursor-pointer ${
                  inspectorFilter30Amp
                    ? 'bg-amber-500 text-slate-950 border-amber-600'
                    : 'bg-slate-50 dark:bg-slate-800 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700'
                }`}
              >
                🔌 30A Power
              </button>
              <button
                type="button"
                onClick={() => setInspectorFilterRestroom(v => !v)}
                className={`px-3 py-1.5 rounded-xl text-xs font-bold border transition-colors cursor-pointer ${
                  inspectorFilterRestroom
                    ? 'bg-indigo-600 text-white border-indigo-600'
                    : 'bg-slate-50 dark:bg-slate-800 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700'
                }`}
              >
                🚻 Restrooms
              </button>
            </div>
          </div>

          <div className="h-[480px] w-full rounded-2xl overflow-hidden border border-slate-300 dark:border-slate-700 relative z-0">
            <MapContainer
              center={[formValues.latitude || 47.6101, formValues.longitude || -122.2015]}
              zoom={13}
              className="w-full h-full"
            >
              <MapViewSync center={[formValues.latitude || 47.6101, formValues.longitude || -122.2015]} zoom={13} />
              {inspectorTileType === 'satellite' ? (
                <TileLayer
                  url="https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}"
                  attribution="Tiles &copy; Esri &mdash; Source: Esri, i-cubed, USDA, USGS"
                  maxZoom={19}
                />
              ) : (
                <TileLayer
                  url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
                  attribution="&copy; OpenStreetMap contributors"
                  maxZoom={19}
                />
              )}

              {visibleLocations
                .filter(loc => {
                  if (inspectorFilter50Amp && !(loc.has50AmpPower ?? loc.amenities?.has50AmpPower)) return false;
                  if (inspectorFilter30Amp && !(loc.has30AmpPower ?? loc.amenities?.has30AmpPower)) return false;
                  if (inspectorFilterRestroom && !(loc.hasPublicRestroom ?? loc.amenities?.hasPublicRestroom ?? loc.hasPrivateRestroom ?? loc.amenities?.hasPrivateRestroom)) return false;
                  return true;
                })
                .map(loc => {
                  const isSelected = loc.id === selectedLocationId;
                  const activePerksCount = normalizeLocationPerks(loc).filter(p => p.isActive).length;
                  return (
                    <Marker
                      key={loc.id}
                      position={[loc.latitude || 47.6101, loc.longitude || -122.2015]}
                      icon={createHubInspectorIcon(loc.status || 'active', isSelected)}
                      eventHandlers={{
                        click: () => {
                          setSelectedLocationId(loc.id);
                          populateForm(loc);
                        }
                      }}
                    >
                      <Popup>
                        <div className="p-1.5 space-y-1.5 min-w-[200px]">
                          <div className="font-extrabold text-xs text-slate-900">{loc.name}</div>
                          <div className="text-[11px] text-slate-600">{loc.address}</div>
                          <div className="flex flex-wrap items-center gap-1 text-[10px] font-bold">
                            <span className="px-2 py-0.5 rounded bg-indigo-100 text-indigo-800 tabular-nums">
                              {loc.parkingLocationConfigs?.length || loc.maxTruckCapacity || 4} Stalls
                            </span>
                            {activePerksCount > 0 && (
                              <span className="px-2 py-0.5 rounded bg-emerald-100 text-emerald-800 tabular-nums">
                                {activePerksCount} Perks
                              </span>
                            )}
                          </div>
                          <button
                            type="button"
                            onClick={() => {
                              setSelectedLocationId(loc.id);
                              populateForm(loc);
                              setViewMode('editor');
                              setActiveTab('stalls');
                            }}
                            className="w-full mt-1.5 px-3 py-1.5 bg-indigo-600 text-white rounded-lg text-[11px] font-bold cursor-pointer"
                          >
                            Edit Hub &amp; Stalls
                          </button>
                        </div>
                      </Popup>
                    </Marker>
                  );
                })}
            </MapContainer>
          </div>
        </section>
      ) : activeTab === 'applications' && isSuperAdmin ? (
        /* PENDING APPLICATIONS REVIEW SECTION */
        <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl p-6 sm:p-8 space-y-6">
          <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-4">
            <div>
              <h2 className="text-xl font-black text-slate-900 dark:text-white flex items-center gap-2">
                <Clock className="w-5 h-5 text-amber-500" />
                <span>Pending Host Property Applications</span>
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                Review submissions from property owners applying to host food trucks. Approving creates the location and binds the user account as Property Manager.
              </p>
            </div>
            <button
              type="button"
              onClick={() => setActiveTab('core')}
              className="text-xs font-bold text-slate-500 hover:text-slate-800 px-3 py-1.5 bg-slate-100 rounded-xl"
            >
              Back to Locations Editor
            </button>
          </div>

          {pendingApplications.length === 0 ? (
            <div className="text-center py-12 text-slate-400 space-y-2">
              <CheckCircle2 className="w-10 h-10 mx-auto text-emerald-500/80" />
              <p className="font-bold text-sm">All caught up!</p>
              <p className="text-xs">No pending host location applications at this time.</p>
            </div>
          ) : (
            <div className="space-y-4">
              {pendingApplications.map(app => (
                <div key={app.id} className="p-5 rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-950/40 space-y-4">
                  <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
                    <div>
                      <h3 className="text-base font-extrabold text-slate-900 dark:text-white">
                        {app.propertyName}
                      </h3>
                      <p className="text-xs text-slate-600 dark:text-slate-300 flex items-center gap-1.5 mt-0.5">
                        <MapPin className="w-3.5 h-3.5 text-indigo-500 shrink-0" />
                        <span>{app.streetAddress}, {app.city}, {app.state} {app.zipCode}</span>
                      </p>
                    </div>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => handleDeclineApplication(app.id)}
                        className="px-4 py-2 bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 rounded-xl text-xs font-bold transition-colors cursor-pointer"
                      >
                        Decline
                      </button>
                      <button
                        type="button"
                        onClick={() => handleApproveApplication(app)}
                        className="px-5 py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-xs font-extrabold transition-colors shadow-xs cursor-pointer"
                      >
                        Approve & Create Location
                      </button>
                    </div>
                  </div>

                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs bg-white dark:bg-slate-900 p-3.5 rounded-xl border border-slate-200 dark:border-slate-800">
                    <div>
                      <span className="text-slate-400 block text-[10px] font-bold uppercase">Contact</span>
                      <span className="font-bold text-slate-800 dark:text-slate-200">{app.contactName}</span>
                      <span className="text-slate-500 block text-[11px]">{app.contactEmail}</span>
                    </div>
                    <div>
                      <span className="text-slate-400 block text-[10px] font-bold uppercase">Phone</span>
                      <span className="font-bold text-slate-800 dark:text-slate-200">{app.contactPhone || 'N/A'}</span>
                    </div>
                    <div>
                      <span className="text-slate-400 block text-[10px] font-bold uppercase">Capacity</span>
                      <span className="font-bold text-slate-800 dark:text-slate-200">{app.maxTruckCapacity || 4} Trucks</span>
                      <span className="text-slate-500 block text-[11px]">{app.operatingHours}</span>
                    </div>
                    <div>
                      <span className="text-slate-400 block text-[10px] font-bold uppercase">Power Hookups</span>
                      <span className="font-bold text-slate-800 dark:text-slate-200">
                        {[app.has50AmpPower && '50A', app.has30AmpPower && '30A'].filter(Boolean).join(', ') || 'No electrical'}
                      </span>
                    </div>
                  </div>

                  {app.parkingInstructions && (
                    <p className="text-xs text-slate-600 dark:text-slate-400 italic">
                      "{app.parkingInstructions}"
                    </p>
                  )}
                </div>
              ))}
            </div>
          )}
        </section>
      ) : (
        /* ACTIVE LOCATION EDIT TABS & VIEWPORT */
        <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl p-6 sm:p-8 space-y-6">
          {/* Section Navigation Tabs */}
          <div className="flex items-center gap-2 border-b border-slate-200 dark:border-slate-800 pb-3 overflow-x-auto">
            <button
              type="button"
              onClick={() => setActiveTab('core')}
              className={`px-4 py-2 rounded-xl text-xs font-extrabold transition-colors whitespace-nowrap cursor-pointer ${
                activeTab === 'core'
                  ? 'bg-slate-900 dark:bg-white text-white dark:text-slate-900 shadow-xs'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              1. Core Property Details
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('stalls')}
              className={`px-4 py-2 rounded-xl text-xs font-extrabold transition-colors whitespace-nowrap cursor-pointer ${
                activeTab === 'stalls'
                  ? 'bg-slate-900 dark:bg-white text-white dark:text-slate-900 shadow-xs'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              2. Satellite Stalls ({formValues.truckStalls.length})
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('amenities')}
              className={`px-4 py-2 rounded-xl text-xs font-extrabold transition-colors whitespace-nowrap cursor-pointer ${
                activeTab === 'amenities'
                  ? 'bg-slate-900 dark:bg-white text-white dark:text-slate-900 shadow-xs'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              3. Power, Gates & Staff Garage
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('contacts')}
              className={`px-4 py-2 rounded-xl text-xs font-extrabold transition-colors whitespace-nowrap cursor-pointer ${
                activeTab === 'contacts'
                  ? 'bg-slate-900 dark:bg-white text-white dark:text-slate-900 shadow-xs'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              4. Emergency Contacts
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('perks')}
              className={`px-4 py-2 rounded-xl text-xs font-extrabold transition-colors whitespace-nowrap cursor-pointer flex items-center gap-1.5 ${
                activeTab === 'perks'
                  ? 'bg-emerald-600 text-white shadow-xs'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              <Tag className="w-3.5 h-3.5" />
              <span>5. Sponsored Perks ({formValues.sponsoredPerks.filter(p => p.isActive).length})</span>
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('delegation')}
              className={`px-4 py-2 rounded-xl text-xs font-extrabold transition-colors whitespace-nowrap cursor-pointer ${
                activeTab === 'delegation'
                  ? 'bg-slate-900 dark:bg-white text-white dark:text-slate-900 shadow-xs'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              {isSuperAdmin ? '6. Manager Assignment' : '6. Sub-Manager Invites'}
            </button>
          </div>

          {/* TAB 1: CORE DETAILS */}
          {activeTab === 'core' && (
            <div className="space-y-6 animate-in fade-in">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                <div>
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 uppercase tracking-wider mb-1.5">
                    Property / Plaza Name *
                  </label>
                  <input
                    type="text"
                    value={formValues.name}
                    onChange={(e) => setFormValues(v => ({ ...v, name: e.target.value }))}
                    placeholder="e.g., Bellevue Corporate Plaza"
                    className="w-full px-3.5 py-2.5 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-sm font-semibold focus:outline-none focus:ring-2 focus:ring-indigo-500"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 uppercase tracking-wider mb-1.5">
                    Operating Status
                  </label>
                  <select
                    value={formValues.status}
                    onChange={(e) => setFormValues(v => ({ ...v, status: e.target.value as LocationStatus }))}
                    className="w-full px-3.5 py-2.5 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-sm font-semibold focus:outline-none focus:ring-2 focus:ring-indigo-500"
                  >
                    <option value="active">Active (Visible in public schedule & open for shifts)</option>
                    <option value="maintenance">Maintenance (Temporarily locked)</option>
                    <option value="closed">Closed / Archived (Hidden from directory)</option>
                  </select>
                </div>

                <div className="md:col-span-2">
                  <LiveAddressLookup
                    label="Physical Street Address *"
                    required
                    value={formValues.address}
                    placeholder="Search or paste street address (e.g., 1000 108th Ave NE, Bellevue, WA 98004)"
                    onChange={(val) => setFormValues(v => ({ ...v, address: val }))}
                    onAddressSelect={(suggestion: AddressSuggestion) => {
                      const nextLat = suggestion.lat;
                      const nextLng = suggestion.lng ?? suggestion.lon;
                      setFormValues(v => {
                        const resolvedLat = typeof nextLat === 'number' && !isNaN(nextLat) ? Number(nextLat.toFixed(6)) : v.latitude;
                        const resolvedLng = typeof nextLng === 'number' && !isNaN(nextLng) ? Number(nextLng.toFixed(6)) : v.longitude;
                        const latChanged = resolvedLat !== v.latitude || resolvedLng !== v.longitude;
                        const updatedStalls = latChanged
                          ? v.truckStalls.map((s, idx) => ({
                              ...s,
                              latitude: Number((resolvedLat + idx * 0.00015).toFixed(6)),
                              longitude: Number((resolvedLng + idx * 0.00018).toFixed(6))
                            }))
                          : v.truckStalls;
                        return {
                          ...v,
                          address: suggestion.formatted || suggestion.fullAddress || suggestion.street || v.address,
                          city: suggestion.city || v.city,
                          state: suggestion.state || v.state,
                          zipCode: suggestion.zip || v.zipCode,
                          zone: suggestion.city ? `${suggestion.city} Hub` : v.zone,
                          latitude: resolvedLat,
                          longitude: resolvedLng,
                          staffParkingLat: latChanged ? Number((resolvedLat + 0.0005).toFixed(6)) : v.staffParkingLat,
                          staffParkingLng: latChanged ? Number((resolvedLng + 0.0006).toFixed(6)) : v.staffParkingLng,
                          truckStalls: updatedStalls
                        };
                      });
                    }}
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 uppercase tracking-wider mb-1.5">
                    City & State
                  </label>
                  <div className="grid grid-cols-2 gap-2">
                    <input
                      type="text"
                      value={formValues.city}
                      onChange={(e) => setFormValues(v => ({ ...v, city: e.target.value }))}
                      placeholder="City (e.g. Bellevue)"
                      className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-sm font-semibold focus:outline-none focus:ring-2 focus:ring-indigo-500"
                    />
                    <input
                      type="text"
                      value={formValues.state}
                      onChange={(e) => setFormValues(v => ({ ...v, state: e.target.value.toUpperCase() }))}
                      placeholder="State (e.g. WA)"
                      maxLength={2}
                      className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-sm font-semibold focus:outline-none focus:ring-2 focus:ring-indigo-500"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 uppercase tracking-wider mb-1.5">
                    Zip Code & District Zone
                  </label>
                  <div className="grid grid-cols-2 gap-2">
                    <input
                      type="text"
                      value={formValues.zipCode}
                      onChange={(e) => setFormValues(v => ({ ...v, zipCode: e.target.value }))}
                      placeholder="Zip Code"
                      className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-sm font-semibold focus:outline-none focus:ring-2 focus:ring-indigo-500"
                    />
                    <input
                      type="text"
                      value={formValues.zone}
                      onChange={(e) => setFormValues(v => ({ ...v, zone: e.target.value }))}
                      placeholder="Regional Zone"
                      className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-sm font-semibold focus:outline-none focus:ring-2 focus:ring-indigo-500"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 uppercase tracking-wider mb-1.5">
                    Center Coordinates (Latitude / Longitude)
                  </label>
                  <div className="grid grid-cols-2 gap-2">
                    <input
                      type="number"
                      step="any"
                      value={formValues.latitude}
                      onChange={(e) => setFormValues(v => ({ ...v, latitude: parseFloat(e.target.value) || 0 }))}
                      className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-sm font-mono focus:outline-none focus:ring-2 focus:ring-indigo-500"
                    />
                    <input
                      type="number"
                      step="any"
                      value={formValues.longitude}
                      onChange={(e) => setFormValues(v => ({ ...v, longitude: parseFloat(e.target.value) || 0 }))}
                      className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-sm font-mono focus:outline-none focus:ring-2 focus:ring-indigo-500"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 uppercase tracking-wider mb-1.5">
                    Operating Service Hours
                  </label>
                  <input
                    type="text"
                    value={formValues.operatingHours}
                    onChange={(e) => setFormValues(v => ({ ...v, operatingHours: e.target.value }))}
                    placeholder="e.g. 10:30 AM - 2:30 PM"
                    className="w-full px-3.5 py-2.5 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-sm font-semibold focus:outline-none focus:ring-2 focus:ring-indigo-500"
                  />
                  <div className="flex flex-wrap items-center gap-1.5 mt-2">
                    <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 mr-1">Quick Presets:</span>
                    {[
                      { label: 'Lunch (10:30a - 2:30p)', value: '10:30 AM - 2:30 PM' },
                      { label: 'Dinner (4:30p - 8:30p)', value: '4:30 PM - 8:30 PM' },
                      { label: 'All-Day (8:00a - 6:00p)', value: '08:00 AM - 6:00 PM' },
                      { label: 'Extended (7:00a - 9:00p)', value: '07:00 AM - 9:00 PM' }
                    ].map(preset => (
                      <button
                        key={preset.label}
                        type="button"
                        onClick={() => setFormValues(v => ({ ...v, operatingHours: preset.value }))}
                        className="px-2.5 py-1 rounded-lg bg-slate-100 hover:bg-indigo-50 dark:bg-slate-800 dark:hover:bg-indigo-950/60 text-slate-700 dark:text-slate-300 hover:text-indigo-700 dark:hover:text-indigo-300 border border-slate-200 dark:border-slate-700 text-[11px] font-semibold transition-colors cursor-pointer"
                      >
                        {preset.label}
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* TAB 2: INTERACTIVE SATELLITE STALLS (LEAFLET) */}
          {activeTab === 'stalls' && (
            <div className="space-y-6 animate-in fade-in">
              <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 bg-slate-50 dark:bg-slate-800/60 p-4 rounded-2xl border border-slate-200 dark:border-slate-700">
                <div>
                  <h3 className="text-sm font-black text-slate-900 dark:text-white flex items-center gap-2">
                    <Compass className="w-4 h-4 text-emerald-600" />
                    <span>Leaflet Satellite Stall Coordinator</span>
                  </h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                    Drag green numbered pins directly on the satellite map to position food truck stalls.
                  </p>
                </div>

                <div className="flex items-center gap-2">
                  <div className="flex items-center bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl p-1 text-xs">
                    <button
                      type="button"
                      onClick={() => setMapTileType('satellite')}
                      className={`px-3 py-1 rounded-lg font-bold transition-colors ${
                        mapTileType === 'satellite' ? 'bg-indigo-600 text-white' : 'text-slate-600 dark:text-slate-400'
                      }`}
                    >
                      Satellite
                    </button>
                    <button
                      type="button"
                      onClick={() => setMapTileType('street')}
                      className={`px-3 py-1 rounded-lg font-bold transition-colors ${
                        mapTileType === 'street' ? 'bg-indigo-600 text-white' : 'text-slate-600 dark:text-slate-400'
                      }`}
                    >
                      Street
                    </button>
                  </div>

                  <button
                    type="button"
                    onClick={handleAddStall}
                    className="px-3.5 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold rounded-xl flex items-center gap-1.5 transition-colors"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>Add Stall</span>
                  </button>
                </div>
              </div>

              {/* Leaflet Map Canvas */}
              <div className="h-[420px] w-full rounded-2xl overflow-hidden border border-slate-300 dark:border-slate-700 relative z-0">
                <MapContainer
                  center={[formValues.latitude, formValues.longitude]}
                  zoom={17}
                  className="w-full h-full"
                >
                  <MapViewSync center={[formValues.latitude, formValues.longitude]} zoom={17} />
                  
                  {mapTileType === 'satellite' ? (
                    <TileLayer
                      url="https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}"
                      attribution="Tiles &copy; Esri &mdash; Source: Esri, i-cubed, USDA, USGS"
                      maxZoom={19}
                    />
                  ) : (
                    <TileLayer
                      url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
                      attribution="&copy; OpenStreetMap contributors"
                      maxZoom={19}
                    />
                  )}

                  {/* Stall Markers & Bounding Boxes */}
                  {formValues.truckStalls.map((stall, idx) => {
                    const isSelected = selectedStallIndex === idx;
                    const bounds = computeSpotBounds(
                      stall.latitude,
                      stall.longitude,
                      stall.spotLengthFeet || 30,
                      stall.spotWidthFeet || 12,
                      'north-south'
                    );

                    return (
                      <React.Fragment key={stall.spotNumber || idx}>
                        <Rectangle
                          bounds={bounds}
                          pathOptions={{
                            color: isSelected ? '#10b981' : '#059669',
                            weight: isSelected ? 3 : 1.5,
                            fillColor: isSelected ? '#10b981' : '#059669',
                            fillOpacity: isSelected ? 0.35 : 0.2
                          }}
                        />
                        <Marker
                          position={[stall.latitude, stall.longitude]}
                          icon={createStallMarkerIcon(stall.spotNumber, isSelected)}
                          draggable={true}
                          eventHandlers={{
                            dragend: (e) => {
                              const pos = e.target.getLatLng();
                              handleStallDrag(idx, pos.lat, pos.lng);
                            },
                            click: () => {
                              setSelectedStallIndex(idx);
                            }
                          }}
                        >
                          <Popup>
                            <div className="text-xs p-1">
                              <strong>{stall.name || `Stall #${stall.spotNumber}`}</strong>
                              <p className="text-[11px] text-slate-500 mt-0.5">Drag to reposition stall coordinates.</p>
                            </div>
                          </Popup>
                        </Marker>
                      </React.Fragment>
                    );
                  })}

                  {/* Staff Parking Marker */}
                  <Marker
                    position={[formValues.staffParkingLat, formValues.staffParkingLng]}
                    icon={createStaffMarkerIcon(selectedStallIndex === 'staff')}
                    draggable={true}
                    eventHandlers={{
                      dragend: (e) => {
                        const pos = e.target.getLatLng();
                        handleStaffDrag(pos.lat, pos.lng);
                      },
                      click: () => {
                        setSelectedStallIndex('staff');
                      }
                    }}
                  >
                    <Popup>
                      <div className="text-xs p-1">
                        <strong>Staff Parking Bay</strong>
                        <p className="text-[11px] text-slate-500 mt-0.5">Support vehicle garage entrance pin.</p>
                      </div>
                    </Popup>
                  </Marker>
                </MapContainer>
              </div>

              {/* Stall Details List & Form */}
              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <h4 className="text-xs font-bold text-slate-700 dark:text-slate-300 uppercase tracking-wider">
                    Configured Stalls ({formValues.truckStalls.length})
                  </h4>
                  <span className="text-[11px] text-slate-400">
                    Selected: Stall #{typeof selectedStallIndex === 'number' ? selectedStallIndex + 1 : 'Staff'}
                  </span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                  {formValues.truckStalls.map((st, idx) => (
                    <div
                      key={st.spotNumber || idx}
                      onClick={() => setSelectedStallIndex(idx)}
                      className={`p-3.5 rounded-2xl border transition-all cursor-pointer ${
                        selectedStallIndex === idx
                          ? 'bg-emerald-50/80 dark:bg-emerald-950/40 border-emerald-500 ring-2 ring-emerald-300'
                          : 'bg-slate-50 dark:bg-slate-800 border-slate-200 dark:border-slate-700 hover:border-slate-300'
                      }`}
                    >
                      <div className="flex items-center justify-between mb-2">
                        <span className="font-extrabold text-xs text-slate-900 dark:text-white flex items-center gap-1.5">
                          <span className="w-5 h-5 bg-emerald-600 text-white rounded-full flex items-center justify-center text-[10px]">
                            {st.spotNumber}
                          </span>
                          {st.name || `Stall #${st.spotNumber}`}
                        </span>
                        {formValues.truckStalls.length > 1 && (
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              handleRemoveStall(idx);
                            }}
                            className="p-1 text-slate-400 hover:text-rose-600"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>

                      <div className="text-[11px] font-mono text-slate-500 space-y-0.5">
                        <div>Lat: {st.latitude.toFixed(5)}</div>
                        <div>Lng: {st.longitude.toFixed(5)}</div>
                        <div>Dim: {st.spotLengthFeet || 30}ft × {st.spotWidthFeet || 12}ft</div>
                      </div>

                      <input
                        type="text"
                        value={st.parkingInstructions || ''}
                        onClick={(e) => e.stopPropagation()}
                        onChange={(e) => {
                          const val = e.target.value;
                          setFormValues(v => {
                            const copy = [...v.truckStalls];
                            copy[idx] = { ...copy[idx], parkingInstructions: val };
                            return { ...v, truckStalls: copy };
                          });
                        }}
                        placeholder="Specific stall instructions..."
                        className="mt-2 w-full px-2.5 py-1 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg text-xs"
                      />

                      <div className="mt-2 flex items-center justify-between gap-2 pt-2 border-t border-slate-200/70 dark:border-slate-700/70">
                        {st.photoUrl ? (
                          <a
                            href={st.photoUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            onClick={(e) => e.stopPropagation()}
                            className="inline-flex items-center gap-1 text-[11px] font-bold text-emerald-700 dark:text-emerald-400 hover:underline"
                          >
                            <Camera className="w-3 h-3" />
                            <span>View Stall Diagram</span>
                          </a>
                        ) : (
                          <span className="text-[10px] text-slate-400">No stall photo</span>
                        )}

                        <label
                          onClick={(e) => e.stopPropagation()}
                          className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-[10px] font-bold text-slate-700 dark:text-slate-300 hover:border-indigo-400 cursor-pointer"
                        >
                          <UploadCloud className="w-3 h-3 text-indigo-500" />
                          <span>Upload Diagram</span>
                          <input
                            type="file"
                            accept="image/*"
                            className="hidden"
                            onChange={(e) => {
                              const file = e.target.files?.[0];
                              if (file) {
                                setSelectedStallIndex(idx);
                                handleStallPhotoUpload(file);
                              }
                            }}
                          />
                        </label>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}

          {/* TAB 3: AMENITIES, GATES & STAFF PARKING */}
          {activeTab === 'amenities' && (
            <div className="space-y-6 animate-in fade-in">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 space-y-3">
                  <h4 className="text-xs font-bold text-slate-900 dark:text-white uppercase tracking-wider flex items-center gap-2">
                    <Zap className="w-4 h-4 text-amber-500" />
                    <span>Electrical Power Amenities</span>
                  </h4>
                  
                  <label className="flex items-center gap-3 cursor-pointer text-xs font-semibold text-slate-800 dark:text-slate-200">
                    <input
                      type="checkbox"
                      checked={formValues.has50AmpPower}
                      onChange={(e) => setFormValues(v => ({ ...v, has50AmpPower: e.target.checked }))}
                      className="w-4 h-4 rounded text-indigo-600 focus:ring-indigo-500"
                    />
                    <span>50 Amp NEMA 14-50 Commercial Hookup</span>
                  </label>

                  <label className="flex items-center gap-3 cursor-pointer text-xs font-semibold text-slate-800 dark:text-slate-200">
                    <input
                      type="checkbox"
                      checked={formValues.has30AmpPower}
                      onChange={(e) => setFormValues(v => ({ ...v, has30AmpPower: e.target.checked }))}
                      className="w-4 h-4 rounded text-indigo-600 focus:ring-indigo-500"
                    />
                    <span>30 Amp Standard RV/Trailer Plug</span>
                  </label>
                </div>

                <div className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 space-y-3">
                  <h4 className="text-xs font-bold text-slate-900 dark:text-white uppercase tracking-wider flex items-center gap-2">
                    <DoorOpen className="w-4 h-4 text-indigo-500" />
                    <span>Restroom Facilities</span>
                  </h4>

                  <label className="flex items-center gap-3 cursor-pointer text-xs font-semibold text-slate-800 dark:text-slate-200">
                    <input
                      type="checkbox"
                      checked={formValues.hasPublicRestroom}
                      onChange={(e) => setFormValues(v => ({ ...v, hasPublicRestroom: e.target.checked }))}
                      className="w-4 h-4 rounded text-indigo-600 focus:ring-indigo-500"
                    />
                    <span>Public Restrooms Available on Site</span>
                  </label>

                  <label className="flex items-center gap-3 cursor-pointer text-xs font-semibold text-slate-800 dark:text-slate-200">
                    <input
                      type="checkbox"
                      checked={formValues.hasPrivateRestroom}
                      onChange={(e) => setFormValues(v => ({ ...v, hasPrivateRestroom: e.target.checked }))}
                      className="w-4 h-4 rounded text-indigo-600 focus:ring-indigo-500"
                    />
                    <span>Private Tenant / Keycard Access Only</span>
                  </label>
                </div>
              </div>

              {/* Gate Codes & Restroom Directions */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 uppercase tracking-wider mb-1.5 flex items-center justify-between">
                    <span className="flex items-center gap-1.5">
                      <KeyRound className="w-3.5 h-3.5 text-amber-500" />
                      <span>Security Gate / Keybox Access Code</span>
                    </span>
                    <span className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => setRevealGateCode(v => !v)}
                        className="text-[11px] font-bold text-indigo-600 dark:text-indigo-400 hover:underline flex items-center gap-1 cursor-pointer"
                      >
                        {revealGateCode ? <EyeOff className="w-3 h-3" /> : <Eye className="w-3 h-3" />}
                        <span>{revealGateCode ? 'Mask' : 'Reveal'}</span>
                      </button>
                      {formValues.gateAccessCode && (
                        <button
                          type="button"
                          onClick={() => {
                            navigator.clipboard.writeText(formValues.gateAccessCode);
                            setCopiedKey('gate_code');
                            setTimeout(() => setCopiedKey(null), 2000);
                            showNotify('success', 'Gate access code copied.');
                          }}
                          className="text-[11px] font-bold text-emerald-600 dark:text-emerald-400 hover:underline flex items-center gap-1 cursor-pointer"
                        >
                          {copiedKey === 'gate_code' ? <Check className="w-3 h-3" /> : <Copy className="w-3 h-3" />}
                          <span>{copiedKey === 'gate_code' ? 'Copied' : 'Copy'}</span>
                        </button>
                      )}
                    </span>
                  </label>
                  <input
                    type={revealGateCode ? 'text' : 'password'}
                    value={formValues.gateAccessCode}
                    onChange={(e) => setFormValues(v => ({ ...v, gateAccessCode: e.target.value }))}
                    placeholder="e.g. #4829 or Master Keybox code"
                    className="w-full px-3.5 py-2.5 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-sm font-semibold focus:outline-none focus:ring-2 focus:ring-indigo-500"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 uppercase tracking-wider mb-1.5">
                    Restroom Directions &amp; Location Access Info
                  </label>
                  <input
                    type="text"
                    value={formValues.bathroomLocation}
                    onChange={(e) => setFormValues(v => ({ ...v, bathroomLocation: e.target.value }))}
                    placeholder="e.g. Building lobby 1st floor, pass security desk"
                    className="w-full px-3.5 py-2.5 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-sm font-semibold focus:outline-none focus:ring-2 focus:ring-indigo-500"
                  />
                </div>
              </div>

              {/* Staff Parking Garage Details */}
              <div className="p-5 rounded-2xl bg-indigo-50/50 dark:bg-indigo-950/30 border border-indigo-200 dark:border-indigo-800 space-y-4">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <div>
                    <h4 className="text-xs font-bold text-indigo-950 dark:text-indigo-200 uppercase tracking-wider flex items-center gap-2">
                      <Car className="w-4 h-4 text-indigo-600" />
                      <span>Off-Site Staff / Support Parking Area</span>
                    </h4>
                    <p className="text-[11px] text-slate-600 dark:text-slate-400 mt-0.5">
                      Pin position draggable in Tab 2 ({formValues.staffParkingLat.toFixed(5)}, {formValues.staffParkingLng.toFixed(5)})
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <a
                      href={`https://www.google.com/maps/search/?api=1&query=${formValues.staffParkingLat},${formValues.staffParkingLng}`}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-white dark:bg-slate-900 border border-indigo-200 dark:border-indigo-700 rounded-xl text-xs font-bold text-indigo-700 dark:text-indigo-300 hover:bg-indigo-100 transition-colors"
                    >
                      <ExternalLink className="w-3.5 h-3.5" />
                      <span>Send Staff Parking Link to Phone</span>
                    </a>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                  <div>
                    <label className="block text-xs font-bold text-slate-600 dark:text-slate-400 mb-1">
                      Staff Parking Stalls Count
                    </label>
                    <input
                      type="number"
                      value={formValues.staffParkingCount}
                      onChange={(e) => setFormValues(v => ({ ...v, staffParkingCount: parseInt(e.target.value) || 0 }))}
                      className="w-full px-3 py-2 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl text-sm font-semibold tabular-nums"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-slate-600 dark:text-slate-400 mb-1">
                      Staff Garage Access Instructions
                    </label>
                    <input
                      type="text"
                      value={formValues.staffParkingInstructions}
                      onChange={(e) => setFormValues(v => ({ ...v, staffParkingInstructions: e.target.value }))}
                      placeholder="e.g. Stalls 40-54 in subterranean level P2"
                      className="w-full px-3 py-2 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl text-sm font-semibold"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-slate-600 dark:text-slate-400 mb-1">
                      On-Site Garage Contact Override
                    </label>
                    <input
                      type="text"
                      value={formValues.staffContactOverrideName}
                      onChange={(e) => setFormValues(v => ({ ...v, staffContactOverrideName: e.target.value }))}
                      placeholder="e.g. Garage Attendant Desk (Ext 410)"
                      className="w-full px-3 py-2 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl text-sm font-semibold"
                    />
                  </div>
                </div>

                {/* Staff Garage Entrance Photo Upload */}
                <div className="pt-3 border-t border-indigo-200/60 dark:border-indigo-800/60 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div className="flex items-center gap-3">
                    {formValues.staffParkingPhotoUrl ? (
                      <img
                        src={formValues.staffParkingPhotoUrl}
                        alt="Staff parking entrance"
                        className="w-16 h-12 rounded-xl object-cover border border-indigo-200 dark:border-indigo-700"
                      />
                    ) : (
                      <div className="w-16 h-12 rounded-xl bg-white dark:bg-slate-900 border border-dashed border-indigo-300 dark:border-indigo-700 flex items-center justify-center text-indigo-400">
                        <Camera className="w-4 h-4" />
                      </div>
                    )}
                    <div>
                      <span className="text-xs font-bold text-slate-800 dark:text-slate-200 block">
                        Staff Garage Entrance Visual Guide
                      </span>
                      <span className="text-[11px] text-slate-500 dark:text-slate-400">
                        Upload a photo of the support vehicle garage ramp or designated lot entrance.
                      </span>
                    </div>
                  </div>

                  <label className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold transition-colors cursor-pointer shrink-0">
                    {isUploadingStaffPhoto ? <RefreshCw className="w-3.5 h-3.5 animate-spin" /> : <UploadCloud className="w-3.5 h-3.5" />}
                    <span>{isUploadingStaffPhoto ? 'Uploading...' : 'Upload Entrance Photo'}</span>
                    <input
                      type="file"
                      accept="image/*"
                      className="hidden"
                      disabled={isUploadingStaffPhoto}
                      onChange={(e) => {
                        const file = e.target.files?.[0];
                        if (file) handleStaffPhotoUpload(file);
                      }}
                    />
                  </label>
                </div>
              </div>
            </div>
          )}

          {/* TAB 4: EMERGENCY CONTACTS */}
          {activeTab === 'contacts' && (
            <div className="space-y-6 animate-in fade-in">
              <div className="flex items-center justify-between">
                <div>
                  <h4 className="text-xs font-bold text-slate-900 dark:text-white uppercase tracking-wider">
                    Site Operations & Emergency Contacts
                  </h4>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Contacts accessible to food truck drivers and kitchen staff during on-site shifts.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    const newContact: LocationSiteContact = {
                      id: `contact_${Date.now()}`,
                      name: '',
                      role: 'On-site Security / Facility Escort',
                      phone: ''
                    };
                    setFormValues(v => ({ ...v, siteContacts: [...v.siteContacts, newContact] }));
                  }}
                  className="px-3.5 py-1.5 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl text-xs font-bold flex items-center gap-1.5 transition-colors"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Add Contact</span>
                </button>
              </div>

              {formValues.siteContacts.length === 0 ? (
                <div className="text-center py-8 text-slate-400 text-xs">
                  No additional site contacts listed. Click "Add Contact" to add building managers or security desks.
                </div>
              ) : (
                <div className="space-y-3">
                  {formValues.siteContacts.map((contact, idx) => (
                    <div key={contact.id || idx} className="p-3.5 rounded-2xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 flex flex-col sm:flex-row sm:items-center gap-3">
                      <input
                        type="text"
                        value={contact.name}
                        onChange={(e) => {
                          const val = e.target.value;
                          setFormValues(v => {
                            const copy = [...v.siteContacts];
                            copy[idx] = { ...copy[idx], name: val };
                            return { ...v, siteContacts: copy };
                          });
                        }}
                        placeholder="Contact Name"
                        className="px-3 py-2 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl text-xs font-semibold flex-1"
                      />
                      <input
                        type="text"
                        value={contact.role}
                        onChange={(e) => {
                          const val = e.target.value;
                          setFormValues(v => {
                            const copy = [...v.siteContacts];
                            copy[idx] = { ...copy[idx], role: val };
                            return { ...v, siteContacts: copy };
                          });
                        }}
                        placeholder="Role / Title"
                        className="px-3 py-2 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl text-xs font-semibold flex-1"
                      />
                      <input
                        type="text"
                        value={contact.phone}
                        onChange={(e) => {
                          const val = e.target.value;
                          setFormValues(v => {
                            const copy = [...v.siteContacts];
                            copy[idx] = { ...copy[idx], phone: val };
                            return { ...v, siteContacts: copy };
                          });
                        }}
                        placeholder="Direct Phone #"
                        className="px-3 py-2 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl text-xs font-semibold w-40"
                      />
                      <button
                        type="button"
                        onClick={() => {
                          setFormValues(v => ({
                            ...v,
                            siteContacts: v.siteContacts.filter((_, i) => i !== idx)
                          }));
                        }}
                        className="p-2 text-slate-400 hover:text-rose-600 transition-colors"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* TAB 5: SPONSORED PERKS & COUPONS */}
          {activeTab === 'perks' && (
            <div className="space-y-4 animate-in fade-in">
              {onOpenStandalonePerks && (
                <div className="flex items-center justify-between p-3.5 rounded-2xl bg-emerald-50/70 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-800/80 text-xs">
                  <div className="flex items-center gap-2 text-emerald-950 dark:text-emerald-200 font-semibold">
                    <Tag className="w-4 h-4 text-emerald-600 shrink-0" />
                    <span>Managing sponsored discounts &amp; coupons for <strong>{formValues.name || 'this property'}</strong>.</span>
                  </div>
                  <button
                    type="button"
                    onClick={() => onOpenStandalonePerks(formValues.id)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white dark:bg-slate-900 border border-emerald-300 dark:border-emerald-700 text-emerald-700 dark:text-emerald-300 font-bold hover:bg-emerald-100 transition-colors cursor-pointer shrink-0"
                  >
                    <ExternalLink className="w-3.5 h-3.5" />
                    <span>Open Full Perks Console</span>
                  </button>
                </div>
              )}

              <SponsoredPerksManager
                mode="embedded"
                embeddedPerks={formValues.sponsoredPerks}
                onEmbeddedPerksChange={(perks) => setFormValues(v => ({ ...v, sponsoredPerks: perks }))}
                embeddedComplianceNotes={formValues.complianceNotes}
                onEmbeddedComplianceNotesChange={(notes) => setFormValues(v => ({ ...v, complianceNotes: notes }))}
                onSaveEmbedded={handleSaveLocation}
                isSavingEmbedded={isSaving}
              />
            </div>
          )}

          {/* TAB 6: DELEGATION & OWNERSHIP */}
          {activeTab === 'delegation' && (
            <div className="space-y-6 animate-in fade-in">
              {isSuperAdmin ? (
                /* SUPER ADMIN VIEW: FULL MANAGER ASSIGNMENT */
                <div className="space-y-5">
                  <div className="border-b border-slate-100 dark:border-slate-800 pb-3">
                    <h4 className="text-sm font-black text-slate-900 dark:text-white flex items-center gap-2">
                      <ShieldCheck className="w-4 h-4 text-purple-600" />
                      <span>Primary Location Manager Assignment</span>
                    </h4>
                    <p className="text-xs text-slate-500 mt-0.5">
                      Super Admin Authority: Designate which user account manages this location hub.
                    </p>
                  </div>

                  <div className="p-4 rounded-2xl bg-purple-50/60 dark:bg-purple-950/30 border border-purple-200 dark:border-purple-800 space-y-4">
                    <label className="block text-xs font-bold text-purple-950 dark:text-purple-200">
                      Select Primary Location Manager:
                    </label>
                    
                    <select
                      value={formValues.managerUserId}
                      onChange={(e) => {
                        const targetUid = e.target.value;
                        const userObj = allUsers.find(u => u.uid === targetUid);
                        setFormValues(v => ({
                          ...v,
                          managerUserId: targetUid,
                          managerEmail: userObj?.email || ''
                        }));
                      }}
                      className="w-full px-3.5 py-2.5 bg-white dark:bg-slate-900 border border-purple-300 dark:border-purple-700 rounded-xl text-sm font-semibold focus:outline-none focus:ring-2 focus:ring-purple-500"
                    >
                      <option value="">-- Unassigned (Super Admin Managed) --</option>
                      {allUsers.map(u => (
                        <option key={u.uid} value={u.uid}>
                          {u.name} ({u.email}) — [{u.role}]
                        </option>
                      ))}
                    </select>

                    <div className="text-xs text-purple-800 dark:text-purple-300">
                      Current Manager Account: <strong className="font-bold">{formValues.managerEmail || 'None assigned'}</strong>
                    </div>
                  </div>
                </div>
              ) : (
                /* LOCATION MANAGER VIEW: SUB-MANAGER INVITE CODES (No global user DB exposure) */
                <div className="space-y-5">
                  <div className="border-b border-slate-100 dark:border-slate-800 pb-3">
                    <h4 className="text-sm font-black text-slate-900 dark:text-white flex items-center gap-2">
                      <UserPlus className="w-4 h-4 text-indigo-600" />
                      <span>Sub-Manager Invitation Link & Access Codes</span>
                    </h4>
                    <p className="text-xs text-slate-500 mt-0.5">
                      Generate a secure sign-up link or 6-character code to invite an assistant manager to this location.
                    </p>
                  </div>

                  <div className="p-5 rounded-2xl bg-indigo-50/70 dark:bg-indigo-950/40 border border-indigo-200 dark:border-indigo-800 space-y-4">
                    <h5 className="text-xs font-black uppercase tracking-wider text-indigo-900 dark:text-indigo-200">
                      Generate New Manager Invite Code
                    </h5>
                    
                    <div className="flex flex-col sm:flex-row items-center gap-3">
                      <input
                        type="email"
                        value={inviteEmailTarget}
                        onChange={(e) => setInviteEmailTarget(e.target.value)}
                        placeholder="Optional: Enter colleague's email address"
                        className="flex-1 w-full px-3.5 py-2 bg-white dark:bg-slate-900 border border-indigo-200 dark:border-indigo-800 rounded-xl text-xs font-semibold focus:outline-none focus:ring-2 focus:ring-indigo-500"
                      />
                      <button
                        type="button"
                        onClick={handleGenerateInvite}
                        disabled={isGeneratingInvite}
                        className="w-full sm:w-auto px-5 py-2 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl text-xs font-extrabold transition-all shadow-xs cursor-pointer disabled:opacity-50 flex items-center justify-center gap-2"
                      >
                        {isGeneratingInvite ? <RefreshCw className="w-3.5 h-3.5 animate-spin" /> : <Link2 className="w-3.5 h-3.5" />}
                        <span>Create Invite Code</span>
                      </button>
                    </div>

                    {createdInviteCode && (
                      <div className="p-4 bg-emerald-50 dark:bg-emerald-950/60 border border-emerald-300 dark:border-emerald-800 rounded-xl flex flex-col sm:flex-row sm:items-center justify-between gap-3 animate-in fade-in">
                        <div>
                          <span className="text-[10px] font-bold text-emerald-800 uppercase block">Active Code:</span>
                          <span className="text-lg font-black font-mono text-emerald-950 dark:text-emerald-100 tracking-wider">
                            {createdInviteCode}
                          </span>
                        </div>
                        <button
                          type="button"
                          onClick={() => handleCopyInviteLink(createdInviteCode)}
                          className="px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-xs font-bold flex items-center gap-1.5 transition-colors"
                        >
                          {copiedKey === createdInviteCode ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                          <span>{copiedKey === createdInviteCode ? 'Copied Link!' : 'Copy Invite Link'}</span>
                        </button>
                      </div>
                    )}
                  </div>

                  {/* Active Invites List */}
                  <div className="space-y-3">
                    <h5 className="text-xs font-bold text-slate-700 dark:text-slate-300 uppercase tracking-wider">
                      Recent Invites for {activeLocation?.name || 'this location'}
                    </h5>

                    {subManagerInvites.length === 0 ? (
                      <div className="text-xs text-slate-400 py-3">No invites generated yet.</div>
                    ) : (
                      <div className="space-y-2">
                        {subManagerInvites.map(inv => (
                          <div key={inv.id} className="p-3 bg-slate-50 dark:bg-slate-800 rounded-xl border border-slate-200 dark:border-slate-700 flex items-center justify-between text-xs">
                            <div className="space-y-0.5">
                              <span className="font-mono font-bold text-slate-900 dark:text-white mr-2">{inv.code}</span>
                              <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold capitalize ${
                                inv.status === 'active' ? 'bg-emerald-100 text-emerald-800' : 'bg-slate-200 text-slate-600'
                              }`}>
                                {inv.status}
                              </span>
                              {inv.subManagerEmail && (
                                <span className="text-slate-500 block text-[11px]">For: {inv.subManagerEmail}</span>
                              )}
                            </div>
                            {inv.status === 'active' && (
                              <button
                                type="button"
                                onClick={() => handleCopyInviteLink(inv.code)}
                                className="p-1.5 text-indigo-600 hover:text-indigo-800 flex items-center gap-1 font-semibold"
                              >
                                <Copy className="w-3.5 h-3.5" />
                                <span>Copy Link</span>
                              </button>
                            )}
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              )}
            </div>
          )}
        </section>
      )}
    </div>
  );
}

export default UnifiedLocationManager;
