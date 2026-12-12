import React, { useState, useEffect, useMemo, useRef } from 'react';
import { MapContainer, TileLayer, Marker, Popup, CircleMarker, Tooltip, useMap } from 'react-leaflet';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import {
  Flame,
  Compass,
  Maximize2,
  Eye,
  EyeOff,
  Clock
} from 'lucide-react';
import { Location } from '../../types';
import { QrScanEvent, QrLocationStat } from '../../services/qrAnalyticsService';

// Safely patch Leaflet's DomUtil.getPosition to prevent "_leaflet_pos" undefined errors during zoom transitions/unmounts
if (L && L.DomUtil) {
  L.DomUtil.getPosition = function (el: any) {
    if (!el) {
      return new L.Point(0, 0);
    }
    try {
      return el._leaflet_pos || new L.Point(0, 0);
    } catch (_) {
      return new L.Point(0, 0);
    }
  };
}

export interface QrScanGeospatialMapProps {
  scans: QrScanEvent[];
  locations: Location[];
  topLocations: QrLocationStat[];
  totalScans?: number;
  activePosterTitle?: string;
  onSelectLocation?: (locationId: string) => void;
}

export interface MappedScanSpot {
  locationId: string;
  name: string;
  address: string;
  lat: number;
  lng: number;
  scanCount: number;
  latestScan: string;
  presetCounts: Record<string, number>;
  posterCounts: Record<string, number>;
  geoSourceCounts: Record<string, number>;
  isRegisteredVenue: boolean;
}

type OpenMapProviderKey = 'osm_standard' | 'esri_street' | 'esri_satellite' | 'opentopo';
type GeoSourceFilterKey = 'all' | 'device_gps' | 'saved_foodie_gps' | 'active_shift' | 'assigned_location';

const GEO_SOURCE_LABELS: Record<string, { label: string; icon: string; badgeClass: string }> = {
  device_gps: {
    label: 'Customer Live Device GPS',
    icon: '📡',
    badgeClass: 'bg-sky-500/20 text-sky-300 border-sky-500/30'
  },
  saved_foodie_gps: {
    label: 'Saved Foodie / Locations GPS Search',
    icon: '🧑‍🍳',
    badgeClass: 'bg-pink-500/20 text-pink-300 border-pink-500/30'
  },
  active_shift: {
    label: 'Active Truck Shift Schedule',
    icon: '🚚',
    badgeClass: 'bg-emerald-500/20 text-emerald-300 border-emerald-500/30'
  },
  assigned_location: {
    label: 'Assigned Poster Venue',
    icon: '📌',
    badgeClass: 'bg-amber-500/20 text-amber-300 border-amber-500/30'
  },
  ip_geolocation: {
    label: 'Edge IP Geolocation',
    icon: '🌐',
    badgeClass: 'bg-purple-500/20 text-purple-300 border-purple-500/30'
  }
};

const OPEN_MAP_PROVIDERS: Record<
  OpenMapProviderKey,
  {
    label: string;
    shortLabel: string;
    url: string;
    attribution: string;
    maxZoom: number;
  }
> = {
  osm_standard: {
    label: 'OpenStreetMap Standard',
    shortLabel: 'OpenStreetMap',
    url: 'https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png',
    attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors',
    maxZoom: 19
  },
  esri_street: {
    label: 'Esri World Street Map',
    shortLabel: 'Esri Street',
    url: 'https://server.arcgisonline.com/ArcGIS/rest/services/World_Street_Map/MapServer/tile/{z}/{y}/{x}',
    attribution: 'Tiles &copy; Esri &mdash; Source: Esri, DeLorme, NAVTEQ, USGS, Intermap',
    maxZoom: 19
  },
  esri_satellite: {
    label: 'Esri World Imagery (Satellite)',
    shortLabel: 'Satellite',
    url: 'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}',
    attribution: 'Tiles &copy; Esri &mdash; Source: Esri, Maxar, Earthstar Geographics',
    maxZoom: 19
  },
  opentopo: {
    label: 'OpenTopoMap Terrain',
    shortLabel: 'Terrain',
    url: 'https://{s}.tile.opentopomap.org/{z}/{x}/{y}.png',
    attribution: 'Map data: &copy; OpenStreetMap contributors, SRTM | Map style: &copy; OpenTopoMap',
    maxZoom: 17
  }
};

// Default Pacific Northwest hub coordinates
const KNOWN_HUB_COORDS: Record<string, { lat: number; lng: number; address: string }> = {
  'loc-bellevue': { lat: 47.6101, lng: -122.2015, address: 'Bellevue Downtown Park & Plaza, Bellevue, WA' },
  'loc-redmond': { lat: 47.674, lng: -122.1215, address: 'Redmond Town Center Hub, Redmond, WA' },
  'loc-kirkland': { lat: 47.6769, lng: -122.206, address: 'Kirkland Marina Park Waterfront, Kirkland, WA' },
  'loc-spring': { lat: 47.622, lng: -122.167, address: 'Spring District Transit Plaza, Bellevue, WA' },
  'loc-counter': { lat: 47.6132, lng: -122.1965, address: 'Food Truck Service Window Counter, Bellevue, WA' },
  'seattle': { lat: 47.6062, lng: -122.3321, address: 'South Lake Union / Downtown Seattle, WA' },
  'bellevue': { lat: 47.6101, lng: -122.2015, address: 'Bellevue Downtown Core, Bellevue, WA' },
  'redmond': { lat: 47.674, lng: -122.1215, address: 'Redmond Commercial Hub, Redmond, WA' },
  'kirkland': { lat: 47.6769, lng: -122.206, address: 'Kirkland Urban & Waterfront, Kirkland, WA' },
  'renton': { lat: 47.4829, lng: -122.2171, address: 'Renton Landing Plaza, Renton, WA' },
  'tacoma': { lat: 47.2529, lng: -122.4443, address: 'Tacoma Commerce Hub, Tacoma, WA' },
  'bothell': { lat: 47.7601, lng: -122.2054, address: 'Bothell Main Street Lot, Bothell, WA' },
  'lynnwood': { lat: 47.8209, lng: -122.3151, address: 'Lynnwood City Center, Lynnwood, WA' },
  'issaquah': { lat: 47.5301, lng: -122.0326, address: 'Issaquah Commons Hub, Issaquah, WA' }
};

function getDeterministicOffset(seed: string): { dLat: number; dLng: number } {
  let hash = 0;
  for (let i = 0; i < seed.length; i++) {
    hash = (hash << 5) - hash + seed.charCodeAt(i);
    hash |= 0;
  }
  const angle = ((Math.abs(hash) % 360) * Math.PI) / 180;
  const radius = 0.004 + ((Math.abs(hash >> 4) % 100) / 100) * 0.018;
  return {
    dLat: Math.sin(angle) * radius,
    dLng: Math.cos(angle) * radius * 1.3
  };
}

function createHotspotPinIcon(scanCount: number, isSelected: boolean): L.DivIcon {
  const isHighHeat = scanCount >= 10;
  const isMedHeat = scanCount >= 3;
  const isZero = scanCount === 0;

  const bgGradient = isZero
    ? 'linear-gradient(135deg, #334155, #1e293b)'
    : isHighHeat
    ? 'linear-gradient(135deg, #ef4444, #d97706)'
    : isMedHeat
    ? 'linear-gradient(135deg, #f59e0b, #d97706)'
    : 'linear-gradient(135deg, #10b981, #059669)';

  const borderColor = isSelected ? '#fef08a' : '#ffffff';
  const scale = isSelected ? 1.15 : 1;

  return L.divIcon({
    className: 'custom-qr-hotspot-icon',
    html: `
      <div style="
        position: relative;
        transform: scale(${scale});
        transition: transform 0.2s ease;
        display: flex;
        align-items: center;
        justify-content: center;
      ">
        ${
          scanCount > 0
            ? `<div style="
                position: absolute;
                width: 44px;
                height: 44px;
                border-radius: 9999px;
                background: ${isHighHeat ? 'rgba(239,68,68,0.28)' : 'rgba(245,158,11,0.28)'};
                border: 1.5px solid ${isHighHeat ? 'rgba(239,68,68,0.6)' : 'rgba(245,158,11,0.6)'};
              "></div>`
            : ''
        }
        <div style="
          position: relative;
          min-width: 34px;
          height: 30px;
          padding: 0 8px;
          border-radius: 9999px;
          background: ${bgGradient};
          border: 2.5px solid ${borderColor};
          box-shadow: 0 6px 16px rgba(0,0,0,0.45);
          display: flex;
          align-items: center;
          justify-content: center;
          gap: 3px;
          color: #ffffff;
          font-weight: 900;
          font-size: 11px;
          font-family: system-ui, -apple-system, sans-serif;
          white-space: nowrap;
        ">
          <span>${scanCount > 0 ? '🔥' : '📍'}</span>
          <span>${scanCount}</span>
        </div>
      </div>
    `,
    iconSize: [44, 44],
    iconAnchor: [22, 22]
  });
}

// Controller component that fixes Leaflet sizing inside drawers/tabs and flies to selected spots
const MapViewportController: React.FC<{
  spots: MappedScanSpot[];
  selectedSpot: MappedScanSpot | null;
  fitTrigger: number;
}> = ({ spots, selectedSpot, fitTrigger }) => {
  const map = useMap();
  const prevFitTriggerRef = useRef<number>(-1);
  const prevSpotCountRef = useRef<number>(-1);

  useEffect(() => {
    if (!map) return;
    const container = map.getContainer();

    const safeInvalidate = () => {
      try {
        map.invalidateSize({ animate: false });
      } catch (_) {}
    };

    safeInvalidate();
    const t1 = setTimeout(safeInvalidate, 80);
    const t2 = setTimeout(safeInvalidate, 280);
    const t3 = setTimeout(safeInvalidate, 650);

    let observer: ResizeObserver | null = null;
    if (typeof ResizeObserver !== 'undefined' && container) {
      observer = new ResizeObserver(() => {
        requestAnimationFrame(safeInvalidate);
      });
      observer.observe(container);
    }

    return () => {
      clearTimeout(t1);
      clearTimeout(t2);
      clearTimeout(t3);
      if (observer) observer.disconnect();
    };
  }, [map]);

  useEffect(() => {
    if (!map || spots.length === 0) return;

    const shouldFit =
      prevFitTriggerRef.current !== fitTrigger || prevSpotCountRef.current !== spots.length;

    if (!shouldFit) return;
    prevFitTriggerRef.current = fitTrigger;
    prevSpotCountRef.current = spots.length;

    try {
      map.invalidateSize({ animate: false });
      if (spots.length === 1) {
        map.setView([spots[0].lat, spots[0].lng], 14, { animate: true });
      } else {
        const bounds = L.latLngBounds(spots.map((s) => [s.lat, s.lng] as [number, number]));
        map.fitBounds(bounds, { padding: [48, 48], maxZoom: 14, animate: true });
      }
    } catch (_) {}
  }, [map, spots, fitTrigger]);

  useEffect(() => {
    if (!map || !selectedSpot) return;
    try {
      map.flyTo([selectedSpot.lat, selectedSpot.lng], Math.max(map.getZoom(), 13), {
        duration: 0.65
      });
    } catch (_) {}
  }, [map, selectedSpot?.locationId]);

  return null;
};

export const QrScanGeospatialMap: React.FC<QrScanGeospatialMapProps> = ({
  scans,
  locations,
  topLocations,
  totalScans = 0,
  activePosterTitle,
  onSelectLocation
}) => {
  const [provider, setProvider] = useState<OpenMapProviderKey>('osm_standard');
  const [geoSourceFilter, setGeoSourceFilter] = useState<GeoSourceFilterKey>('all');
  const [showHeatGlow, setShowHeatGlow] = useState<boolean>(true);
  const [showAllVenues, setShowAllVenues] = useState<boolean>(true);
  const [selectedSpot, setSelectedSpot] = useState<MappedScanSpot | null>(null);
  const [fitTrigger, setFitTrigger] = useState<number>(0);

  const defaultCenter: [number, number] = [47.6101, -122.2015];

  // Filter scans by selected GPS Attribution Source if filtered
  const filteredScans = useMemo(() => {
    if (geoSourceFilter === 'all') return scans;
    return scans.filter((s) => {
      const src = s.geoSource || 'ip_geolocation';
      if (geoSourceFilter === 'device_gps') {
        return src === 'device_gps' || src === 'ip_geolocation';
      }
      return src === geoSourceFilter;
    });
  }, [scans, geoSourceFilter]);

  // Build unified geospatial hotspots from direct scan GPS, assigned venues, active shifts, and registered locations
  const mapSpots = useMemo(() => {
    const spotMap = new Map<string, MappedScanSpot>();

    const resolveCoordinates = (
      scanLat?: number,
      scanLng?: number,
      locId?: string,
      locName?: string
    ): { lat: number; lng: number; resolvedName: string; resolvedAddress: string; isRegistered: boolean } => {
      // 0. Direct GPS Coordinates recorded on the scan event itself (Device GPS, Active Shift, or Assigned Venue)
      if (
        typeof scanLat === 'number' &&
        typeof scanLng === 'number' &&
        !Number.isNaN(scanLat) &&
        !Number.isNaN(scanLng) &&
        scanLat !== 0
      ) {
        const matchedVenue = locId ? locations.find((l) => l.id === locId) : undefined;
        return {
          lat: scanLat,
          lng: scanLng,
          resolvedName: matchedVenue?.name || locName || 'Live GPS Scan Coordinate',
          resolvedAddress:
            matchedVenue?.address ||
            `GPS Coordinate [${scanLat.toFixed(4)}, ${scanLng.toFixed(4)}]`,
          isRegistered: Boolean(matchedVenue)
        };
      }

      // 1. Direct match by location ID in Firestore locations
      if (locId) {
        const byId = locations.find((l) => l.id === locId);
        if (byId && typeof byId.latitude === 'number' && typeof byId.longitude === 'number' && byId.latitude !== 0) {
          return {
            lat: byId.latitude,
            lng: byId.longitude,
            resolvedName: byId.name,
            resolvedAddress: byId.address || `${byId.zone || 'Bellevue'}, WA`,
            isRegistered: true
          };
        }
      }

      // 2. Match by location name in Firestore locations
      if (locName) {
        const cleanName = locName.trim().toLowerCase();
        const byName = locations.find(
          (l) =>
            l.name &&
            (l.name.toLowerCase() === cleanName ||
              cleanName.includes(l.name.toLowerCase()) ||
              l.name.toLowerCase().includes(cleanName))
        );
        if (byName && typeof byName.latitude === 'number' && typeof byName.longitude === 'number' && byName.latitude !== 0) {
          return {
            lat: byName.latitude,
            lng: byName.longitude,
            resolvedName: byName.name,
            resolvedAddress: byName.address || `${byName.zone || 'Bellevue'}, WA`,
            isRegistered: true
          };
        }
      }

      // 3. Match known hub IDs or city keywords
      if (locId && KNOWN_HUB_COORDS[locId]) {
        const hub = KNOWN_HUB_COORDS[locId];
        return {
          lat: hub.lat,
          lng: hub.lng,
          resolvedName: locName || 'Bellevue Downtown Plaza Hub',
          resolvedAddress: hub.address,
          isRegistered: false
        };
      }

      const searchStr = `${locId || ''} ${locName || ''}`.toLowerCase();
      for (const [key, hub] of Object.entries(KNOWN_HUB_COORDS)) {
        if (searchStr.includes(key)) {
          const offset = getDeterministicOffset(locName || locId || key);
          return {
            lat: hub.lat + offset.dLat * 0.25,
            lng: hub.lng + offset.dLng * 0.25,
            resolvedName: locName || 'Physical QR Scan Hub',
            resolvedAddress: hub.address,
            isRegistered: false
          };
        }
      }

      // 4. Use first valid registered location as anchor with deterministic offset
      const validLocs = locations.filter(
        (l) => typeof l.latitude === 'number' && typeof l.longitude === 'number' && l.latitude !== 0
      );
      const baseLat = validLocs[0]?.latitude || defaultCenter[0];
      const baseLng = validLocs[0]?.longitude || defaultCenter[1];
      const offset = getDeterministicOffset(locName || locId || 'default-qr-spot');

      return {
        lat: baseLat + offset.dLat,
        lng: baseLng + offset.dLng,
        resolvedName: locName || 'Service Window QR Sign',
        resolvedAddress: validLocs[0]?.address || 'Bellevue / Greater Seattle Metro Hub, WA',
        isRegistered: false
      };
    };

    // Step A: Aggregate from individual scan telemetry records
    filteredScans.forEach((scan) => {
      const hasDirectGps =
        typeof scan.latitude === 'number' &&
        typeof scan.longitude === 'number' &&
        !Number.isNaN(scan.latitude) &&
        !Number.isNaN(scan.longitude);

      const groupKey =
        scan.locationId && scan.locationId !== 'unassigned'
          ? scan.locationId
          : hasDirectGps
          ? `gps_${scan.latitude!.toFixed(3)}_${scan.longitude!.toFixed(3)}`
          : `spot_${(scan.locationName || scan.posterTitle || 'service_window').toLowerCase().replace(/[^a-z0-9]/g, '_')}`;

      const coords = resolveCoordinates(
        scan.latitude,
        scan.longitude,
        scan.locationId,
        scan.locationName || scan.posterTitle
      );

      const existing = spotMap.get(groupKey) || {
        locationId: groupKey,
        name: scan.locationName || coords.resolvedName,
        address: coords.resolvedAddress,
        lat: coords.lat,
        lng: coords.lng,
        scanCount: 0,
        latestScan: scan.timestamp,
        presetCounts: {},
        posterCounts: {},
        geoSourceCounts: {},
        isRegisteredVenue: coords.isRegistered
      };

      existing.scanCount += 1;
      if (new Date(scan.timestamp) > new Date(existing.latestScan)) {
        existing.latestScan = scan.timestamp;
      }

      const preset = scan.presetType || 'menu';
      existing.presetCounts[preset] = (existing.presetCounts[preset] || 0) + 1;

      if (scan.posterTitle) {
        existing.posterCounts[scan.posterTitle] = (existing.posterCounts[scan.posterTitle] || 0) + 1;
      }

      const gSrc = scan.geoSource || 'ip_geolocation';
      existing.geoSourceCounts[gSrc] = (existing.geoSourceCounts[gSrc] || 0) + 1;

      spotMap.set(groupKey, existing);
    });

    // Step B: Merge topLocations summary when viewing all sources
    if (geoSourceFilter === 'all') {
      topLocations.forEach((topLoc) => {
        const key =
          topLoc.locationId && topLoc.locationId !== 'unassigned'
            ? topLoc.locationId
            : `spot_${(topLoc.locationName || 'service_window').toLowerCase().replace(/[^a-z0-9]/g, '_')}`;

        const existing = spotMap.get(key);
        if (existing) {
          if (topLoc.count > existing.scanCount) {
            existing.scanCount = topLoc.count;
          }
        } else if (topLoc.count > 0) {
          const coords = resolveCoordinates(topLoc.latitude, topLoc.longitude, topLoc.locationId, topLoc.locationName);
          spotMap.set(key, {
            locationId: key,
            name: topLoc.locationName || coords.resolvedName,
            address: coords.resolvedAddress,
            lat: coords.lat,
            lng: coords.lng,
            scanCount: topLoc.count,
            latestScan: new Date().toISOString(),
            presetCounts: { menu: topLoc.count },
            posterCounts: activePosterTitle ? { [activePosterTitle]: topLoc.count } : {},
            geoSourceCounts: { [topLoc.geoSource || 'active_shift']: topLoc.count },
            isRegisteredVenue: coords.isRegistered
          });
        }
      });

      const currentSum = Array.from(spotMap.values()).reduce((sum, s) => sum + s.scanCount, 0);
      if (totalScans > currentSum && spotMap.size === 0) {
        const coords = resolveCoordinates(
          undefined,
          undefined,
          locations[0]?.id,
          activePosterTitle || locations[0]?.name || 'Service Window Counter'
        );
        spotMap.set('primary-poster-hotspot', {
          locationId: 'primary-poster-hotspot',
          name: activePosterTitle ? `${activePosterTitle} (Active Hotspot)` : coords.resolvedName,
          address: coords.resolvedAddress,
          lat: coords.lat,
          lng: coords.lng,
          scanCount: totalScans,
          latestScan: new Date().toISOString(),
          presetCounts: { menu: totalScans },
          posterCounts: activePosterTitle ? { [activePosterTitle]: totalScans } : {},
          geoSourceCounts: { active_shift: totalScans },
          isRegisteredVenue: coords.isRegistered
        });
      }
    }

    // Step C: Optionally include registered physical truck locations so the map always shows real venue pins
    if (showAllVenues) {
      locations
        .filter((l) => !l.isArchived && typeof l.latitude === 'number' && typeof l.longitude === 'number' && l.latitude !== 0)
        .slice(0, 18)
        .forEach((loc) => {
          const alreadyMapped = Array.from(spotMap.values()).some(
            (s) =>
              s.locationId === loc.id ||
              s.name.toLowerCase() === loc.name.toLowerCase() ||
              (Math.abs(s.lat - loc.latitude!) < 0.0005 && Math.abs(s.lng - loc.longitude!) < 0.0005)
          );
          if (!alreadyMapped) {
            spotMap.set(loc.id, {
              locationId: loc.id,
              name: loc.name,
              address: loc.address || `${loc.zone || 'Bellevue'}, WA`,
              lat: loc.latitude!,
              lng: loc.longitude!,
              scanCount: 0,
              latestScan: '',
              presetCounts: {},
              posterCounts: {},
              geoSourceCounts: {},
              isRegisteredVenue: true
            });
          }
        });
    }

    return Array.from(spotMap.values()).sort((a, b) => b.scanCount - a.scanCount);
  }, [filteredScans, locations, topLocations, totalScans, activePosterTitle, showAllVenues, geoSourceFilter]);

  useEffect(() => {
    if (mapSpots.length > 0) {
      setSelectedSpot((prev) => {
        if (prev) {
          const updated = mapSpots.find((s) => s.locationId === prev.locationId);
          if (updated) return updated;
        }
        return mapSpots[0];
      });
    } else {
      setSelectedSpot(null);
    }
  }, [mapSpots]);

  const activeScanHotspots = mapSpots.filter((s) => s.scanCount > 0);
  const totalMappedScans =
    geoSourceFilter === 'all'
      ? Math.max(totalScans, activeScanHotspots.reduce((acc, s) => acc + s.scanCount, 0))
      : activeScanHotspots.reduce((acc, s) => acc + s.scanCount, 0);
  const maxSpotScans = Math.max(...mapSpots.map((s) => s.scanCount), 1);
  const activeTileConfig = OPEN_MAP_PROVIDERS[provider];

  return (
    <div className="bg-slate-900 border border-slate-800 rounded-3xl p-6 shadow-2xl space-y-5 text-white">
      {/* Header & Map Engine Controls */}
      <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-4 pb-4 border-b border-slate-800">
        <div className="flex items-center space-x-3">
          <div className="p-2.5 bg-amber-500/10 text-amber-400 rounded-2xl border border-amber-500/20">
            <Flame className="w-5 h-5" />
          </div>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h3 className="font-extrabold text-base text-white">
                Geospatial Physical QR Scan Heat Map
              </h3>
              <span className="px-2 py-0.5 bg-emerald-500/15 text-emerald-300 border border-emerald-500/30 rounded-full text-[10px] font-black uppercase flex items-center space-x-1">
                <Compass className="w-3 h-3 text-emerald-400" />
                <span>{activeTileConfig.shortLabel} Engine</span>
              </span>
            </div>
            <p className="text-xs text-slate-400 mt-0.5">
              Powered by 3-mode GPS resolution: Customer Device/IP GPS, Poster Assigned Venues &amp; Active Truck Shift Schedules
            </p>
          </div>
        </div>

        {/* Map Layer & Engine Controls */}
        <div className="flex flex-wrap items-center gap-2 text-xs">
          {/* Open-Source Tile Provider Selector */}
          <div className="flex items-center bg-slate-950 border border-slate-800 rounded-xl p-1 gap-1">
            {(Object.keys(OPEN_MAP_PROVIDERS) as OpenMapProviderKey[]).map((key) => (
              <button
                key={key}
                type="button"
                onClick={() => setProvider(key)}
                className={`px-2.5 py-1 rounded-lg text-[11px] font-bold transition cursor-pointer ${
                  provider === key
                    ? 'bg-amber-500 text-slate-950 font-black shadow-xs'
                    : 'text-slate-400 hover:text-white'
                }`}
                title={OPEN_MAP_PROVIDERS[key].label}
              >
                {OPEN_MAP_PROVIDERS[key].shortLabel}
              </button>
            ))}
          </div>

          {/* Toggle Heat Glow */}
          <button
            type="button"
            onClick={() => setShowHeatGlow((prev) => !prev)}
            className={`px-3 py-1.5 rounded-xl text-[11px] font-bold border transition cursor-pointer flex items-center space-x-1.5 ${
              showHeatGlow
                ? 'bg-amber-500/15 text-amber-300 border-amber-500/40'
                : 'bg-slate-950 text-slate-400 border-slate-800 hover:text-white'
            }`}
            title="Toggle thermal heat rings"
          >
            <Flame className="w-3.5 h-3.5 text-amber-400" />
            <span>Heat Glow: {showHeatGlow ? 'ON' : 'OFF'}</span>
          </button>

          {/* Toggle All Truck Locations */}
          <button
            type="button"
            onClick={() => setShowAllVenues((prev) => !prev)}
            className={`px-3 py-1.5 rounded-xl text-[11px] font-bold border transition cursor-pointer flex items-center space-x-1.5 ${
              showAllVenues
                ? 'bg-emerald-500/15 text-emerald-300 border-emerald-500/40'
                : 'bg-slate-950 text-slate-400 border-slate-800 hover:text-white'
            }`}
            title="Show or hide registered truck spots with 0 scans"
          >
            {showAllVenues ? <Eye className="w-3.5 h-3.5" /> : <EyeOff className="w-3.5 h-3.5" />}
            <span>Venues</span>
          </button>

          {/* Recenter / Fit Bounds Button */}
          <button
            type="button"
            onClick={() => setFitTrigger((c) => c + 1)}
            className="px-3 py-1.5 bg-slate-950 hover:bg-slate-800 text-slate-200 border border-slate-800 rounded-xl text-[11px] font-bold transition cursor-pointer flex items-center space-x-1.5"
            title="Fit map to all scan hotspots"
          >
            <Maximize2 className="w-3.5 h-3.5 text-amber-400" />
            <span>Fit All</span>
          </button>
        </div>
      </div>

      {/* Summary Telemetry & 3-Mode GPS Attribution Filter Strip */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 px-4 py-2.5 bg-slate-950 border border-slate-800/90 rounded-2xl text-xs">
        <div className="flex flex-wrap items-center gap-2">
          <span className="px-2.5 py-1 bg-amber-500/15 text-amber-300 border border-amber-500/30 rounded-full font-black text-[11px]">
            🔥 {activeScanHotspots.length} Active Scan {activeScanHotspots.length === 1 ? 'Hotspot' : 'Hotspots'}
          </span>
          <span className="px-2.5 py-1 bg-emerald-500/15 text-emerald-300 border border-emerald-500/30 rounded-full font-black text-[11px]">
            📊 {totalMappedScans} Physical Scans
          </span>

          {/* Multi-Mode GPS Attribution Filter Buttons */}
          <div className="flex flex-wrap items-center bg-slate-900 border border-slate-800 rounded-xl p-0.5 gap-1">
            {[
              { id: 'all', label: '🌐 All GPS Modes' },
              { id: 'device_gps', label: '📡 Device GPS' },
              { id: 'saved_foodie_gps', label: '🧑‍🍳 Foodie / Search GPS' },
              { id: 'active_shift', label: '🚚 Active Shift' },
              { id: 'assigned_location', label: '📌 Assigned Venue' }
            ].map((mode) => (
              <button
                key={mode.id}
                type="button"
                onClick={() => setGeoSourceFilter(mode.id as GeoSourceFilterKey)}
                className={`px-2 py-1 rounded-lg text-[10px] font-bold transition cursor-pointer ${
                  geoSourceFilter === mode.id
                    ? 'bg-amber-500 text-slate-950 font-black'
                    : 'text-slate-400 hover:text-white'
                }`}
              >
                {mode.label}
              </button>
            ))}
          </div>
        </div>

        {/* Heat Intensity Legend */}
        <div className="flex items-center space-x-3 text-[11px] font-bold text-slate-300">
          <span className="text-slate-400">Thermal Scale:</span>
          <span className="flex items-center space-x-1">
            <span className="w-2.5 h-2.5 rounded-full bg-emerald-500 inline-block" />
            <span>1–2</span>
          </span>
          <span className="flex items-center space-x-1">
            <span className="w-2.5 h-2.5 rounded-full bg-amber-500 inline-block" />
            <span>3–9</span>
          </span>
          <span className="flex items-center space-x-1">
            <span className="w-2.5 h-2.5 rounded-full bg-rose-500 inline-block" />
            <span>10+ Peak</span>
          </span>
        </div>
      </div>

      {/* Interactive Open-Source Map Canvas */}
      <div className="relative w-full h-[430px] rounded-2xl overflow-hidden border border-slate-800 shadow-inner z-0 isolate">
        <MapContainer
          center={
            mapSpots.length > 0
              ? [mapSpots[0].lat, mapSpots[0].lng]
              : defaultCenter
          }
          zoom={12}
          scrollWheelZoom={true}
          style={{ width: '100%', height: '100%', backgroundColor: '#0f172a', zIndex: 0 }}
        >
          <TileLayer
            key={provider}
            attribution={activeTileConfig.attribution}
            url={activeTileConfig.url}
            maxZoom={activeTileConfig.maxZoom}
          />

          <MapViewportController
            spots={mapSpots}
            selectedSpot={selectedSpot}
            fitTrigger={fitTrigger}
          />

          {/* Plot Multi-Ring Thermal Heat Glow & Hotspot Pins */}
          {mapSpots.map((spot) => {
            const intensityRatio = spot.scanCount > 0 ? Math.min(1, spot.scanCount / Math.max(maxSpotScans, 5)) : 0;
            const outerRadius = spot.scanCount > 0 ? Math.min(62, Math.max(24, 20 + spot.scanCount * 5)) : 10;
            const innerRadius = spot.scanCount > 0 ? Math.min(34, Math.max(14, 10 + spot.scanCount * 2.8)) : 6;
            const isSelected = selectedSpot?.locationId === spot.locationId;

            return (
              <React.Fragment key={spot.locationId}>
                {/* Outer Thermal Heat Halo */}
                {showHeatGlow && spot.scanCount > 0 && (
                  <CircleMarker
                    center={[spot.lat, spot.lng]}
                    radius={outerRadius}
                    pathOptions={{
                      color: spot.scanCount >= 10 ? '#ef4444' : '#f59e0b',
                      fillColor: spot.scanCount >= 10 ? '#ef4444' : '#f59e0b',
                      fillOpacity: 0.18 + intensityRatio * 0.15,
                      weight: 1.5,
                      dashArray: '4, 4'
                    }}
                  />
                )}

                {/* Inner High-Density Thermal Core */}
                {showHeatGlow && spot.scanCount > 0 && (
                  <CircleMarker
                    center={[spot.lat, spot.lng]}
                    radius={innerRadius}
                    pathOptions={{
                      color: spot.scanCount >= 10 ? '#dc2626' : '#d97706',
                      fillColor: spot.scanCount >= 10 ? '#ef4444' : '#f59e0b',
                      fillOpacity: 0.38 + intensityRatio * 0.22,
                      weight: 2
                    }}
                  >
                    <Tooltip direction="top" offset={[0, -14]} opacity={0.95}>
                      <div className="font-sans text-xs font-bold text-slate-900">
                        {spot.name}: {spot.scanCount} {spot.scanCount === 1 ? 'scan' : 'scans'}
                      </div>
                    </Tooltip>
                  </CircleMarker>
                )}

                {/* Interactive Pin Marker with Live Scan Badge */}
                <Marker
                  position={[spot.lat, spot.lng]}
                  icon={createHotspotPinIcon(spot.scanCount, isSelected)}
                  eventHandlers={{
                    click: () => {
                      setSelectedSpot(spot);
                      if (onSelectLocation) onSelectLocation(spot.locationId);
                    }
                  }}
                >
                  <Popup maxWidth={300} minWidth={230}>
                    <div className="p-1.5 space-y-2 text-slate-900 font-sans">
                      <div className="flex items-start justify-between gap-2 border-b border-slate-200 pb-1.5">
                        <div>
                          <strong className="text-sm font-black text-slate-950 block leading-snug">
                            {spot.name}
                          </strong>
                          <span className="text-[11px] text-slate-500 font-medium block">
                            {spot.address}
                          </span>
                        </div>
                        <span
                          className={`px-2 py-0.5 text-[10px] font-black rounded-full shrink-0 ${
                            spot.scanCount > 0
                              ? 'bg-amber-500 text-slate-950'
                              : 'bg-slate-200 text-slate-700'
                          }`}
                        >
                          {spot.scanCount} {spot.scanCount === 1 ? 'Scan' : 'Scans'}
                        </span>
                      </div>

                      {Object.keys(spot.geoSourceCounts).length > 0 && (
                        <div className="space-y-1">
                          <div className="text-[10px] font-extrabold uppercase tracking-wider text-slate-500">
                            GPS Attribution Method:
                          </div>
                          <div className="flex flex-wrap gap-1">
                            {Object.entries(spot.geoSourceCounts).map(([srcKey, cnt]) => {
                              const meta = GEO_SOURCE_LABELS[srcKey] || GEO_SOURCE_LABELS.ip_geolocation;
                              return (
                                <span
                                  key={srcKey}
                                  className="px-2 py-0.5 bg-slate-100 text-slate-800 border border-slate-200 rounded-md text-[10px] font-bold"
                                >
                                  {meta.icon} {meta.label} ({cnt})
                                </span>
                              );
                            })}
                          </div>
                        </div>
                      )}

                      {Object.keys(spot.presetCounts).length > 0 && (
                        <div className="space-y-1">
                          <div className="text-[10px] font-extrabold uppercase tracking-wider text-slate-500">
                            Scan Destinations:
                          </div>
                          <div className="flex flex-wrap gap-1">
                            {Object.entries(spot.presetCounts).map(([type, cnt]) => (
                              <span
                                key={type}
                                className="px-2 py-0.5 bg-amber-50 text-amber-900 border border-amber-200 rounded-md text-[10px] font-extrabold uppercase"
                              >
                                {type}: {cnt}
                              </span>
                            ))}
                          </div>
                        </div>
                      )}

                      {Object.keys(spot.posterCounts).length > 0 && (
                        <div className="space-y-1">
                          <div className="text-[10px] font-extrabold uppercase tracking-wider text-slate-500">
                            Attributed Posters:
                          </div>
                          <div className="flex flex-wrap gap-1">
                            {Object.entries(spot.posterCounts).map(([pTitle, cnt]) => (
                              <span
                                key={pTitle}
                                className="px-2 py-0.5 bg-slate-100 text-slate-800 border border-slate-200 rounded-md text-[10px] font-bold truncate max-w-[220px]"
                              >
                                📌 {pTitle} ({cnt})
                              </span>
                            ))}
                          </div>
                        </div>
                      )}

                      <div className="pt-1 border-t border-slate-100 flex items-center justify-between text-[10px] text-slate-500 font-mono">
                        <span>
                          [{spot.lat.toFixed(4)}, {spot.lng.toFixed(4)}]
                        </span>
                        {spot.latestScan && (
                          <span>
                            {new Date(spot.latestScan).toLocaleTimeString([], {
                              hour: '2-digit',
                              minute: '2-digit'
                            })}
                          </span>
                        )}
                      </div>
                    </div>
                  </Popup>
                </Marker>
              </React.Fragment>
            );
          })}
        </MapContainer>
      </div>

      {/* Interactive Hotspot Quick-Jump Pills */}
      {mapSpots.length > 0 && (
        <div className="space-y-2">
          <div className="flex items-center justify-between text-[11px] text-slate-400 font-bold uppercase tracking-wider">
            <span>Click any Hotspot to Fly &amp; Inspect on Map:</span>
            <span className="font-mono text-slate-500">Scroll wheel zoom enabled</span>
          </div>
          <div className="flex items-center gap-2 overflow-x-auto pb-1.5">
            {mapSpots.slice(0, 10).map((spot) => {
              const isSelected = selectedSpot?.locationId === spot.locationId;
              return (
                <button
                  key={spot.locationId}
                  type="button"
                  onClick={() => {
                    setSelectedSpot(spot);
                    if (onSelectLocation) onSelectLocation(spot.locationId);
                  }}
                  className={`px-3 py-2 rounded-xl border text-left transition cursor-pointer shrink-0 flex items-center space-x-2 ${
                    isSelected
                      ? 'bg-amber-500/20 border-amber-500 text-white shadow-md'
                      : 'bg-slate-950 border-slate-800 text-slate-300 hover:border-slate-700 hover:text-white'
                  }`}
                >
                  <span className="text-xs">{spot.scanCount > 0 ? '🔥' : '📍'}</span>
                  <div className="min-w-0">
                    <div className="text-xs font-extrabold truncate max-w-[160px]">{spot.name}</div>
                    <div className="text-[10px] text-amber-400 font-bold">
                      {spot.scanCount} {spot.scanCount === 1 ? 'scan' : 'scans'}
                    </div>
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* Selected Hotspot Telemetry Detail Card */}
      {selectedSpot && (
        <div className="p-4 bg-slate-950 border border-amber-500/30 rounded-2xl flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-center space-x-3">
            <div className="p-2.5 bg-amber-500/20 text-amber-300 rounded-xl border border-amber-500/30 font-black text-sm">
              {selectedSpot.scanCount > 0 ? '🔥' : '📍'}
            </div>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h4 className="font-extrabold text-white text-sm">{selectedSpot.name}</h4>
                <span className="px-2 py-0.5 bg-amber-500/20 text-amber-300 border border-amber-500/30 rounded-full text-[10px] font-black">
                  {selectedSpot.scanCount} Physical {selectedSpot.scanCount === 1 ? 'Scan' : 'Scans'}
                </span>
                {Object.entries(selectedSpot.geoSourceCounts).map(([srcKey, cnt]) => {
                  const meta = GEO_SOURCE_LABELS[srcKey] || GEO_SOURCE_LABELS.ip_geolocation;
                  return (
                    <span
                      key={srcKey}
                      className={`px-2 py-0.5 border rounded-full text-[10px] font-bold ${meta.badgeClass}`}
                    >
                      {meta.icon} {meta.label}: {cnt}
                    </span>
                  );
                })}
                {selectedSpot.isRegisteredVenue && (
                  <span className="px-2 py-0.5 bg-emerald-500/15 text-emerald-300 border border-emerald-500/30 rounded-full text-[10px] font-bold">
                    Verified Venue
                  </span>
                )}
              </div>
              <p className="text-xs text-slate-400 mt-0.5">{selectedSpot.address}</p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-3 text-xs font-mono text-slate-300">
            {selectedSpot.latestScan && (
              <span className="flex items-center space-x-1 text-slate-400">
                <Clock className="w-3.5 h-3.5 text-amber-400" />
                <span>
                  Last: {new Date(selectedSpot.latestScan).toLocaleString([], { dateStyle: 'short', timeStyle: 'short' })}
                </span>
              </span>
            )}
            <span className="px-2.5 py-1 bg-slate-900 border border-slate-800 rounded-lg">
              [{selectedSpot.lat.toFixed(4)}, {selectedSpot.lng.toFixed(4)}]
            </span>
          </div>
        </div>
      )}
    </div>
  );
};
