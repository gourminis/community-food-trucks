import React, { useEffect, useRef, useState, useMemo } from 'react';
import { Link } from 'react-router-dom';
import { MapContainer, TileLayer, Marker, Popup, Polygon, useMap } from 'react-leaflet';
import L from 'leaflet';

// Safely patch Leaflet's DomUtil.getPosition to prevent "_leaflet_pos" undefined errors during zoom transitions/unmounts
if (L && L.DomUtil) {
  const originalGetPosition = L.DomUtil.getPosition;
  L.DomUtil.getPosition = function (el: any) {
    if (!el) {
      return new L.Point(0, 0);
    }
    try {
      return originalGetPosition ? originalGetPosition.call(L.DomUtil, el) : (el._leaflet_pos || new L.Point(0, 0));
    } catch (_) {
      return el._leaflet_pos || new L.Point(0, 0);
    }
  };
}
import { MarkerClusterer } from '@googlemaps/markerclusterer';
import { Location, Schedule, Truck } from '../types';
import { 
  MapPin, Clock, Truck as TruckIcon, Navigation, ExternalLink, 
  RefreshCw, Info, CheckCircle2, Sparkles, Filter, Compass,
  ArrowLeft, ChevronRight, Tag, Star, Eye, EyeOff
} from 'lucide-react';
import { getTruckCoverImage, getTruckLogoImage } from '../utils/defaultImages';
import { visitorTrackingService } from '../services/visitorTrackingService';

declare var google: any;

export interface FoodTruckMapProps {
  schedules: Schedule[];
  locations: Record<string, Location>;
  trucks: Record<string, Truck>;
  selectedScheduleId?: string | null;
  onSelectSchedule?: (scheduleId: string) => void;
  onSelectShift?: (schedule: Schedule, truck: Truck | null, location: Location | null) => void;
  onSelectLocation?: (location: Location) => void;
  height?: string;
  targetCenter?: { lat: number; lng: number; label?: string; showPin?: boolean } | null;
  selectedCity?: string | null;
  selectionNonce?: number;
}

// Known geographic perimeter polygon definitions for city boundary outlines
export const KNOWN_CITY_BOUNDARIES: Record<string, [number, number][]> = {
  Bellevue: [
    [47.648, -122.215],
    [47.652, -122.140],
    [47.625, -122.115],
    [47.565, -122.128],
    [47.542, -122.185],
    [47.580, -122.210],
    [47.625, -122.220],
  ],
  Seattle: [
    [47.735, -122.370],
    [47.735, -122.285],
    [47.650, -122.270],
    [47.510, -122.250],
    [47.490, -122.330],
    [47.540, -122.400],
    [47.670, -122.420],
  ],
  Redmond: [
    [47.715, -122.165],
    [47.715, -122.075],
    [47.655, -122.075],
    [47.632, -122.145],
    [47.670, -122.165],
  ],
  Kirkland: [
    [47.732, -122.220],
    [47.732, -122.158],
    [47.662, -122.158],
    [47.662, -122.212],
    [47.702, -122.225],
  ],
  Renton: [
    [47.535, -122.242],
    [47.535, -122.148],
    [47.442, -122.148],
    [47.442, -122.228],
    [47.485, -122.252],
  ],
  Tacoma: [
    [47.312, -122.542],
    [47.312, -122.398],
    [47.188, -122.398],
    [47.188, -122.518],
    [47.282, -122.552],
  ],
  Bothell: [
    [47.795, -122.242],
    [47.795, -122.178],
    [47.728, -122.178],
    [47.728, -122.242],
  ],
  Lynnwood: [
    [47.852, -122.332],
    [47.852, -122.268],
    [47.798, -122.268],
    [47.798, -122.332],
  ],
  Issaquah: [
    [47.562, -122.082],
    [47.562, -122.002],
    [47.498, -122.002],
    [47.498, -122.082],
  ],
};

export function getCityBoundaryPolygon(
  cityName?: string | null,
  locations?: Location[],
  targetCenter?: { lat: number; lng: number } | null
): [number, number][] | null {
  if (!cityName || cityName === 'ALL') return null;

  const matchKey = Object.keys(KNOWN_CITY_BOUNDARIES).find(
    k => k.toLowerCase() === cityName.trim().toLowerCase()
  );
  if (matchKey && KNOWN_CITY_BOUNDARIES[matchKey]) {
    return KNOWN_CITY_BOUNDARIES[matchKey];
  }

  const validLocs = (locations || []).filter(
    l => typeof l.latitude === 'number' && typeof l.longitude === 'number' && l.latitude !== 0
  );

  if (validLocs.length > 0) {
    let minLat = Math.min(...validLocs.map(l => l.latitude!));
    let maxLat = Math.max(...validLocs.map(l => l.latitude!));
    let minLng = Math.min(...validLocs.map(l => l.longitude!));
    let maxLng = Math.max(...validLocs.map(l => l.longitude!));

    const padLat = Math.max((maxLat - minLat) * 0.35, 0.015);
    const padLng = Math.max((maxLng - minLng) * 0.35, 0.020);

    minLat -= padLat;
    maxLat += padLat;
    minLng -= padLng;
    maxLng += padLng;

    return [
      [maxLat, minLng],
      [maxLat, maxLng],
      [minLat, maxLng],
      [minLat, minLng],
    ];
  }

  if (targetCenter && typeof targetCenter.lat === 'number' && typeof targetCenter.lng === 'number') {
    const points: [number, number][] = [];
    const radiusLat = 0.022;
    const radiusLng = 0.030;
    for (let i = 0; i < 12; i++) {
      const angle = (i * 30 * Math.PI) / 180;
      const lat = targetCenter.lat + Math.sin(angle) * radiusLat;
      const lng = targetCenter.lng + Math.cos(angle) * radiusLng;
      points.push([lat, lng]);
    }
    return points;
  }

  return null;
}

const DEFAULT_MAP_KEY = import.meta.env.VITE_GOOGLE_MAPS_API_KEY || '';

// Bellevue, WA central coordinates
const BELLEVUE_CENTER = { lat: 47.6101, lng: -122.2015 };

type ScheduleStatus = 'ACTIVE_NOW' | 'SCHEDULED_LATER' | 'LOCATION_ONLY';

// Helper to determine if a schedule is active now vs scheduled later
function getScheduleStatus(schedule: Schedule, todayStr: string): 'ACTIVE_NOW' | 'SCHEDULED_LATER' {
  if (schedule.date !== todayStr) {
    return 'SCHEDULED_LATER';
  }

  const now = new Date();
  const currentMinutes = now.getHours() * 60 + now.getMinutes();

  const parseTimeMinutes = (timeStr: string) => {
    if (!timeStr) return 0;
    const match = timeStr.match(/(\d+):(\d+)\s*(AM|PM)/i);
    if (!match) return 0;
    let hours = parseInt(match[1], 10);
    const minutes = parseInt(match[2], 10);
    const period = match[3].toUpperCase();
    if (period === 'PM' && hours < 12) hours += 12;
    if (period === 'AM' && hours === 12) hours = 0;
    return hours * 60 + minutes;
  };

  const startMins = parseTimeMinutes(schedule.startTime);
  const endMins = parseTimeMinutes(schedule.endTime);

  if (startMins > 0 && endMins > 0) {
    if (currentMinutes >= startMins && currentMinutes <= endMins) {
      return 'ACTIVE_NOW';
    } else if (currentMinutes < startMins) {
      return 'SCHEDULED_LATER';
    }
  }

  return 'ACTIVE_NOW';
}

// Module-level cache so Leaflet Marker icon references remain referentially stable across re-renders.
// Recreating L.divIcon() on every render causes react-leaflet to tear down the marker DOM and close open Popups!
const leafletIconCache = new Map<string, L.DivIcon>();

const LEAFLET_TARGET_PIN_ICON = L.divIcon({
  className: 'custom-leaflet-target-icon',
  html: `<div style="width: 28px; height: 28px; border-radius: 9999px; background-color: #6366f1; border: 3px solid white; box-shadow: 0 4px 6px -1px rgba(0,0,0,0.3); display: flex; align-items: center; justify-content: center; color: white; font-weight: bold; font-size: 12px;">📍</div>`,
  iconSize: [28, 28],
  iconAnchor: [14, 14],
});

// Leaflet OpenStreetMap Custom DivIcon constructor (cached)
function getLeafletTruckMarkerIcon(
  status: ScheduleStatus,
  isSelected: boolean,
  logoUrl?: string
): L.DivIcon {
  const cacheKey = `${status}|${isSelected ? '1' : '0'}|${logoUrl || ''}`;
  const cached = leafletIconCache.get(cacheKey);
  if (cached) return cached;

  const size = isSelected ? 44 : 36;
  const borderColor = status === 'ACTIVE_NOW' 
    ? '#10b981' 
    : (status === 'SCHEDULED_LATER' ? '#f59e0b' : '#ef4444');
  const badgeBg = status === 'ACTIVE_NOW' 
    ? '#ecfdf5' 
    : (status === 'SCHEDULED_LATER' ? '#fffbeb' : '#fef2f2');

  let icon: L.DivIcon;
  if (logoUrl) {
    icon = L.divIcon({
      className: 'custom-leaflet-truck-icon',
      html: `<div style="width: ${size}px; height: ${size}px; border-radius: 9999px; border: 3px solid ${borderColor}; overflow: hidden; box-shadow: 0 4px 6px -1px rgba(0,0,0,0.3); background-color: white; cursor: pointer;"><img src="${logoUrl}" style="width: 100%; height: 100%; object-fit: cover; pointer-events: none;" /></div>`,
      iconSize: [size, size],
      iconAnchor: [size / 2, size / 2],
    });
  } else {
    const iconEmoji = status === 'ACTIVE_NOW' ? '🚚' : (status === 'SCHEDULED_LATER' ? '⏰' : '📍');
    icon = L.divIcon({
      className: 'custom-leaflet-truck-icon',
      html: `<div style="width: ${size}px; height: ${size}px; border-radius: 9999px; border: 3px solid ${borderColor}; background-color: ${badgeBg}; display: flex; align-items: center; justify-content: center; font-size: ${isSelected ? 20 : 16}px; box-shadow: 0 4px 6px -1px rgba(0,0,0,0.3); cursor: pointer;">${iconEmoji}</div>`,
      iconSize: [size, size],
      iconAnchor: [size / 2, size / 2],
    });
  }

  leafletIconCache.set(cacheKey, icon);
  return icon;
}

// Generate Google Maps marker icon
function getTruckMarkerIcon(
  truck: Truck | undefined,
  status: ScheduleStatus,
  isSelected: boolean
) {
  const size = isSelected ? 48 : 40;

  const strokeColor = status === 'ACTIVE_NOW'
    ? (isSelected ? '#d97706' : '#10b981')
    : (status === 'SCHEDULED_LATER' ? (isSelected ? '#d97706' : '#f59e0b') : '#ef4444');

  const badgeBg = status === 'ACTIVE_NOW'
    ? '#ecfdf5'
    : (status === 'SCHEDULED_LATER' ? '#fffbeb' : '#fef2f2');

  if (truck?.logo && typeof google !== 'undefined' && google.maps) {
    return {
      url: truck.logo,
      scaledSize: new google.maps.Size(size, size),
      origin: new google.maps.Point(0, 0),
      anchor: new google.maps.Point(size / 2, size / 2)
    };
  }

  const svg = `
    <svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size + 10}" viewBox="0 0 40 50">
      <ellipse cx="20" cy="46" rx="10" ry="3" fill="rgba(0,0,0,0.22)" />
      <path d="M 20 2 C 10 2 2 10 2 20 C 2 32 20 44 20 44 C 20 44 38 32 38 20 C 38 10 30 2 20 2 Z" 
            fill="${badgeBg}" stroke="${strokeColor}" stroke-width="3.5" />
      
      <g transform="translate(9, 11)">
        <rect x="2" y="3" width="13" height="9" rx="1.5" fill="${strokeColor}" />
        <path d="M 15 6 L 19 6 L 19 12 L 15 12 Z" fill="${strokeColor}" />
        <circle cx="6" cy="14" r="2.2" fill="#0f172a" />
        <circle cx="16" cy="14" r="2.2" fill="#0f172a" />
        <line x1="10" y1="6" x2="13" y2="6" stroke="#ffffff" stroke-width="1.5" />
      </g>

      <circle cx="31" cy="7" r="4.5" fill="${status === 'ACTIVE_NOW' ? '#10b981' : (status === 'SCHEDULED_LATER' ? '#f59e0b' : '#64748b')}" stroke="#ffffff" stroke-width="1.8" />
    </svg>
  `;

  if (typeof google !== 'undefined' && google.maps) {
    return {
      url: 'data:image/svg+xml;charset=UTF-8,' + encodeURIComponent(svg),
      scaledSize: new google.maps.Size(size, size + 10),
      anchor: new google.maps.Point(size / 2, size + 10)
    };
  }
  return undefined;
}

// Leaflet Auto-Recenter Controller Component: Fits bounds to show entered address + nearest 10 spots or city boundary polygon
function LeafletMapRecenter({ 
  center, 
  locations,
  cityPolygonCoords,
}: { 
  center: [number, number]; 
  locations?: Record<string, Location>; 
  cityPolygonCoords?: [number, number][] | null;
}) {
  const map = useMap();
  const prevKeyRef = useRef<string>('');

  useEffect(() => {
    if (!map || !(map as any)._container) return;
    const refreshSize = () => {
      try {
        if ((map as any)._container) {
          map.invalidateSize({ animate: false });
        }
      } catch {
        // ignore
      }
    };
    const t1 = setTimeout(refreshSize, 80);
    const t2 = setTimeout(refreshSize, 350);
    window.addEventListener('resize', refreshSize);
    return () => {
      clearTimeout(t1);
      clearTimeout(t2);
      window.removeEventListener('resize', refreshSize);
    };
  }, [map]);

  useEffect(() => {
    if (!map || !(map as any)._container) return;

    if (cityPolygonCoords && cityPolygonCoords.length > 0) {
      const polyKey = cityPolygonCoords.map(p => `${p[0]},${p[1]}`).join('|');
      if (prevKeyRef.current !== polyKey) {
        prevKeyRef.current = polyKey;
        try {
          if ((map as any)._container) {
            map.fitBounds(cityPolygonCoords, { padding: [35, 35], maxZoom: 14, animate: false });
          }
          return;
        } catch (e) {
          console.debug('fitBounds polygon fallback:', e);
        }
      }
      return;
    }

    const locCoordsKey = locations
      ? Object.values(locations)
          .filter(l => !l.isArchived && typeof l.latitude === 'number' && typeof l.longitude === 'number')
          .map(l => `${l.id}:${l.latitude},${l.longitude}`)
          .sort()
          .join('|')
      : '';
    const key = `${center[0].toFixed(4)},${center[1].toFixed(4)}|${locCoordsKey}`;
    if (prevKeyRef.current !== key) {
      prevKeyRef.current = key;

      if (locations) {
        const allLocs = Object.values(locations).filter(
          l => !l.isArchived && typeof l.latitude === 'number' && typeof l.longitude === 'number'
        );

        if (allLocs.length > 0) {
          // Sort locations by distance to entered center
          const sorted = [...allLocs].sort((a, b) => {
            const dA = Math.hypot(a.latitude! - center[0], a.longitude! - center[1]);
            const dB = Math.hypot(b.latitude! - center[0], b.longitude! - center[1]);
            return dA - dB;
          });

          // Take 10 nearest spots
          const nearest10 = sorted.slice(0, 10);

          let minLat = center[0];
          let maxLat = center[0];
          let minLng = center[1];
          let maxLng = center[1];

          nearest10.forEach(l => {
            if (l.latitude! < minLat) minLat = l.latitude!;
            if (l.latitude! > maxLat) maxLat = l.latitude!;
            if (l.longitude! < minLng) minLng = l.longitude!;
            if (l.longitude! > maxLng) maxLng = l.longitude!;
          });

          // Padding buffer
          const latBuffer = Math.max((maxLat - minLat) * 0.15, 0.015);
          const lngBuffer = Math.max((maxLng - minLng) * 0.15, 0.015);

          const bounds: [[number, number], [number, number]] = [
            [minLat - latBuffer, minLng - lngBuffer],
            [maxLat + latBuffer, maxLng + lngBuffer]
          ];

          try {
            if ((map as any)._container) {
              map.fitBounds(bounds, { padding: [25, 25], maxZoom: 14, animate: false });
            }
            return;
          } catch (e) {
            console.debug('fitBounds fallback:', e);
          }
        }
      }

      try {
        if ((map as any)._container) {
          map.setView(center, 12, { animate: false });
        }
      } catch (e) {
        console.debug('setView fallback:', e);
      }
    }
  }, [center, locations, cityPolygonCoords, map]);

  return null;
}

export function FoodTruckMap({
  schedules,
  locations,
  trucks,
  selectedScheduleId,
  onSelectSchedule,
  onSelectShift,
  onSelectLocation,
  height = '480px',
  targetCenter,
  selectedCity,
  selectionNonce = 0,
}: FoodTruckMapProps) {
  // =========================================================================
  // 1. TOP-LEVEL HOOK LAWS: ALL REACT HOOKS AT ABSOLUTE TOP OF COMPONENT
  // =========================================================================
  const homepageMapRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<HTMLDivElement>(null);
  const mapInstanceRef = useRef<any>(null);
  const markersRef = useRef<any[]>([]);
  const leafletMarkersRef = useRef<Record<string, L.Marker>>({});
  const googleHighlightMarkerRef = useRef<any>(null);
  const searchMarkerRef = useRef<any>(null);
  const googleCityPolygonRef = useRef<any>(null);
  const clustererRef = useRef<MarkerClusterer | null>(null);
  const infoWindowRef = useRef<any>(null);

  // Defaulting to false for instant OpenStreetMap failover safety
  const [useGoogleMaps, setUseGoogleMaps] = useState<boolean>(false);
  const [googleMapVersion, setGoogleMapVersion] = useState<number>(0);
  const [googleEngineNotice, setGoogleEngineNotice] = useState<string | null>(null);
  const [mapLoaded, setMapLoaded] = useState(false);
  const [mapError, setMapError] = useState<string | null>(null);
  const [activeLocationCount, setActiveLocationCount] = useState(0);
  const [activeNowCount, setActiveNowCount] = useState(0);
  const [scheduledLaterCount, setScheduledLaterCount] = useState(0);
  const [legendFilter, setLegendFilter] = useState<'ALL' | 'ACTIVE_NOW' | 'SCHEDULED_LATER'>('ALL');
  const [isLegendHidden, setIsLegendHidden] = useState(true);
  const [showLegendModal, setShowLegendModal] = useState(false);
  const [expandedScheduleId, setExpandedScheduleId] = useState<string | null>(null);

  const todayStr = useMemo(() => new Date().toISOString().split('T')[0], []);

  // Compute city boundary outline polygon coordinates
  const cityPolygonCoords = useMemo(() => {
    return getCityBoundaryPolygon(selectedCity, Object.values(locations), targetCenter);
  }, [selectedCity, locations, targetCenter]);

  // Filter public street food schedules
  const publicSchedules = useMemo(() => {
    return schedules.filter(sched => (sched as any).eventType !== 'private_catering');
  }, [schedules]);

  // Group schedules by location
  const locationSchedulesMap = useMemo(() => {
    const map: Record<string, { location: Location; schedules: Schedule[] }> = {};
    publicSchedules.forEach(sched => {
      const loc = locations[sched.locationId];
      if (!loc || loc.isArchived === true) return;
      if (!map[loc.id]) {
        map[loc.id] = { location: loc, schedules: [] };
      }
      map[loc.id].schedules.push(sched);
    });
    return map;
  }, [publicSchedules, locations]);

  const activeLocationsList = useMemo(() => {
    return Object.values(locationSchedulesMap);
  }, [locationSchedulesMap]);

  const fallbackLocationsList = useMemo(() => {
    return Object.values(locations).filter(loc => loc.isArchived !== true && loc.status !== 'closed');
  }, [locations]);

  // Locations (including newly created/verified Ghost Locations) that do not currently have a truck scheduled
  const unscheduledLocationsList = useMemo(() => {
    return fallbackLocationsList.filter(loc => !locationSchedulesMap[loc.id]);
  }, [fallbackLocationsList, locationSchedulesMap]);

  // Sync active counters
  useEffect(() => {
    let activeNowCounter = 0;
    let scheduledLaterCounter = 0;

    publicSchedules.forEach(s => {
      const status = getScheduleStatus(s, todayStr);
      if (status === 'ACTIVE_NOW') activeNowCounter++;
      else if (status === 'SCHEDULED_LATER') scheduledLaterCounter++;
    });

    const targetLocCount = activeLocationsList.length + unscheduledLocationsList.length;

    setActiveLocationCount(prev => prev === targetLocCount ? prev : targetLocCount);
    setActiveNowCount(prev => prev === activeNowCounter ? prev : activeNowCounter);
    setScheduledLaterCount(prev => prev === scheduledLaterCounter ? prev : scheduledLaterCounter);
  }, [publicSchedules, activeLocationsList, unscheduledLocationsList, todayStr]);

  const locationSchedulesRef = useRef(locationSchedulesMap);
  locationSchedulesRef.current = locationSchedulesMap;
  const locationsDictRef = useRef(locations);
  locationsDictRef.current = locations;
  const trucksRef = useRef(trucks);
  trucksRef.current = trucks;
  const onSelectShiftRef = useRef(onSelectShift);
  onSelectShiftRef.current = onSelectShift;
  const onSelectLocationRef = useRef(onSelectLocation);
  onSelectLocationRef.current = onSelectLocation;
  const onSelectScheduleRef = useRef(onSelectSchedule);
  onSelectScheduleRef.current = onSelectSchedule;

  const buildGoogleMapsRosterHtml = (locScheds: Schedule[], location: Location) => {
    const scheduleRows = locScheds.map(s => {
      const t = trucksRef.current[s.truckId];
      const status = getScheduleStatus(s, todayStr);
      const statusBadge = status === 'ACTIVE_NOW'
        ? `<span style="background-color: #d1fae5; color: #047857; font-size: 10px; font-weight: 800; padding: 2px 6px; border-radius: 9999px;">🟢 Active Now</span>`
        : `<span style="background-color: #fef3c7; color: #b45309; font-size: 10px; font-weight: 800; padding: 2px 6px; border-radius: 9999px;">🟡 Later</span>`;
      const logoSrc = getTruckLogoImage(t);

      return `
        <div 
          onclick="window.__openMapTruckDetails && window.__openMapTruckDetails('${s.id}', '${location.id}')"
          style="margin-top: 6px; padding: 8px 10px; background-color: #f8fafc; border: 1px solid #e2e8f0; border-radius: 12px; display: flex; align-items: center; gap: 10px; cursor: pointer; transition: all 0.2s;"
          onmouseover="this.style.backgroundColor='#fffbeb'; this.style.borderColor='#f59e0b';"
          onmouseout="this.style.backgroundColor='#f8fafc'; this.style.borderColor='#e2e8f0';"
          title="Click to view truck details & menu"
        >
          <img src="${logoSrc}" style="width: 36px; height: 36px; border-radius: 8px; object-fit: cover; border: 1px solid #e2e8f0; flex-shrink: 0;" />
          <div style="flex: 1; min-width: 0;">
            <div style="display: flex; align-items: center; justify-content: space-between; gap: 4px;">
              <div style="font-weight: 900; font-size: 12px; color: #0f172a; overflow: hidden; text-overflow: ellipsis; white-space: nowrap;">${t?.name || 'Food Truck'}</div>
              ${statusBadge}
            </div>
            <div style="font-size: 11px; color: #4f46e5; font-weight: 700; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; margin-top: 1px;">${t?.cuisine || 'Gourmet Eats'}</div>
            <div style="display: flex; align-items: center; justify-content: space-between; font-size: 10px; color: #64748b; margin-top: 2px;">
              <span>⏰ ${s.startTime} - ${s.endTime}</span>
              <span style="color: #d97706; font-weight: 800;">Details →</span>
            </div>
          </div>
        </div>
      `;
    }).join('');

    return `
      <div style="padding: 10px; width: 295px; max-width: 295px; font-family: system-ui, -apple-system, sans-serif; box-sizing: border-box;">
        <div style="display: flex; align-items: center; justify-content: space-between; gap: 4px;">
          <div style="font-size: 10px; font-weight: 800; color: #d97706; text-transform: uppercase; letter-spacing: 0.5px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap;">📍 ${location.zone || 'Bellevue Hub'}</div>
          ${onSelectLocationRef.current ? `
            <button
              type="button"
              onclick="window.__openLocationModal && window.__openLocationModal('${location.id}')"
              style="font-size: 10px; font-weight: 800; color: #047857; background: #ecfdf5; border: 1px solid #a7f3d0; border-radius: 9999px; padding: 2px 8px; cursor: pointer; flex-shrink: 0;"
              title="Open full spot hub in top layer modal overlay"
            >
              🔍 Open Full Spot
            </button>
          ` : ''}
        </div>
        <div style="font-size: 14px; font-weight: 900; color: #0f172a; margin-top: 2px; line-height: 1.2;">${location.name}</div>
        <div style="font-size: 11px; color: #475569; margin-top: 2px;">${location.address}</div>
        
        <div style="margin-top: 8px; border-top: 1px solid #e2e8f0; padding-top: 6px;">
          <div style="display: flex; align-items: center; justify-content: space-between; font-size: 11px; font-weight: 800; color: #334155;">
            <span>Food Trucks Here (${locScheds.length}):</span>
            <span style="font-size: 10px; color: #d97706; font-weight: 800;">Scroll list (${locScheds.length})</span>
          </div>
          <div style="max-height: 200px; overflow-y: auto; margin-top: 4px; padding-right: 2px;">
            ${scheduleRows}
          </div>
        </div>

        <div style="margin-top: 8px; display: flex; align-items: center; justify-content: space-between; padding-top: 6px; border-top: 1px solid #f1f5f9;">
          <span style="font-size: 10px; color: #94a3b8; font-style: italic;">Tap any truck above</span>
          <a href="https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(`${location.name}, ${location.address}`)}" target="_blank" style="font-size: 11px; font-weight: 800; color: #4f46e5; text-decoration: none;">Directions ↗</a>
        </div>
      </div>
    `;
  };

  const buildGoogleMapsDetailHtml = (schedule: Schedule, truck: Truck | undefined, location: Location, totalInSpot: number) => {
    const status = getScheduleStatus(schedule, todayStr);
    const coverUrl = getTruckCoverImage(truck);
    const logoUrl = getTruckLogoImage(truck);
    const statusBadge = status === 'ACTIVE_NOW'
      ? `<span style="background-color: #10b981; color: white; font-size: 10px; font-weight: 800; padding: 2px 8px; border-radius: 9999px;">🟢 Serving Now</span>`
      : `<span style="background-color: #f59e0b; color: white; font-size: 10px; font-weight: 800; padding: 2px 8px; border-radius: 9999px;">⏰ Scheduled Later</span>`;

    const promoBadgeHtml = truck?.promotionalBadge
      ? `<div style="font-size: 10px; background-color: #fef3c7; color: #92400e; font-weight: 800; padding: 3px 8px; border-radius: 6px; margin-top: 6px; display: inline-block;">🏷️ ${truck.promotionalBadge}</div>`
      : '';

    const directionsUrl = `https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(`${location.name}, ${location.address}`)}`;

    return `
      <div style="padding: 10px; width: 295px; max-width: 295px; font-family: system-ui, -apple-system, sans-serif; box-sizing: border-box;">
        <button 
          type="button" 
          onclick="window.__backToMapSpot && window.__backToMapSpot('${location.id}')"
          style="width: 100%; display: flex; align-items: center; justify-content: space-between; font-size: 11px; font-weight: 800; color: #4f46e5; background: #eef2ff; border: 1px solid #c7d2fe; border-radius: 8px; padding: 6px 10px; cursor: pointer; margin-bottom: 8px;"
        >
          <span>← Back to Spot Trucks</span>
          <span style="background: #c7d2fe; color: #3730a3; padding: 1px 6px; border-radius: 9999px; font-size: 10px;">${totalInSpot} parked</span>
        </button>

        <div style="display: flex; align-items: center; justify-content: space-between; gap: 6px; margin-bottom: 8px;">
          <div style="font-size: 11px; font-weight: 800; color: #0f172a; overflow: hidden; text-overflow: ellipsis; white-space: nowrap;">
            📍 ${location.name}
          </div>
          <div style="background-color: #fef3c7; color: #92400e; border: 1px solid #fde68a; font-size: 10px; font-weight: 900; padding: 2px 6px; border-radius: 9999px; flex-shrink: 0;">
            Spot #${schedule.spotNumber || 1}
          </div>
        </div>

        <div style="position: relative; width: 100%; height: 110px; border-radius: 12px; overflow: hidden; background: #0f172a; margin-bottom: 8px;">
          <img src="${coverUrl}" style="width: 100%; height: 100%; object-fit: cover;" />
          <div style="position: absolute; inset: 0; background: linear-gradient(to top, rgba(15,23,42,0.9) 0%, rgba(15,23,42,0.3) 50%, transparent 100%);"></div>
          <div style="position: absolute; top: 6px; right: 6px;">${statusBadge}</div>
          <div style="position: absolute; bottom: 6px; left: 8px; right: 8px; display: flex; align-items: center; gap: 8px;">
            <img src="${logoUrl}" style="width: 38px; height: 38px; border-radius: 9999px; object-fit: cover; border: 2px solid white; box-shadow: 0 2px 4px rgba(0,0,0,0.3); background: white; flex-shrink: 0;" />
            <div style="overflow: hidden;">
              <div style="font-size: 13px; font-weight: 900; color: white; line-height: 1.2; text-shadow: 0 1px 2px rgba(0,0,0,0.8); overflow: hidden; text-overflow: ellipsis; white-space: nowrap;">${truck?.name || 'Food Truck'}</div>
              <div style="font-size: 10px; font-weight: 700; color: #fcd34d; text-shadow: 0 1px 2px rgba(0,0,0,0.8); overflow: hidden; text-overflow: ellipsis; white-space: nowrap;">${truck?.cuisine || 'Gourmet Cuisine'}</div>
            </div>
          </div>
        </div>

        <div style="background-color: #f8fafc; border: 1px solid #e2e8f0; border-radius: 8px; padding: 6px 8px; font-size: 11px; margin-bottom: 8px;">
          <div style="display: flex; justify-content: space-between; align-items: center;">
            <span style="color: #64748b; font-weight: 600;">⏰ Serving Shift:</span>
            <span style="color: #0f172a; font-weight: 800;">${schedule.startTime} - ${schedule.endTime}</span>
          </div>
          ${promoBadgeHtml}
        </div>

        <div style="display: grid; grid-template-columns: 1fr 1fr; gap: 6px; margin-bottom: 6px;">
          <a 
            href="/trucks/${truck?.id}" 
            style="display: flex; align-items: center; justify-content: center; gap: 4px; padding: 6px; background-color: #4f46e5; color: white; font-size: 11px; font-weight: 800; border-radius: 8px; text-decoration: none; text-align: center;"
          >
            📖 View Menu
          </a>
          <a 
            href="${directionsUrl}" 
            target="_blank" 
            rel="noopener noreferrer" 
            style="display: flex; align-items: center; justify-content: center; gap: 4px; padding: 6px; background-color: #f1f5f9; color: #1e293b; font-size: 11px; font-weight: 800; border-radius: 8px; text-decoration: none; text-align: center; border: 1px solid #e2e8f0;"
          >
            📍 Directions
          </a>
        </div>

        ${onSelectShiftRef.current ? `
          <button 
            type="button" 
            onclick="window.__openShiftModal && window.__openShiftModal('${schedule.id}', '${location.id}')"
            style="width: 100%; display: flex; align-items: center; justify-content: center; gap: 6px; padding: 7px; background-color: #f59e0b; color: #0f172a; font-size: 11px; font-weight: 900; border-radius: 8px; border: none; cursor: pointer;"
          >
            ✨ Inspect Event & Shift Details →
          </button>
        ` : ''}
      </div>
    `;
  };

  useEffect(() => {
    (window as any).__openMapTruckDetails = (scheduleId: string, locationId: string) => {
      const locData = locationSchedulesRef.current[locationId];
      if (!locData || !infoWindowRef.current) return;
      const sched = locData.schedules.find(s => s.id === scheduleId);
      if (!sched) return;
      const truck = trucksRef.current[sched.truckId];
      infoWindowRef.current.setContent(buildGoogleMapsDetailHtml(sched, truck, locData.location, locData.schedules.length));
    };

    (window as any).__backToMapSpot = (locationId: string) => {
      const locData = locationSchedulesRef.current[locationId];
      if (!locData || !infoWindowRef.current) return;
      infoWindowRef.current.setContent(buildGoogleMapsRosterHtml(locData.schedules, locData.location));
    };

    (window as any).__openShiftModal = (scheduleId: string, locationId: string) => {
      const locData = locationSchedulesRef.current[locationId];
      if (!locData) return;
      const sched = locData.schedules.find(s => s.id === scheduleId);
      if (!sched) return;
      const truck = trucksRef.current[sched.truckId] || null;
      if (onSelectShiftRef.current) {
        onSelectShiftRef.current(sched, truck, locData.location);
      }
    };

    (window as any).__openLocationModal = (locationId: string) => {
      const loc = locationSchedulesRef.current[locationId]?.location || locationsDictRef.current[locationId];
      if (!loc) return;
      if (onSelectLocationRef.current) {
        onSelectLocationRef.current(loc);
      }
    };

    return () => {
      delete (window as any).__openMapTruckDetails;
      delete (window as any).__backToMapSpot;
      delete (window as any).__openShiftModal;
      delete (window as any).__openLocationModal;
    };
  }, []);

  // =========================================================================
  // 2. AUTOMATED FALLBACK LISTENER & GOOGLE MAPS INITIALIZER
  // =========================================================================
  useEffect(() => {
    let isCancelled = false;
    let scriptEl: HTMLScriptElement | null = null;
    let handleLoadRef: (() => void) | null = null;
    let handleErrorRef: (() => void) | null = null;

    // Attach global Google Maps auth & quota error interceptor
    (window as any).gm_authFailure = () => {
      console.warn('Google Maps authentication/domain error. Switching to OpenStreetMap.');
      if (!isCancelled) {
        setGoogleEngineNotice('Google Maps API key is not authorized for this domain — switched to OpenStreetMap.');
        setUseGoogleMaps(false);
      }
    };

    if (!useGoogleMaps) {
      mapInstanceRef.current = null;
      clustererRef.current = null;
      infoWindowRef.current = null;
      searchMarkerRef.current = null;
      googleCityPolygonRef.current = null;
      googleHighlightMarkerRef.current = null;
      setMapLoaded(true);
      return;
    }

    setGoogleEngineNotice(null);

    const apiKey = DEFAULT_MAP_KEY;
    if (!apiKey) {
      setGoogleEngineNotice('Google Maps API key is not configured — using OpenStreetMap.');
      setUseGoogleMaps(false);
      return;
    }

    const initMap = () => {
      if (isCancelled) return;
      const targetCanvas = homepageMapRef.current || mapRef.current;
      // Guard line: Wait until DOM canvas element is 100% drawn
      if (!targetCanvas) return;
      if (!(window as any).google || !(window as any).google.maps) return;

      try {
        const map = new google.maps.Map(targetCanvas, {
          center: BELLEVUE_CENTER,
          zoom: 13,
          mapTypeControl: false,
          streetViewControl: false,
          fullscreenControl: true,
          zoomControl: true,
          styles: [
            { featureType: 'poi.park', elementType: 'geometry', stylers: [{ color: '#e5f5e0' }] },
            { featureType: 'water', elementType: 'geometry', stylers: [{ color: '#c9e8f5' }] }
          ]
        });

        mapInstanceRef.current = map;
        clustererRef.current = null;
        infoWindowRef.current = new google.maps.InfoWindow();
        setMapLoaded(true);
        setMapError(null);
        // Always bump version so marker sync runs reliably on every newly created map canvas
        setGoogleMapVersion((v) => v + 1);

        // Track Maps API invocation telemetry
        visitorTrackingService.trackMapsApiUsage(
          'maps_js_sdk',
          window.location.pathname,
          'map_initialized',
          'Interactive Google Maps JS Canvas Loaded'
        );
      } catch (err: any) {
        console.warn('Google Maps failed to initialize. Switching to OpenStreetMap.', err);
        setGoogleEngineNotice('Google Maps failed to load — switched to OpenStreetMap.');
        setUseGoogleMaps(false);
      }
    };

    if ((window as any).google && (window as any).google.maps) {
      // Wait a tick for the Google Maps canvas div to mount cleanly after engine toggle
      const rafId = requestAnimationFrame(() => initMap());
      return () => {
        isCancelled = true;
        cancelAnimationFrame(rafId);
        if (clustererRef.current) {
          clustererRef.current.clearMarkers();
          clustererRef.current = null;
        }
        markersRef.current.forEach(m => {
          try { m.setMap(null); } catch (_) {}
        });
        markersRef.current = [];
        mapInstanceRef.current = null;
      };
    }

    const scriptId = 'google-maps-js-sdk';
    scriptEl = document.getElementById(scriptId) as HTMLScriptElement | null;

    if (!scriptEl) {
      scriptEl = document.createElement('script');
      scriptEl.id = scriptId;
      scriptEl.src = `https://maps.googleapis.com/maps/api/js?key=${apiKey}&libraries=places`;
      scriptEl.async = true;
      scriptEl.defer = true;
      document.head.appendChild(scriptEl);
    }

    handleLoadRef = () => {
      if (!isCancelled) initMap();
    };
    handleErrorRef = () => {
      console.warn('Google Maps script failed to load. Switching to OpenStreetMap.');
      if (!isCancelled) {
        setGoogleEngineNotice('Could not load Google Maps script — switched to OpenStreetMap.');
        setUseGoogleMaps(false);
      }
    };

    scriptEl.addEventListener('load', handleLoadRef);
    scriptEl.addEventListener('error', handleErrorRef);

    return () => {
      isCancelled = true;
      if (scriptEl && handleLoadRef) scriptEl.removeEventListener('load', handleLoadRef);
      if (scriptEl && handleErrorRef) scriptEl.removeEventListener('error', handleErrorRef);
      if (clustererRef.current) {
        clustererRef.current.clearMarkers();
        clustererRef.current = null;
      }
      markersRef.current.forEach(m => {
        try { m.setMap(null); } catch (_) {}
      });
      markersRef.current = [];
      mapInstanceRef.current = null;
    };
  }, [useGoogleMaps]);

  // =========================================================================
  // GOOGLE MAPS MARKER & PIN RE-SYNC EFFECT
  // =========================================================================
  useEffect(() => {
    if (!useGoogleMaps || googleMapVersion === 0 || !mapInstanceRef.current || !(window as any).google?.maps) return;

    const map = mapInstanceRef.current;

    if (clustererRef.current) {
      clustererRef.current.clearMarkers();
      clustererRef.current = null;
    }
    markersRef.current.forEach(m => {
      try { m.setMap(null); } catch (_) {}
    });
    markersRef.current = [];

    const fitMarkersCleanly = (positions: Array<{ lat: number; lng: number }>) => {
      if (positions.length === 0) return;
      if (positions.length === 1) {
        map.setCenter(positions[0]);
        map.setZoom(14);
        return;
      }
      const b = new google.maps.LatLngBounds();
      positions.forEach((p) => b.extend(p));
      if (!b.isEmpty()) {
        map.fitBounds(b, { top: 48, bottom: 48, left: 48, right: 48 });
      }
    };

    const attachMarkersToMap = (createdMarkers: any[]) => {
      if (createdMarkers.length >= 25) {
        // Only use MarkerClusterer for dense maps (25+ pins); let clusterer own setMap exclusively
        clustererRef.current = new MarkerClusterer({ map, markers: createdMarkers });
      } else {
        createdMarkers.forEach((m) => m.setMap(map));
      }
    };

    if (activeLocationsList.length === 0) {
      if (fallbackLocationsList.length > 0) {
        const positions: Array<{ lat: number; lng: number }> = [];
        fallbackLocationsList.forEach(loc => {
          if (typeof loc.latitude === 'number' && typeof loc.longitude === 'number') {
            const position = { lat: loc.latitude, lng: loc.longitude };
            positions.push(position);

            const markerIcon = getTruckMarkerIcon(undefined, 'LOCATION_ONLY', false);

            const marker = new google.maps.Marker({
              position,
              title: loc.name,
              icon: markerIcon,
              optimized: false,
              zIndex: 50
            });

            marker.addListener('click', () => {
              if (!infoWindowRef.current) {
                infoWindowRef.current = new google.maps.InfoWindow();
              }
              const contentString = `
                <div style="padding: 10px; max-width: 250px; font-family: system-ui, sans-serif;">
                  <div style="font-size: 11px; font-weight: 800; color: #64748b; text-transform: uppercase;">${loc.zone || 'Regional Hub'}</div>
                  <div style="font-size: 15px; font-weight: 800; color: #0f172a; margin-top: 2px;">${loc.name}</div>
                  <div style="font-size: 12px; color: #475569; margin-top: 4px;">${loc.address}</div>
                  ${onSelectLocationRef.current ? `
                    <div style="margin-top: 8px;">
                      <button
                        type="button"
                        onclick="window.__openLocationModal && window.__openLocationModal('${loc.id}')"
                        style="font-size: 11px; font-weight: 800; color: #047857; background: #ecfdf5; border: 1px solid #a7f3d0; border-radius: 8px; padding: 5px 10px; cursor: pointer; width: 100%;"
                      >
                        🔍 View Location Details
                      </button>
                    </div>
                  ` : ''}
                  <div style="margin-top: 8px; padding-top: 6px; border-top: 1px solid #e2e8f0; font-size: 11px; color: #94a3b8; font-style: italic;">
                    No food trucks currently parked at this location.
                  </div>
                </div>
              `;
              infoWindowRef.current.setContent(contentString);
              infoWindowRef.current.open({ anchor: marker, map });
            });

            markersRef.current.push(marker);
          }
        });

        attachMarkersToMap(markersRef.current);
        fitMarkersCleanly(positions);
      }
      return;
    }

    const positions: Array<{ lat: number; lng: number }> = [];

    activeLocationsList.forEach(({ location, schedules: locScheds }) => {
      const lat = location.latitude ?? BELLEVUE_CENTER.lat;
      const lng = location.longitude ?? BELLEVUE_CENTER.lng;
      const position = { lat, lng };

      const hasActiveNow = locScheds.some(s => getScheduleStatus(s, todayStr) === 'ACTIVE_NOW');
      const locStatus: ScheduleStatus = hasActiveNow ? 'ACTIVE_NOW' : 'SCHEDULED_LATER';

      if (legendFilter === 'ACTIVE_NOW' && locStatus !== 'ACTIVE_NOW') return;
      if (legendFilter === 'SCHEDULED_LATER' && locStatus !== 'SCHEDULED_LATER') return;

      positions.push(position);

      const isSelected = locScheds.some(s => s.id === selectedScheduleId);
      const primaryTruck = trucks[locScheds[0]?.truckId];

      const truckNames = locScheds
        .map(s => trucks[s.truckId]?.name || 'Food Truck')
        .join(', ');

      const markerIcon = getTruckMarkerIcon(primaryTruck, locStatus, false);

      const marker = new google.maps.Marker({
        position,
        title: `${location.name} - ${truckNames}`,
        icon: markerIcon,
        optimized: false,
        zIndex: isSelected ? 1000 : 200
      });

      (marker as any).__scheduleIds = locScheds.map(s => s.id);
      (marker as any).__locationId = location.id;

      marker.addListener('click', () => {
        if (onSelectScheduleRef.current && locScheds[0]) {
          onSelectScheduleRef.current(locScheds[0].id);
        }

        if (!infoWindowRef.current) {
          infoWindowRef.current = new google.maps.InfoWindow();
        }
        const contentString = buildGoogleMapsRosterHtml(locScheds, location);
        infoWindowRef.current.setContent(contentString);
        infoWindowRef.current.open({ anchor: marker, map });
      });

      markersRef.current.push(marker);
    });

    // Also render unscheduled Ghost Locations and Verified Hubs when filter is ALL
    if (legendFilter === 'ALL') {
      unscheduledLocationsList.forEach(loc => {
        if (typeof loc.latitude !== 'number' || typeof loc.longitude !== 'number' || isNaN(loc.latitude) || isNaN(loc.longitude)) {
          return;
        }
        const position = { lat: loc.latitude, lng: loc.longitude };
        positions.push(position);

        const markerIcon = getTruckMarkerIcon(undefined, 'LOCATION_ONLY', false);
        const marker = new google.maps.Marker({
          position,
          title: loc.name,
          icon: markerIcon,
          optimized: false,
          zIndex: 50
        });

        marker.addListener('click', () => {
          if (!infoWindowRef.current) {
            infoWindowRef.current = new google.maps.InfoWindow();
          }
          const isGhostHub = Boolean(loc.isGhost || loc.managerUserId === 'GHOST_UNCLAIMED');
          const contentString = `
            <div style="padding: 10px; max-width: 255px; font-family: system-ui, sans-serif;">
              <div style="display: flex; align-items: center; justify-content: space-between; gap: 6px;">
                <div style="font-size: 10px; font-weight: 800; color: #64748b; text-transform: uppercase;">${loc.zone || `${loc.city || 'Regional'} Hub`}</div>
                ${isGhostHub ? `<span style="background: #fef3c7; color: #92400e; font-size: 9px; font-weight: 800; padding: 2px 6px; border-radius: 9999px;">Community Hub</span>` : ''}
              </div>
              <div style="font-size: 15px; font-weight: 800; color: #0f172a; margin-top: 3px;">${loc.name}</div>
              <div style="font-size: 12px; color: #475569; margin-top: 3px;">${loc.address}</div>
              ${onSelectLocationRef.current ? `
                <div style="margin-top: 8px;">
                  <button
                    type="button"
                    onclick="window.__openLocationModal && window.__openLocationModal('${loc.id}')"
                    style="font-size: 11px; font-weight: 800; color: #047857; background: #ecfdf5; border: 1px solid #a7f3d0; border-radius: 8px; padding: 4px 10px; cursor: pointer; width: 100%;"
                  >
                    🔍 View Location Details
                  </button>
                </div>
              ` : ''}
              <div style="margin-top: 8px; padding-top: 6px; border-top: 1px solid #e2e8f0; font-size: 11px; color: #94a3b8; font-style: italic;">
                No food trucks currently scheduled at this hub.
              </div>
            </div>
          `;
          infoWindowRef.current.setContent(contentString);
          infoWindowRef.current.open({ anchor: marker, map });
        });

        markersRef.current.push(marker);
      });
    }

    attachMarkersToMap(markersRef.current);
    fitMarkersCleanly(positions);
  }, [useGoogleMaps, googleMapVersion, activeLocationsList, fallbackLocationsList, unscheduledLocationsList, trucks, legendFilter, todayStr]);

  // Highlight selected pin & auto-open its popup/InfoWindow on BOTH OpenStreetMap and Google Maps
  useEffect(() => {
    if (!useGoogleMaps) {
      // OpenStreetMap (Leaflet): toggle glowing highlight ring directly on DOM without tearing down marker icon
      const selectedLocEntry = selectedScheduleId
        ? activeLocationsList.find((entry) => entry.schedules.some((s) => s.id === selectedScheduleId))
        : null;
      const selectedLocId = selectedLocEntry?.location.id || null;

      Object.entries(leafletMarkersRef.current).forEach(([locId, marker]) => {
        const el = marker?.getElement?.();
        if (el) {
          el.classList.toggle('cft-selected-map-pin', locId === selectedLocId);
        }
      });

      if (selectedLocId && leafletMarkersRef.current[selectedLocId]) {
        const targetMarker = leafletMarkersRef.current[selectedLocId];
        setExpandedScheduleId(null);
        // Short tick ensures map pan settles cleanly before opening popup
        const timer = setTimeout(() => {
          try {
            targetMarker.openPopup();
          } catch {
            // ignore if marker unmounted
          }
        }, 60);
        return () => clearTimeout(timer);
      }
      return;
    }

    // Google Maps: elevate zIndex, draw non-blinking glowing halo ring behind pin, pan & open InfoWindow
    if (googleMapVersion === 0 || !mapInstanceRef.current || !(window as any).google?.maps) return;
    const map = mapInstanceRef.current;

    if (googleHighlightMarkerRef.current) {
      try {
        googleHighlightMarkerRef.current.setMap(null);
      } catch {
        // ignore
      }
      googleHighlightMarkerRef.current = null;
    }

    let matchedMarker: any = null;
    markersRef.current.forEach((m) => {
      const isSelected = Boolean(selectedScheduleId && (m as any).__scheduleIds?.includes(selectedScheduleId));
      m.setZIndex(isSelected ? 1000 : ((m as any).__scheduleIds ? 200 : 50));
      if (isSelected) matchedMarker = m;
    });

    if (matchedMarker) {
      const pos = matchedMarker.getPosition?.();
      const locId = (matchedMarker as any).__locationId as string | undefined;
      const locData = locId ? locationSchedulesRef.current[locId] : undefined;

      if (pos) {
        googleHighlightMarkerRef.current = new google.maps.Marker({
          position: pos,
          map,
          clickable: false,
          optimized: false,
          zIndex: 900,
          icon: {
            path: google.maps.SymbolPath.CIRCLE,
            scale: 28,
            fillColor: '#4f46e5',
            fillOpacity: 0.22,
            strokeColor: '#4f46e5',
            strokeOpacity: 0.95,
            strokeWeight: 3
          }
        });
        map.panTo(pos);
      }

      if (locData) {
        if (!infoWindowRef.current) {
          infoWindowRef.current = new google.maps.InfoWindow();
        }
        infoWindowRef.current.setContent(buildGoogleMapsRosterHtml(locData.schedules, locData.location));
        infoWindowRef.current.open({ anchor: matchedMarker, map });
      }
    }
  }, [selectedScheduleId, selectionNonce, useGoogleMaps, googleMapVersion, activeLocationsList]);

  // Google Maps target center geocoding pan
  useEffect(() => {
    if (!useGoogleMaps || googleMapVersion === 0 || !mapInstanceRef.current || !targetCenter || !(window as any).google?.maps) return;

    const map = mapInstanceRef.current;
    const pos = { lat: targetCenter.lat, lng: targetCenter.lng };

    map.panTo(pos);
    map.setZoom(14);

    if (searchMarkerRef.current) {
      searchMarkerRef.current.setMap(null);
      searchMarkerRef.current = null;
    }

    if (targetCenter.showPin) {
      const marker = new google.maps.Marker({
        position: pos,
        map,
        title: targetCenter.label || 'Searched Address',
        animation: google.maps.Animation.DROP,
        icon: {
          path: google.maps.SymbolPath.CIRCLE,
          scale: 10,
          fillColor: '#6366f1',
          fillOpacity: 1,
          strokeColor: '#ffffff',
          strokeWeight: 3
        }
      });
      searchMarkerRef.current = marker;
    }
  }, [useGoogleMaps, googleMapVersion, targetCenter]);

  // Google Maps city boundary polygon outline
  useEffect(() => {
    if (!useGoogleMaps || googleMapVersion === 0 || !mapInstanceRef.current || !(window as any).google?.maps) return;

    const map = mapInstanceRef.current;

    if (googleCityPolygonRef.current) {
      googleCityPolygonRef.current.setMap(null);
      googleCityPolygonRef.current = null;
    }

    if (selectedCity && selectedCity !== 'ALL' && cityPolygonCoords && cityPolygonCoords.length > 0) {
      const gPaths = cityPolygonCoords.map(([lat, lng]) => ({ lat, lng }));
      const polygon = new google.maps.Polygon({
        paths: gPaths,
        strokeColor: '#f59e0b',
        strokeOpacity: 0.95,
        strokeWeight: 3.5,
        fillColor: '#fbbf24',
        fillOpacity: 0.18,
        clickable: false,
      });

      polygon.setMap(map);
      googleCityPolygonRef.current = polygon;

      const bounds = new google.maps.LatLngBounds();
      gPaths.forEach(p => bounds.extend(p));
      map.fitBounds(bounds, { top: 35, bottom: 35, left: 35, right: 35 });
    }
  }, [useGoogleMaps, googleMapVersion, selectedCity, cityPolygonCoords]);

  // Compute map center for Leaflet
  const leafletCenter: [number, number] = useMemo(() => {
    if (targetCenter) return [targetCenter.lat, targetCenter.lng];
    if (activeLocationsList.length > 0) {
      const loc = activeLocationsList[0].location;
      if (typeof loc.latitude === 'number' && typeof loc.longitude === 'number') {
        return [loc.latitude, loc.longitude];
      }
    }
    return [BELLEVUE_CENTER.lat, BELLEVUE_CENTER.lng];
  }, [targetCenter, activeLocationsList]);

  // =========================================================================
  // 3. CONDITIONAL VISUAL CANVAS & RESPONSIVE TAILWIND LAYOUT
  // =========================================================================
  return (
    <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200/80 dark:border-slate-800 shadow-sm overflow-hidden flex flex-col w-full h-full flex-1 relative z-0 isolate">
      <style>{`
        .cft-selected-map-pin > div {
          box-shadow: 0 0 0 5px rgba(79, 70, 229, 0.35), 0 0 0 2px #4f46e5, 0 8px 18px rgba(15, 23, 42, 0.35) !important;
          transform: scale(1.16);
          transition: transform 180ms ease, box-shadow 180ms ease;
        }
      `}</style>
      {/* Map Header Bar with Quick Legend Filters & Engine Selector */}
      <div className="px-5 py-3.5 bg-slate-900 text-white flex flex-wrap items-center justify-between gap-3 shrink-0">
        <div className="flex items-center gap-2 flex-wrap">
          <MapPin className="w-4 h-4 text-amber-400 shrink-0" />
          <span className="text-xs font-black tracking-wide uppercase">Live Interactive Map</span>
          <span className="text-[10px] bg-slate-800 text-amber-300 font-bold px-2 py-0.5 rounded-full border border-slate-700">
            {activeLocationCount} Active Stops
          </span>

          {/* Engine Selector Indicator */}
          <button
            type="button"
            onClick={() => setUseGoogleMaps(prev => !prev)}
            className="text-[10px] bg-slate-800 hover:bg-slate-700 text-slate-300 font-bold px-2.5 py-0.5 rounded-lg border border-slate-700 transition-colors cursor-pointer flex items-center gap-1.5"
            title="Switch Map Rendering Engine"
          >
            <Compass className="w-3 h-3 text-emerald-400" />
            <span>Engine: <strong className="text-emerald-300">{useGoogleMaps ? 'Google Maps' : 'OpenStreetMap'}</strong></span>
          </button>
        </div>

        {/* Legend Quick Filters */}
        <div className="flex items-center gap-1.5 text-xs flex-wrap">
          <button
            onClick={() => setLegendFilter('ALL')}
            className={`px-2.5 py-1 rounded-lg font-extrabold text-[11px] transition-all cursor-pointer ${
              legendFilter === 'ALL'
                ? 'bg-amber-400 text-slate-950 shadow-xs'
                : 'bg-slate-800 text-slate-300 hover:bg-slate-700'
            }`}
          >
            All Pins ({activeLocationCount})
          </button>
          <button
            onClick={() => setLegendFilter('ACTIVE_NOW')}
            className={`px-2.5 py-1 rounded-lg font-extrabold text-[11px] transition-all flex items-center gap-1 cursor-pointer ${
              legendFilter === 'ACTIVE_NOW'
                ? 'bg-emerald-500 text-white shadow-xs'
                : 'bg-slate-800 text-emerald-400 hover:bg-slate-700'
            }`}
          >
            <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse"></span>
            Active Now ({activeNowCount})
          </button>
          <button
            onClick={() => setLegendFilter('SCHEDULED_LATER')}
            className={`px-2.5 py-1 rounded-lg font-extrabold text-[11px] transition-all flex items-center gap-1 cursor-pointer ${
              legendFilter === 'SCHEDULED_LATER'
                ? 'bg-amber-500 text-slate-950 shadow-xs'
                : 'bg-slate-800 text-amber-300 hover:bg-slate-700'
            }`}
          >
            <span className="w-2 h-2 rounded-full bg-amber-400"></span>
            Scheduled Later ({scheduledLaterCount})
          </button>
        </div>
      </div>

      {/* Map Engine Fallback Notice */}
      {googleEngineNotice && (
        <div className="px-4 py-2 bg-amber-50 dark:bg-amber-950/60 border-b border-amber-200 dark:border-amber-800/60 text-xs font-semibold text-amber-800 dark:text-amber-200 flex items-center justify-between gap-2">
          <span>{googleEngineNotice}</span>
          <button
            type="button"
            onClick={() => setGoogleEngineNotice(null)}
            className="text-amber-600 hover:text-amber-900 dark:text-amber-300 font-bold cursor-pointer"
          >
            Dismiss
          </button>
        </div>
      )}

      {/* Map Canvas Area (Isolated z-0 so it stays strictly in the background) */}
      <div
        className="relative w-full flex-1 min-h-[440px] overflow-hidden z-0 isolate"
        style={{ height: height === '100%' ? '100%' : height, minHeight: '420px' }}
      >
        {useGoogleMaps ? (
          /* GOOGLE MAPS ENGINE CANVAS */
          <div ref={homepageMapRef} className="w-full h-full relative z-0" style={{ zIndex: 0, minHeight: '420px' }} />
        ) : (
          /* OPENSTREETMAP LEAFLET ENGINE CANVAS */
          <MapContainer
            key="osm-homepage-map"
            center={leafletCenter}
            zoom={13}
            scrollWheelZoom={false}
            style={{ height: height === '100%' ? '100%' : height, minHeight: '420px', width: '100%', zIndex: 0 }}
          >
            <TileLayer
              url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
              attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
              maxZoom={19}
            />

            <LeafletMapRecenter center={leafletCenter} locations={locations} cityPolygonCoords={cityPolygonCoords} />

            {/* City Boundary Polygon Outline */}
            {cityPolygonCoords && (
              <Polygon
                positions={cityPolygonCoords}
                pathOptions={{
                  color: '#f59e0b',
                  fillColor: '#fbbf24',
                  fillOpacity: 0.18,
                  weight: 3.5,
                  dashArray: '6, 6',
                  lineCap: 'round',
                  lineJoin: 'round',
                }}
              />
            )}

            {/* Plot Searched Address / GPS Pin ONLY when explicitly requested via showPin */}
            {targetCenter?.showPin && (
              <Marker
                position={[targetCenter.lat, targetCenter.lng]}
                icon={LEAFLET_TARGET_PIN_ICON}
                zIndexOffset={50}
              >
                <Popup>
                  <div className="p-1 font-sans text-xs">
                    <strong className="text-slate-900 font-bold block">{targetCenter.label || 'Your Location'}</strong>
                    <span className="text-slate-500 text-[10px]">Centered Location Pin</span>
                  </div>
                </Popup>
              </Marker>
            )}

            {/* Plot Active Location Pins */}
            {activeLocationsList.length > 0 ? (
              activeLocationsList.map(({ location, schedules: locScheds }) => {
                const lat = location.latitude ?? BELLEVUE_CENTER.lat;
                const lng = location.longitude ?? BELLEVUE_CENTER.lng;
                const position: [number, number] = [lat, lng];

                const hasActiveNow = locScheds.some(s => getScheduleStatus(s, todayStr) === 'ACTIVE_NOW');
                const locStatus: ScheduleStatus = hasActiveNow ? 'ACTIVE_NOW' : 'SCHEDULED_LATER';

                if (legendFilter === 'ACTIVE_NOW' && locStatus !== 'ACTIVE_NOW') return null;
                if (legendFilter === 'SCHEDULED_LATER' && locStatus !== 'SCHEDULED_LATER') return null;

                const isSelected = locScheds.some(s => s.id === selectedScheduleId);
                const primaryTruck = trucks[locScheds[0]?.truckId];
                // Keep icon reference completely stable on click so Leaflet never tears down the marker DOM while opening Popup
                const icon = getLeafletTruckMarkerIcon(locStatus, false, primaryTruck?.logo);

                return (
                  <Marker
                    key={`osm-loc-${location.id}`}
                    ref={(markerInstance) => {
                      if (markerInstance) {
                        leafletMarkersRef.current[location.id] = markerInstance;
                        const el = markerInstance.getElement?.();
                        if (el) el.classList.toggle('cft-selected-map-pin', isSelected);
                      } else {
                        delete leafletMarkersRef.current[location.id];
                      }
                    }}
                    position={position}
                    icon={icon}
                    zIndexOffset={isSelected ? 500 : 200}
                    eventHandlers={{
                      click: (e) => {
                        setExpandedScheduleId(null);
                        if (onSelectScheduleRef.current && locScheds[0]) {
                          onSelectScheduleRef.current(locScheds[0].id);
                        }
                        try {
                          e.target.openPopup();
                        } catch {
                          // ignore
                        }
                      }
                    }}
                  >
                    <Popup
                      maxWidth={340}
                      minWidth={285}
                    >
                      {(() => {
                        const expandedSchedule = locScheds.find(s => s.id === expandedScheduleId);
                        const expandedTruck = expandedSchedule ? trucks[expandedSchedule.truckId] : null;

                        if (expandedSchedule && expandedTruck) {
                          const status = getScheduleStatus(expandedSchedule, todayStr);
                          return (
                            <div 
                              className="p-1 font-sans text-slate-900 dark:text-slate-100 select-none"
                              onClick={(e) => e.stopPropagation()}
                              onMouseDown={(e) => e.stopPropagation()}
                              onTouchStart={(e) => e.stopPropagation()}
                              onPointerDown={(e) => e.stopPropagation()}
                            >
                              {/* Back Button to return to Spot Roster */}
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  e.preventDefault();
                                  setExpandedScheduleId(null);
                                }}
                                className="w-full flex items-center justify-between text-xs font-bold text-indigo-600 dark:text-indigo-400 hover:text-indigo-800 bg-indigo-50 dark:bg-indigo-950/60 hover:bg-indigo-100 px-2.5 py-1.5 rounded-xl border border-indigo-200 dark:border-indigo-800 transition-colors mb-2 cursor-pointer group"
                              >
                                <span className="flex items-center gap-1.5">
                                  <ArrowLeft className="w-3.5 h-3.5 group-hover:-translate-x-0.5 transition-transform" />
                                  Back to Spot Trucks
                                </span>
                                <span className="text-[10px] bg-indigo-200 dark:bg-indigo-900 text-indigo-900 dark:text-indigo-200 font-black px-1.5 py-0.2 rounded-full">
                                  {locScheds.length} parked
                                </span>
                              </button>

                              {/* Spot Location Header */}
                              <div className="flex items-center justify-between gap-1 mb-2 px-0.5">
                                <div className="min-w-0">
                                  <div className="text-[10px] font-extrabold text-amber-600 dark:text-amber-400 uppercase tracking-wider truncate">
                                    📍 {location.zone || 'Bellevue Hub'}
                                  </div>
                                  <div className="text-xs font-black text-slate-900 dark:text-white truncate">
                                    {location.name}
                                  </div>
                                </div>
                                <span className="bg-amber-100 dark:bg-amber-950 text-amber-900 dark:text-amber-200 border border-amber-300 dark:border-amber-700 font-black text-[10px] px-2 py-0.5 rounded-full shrink-0 shadow-2xs">
                                  Spot #{expandedSchedule.spotNumber || 1}
                                </span>
                              </div>

                              {/* Hero Truck Cover Image with Logo Badge & Status */}
                              <div className="relative h-28 w-full rounded-2xl overflow-hidden bg-slate-900 shadow-sm mb-2.5">
                                <img
                                  src={getTruckCoverImage(expandedTruck)}
                                  alt={expandedTruck.name}
                                  className="w-full h-full object-cover"
                                />
                                <div className="absolute inset-0 bg-gradient-to-t from-slate-950/90 via-slate-950/30 to-transparent" />

                                <div className="absolute top-2 right-2">
                                  {status === 'ACTIVE_NOW' ? (
                                    <span className="bg-emerald-500 text-white text-[9px] font-black px-2 py-0.5 rounded-full shadow-sm flex items-center gap-1">
                                      <span className="w-1.5 h-1.5 rounded-full bg-white animate-pulse" />
                                      Serving Now
                                    </span>
                                  ) : (
                                    <span className="bg-amber-500 text-white text-[9px] font-black px-2 py-0.5 rounded-full shadow-sm flex items-center gap-1">
                                      <Clock className="w-2.5 h-2.5" />
                                      Scheduled Later
                                    </span>
                                  )}
                                </div>

                                <div className="absolute bottom-2 left-2 right-2 flex items-center gap-2">
                                  <img
                                    src={getTruckLogoImage(expandedTruck)}
                                    alt={expandedTruck.name}
                                    className="w-10 h-10 rounded-xl object-cover border-2 border-white shadow-md shrink-0 bg-white"
                                  />
                                  <div className="min-w-0 text-white drop-shadow">
                                    <h4 className="font-black text-xs leading-tight truncate">{expandedTruck.name}</h4>
                                    <p className="text-[10px] text-amber-300 font-bold truncate">{expandedTruck.cuisine || 'Gourmet Cuisine'}</p>
                                  </div>
                                </div>
                              </div>

                              {/* Serving Shift & Promotion badge */}
                              <div className="bg-slate-50 dark:bg-slate-800 p-2 rounded-xl border border-slate-200 dark:border-slate-700 space-y-1 mb-2.5 text-xs">
                                <div className="flex items-center justify-between text-[11px]">
                                  <span className="text-slate-500 dark:text-slate-400 flex items-center gap-1 font-semibold">
                                    <Clock className="w-3 h-3 text-indigo-500" /> Serving Shift:
                                  </span>
                                  <span className="font-black text-slate-900 dark:text-white">
                                    {expandedSchedule.startTime} - {expandedSchedule.endTime}
                                  </span>
                                </div>
                                {expandedTruck.promotionalBadge && (
                                  <div className="text-[10px] text-amber-800 dark:text-amber-200 bg-amber-100/80 dark:bg-amber-950/60 px-1.5 py-0.5 rounded font-bold flex items-center gap-1">
                                    <Tag className="w-3 h-3 text-amber-600" />
                                    <span className="truncate">{expandedTruck.promotionalBadge}</span>
                                  </div>
                                )}
                              </div>

                              {/* Interactive Action Buttons */}
                              <div className="space-y-1.5">
                                <div className="grid grid-cols-2 gap-1.5">
                                  <Link
                                    to={`/trucks/${expandedTruck.id}`}
                                    onClick={(e) => e.stopPropagation()}
                                    className="py-1.5 px-2 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl text-center font-bold text-xs shadow-xs transition-colors flex items-center justify-center gap-1"
                                  >
                                    <span>View Menu</span>
                                    <ExternalLink className="w-3 h-3" />
                                  </Link>
                                  <a
                                    href={`https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(`${location.name}, ${location.address}`)}`}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    onClick={(e) => e.stopPropagation()}
                                    className="py-1.5 px-2 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-200 rounded-xl font-bold text-xs transition-colors flex items-center justify-center gap-1 border border-slate-200 dark:border-slate-700"
                                  >
                                    <Navigation className="w-3 h-3 text-emerald-600" />
                                    <span>Directions</span>
                                  </a>
                                </div>
                                {onSelectShift && (
                                  <button
                                    type="button"
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      e.preventDefault();
                                      onSelectShift(expandedSchedule, expandedTruck, location);
                                    }}
                                    className="w-full py-1.5 px-3 bg-amber-500 hover:bg-amber-600 text-slate-950 font-black text-xs rounded-xl transition-all flex items-center justify-center gap-1.5 shadow-sm cursor-pointer hover:scale-[1.01]"
                                  >
                                    <Sparkles className="w-3.5 h-3.5" />
                                    <span>Inspect Event & Shift Details</span>
                                    <ChevronRight className="w-3.5 h-3.5" />
                                  </button>
                                )}
                              </div>
                            </div>
                          );
                        }

                        // Default Spot Roster View
                        return (
                          <div 
                            className="p-1 font-sans text-slate-900 dark:text-slate-100 select-none max-w-[300px]"
                            onClick={(e) => e.stopPropagation()}
                            onMouseDown={(e) => e.stopPropagation()}
                            onTouchStart={(e) => e.stopPropagation()}
                            onPointerDown={(e) => e.stopPropagation()}
                          >
                            <div className="flex items-center justify-between gap-1">
                              <div className="text-[10px] font-extrabold text-amber-600 uppercase tracking-wider truncate">
                                📍 {location.zone || 'Bellevue Hub'}
                              </div>
                              {onSelectLocation && (
                                <button
                                  type="button"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    e.preventDefault();
                                    onSelectLocation(location);
                                  }}
                                  className="text-[10px] font-black text-emerald-800 dark:text-emerald-300 bg-emerald-100 dark:bg-emerald-950 border border-emerald-300 dark:border-emerald-700 px-2 py-0.5 rounded-full hover:bg-emerald-200 cursor-pointer shrink-0 shadow-2xs"
                                  title="Open full spot hub in top layer modal overlay"
                                >
                                  🔍 Full Spot Modal
                                </button>
                              )}
                            </div>

                            <div className="text-sm font-black text-slate-900 dark:text-white mt-0.5 leading-tight truncate">
                              {location.name}
                            </div>
                            <div className="text-xs text-slate-600 dark:text-slate-400 mt-0.5 truncate">
                              {location.address}
                            </div>

                            <div className="mt-2 pt-2 border-t border-slate-200 dark:border-slate-700 space-y-1.5">
                              <div className="flex items-center justify-between text-xs font-bold text-slate-700 dark:text-slate-300">
                                <span>Food Trucks Here ({locScheds.length}):</span>
                                <span className="text-[10px] text-amber-600 dark:text-amber-400 font-extrabold">
                                  Scroll list ({locScheds.length})
                                </span>
                              </div>

                              {/* Scrollable container for bookings */}
                              <div className="max-h-48 overflow-y-auto space-y-1.5 pr-1 custom-scrollbar">
                                {locScheds.map(s => {
                                  const t = trucks[s.truckId];
                                  const status = getScheduleStatus(s, todayStr);
                                  const logoSrc = getTruckLogoImage(t);
                                  return (
                                    <div
                                      key={`popup-s-${s.id}`}
                                      onClick={(e) => {
                                        e.stopPropagation();
                                        e.preventDefault();
                                        setExpandedScheduleId(s.id);
                                      }}
                                      className="p-2 bg-slate-50 dark:bg-slate-800/80 hover:bg-amber-50/80 dark:hover:bg-amber-950/40 border border-slate-200 dark:border-slate-700 hover:border-amber-300 rounded-xl flex items-center gap-2.5 transition-all cursor-pointer group shadow-2xs"
                                      title="Click to view truck photo, menu & spot details"
                                    >
                                      <img
                                        src={logoSrc}
                                        alt={t?.name || 'Food Truck'}
                                        className="w-9 h-9 rounded-lg object-cover border border-slate-200 shrink-0 group-hover:scale-105 transition-transform"
                                      />
                                      <div className="min-w-0 flex-1">
                                        <div className="flex items-center justify-between gap-1">
                                          <span className="font-black text-xs text-slate-900 dark:text-white group-hover:text-amber-600 dark:group-hover:text-amber-400 transition-colors truncate">
                                            {t?.name || 'Food Truck'}
                                          </span>
                                          {status === 'ACTIVE_NOW' ? (
                                            <span className="bg-emerald-100 text-emerald-800 text-[9px] font-black px-1.5 py-0.5 rounded-full shrink-0">🟢 Active</span>
                                          ) : (
                                            <span className="bg-amber-100 text-amber-800 text-[9px] font-black px-1.5 py-0.5 rounded-full shrink-0">🟡 Later</span>
                                          )}
                                        </div>
                                        <div className="text-[11px] text-indigo-600 dark:text-indigo-400 font-bold truncate">
                                          {t?.cuisine || 'Gourmet Eats'}
                                        </div>
                                        <div className="flex items-center justify-between text-[10px] text-slate-500 font-medium mt-0.5">
                                          <span>⏰ {s.startTime} - {s.endTime}</span>
                                          <span className="text-amber-600 font-bold group-hover:underline flex items-center gap-0.5">
                                            Details <ChevronRight className="w-2.5 h-2.5" />
                                          </span>
                                        </div>
                                      </div>
                                    </div>
                                  );
                                })}
                              </div>
                            </div>

                            <div className="mt-2.5 flex items-center justify-between pt-1 border-t border-slate-100 dark:border-slate-800 text-xs">
                              <span className="text-[10px] text-slate-400 italic">Scroll list for all trucks</span>
                              <a
                                href={`https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(`${location.name}, ${location.address}`)}`}
                                target="_blank"
                                rel="noopener noreferrer"
                                onClick={(e) => e.stopPropagation()}
                                className="font-bold text-indigo-600 hover:underline"
                              >
                                Directions ↗
                              </a>
                            </div>
                          </div>
                        );
                      })()}
                    </Popup>
                  </Marker>
                );
              })
            ) : null}

            {/* Plot Unscheduled Hub & Ghost Location Pins when viewing ALL */}
            {legendFilter === 'ALL' &&
              (activeLocationsList.length > 0 ? unscheduledLocationsList : fallbackLocationsList).map(loc => {
                if (typeof loc.latitude !== 'number' || typeof loc.longitude !== 'number' || isNaN(loc.latitude) || isNaN(loc.longitude)) {
                  return null;
                }
                const position: [number, number] = [loc.latitude, loc.longitude];
                const icon = getLeafletTruckMarkerIcon('LOCATION_ONLY', false);
                const isGhostHub = Boolean(loc.isGhost || loc.managerUserId === 'GHOST_UNCLAIMED');

                return (
                  <Marker
                    key={`osm-hub-loc-${loc.id}`}
                    position={position}
                    icon={icon}
                  >
                    <Popup maxWidth={260}>
                      <div className="p-1.5 font-sans text-slate-900">
                        <div className="flex items-center justify-between gap-2">
                          <div className="text-[10px] font-extrabold text-slate-500 uppercase tracking-wider truncate">
                            {loc.zone || `${loc.city || 'Regional'} Hub`}
                          </div>
                          {isGhostHub && (
                            <span className="px-1.5 py-0.5 rounded-full bg-amber-100 text-amber-800 text-[9px] font-extrabold shrink-0">
                              Community Hub
                            </span>
                          )}
                        </div>
                        <div className="text-sm font-black text-slate-900 mt-0.5">
                          {loc.name}
                        </div>
                        <div className="text-xs text-slate-600 mt-0.5">
                          {loc.address}
                        </div>
                        {onSelectLocation && (
                          <button
                            type="button"
                            onClick={() => onSelectLocation(loc)}
                            className="mt-2 w-full py-1 px-2.5 rounded-lg bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border border-emerald-200 text-[11px] font-extrabold transition-colors cursor-pointer"
                          >
                            🔍 View Location Details
                          </button>
                        )}
                        <div className="mt-2 pt-2 border-t border-slate-200 text-xs text-slate-400 italic">
                          No food trucks currently parked at this location.
                        </div>
                      </div>
                    </Popup>
                  </Marker>
                );
              })}
          </MapContainer>
        )}

        {/* Floating Visual Map Legend Box */}
        {isLegendHidden ? (
          <button
            type="button"
            onClick={() => setIsLegendHidden(false)}
            className="absolute bottom-4 left-4 z-10 px-3 py-2 bg-white/95 dark:bg-slate-900/95 backdrop-blur-md rounded-2xl shadow-xl border border-slate-200 dark:border-slate-800 text-xs font-black text-slate-800 dark:text-slate-200 flex items-center gap-2 hover:bg-slate-100 transition-all cursor-pointer"
            title="Expand map legend"
          >
            <Eye className="w-4 h-4 text-amber-500" />
            <span>Show Legend</span>
          </button>
        ) : (
          <div className="absolute bottom-4 left-4 z-10 bg-white/95 dark:bg-slate-900/95 backdrop-blur-md rounded-2xl p-3.5 shadow-xl border border-slate-200/90 dark:border-slate-800 max-w-xs text-slate-800 dark:text-slate-200 animate-in fade-in space-y-2">
            <div className="flex items-center justify-between border-b border-slate-100 pb-2">
              <div className="flex items-center gap-1.5 font-black text-xs text-slate-900 dark:text-white uppercase tracking-wide">
                <Filter className="w-3.5 h-3.5 text-amber-500" />
                <span>Map Marker Legend</span>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setShowLegendModal(!showLegendModal)}
                  className="text-[10px] text-indigo-600 dark:text-indigo-400 font-bold hover:underline cursor-pointer"
                >
                  {showLegendModal ? 'Less' : 'Details'}
                </button>
                <button
                  type="button"
                  onClick={() => setIsLegendHidden(true)}
                  className="p-1 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                  title="Hide Map Legend"
                >
                  <EyeOff className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>

          <div className="space-y-2 text-xs">
            {/* Active Now Legend */}
            <div 
              onClick={() => setLegendFilter(legendFilter === 'ACTIVE_NOW' ? 'ALL' : 'ACTIVE_NOW')}
              className={`p-2 rounded-xl border flex items-center gap-2.5 transition-all cursor-pointer ${
                legendFilter === 'ACTIVE_NOW' ? 'bg-emerald-50 border-emerald-300 ring-2 ring-emerald-400' : 'bg-slate-50 border-slate-200 hover:bg-emerald-50/50'
              }`}
            >
              <div className="relative shrink-0">
                <div className="w-7 h-7 rounded-full bg-emerald-100 border-2 border-emerald-500 flex items-center justify-center font-bold text-xs text-emerald-700 shadow-xs">
                  🚚
                </div>
                <span className="absolute -top-1 -right-1 w-3 h-3 bg-emerald-500 rounded-full border-2 border-white animate-ping"></span>
                <span className="absolute -top-1 -right-1 w-3 h-3 bg-emerald-500 rounded-full border-2 border-white"></span>
              </div>
              <div className="leading-tight">
                <div className="font-extrabold text-emerald-950 flex items-center gap-1">
                  <span>Active Now</span>
                  <span className="text-[10px] bg-emerald-200 text-emerald-800 px-1.5 py-0.2 rounded-full font-black">
                    {activeNowCount}
                  </span>
                </div>
                <div className="text-[10px] text-slate-500 font-medium">Truck parked & serving food right now</div>
              </div>
            </div>

            {/* Scheduled Later Legend */}
            <div 
              onClick={() => setLegendFilter(legendFilter === 'SCHEDULED_LATER' ? 'ALL' : 'SCHEDULED_LATER')}
              className={`p-2 rounded-xl border flex items-center gap-2.5 transition-all cursor-pointer ${
                legendFilter === 'SCHEDULED_LATER' ? 'bg-amber-50 border-amber-300 ring-2 ring-amber-400' : 'bg-slate-50 border-slate-200 hover:bg-amber-50/50'
              }`}
            >
              <div className="w-7 h-7 rounded-full bg-amber-100 border-2 border-amber-500 flex items-center justify-center font-bold text-xs text-amber-700 shrink-0 shadow-xs">
                ⏰
              </div>
              <div className="leading-tight">
                <div className="font-extrabold text-amber-950 flex items-center gap-1">
                  <span>Scheduled Later</span>
                  <span className="text-[10px] bg-amber-200 text-amber-900 px-1.5 py-0.2 rounded-full font-black">
                    {scheduledLaterCount}
                  </span>
                </div>
                <div className="text-[10px] text-slate-500 font-medium">Opening during upcoming shift</div>
              </div>
            </div>

            {/* Extended Details overlay if expanded */}
            {showLegendModal && (
              <div className="pt-2 border-t border-slate-100 space-y-2 text-[11px] text-slate-600 animate-in fade-in">
                <div className="p-2 bg-slate-100 rounded-xl flex items-center gap-2">
                  <div className="w-6 h-6 rounded-full bg-rose-100 border-2 border-rose-500 flex items-center justify-center text-xs">
                    📍
                  </div>
                  <div>
                    <div className="font-bold text-slate-900">Standard Location Hub</div>
                    <div className="text-[10px] text-slate-500">Bellevue food truck pad without shift today</div>
                  </div>
                </div>
                <div className="p-2 bg-indigo-50/80 rounded-xl text-indigo-900 text-[10px] font-medium flex items-center gap-1.5">
                  <Sparkles className="w-3.5 h-3.5 text-indigo-600 shrink-0" />
                  <span>Pins show official food truck logos & icons directly on the map! ({useGoogleMaps ? 'Google Maps' : 'OpenStreetMap'})</span>
                </div>
              </div>
            )}
          </div>
        </div>
        )}

        {/* Fallback Loading Overlay (Only if Google Maps is active and loading) */}
        {useGoogleMaps && !mapLoaded && !mapError && (
          <div className="absolute inset-0 bg-slate-100 flex flex-col items-center justify-center p-6 text-center space-y-3 z-20">
            <RefreshCw className="w-8 h-8 text-amber-500 animate-spin" />
            <p className="text-xs font-bold text-slate-700">Loading Interactive Bellevue Map...</p>
          </div>
        )}

        {/* Error Container */}
        {mapError && (
          <div className="absolute inset-0 bg-slate-50 flex flex-col items-center justify-center p-6 text-center space-y-3 z-20">
            <MapPin className="w-10 h-10 text-rose-500" />
            <h4 className="text-sm font-bold text-slate-900">{mapError}</h4>
            <p className="text-xs text-slate-500 max-w-sm">
              Please check your API Key configuration or refresh the page.
            </p>
          </div>
        )}
      </div>

      {/* Clean compact map container bottom */}
    </div>
  );
}
