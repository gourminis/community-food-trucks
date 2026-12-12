import React, { useState, useMemo } from 'react';
import { 
  MapPin, Navigation, Calendar, Clock, Truck as TruckIcon, 
  Sparkles, Tag, ChevronRight, Zap, Info, Heart, CheckCircle2,
  ExternalLink, Layers, Printer
} from 'lucide-react';
import { Location, Schedule, Truck } from '../../types';
import { Link } from 'react-router-dom';
import { AddToCalendarButton } from '../calendar/AddToCalendarButton';
import { RemindMeButton } from '../calendar/RemindMeButton';
import { getTruckCoverImage, getTruckLogoImage } from '../../utils/defaultImages';
import { formatTimeRange12h } from '../../utils/timeUtils';

interface LocationFoodTruckCardProps {
  location: Location;
  schedules: Schedule[];
  trucks: Record<string, Truck>;
  distanceMiles?: number | null;
  onOpenDetailsModal: (location: Location) => void;
  onSelectShift?: (schedule: Schedule, truck: Truck | null, location: Location) => void;
  isFavorite?: boolean;
  onToggleFavorite?: (truckId: string) => void;
  onSelectMapLocation?: (location: Location) => void;
  onOpenPrintCalendar?: (location: Location) => void;
}

export function LocationFoodTruckCard({
  location,
  schedules,
  trucks,
  distanceMiles,
  onOpenDetailsModal,
  onSelectShift,
  isFavorite = false,
  onToggleFavorite,
  onSelectMapLocation,
  onOpenPrintCalendar
}: LocationFoodTruckCardProps) {
  const [activeTab, setActiveTab] = useState<'today' | 'tomorrow' | 'week'>('today');

  const todayStr = useMemo(() => new Date().toISOString().split('T')[0], []);
  const tomorrowStr = useMemo(() => {
    const d = new Date();
    d.setDate(d.getDate() + 1);
    return d.toISOString().split('T')[0];
  }, []);
  const nextWeekStr = useMemo(() => {
    const d = new Date();
    d.setDate(d.getDate() + 7);
    return d.toISOString().split('T')[0];
  }, []);

  // Filter location schedules
  const locSchedules = useMemo(() => {
    return schedules.filter(s => s.locationId === location.id && s.status !== 'cancelled' && s.status !== 'rejected');
  }, [schedules, location.id]);

  const todaySchedules = useMemo(() => {
    return locSchedules.filter(s => s.date === todayStr);
  }, [locSchedules, todayStr]);

  const tomorrowSchedules = useMemo(() => {
    return locSchedules.filter(s => s.date === tomorrowStr);
  }, [locSchedules, tomorrowStr]);

  const weekSchedules = useMemo(() => {
    return locSchedules.filter(s => s.date >= todayStr && s.date <= nextWeekStr);
  }, [locSchedules, todayStr, nextWeekStr]);

  // Determine displayed schedules based on day tab
  const displayedSchedules = activeTab === 'today' 
    ? todaySchedules 
    : (activeTab === 'tomorrow' ? tomorrowSchedules : weekSchedules);

  // Determine primary active truck for the cover photo and logo
  const primarySchedule = todaySchedules[0] || tomorrowSchedules[0] || weekSchedules[0];
  const primaryTruck = primarySchedule ? trucks[primarySchedule.truckId] : null;

  // Cover image: Truck photo / food photo, fallback to location photo or default
  const coverImage = primaryTruck ? getTruckCoverImage(primaryTruck) : (location.parkingDiagramUrl || getTruckCoverImage(null));
  const logoImage = primaryTruck ? getTruckLogoImage(primaryTruck) : null;

  // Active status indicator logic
  const activeNowSchedule = useMemo(() => {
    if (todaySchedules.length === 0) return null;

    const now = new Date();
    const currentMins = now.getHours() * 60 + now.getMinutes();

    const parseMins = (str: string) => {
      if (!str) return 0;
      const m = str.match(/(\d+):(\d+)\s*(AM|PM)?/i);
      if (!m) return 0;
      let h = parseInt(m[1], 10);
      const mins = parseInt(m[2], 10);
      const p = m[3] ? m[3].toUpperCase() : '';
      if (p === 'PM' && h < 12) h += 12;
      if (p === 'AM' && h === 12) h = 0;
      return h * 60 + mins;
    };

    return todaySchedules.find(s => {
      const start = parseMins(s.startTime);
      const end = parseMins(s.endTime);
      return currentMins >= start && currentMins <= end;
    });
  }, [todaySchedules]);

  // Live Promotion badge check from schedule, truck, or location sponsored perks
  const promotionDeal = useMemo(() => {
    if (primarySchedule) {
      if ((primarySchedule as any).promoDeal) return (primarySchedule as any).promoDeal;
      if ((primarySchedule as any).specialOffer) return (primarySchedule as any).specialOffer;
      if (primarySchedule.notes && primarySchedule.notes.toLowerCase().includes('off')) return primarySchedule.notes;
    }
    if (primaryTruck && primaryTruck.specialOffersEnabled !== false) {
      if (primaryTruck.promotionalBadge) return primaryTruck.promotionalBadge;
      if (primaryTruck.promoBannerText) return primaryTruck.promoBannerText;
    }

    if (location.sponsoredPerks && location.sponsoredPerks.length > 0) {
      const activePerk = location.sponsoredPerks.find(p => p.isActive);
      if (activePerk) {
        if (activePerk.discountType === 'percentage') return `${activePerk.discountValue}% Off Deal (${activePerk.campaignName})`;
        if (activePerk.discountType === 'flat') return `$${activePerk.discountValue} Off Special (${activePerk.campaignName})`;
        return activePerk.campaignName;
      }
    }
    if (location.sponsoredDiscountTerms) return location.sponsoredDiscountTerms;

    return null;
  }, [primarySchedule, primaryTruck, location]);

  const googleMapsUrl = `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(`${location.name}, ${location.address}`)}`;

  const isClosed = location.status === 'closed';

  const handleCardClick = () => {
    if (primarySchedule && onSelectShift) {
      onSelectShift(primarySchedule, primaryTruck || null, location);
    } else {
      onOpenDetailsModal(location);
    }
  };

  // Map Image view mode state: default to 'satellite' (or 'streetview' / 'truck')
  const [mapImageMode, setMapImageMode] = useState<'satellite' | 'streetview' | 'truck'>('satellite');

  // Extract Parking Spot 1 Lat and Long coordinates directly from location database info
  const spot1Data = useMemo(() => {
    // 1. Check parkingLocationConfigs array
    if (Array.isArray(location.parkingLocationConfigs) && location.parkingLocationConfigs.length > 0) {
      const spot1 = location.parkingLocationConfigs.find(p => p.spotNumber === 1) || location.parkingLocationConfigs[0];
      if (spot1 && typeof spot1.latitude === 'number' && spot1.latitude !== 0 && typeof spot1.longitude === 'number' && spot1.longitude !== 0) {
        return {
          lat: spot1.latitude,
          lng: spot1.longitude,
          name: spot1.name || `Spot #${spot1.spotNumber || 1}`,
          spotNumber: spot1.spotNumber || 1,
          photoUrl: spot1.photoUrl
        };
      }
    }

    // 2. Check parkingLocations (can be array or record map)
    if (location.parkingLocations) {
      if (Array.isArray(location.parkingLocations) && location.parkingLocations.length > 0) {
        const spot1 = location.parkingLocations.find(p => p.spotNumber === 1) || location.parkingLocations[0];
        if (spot1 && typeof spot1.latitude === 'number' && spot1.latitude !== 0 && typeof spot1.longitude === 'number' && spot1.longitude !== 0) {
          return {
            lat: spot1.latitude,
            lng: spot1.longitude,
            name: spot1.name || `Spot #${spot1.spotNumber || 1}`,
            spotNumber: spot1.spotNumber || 1,
            photoUrl: spot1.photoUrl
          };
        }
      } else if (typeof location.parkingLocations === 'object') {
        const spotsMap = location.parkingLocations as Record<string, any>;
        const spot1 = spotsMap['spot_1'] || spotsMap['1'] || spotsMap['spot1'] || Object.values(spotsMap).find((p: any) => p && p.spotNumber === 1) || Object.values(spotsMap)[0];
        if (spot1 && typeof spot1.latitude === 'number' && spot1.latitude !== 0 && typeof spot1.longitude === 'number' && spot1.longitude !== 0) {
          return {
            lat: spot1.latitude,
            lng: spot1.longitude,
            name: spot1.name || `Spot #${spot1.spotNumber || 1}`,
            spotNumber: spot1.spotNumber || 1,
            photoUrl: spot1.photoUrl
          };
        }
      }
    }

    // 3. Fallback to location's top-level latitude & longitude
    const lat = typeof location.latitude === 'number' && location.latitude !== 0 ? location.latitude : 47.6101;
    const lng = typeof location.longitude === 'number' && location.longitude !== 0 ? location.longitude : -122.2015;
    return {
      lat,
      lng,
      name: 'Parking Spot #1',
      spotNumber: 1,
      photoUrl: location.parkingDiagramUrl
    };
  }, [location]);

  const lat = spot1Data.lat;
  const lng = spot1Data.lng;

  const mapKey = import.meta.env.VITE_GOOGLE_MAPS_API_KEY || '';

  // 1. FREE OPEN-SOURCE SATELLITE IMAGE URL (Esri World Imagery REST API) centered on Spot 1 (Zoomed out for surrounding context)
  const esriSatelliteImageUrl = useMemo(() => {
    if (spot1Data.photoUrl && spot1Data.photoUrl.trim().startsWith('http')) {
      return spot1Data.photoUrl;
    }
    const padLat = 0.0028; // Zoomed out view showing surrounding streets and property
    const padLng = 0.0038;
    const west = lng - padLng;
    const east = lng + padLng;
    const south = lat - padLat;
    const north = lat + padLat;
    return `https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/export?bbox=${west},${south},${east},${north}&bboxSR=4326&imageSR=4326&size=800,480&f=image`;
  }, [spot1Data.photoUrl, lat, lng]);

  // 2. EYE-LEVEL GROUND STREET VIEW PHOTO (Google Street View Static API as if a person was standing there)
  const personEyeLevelStreetViewUrl = useMemo(() => {
    return `https://maps.googleapis.com/maps/api/streetview?size=800x480&location=${lat},${lng}&fov=90&heading=0&pitch=5&radius=100&source=outdoor&key=${mapKey}`;
  }, [lat, lng, mapKey]);

  // 3. FREE OPEN-SOURCE STREET MAP FALLBACK (Esri World Street Map REST API)
  const esriStreetViewImageUrl = useMemo(() => {
    const padLat = 0.0028;
    const padLng = 0.0038;
    const west = lng - padLng;
    const east = lng + padLng;
    const south = lat - padLat;
    const north = lat + padLat;
    return `https://server.arcgisonline.com/ArcGIS/rest/services/World_Street_Map/MapServer/export?bbox=${west},${south},${east},${north}&bboxSR=4326&imageSR=4326&size=800,480&f=image`;
  }, [lat, lng]);

  // 4. OPEN-SOURCE MAPILLARY & OPENSTREETMAP LINKS pinned to Spot 1 coordinates
  const mapillaryStreetViewUrl = `https://www.mapillary.com/app/?lat=${lat}&lng=${lng}&z=17`;
  const openStreetMapUrl = `https://www.openstreetmap.org/?mlat=${lat}&mlng=${lng}#map=18/${lat}/${lng}`;

  // Determine active main image source for the location card
  const mainCardImageUrl = useMemo(() => {
    if (mapImageMode === 'streetview') return personEyeLevelStreetViewUrl;
    if (mapImageMode === 'truck') return coverImage;
    return esriSatelliteImageUrl;
  }, [mapImageMode, personEyeLevelStreetViewUrl, esriSatelliteImageUrl, coverImage]);

  return (
    <div 
      onClick={handleCardClick}
      className={`group rounded-3xl border transition-all duration-300 overflow-hidden flex flex-col justify-between shadow-2xs hover:shadow-lg cursor-pointer ${
        isClosed
          ? 'bg-slate-50/90 dark:bg-slate-900/60 border-slate-300 dark:border-slate-800 opacity-75'
          : 'bg-white dark:bg-slate-900 border-slate-200/90 dark:border-slate-800 hover:border-amber-400 dark:hover:border-amber-500/60'
      }`}
    >
      {/* 1. HERO SATELLITE MAP / COVER PHOTO & OVERLAYS */}
      <div>
        <div className="relative h-52 sm:h-56 w-full overflow-hidden bg-slate-900">
          <img
            src={mainCardImageUrl}
            alt={`${location.name} ${mapImageMode === 'streetview' ? 'Street View' : 'Satellite Parking Map'}`}
            className="w-full h-full object-cover brightness-110 contrast-105 saturate-125 transition-all duration-500 group-hover:scale-105 group-hover:brightness-115"
            loading="lazy"
            onError={(e) => {
              // Graceful multi-tier fallback: person-level street view -> Esri street map -> truck photo
              const target = e.target as HTMLImageElement;
              if (target.src.includes('streetview')) {
                target.src = esriStreetViewImageUrl;
              } else if (target.src !== coverImage) {
                target.src = coverImage;
              } else {
                target.src = 'https://images.unsplash.com/photo-1565120130276-dfbd9a7a3ad7?auto=format&fit=crop&w=1200&q=80';
              }
            }}
          />

          {/* Crisp Bottom Contrast Scrim for Text Readability */}
          <div className="absolute inset-0 bg-gradient-to-t from-slate-950/75 via-transparent to-transparent pointer-events-none" />

          {/* COMPACT FOOD TRUCK ICON IN PARKING SPOT SQUARE FOR SATELLITE / STREET MAP VIEW */}
          {(mapImageMode === 'satellite' || mapImageMode === 'streetview') && (
            <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 pointer-events-none z-10 flex items-center justify-center">
              <div className="relative flex items-center justify-center">
                {/* Subtle pulse ring */}
                <div className="absolute -inset-2 rounded-xl bg-amber-400/30 animate-pulse blur-xs" />
                <div className="absolute -inset-1 rounded-lg bg-amber-500/40 animate-ping" />

                {/* SMALL PARKING SPOT SQUARE WITH FOOD TRUCK ICON */}
                <div className="relative z-10 w-9 h-9 rounded-lg border-2 border-dashed border-amber-300 bg-amber-500/35 backdrop-blur-md shadow-xl flex items-center justify-center">
                  <div className="w-6 h-6 rounded-md bg-amber-500 text-slate-950 border border-white shadow-xs flex items-center justify-center">
                    <TruckIcon className="w-3.5 h-3.5 text-slate-950 fill-amber-200 shrink-0" />
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* Top-Left: Distance Badge */}
          <div className="absolute top-3 left-3 flex items-center gap-1.5 flex-wrap z-10">
            {distanceMiles !== null && distanceMiles !== undefined && (
              <span className="px-2.5 py-1 rounded-xl text-xs font-black bg-slate-950/80 text-white backdrop-blur-md border border-white/20 shadow-xs flex items-center gap-1">
                <MapPin className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                <span>{distanceMiles} mi away</span>
              </span>
            )}
          </div>

          {/* Top-Right: Active Status Badge & Favorite Heart */}
          <div className="absolute top-3 right-3 flex items-center gap-1.5 z-10">
            {isClosed ? (
              <span className="px-2.5 py-1 rounded-xl text-3xs font-black uppercase bg-rose-600 text-white shadow-xs">
                Closed Property
              </span>
            ) : activeNowSchedule ? (
              <span className="px-2.5 py-1 rounded-xl text-xs font-black bg-emerald-500 text-white shadow-xs flex items-center gap-1.5 animate-pulse">
                <span className="w-2 h-2 rounded-full bg-white"></span>
                <span>Serving Now</span>
              </span>
            ) : todaySchedules.length > 0 ? (
              <span className="px-2.5 py-1 rounded-xl text-xs font-black bg-amber-500 text-slate-950 shadow-xs flex items-center gap-1">
                <Clock className="w-3.5 h-3.5" />
                <span>Open Later Today</span>
              </span>
            ) : (
              <span className="px-2.5 py-1 rounded-xl text-[11px] font-extrabold bg-slate-900/90 text-slate-300 border border-white/20 backdrop-blur-md shadow-xs">
                ⚪ No Trucks Booked Today
              </span>
            )}

            {/* Favorite button if primary truck is present */}
            {primaryTruck && onToggleFavorite && (
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  onToggleFavorite(primaryTruck.id);
                }}
                className="p-2 rounded-xl bg-slate-950/70 hover:bg-slate-950 text-white backdrop-blur-md border border-white/20 transition-all cursor-pointer shadow-xs"
                title={isFavorite ? 'Remove from favorites' : 'Save to my favorite trucks'}
              >
                <Heart className={`w-3.5 h-3.5 ${isFavorite ? 'fill-rose-500 text-rose-500' : 'text-white'}`} />
              </button>
            )}
          </div>

          {/* Bottom Overlaid Bar ON MAP: Clean Food Truck Logo & Name (No overlapping buttons or toggles) */}
          <div className="absolute bottom-0 left-0 right-0 p-3 bg-gradient-to-t from-slate-950 via-slate-950/80 to-transparent z-10 flex items-center gap-2.5 min-w-0">
            {logoImage && (
              <img
                src={logoImage}
                alt={primaryTruck?.name || 'Truck Logo'}
                className="w-11 h-11 rounded-2xl object-cover border-2 border-white shadow-md shrink-0 bg-white"
                onError={(e) => {
                  (e.target as HTMLElement).style.display = 'none';
                }}
              />
            )}
            <div className="min-w-0 flex-1">
              {primaryTruck ? (
                <span className="font-black text-white text-base group-hover:text-amber-300 transition-colors drop-shadow-sm truncate block">
                  {primaryTruck.name}
                </span>
              ) : (
                <span className="font-black text-white text-base drop-shadow-sm truncate block">
                  {location.name}
                </span>
              )}
              <div className="flex items-center gap-1.5 text-xs text-amber-300 font-bold truncate">
                <span>{primaryTruck?.cuisine || 'Community Venue Hub · Open for Bookings'}</span>
                {primarySchedule?.spotNumber && (
                  <>
                    <span className="text-white/60">·</span>
                    <span className="text-white text-[11px] font-semibold">Spot #{primarySchedule.spotNumber}</span>
                  </>
                )}
              </div>
            </div>
          </div>
        </div>

        {/* DEDICATED CONTROL BAR BELOW AND OFF THE MAP: Map View Mode Toggles & Eye-Level Action Button */}
        <div 
          className="bg-slate-100 dark:bg-slate-950 px-3.5 py-2 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-2 flex-wrap z-10"
          onClick={(e) => e.stopPropagation()}
        >
          {/* View Mode Switcher Pills (Satellite / Street View / Truck) */}
          <div className="flex items-center gap-1 bg-white dark:bg-slate-900 p-1 rounded-xl border border-slate-200 dark:border-slate-800 shadow-2xs">
            <button
              type="button"
              onClick={() => setMapImageMode('satellite')}
              className={`px-2.5 py-1 rounded-lg text-xs font-extrabold transition-all cursor-pointer ${
                mapImageMode === 'satellite'
                  ? 'bg-amber-500 text-slate-950 shadow-2xs'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800'
              }`}
              title="Satellite map view"
            >
              🛰️ Satellite
            </button>

            <button
              type="button"
              onClick={() => setMapImageMode('streetview')}
              className={`px-2.5 py-1 rounded-lg text-xs font-extrabold transition-all cursor-pointer ${
                mapImageMode === 'streetview'
                  ? 'bg-amber-500 text-slate-950 shadow-2xs'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800'
              }`}
              title="Street view image"
            >
              📷 Street View
            </button>

            {primaryTruck && (
              <button
                type="button"
                onClick={() => setMapImageMode('truck')}
                className={`px-2.5 py-1 rounded-lg text-xs font-extrabold transition-all cursor-pointer ${
                  mapImageMode === 'truck'
                    ? 'bg-amber-500 text-slate-950 shadow-2xs'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800'
                }`}
                title="Truck photo view"
              >
                🚚 Truck
              </button>
            )}

            {onSelectMapLocation && (
              <button
                type="button"
                onClick={() => onSelectMapLocation(location)}
                className="p-1.5 rounded-lg text-slate-500 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800 transition-all cursor-pointer border-l border-slate-200 dark:border-slate-800 ml-0.5 pl-1.5"
                title="Focus on interactive map"
              >
                <Layers className="w-4 h-4 text-amber-500" />
              </button>
            )}
          </div>

          {/* Action Link Button OFF the map */}
          {mapImageMode === 'streetview' ? (
            <a
              href={`https://www.google.com/maps/@?api=1&map_action=pano&viewpoint=${lat},${lng}`}
              target="_blank"
              rel="noopener noreferrer"
              className="px-2.5 py-1 rounded-xl text-[11px] font-extrabold bg-amber-500 hover:bg-amber-400 text-slate-950 shadow-xs flex items-center gap-1 transition-all cursor-pointer"
              title="Open 360° Google Street View panorama in new tab"
            >
              <span>📷 Eye-Level 360° View ↗</span>
            </a>
          ) : mapImageMode === 'truck' ? (
            <span className="px-2.5 py-1 rounded-xl text-[11px] font-extrabold bg-amber-500/20 text-amber-800 dark:text-amber-300 border border-amber-300/40">
              🚚 Food Truck Photo
            </span>
          ) : (
            <a
              href={openStreetMapUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="px-2.5 py-1 rounded-xl text-[11px] font-extrabold bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700 shadow-xs flex items-center gap-1 transition-all cursor-pointer"
              title="Open open-source satellite map in OpenStreetMap"
            >
              <span>🛰️ Satellite Map (OSM) ↗</span>
            </a>
          )}
        </div>

        {/* 2. PROMOTIONS & DEALS BANNER (if available) */}
        {promotionDeal && (
          <div className="bg-gradient-to-r from-rose-500 to-amber-500 text-white px-4 py-2 flex items-center justify-between text-xs font-black shadow-xs">
            <div className="flex items-center gap-2 truncate">
              <Tag className="w-3.5 h-3.5 shrink-0" />
              <span className="truncate">Special: {promotionDeal}</span>
            </div>
            <span className="text-[10px] uppercase tracking-wider bg-white/20 px-2 py-0.5 rounded-full shrink-0">
              Live Deal
            </span>
          </div>
        )}

        {/* 3. LOCATION & SPOT SPECS */}
        <div className="p-4 sm:p-5 space-y-3">
          <div>
            <div className="flex items-start justify-between gap-2">
              <h3 className="font-black text-[clamp(0.95rem,4vw,1.125rem)] text-slate-900 dark:text-white group-hover:text-indigo-600 dark:group-hover:text-amber-400 transition-colors flex items-start justify-between w-full leading-snug">
                <span className="break-words">{location.name}</span>
                <ChevronRight className="w-4 h-4 text-slate-400 group-hover:translate-x-0.5 transition-transform shrink-0 mt-0.5" />
              </h3>
            </div>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 flex items-start gap-1 leading-snug">
              <MapPin className="w-3.5 h-3.5 text-slate-400 shrink-0 mt-0.5" />
              <span className="break-words">{location.address}</span>
            </p>
          </div>

          {/* Parking Capacity & Quick Utility Badges */}
          <div className="flex flex-wrap items-center gap-1.5 text-xs">
            <span className="px-2.5 py-1 bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 font-bold rounded-xl">
              {location.maxTruckCapacity || 4} Truck Stalls
            </span>

            {location.parkingInstructions && (
              <span className="px-2.5 py-1 bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 rounded-xl font-medium text-[11px] break-words" title={location.parkingInstructions}>
                🚗 {location.parkingInstructions}
              </span>
            )}

            {(location.has50AmpPower ?? location.amenities?.has50AmpPower) && (
              <span className="px-2 py-1 bg-emerald-50 dark:bg-emerald-950 text-emerald-800 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800 rounded-xl font-bold text-[10px]">
                50A Power
              </span>
            )}
            {((location.hasPublicRestroom ?? location.amenities?.hasPublicRestroom) || (location.hasPrivateRestroom ?? location.amenities?.hasPrivateRestroom)) && (
              <span className="px-2 py-1 bg-blue-50 dark:bg-blue-950 text-blue-800 dark:text-blue-300 border border-blue-200 dark:border-blue-800 rounded-xl font-bold text-[10px]">
                Restrooms
              </span>
            )}
          </div>

          {/* 4. DAY-BY-DAY TIMETABLE TABS */}
          <div className="pt-2 border-t border-slate-100 dark:border-slate-800">
            <div className="flex flex-wrap items-center justify-between gap-1.5 mb-2.5">
              <div className="inline-flex bg-slate-100 dark:bg-slate-800 p-0.5 rounded-xl text-xs" onClick={(e) => e.stopPropagation()}>
                <button
                  type="button"
                  onClick={() => setActiveTab('today')}
                  className={`px-2 py-1 rounded-lg font-bold text-[11px] sm:text-xs transition-all cursor-pointer whitespace-nowrap ${
                    activeTab === 'today'
                      ? 'bg-white dark:bg-slate-700 text-slate-900 dark:text-white shadow-xs font-black'
                      : 'text-slate-600 dark:text-slate-400 hover:text-slate-900'
                  }`}
                >
                  Today ({todaySchedules.length})
                </button>
                <button
                  type="button"
                  onClick={() => setActiveTab('tomorrow')}
                  className={`px-2 py-1 rounded-lg font-bold text-[11px] sm:text-xs transition-all cursor-pointer whitespace-nowrap ${
                    activeTab === 'tomorrow'
                      ? 'bg-white dark:bg-slate-700 text-slate-900 dark:text-white shadow-xs font-black'
                      : 'text-slate-600 dark:text-slate-400 hover:text-slate-900'
                  }`}
                >
                  Tomorrow ({tomorrowSchedules.length})
                </button>
                <button
                  type="button"
                  onClick={() => setActiveTab('week')}
                  className={`px-2 py-1 rounded-lg font-bold text-[11px] sm:text-xs transition-all cursor-pointer whitespace-nowrap ${
                    activeTab === 'week'
                      ? 'bg-white dark:bg-slate-700 text-slate-900 dark:text-white shadow-xs font-black'
                      : 'text-slate-600 dark:text-slate-400 hover:text-slate-900'
                  }`}
                >
                  7 Days ({weekSchedules.length})
                </button>
              </div>

              <span className="text-[10px] sm:text-[11px] font-bold text-indigo-600 dark:text-amber-400 whitespace-nowrap">
                Click to inspect
              </span>
            </div>

            {/* Schedule Items List */}
            {displayedSchedules.length === 0 ? (
              <div className="p-3 bg-slate-50 dark:bg-slate-800/50 rounded-2xl text-center text-xs text-slate-500 dark:text-slate-400 space-y-1 border border-slate-100 dark:border-slate-800">
                <p className="font-semibold">No food trucks scheduled for {activeTab === 'today' ? 'today' : (activeTab === 'tomorrow' ? 'tomorrow' : 'this week')}.</p>
                <p className="text-[11px] text-slate-400 dark:text-slate-500">Stalls available for food truck vendor bookings.</p>
              </div>
            ) : (
              <div className="space-y-1.5 max-h-36 overflow-y-auto pr-0.5">
                {displayedSchedules.slice(0, 3).map(s => {
                  const t = trucks[s.truckId];
                  const tName = t ? t.name : 'Food Truck';

                  const calendarEvent = {
                    title: `${tName} at ${location.name}`,
                    description: `${tName} (${t?.cuisine || 'Street Food'}) food truck stop at ${location.name}. Address: ${location.address}.${s.notes ? ` Special: ${s.notes}` : ''}`,
                    location: `${location.name}, ${location.address}`,
                    date: s.date,
                    startTime: s.startTime,
                    endTime: s.endTime
                  };

                  return (
                    <div
                      key={s.id}
                      onClick={(e) => {
                        e.stopPropagation();
                        if (onSelectShift) {
                          onSelectShift(s, t || null, location);
                        } else {
                          onOpenDetailsModal(location);
                        }
                      }}
                      className="p-2.5 bg-slate-50 dark:bg-slate-800/80 hover:bg-amber-50/80 dark:hover:bg-slate-750 hover:border-amber-300 dark:hover:border-amber-500/50 rounded-xl flex items-center justify-between gap-2 text-xs border border-slate-100 dark:border-slate-800 transition-all cursor-pointer group/shift shadow-2xs hover:shadow-xs active:scale-[0.99]"
                      title="Click to view detailed truck shift, menu, directions & spot info"
                    >
                      <div className="min-w-0 flex-1 flex items-center gap-2">
                        <div className="p-1.5 rounded-lg bg-amber-500/10 text-amber-600 dark:text-amber-400 group-hover/shift:bg-amber-500 group-hover/shift:text-slate-950 transition-colors shrink-0">
                          <TruckIcon className="w-3.5 h-3.5" />
                        </div>
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5">
                            <span className="font-bold text-slate-900 dark:text-white break-words group-hover/shift:text-amber-600 dark:group-hover/shift:text-amber-400">
                              {tName}
                            </span>
                            {s.spotNumber && (
                              <span className="text-[10px] text-amber-700 dark:text-amber-300 bg-amber-100 dark:bg-amber-950/60 px-1.5 py-0.2 rounded font-black shrink-0">
                                #{s.spotNumber}
                              </span>
                            )}
                          </div>
                          <span className="text-[10px] text-slate-500 dark:text-slate-400 font-medium block truncate">
                            {t?.cuisine || 'Gourmet Truck'} · Click to inspect
                          </span>
                        </div>
                      </div>

                      <div className="flex items-center gap-1.5 shrink-0" onClick={(e) => e.stopPropagation()}>
                        <span className="text-[11px] text-slate-700 dark:text-slate-300 font-semibold bg-white dark:bg-slate-800 px-2 py-1 rounded-lg border border-slate-200 dark:border-slate-700 shadow-2xs">
                          {activeTab === 'week' ? `${new Date(s.date + 'T00:00:00').toLocaleDateString('en-US', { weekday: 'short' })} · ` : ''}
                          {formatTimeRange12h(s.startTime, s.endTime)}
                        </span>

                        <RemindMeButton
                          event={{
                            eventId: s.id,
                            title: `${tName} at ${location.name}`,
                            truckName: tName,
                            cuisine: t?.cuisine,
                            locationName: location.name,
                            address: location.address,
                            date: s.date,
                            startTime: s.startTime,
                            endTime: s.endTime,
                            description: s.notes
                          }}
                          variant="icon"
                        />
                      </div>
                    </div>
                  );
                })}

                {displayedSchedules.length > 3 && (
                  <div
                    onClick={(e) => {
                      e.stopPropagation();
                      onOpenDetailsModal(location);
                    }}
                    className="w-full text-center text-[11px] font-bold text-indigo-600 dark:text-amber-400 py-1 hover:underline cursor-pointer"
                  >
                    +{displayedSchedules.length - 3} more food trucks — View full timetable
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* 5. BOTTOM ACTION TOOLBAR */}
      <div className="p-3 sm:p-4 bg-slate-50 dark:bg-slate-850 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between gap-1.5 sm:gap-2" onClick={(e) => e.stopPropagation()}>
        <a
          href={googleMapsUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="flex-1 min-w-0 py-2 px-2.5 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl text-[clamp(10.5px,3vw,12px)] font-black transition-colors flex items-center justify-center gap-1 shadow-2xs whitespace-nowrap"
        >
          <Navigation className="w-3.5 h-3.5 shrink-0" />
          <span>Directions</span>
        </a>

        {onOpenPrintCalendar && (
          <button
            type="button"
            onClick={() => onOpenPrintCalendar(location)}
            className="py-2 px-2.5 bg-amber-500 hover:bg-amber-400 text-slate-950 rounded-xl text-[clamp(10.5px,3vw,12px)] font-black transition-colors flex items-center justify-center gap-1 cursor-pointer shadow-2xs whitespace-nowrap shrink-0"
            title="Print, Download PDF/Image, or Email Monthly & Weekly Calendar for this location"
          >
            <Printer className="w-3.5 h-3.5 shrink-0" />
            <span>Calendar</span>
          </button>
        )}

        <button
          type="button"
          onClick={() => onOpenDetailsModal(location)}
          className="py-2 px-2.5 bg-white dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-200 border border-slate-200 dark:border-slate-700 rounded-xl text-[clamp(10.5px,3vw,12px)] font-bold transition-colors cursor-pointer whitespace-nowrap shrink-0"
        >
          Hub Details
        </button>
      </div>
    </div>
  );
}
