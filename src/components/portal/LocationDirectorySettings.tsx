import React, { useState, useEffect, useMemo, useRef, useCallback } from 'react';
import { 
  Building2, MapPin, KeyRound, Eye, EyeOff, 
  Copy, Check, CheckCircle2, AlertCircle, AlertTriangle, Car, Truck, 
  User, Phone, ShieldCheck, Tag, Zap, Clock, 
  Plus, Search, RefreshCw, SlidersHorizontal, 
  Save, CheckSquare, X, Info, FileText,
  Shield, Compass, DoorOpen, Trash2, Users,
  Lock, Layers, Globe, Settings, ChevronDown, ChevronUp, RotateCcw,
  Camera, UploadCloud, Edit3, ExternalLink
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
  LocationCmsText,
  UserProfile, 
  ParkingLocationConfig, 
  ParkingLocationBoundingBox,
  SponsoredPerk
} from '../../types';
import { locationService } from '../../services/locationService';
import { userService } from '../../services/userService';
import { markQuotaExhausted, isQuotaError } from '../../services/quotaFallbackService';
import { LiveAddressLookup } from '../common/LiveAddressLookup';

function format24To12Hour(time24: string): string {
  if (!time24) return '';
  const parts = time24.split(':');
  let h = parseInt(parts[0], 10);
  if (isNaN(h)) return time24;
  const m = parts[1] || '00';
  const ampm = h >= 12 ? 'PM' : 'AM';
  h = h % 12;
  if (h === 0) h = 12;
  const hStr = h < 10 ? `0${h}` : `${h}`;
  return `${hStr}:${m} ${ampm}`;
}

// ============================================================================
// LOCAL CMS TEXT DICTIONARY & DEFAULTS
// ============================================================================
export const DEFAULT_CMS_TEXT: LocationCmsText = {
  dashboardTitle: "Master Parking & Property Manager Dashboard",
  propertyConfigTab: "Property Configuration",
  restroomsAndBadges: "Restroom Directions, Secure Gate Codes & Badge Requirements",
  staffParkingInstructions: "Designated Off-Site Staff Parking Coordinates & Garage Layout",
  perksTab: "Sponsored Perks & Coupons"
};

export const LOCATION_CMS_CONTENT = {
  dashboardTitle: DEFAULT_CMS_TEXT.dashboardTitle,
  tabs: {
    propertyConfig: DEFAULT_CMS_TEXT.propertyConfigTab,
    parkingPower: "Parking & Power Options",
    contacts: "Emergency & On-Site Contacts",
    perks: DEFAULT_CMS_TEXT.perksTab,
    requestsInbox: "Booking Requests Inbox"
  },
  descriptions: {
    statusSection: "Configure the active operating status of this property. Setting a location to 'Closed' or 'Archived' will instantly lock the master schedule and hide it from the public directories.",
    restroomsAndBadges: DEFAULT_CMS_TEXT.restroomsAndBadges,
    staffParking: DEFAULT_CMS_TEXT.staffParkingInstructions,
    perksSection: "Manage custom sponsor-paid coupon packages, promotional codes, and corporate employee discount bundles here."
  },
  labels: {
    staticGateCode: "Static Gate / Access Code",
    bathroomLocation: "Restroom Directions & Location Access Info",
    staffParkingCount: "Available Staff Parking Spaces",
    managerAssignment: "Assigned Property Location Manager Account"
  }
};

// ============================================================================
// ADMINISTRATIVE CONTROL PANEL & CMS CONFIGURATION
// ============================================================================
export interface QuickFillTimePreset {
  id: string;
  label: string;
  value: string;
  description: string;
  badge?: string;
  emoji?: string;
  startTime?: string;
  endTime?: string;
}

export const COMMON_SHIFT_EMOJIS = [
  { emoji: '🍳', label: 'Breakfast / Brunch' },
  { emoji: '🍔', label: 'Lunch / Burgers' },
  { emoji: '🌮', label: 'Mid-Day / Tacos' },
  { emoji: '🌙', label: 'Night Market / Dinner' },
  { emoji: '🎪', label: 'Weekend Festival' },
  { emoji: '☕', label: 'Coffee / Morning' },
  { emoji: '⚡', label: 'Split Peak Shift' },
  { emoji: '🍕', label: 'Pizza & Hearth' },
  { emoji: '🍻', label: 'Brewery / Taproom' },
  { emoji: '🍦', label: 'Dessert / Late Night' },
  { emoji: '🔥', label: 'Grill & BBQ Rush' },
  { emoji: '🚚', label: 'Food Truck Mobile' },
  { emoji: '🌯', label: 'Burrito & Wraps' },
  { emoji: '🍜', label: 'Noodles & Asian' },
  { emoji: '🥗', label: 'Salads & Healthy' },
  { emoji: '⭐', label: 'Special Event' }
];

export function extractEmojiAndText(fullText: string): { emoji: string; text: string } {
  if (!fullText) return { emoji: '🍔', text: '' };
  const emojiRegex = /^(\p{Extended_Pictographic}|\p{Emoji_Presentation}|\uD83C[\uDF00-\uDFFF]|\uD83D[\uDC00-\uDE4F]|\uD83E[\uDD00-\uDDFF]|[\u2600-\u27BF])\s*/u;
  const match = fullText.match(emojiRegex);
  if (match) {
    return {
      emoji: match[1],
      text: fullText.replace(emojiRegex, '').trim()
    };
  }
  return { emoji: '🍔', text: fullText.trim() };
}

export function parse12To24Hour(time12: string): string {
  if (!time12) return '11:00';
  const clean = time12.trim().toLowerCase();
  if (clean === 'midnight' || clean === '12:00 am' || clean === '12 am') return '00:00';
  if (clean === 'noon' || clean === '12:00 pm' || clean === '12 pm') return '12:00';
  const match = clean.match(/^(\d{1,2}):?(\d{2})?\s*(am|pm)?$/i);
  if (!match) return '11:00';
  let hours = parseInt(match[1], 10);
  const minutes = match[2] || '00';
  const meridian = match[3]?.toUpperCase();

  if (meridian === 'PM' && hours < 12) hours += 12;
  if (meridian === 'AM' && hours === 12) hours = 0;

  return `${hours.toString().padStart(2, '0')}:${minutes}`;
}

export function parsePresetRange(value: string): { start: string; end: string } {
  if (!value) return { start: '11:00', end: '15:00' };
  const parts = value.split(/[-–—]/);
  if (parts.length >= 2) {
    const startStr = parts[0].trim();
    const endStr = parts[1].split('&')[0].trim();
    return {
      start: parse12To24Hour(startStr),
      end: parse12To24Hour(endStr)
    };
  }
  return { start: '11:00', end: '15:00' };
}

export const LOCATION_DIRECTORY_CONFIG = {
  quickFillTimes: [
    { id: 'early_shift', label: '☀️ Early Shift (Lunch)', value: '10:30 AM - 2:30 PM', description: 'Standard lunch peak window', badge: 'Lunch Peak', emoji: '☀️', startTime: '10:30', endTime: '14:30' },
    { id: 'late_shift', label: '🌙 Late Shift (Dinner)', value: '4:30 PM - 8:30 PM', description: 'Evening dinner rush and neighborhood patio', badge: 'Dinner', emoji: '🌙', startTime: '16:30', endTime: '20:30' },
    { id: 'dual_shift', label: '⚡ Dual Shift (Split Peak)', value: '10:30 AM - 2:30 PM & 5:00 PM - 8:30 PM', description: 'Two split service windows', badge: 'Split Peak', emoji: '⚡', startTime: '10:30', endTime: '14:30' },
    { id: 'full_day', label: '☕ Full Day Event / Market', value: '08:00 AM - 6:00 PM', description: 'All-day festival or campus market', badge: 'Full Day', emoji: '☕', startTime: '08:00', endTime: '18:00' },
    { id: 'late_night', label: '✨ Late Night / Brewery', value: '7:00 PM - Midnight', description: 'Taproom and evening nightlife service', badge: 'Late Night', emoji: '✨', startTime: '19:00', endTime: '00:00' }
  ] as QuickFillTimePreset[],
  zonePresets: [
    'Downtown Bellevue',
    'Spring District',
    'BelRed Arts District',
    'Factoria Campus',
    'Crossroads Core',
    'Wilburton Corridor',
    'Overlake Medical Hub'
  ],
  contactRoles: [
    'On-site Property Manager',
    'Security Desk / Key Control',
    'Facilities & Logistics',
    'Daytime Operations Escort',
    'Emergency Backup'
  ],
  mapTiles: {
    satellite: 'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}',
    street: 'https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png'
  },
  labels: {
    gateCodeTitle: LOCATION_CMS_CONTENT.labels.staticGateCode,
    gateCodeHelp: LOCATION_CMS_CONTENT.descriptions.restroomsAndBadges,
    restroomSectionTitle: LOCATION_CMS_CONTENT.descriptions.restroomsAndBadges,
    restroomSectionHelp: LOCATION_CMS_CONTENT.labels.bathroomLocation,
    staffParkingTitle: LOCATION_CMS_CONTENT.descriptions.staffParking,
    staffParkingHelp: LOCATION_CMS_CONTENT.descriptions.staffParking,
    sponsoredPerksTitle: LOCATION_CMS_CONTENT.tabs.perks,
    sponsoredPerksHelp: LOCATION_CMS_CONTENT.descriptions.perksSection,
    readOnlyNotice: 'Read-Only Access: Only the explicitly assigned Property Manager or a Super Admin can modify this location.'
  }
};

// ============================================================================
// BOUNDING BOX GEOMETRY COMPUTATION
// ============================================================================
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

// Leaflet custom marker icons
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

const createHubInspectorIcon = (status: LocationStatus = 'active', isSelected: boolean = false) => {
  const bg = status === 'active' ? '#059669' : status === 'maintenance' ? '#d97706' : '#e11d48';
  return new L.DivIcon({
    html: `<div style="background-color: ${bg}; border: ${isSelected ? '3px solid #ffffff' : '2px solid #ffffff'}; box-shadow: ${isSelected ? '0 0 0 3px #6366f1, 0 4px 10px rgba(0,0,0,0.4)' : '0 3px 6px rgba(0,0,0,0.35)'}; width: 28px; height: 28px; border-radius: 50%; display: flex; align-items: center; justify-content: center; color: white; font-size: 12px; font-weight: 900;">🚚</div>`,
    className: 'custom-hub-pin',
    iconSize: [28, 28],
    iconAnchor: [14, 14]
  });
};

function MapViewSync({ center, zoom = 16 }: { center: [number, number]; zoom?: number }) {
  const map = useMap();
  useEffect(() => {
    map.setView(center, zoom, { animate: true });
  }, [center, zoom, map]);
  return null;
}

interface LocationDirectorySettingsProps {
  initialLocationId?: string;
  onLocationSelected?: (location: Location) => void;
  onSaved?: (location: Location) => void;
}

export function LocationDirectorySettings({
  initialLocationId,
  onLocationSelected,
  onSaved
}: LocationDirectorySettingsProps) {
  // =========================================================================
  // REACT HOOKS (Strictly at absolute top of component before any return)
  // =========================================================================
  const { currentUser, isSuperAdmin } = useAuth();
  const fileInputRef = useRef<HTMLInputElement>(null);

  // Directory Data States
  const [locations, setLocations] = useState<Location[]>([]);
  const [selectedLocationId, setSelectedLocationId] = useState<string>(initialLocationId || '');
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | LocationStatus>('all');
  const [isLoading, setIsLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);
  const [isCreatingNew, setIsCreatingNew] = useState(false);

  // Top-Level Mode: 'settings' (Property Directory & Settings) | 'inspector' (Map & Satellite Inspector)
  const [viewMode, setViewMode] = useState<'settings' | 'inspector'>('settings');

  // Inspector Mode Controls
  const [inspectorTileType, setInspectorTileType] = useState<'satellite' | 'street'>('satellite');
  const [inspectorMapCenter, setInspectorMapCenter] = useState<[number, number]>([47.6101, -122.2015]);
  const [inspectorZoom, setInspectorZoom] = useState(15);
  const [inspectorFilter50Amp, setInspectorFilter50Amp] = useState(false);
  const [inspectorFilter30Amp, setInspectorFilter30Amp] = useState(false);
  const [inspectorFilterRestroom, setInspectorFilterRestroom] = useState(false);

  // Settings Tabs: 5 Streamlined Sections
  // Tab 3 is the merged "Master Parking & Map Manager"
  const [activeTab, setActiveTab] = useState<'core' | 'access' | 'master_parking' | 'contacts' | 'perks'>('core');

  // Quick-Fill Times Config State
  const [quickFillPresets, setQuickFillPresets] = useState<QuickFillTimePreset[]>(LOCATION_DIRECTORY_CONFIG.quickFillTimes);
  const [isControlPanelOpen, setIsControlPanelOpen] = useState(false);

  // Live Layout CMS Control Panel State
  const [cmsText, setCmsText] = useState<LocationCmsText>(DEFAULT_CMS_TEXT);
  const [isCmsControlPanelOpen, setIsCmsControlPanelOpen] = useState(false);

  const [newShiftLabel, setNewShiftLabel] = useState('');
  const [newShiftBadge, setNewShiftBadge] = useState('Peak');
  const [newShiftStartTime, setNewShiftStartTime] = useState('11:00');
  const [newShiftEndTime, setNewShiftEndTime] = useState('15:00');
  const [editingPresetId, setEditingPresetId] = useState<string | null>(null);
  const [newShiftEmoji, setNewShiftEmoji] = useState('🍔');
  const [isEmojiPickerOpen, setIsEmojiPickerOpen] = useState(false);

  // Super Admin User Profiles
  const [registeredUsers, setRegisteredUsers] = useState<UserProfile[]>([]);

  // Two-Step Verification State
  const [saveStep, setSaveStep] = useState<'idle' | 'confirm' | 'saved'>('idle');
  const [confirmTimer, setConfirmTimer] = useState<number | null>(null);

  // Feedback & Copy State
  const [showGateCode, setShowGateCode] = useState(false);
  const [copiedField, setCopiedField] = useState<string | null>(null);
  const [feedbackBanner, setFeedbackBanner] = useState<{ type: 'success' | 'error' | 'info'; message: string } | null>(null);

  // Master Parking & Map Manager States
  const [selectedStallIndex, setSelectedStallIndex] = useState<number | 'staff'>(0);
  const [masterMapTile, setMasterMapTile] = useState<'satellite' | 'street'>('satellite');
  const [isUploadingPhoto, setIsUploadingPhoto] = useState(false);

  // Primary Property Form State
  const [formValues, setFormValues] = useState<{
    id: string;
    name: string;
    address: string;
    zone: string;
    latitude: number;
    longitude: number;
    maxTruckCapacity: number;
    gateAccessCode: string;
    bathroomLocation: string;
    hasPublicRestroom: boolean;
    hasPrivateRestroom: boolean;
    has50AmpPower: boolean;
    has30AmpPower: boolean;
    operatingHours: string;
    sponsoredDiscountTerms: string;
    sponsoredPerks: SponsoredPerk[];
    parkingInstructions: string;
    complianceNotes: string;
    status: LocationStatus;
    managerUserId: string;
    managerEmail: string;
    siteContacts: LocationSiteContact[];
    // Master Parking Stalls
    truckStalls: ParkingLocationConfig[];
    // Staff Parking
    staffParkingCount: number;
    staffParkingLat: number;
    staffParkingLng: number;
    staffParkingInstructions: string;
    staffParkingPhotoUrl: string;
    staffContactOverrideName: string;
    staffContactOverridePhone: string;
  }>({
    id: '',
    name: '',
    address: '',
    zone: LOCATION_DIRECTORY_CONFIG.zonePresets[0],
    latitude: 47.6101,
    longitude: -122.2015,
    maxTruckCapacity: 3,
    gateAccessCode: '',
    bathroomLocation: '',
    hasPublicRestroom: true,
    hasPrivateRestroom: false,
    has50AmpPower: true,
    has30AmpPower: true,
    operatingHours: LOCATION_DIRECTORY_CONFIG.quickFillTimes[0].value,
    sponsoredDiscountTerms: '',
    sponsoredPerks: [
      {
        id: 'perk_tech_campus',
        campaignName: 'Tech Campus Lunch Discount',
        discountType: 'percentage',
        discountValue: 10,
        redemptionTerms: 'Show verified corporate employee badge at register before ordering.',
        isActive: true,
        createdAt: new Date().toISOString()
      }
    ],
    parkingInstructions: '',
    complianceNotes: 'Valid King County Health Permit and Bellevue Fire Clearance required.',
    status: 'active',
    managerUserId: '',
    managerEmail: '',
    siteContacts: [
      { id: 'contact_1', name: '', role: LOCATION_DIRECTORY_CONFIG.contactRoles[0], phone: '' }
    ],
    truckStalls: [
      {
        spotNumber: 1,
        name: 'Parking Location 1',
        latitude: 47.6101,
        longitude: -122.2015,
        spotLengthFeet: 30,
        spotWidthFeet: 12,
        parkingInstructions: 'Primary curb stall adjacent to north walkway power pedestal.',
        photoUrl: ''
      },
      {
        spotNumber: 2,
        name: 'Parking Location 2',
        latitude: 47.6103,
        longitude: -122.2013,
        spotLengthFeet: 30,
        spotWidthFeet: 12,
        parkingInstructions: 'Secondary stall with direct 50A hookup access.',
        photoUrl: ''
      },
      {
        spotNumber: 3,
        name: 'Parking Location 3',
        latitude: 47.6105,
        longitude: -122.2011,
        spotLengthFeet: 30,
        spotWidthFeet: 12,
        parkingInstructions: 'Corner bay suited for food trailers up to 34ft.',
        photoUrl: ''
      }
    ],
    staffParkingCount: 4,
    staffParkingLat: 47.6108,
    staffParkingLng: -122.2008,
    staffParkingInstructions: 'Staff park in the subterranean garage level P2, stalls 40-54.',
    staffParkingPhotoUrl: '',
    staffContactOverrideName: '',
    staffContactOverridePhone: ''
  });

  // Load locations from Firestore
  const loadLocations = useCallback(async () => {
    setIsLoading(true);
    try {
      const data = await locationService.getAllLocations();
      // Only Super Admins can see unclaimed Ghost Locations; non-super-admins only see their claimed/assigned hubs
      const authorized = isSuperAdmin
        ? data
        : data.filter(l => {
            const isGhostLoc = Boolean(l.isGhost || l.managerUserId === 'GHOST_UNCLAIMED');
            if (isGhostLoc) return false;
            return (
              l.managerUserId === currentUser?.uid ||
              l.primaryManagerUid === currentUser?.uid ||
              l.assignedAdminUid === currentUser?.uid ||
              (Array.isArray(l.coManagerUserIds) && l.coManagerUserIds.includes(currentUser?.uid || ''))
            );
          });
      setLocations(authorized);
      if (authorized.length > 0) {
        const defaultPool = isSuperAdmin
          ? authorized.filter(l => !l.isGhost && l.managerUserId !== 'GHOST_UNCLAIMED')
          : authorized;
        const pool = defaultPool.length > 0 ? defaultPool : authorized;
        const target = initialLocationId 
          ? authorized.find(l => l.id === initialLocationId) || pool[0]
          : pool[0];
        setSelectedLocationId(target.id);
        populateForm(target);
      }
    } catch (err) {
      console.warn('[LocationDirectorySettings] Error loading locations:', err);
      setFeedbackBanner({
        type: 'error',
        message: 'Could not load locations from cloud. Using local cache.'
      });
    } finally {
      setIsLoading(false);
    }
  }, [initialLocationId, isSuperAdmin, currentUser]);

  // Load user profiles for Super Admin Assignment
  const loadUsersForAssignment = useCallback(async () => {
    if (!isSuperAdmin) return;
    try {
      const users = await userService.getAllUsers();
      setRegisteredUsers(users);
    } catch (err) {
      console.warn('[LocationDirectorySettings] Error loading users:', err);
    }
  }, [isSuperAdmin]);

  useEffect(() => {
    loadLocations();
    loadUsersForAssignment();
  }, [loadLocations, loadUsersForAssignment]);

  // Populate form with existing location
  const populateForm = useCallback((loc: Location) => {
    setIsCreatingNew(false);
    setSaveStep('idle');
    setSelectedStallIndex(0);

    // Site Contacts normalization
    let contacts: LocationSiteContact[] = [];
    if (loc.siteContacts && Array.isArray(loc.siteContacts) && loc.siteContacts.length > 0) {
      contacts = loc.siteContacts;
    } else if (loc.contactName || loc.contactPhone) {
      contacts = [
        {
          id: 'contact_primary',
          name: loc.contactName || '',
          role: LOCATION_DIRECTORY_CONFIG.contactRoles[0],
          phone: loc.contactPhone || ''
        }
      ];
    } else {
      contacts = [
        { id: 'contact_1', name: '', role: LOCATION_DIRECTORY_CONFIG.contactRoles[0], phone: '' }
      ];
    }

    const baseLat = loc.latitude ?? 47.6101;
    const baseLng = loc.longitude ?? -122.2015;

    // Normalizing Parking Locations / Stalls
    const rawConfigs: ParkingLocationConfig[] = 
      loc.parkingLocationConfigs || 
      (Array.isArray(loc.parkingLocations) 
        ? loc.parkingLocations 
        : loc.parkingLocations 
          ? Object.values(loc.parkingLocations) 
          : []);

    const targetCapacity = Math.max(1, loc.maxTruckCapacity || rawConfigs.length || 3);
    const stalls: ParkingLocationConfig[] = [];

    for (let i = 1; i <= targetCapacity; i++) {
      const existing = rawConfigs.find(c => c.spotNumber === i);
      if (existing) {
        stalls.push({
          spotNumber: i,
          name: existing.name || `Parking Location ${i}`,
          latitude: existing.latitude || (baseLat + (i - 1) * 0.00015),
          longitude: existing.longitude || (baseLng + (i - 1) * 0.00018),
          spotLengthFeet: existing.spotLengthFeet || 30,
          spotWidthFeet: existing.spotWidthFeet || 12,
          parkingInstructions: existing.parkingInstructions || loc.parkingInstructions || `Designated stall #${i}`,
          photoUrl: existing.photoUrl || ''
        });
      } else {
        stalls.push({
          spotNumber: i,
          name: `Parking Location ${i}`,
          latitude: baseLat + (i - 1) * 0.00015,
          longitude: baseLng + (i - 1) * 0.00018,
          spotLengthFeet: 30,
          spotWidthFeet: 12,
          parkingInstructions: loc.parkingInstructions || `Designated bay #${i}`,
          photoUrl: ''
        });
      }
    }

    const staffLat = loc.staffParkingLat ?? loc.amenities?.staffParkingLat ?? (baseLat + 0.0005);
    const staffLng = loc.staffParkingLng ?? loc.amenities?.staffParkingLng ?? (baseLng + 0.0006);

    const perks: SponsoredPerk[] = 
      loc.sponsoredPerks && Array.isArray(loc.sponsoredPerks) && loc.sponsoredPerks.length > 0
        ? loc.sponsoredPerks
        : (loc.amenities?.sponsoredPerks && Array.isArray(loc.amenities.sponsoredPerks) && loc.amenities.sponsoredPerks.length > 0)
          ? loc.amenities.sponsoredPerks
          : (loc.sponsoredDiscountTerms || loc.amenities?.sponsoredDiscountTerms)
            ? [{
                id: `perk_imported_${Date.now()}`,
                campaignName: 'Tech Campus Lunch Discount',
                discountType: 'percentage',
                discountValue: 10,
                redemptionTerms: loc.sponsoredDiscountTerms || loc.amenities?.sponsoredDiscountTerms || 'Present employee badge at register.',
                isActive: true,
                createdAt: new Date().toISOString()
              }]
            : [{
                id: 'perk_default_1',
                campaignName: 'Tech Campus Lunch Discount',
                discountType: 'percentage',
                discountValue: 10,
                redemptionTerms: 'Show verified corporate employee badge at register before ordering.',
                isActive: true,
                createdAt: new Date().toISOString()
              }];

    setFormValues({
      id: loc.id,
      name: loc.name || '',
      address: loc.address || '',
      zone: loc.zone || LOCATION_DIRECTORY_CONFIG.zonePresets[0],
      latitude: baseLat,
      longitude: baseLng,
      maxTruckCapacity: targetCapacity,
      gateAccessCode: loc.gateAccessCode ?? loc.amenities?.gateAccessCode ?? '',
      bathroomLocation: loc.bathroomLocation ?? loc.amenities?.bathroomLocation ?? '',
      hasPublicRestroom: loc.hasPublicRestroom ?? loc.amenities?.hasPublicRestroom ?? true,
      hasPrivateRestroom: loc.hasPrivateRestroom ?? loc.amenities?.hasPrivateRestroom ?? false,
      has50AmpPower: loc.has50AmpPower ?? loc.amenities?.has50AmpPower ?? true,
      has30AmpPower: loc.has30AmpPower ?? loc.amenities?.has30AmpPower ?? true,
      operatingHours: loc.operatingHours || LOCATION_DIRECTORY_CONFIG.quickFillTimes[0].value,
      sponsoredDiscountTerms: loc.sponsoredDiscountTerms ?? loc.amenities?.sponsoredDiscountTerms ?? '',
      sponsoredPerks: perks,
      parkingInstructions: loc.parkingInstructions || '',
      complianceNotes: loc.complianceNotes || 'Valid permit required.',
      status: loc.status || 'active',
      managerUserId: loc.managerUserId || loc.assignedAdminUid || currentUser?.uid || '',
      managerEmail: loc.managerEmail || loc.assignedAdminEmail || currentUser?.email || '',
      siteContacts: contacts,
      truckStalls: stalls,
      staffParkingCount: loc.staffParkingCount ?? loc.amenities?.staffParkingCount ?? 4,
      staffParkingLat: staffLat,
      staffParkingLng: staffLng,
      staffParkingInstructions: loc.staffParkingInstructions ?? loc.amenities?.staffParkingInstructions ?? 'Staff park in subterranean lot.',
      staffParkingPhotoUrl: loc.staffParkingPhotoUrl || (loc.amenities as any)?.staffParkingPhotoUrl || (loc as any).staffParkingPhotoUrl || '',
      staffContactOverrideName: (loc as any).staffContactOverrideName || '',
      staffContactOverridePhone: (loc as any).staffContactOverridePhone || ''
    });

    if (loc.cmsText) {
      setCmsText({
        dashboardTitle: loc.cmsText.dashboardTitle || DEFAULT_CMS_TEXT.dashboardTitle,
        propertyConfigTab: loc.cmsText.propertyConfigTab || DEFAULT_CMS_TEXT.propertyConfigTab,
        restroomsAndBadges: loc.cmsText.restroomsAndBadges || DEFAULT_CMS_TEXT.restroomsAndBadges,
        staffParkingInstructions: loc.cmsText.staffParkingInstructions || DEFAULT_CMS_TEXT.staffParkingInstructions,
        perksTab: loc.cmsText.perksTab || DEFAULT_CMS_TEXT.perksTab
      });
    } else {
      setCmsText(DEFAULT_CMS_TEXT);
    }

    setInspectorMapCenter([baseLat, baseLng]);
  }, [currentUser]);

  // Handle Location Selection
  const handleSelectLocation = (loc: Location) => {
    setSelectedLocationId(loc.id);
    populateForm(loc);
    if (onLocationSelected) {
      onLocationSelected(loc);
    }
  };

  // Start New Location Draft
  const handleStartNewLocation = () => {
    setIsCreatingNew(true);
    setSelectedLocationId('new_location_draft');
    setSaveStep('idle');
    setViewMode('settings');
    setActiveTab('core');
    setSelectedStallIndex(0);
    setCmsText(DEFAULT_CMS_TEXT);

    const baseLat = 47.6101;
    const baseLng = -122.2015;

    setFormValues({
      id: '',
      name: '',
      address: '',
      zone: LOCATION_DIRECTORY_CONFIG.zonePresets[0],
      latitude: baseLat,
      longitude: baseLng,
      maxTruckCapacity: 3,
      gateAccessCode: '',
      bathroomLocation: '',
      hasPublicRestroom: true,
      hasPrivateRestroom: false,
      has50AmpPower: true,
      has30AmpPower: true,
      operatingHours: quickFillPresets[0]?.value || '10:30 AM - 2:30 PM',
      sponsoredDiscountTerms: '10% off for verified building employees with badge scan.',
      sponsoredPerks: [
        {
          id: `perk_new_${Date.now()}`,
          campaignName: 'Tech Campus Lunch Discount',
          discountType: 'percentage',
          discountValue: 10,
          redemptionTerms: 'Show verified corporate employee badge at register before ordering.',
          isActive: true,
          createdAt: new Date().toISOString()
        }
      ],
      parkingInstructions: 'Pull into designated vendor stalls. Display permit in windshield.',
      complianceNotes: 'Valid King County Health Permit and Bellevue Fire Clearance required.',
      status: 'active',
      managerUserId: currentUser?.uid || '',
      managerEmail: currentUser?.email || '',
      siteContacts: [
        {
          id: `contact_${Date.now()}`,
          name: currentUser?.displayName || '',
          role: LOCATION_DIRECTORY_CONFIG.contactRoles[0],
          phone: ''
        }
      ],
      truckStalls: [
        {
          spotNumber: 1,
          name: 'Parking Location 1',
          latitude: baseLat,
          longitude: baseLng,
          spotLengthFeet: 30,
          spotWidthFeet: 12,
          parkingInstructions: 'Primary food truck bay.',
          photoUrl: ''
        },
        {
          spotNumber: 2,
          name: 'Parking Location 2',
          latitude: baseLat + 0.00015,
          longitude: baseLng + 0.00018,
          spotLengthFeet: 30,
          spotWidthFeet: 12,
          parkingInstructions: 'Secondary food truck bay with 50A hookup.',
          photoUrl: ''
        },
        {
          spotNumber: 3,
          name: 'Parking Location 3',
          latitude: baseLat + 0.00030,
          longitude: baseLng + 0.00036,
          spotLengthFeet: 30,
          spotWidthFeet: 12,
          parkingInstructions: 'Tertiary bay for food trailers.',
          photoUrl: ''
        }
      ],
      staffParkingCount: 4,
      staffParkingLat: baseLat + 0.0005,
      staffParkingLng: baseLng + 0.0006,
      staffParkingInstructions: 'Staff park in subterranean garage stalls 40-54.',
      staffParkingPhotoUrl: '',
      staffContactOverrideName: '',
      staffContactOverridePhone: ''
    });
  };

  // Filtered list of locations
  const filteredLocations = useMemo(() => {
    return locations.filter(loc => {
      const isGhostLoc = Boolean(loc.isGhost || loc.managerUserId === 'GHOST_UNCLAIMED');
      if (!isSuperAdmin) {
        if (isGhostLoc) return false;
        const isAssigned =
          loc.managerUserId === currentUser?.uid ||
          loc.primaryManagerUid === currentUser?.uid ||
          loc.assignedAdminUid === currentUser?.uid ||
          (Array.isArray(loc.coManagerUserIds) && loc.coManagerUserIds.includes(currentUser?.uid || ''));
        if (!isAssigned) return false;
      }

      const q = searchQuery.toLowerCase();
      const matchesSearch = !searchQuery.trim() || 
        loc.name.toLowerCase().includes(q) || 
        loc.address.toLowerCase().includes(q) || 
        (loc.zone && loc.zone.toLowerCase().includes(q));
      
      const matchesStatus = statusFilter === 'all' || loc.status === statusFilter;

      if (viewMode === 'inspector') {
        const has50A = loc.has50AmpPower ?? loc.amenities?.has50AmpPower;
        const has30A = loc.has30AmpPower ?? loc.amenities?.has30AmpPower;
        const hasRest = (loc.hasPublicRestroom ?? loc.amenities?.hasPublicRestroom) || (loc.hasPrivateRestroom ?? loc.amenities?.hasPrivateRestroom);
        if (inspectorFilter50Amp && !has50A) return false;
        if (inspectorFilter30Amp && !has30A) return false;
        if (inspectorFilterRestroom && !hasRest) return false;
      }

      return matchesSearch && matchesStatus;
    });
  }, [locations, isSuperAdmin, currentUser, searchQuery, statusFilter, viewMode, inspectorFilter50Amp, inspectorFilter30Amp, inspectorFilterRestroom]);

  // Selected Location reference
  const activeLocation = useMemo(() => {
    if (isCreatingNew) return null;
    return locations.find(l => l.id === selectedLocationId) || locations[0] || null;
  }, [locations, selectedLocationId, isCreatingNew]);

  // Strict Authorization Check
  const canModifyLocation = useMemo(() => {
    if (isSuperAdmin) return true;
    if (!currentUser?.uid) return false;
    
    const isAssigned = 
      (formValues.managerUserId && formValues.managerUserId === currentUser.uid) ||
      (activeLocation?.managerUserId && activeLocation.managerUserId === currentUser.uid) ||
      (activeLocation?.assignedAdminUid && activeLocation.assignedAdminUid === currentUser.uid);

    return Boolean(isAssigned);
  }, [isSuperAdmin, currentUser, formValues.managerUserId, activeLocation]);

  // Copy helper
  const copyToClipboard = (text: string, fieldKey: string) => {
    if (!text) return;
    navigator.clipboard.writeText(text);
    setCopiedField(fieldKey);
    setTimeout(() => setCopiedField(null), 2000);
  };

  // Master Parking: Stall coordinate drag handler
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

  // Master Parking: Staff pin drag handler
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
      name: `Parking Location ${nextSpot}`,
      latitude: baseLat + (nextSpot - 1) * 0.00015,
      longitude: baseLng + (nextSpot - 1) * 0.00018,
      spotLengthFeet: 30,
      spotWidthFeet: 12,
      parkingInstructions: `Designated food truck bay #${nextSpot}`,
      photoUrl: ''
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
        name: (s.name || '').startsWith('Parking Location') ? `Parking Location ${i + 1}` : (s.name || `Parking Location ${i + 1}`)
      }));
    setFormValues(v => ({
      ...v,
      truckStalls: updated,
      maxTruckCapacity: updated.length
    }));
    setSelectedStallIndex(0);
  };

  // Image Upload Handler for specific stall or staff zone targeting explicit storage directories
  const handlePhotoUpload = async (file: File, explicitTarget?: 'staff' | 'stall') => {
    if (!file) return;
    setIsUploadingPhoto(true);
    try {
      const locId = (formValues.id || 'draft_hub').replace(/[^a-zA-Z0-9_-]/g, '_');
      const isStaff = explicitTarget === 'staff' || selectedStallIndex === 'staff';
      const fileExt = (file.name.split('.').pop() || 'jpg').toLowerCase().replace(/[^a-z0-9]/g, '');
      
      // Target explicit storage directories as requested: 'locations/stalls/' or 'locations/staff_parking/'
      const path = isStaff 
        ? `locations/staff_parking/${locId}_staff_${Date.now()}.${fileExt}`
        : `locations/stalls/${locId}_stall_${(typeof selectedStallIndex === 'number' ? selectedStallIndex + 1 : 1)}_${Date.now()}.${fileExt}`;
      
      const fileRef = fbRef(storage, path);
      const snapshot = await uploadBytes(fileRef, file, {
        contentType: file.type || 'image/jpeg'
      });
      const downloadUrl = await getDownloadURL(snapshot.ref);

      if (isStaff) {
        setFormValues(v => ({ ...v, staffParkingPhotoUrl: downloadUrl }));
      } else {
        setFormValues(v => {
          const stalls = [...v.truckStalls];
          const idx = typeof selectedStallIndex === 'number' ? selectedStallIndex : 0;
          if (stalls[idx]) {
            stalls[idx] = { ...stalls[idx], photoUrl: downloadUrl };
          }
          return { ...v, truckStalls: stalls };
        });
      }

      setFeedbackBanner({
        type: 'success',
        message: `${isStaff ? 'Staff garage entrance diagram' : 'Stall diagram photo'} uploaded and bound successfully.`
      });
    } catch (err: any) {
      console.error('[LocationDirectorySettings] Photo upload error:', err);
      setFeedbackBanner({
        type: 'error',
        message: 'Failed to upload photo: ' + (err.message || 'Storage error')
      });
    } finally {
      setIsUploadingPhoto(false);
    }
  };

  // =========================================================================
  // CONSOLIDATED ATOMIC WRITE
  // Packages truck stalls, staff parking coordinates, and text into one write
  // =========================================================================
  const handleSaveButtonClick = () => {
    if (!canModifyLocation) {
      setFeedbackBanner({
        type: 'error',
        message: LOCATION_DIRECTORY_CONFIG.labels.readOnlyNotice
      });
      return;
    }

    if (!formValues.name.trim()) {
      setFeedbackBanner({
        type: 'error',
        message: 'Please enter a Property / Location Name before saving.'
      });
      setActiveTab('core');
      return;
    }

    if (!formValues.address.trim()) {
      setFeedbackBanner({
        type: 'error',
        message: 'Please provide a valid physical street address.'
      });
      setActiveTab('core');
      return;
    }

    if (saveStep === 'idle') {
      setSaveStep('confirm');
      if (confirmTimer) clearTimeout(confirmTimer);
      const timer = window.setTimeout(() => {
        setSaveStep('idle');
      }, 6000);
      setConfirmTimer(timer);
      return;
    }

    if (saveStep === 'confirm') {
      executeConsolidatedFirestoreWrite();
    }
  };

  const executeConsolidatedFirestoreWrite = async () => {
    if (confirmTimer) clearTimeout(confirmTimer);
    setIsSaving(true);
    setFeedbackBanner(null);

    try {
      const targetId = isCreatingNew ? `loc_${Date.now()}` : formValues.id;
      const boundManagerId = formValues.managerUserId || currentUser?.uid || 'system_admin';
      const boundManagerEmail = formValues.managerEmail || currentUser?.email || '';
      const primaryContact = formValues.siteContacts[0] || { name: '', phone: '' };

      // Compute bounding boxes for all truck stalls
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
          name: (s.name || '').trim() || `Parking Location ${idx + 1}`,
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

      // Staff parking bounds calculation
      const staffBounds = computeSpotBounds(
        formValues.staffParkingLat,
        formValues.staffParkingLng,
        40,
        24,
        'east-west'
      );

      // Map keyed object for backwards compatibility
      const keyedStalls: Record<string, ParkingLocationConfig> = {};
      formattedStalls.forEach(st => {
        keyedStalls[`spot_${st.spotNumber}`] = st;
      });

      const compiledPerksSummary = formValues.sponsoredPerks
        .filter(p => p.isActive)
        .map(p => {
          const discountDesc = p.discountType === 'percentage' 
            ? `${p.discountValue}% off`
            : p.discountType === 'flat'
            ? `$${p.discountValue} off`
            : 'Special Perk';
          return `${p.campaignName} (${discountDesc}): ${p.redemptionTerms}`;
        })
        .join(' | ') || formValues.sponsoredDiscountTerms.trim();

      const payload: Partial<Location> & {
        managerUserId: string;
        managerEmail: string;
        gateAccessCode: string;
        bathroomLocation: string;
        staffParkingCount: number;
        staffParkingLat: number;
        staffParkingLng: number;
        staffParkingInstructions: string;
        staffParkingPhotoUrl: string;
        staffContactOverrideName: string;
        staffContactOverridePhone: string;
        siteContacts: LocationSiteContact[];
        sponsoredDiscountTerms: string;
        sponsoredPerks: SponsoredPerk[];
        parkingLocationConfigs: ParkingLocationConfig[];
        parkingLocations: Record<string, ParkingLocationConfig>;
        cmsText?: LocationCmsText;
      } = {
        id: targetId,
        name: formValues.name.trim(),
        address: formValues.address.trim(),
        zone: formValues.zone || LOCATION_DIRECTORY_CONFIG.zonePresets[0],
        latitude: Number(formValues.latitude) || 47.6101,
        longitude: Number(formValues.longitude) || -122.2015,
        maxTruckCapacity: formattedStalls.length,
        // Live Layout CMS Text customization
        cmsText: { ...cmsText },
        // Staff Parking Unified Data
        staffParkingCount: Math.max(0, Number(formValues.staffParkingCount) || 0),
        staffParkingLat: Number(formValues.staffParkingLat) || 47.6108,
        staffParkingLng: Number(formValues.staffParkingLng) || -122.2008,
        staffParkingInstructions: formValues.staffParkingInstructions.trim(),
        staffParkingPhotoUrl: formValues.staffParkingPhotoUrl,
        staffContactOverrideName: formValues.staffContactOverrideName.trim(),
        staffContactOverridePhone: formValues.staffContactOverridePhone.trim(),
        // Stalls Configuration Array & Keyed Object
        parkingLocationConfigs: formattedStalls,
        parkingLocations: keyedStalls,
        // Amenities & Access
        gateAccessCode: formValues.gateAccessCode.trim(),
        bathroomLocation: formValues.bathroomLocation.trim(),
        hasPublicRestroom: Boolean(formValues.hasPublicRestroom),
        hasPrivateRestroom: Boolean(formValues.hasPrivateRestroom),
        has50AmpPower: Boolean(formValues.has50AmpPower),
        has30AmpPower: Boolean(formValues.has30AmpPower),
        contactName: primaryContact.name.trim(),
        contactPhone: primaryContact.phone.trim(),
        siteContacts: formValues.siteContacts,
        operatingHours: formValues.operatingHours.trim() || quickFillPresets[0]?.value || '10:30 AM - 2:30 PM',
        sponsoredDiscountTerms: compiledPerksSummary,
        sponsoredPerks: formValues.sponsoredPerks,
        parkingInstructions: formValues.parkingInstructions.trim(),
        complianceNotes: formValues.complianceNotes.trim(),
        status: formValues.status,
        managerUserId: boundManagerId,
        managerEmail: boundManagerEmail,
        assignedAdminUid: boundManagerId,
        assignedAdminEmail: boundManagerEmail,
        amenities: {
          has50AmpPower: Boolean(formValues.has50AmpPower),
          has30AmpPower: Boolean(formValues.has30AmpPower),
          hasPublicRestroom: Boolean(formValues.hasPublicRestroom),
          hasPrivateRestroom: Boolean(formValues.hasPrivateRestroom),
          gateAccessCode: formValues.gateAccessCode.trim(),
          bathroomLocation: formValues.bathroomLocation.trim(),
          staffParkingCount: Math.max(0, Number(formValues.staffParkingCount) || 0),
          staffParkingLat: Number(formValues.staffParkingLat) || 47.6108,
          staffParkingLng: Number(formValues.staffParkingLng) || -122.2008,
          staffParkingInstructions: formValues.staffParkingInstructions.trim(),
          staffParkingPhotoUrl: formValues.staffParkingPhotoUrl,
          sponsoredDiscountTerms: compiledPerksSummary,
          sponsoredPerks: formValues.sponsoredPerks
        }
      };

      // Atomic Cloud Firestore setDoc
      const locRef = doc(db, 'locations', targetId);
      await setDoc(locRef, {
        ...payload,
        updatedAt: serverTimestamp(),
        createdAt: isCreatingNew ? serverTimestamp() : (activeLocation?.createdAt || serverTimestamp())
      }, { merge: true });

      await locationService.updateLocation(targetId, payload);

      const savedDoc = {
        ...(activeLocation || {}),
        ...payload,
        id: targetId
      } as Location;

      setLocations(prev => {
        const exists = prev.some(l => l.id === targetId);
        if (exists) {
          return prev.map(l => l.id === targetId ? savedDoc : l);
        }
        return [...prev, savedDoc];
      });

      setSelectedLocationId(targetId);
      setIsCreatingNew(false);
      setSaveStep('saved');

      setFeedbackBanner({
        type: 'success',
        message: `Master Parking and Property Settings atomically saved for "${payload.name}".`
      });

      if (onSaved) {
        onSaved(savedDoc);
      }

      setTimeout(() => {
        setSaveStep('idle');
      }, 3500);

    } catch (err: any) {
      console.error('[LocationDirectorySettings] Firestore write error:', err);
      if (isQuotaError(err)) {
        markQuotaExhausted();
      }
      setFeedbackBanner({
        type: 'error',
        message: `Failed to save changes: ${err.message || 'Firestore connection issue'}`
      });
      setSaveStep('idle');
    } finally {
      setIsSaving(false);
    }
  };

  // Master Map Center Calculation (averages stalls and staff coords)
  const masterMapCenter = useMemo((): [number, number] => {
    if (selectedStallIndex === 'staff') {
      return [formValues.staffParkingLat || 47.6108, formValues.staffParkingLng || -122.2008];
    }
    const cur = formValues.truckStalls[selectedStallIndex as number];
    if (cur) {
      return [cur.latitude || formValues.latitude || 47.6101, cur.longitude || formValues.longitude || -122.2015];
    }
    return [formValues.latitude || 47.6101, formValues.longitude || -122.2015];
  }, [selectedStallIndex, formValues.truckStalls, formValues.latitude, formValues.longitude, formValues.staffParkingLat, formValues.staffParkingLng]);

  return (
    <div className="w-full max-w-7xl mx-auto space-y-6">
      
      {/* ------------------------------------------------------------- */}
      {/* ADMINISTRATIVE LIVE LAYOUT CMS CONTROL PANEL (SUPER ADMIN ONLY) */}
      {/* ------------------------------------------------------------- */}
      {isSuperAdmin && (
        <div className="bg-gradient-to-br from-slate-900 via-indigo-950 to-slate-900 text-white rounded-3xl p-5 sm:p-6 shadow-md border border-indigo-900/60 overflow-hidden transition-all">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="flex items-center gap-3">
              <span className="p-2.5 bg-indigo-600/30 text-indigo-300 rounded-2xl border border-indigo-500/30 text-lg select-none">
                🛠️
              </span>
              <div>
                <div className="flex items-center gap-2">
                  <h2 className="text-base sm:text-lg font-black tracking-tight text-white flex items-center gap-2">
                    Live Layout CMS Control Panel
                  </h2>
                  <span className="px-2 py-0.5 rounded-full text-3xs font-extrabold uppercase bg-amber-400/20 text-amber-300 border border-amber-400/30">
                    Super Admin
                  </span>
                </div>
                <p className="text-xs text-indigo-200/80 mt-0.5">
                  Real-time layout customization for titles, tab names, and operational text. Downstream views update dynamically.
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2 self-start sm:self-auto">
              <button
                type="button"
                onClick={() => setCmsText(DEFAULT_CMS_TEXT)}
                className="min-h-[38px] px-3 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-bold transition-all border border-slate-700 flex items-center gap-1.5 cursor-pointer"
                title="Reset CMS fields to default theme values"
              >
                <RotateCcw className="h-3.5 w-3.5 text-indigo-400" />
                <span>Reset Defaults</span>
              </button>

              <button
                type="button"
                onClick={() => setIsCmsControlPanelOpen(!isCmsControlPanelOpen)}
                className="min-h-[38px] px-4 py-1.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-black transition-all shadow-xs flex items-center gap-1.5 cursor-pointer"
              >
                <span>{isCmsControlPanelOpen ? 'Collapse CMS Panel' : 'Expand CMS Panel'}</span>
                {isCmsControlPanelOpen ? (
                  <ChevronUp className="h-4 w-4" />
                ) : (
                  <ChevronDown className="h-4 w-4" />
                )}
              </button>
            </div>
          </div>

          {/* Collapsible Content */}
          {isCmsControlPanelOpen && (
            <div className="mt-5 pt-5 border-t border-indigo-800/60 space-y-4 animate-in fade-in duration-200">
              <div className="flex items-center justify-between">
                <span className="text-2xs font-extrabold uppercase tracking-wider text-indigo-300 flex items-center gap-1.5">
                  <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
                  Live Layout Dynamic Input Mapping
                </span>
                <span className="text-3xs text-indigo-300/70 font-mono">
                  State: cmsText ⇄ DOM Real-Time Sync
                </span>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {/* Dashboard Title */}
                <div className="space-y-1">
                  <label className="block text-2xs font-bold uppercase tracking-wider text-indigo-200">
                    Dashboard Title
                  </label>
                  <input
                    type="text"
                    value={cmsText.dashboardTitle}
                    onChange={(e) => setCmsText(prev => ({ ...prev, dashboardTitle: e.target.value }))}
                    placeholder="e.g. Master Parking & Property Manager Dashboard"
                    className="w-full px-3.5 py-2.5 bg-slate-900/90 rounded-xl border border-indigo-700/60 text-white text-xs font-semibold focus:outline-none focus:ring-2 focus:ring-indigo-400"
                  />
                  <p className="text-3xs text-indigo-300/70">Main portal title banner</p>
                </div>

                {/* Tab 1: Property Configuration Tab Label */}
                <div className="space-y-1">
                  <label className="block text-2xs font-bold uppercase tracking-wider text-indigo-200">
                    Tab 1: Property Configuration Label
                  </label>
                  <input
                    type="text"
                    value={cmsText.propertyConfigTab}
                    onChange={(e) => setCmsText(prev => ({ ...prev, propertyConfigTab: e.target.value }))}
                    placeholder="e.g. Property Configuration"
                    className="w-full px-3.5 py-2.5 bg-slate-900/90 rounded-xl border border-indigo-700/60 text-white text-xs font-semibold focus:outline-none focus:ring-2 focus:ring-indigo-400"
                  />
                  <p className="text-3xs text-indigo-300/70">Tab 1 navigation label</p>
                </div>

                {/* Tab 2 / Gate & Restrooms Description */}
                <div className="space-y-1">
                  <label className="block text-2xs font-bold uppercase tracking-wider text-indigo-200">
                    Restrooms, Badges & Gate Codes Description
                  </label>
                  <input
                    type="text"
                    value={cmsText.restroomsAndBadges}
                    onChange={(e) => setCmsText(prev => ({ ...prev, restroomsAndBadges: e.target.value }))}
                    placeholder="e.g. Restroom Directions, Secure Gate Codes & Badge Requirements"
                    className="w-full px-3.5 py-2.5 bg-slate-900/90 rounded-xl border border-indigo-700/60 text-white text-xs font-semibold focus:outline-none focus:ring-2 focus:ring-indigo-400"
                  />
                  <p className="text-3xs text-indigo-300/70">Tab 2 section header and directions banner</p>
                </div>

                {/* Tab 3 / Staff Parking Description */}
                <div className="space-y-1">
                  <label className="block text-2xs font-bold uppercase tracking-wider text-indigo-200">
                    Staff Parking Instructions & Layout Heading
                  </label>
                  <input
                    type="text"
                    value={cmsText.staffParkingInstructions}
                    onChange={(e) => setCmsText(prev => ({ ...prev, staffParkingInstructions: e.target.value }))}
                    placeholder="e.g. Designated Off-Site Staff Parking Coordinates & Garage Layout"
                    className="w-full px-3.5 py-2.5 bg-slate-900/90 rounded-xl border border-indigo-700/60 text-white text-xs font-semibold focus:outline-none focus:ring-2 focus:ring-indigo-400"
                  />
                  <p className="text-3xs text-indigo-300/70">Tab 3 designated staff parking card heading</p>
                </div>

                {/* Tab 5: Perks Tab Label */}
                <div className="space-y-1 md:col-span-2">
                  <label className="block text-2xs font-bold uppercase tracking-wider text-indigo-200">
                    Tab 5: Perks & Deals Tab Label
                  </label>
                  <input
                    type="text"
                    value={cmsText.perksTab}
                    onChange={(e) => setCmsText(prev => ({ ...prev, perksTab: e.target.value }))}
                    placeholder="e.g. Sponsored Perks & Coupons"
                    className="w-full px-3.5 py-2.5 bg-slate-900/90 rounded-xl border border-indigo-700/60 text-white text-xs font-semibold focus:outline-none focus:ring-2 focus:ring-indigo-400"
                  />
                  <p className="text-3xs text-indigo-300/70">Tab 5 navigation label and header text</p>
                </div>
              </div>
            </div>
          )}
        </div>
      )}

      {/* ------------------------------------------------------------- */}
      {/* TOP HEADER & INTEGRATED VIEW MODE SWITCHER                    */}
      {/* ------------------------------------------------------------- */}
      <div className="bg-white rounded-3xl p-5 sm:p-7 shadow-xs border border-slate-200/80">
        <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
          <div className="space-y-1">
            <div className="flex items-center gap-2">
              <span className="p-2 bg-indigo-50 text-indigo-700 rounded-xl">
                <Building2 className="h-5 w-5" />
              </span>
              <h1 className="text-xl sm:text-2xl font-black text-slate-900 tracking-tight">
                {cmsText.dashboardTitle}
              </h1>
            </div>
            <p className="text-xs sm:text-sm text-slate-500 max-w-2xl">
              {LOCATION_CMS_CONTENT.descriptions.statusSection}
            </p>
          </div>

          {/* Integrated Mode Buttons */}
          <div className="flex flex-wrap items-center gap-2 self-stretch sm:self-auto">
            <div className="inline-flex bg-slate-100 p-1 rounded-2xl border border-slate-200">
              <button
                type="button"
                onClick={() => setViewMode('settings')}
                className={`min-h-[40px] px-3.5 py-1.5 rounded-xl text-xs font-bold transition-all flex items-center gap-1.5 ${
                  viewMode === 'settings'
                    ? 'bg-white text-indigo-700 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <SlidersHorizontal className="h-4 w-4" />
                <span>Property Settings</span>
              </button>

              <button
                type="button"
                onClick={() => setViewMode('inspector')}
                className={`min-h-[40px] px-3.5 py-1.5 rounded-xl text-xs font-bold transition-all flex items-center gap-1.5 ${
                  viewMode === 'inspector'
                    ? 'bg-white text-indigo-700 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <Compass className="h-4 w-4 text-indigo-600" />
                <span>Satellite Inspector</span>
              </button>
            </div>

            <button
              type="button"
              onClick={loadLocations}
              disabled={isLoading}
              className="min-h-[40px] px-3 py-1.5 bg-slate-100 hover:bg-slate-200 active:scale-95 text-slate-700 rounded-2xl text-xs font-bold transition-all border border-slate-200 flex items-center justify-center gap-1.5"
              title="Refresh Directory"
            >
              <RefreshCw className={`h-4 w-4 ${isLoading ? 'animate-spin text-indigo-600' : ''}`} />
              <span className="hidden sm:inline">Refresh</span>
            </button>

            {(isSuperAdmin || canModifyLocation) && (
              <button
                type="button"
                onClick={handleStartNewLocation}
                className={`min-h-[40px] px-3.5 py-1.5 rounded-2xl text-xs font-bold transition-all shadow-sm flex items-center justify-center gap-1.5 ${
                  isCreatingNew 
                    ? 'bg-indigo-700 text-white ring-2 ring-indigo-400' 
                    : 'bg-indigo-600 hover:bg-indigo-700 text-white active:scale-95'
                }`}
              >
                <Plus className="h-4 w-4 stroke-[2.5]" />
                <span>Add Hub</span>
              </button>
            )}
          </div>
        </div>

        {/* User Account & Quota Indicators */}
        <div className="mt-4 pt-4 border-t border-slate-100 flex flex-wrap items-center justify-between gap-3 text-xs">
          <div className="flex items-center gap-2 text-slate-600">
            {canModifyLocation ? (
              <ShieldCheck className="h-4 w-4 text-emerald-600 shrink-0" />
            ) : (
              <Shield className="h-4 w-4 text-amber-600 shrink-0" />
            )}
            <span className="text-slate-500">Your Account:</span>
            <span className="font-semibold text-slate-900 bg-slate-100 px-2.5 py-1 rounded-lg">
              {currentUser?.email || 'Guest / Unauthenticated'}
            </span>
            <span className={`text-2xs font-black uppercase px-2 py-0.5 rounded-md ${
              isSuperAdmin 
                ? 'bg-purple-100 text-purple-800' 
                : canModifyLocation 
                ? 'bg-emerald-100 text-emerald-800' 
                : 'bg-amber-100 text-amber-800'
            }`}>
              {isSuperAdmin ? 'Super Admin' : canModifyLocation ? 'Assigned Manager' : 'Read-Only Viewer'}
            </span>
          </div>

          <div className="flex items-center gap-3 text-slate-500 text-2xs">
            <span className="flex items-center gap-1">
              <span className="w-2 h-2 rounded-full bg-emerald-500" /> Active ({locations.filter(l => (l.status || 'active') === 'active').length})
            </span>
            <span className="flex items-center gap-1">
              <span className="w-2 h-2 rounded-full bg-amber-500" /> Maintenance ({locations.filter(l => l.status === 'maintenance').length})
            </span>
            <span className="flex items-center gap-1">
              <span className="w-2 h-2 rounded-full bg-rose-500" /> Closed ({locations.filter(l => l.status === 'closed').length})
            </span>
          </div>
        </div>
      </div>

      {/* Permission Lock Banner */}
      {!canModifyLocation && (
        <div className="p-4 rounded-2xl bg-amber-50 border border-amber-200 text-amber-900 text-xs sm:text-sm font-medium flex items-start sm:items-center gap-3 shadow-xs">
          <Lock className="h-5 w-5 text-amber-600 shrink-0 mt-0.5 sm:mt-0" />
          <div className="flex-1">
            <span className="font-bold block sm:inline">Permission Notice: </span>
            {LOCATION_DIRECTORY_CONFIG.labels.readOnlyNotice}
          </div>
        </div>
      )}

      {/* Feedback Banner */}
      {feedbackBanner && (
        <div 
          className={`p-4 rounded-2xl text-xs sm:text-sm font-medium flex items-center justify-between gap-3 border shadow-xs transition-all ${
            feedbackBanner.type === 'success' 
              ? 'bg-emerald-50 text-emerald-800 border-emerald-200' 
              : feedbackBanner.type === 'error'
              ? 'bg-rose-50 text-rose-800 border-rose-200'
              : 'bg-indigo-50 text-indigo-800 border-indigo-200'
          }`}
        >
          <div className="flex items-center gap-2.5">
            {feedbackBanner.type === 'success' && <CheckCircle2 className="h-5 w-5 text-emerald-600 shrink-0" />}
            {feedbackBanner.type === 'error' && <AlertCircle className="h-5 w-5 text-rose-600 shrink-0" />}
            {feedbackBanner.type === 'info' && <Info className="h-5 w-5 text-indigo-600 shrink-0" />}
            <span>{feedbackBanner.message}</span>
          </div>
          <button 
            type="button" 
            onClick={() => setFeedbackBanner(null)}
            className="p-1 hover:bg-black/5 rounded-lg text-slate-500"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      )}

      {/* ============================================================= */}
      {/* SATELLITE INSPECTOR VIEW PANE                                 */}
      {/* ============================================================= */}
      {viewMode === 'inspector' && (
        <div className="space-y-4 animate-in fade-in duration-200">
          <div className="bg-white rounded-3xl p-5 border border-slate-200/80 shadow-xs space-y-4">
            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
              <div>
                <div className="flex items-center gap-2">
                  <Compass className="h-5 w-5 text-indigo-600" />
                  <h2 className="text-base font-bold text-slate-900">
                    High-Res Regional Map & Satellite Inspector
                  </h2>
                </div>
                <p className="text-xs text-slate-500">
                  Inspect aerial lot layouts, food truck bays, and satellite terrain for all regional properties.
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <div className="inline-flex bg-slate-100 p-1 rounded-xl border border-slate-200 text-xs font-bold">
                  <button
                    type="button"
                    onClick={() => setInspectorTileType('satellite')}
                    className={`px-3 py-1.5 rounded-lg transition-all flex items-center gap-1.5 ${
                      inspectorTileType === 'satellite' ? 'bg-indigo-600 text-white shadow-xs' : 'text-slate-600'
                    }`}
                  >
                    <Globe className="h-3.5 w-3.5" />
                    <span>Esri Satellite</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setInspectorTileType('street')}
                    className={`px-3 py-1.5 rounded-lg transition-all flex items-center gap-1.5 ${
                      inspectorTileType === 'street' ? 'bg-indigo-600 text-white shadow-xs' : 'text-slate-600'
                    }`}
                  >
                    <Layers className="h-3.5 w-3.5" />
                    <span>Street Vector</span>
                  </button>
                </div>

                <button
                  type="button"
                  onClick={() => setInspectorFilter50Amp(!inspectorFilter50Amp)}
                  className={`px-3 py-1.5 rounded-xl text-2xs font-bold border ${
                    inspectorFilter50Amp ? 'bg-amber-100 text-amber-800 border-amber-300' : 'bg-slate-50 text-slate-600 border-slate-200'
                  }`}
                >
                  ⚡ 50A Power
                </button>
                <button
                  type="button"
                  onClick={() => setInspectorFilter30Amp(!inspectorFilter30Amp)}
                  className={`px-3 py-1.5 rounded-xl text-2xs font-bold border ${
                    inspectorFilter30Amp ? 'bg-amber-100 text-amber-800 border-amber-300' : 'bg-slate-50 text-slate-600 border-slate-200'
                  }`}
                >
                  ⚡ 30A Power
                </button>
                <button
                  type="button"
                  onClick={() => setInspectorFilterRestroom(!inspectorFilterRestroom)}
                  className={`px-3 py-1.5 rounded-xl text-2xs font-bold border ${
                    inspectorFilterRestroom ? 'bg-indigo-100 text-indigo-800 border-indigo-300' : 'bg-slate-50 text-slate-600 border-slate-200'
                  }`}
                >
                  🚪 Restrooms
                </button>
              </div>
            </div>

            {/* Satellite Map */}
            <div className="relative rounded-2xl overflow-hidden border border-slate-200 h-[480px] sm:h-[560px] shadow-inner">
              <MapContainer
                center={inspectorMapCenter}
                zoom={inspectorZoom}
                scrollWheelZoom={true}
                className="w-full h-full z-0"
              >
                <TileLayer
                  url={inspectorTileType === 'satellite' ? LOCATION_DIRECTORY_CONFIG.mapTiles.satellite : LOCATION_DIRECTORY_CONFIG.mapTiles.street}
                  attribution="&copy; Esri & OpenStreetMap"
                />
                <MapViewSync center={inspectorMapCenter} zoom={inspectorZoom} />

                {filteredLocations.map(loc => {
                  const lat = loc.latitude || 47.6101;
                  const lng = loc.longitude || -122.2015;
                  const isSelected = loc.id === selectedLocationId;

                  return (
                    <Marker
                      key={loc.id}
                      position={[lat, lng]}
                      icon={createHubInspectorIcon(loc.status, isSelected)}
                      eventHandlers={{
                        click: () => handleSelectLocation(loc)
                      }}
                    >
                      <Popup>
                        <div className="p-1 space-y-1.5 min-w-[200px]">
                          <div className="flex items-center justify-between gap-2">
                            <span className="font-bold text-xs text-slate-900">{loc.name}</span>
                            <span className="text-3xs font-black uppercase px-1.5 py-0.5 rounded-md bg-slate-100">
                              {loc.status || 'active'}
                            </span>
                          </div>
                          <p className="text-2xs text-slate-500">{loc.address}</p>
                          <div className="flex items-center gap-2 text-2xs text-slate-700 pt-1 border-t border-slate-100">
                            <span>🚚 {loc.maxTruckCapacity || 3} Spots</span>
                            <span>🅿️ {loc.staffParkingCount || 4} Staff</span>
                          </div>
                          <button
                            type="button"
                            onClick={() => {
                              handleSelectLocation(loc);
                              setViewMode('settings');
                            }}
                            className="w-full mt-2 py-1 bg-indigo-600 hover:bg-indigo-700 text-white rounded-lg text-2xs font-bold transition-all text-center"
                          >
                            Configure in Property Settings →
                          </button>
                        </div>
                      </Popup>
                    </Marker>
                  );
                })}
              </MapContainer>
            </div>
          </div>
        </div>
      )}

      {/* ============================================================= */}
      {/* PROPERTY SETTINGS VIEW                                        */}
      {/* ============================================================= */}
      {viewMode === 'settings' && (
        <div className="space-y-8 animate-in fade-in duration-200">
          {/* ============================================================= */}
          {/* 1. MANAGED HUBS DIRECTORY AT THE TOP                          */}
          {/* ============================================================= */}
          <section className="bg-slate-900 dark:bg-slate-950 text-white border border-slate-800 rounded-3xl p-6 sm:p-8 shadow-2xl relative overflow-hidden">
            <div className="absolute top-0 right-0 w-96 h-96 bg-indigo-500/10 rounded-full blur-3xl pointer-events-none" />
            <div className="relative z-10">
              <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-6 pb-6 border-b border-slate-800">
                <div>
                  <div className="flex flex-wrap items-center gap-2 mb-2">
                    <span className="px-3 py-1 rounded-full text-xs font-black uppercase tracking-wider bg-indigo-500/20 text-indigo-300 border border-indigo-500/30">
                      Managed Hubs Directory
                    </span>
                  </div>
                  <h2 className="text-2xl sm:text-3xl font-black tracking-tight text-white">
                    Property Configuration & Hub Directory
                  </h2>
                  <p className="mt-1 text-sm text-slate-400 max-w-2xl leading-relaxed">
                    Select a managed property hub below to configure stall boundaries, gate codes, amenities, and site contacts.
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-3">
                  {(isSuperAdmin || canModifyLocation) && (
                    <button
                      type="button"
                      onClick={handleStartNewLocation}
                      className="min-h-[44px] inline-flex items-center gap-2 px-5 py-2.5 bg-indigo-600 hover:bg-indigo-500 text-white rounded-2xl text-xs font-black transition-all shadow-lg cursor-pointer"
                    >
                      <Plus className="h-4 w-4" />
                      <span>Register New Hub</span>
                    </button>
                  )}
                </div>
              </div>

              {/* Hubs Selector Grid */}
              <div className="mt-6">
                <div className="flex items-center justify-between mb-3">
                  <label className="text-xs font-black uppercase tracking-wider text-slate-400 flex items-center gap-1.5">
                    <MapPin className="h-3.5 w-3.5 text-indigo-400" />
                    Select Hub Property
                  </label>
                  <span className="text-xs text-slate-500 font-medium tabular-nums">
                    {locations.length} Active Hubs
                  </span>
                </div>

                {isLoading ? (
                  <div className="flex items-center gap-3 py-6 text-slate-400 text-sm justify-center">
                    <RefreshCw className="h-5 w-5 animate-spin text-indigo-400" />
                    <span>Loading managed hubs...</span>
                  </div>
                ) : (
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                    {locations.map(loc => {
                      const isSelected = !isCreatingNew && loc.id === selectedLocationId;
                      const spotCount = loc.parkingLocationConfigs?.length || loc.maxTruckCapacity || 3;
                      const staffCount = loc.staffParkingCount ?? 4;

                      return (
                        <button
                          key={loc.id}
                          type="button"
                          onClick={() => handleSelectLocation(loc)}
                          className={`text-left p-4.5 rounded-2xl border transition-all duration-200 cursor-pointer min-h-[88px] flex flex-col justify-between ${
                            isSelected
                              ? 'bg-indigo-600 text-white border-indigo-500 shadow-lg ring-2 ring-indigo-400/40 scale-[1.01]'
                              : 'bg-slate-800/60 hover:bg-slate-800 text-slate-200 border-slate-700/80'
                          }`}
                        >
                          <div className="flex items-center justify-between mb-1">
                            <span className={`text-[10px] font-black uppercase tracking-wider truncate max-w-[140px] ${isSelected ? 'text-indigo-200' : 'text-slate-400'}`}>
                              {loc.zone || 'Hub'}
                            </span>
                            <span className={`text-3xs font-black uppercase px-2 py-0.5 rounded-md ${
                              loc.status === 'active' ? 'bg-emerald-500/30 text-emerald-200' : 'bg-amber-500/30 text-amber-200'
                            }`}>
                              {loc.status || 'active'}
                            </span>
                          </div>
                          <div className="font-extrabold text-sm truncate" title={loc.name}>
                            {loc.name}
                          </div>
                          <div className={`text-[11px] mt-1 flex items-center justify-between font-medium ${isSelected ? 'text-indigo-100' : 'text-slate-400'}`}>
                            <span className="truncate">{loc.address.split(',')[0]}</span>
                            <span className="font-bold ml-1 shrink-0 tabular-nums">{spotCount} Stalls</span>
                          </div>
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>
            </div>
          </section>

          {/* ============================================================= */}
          {/* 2. PROPERTY CONFIGURATION (VERTICAL LEFT NAVIGATION)         */}
          {/* ============================================================= */}
          <section className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            {/* LEFT VERTICAL SIDEBAR NAVIGATION */}
            <div className="lg:col-span-3 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl p-4 shadow-xs space-y-2">
              <div className="px-3 py-2">
                <span className="text-[10px] font-black uppercase tracking-wider text-slate-400 dark:text-slate-500 block">
                  Configuration Menu
                </span>
                <h3 className="font-extrabold text-sm text-slate-900 dark:text-white mt-0.5">
                  {isCreatingNew ? 'New Hub Blueprint' : (formValues.name || 'Property Settings')}
                </h3>
              </div>

              <nav className="space-y-1.5">
                <button
                  type="button"
                  onClick={() => setActiveTab('core')}
                  className={`w-full flex items-center justify-between p-3 rounded-2xl text-xs font-bold transition-all cursor-pointer ${
                    activeTab === 'core'
                      ? 'bg-indigo-600 text-white shadow-md ring-2 ring-indigo-500/20'
                      : 'text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800/80'
                  }`}
                >
                  <div className="flex items-center gap-2.5 truncate">
                    <Building2 className={`h-4 w-4 ${activeTab === 'core' ? 'text-white' : 'text-indigo-600 dark:text-indigo-400'}`} />
                    <span className="truncate">1. Core Identity</span>
                  </div>
                </button>

                <button
                  type="button"
                  onClick={() => setActiveTab('access')}
                  className={`w-full flex items-center justify-between p-3 rounded-2xl text-xs font-bold transition-all cursor-pointer ${
                    activeTab === 'access'
                      ? 'bg-indigo-600 text-white shadow-md ring-2 ring-indigo-500/20'
                      : 'text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800/80'
                  }`}
                >
                  <div className="flex items-center gap-2.5 truncate">
                    <KeyRound className={`h-4 w-4 ${activeTab === 'access' ? 'text-white' : 'text-indigo-600 dark:text-indigo-400'}`} />
                    <span className="truncate">2. Gate Codes & Access</span>
                  </div>
                </button>

                <button
                  type="button"
                  onClick={() => setActiveTab('master_parking')}
                  className={`w-full flex items-center justify-between p-3 rounded-2xl text-xs font-bold transition-all cursor-pointer ${
                    activeTab === 'master_parking'
                      ? 'bg-emerald-600 text-white shadow-md ring-2 ring-emerald-500/20'
                      : 'text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800/80'
                  }`}
                >
                  <div className="flex items-center gap-2.5 truncate">
                    <Truck className={`h-4 w-4 ${activeTab === 'master_parking' ? 'text-amber-300' : 'text-emerald-600 dark:text-emerald-400'}`} />
                    <span className="truncate">3. Master Parking & Map</span>
                  </div>
                  <span className="px-2 py-0.5 rounded-full text-[10px] font-black bg-white/20 text-white tabular-nums">
                    {formValues.truckStalls.length}
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() => setActiveTab('contacts')}
                  className={`w-full flex items-center justify-between p-3 rounded-2xl text-xs font-bold transition-all cursor-pointer ${
                    activeTab === 'contacts'
                      ? 'bg-indigo-600 text-white shadow-md ring-2 ring-indigo-500/20'
                      : 'text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800/80'
                  }`}
                >
                  <div className="flex items-center gap-2.5 truncate">
                    <Users className={`h-4 w-4 ${activeTab === 'contacts' ? 'text-white' : 'text-indigo-600 dark:text-indigo-400'}`} />
                    <span className="truncate">4. On-Site Contacts</span>
                  </div>
                </button>

                <button
                  type="button"
                  onClick={() => setActiveTab('perks')}
                  className={`w-full flex items-center justify-between p-3 rounded-2xl text-xs font-bold transition-all cursor-pointer ${
                    activeTab === 'perks'
                      ? 'bg-indigo-600 text-white shadow-md ring-2 ring-indigo-500/20'
                      : 'text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800/80'
                  }`}
                >
                  <div className="flex items-center gap-2.5 truncate">
                    <Tag className={`h-4 w-4 ${activeTab === 'perks' ? 'text-white' : 'text-indigo-600 dark:text-indigo-400'}`} />
                    <span className="truncate">5. Sponsored Perks</span>
                  </div>
                </button>
              </nav>

              <div className="pt-4 mt-4 border-t border-slate-100 dark:border-slate-800 px-3">
                <span className="text-[10px] font-semibold text-slate-400 dark:text-slate-500 block leading-relaxed">
                  Changes sync atomically to Firestore and the public map directory.
                </span>
              </div>
            </div>

            {/* RIGHT MAIN CONTENT VIEWPORT */}
            <div className="lg:col-span-9 space-y-6">
              <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl p-6 sm:p-8 shadow-xs space-y-6">
                
                {/* Status & Actions Header */}
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-5 border-b border-slate-100 dark:border-slate-800">
                  <div>
                    <span className="text-2xs font-black uppercase tracking-wider text-indigo-600 dark:text-indigo-400 bg-indigo-50 dark:bg-indigo-950 px-2.5 py-1 rounded-lg">
                      {isCreatingNew ? 'New Hub Blueprint' : 'Active Property Configuration'}
                    </span>
                    <h3 className="text-xl font-black text-slate-900 dark:text-white mt-1.5">
                      {isCreatingNew ? 'Register New Food Truck Hub' : formValues.name || 'Untitled Location'}
                    </h3>
                  </div>

                  <div className="flex items-center gap-2">
                    {(['active', 'maintenance', 'closed'] as LocationStatus[]).map(st => (
                      <button
                        key={st}
                        type="button"
                        disabled={!canModifyLocation}
                        onClick={() => setFormValues(v => ({ ...v, status: st }))}
                        className={`px-3.5 py-1.5 rounded-xl text-xs font-bold capitalize transition-all cursor-pointer ${
                          formValues.status === st
                            ? st === 'active' ? 'bg-emerald-600 text-white shadow-xs' : st === 'maintenance' ? 'bg-amber-500 text-white shadow-xs' : 'bg-rose-600 text-white shadow-xs'
                            : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400 hover:bg-slate-200 disabled:opacity-50'
                        }`}
                      >
                        {st}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Form Tab Body */}
                <div className="space-y-6 pt-2">
                
                {/* ------------------------------------------------------- */}
                {/* TAB 1: CORE IDENTITY & MANAGER ASSIGNMENT               */}
                {/* ------------------------------------------------------- */}
                {activeTab === 'core' && (
                  <div className="space-y-5 animate-in fade-in duration-200">
                    
                    {/* Super Admin Manager Assignment */}
                    <div className="p-4 sm:p-5 rounded-2xl bg-indigo-50/70 border border-indigo-100 space-y-3">
                      <div className="flex items-center justify-between">
                        <div className="flex items-center gap-2">
                          <ShieldCheck className="h-5 w-5 text-indigo-700" />
                          <div>
                            <h3 className="text-xs sm:text-sm font-bold text-indigo-950">
                              {LOCATION_CMS_CONTENT.labels.managerAssignment}
                            </h3>
                            <p className="text-2xs text-indigo-800/80">
                              Only the assigned manager or Super Admin can edit this location.
                            </p>
                          </div>
                        </div>
                        <span className={`text-3xs font-black px-2 py-0.5 rounded-md ${
                          canModifyLocation ? 'bg-emerald-100 text-emerald-800' : 'bg-rose-100 text-rose-800'
                        }`}>
                          {canModifyLocation ? 'Authorized' : 'Unauthorized'}
                        </span>
                      </div>

                      {isSuperAdmin ? (
                        <div className="space-y-2 pt-1 bg-white p-3.5 rounded-xl border border-indigo-200">
                          <label className="block text-2xs font-bold text-indigo-900 uppercase">
                            Super Admin: Assign Manager Account
                          </label>
                          <select
                            value={formValues.managerUserId}
                            onChange={(e) => {
                              const uid = e.target.value;
                              const u = registeredUsers.find(user => user.uid === uid);
                              setFormValues(v => ({
                                ...v,
                                managerUserId: uid,
                                managerEmail: u?.email || v.managerEmail
                              }));
                            }}
                            className="w-full px-3 py-2.5 bg-slate-50 hover:bg-slate-100 text-xs rounded-xl border border-indigo-200 font-semibold text-slate-800 min-h-[44px]"
                          >
                            <option value="">Select a registered user as manager...</option>
                            {registeredUsers.map(u => (
                              <option key={u.uid} value={u.uid}>
                                {u.name || u.email} ({u.role || 'user'}) — {u.email}
                              </option>
                            ))}
                          </select>
                        </div>
                      ) : (
                        <div className="p-3 bg-white rounded-xl border border-indigo-200 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs">
                          <div>
                            <span className="text-2xs font-bold text-slate-500 uppercase block">Assigned Manager:</span>
                            <span className="font-bold text-slate-900">{formValues.managerEmail || formValues.managerUserId || 'Unassigned'}</span>
                          </div>
                          <code className="text-3xs font-mono bg-slate-100 px-2 py-1 rounded text-slate-700">
                            UID: {formValues.managerUserId ? formValues.managerUserId.slice(0, 12) + '...' : 'None'}
                          </code>
                        </div>
                      )}
                    </div>

                    {/* Property Name & District */}
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                      <div className="space-y-1.5">
                        <label className="block text-xs font-bold text-slate-800">
                          Property / Hub Name <span className="text-rose-500">*</span>
                        </label>
                        <input
                          type="text"
                          disabled={!canModifyLocation}
                          value={formValues.name}
                          onChange={(e) => setFormValues(v => ({ ...v, name: e.target.value }))}
                          placeholder="e.g. Bellevue Corporate Plaza - West Lot"
                          required
                          className="w-full px-3.5 py-2.5 bg-slate-50 rounded-2xl border border-slate-200 text-xs sm:text-sm font-semibold min-h-[48px] disabled:opacity-60"
                        />
                      </div>

                      <div className="space-y-1.5">
                        <label className="block text-xs font-bold text-slate-800">Operating District</label>
                        <select
                          disabled={!canModifyLocation}
                          value={formValues.zone}
                          onChange={(e) => setFormValues(v => ({ ...v, zone: e.target.value }))}
                          className="w-full px-3.5 py-2.5 bg-slate-50 rounded-2xl border border-slate-200 text-xs sm:text-sm font-semibold min-h-[48px] disabled:opacity-60"
                        >
                          {LOCATION_DIRECTORY_CONFIG.zonePresets.map(z => (
                            <option key={z} value={z}>{z}</option>
                          ))}
                        </select>
                      </div>
                    </div>

                    {/* Physical Address with Universal LiveAddressLookup */}
                    <div className="space-y-1.5">
                      <LiveAddressLookup
                        label="Physical Street Address"
                        required={true}
                        disabled={!canModifyLocation}
                        initialValue={formValues.address}
                        value={formValues.address}
                        placeholder="Search or enter full address (e.g. 600 108th Ave NE, Bellevue, WA 98004)"
                        onAddressSelect={(addr) => {
                          const full = addr.formatted || addr.displayLabel || addr.street || '';
                          setFormValues(v => ({
                            ...v,
                            address: full,
                            latitude: addr.lat || v.latitude,
                            longitude: addr.lng || addr.lon || v.longitude
                          }));
                        }}
                        onChange={(val) => {
                          setFormValues(v => ({ ...v, address: val }));
                        }}
                      />
                    </div>

                    {/* Operating Hours & Quick-Fill Shifts */}
                    <div className="p-4 sm:p-5 rounded-2xl bg-slate-50 border border-slate-200 space-y-3">
                      <div className="flex items-center justify-between">
                        <div className="flex items-center gap-2">
                          <Clock className="h-4 w-4 text-indigo-600" />
                          <label className="text-xs font-bold text-slate-800">Operating Hours & Shifts</label>
                        </div>
                        <button
                          type="button"
                          onClick={() => setIsControlPanelOpen(!isControlPanelOpen)}
                          className="text-2xs font-bold text-indigo-600 flex items-center gap-1 bg-white px-2.5 py-1 rounded-lg border border-slate-200"
                        >
                          <Settings className="h-3 w-3" />
                          <span>{isControlPanelOpen ? 'Close Panel' : 'Edit Shift Presets'}</span>
                        </button>
                      </div>

                      <input
                        type="text"
                        disabled={!canModifyLocation}
                        value={formValues.operatingHours}
                        onChange={(e) => setFormValues(v => ({ ...v, operatingHours: e.target.value }))}
                        className="w-full px-3.5 py-2.5 bg-white text-xs sm:text-sm font-semibold rounded-2xl border border-slate-200 min-h-[48px] disabled:opacity-60"
                      />

                      <div className="flex flex-wrap gap-2 pt-1">
                        {quickFillPresets.map(preset => (
                          <button
                            key={preset.id}
                            type="button"
                            disabled={!canModifyLocation}
                            onClick={() => {
                              setFormValues(v => ({ ...v, operatingHours: preset.value }));
                              if (isControlPanelOpen) {
                                // Populate into editor if panel is open
                                setEditingPresetId(preset.id);
                                const { emoji, text } = extractEmojiAndText(preset.label);
                                setNewShiftEmoji(preset.emoji || emoji || '🍔');
                                setNewShiftLabel(text);
                                if (preset.startTime && preset.endTime) {
                                  setNewShiftStartTime(preset.startTime);
                                  setNewShiftEndTime(preset.endTime);
                                } else {
                                  const { start, end } = parsePresetRange(preset.value);
                                  setNewShiftStartTime(start);
                                  setNewShiftEndTime(end);
                                }
                                if (preset.badge) setNewShiftBadge(preset.badge);
                              }
                            }}
                            className={`px-3 py-1.5 text-2xs font-bold rounded-xl transition-all flex items-center gap-1.5 ${
                              formValues.operatingHours === preset.value
                                ? 'bg-indigo-600 text-white shadow-xs'
                                : 'bg-white hover:bg-indigo-50 text-slate-700 border border-slate-200'
                            }`}
                          >
                            <span>{preset.label}</span>
                          </button>
                        ))}
                      </div>

                      {/* Expandable shift control panel with interactive clock selectors & emoji anchor picker */}
                      {isControlPanelOpen && (
                        <div className="p-4 sm:p-5 rounded-2xl bg-white border border-indigo-200 shadow-sm space-y-4 mt-2">
                          <div className="flex items-center justify-between border-b border-indigo-100 pb-2.5">
                            <div>
                              <h4 className="text-xs font-black text-indigo-950 uppercase tracking-wide flex items-center gap-1.5">
                                <span>Quick Add Shift Preset Workspace</span>
                                {editingPresetId && (
                                  <span className="px-2 py-0.5 rounded-full text-3xs font-black bg-emerald-100 text-emerald-800 border border-emerald-300">
                                    Editing Mode
                                  </span>
                                )}
                              </h4>
                              <p className="text-3xs text-slate-500">
                                Click any active preset to load into editor, customize with emoji anchors & clock pickers, then update or add new.
                              </p>
                            </div>
                            <span className="text-3xs font-bold text-indigo-600 bg-indigo-50 px-2 py-0.5 rounded-md">
                              {quickFillPresets.length} Active Presets
                            </span>
                          </div>

                          {/* Active Presets List with Click-to-Load & Delete Buttons */}
                          <div className="space-y-2">
                            <div className="flex items-center justify-between">
                              <label className="block text-3xs font-black text-slate-600 uppercase">
                                Active Preset Cards (Click to load into editor)
                              </label>
                              <span className="text-3xs text-indigo-600 font-semibold">
                                {editingPresetId ? 'Tip: Edit below, then click "Update Preset"' : 'Click a card to edit'}
                              </span>
                            </div>

                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 max-h-52 overflow-y-auto pr-1">
                              {quickFillPresets.map(preset => {
                                const isCurrentlyEditing = editingPresetId === preset.id;
                                return (
                                  <div 
                                    key={preset.id}
                                    className={`flex items-center justify-between p-2.5 rounded-xl border text-xs transition-all ${
                                      isCurrentlyEditing 
                                        ? 'bg-indigo-50/90 border-indigo-500 ring-2 ring-indigo-300 shadow-xs' 
                                        : 'bg-slate-50 border-slate-200 hover:border-indigo-300 hover:bg-slate-100/70'
                                    }`}
                                  >
                                    <div 
                                      className="cursor-pointer flex-1 min-w-0 pr-2"
                                      onClick={() => {
                                        setEditingPresetId(preset.id);
                                        const { emoji, text } = extractEmojiAndText(preset.label);
                                        setNewShiftEmoji(preset.emoji || emoji || '🍔');
                                        setNewShiftLabel(text);

                                        if (preset.startTime && preset.endTime) {
                                          setNewShiftStartTime(preset.startTime);
                                          setNewShiftEndTime(preset.endTime);
                                        } else {
                                          const { start, end } = parsePresetRange(preset.value);
                                          setNewShiftStartTime(start);
                                          setNewShiftEndTime(end);
                                        }

                                        if (preset.badge) {
                                          setNewShiftBadge(preset.badge);
                                        }

                                        setFormValues(v => ({ ...v, operatingHours: preset.value }));

                                        setFeedbackBanner({
                                          type: 'info',
                                          message: `Loaded preset "${preset.label}" into editor. Adjust values below and click "Update Preset".`
                                        });
                                      }}
                                      title="Click to load this preset into the editor form"
                                    >
                                      <div className="flex items-center gap-1.5">
                                        <span className="font-bold text-slate-900 truncate">{preset.label}</span>
                                        {isCurrentlyEditing && (
                                          <span className="text-3xs font-black uppercase text-indigo-700 bg-indigo-100 px-1.5 py-0.5 rounded shrink-0">
                                            Editing
                                          </span>
                                        )}
                                      </div>
                                      <div className="text-3xs text-indigo-700 font-mono mt-0.5 flex items-center gap-2">
                                        <span>{preset.value}</span>
                                        {preset.badge && (
                                          <span className="text-slate-500 font-sans font-medium">({preset.badge})</span>
                                        )}
                                      </div>
                                    </div>

                                    <div className="flex items-center gap-1 shrink-0">
                                      <button
                                        type="button"
                                        onClick={() => {
                                          setEditingPresetId(preset.id);
                                          const { emoji, text } = extractEmojiAndText(preset.label);
                                          setNewShiftEmoji(preset.emoji || emoji || '🍔');
                                          setNewShiftLabel(text);

                                          if (preset.startTime && preset.endTime) {
                                            setNewShiftStartTime(preset.startTime);
                                            setNewShiftEndTime(preset.endTime);
                                          } else {
                                            const { start, end } = parsePresetRange(preset.value);
                                            setNewShiftStartTime(start);
                                            setNewShiftEndTime(end);
                                          }

                                          if (preset.badge) {
                                            setNewShiftBadge(preset.badge);
                                          }

                                          setFormValues(v => ({ ...v, operatingHours: preset.value }));
                                        }}
                                        title="Load into editor"
                                        className="p-1 text-slate-400 hover:text-indigo-600 hover:bg-indigo-50 rounded-lg transition-all"
                                      >
                                        <Edit3 className="h-3.5 w-3.5" />
                                      </button>

                                      <button
                                        type="button"
                                        onClick={() => {
                                          if (quickFillPresets.length <= 1) return;
                                          setQuickFillPresets(curr => curr.filter(p => p.id !== preset.id));
                                          if (editingPresetId === preset.id) {
                                            setEditingPresetId(null);
                                          }
                                        }}
                                        disabled={quickFillPresets.length <= 1}
                                        title="Delete this preset"
                                        className="p-1 text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded-lg transition-all disabled:opacity-30"
                                      >
                                        <Trash2 className="h-3.5 w-3.5" />
                                      </button>
                                    </div>
                                  </div>
                                );
                              })}
                            </div>
                          </div>

                          {/* Time Selectors & Emoji Anchor Form */}
                          <div className="p-3.5 rounded-xl bg-indigo-50/50 border border-indigo-100 space-y-3.5">
                            <div className="flex items-center justify-between">
                              <div className="text-2xs font-black text-indigo-950 uppercase flex items-center gap-1.5">
                                <span>{editingPresetId ? 'Edit Selected Shift Preset:' : 'Add New Shift Preset:'}</span>
                                {editingPresetId && (
                                  <span className="text-3xs font-mono text-indigo-600 font-bold">
                                    [ID: {editingPresetId}]
                                  </span>
                                )}
                              </div>

                              {editingPresetId && (
                                <button
                                  type="button"
                                  onClick={() => {
                                    setEditingPresetId(null);
                                    setNewShiftLabel('');
                                    setNewShiftEmoji('🍔');
                                    setNewShiftStartTime('11:00');
                                    setNewShiftEndTime('15:00');
                                  }}
                                  className="text-3xs text-indigo-600 hover:text-indigo-900 font-bold underline cursor-pointer"
                                >
                                  Switch to New Preset Mode
                                </button>
                              )}
                            </div>

                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                              {/* Inline Emoji Picker + Preset Name/Label */}
                              <div className="space-y-1">
                                <label className="block text-3xs font-bold text-slate-600 uppercase flex items-center justify-between">
                                  <span>Visual Anchor & Label</span>
                                  <span className="text-indigo-600 font-medium lowercase">click emoji to pick</span>
                                </label>
                                
                                <div className="relative flex items-center gap-1.5">
                                  {/* Streamlined Emoji Picker Toggle Button */}
                                  <div className="relative">
                                    <button
                                      type="button"
                                      onClick={() => setIsEmojiPickerOpen(prev => !prev)}
                                      title="Choose shift icon anchor"
                                      className="h-10 px-2.5 bg-white hover:bg-slate-50 border border-slate-300 rounded-xl flex items-center gap-1 text-base shadow-2xs transition-all active:scale-95 cursor-pointer"
                                    >
                                      <span>{newShiftEmoji}</span>
                                      <ChevronDown className="h-3 w-3 text-slate-400" />
                                    </button>

                                    {/* Floating Emoji Picker Popover */}
                                    {isEmojiPickerOpen && (
                                      <div className="absolute left-0 top-full mt-1.5 z-40 p-2.5 bg-white border border-slate-300 rounded-2xl shadow-xl w-64 space-y-2 animate-in fade-in zoom-in-95 duration-150">
                                        <div className="flex items-center justify-between border-b border-slate-100 pb-1.5">
                                          <span className="text-3xs font-black uppercase text-slate-600">Select Shift Emoji</span>
                                          <button
                                            type="button"
                                            onClick={() => setIsEmojiPickerOpen(false)}
                                            className="text-slate-400 hover:text-slate-600 p-0.5 rounded cursor-pointer"
                                          >
                                            <X className="h-3 w-3" />
                                          </button>
                                        </div>

                                        <div className="grid grid-cols-4 gap-1.5 max-h-48 overflow-y-auto p-0.5">
                                          {COMMON_SHIFT_EMOJIS.map(item => (
                                            <button
                                              key={item.emoji}
                                              type="button"
                                              onClick={() => {
                                                setNewShiftEmoji(item.emoji);
                                                setIsEmojiPickerOpen(false);
                                              }}
                                              title={item.label}
                                              className={`p-2 rounded-xl text-lg flex items-center justify-center transition-all hover:bg-indigo-50 hover:scale-110 cursor-pointer ${
                                                newShiftEmoji === item.emoji ? 'bg-indigo-100 ring-2 ring-indigo-500' : 'bg-slate-50'
                                              }`}
                                            >
                                              {item.emoji}
                                            </button>
                                          ))}
                                        </div>
                                      </div>
                                    )}
                                  </div>

                                  {/* Preset Label Input */}
                                  <input
                                    type="text"
                                    value={newShiftLabel}
                                    onChange={(e) => setNewShiftLabel(e.target.value)}
                                    placeholder="e.g. Weekend Brunch, Lunch Rush"
                                    className="flex-1 px-3 py-2 text-xs bg-white rounded-xl border border-slate-200 font-medium min-h-[40px] focus:ring-2 focus:ring-indigo-500 focus:outline-none"
                                  />
                                </div>

                                {/* Quick One-Click Emoji Anchor Bar */}
                                <div className="flex items-center gap-1 pt-1 overflow-x-auto">
                                  <span className="text-3xs text-slate-400 font-bold shrink-0">Quick:</span>
                                  {['🍳', '🍔', '🌮', '🌙', '🎪', '☕', '⚡', '🍕', '🍻'].map(em => (
                                    <button
                                      key={em}
                                      type="button"
                                      onClick={() => setNewShiftEmoji(em)}
                                      className={`px-1.5 py-0.5 rounded-md text-xs transition-all cursor-pointer ${
                                        newShiftEmoji === em ? 'bg-indigo-200 ring-1 ring-indigo-600 font-bold' : 'hover:bg-slate-200/80 text-slate-700'
                                      }`}
                                    >
                                      {em}
                                    </button>
                                  ))}
                                </div>
                              </div>

                              {/* Category / Badge */}
                              <div className="space-y-1">
                                <label className="block text-3xs font-bold text-slate-600 uppercase">
                                  Category / Badge
                                </label>
                                <select
                                  value={newShiftBadge}
                                  onChange={(e) => setNewShiftBadge(e.target.value)}
                                  className="w-full px-3 py-2 text-xs bg-white rounded-xl border border-slate-200 font-medium min-h-[40px] focus:ring-2 focus:ring-indigo-500 focus:outline-none"
                                >
                                  <option value="Morning">Morning (Breakfast / Brunch)</option>
                                  <option value="Lunch Peak">Lunch Peak</option>
                                  <option value="Afternoon">Afternoon</option>
                                  <option value="Dinner">Dinner Rush</option>
                                  <option value="Late Night">Late Night / Taproom</option>
                                  <option value="Split Peak">Split Peak Shift</option>
                                  <option value="Full Day">Full Day / Market</option>
                                  <option value="Special">Special Event</option>
                                </select>
                              </div>
                            </div>

                            {/* Clock Time Selectors (Start & End Time) */}
                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                              <div className="space-y-1">
                                <label className="block text-3xs font-bold text-slate-600 uppercase flex items-center gap-1">
                                  <Clock className="h-3 w-3 text-indigo-600" /> Start Time (Clock Picker)
                                </label>
                                <input
                                  type="time"
                                  value={newShiftStartTime}
                                  onChange={(e) => setNewShiftStartTime(e.target.value)}
                                  className="w-full px-3 py-2 text-xs bg-white rounded-xl border border-slate-200 font-bold text-slate-800 min-h-[40px] focus:ring-2 focus:ring-indigo-500 focus:outline-none"
                                />
                              </div>

                              <div className="space-y-1">
                                <label className="block text-3xs font-bold text-slate-600 uppercase flex items-center gap-1">
                                  <Clock className="h-3 w-3 text-indigo-600" /> End Time (Clock Picker)
                                </label>
                                <input
                                  type="time"
                                  value={newShiftEndTime}
                                  onChange={(e) => setNewShiftEndTime(e.target.value)}
                                  className="w-full px-3 py-2 text-xs bg-white rounded-xl border border-slate-200 font-bold text-slate-800 min-h-[40px] focus:ring-2 focus:ring-indigo-500 focus:outline-none"
                                />
                              </div>
                            </div>

                            {/* Live Output Preview & Action Buttons */}
                            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-2.5 border-t border-indigo-100/80">
                              <div className="text-2xs text-slate-600 flex items-center gap-1.5 flex-wrap">
                                <span className="font-semibold text-slate-500">Live Preview:</span>
                                <span className="font-bold text-indigo-950 bg-white px-2.5 py-1 rounded-lg border border-indigo-200 shadow-2xs flex items-center gap-1.5">
                                  <span>{newShiftEmoji}</span>
                                  <span>{newShiftLabel.trim() || `${newShiftBadge}`}</span>
                                  <span className="font-mono text-3xs text-indigo-700 bg-indigo-50 px-1.5 py-0.5 rounded">
                                    {format24To12Hour(newShiftStartTime)} - {format24To12Hour(newShiftEndTime)}
                                  </span>
                                </span>
                              </div>

                              <div className="flex flex-wrap items-center gap-2 self-end sm:self-auto">
                                {/* Dedicated UPDATE PRESET button */}
                                <button
                                  type="button"
                                  disabled={!editingPresetId}
                                  onClick={() => {
                                    if (!editingPresetId) return;
                                    const formatted = `${format24To12Hour(newShiftStartTime)} - ${format24To12Hour(newShiftEndTime)}`;
                                    const cleanLabel = newShiftLabel.trim() || `${newShiftBadge}`;
                                    const fullLabel = `${newShiftEmoji} ${cleanLabel}`.trim();

                                    setQuickFillPresets(curr => curr.map(p => {
                                      if (p.id === editingPresetId) {
                                        return {
                                          ...p,
                                          label: fullLabel,
                                          value: formatted,
                                          emoji: newShiftEmoji,
                                          startTime: newShiftStartTime,
                                          endTime: newShiftEndTime,
                                          badge: newShiftBadge,
                                          description: `${newShiftBadge} preset`
                                        };
                                      }
                                      return p;
                                    }));

                                    setFormValues(v => ({ ...v, operatingHours: formatted }));

                                    setFeedbackBanner({
                                      type: 'success',
                                      message: `Successfully updated shift preset "${fullLabel}".`
                                    });
                                  }}
                                  className={`px-3.5 py-2 rounded-xl text-xs font-bold transition-all shadow-xs flex items-center gap-1.5 active:scale-95 cursor-pointer ${
                                    editingPresetId
                                      ? 'bg-emerald-600 hover:bg-emerald-700 text-white'
                                      : 'bg-slate-200 text-slate-400 cursor-not-allowed opacity-60'
                                  }`}
                                  title={editingPresetId ? 'Save modified values to the currently selected preset' : 'Click an active preset above to load and update'}
                                >
                                  <Check className="h-3.5 w-3.5 stroke-[2.5]" />
                                  <span>Update Preset</span>
                                </button>

                                {/* ADD NEW PRESET button */}
                                <button
                                  type="button"
                                  onClick={() => {
                                    const formatted = `${format24To12Hour(newShiftStartTime)} - ${format24To12Hour(newShiftEndTime)}`;
                                    const cleanLabel = newShiftLabel.trim() || `${newShiftBadge}`;
                                    const fullLabel = `${newShiftEmoji} ${cleanLabel}`.trim();
                                    
                                    const newPreset: QuickFillTimePreset = {
                                      id: `preset_${Date.now()}`,
                                      label: fullLabel,
                                      value: formatted,
                                      emoji: newShiftEmoji,
                                      startTime: newShiftStartTime,
                                      endTime: newShiftEndTime,
                                      description: `${newShiftBadge} preset`,
                                      badge: newShiftBadge
                                    };

                                    setQuickFillPresets(curr => [...curr, newPreset]);
                                    setFormValues(v => ({ ...v, operatingHours: formatted }));
                                    setEditingPresetId(newPreset.id);
                                    setFeedbackBanner({
                                      type: 'success',
                                      message: `Added and applied new shift preset: "${fullLabel}"`
                                    });
                                  }}
                                  className="px-3.5 py-2 bg-indigo-600 hover:bg-indigo-700 active:scale-95 text-white rounded-xl text-xs font-bold transition-all shadow-xs flex items-center gap-1.5 cursor-pointer"
                                  title="Add as a new preset item"
                                >
                                  <Plus className="h-3.5 w-3.5 stroke-[2.5]" />
                                  <span>+ Add New</span>
                                </button>

                                {/* Cancel / Reset Form button */}
                                {editingPresetId && (
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setEditingPresetId(null);
                                      setNewShiftLabel('');
                                      setNewShiftEmoji('🍔');
                                      setNewShiftStartTime('11:00');
                                      setNewShiftEndTime('15:00');
                                    }}
                                    className="px-2.5 py-1.5 text-xs text-slate-500 hover:text-slate-800 hover:bg-slate-100 rounded-lg transition-colors font-semibold cursor-pointer"
                                    title="Deselect preset and clear editor"
                                  >
                                    Clear
                                  </button>
                                )}
                              </div>
                            </div>
                          </div>
                        </div>
                      )}
                    </div>
                  </div>
                )}

                {/* ------------------------------------------------------- */}
                {/* TAB 2: GATE & RESTROOMS                                 */}
                {/* ------------------------------------------------------- */}
                {activeTab === 'access' && (
                  <div className="space-y-5 animate-in fade-in duration-200">
                    
                    {/* Gate code */}
                    <div className="p-4 sm:p-5 rounded-2xl bg-amber-50/60 border border-amber-200 space-y-3">
                      <div className="flex items-center gap-2">
                        <KeyRound className="h-5 w-5 text-amber-600" />
                        <div>
                          <h3 className="text-xs sm:text-sm font-bold text-amber-950">
                            {LOCATION_CMS_CONTENT.labels.staticGateCode}
                          </h3>
                          <p className="text-2xs text-amber-800/80">
                            {cmsText.restroomsAndBadges}
                          </p>
                        </div>
                      </div>

                      <div className="relative">
                        <input
                          type={showGateCode ? 'text' : 'password'}
                          disabled={!canModifyLocation}
                          value={formValues.gateAccessCode}
                          onChange={(e) => setFormValues(v => ({ ...v, gateAccessCode: e.target.value }))}
                          placeholder="e.g. #4829 or LOCKBOX-7721"
                          className="w-full pl-3.5 pr-20 py-2.5 bg-white text-xs sm:text-sm font-mono font-bold tracking-wider rounded-xl border border-amber-300 min-h-[48px] disabled:opacity-60"
                        />
                        <div className="absolute right-2 top-1/2 -translate-y-1/2 flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => setShowGateCode(!showGateCode)}
                            className="p-2 text-slate-500 hover:text-slate-800"
                          >
                            {showGateCode ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                          </button>
                          <button
                            type="button"
                            onClick={() => copyToClipboard(formValues.gateAccessCode, 'gateCode')}
                            className="p-2 text-slate-500 hover:text-slate-800"
                          >
                            {copiedField === 'gateCode' ? <Check className="h-4 w-4 text-emerald-600" /> : <Copy className="h-4 w-4" />}
                          </button>
                        </div>
                      </div>
                    </div>

                    {/* Restrooms */}
                    <div className="p-4 sm:p-5 rounded-2xl bg-slate-50 border border-slate-200 space-y-4">
                      <div className="flex items-center gap-2">
                        <DoorOpen className="h-5 w-5 text-indigo-600" />
                        <div>
                          <h3 className="text-xs sm:text-sm font-bold text-slate-900">
                            {cmsText.restroomsAndBadges}
                          </h3>
                          <p className="text-2xs text-slate-500">
                            {LOCATION_CMS_CONTENT.labels.bathroomLocation}
                          </p>
                        </div>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <label className={`flex items-center gap-3 p-3.5 rounded-xl border cursor-pointer ${
                          formValues.hasPublicRestroom ? 'bg-indigo-50 border-indigo-300' : 'bg-white border-slate-200'
                        }`}>
                          <input
                            type="checkbox"
                            disabled={!canModifyLocation}
                            checked={formValues.hasPublicRestroom}
                            onChange={(e) => setFormValues(v => ({ ...v, hasPublicRestroom: e.target.checked }))}
                            className="h-4 w-4 text-indigo-600"
                          />
                          <span className="font-bold text-xs text-slate-900">Public Restrooms Available</span>
                        </label>

                        <label className={`flex items-center gap-3 p-3.5 rounded-xl border cursor-pointer ${
                          formValues.hasPrivateRestroom ? 'bg-indigo-50 border-indigo-300' : 'bg-white border-slate-200'
                        }`}>
                          <input
                            type="checkbox"
                            disabled={!canModifyLocation}
                            checked={formValues.hasPrivateRestroom}
                            onChange={(e) => setFormValues(v => ({ ...v, hasPrivateRestroom: e.target.checked }))}
                            className="h-4 w-4 text-indigo-600"
                          />
                          <span className="font-bold text-xs text-slate-900">Private Staff Restroom</span>
                        </label>
                      </div>

                      <div className="space-y-1">
                        <label className="block text-2xs font-bold text-slate-700 uppercase">
                          {LOCATION_CMS_CONTENT.labels.bathroomLocation}
                        </label>
                        <textarea
                          rows={3}
                          disabled={!canModifyLocation}
                          value={formValues.bathroomLocation}
                          onChange={(e) => setFormValues(v => ({ ...v, bathroomLocation: e.target.value }))}
                          placeholder={LOCATION_CMS_CONTENT.labels.bathroomLocation}
                          className="w-full p-3 bg-white text-xs sm:text-sm rounded-xl border border-slate-200 disabled:opacity-60"
                        />
                      </div>
                    </div>
                  </div>
                )}

                {/* ======================================================= */}
                {/* TAB 3: UNIFIED MASTER PARKING & MAP MANAGER WORKSPACE    */}
                {/* Combines Food Truck Map, Staff Parking Map & Stall Setup*/}
                {/* ======================================================= */}
                {activeTab === 'master_parking' && (
                  <div className="space-y-6 animate-in fade-in duration-200">
                    
                    {/* Workspace Header ribbon */}
                    <div className="p-4 sm:p-5 rounded-2xl bg-gradient-to-r from-emerald-900 via-teal-900 to-indigo-950 text-white flex flex-col sm:flex-row sm:items-center justify-between gap-4 shadow-sm">
                      <div className="space-y-1">
                        <div className="flex items-center gap-2">
                          <span className="px-2 py-0.5 bg-emerald-500 text-slate-950 text-3xs font-black uppercase rounded-md">
                            Unified Dual-Pin System
                          </span>
                          <h3 className="text-base sm:text-lg font-black tracking-tight">
                            Master Parking & Map Manager
                          </h3>
                        </div>
                        <p className="text-xs text-emerald-200/80 max-w-xl leading-relaxed">
                          Drag emerald pins to set food truck stalls with automatic bounding boxes. Drag the indigo pin to pinpoint dedicated staff parking.
                        </p>
                      </div>

                      <div className="flex flex-wrap items-center gap-2 shrink-0">
                        {/* Map Tile switcher */}
                        <div className="inline-flex bg-white/10 p-1 rounded-xl border border-white/20 text-2xs font-bold">
                          <button
                            type="button"
                            onClick={() => setMasterMapTile('satellite')}
                            className={`px-2.5 py-1 rounded-lg transition-all ${
                              masterMapTile === 'satellite' ? 'bg-emerald-500 text-slate-950 font-black' : 'text-white'
                            }`}
                          >
                            Satellite
                          </button>
                          <button
                            type="button"
                            onClick={() => setMasterMapTile('street')}
                            className={`px-2.5 py-1 rounded-lg transition-all ${
                              masterMapTile === 'street' ? 'bg-emerald-500 text-slate-950 font-black' : 'text-white'
                            }`}
                          >
                            Street
                          </button>
                        </div>

                        {/* Visible Dynamic Stall Management Buttons in Map Layout */}
                        {canModifyLocation && (
                          <div className="flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={handleAddStall}
                              className="px-3 py-1.5 bg-emerald-500 hover:bg-emerald-400 active:scale-95 text-slate-950 rounded-xl text-xs font-black flex items-center gap-1.5 shadow-xs transition-all"
                            >
                              <Plus className="h-3.5 w-3.5 stroke-[3]" />
                              <span>+ Add Parking Location</span>
                            </button>

                            {selectedStallIndex !== 'staff' && formValues.truckStalls.length > 1 && (
                              <button
                                type="button"
                                onClick={() => handleRemoveStall(selectedStallIndex as number)}
                                title="Delete the selected parking location from map and document"
                                className="px-2.5 py-1.5 bg-rose-500/20 hover:bg-rose-500 text-rose-200 hover:text-white border border-rose-400/40 rounded-xl text-xs font-bold flex items-center gap-1 transition-all active:scale-95"
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                                <span>Delete Stall #{(selectedStallIndex as number) + 1}</span>
                              </button>
                            )}
                          </div>
                        )}
                      </div>
                    </div>

                    {/* DUAL-PIN UNIFIED MAP (Interactive Leaflet Map) */}
                    <div className="relative rounded-3xl overflow-hidden border-2 border-emerald-500/40 h-[380px] sm:h-[460px] shadow-lg">
                      <MapContainer
                        center={masterMapCenter}
                        zoom={18}
                        scrollWheelZoom={true}
                        className="w-full h-full z-0"
                      >
                        <TileLayer
                          url={masterMapTile === 'satellite' ? LOCATION_DIRECTORY_CONFIG.mapTiles.satellite : LOCATION_DIRECTORY_CONFIG.mapTiles.street}
                          attribution="&copy; Esri & OpenStreetMap"
                        />
                        <MapViewSync center={masterMapCenter} zoom={18} />

                        {/* 1. Food Truck Stalls: Draggable pins + auto bounding squares */}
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
                            <React.Fragment key={`stall_map_${stall.spotNumber || idx}`}>
                              <Marker
                                position={[stall.latitude, stall.longitude]}
                                draggable={canModifyLocation}
                                icon={createStallMarkerIcon(stall.spotNumber, isSelected)}
                                eventHandlers={{
                                  click: () => setSelectedStallIndex(idx),
                                  dragend: (e) => {
                                    const marker = e.target;
                                    const position = marker.getLatLng();
                                    handleStallDrag(idx, position.lat, position.lng);
                                  }
                                }}
                              >
                                <Popup>
                                  <div className="p-1 text-xs">
                                    <span className="font-extrabold text-emerald-800 block">
                                      🚚 {stall.name || `Parking Location ${stall.spotNumber}`}
                                    </span>
                                    <span className="text-3xs text-slate-500">
                                      {stall.spotLengthFeet || 30}ft x {stall.spotWidthFeet || 12}ft stall
                                    </span>
                                  </div>
                                </Popup>
                              </Marker>

                              {/* Bounding Square / Rectangle around Food Truck Stall */}
                              <Rectangle
                                bounds={bounds}
                                pathOptions={{
                                  color: isSelected ? '#10b981' : '#059669',
                                  fillColor: '#10b981',
                                  fillOpacity: isSelected ? 0.35 : 0.2,
                                  weight: isSelected ? 3 : 2
                                }}
                              />
                            </React.Fragment>
                          );
                        })}

                        {/* 2. Staff Parking: Secondary draggable pin + square */}
                        <Marker
                          position={[formValues.staffParkingLat || 47.6108, formValues.staffParkingLng || -122.2008]}
                          draggable={canModifyLocation}
                          icon={createStaffMarkerIcon(selectedStallIndex === 'staff')}
                          eventHandlers={{
                            click: () => setSelectedStallIndex('staff'),
                            dragend: (e) => {
                              const marker = e.target;
                              const position = marker.getLatLng();
                              handleStaffDrag(position.lat, position.lng);
                            }
                          }}
                        >
                          <Popup>
                            <div className="p-1 text-xs">
                              <span className="font-extrabold text-indigo-800 block">
                                🅿️ Dedicated Staff Parking Area
                              </span>
                              <span className="text-3xs text-slate-500">
                                {formValues.staffParkingCount} Reserved Stalls
                              </span>
                            </div>
                          </Popup>
                        </Marker>

                        {/* Staff Parking Boundary Square */}
                        <Rectangle
                          bounds={computeSpotBounds(formValues.staffParkingLat, formValues.staffParkingLng, 40, 24, 'east-west')}
                          pathOptions={{
                            color: selectedStallIndex === 'staff' ? '#6366f1' : '#4f46e5',
                            fillColor: '#6366f1',
                            fillOpacity: selectedStallIndex === 'staff' ? 0.35 : 0.2,
                            weight: selectedStallIndex === 'staff' ? 3 : 2
                          }}
                        />
                      </MapContainer>

                      {/* Map legend overlay */}
                      <div className="absolute top-3 right-3 bg-slate-900/90 backdrop-blur-sm text-white px-3 py-1.5 rounded-xl text-3xs font-bold flex items-center gap-3 border border-white/10 z-1000">
                        <span className="flex items-center gap-1">
                          <span className="w-2.5 h-2.5 rounded-full bg-emerald-500 inline-block" /> Truck Stalls
                        </span>
                        <span className="flex items-center gap-1">
                          <span className="w-2.5 h-2.5 rounded-full bg-indigo-500 inline-block" /> Staff Zone
                        </span>
                      </div>
                    </div>

                    {/* INTEGRATED STALL DETAILS PANEL & WORKSPACE CARDS */}
                    <div className="space-y-4">
                      
                      {/* Sub-selector rail: Active Truck Stalls + Staff Parking Zone */}
                      <div className="flex items-center gap-2 overflow-x-auto pb-1">
                        {formValues.truckStalls.map((st, idx) => {
                          const isSel = selectedStallIndex === idx;
                          return (
                            <button
                              key={`pill_${st.spotNumber || idx}`}
                              type="button"
                              onClick={() => setSelectedStallIndex(idx)}
                              className={`min-h-[44px] px-3.5 py-2 rounded-2xl text-xs font-bold transition-all flex items-center gap-2 whitespace-nowrap shrink-0 border ${
                                isSel
                                  ? 'bg-emerald-600 text-white border-emerald-600 shadow-sm ring-2 ring-emerald-200'
                                  : 'bg-white hover:bg-slate-50 text-slate-700 border-slate-200'
                              }`}
                            >
                              <span className={`w-5 h-5 rounded-full flex items-center justify-center text-3xs font-black ${
                                isSel ? 'bg-white text-emerald-700' : 'bg-emerald-100 text-emerald-800'
                              }`}>
                                {st.spotNumber}
                              </span>
                              <span>{st.name || `Location ${st.spotNumber}`}</span>
                            </button>
                          );
                        })}

                        {/* Staff Parking Zone Selector Button */}
                        <button
                          type="button"
                          onClick={() => setSelectedStallIndex('staff')}
                          className={`min-h-[44px] px-3.5 py-2 rounded-2xl text-xs font-bold transition-all flex items-center gap-2 whitespace-nowrap shrink-0 border ${
                            selectedStallIndex === 'staff'
                              ? 'bg-indigo-600 text-white border-indigo-600 shadow-sm ring-2 ring-indigo-200'
                              : 'bg-indigo-50/70 hover:bg-indigo-100 text-indigo-900 border-indigo-200'
                          }`}
                        >
                          <span className={`w-5 h-5 rounded-full flex items-center justify-center text-3xs font-black ${
                            selectedStallIndex === 'staff' ? 'bg-white text-indigo-700' : 'bg-indigo-200 text-indigo-900'
                          }`}>
                            P
                          </span>
                          <span>Staff Parking Zone ({formValues.staffParkingCount} stalls)</span>
                        </button>
                      </div>

                      {/* SELECTED STALL DETAILS CARD (FOOD TRUCK STALL) */}
                      {selectedStallIndex !== 'staff' && formValues.truckStalls[selectedStallIndex as number] && (
                        <div className="p-5 sm:p-6 rounded-3xl bg-slate-50 border border-slate-200 space-y-5">
                          {(() => {
                            const stall = formValues.truckStalls[selectedStallIndex as number];
                            const idx = selectedStallIndex as number;

                            return (
                              <>
                                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-slate-200">
                                  <div className="flex items-center gap-2.5">
                                    <span className="w-8 h-8 rounded-xl bg-emerald-600 text-white font-black flex items-center justify-center text-xs">
                                      {stall.spotNumber}
                                    </span>
                                    <div>
                                      <h4 className="text-sm font-bold text-slate-900">
                                        Configuring: {stall.name || `Parking Location ${stall.spotNumber}`}
                                      </h4>
                                      <p className="text-2xs text-slate-500">
                                        Lat: {stall.latitude?.toFixed(5)}, Lng: {stall.longitude?.toFixed(5)} (Drag pin on map to relocate)
                                      </p>
                                    </div>
                                  </div>

                                  {canModifyLocation && formValues.truckStalls.length > 1 && (
                                    <button
                                      type="button"
                                      onClick={() => handleRemoveStall(idx)}
                                      className="text-xs font-bold text-rose-600 hover:text-rose-800 p-1.5 rounded-lg hover:bg-rose-50 flex items-center gap-1 self-start sm:self-auto"
                                    >
                                      <Trash2 className="h-3.5 w-3.5" />
                                      <span>Delete Stall #{stall.spotNumber}</span>
                                    </button>
                                  )}
                                </div>

                                {/* Stall Name & Dimensions */}
                                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                                  <div className="space-y-1">
                                    <label className="block text-2xs font-bold text-slate-700 uppercase">
                                      Custom Stall Display Name
                                    </label>
                                    <input
                                      type="text"
                                      disabled={!canModifyLocation}
                                      value={stall.name}
                                      onChange={(e) => {
                                        const val = e.target.value;
                                        setFormValues(v => {
                                          const st = [...v.truckStalls];
                                          st[idx] = { ...st[idx], name: val };
                                          return { ...v, truckStalls: st };
                                        });
                                      }}
                                      placeholder="e.g. Parking Location 1 (Plaza Curb)"
                                      className="w-full px-3 py-2 bg-white rounded-xl border border-slate-200 text-xs font-semibold min-h-[44px]"
                                    />
                                  </div>

                                  <div className="space-y-1">
                                    <label className="block text-2xs font-bold text-slate-700 uppercase">
                                      Stall Length (Feet)
                                    </label>
                                    <input
                                      type="number"
                                      min={15}
                                      max={50}
                                      disabled={!canModifyLocation}
                                      value={stall.spotLengthFeet || 30}
                                      onChange={(e) => {
                                        const val = parseInt(e.target.value) || 30;
                                        setFormValues(v => {
                                          const st = [...v.truckStalls];
                                          st[idx] = { ...st[idx], spotLengthFeet: val };
                                          return { ...v, truckStalls: st };
                                        });
                                      }}
                                      className="w-full px-3 py-2 bg-white rounded-xl border border-slate-200 text-xs font-semibold min-h-[44px]"
                                    />
                                  </div>

                                  <div className="space-y-1">
                                    <label className="block text-2xs font-bold text-slate-700 uppercase">
                                      Stall Width (Feet)
                                    </label>
                                    <input
                                      type="number"
                                      min={8}
                                      max={24}
                                      disabled={!canModifyLocation}
                                      value={stall.spotWidthFeet || 12}
                                      onChange={(e) => {
                                        const val = parseInt(e.target.value) || 12;
                                        setFormValues(v => {
                                          const st = [...v.truckStalls];
                                          st[idx] = { ...st[idx], spotWidthFeet: val };
                                          return { ...v, truckStalls: st };
                                        });
                                      }}
                                      className="w-full px-3 py-2 bg-white rounded-xl border border-slate-200 text-xs font-semibold min-h-[44px]"
                                    />
                                  </div>
                                </div>

                                {/* Specific Parking Instructions */}
                                <div className="space-y-1">
                                  <label className="block text-2xs font-bold text-slate-700 uppercase">
                                    Specific Stall Directions & Pull-in Instructions
                                  </label>
                                  <textarea
                                    rows={2}
                                    disabled={!canModifyLocation}
                                    value={stall.parkingInstructions || ''}
                                    onChange={(e) => {
                                      const val = e.target.value;
                                      setFormValues(v => {
                                        const st = [...v.truckStalls];
                                        st[idx] = { ...st[idx], parkingInstructions: val };
                                        return { ...v, truckStalls: st };
                                      });
                                    }}
                                    placeholder="e.g. Back in from the North alley. Avoid blocking the pedestrian ramp."
                                    className="w-full p-3 bg-white text-xs sm:text-sm rounded-xl border border-slate-200"
                                  />
                                </div>

                                {/* Photo / Visual Diagram Uploader */}
                                <div className="p-4 rounded-2xl bg-white border border-slate-200 space-y-3">
                                  <div className="flex items-center justify-between">
                                    <div className="flex items-center gap-2">
                                      <Camera className="h-4 w-4 text-emerald-600" />
                                      <span className="text-xs font-bold text-slate-900">
                                        Custom Photo Diagram / Ground Instructions
                                      </span>
                                    </div>
                                    {stall.photoUrl && (
                                      <button
                                        type="button"
                                        onClick={() => {
                                          setFormValues(v => {
                                            const st = [...v.truckStalls];
                                            st[idx] = { ...st[idx], photoUrl: '' };
                                            return { ...v, truckStalls: st };
                                          });
                                        }}
                                        className="text-3xs font-bold text-rose-600 hover:underline"
                                      >
                                        Remove Photo
                                      </button>
                                    )}
                                  </div>

                                  {stall.photoUrl ? (
                                    <div className="flex items-center gap-3">
                                      <img
                                        src={stall.photoUrl}
                                        alt="Stall Diagram"
                                        className="w-20 h-20 object-cover rounded-xl border border-slate-200"
                                      />
                                      <div className="space-y-1">
                                        <span className="text-2xs font-bold text-emerald-700 flex items-center gap-1">
                                          <CheckCircle2 className="h-3.5 w-3.5" /> Photo Attached
                                        </span>
                                        <p className="text-3xs text-slate-500 max-w-sm truncate font-mono">
                                          {stall.photoUrl}
                                        </p>
                                      </div>
                                    </div>
                                  ) : (
                                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-3 bg-slate-50 rounded-xl border border-dashed border-slate-300">
                                      <div className="flex items-center gap-2.5 text-xs text-slate-600">
                                        <UploadCloud className="h-5 w-5 text-slate-400" />
                                        <span>Attach ground picture or aerial diagram for this stall.</span>
                                      </div>
                                      <label className="min-h-[40px] px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-xs font-bold cursor-pointer transition-all flex items-center justify-center gap-1.5 shadow-2xs self-start sm:self-auto">
                                        <span>{isUploadingPhoto ? 'Uploading...' : 'Upload Image'}</span>
                                        <input
                                          type="file"
                                          accept="image/*"
                                          className="hidden"
                                          disabled={isUploadingPhoto || !canModifyLocation}
                                          onChange={(e) => {
                                            const f = e.target.files?.[0];
                                            if (f) handlePhotoUpload(f);
                                          }}
                                        />
                                      </label>
                                    </div>
                                  )}
                                </div>
                              </>
                            );
                          })()}
                        </div>
                      )}

                      {/* SELECTED STALL DETAILS CARD (STAFF PARKING ZONE) */}
                      {selectedStallIndex === 'staff' && (
                        <div className="p-5 sm:p-6 rounded-3xl bg-indigo-50/70 border border-indigo-200 space-y-5">
                          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-indigo-200">
                            <div className="flex items-center gap-2.5">
                              <span className="w-8 h-8 rounded-xl bg-indigo-600 text-white font-black flex items-center justify-center text-xs">
                                P
                              </span>
                              <div>
                                <h4 className="text-sm font-bold text-indigo-950">
                                  {cmsText.staffParkingInstructions}
                                </h4>
                                <div className="flex flex-wrap items-center gap-2 mt-0.5">
                                  <p className="text-2xs text-indigo-800">
                                    Lat: {formValues.staffParkingLat?.toFixed(5)}, Lng: {formValues.staffParkingLng?.toFixed(5)} (Drag indigo pin on map to relocate)
                                  </p>
                                  {/* Safe external navigation action strictly populated with staffParkingLat & staffParkingLng */}
                                  <a
                                    href={`https://www.google.com/maps/search/?api=1&query=${formValues.staffParkingLat},${formValues.staffParkingLng}`}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-3xs font-extrabold shadow-2xs transition-all hover:scale-[1.02] cursor-pointer"
                                    title="Open staff parking GPS coordinates in Google Maps"
                                  >
                                    <Compass className="h-3 w-3" />
                                    <span>Send Staff Parking Link to Phone</span>
                                    <ExternalLink className="h-2.5 w-2.5 opacity-80" />
                                  </a>
                                </div>
                              </div>
                            </div>
                            <span className="text-2xs font-bold px-2.5 py-1 rounded-lg bg-indigo-100 text-indigo-800 self-start sm:self-auto">
                              Off-Site / Garage Area
                            </span>
                          </div>

                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                            <div className="space-y-1">
                              <label className="block text-2xs font-bold text-indigo-900 uppercase">
                                {LOCATION_CMS_CONTENT.labels.staffParkingCount}
                              </label>
                              <input
                                type="number"
                                min={0}
                                max={50}
                                disabled={!canModifyLocation}
                                value={formValues.staffParkingCount}
                                onChange={(e) => setFormValues(v => ({ ...v, staffParkingCount: Math.max(0, parseInt(e.target.value) || 0) }))}
                                className="w-full px-3 py-2 bg-white rounded-xl border border-indigo-200 text-xs font-semibold min-h-[44px]"
                              />
                            </div>

                            <div className="space-y-1">
                              <label className="block text-2xs font-bold text-indigo-900 uppercase">
                                Staff On-Site Contact Override (Optional)
                              </label>
                              <input
                                type="text"
                                disabled={!canModifyLocation}
                                value={formValues.staffContactOverrideName}
                                onChange={(e) => setFormValues(v => ({ ...v, staffContactOverrideName: e.target.value }))}
                                placeholder="e.g. Garage Valet / Facilities Desk"
                                className="w-full px-3 py-2 bg-white rounded-xl border border-indigo-200 text-xs font-semibold min-h-[44px]"
                              />
                            </div>
                          </div>

                          <div className="space-y-1">
                            <label className="block text-2xs font-bold text-indigo-900 uppercase">
                              Staff Parking Instructions & Badge Requirements
                            </label>
                            <textarea
                              rows={2}
                              disabled={!canModifyLocation}
                              value={formValues.staffParkingInstructions}
                              onChange={(e) => setFormValues(v => ({ ...v, staffParkingInstructions: e.target.value }))}
                              placeholder="e.g. Enter through 108th Ave garage ramp. Take ticket and validate at security desk for free exit."
                              className="w-full p-3 bg-white text-xs sm:text-sm rounded-xl border border-indigo-200"
                            />
                          </div>

                          {/* Staff photo uploader */}
                          <div className="p-4 rounded-2xl bg-white border border-indigo-200 space-y-3">
                            <div className="flex items-center justify-between">
                              <div className="flex items-center gap-2">
                                <Camera className="h-4 w-4 text-indigo-600" />
                                <span className="text-xs font-bold text-slate-900">
                                  Staff Garage Entrance Photo / Parking Diagram
                                </span>
                              </div>
                              {formValues.staffParkingPhotoUrl && (
                                <button
                                  type="button"
                                  onClick={() => setFormValues(v => ({ ...v, staffParkingPhotoUrl: '' }))}
                                  className="text-3xs font-bold text-rose-600 hover:underline"
                                >
                                  Remove Photo
                                </button>
                              )}
                            </div>

                            {formValues.staffParkingPhotoUrl ? (
                              <div className="flex items-center gap-3">
                                <img
                                  src={formValues.staffParkingPhotoUrl}
                                  alt="Staff Garage Diagram"
                                  className="w-20 h-20 object-cover rounded-xl border border-slate-200"
                                />
                                <div className="space-y-1">
                                  <span className="text-2xs font-bold text-indigo-700 flex items-center gap-1">
                                    <CheckCircle2 className="h-3.5 w-3.5" /> Staff Entrance Photo Attached
                                  </span>
                                  <p className="text-3xs text-slate-500 max-w-sm truncate font-mono">
                                    {formValues.staffParkingPhotoUrl}
                                  </p>
                                </div>
                              </div>
                            ) : (
                              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-3 bg-indigo-50/50 rounded-xl border border-dashed border-indigo-300">
                                <div className="flex items-center gap-2.5 text-xs text-indigo-900">
                                  <UploadCloud className="h-5 w-5 text-indigo-500" />
                                  <span>Attach photo of garage gate, badge scanner, or ramp sign.</span>
                                </div>
                                <label className="min-h-[40px] px-4 py-2 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl text-xs font-bold cursor-pointer transition-all flex items-center justify-center gap-1.5 shadow-2xs self-start sm:self-auto">
                                  <span>{isUploadingPhoto ? 'Uploading...' : 'Upload Image'}</span>
                                  <input
                                    type="file"
                                    accept="image/*"
                                    className="hidden"
                                    disabled={isUploadingPhoto || !canModifyLocation}
                                    onChange={(e) => {
                                      const f = e.target.files?.[0];
                                      if (f) handlePhotoUpload(f);
                                    }}
                                  />
                                </label>
                              </div>
                            )}
                          </div>
                        </div>
                      )}

                    </div>

                    {/* Shore Power Hookup Checkboxes */}
                    <div className="p-4 sm:p-5 rounded-2xl bg-amber-50/40 border border-amber-200/60 space-y-3">
                      <div className="flex items-center gap-2">
                        <Zap className="h-5 w-5 text-amber-600" />
                        <div>
                          <h3 className="text-xs sm:text-sm font-bold text-slate-900">
                            Shore Power & Electrical Connections
                          </h3>
                          <p className="text-2xs text-slate-500">
                            Configure outlets to prevent generator noise complaints.
                          </p>
                        </div>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
                        <label className={`flex items-center gap-3 p-3.5 rounded-xl border cursor-pointer min-h-[50px] ${
                          formValues.has50AmpPower ? 'bg-amber-100/60 border-amber-300' : 'bg-white border-slate-200'
                        }`}>
                          <input
                            type="checkbox"
                            disabled={!canModifyLocation}
                            checked={formValues.has50AmpPower}
                            onChange={(e) => setFormValues(v => ({ ...v, has50AmpPower: e.target.checked }))}
                            className="h-4 w-4 text-amber-600"
                          />
                          <div className="text-xs">
                            <span className="font-bold text-slate-900 block">50 Amp Heavy Shore Power</span>
                            <span className="text-2xs text-slate-500">NEMA 14-50R industrial circuit</span>
                          </div>
                        </label>

                        <label className={`flex items-center gap-3 p-3.5 rounded-xl border cursor-pointer min-h-[50px] ${
                          formValues.has30AmpPower ? 'bg-amber-100/60 border-amber-300' : 'bg-white border-slate-200'
                        }`}>
                          <input
                            type="checkbox"
                            disabled={!canModifyLocation}
                            checked={formValues.has30AmpPower}
                            onChange={(e) => setFormValues(v => ({ ...v, has30AmpPower: e.target.checked }))}
                            className="h-4 w-4 text-amber-600"
                          />
                          <div className="text-xs">
                            <span className="font-bold text-slate-900 block">30 Amp Standard Shore Power</span>
                            <span className="text-2xs text-slate-500">TT-30 or standard 120V/240V circuit</span>
                          </div>
                        </label>
                      </div>
                    </div>

                  </div>
                )}

                {/* ------------------------------------------------------- */}
                {/* TAB 4: MULTI-CONTACT DIRECTORY                          */}
                {/* ------------------------------------------------------- */}
                {activeTab === 'contacts' && (
                  <div className="space-y-5 animate-in fade-in duration-200">
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                      <div>
                        <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
                          <Users className="h-4 w-4 text-indigo-600" />
                          <span>On-Site Property Contacts Directory</span>
                        </h3>
                        <p className="text-xs text-slate-500">
                          Property managers, security contacts, and facilities escorts.
                        </p>
                      </div>

                      {canModifyLocation && (
                        <button
                          type="button"
                          onClick={() => {
                            setFormValues(v => ({
                              ...v,
                              siteContacts: [
                                ...v.siteContacts,
                                {
                                  id: `contact_${Date.now()}`,
                                  name: '',
                                  role: LOCATION_DIRECTORY_CONFIG.contactRoles[0],
                                  phone: ''
                                }
                              ]
                            }));
                          }}
                          className="min-h-[42px] px-3.5 py-2 bg-indigo-50 hover:bg-indigo-100 text-indigo-700 rounded-xl text-xs font-bold transition-all border border-indigo-200 flex items-center justify-center gap-1.5 self-start sm:self-auto"
                        >
                          <Plus className="h-4 w-4 stroke-[2.5]" />
                          <span>Add Contact</span>
                        </button>
                      )}
                    </div>

                    <div className="space-y-3">
                      {formValues.siteContacts.map((contact, index) => (
                        <div key={contact.id || index} className="p-4 sm:p-5 rounded-2xl bg-slate-50 border border-slate-200 space-y-3">
                          <div className="flex items-center justify-between">
                            <span className="text-2xs font-bold uppercase tracking-wider text-slate-500 bg-white px-2.5 py-1 rounded-lg border border-slate-200">
                              {index === 0 ? 'Primary Contact' : `Contact #${index + 1}`}
                            </span>

                            {canModifyLocation && formValues.siteContacts.length > 1 && (
                              <button
                                type="button"
                                onClick={() => {
                                  setFormValues(v => ({
                                    ...v,
                                    siteContacts: v.siteContacts.filter(c => c.id !== contact.id)
                                  }));
                                }}
                                className="p-1.5 text-rose-500 hover:bg-rose-50 rounded-lg"
                              >
                                <Trash2 className="h-4 w-4" />
                              </button>
                            )}
                          </div>

                          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                            <div className="space-y-1">
                              <label className="block text-2xs font-bold text-slate-700 uppercase">Contact Name</label>
                              <input
                                type="text"
                                disabled={!canModifyLocation}
                                value={contact.name}
                                onChange={(e) => {
                                  const val = e.target.value;
                                  setFormValues(v => ({
                                    ...v,
                                    siteContacts: v.siteContacts.map(c => c.id === contact.id ? { ...c, name: val } : c)
                                  }));
                                }}
                                placeholder="e.g. Mike Henderson"
                                className="w-full px-3 py-2 bg-white text-xs rounded-xl border border-slate-200 min-h-[44px]"
                              />
                            </div>

                            <div className="space-y-1">
                              <label className="block text-2xs font-bold text-slate-700 uppercase">Role / Responsibility</label>
                              <input
                                type="text"
                                disabled={!canModifyLocation}
                                value={contact.role}
                                onChange={(e) => {
                                  const val = e.target.value;
                                  setFormValues(v => ({
                                    ...v,
                                    siteContacts: v.siteContacts.map(c => c.id === contact.id ? { ...c, role: val } : c)
                                  }));
                                }}
                                placeholder="e.g. On-site Manager"
                                className="w-full px-3 py-2 bg-white text-xs rounded-xl border border-slate-200 min-h-[44px]"
                              />
                            </div>

                            <div className="space-y-1">
                              <label className="block text-2xs font-bold text-slate-700 uppercase">Phone Number</label>
                              <input
                                type="tel"
                                disabled={!canModifyLocation}
                                value={contact.phone}
                                onChange={(e) => {
                                  const val = e.target.value;
                                  setFormValues(v => ({
                                    ...v,
                                    siteContacts: v.siteContacts.map(c => c.id === contact.id ? { ...c, phone: val } : c)
                                  }));
                                }}
                                placeholder="e.g. (425) 555-0192"
                                className="w-full px-3 py-2 bg-white text-xs rounded-xl border border-slate-200 min-h-[44px]"
                              />
                            </div>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {/* ------------------------------------------------------- */}
                {/* TAB 5: SPONSORED PERKS & COUPON PORTAL                  */}
                {/* ------------------------------------------------------- */}
                {activeTab === 'perks' && (
                  <div className="space-y-6 animate-in fade-in duration-200">
                    
                    {/* Header Ribbon */}
                    <div className="p-4 sm:p-5 rounded-2xl bg-gradient-to-r from-emerald-900 via-teal-900 to-slate-900 text-white flex flex-col sm:flex-row sm:items-center justify-between gap-4 shadow-sm">
                      <div className="space-y-1">
                        <div className="flex items-center gap-2">
                          <span className="px-2 py-0.5 bg-emerald-400 text-slate-950 text-3xs font-black uppercase rounded-md">
                            Promotional Portal
                          </span>
                          <h3 className="text-base sm:text-lg font-black tracking-tight">
                            {cmsText.perksTab}
                          </h3>
                        </div>
                        <p className="text-xs text-emerald-200/80 max-w-xl leading-relaxed">
                          {LOCATION_CMS_CONTENT.descriptions.perksSection}
                        </p>
                      </div>

                      {canModifyLocation && (
                        <button
                          type="button"
                          onClick={() => {
                            const newPerk: SponsoredPerk = {
                              id: `perk_${Date.now()}`,
                              campaignName: 'Tech Campus Lunch Discount',
                              discountType: 'percentage',
                              discountValue: 10,
                              redemptionTerms: 'Show verified building badge or FOB at payment register.',
                              isActive: true,
                              createdAt: new Date().toISOString()
                            };
                            setFormValues(v => ({
                              ...v,
                              sponsoredPerks: [...v.sponsoredPerks, newPerk]
                            }));
                          }}
                          className="px-3.5 py-2 bg-emerald-400 hover:bg-emerald-300 active:scale-95 text-slate-950 rounded-xl text-xs font-black flex items-center gap-1.5 shadow-xs transition-all shrink-0 self-start sm:self-auto"
                        >
                          <Plus className="h-4 w-4 stroke-[3]" />
                          <span>+ Add Perk Campaign</span>
                        </button>
                      )}
                    </div>

                    {/* Campaign Cards List */}
                    <div className="space-y-4">
                      {formValues.sponsoredPerks.length === 0 ? (
                        <div className="p-8 rounded-3xl bg-slate-50 border-2 border-dashed border-slate-200 text-center space-y-3">
                          <Tag className="h-8 w-8 text-slate-400 mx-auto" />
                          <h4 className="text-sm font-bold text-slate-700">No Promotional Campaigns Defined</h4>
                          <p className="text-xs text-slate-500 max-w-sm mx-auto">
                            Add custom discounts, badge perks, or tenant specials to boost lunch traffic for visiting trucks.
                          </p>
                          {canModifyLocation && (
                            <button
                              type="button"
                              onClick={() => {
                                const newPerk: SponsoredPerk = {
                                  id: `perk_${Date.now()}`,
                                  campaignName: 'Tech Campus Lunch Discount',
                                  discountType: 'percentage',
                                  discountValue: 10,
                                  redemptionTerms: 'Show verified building employee badge at register.',
                                  isActive: true,
                                  createdAt: new Date().toISOString()
                                };
                                setFormValues(v => ({ ...v, sponsoredPerks: [newPerk] }));
                              }}
                              className="px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-xs font-bold transition-all shadow-xs"
                            >
                              Create Initial Campaign
                            </button>
                          )}
                        </div>
                      ) : (
                        formValues.sponsoredPerks.map((perk, pIdx) => (
                          <div 
                            key={perk.id || `perk_${pIdx}`} 
                            className={`p-5 sm:p-6 rounded-3xl border transition-all space-y-4 ${
                              perk.isActive 
                                ? 'bg-emerald-50/40 border-emerald-200 shadow-2xs' 
                                : 'bg-slate-50 border-slate-200 opacity-75'
                            }`}
                          >
                            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-emerald-100">
                              <div className="flex items-center gap-2.5">
                                <span className="w-7 h-7 rounded-xl bg-emerald-600 text-white font-black flex items-center justify-center text-xs">
                                  #{pIdx + 1}
                                </span>
                                <div>
                                  <h4 className="text-sm font-bold text-slate-900">
                                    {perk.campaignName || 'Untitled Promotional Campaign'}
                                  </h4>
                                  <span className={`text-3xs font-black uppercase px-2 py-0.5 rounded-md ${
                                    perk.isActive ? 'bg-emerald-100 text-emerald-800' : 'bg-slate-200 text-slate-600'
                                  }`}>
                                    {perk.isActive ? 'Active Promotion' : 'Paused / Inactive'}
                                  </span>
                                </div>
                              </div>

                              <div className="flex items-center gap-2 self-end sm:self-auto">
                                {/* Toggle Active/Paused */}
                                {canModifyLocation && (
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setFormValues(v => ({
                                        ...v,
                                        sponsoredPerks: v.sponsoredPerks.map((p, i) => 
                                          i === pIdx ? { ...p, isActive: !p.isActive } : p
                                        )
                                      }));
                                    }}
                                    className={`px-3 py-1.5 rounded-xl text-2xs font-bold transition-all ${
                                      perk.isActive 
                                        ? 'bg-emerald-100 hover:bg-emerald-200 text-emerald-800' 
                                        : 'bg-slate-200 hover:bg-slate-300 text-slate-700'
                                    }`}
                                  >
                                    {perk.isActive ? 'Active' : 'Paused'}
                                  </button>
                                )}

                                {/* Delete Campaign Button */}
                                {canModifyLocation && (
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setFormValues(v => ({
                                        ...v,
                                        sponsoredPerks: v.sponsoredPerks.filter((_, i) => i !== pIdx)
                                      }));
                                    }}
                                    className="p-1.5 text-rose-500 hover:text-rose-700 hover:bg-rose-50 rounded-xl transition-all"
                                    title="Delete campaign"
                                  >
                                    <Trash2 className="h-4 w-4" />
                                  </button>
                                )}
                              </div>
                            </div>

                            {/* Structured Campaign Input Fields */}
                            <div className="grid grid-cols-1 sm:grid-cols-12 gap-4">
                              {/* Campaign Name */}
                              <div className="sm:col-span-6 space-y-1">
                                <label className="block text-2xs font-bold text-slate-700 uppercase">
                                  Campaign Name <span className="text-rose-500">*</span>
                                </label>
                                <input
                                  type="text"
                                  disabled={!canModifyLocation}
                                  value={perk.campaignName}
                                  onChange={(e) => {
                                    const val = e.target.value;
                                    setFormValues(v => ({
                                      ...v,
                                      sponsoredPerks: v.sponsoredPerks.map((p, i) => i === pIdx ? { ...p, campaignName: val } : p)
                                    }));
                                  }}
                                  placeholder="e.g. Tech Campus Lunch Discount"
                                  className="w-full px-3.5 py-2.5 bg-white text-xs sm:text-sm font-semibold rounded-xl border border-emerald-200 min-h-[44px]"
                                />
                              </div>

                              {/* Discount Type */}
                              <div className="sm:col-span-3 space-y-1">
                                <label className="block text-2xs font-bold text-slate-700 uppercase">
                                  Discount Type
                                </label>
                                <select
                                  disabled={!canModifyLocation}
                                  value={perk.discountType}
                                  onChange={(e) => {
                                    const val = e.target.value as 'percentage' | 'flat' | 'perk';
                                    setFormValues(v => ({
                                      ...v,
                                      sponsoredPerks: v.sponsoredPerks.map((p, i) => i === pIdx ? { ...p, discountType: val } : p)
                                    }));
                                  }}
                                  className="w-full px-3 py-2.5 bg-white text-xs font-semibold rounded-xl border border-emerald-200 min-h-[44px]"
                                >
                                  <option value="percentage">Percentage Off (%)</option>
                                  <option value="flat">Flat Dollar Off ($)</option>
                                  <option value="perk">Custom Perk (Free Item/BOGO)</option>
                                </select>
                              </div>

                              {/* Value / Amount */}
                              <div className="sm:col-span-3 space-y-1">
                                <label className="block text-2xs font-bold text-slate-700 uppercase">
                                  {perk.discountType === 'percentage' ? 'Percentage Value' : perk.discountType === 'flat' ? 'Dollar Amount' : 'Perk Value'}
                                </label>
                                <div className="relative">
                                  <input
                                    type="number"
                                    min={0}
                                    max={perk.discountType === 'percentage' ? 100 : 500}
                                    step={perk.discountType === 'percentage' ? 1 : 0.5}
                                    disabled={!canModifyLocation || perk.discountType === 'perk'}
                                    value={perk.discountValue ?? 10}
                                    onChange={(e) => {
                                      const val = parseFloat(e.target.value) || 0;
                                      setFormValues(v => ({
                                        ...v,
                                        sponsoredPerks: v.sponsoredPerks.map((p, i) => i === pIdx ? { ...p, discountValue: val } : p)
                                      }));
                                    }}
                                    placeholder={perk.discountType === 'perk' ? 'N/A' : '10'}
                                    className="w-full px-3.5 py-2.5 bg-white text-xs sm:text-sm font-bold text-slate-900 rounded-xl border border-emerald-200 min-h-[44px] disabled:bg-slate-100"
                                  />
                                  <span className="absolute right-3 top-1/2 -translate-y-1/2 text-xs font-bold text-emerald-700">
                                    {perk.discountType === 'percentage' ? '%' : perk.discountType === 'flat' ? 'USD' : 'GIFT'}
                                  </span>
                                </div>
                              </div>
                            </div>

                            {/* Special Redemption Terms */}
                            <div className="space-y-1">
                              <label className="block text-2xs font-bold text-slate-700 uppercase">
                                Special Redemption Terms & Badge Requirements
                              </label>
                              <textarea
                                rows={2}
                                disabled={!canModifyLocation}
                                value={perk.redemptionTerms}
                                onChange={(e) => {
                                  const val = e.target.value;
                                  setFormValues(v => ({
                                    ...v,
                                    sponsoredPerks: v.sponsoredPerks.map((p, i) => i === pIdx ? { ...p, redemptionTerms: val } : p)
                                  }));
                                }}
                                placeholder="e.g. Show verified Microsoft/Amazon corporate employee badge at register before ordering."
                                className="w-full p-3 bg-white text-xs rounded-xl border border-emerald-200"
                              />
                            </div>

                            {/* Live Customer Preview Pill */}
                            <div className="p-3 rounded-2xl bg-white border border-emerald-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs shadow-2xs">
                              <div className="flex items-center gap-2.5">
                                <div className="px-2.5 py-1 rounded-lg bg-emerald-600 text-white font-black text-2xs tracking-wider uppercase flex items-center gap-1">
                                  <Tag className="h-3 w-3" />
                                  <span>
                                    {perk.discountType === 'percentage' 
                                      ? `${perk.discountValue}% OFF` 
                                      : perk.discountType === 'flat' 
                                      ? `$${perk.discountValue} OFF` 
                                      : 'PERK'}
                                  </span>
                                </div>
                                <div className="space-y-0.5">
                                  <div className="font-bold text-slate-900">{perk.campaignName || 'Campaign'}</div>
                                  <div className="text-3xs text-slate-500 line-clamp-1">{perk.redemptionTerms || 'No terms specified'}</div>
                                </div>
                              </div>
                              <span className="text-3xs font-bold text-emerald-800 bg-emerald-50 px-2 py-1 rounded-lg self-start sm:self-auto">
                                Public Customer Badge
                              </span>
                            </div>
                          </div>
                        ))
                      )}
                    </div>

                    {/* Site Compliance & Health Permits */}
                    <div className="p-4 sm:p-5 rounded-2xl bg-slate-50 border border-slate-200 space-y-2">
                      <div className="flex items-center gap-2">
                        <FileText className="h-4 w-4 text-slate-700" />
                        <label className="text-xs font-bold text-slate-800">
                          Site Compliance, Health Permits & Code Clearances
                        </label>
                      </div>
                      <textarea
                        rows={2}
                        disabled={!canModifyLocation}
                        value={formValues.complianceNotes}
                        onChange={(e) => setFormValues(v => ({ ...v, complianceNotes: e.target.value }))}
                        placeholder="e.g. Valid King County Health Permit and Bellevue Fire Clearance required."
                        className="w-full p-3.5 bg-white rounded-2xl border border-slate-200 text-xs sm:text-sm disabled:opacity-60"
                      />
                    </div>
                  </div>
                )}

                {/* ------------------------------------------------------- */}
                {/* CONSOLIDATED ACTION FOOTER (TWO-STEP VERIFICATION)      */}
                {/* ------------------------------------------------------- */}
                <div className="pt-6 border-t border-slate-100 flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3">
                  <div className="text-xs text-slate-500">
                    {!canModifyLocation ? (
                      <span className="font-bold text-amber-700 flex items-center gap-1.5">
                        <Lock className="h-4 w-4 text-amber-600" />
                        View only. You are not authorized to save changes to this location.
                      </span>
                    ) : saveStep === 'confirm' ? (
                      <span className="font-bold text-amber-700 animate-pulse flex items-center gap-1.5">
                        <AlertCircle className="h-4 w-4 text-amber-600" />
                        Confirm save: writes stalls, staff parking coords & amenities into Cloud Firestore.
                      </span>
                    ) : saveStep === 'saved' ? (
                      <span className="font-bold text-emerald-700 flex items-center gap-1.5">
                        <CheckCircle2 className="h-4 w-4 text-emerald-600" />
                        Consolidated master parking and property configuration saved!
                      </span>
                    ) : (
                      <span>All stall pins, staff boundaries, and amenities save atomically.</span>
                    )}
                  </div>

                  <div className="flex items-center gap-2.5">
                    {saveStep === 'confirm' && (
                      <button
                        type="button"
                        onClick={() => {
                          if (confirmTimer) clearTimeout(confirmTimer);
                          setSaveStep('idle');
                        }}
                        className="min-h-[48px] px-4 py-2.5 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-2xl text-xs font-bold transition-all"
                      >
                        Cancel
                      </button>
                    )}

                    <button
                      type="button"
                      onClick={handleSaveButtonClick}
                      disabled={isSaving || !canModifyLocation}
                      className={`min-h-[48px] px-6 py-2.5 rounded-2xl text-xs sm:text-sm font-black transition-all flex items-center justify-center gap-2 shadow-sm ${
                        !canModifyLocation
                          ? 'bg-slate-200 text-slate-400 cursor-not-allowed'
                          : isSaving
                          ? 'bg-slate-300 text-slate-600 cursor-not-allowed'
                          : saveStep === 'confirm'
                          ? 'bg-amber-600 hover:bg-amber-700 text-white ring-4 ring-amber-200 active:scale-95'
                          : saveStep === 'saved'
                          ? 'bg-emerald-600 text-white'
                          : 'bg-indigo-600 hover:bg-indigo-700 active:scale-95 text-white'
                      }`}
                    >
                      {isSaving ? (
                        <>
                          <RefreshCw className="h-4 w-4 animate-spin text-white" />
                          <span>Writing to Cloud...</span>
                        </>
                      ) : saveStep === 'confirm' ? (
                        <>
                          <CheckSquare className="h-4 w-4 stroke-[2.5]" />
                          <span>Confirm Save Changes</span>
                        </>
                      ) : saveStep === 'saved' ? (
                        <>
                          <Check className="h-4 w-4 stroke-[3]" />
                          <span>Saved to Cloud!</span>
                        </>
                      ) : (
                        <>
                          <Save className="h-4 w-4" />
                          <span>Save Changes</span>
                        </>
                      )}
                    </button>
                  </div>
                </div>

              </div>
            </div>
          </div>
        </section>
      </div>
    )}

    </div>
  );
}

export default LocationDirectorySettings;
