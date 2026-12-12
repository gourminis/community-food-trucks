import React, { useState, useEffect, useRef, useMemo } from 'react';
import { MapContainer, TileLayer, Marker, Popup, Rectangle } from 'react-leaflet';
import 'leaflet/dist/leaflet.css';
import L from 'leaflet';
import { doc, onSnapshot } from 'firebase/firestore';
import { db } from '../../firebase';
import jsPDF from 'jspdf';
import html2canvas from 'html2canvas';
import { 
  Phone, 
  Copy, 
  Check, 
  ShieldCheck, 
  MapPin, 
  UserCheck, 
  Key, 
  Compass, 
  Info, 
  FileText, 
  Printer, 
  Navigation, 
  Car, 
  Gift, 
  Sparkles, 
  Calendar, 
  Clock, 
  AlertCircle,
  ChevronDown,
  ChevronUp,
  X,
  ArrowLeft,
  Sliders,
  Download,
  Palette,
  Type,
  Eye
} from 'lucide-react';
import { useFirestoreDocument } from '../../hooks/useFirestore';
import type { Location, BookingRequest, SponsoredPerk, ParkingLocationBoundingBox } from '../../types';
import { saveBriefingToCache, getBriefingFromCache, type CachedBriefing } from '../../utils/briefingCache';
import { formatSlot12h } from '../../utils/timeUtils';

export interface LocationInstructionDetailProps {
  bookingId?: string;
  locationId?: string;
  bookingDataOverride?: BookingRequest | null;
  locationDataOverride?: Location | null;
  onBack?: () => void;
  className?: string;
}

const DEFAULT_MAP_KEY = import.meta.env.VITE_GOOGLE_MAPS_API_KEY || '';
const FALLBACK_BELLEVUE_CENTER = { lat: 47.6101, lng: -122.2015 };

const OSM_TILE_URL = "https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png";
const OSM_TILE_ATTRIBUTION = '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors';

const ESRI_SATELLITE_TILE_URL = "https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}";
const ESRI_SATELLITE_ATTRIBUTION = "Tiles &copy; Esri &mdash; Source: Esri, i-cubed, USDA, USGS, AEX, GeoEye, Getmapping, Aerogrid, IGN, IGP, UPR-EGP, and the GIS User Community";

/**
 * Computes rectangular bounding box coordinates in lat/lng around a center point
 * for visual representation of a standard food truck stall (approx 12ft x 30ft).
 */
function computeStallBounds(
  lat: number,
  lng: number,
  lengthFeet: number = 30,
  widthFeet: number = 12
): ParkingLocationBoundingBox {
  const lengthMeters = lengthFeet * 0.3048;
  const widthMeters = widthFeet * 0.3048;

  // Approx 111,111 meters per degree latitude
  const latDelta = (lengthMeters / 2) / 111111;
  const cosLat = Math.cos((lat * Math.PI) / 180);
  const lngDelta = (widthMeters / 2) / (111111 * (Math.abs(cosLat) > 0.001 ? Math.abs(cosLat) : 1));

  return {
    north: lat + latDelta,
    south: lat - latDelta,
    east: lng + lngDelta,
    west: lng - lngDelta,
  };
}

export const LocationInstructionDetail: React.FC<LocationInstructionDetailProps> = ({
  bookingId,
  locationId: propLocationId,
  bookingDataOverride,
  locationDataOverride,
  onBack,
  className = ''
}) => {
  // =========================================================================
  // 1. ALL REACT HOOKS AT ABSOLUTE TOP OF COMPONENT (STRICT TOP-LEVEL RULE)
  // =========================================================================
  const mainMapContainerRef = useRef<HTMLDivElement>(null);
  const staffMapContainerRef = useRef<HTMLDivElement>(null);
  const mainMapInstance = useRef<any>(null);
  const staffMapInstance = useRef<any>(null);
  const mainMarkerRef = useRef<any>(null);
  const mainRectangleRef = useRef<any>(null);
  const staffMarkerRef = useRef<any>(null);

  // State Tracking Nodes (Requested State Hooks)
  const [isPrintPreviewMode, setIsPrintPreviewMode] = useState<boolean>(false);
  const [isGoogleMaps, setIsGoogleMaps] = useState<boolean>(false);
  const [copySuccess, setCopySuccess] = useState<boolean>(false);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [expandedPerks, setExpandedPerks] = useState<Record<string, boolean>>({});

  // 1. CONFIGURATION STATE TRACKER: PDF Document Layout Customizer Hook
  const [pdfLayoutConfig, setPdfLayoutConfig] = useState<{
    fontSize: 'small' | 'normal' | 'large';
    showHeaderLogo: boolean;
    accentColor: string;
    visibleSections: {
      maps: boolean;
      contacts: boolean;
      perks: boolean;
    };
    customFooterText: string;
  }>({
    fontSize: 'normal',
    showHeaderLogo: true,
    accentColor: '#0f172a',
    visibleSections: {
      maps: true,
      contacts: true,
      perks: true,
    },
    customFooterText: '',
  });

  const [isCustomizerOpen, setIsCustomizerOpen] = useState<boolean>(true);
  const [isExportingPdf, setIsExportingPdf] = useState<boolean>(false);

  const [mainMapType, setMainMapType] = useState<'roadmap' | 'hybrid'>('hybrid');
  const [staffMapType, setStaffMapType] = useState<'roadmap' | 'hybrid'>('hybrid');
  const [mapsLoaded, setMapsLoaded] = useState<boolean>(false);
  const [allInfoCopied, setAllInfoCopied] = useState<boolean>(false);
  const [showPrintShortcutBanner, setShowPrintShortcutBanner] = useState<boolean>(false);

  // OFFLINE CELLULAR CONNECTIVITY CACHING NODES
  const [isOfflineMode, setIsOfflineMode] = useState<boolean>(!navigator.onLine);
  const [cachedBriefing, setCachedBriefing] = useState<CachedBriefing | null>(null);

  useEffect(() => {
    const handleOnline = () => setIsOfflineMode(false);
    const handleOffline = () => setIsOfflineMode(true);

    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);

    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, []);

  // Convenience aliases for dual engine & perks mapping
  const useGoogleMaps = isGoogleMaps;
  const setUseGoogleMaps = setIsGoogleMaps;
  const expandedPerkIds = expandedPerks;
  const setExpandedPerkIds = setExpandedPerks;

  // Real-time onSnapshot listeners for booking_requests & locations
  const [snapshotBooking, setSnapshotBooking] = useState<BookingRequest | null>(null);
  const [snapshotLocation, setSnapshotLocation] = useState<Location | null>(null);

  useEffect(() => {
    if (!bookingId || bookingDataOverride) return;

    const bookingRef = doc(db, 'booking_requests', bookingId);
    const unsubscribe = onSnapshot(
      bookingRef,
      (docSnap) => {
        if (docSnap.exists()) {
          setSnapshotBooking({ id: docSnap.id, ...docSnap.data() } as BookingRequest);
        }
      },
      (err) => {
        console.warn('[LocationInstructionDetail] onSnapshot error for booking_requests:', err);
      }
    );

    return () => unsubscribe();
  }, [bookingId, bookingDataOverride]);

  const effectiveLocationId = propLocationId || snapshotBooking?.locationId || locationDataOverride?.id || '';

  useEffect(() => {
    if (!effectiveLocationId || locationDataOverride) return;

    const locationRef = doc(db, 'locations', effectiveLocationId);
    const unsubscribe = onSnapshot(
      locationRef,
      (docSnap) => {
        if (docSnap.exists()) {
          setSnapshotLocation({ id: docSnap.id, ...docSnap.data() } as Location);
        }
      },
      (err) => {
        console.warn('[LocationInstructionDetail] onSnapshot error for locations:', err);
      }
    );

    return () => unsubscribe();
  }, [effectiveLocationId, locationDataOverride]);

  // Firestore Document Fallback Lookups
  const { data: fetchedBooking, loading: bookingLoading, error: bookingError } = useFirestoreDocument<BookingRequest>(
    'booking_requests',
    bookingId || ''
  );

  const { data: fetchedLocation, loading: locationLoading, error: locationError } = useFirestoreDocument<Location>(
    'locations',
    effectiveLocationId || ''
  );

  // Attempt to load from IndexedDB / localStorage on mount or when offline
  useEffect(() => {
    let isMounted = true;
    const lookupKey = bookingId || effectiveLocationId || 'latest';

    getBriefingFromCache(lookupKey).then(cached => {
      if (isMounted && cached) {
        setCachedBriefing(cached);
      }
    });

    return () => {
      isMounted = false;
    };
  }, [bookingId, effectiveLocationId]);

  // Resolve active booking & location data with offline cache fallback
  const bookingData = bookingDataOverride || snapshotBooking || fetchedBooking || cachedBriefing?.bookingData || null;
  const locationData = locationDataOverride || snapshotLocation || fetchedLocation || cachedBriefing?.locationData || null;

  // Sync valid live data to IndexedDB & localStorage cache for remote offline access
  useEffect(() => {
    if (bookingData && locationData) {
      const cacheKey = bookingId || effectiveLocationId || bookingData.id || locationData.id || 'latest';
      saveBriefingToCache(cacheKey, bookingData, locationData);
    }
  }, [bookingData, locationData, bookingId, effectiveLocationId]);

  // Loading & Error states
  const isLoading = (!bookingDataOverride && Boolean(bookingId) && bookingLoading && !cachedBriefing) || 
                    (!locationDataOverride && Boolean(effectiveLocationId) && locationLoading && !cachedBriefing);
  const hasError = (!bookingDataOverride && bookingError && !cachedBriefing) || (!locationDataOverride && locationError && !cachedBriefing);

  // Resolve assigned stall number
  const assignedStallNumber = useMemo(() => {
    if (bookingData?.parkingLocationNumber) return bookingData.parkingLocationNumber;
    if ((bookingData as any)?.stallNumber) return Number((bookingData as any).stallNumber);
    return 1;
  }, [bookingData]);

  // Resolve specific stall configuration if stored on location
  const assignedStallConfig = useMemo(() => {
    if (!locationData) return null;
    const configs: any[] = (locationData as any).parkingLocationConfigs || 
      (Array.isArray((locationData as any).parkingLocations) 
        ? (locationData as any).parkingLocations 
        : (locationData as any).parkingLocations 
          ? Object.values((locationData as any).parkingLocations) 
          : []);

    if (configs.length > 0) {
      const match = configs.find((s: any) => s.spotNumber === assignedStallNumber || s.stallNumber === assignedStallNumber);
      if (match) return match;
      return configs[0];
    }
    return null;
  }, [locationData, assignedStallNumber]);

  // Main parking stall coordinates
  const stallCoordinates = useMemo(() => {
    if (assignedStallConfig?.latitude && assignedStallConfig?.longitude) {
      return { lat: assignedStallConfig.latitude, lng: assignedStallConfig.longitude };
    }
    if (locationData?.latitude && locationData?.longitude) {
      return { lat: locationData.latitude, lng: locationData.longitude };
    }
    return FALLBACK_BELLEVUE_CENTER;
  }, [assignedStallConfig, locationData]);

  // Secondary Staff Parking coordinates
  const staffParkingCoordinates = useMemo(() => {
    const lat = locationData?.staffParkingLat || locationData?.amenities?.staffParkingLat;
    const lng = locationData?.staffParkingLng || locationData?.amenities?.staffParkingLng;
    if (lat && lng) {
      return { lat, lng };
    }
    // Fallback offset for staff depot
    return {
      lat: stallCoordinates.lat + 0.0012,
      lng: stallCoordinates.lng + 0.0014
    };
  }, [locationData, stallCoordinates]);

  // Leaflet OpenStreetMap Custom DivIcons
  const stallLeafletIcon = useMemo(() => {
    return L.divIcon({
      className: 'custom-leaflet-stall-icon',
      html: `<div style="background-color: #10b981; color: white; border: 2.5px solid white; border-radius: 9999px; width: 32px; height: 32px; display: flex; align-items: center; justify-content: center; font-weight: bold; font-size: 14px; box-shadow: 0 4px 6px -1px rgba(0,0,0,0.3); text-shadow: 0 1px 2px rgba(0,0,0,0.5);">${assignedStallNumber}</div>`,
      iconSize: [32, 32],
      iconAnchor: [16, 16],
    });
  }, [assignedStallNumber]);

  const staffLeafletIcon = useMemo(() => {
    return L.divIcon({
      className: 'custom-leaflet-staff-icon',
      html: `<div style="background-color: #0284c7; color: white; border: 2.5px solid white; border-radius: 9999px; width: 30px; height: 30px; display: flex; align-items: center; justify-content: center; font-weight: bold; font-size: 12px; box-shadow: 0 4px 6px -1px rgba(0,0,0,0.3); text-shadow: 0 1px 2px rgba(0,0,0,0.5);">P</div>`,
      iconSize: [30, 30],
      iconAnchor: [15, 15],
    });
  }, []);

  const stallLeafletBounds = useMemo(() => {
    return computeStallBounds(
      stallCoordinates.lat,
      stallCoordinates.lng,
      assignedStallConfig?.spotLengthFeet || 30,
      assignedStallConfig?.spotWidthFeet || 12
    );
  }, [stallCoordinates, assignedStallConfig]);

  // Resolve Contact Profiles with robust fallbacks
  const contactList = useMemo(() => {
    if (!locationData) return [];
    const profiles = locationData.siteContacts || (locationData as any).contacts || (locationData as any).managerContacts || [];
    if (profiles.length > 0) return profiles;

    // Fallback standard coordinator profile
    const primaryName = locationData.contactName || (locationData as any).managerName || 'On-Site Property Dispatch';
    const primaryPhone = locationData.contactPhone || (locationData as any).managerPhone || '';
    const primaryRole = (locationData as any).managerRole || 'Lead Site Operations Manager';

    if (primaryPhone || primaryName) {
      return [{ id: 'primary-1', name: primaryName, phone: primaryPhone, role: primaryRole }];
    }
    return [];
  }, [locationData]);

  // Resolve Gate Code & Access instructions
  const gateCode = useMemo(() => {
    if (!locationData) return 'NOT REQUIRED';
    return locationData.gateAccessCode || 
      locationData.amenities?.gateAccessCode || 
      (locationData as any).accessCode || 
      (locationData as any).securityPin || 
      'NOT REQUIRED';
  }, [locationData]);

  // Sponsored Perks array
  const activePerksList: SponsoredPerk[] = useMemo(() => {
    if (!locationData) return [];
    const rawPerks: SponsoredPerk[] = locationData.sponsoredPerks || locationData.amenities?.sponsoredPerks || [];
    const active = rawPerks.filter((p: SponsoredPerk) => p.isActive !== false);

    if (active.length > 0) return active;

    const legacyTerms = locationData.sponsoredDiscountTerms || locationData.amenities?.sponsoredDiscountTerms;
    if (legacyTerms && legacyTerms.trim().length > 0) {
      return [{
        id: 'legacy-perk-1',
        campaignName: `${locationData.name || 'Venue'} Tenant Discount Program`,
        discountType: 'percentage',
        discountValue: 10,
        redemptionTerms: legacyTerms,
        isActive: true
      }];
    }

    return [];
  }, [locationData]);

  // Google Maps SDK Loader Hook & Global Auth Interceptor
  useEffect(() => {
    let isCancelled = false;

    // 1 & 2 & 4. GLOBAL AUTHENTICATION INTERCEPTOR & AUTOMATED FALLBACK MUTATION
    (window as any).gm_authFailure = () => {
      console.warn("Google Maps Quota Limit Reached. Executing automated hot-swap to open-source Leaflet engine.");
      if (!isCancelled) {
        setUseGoogleMaps(false);
      }
    };

    const checkAndInitMaps = () => {
      if ((window as any).google?.maps) {
        if (!isCancelled) setMapsLoaded(true);
      } else {
        const scriptId = 'google-maps-js-sdk';
        let script = document.getElementById(scriptId) as HTMLScriptElement;

        if (!script) {
          script = document.createElement('script');
          script.id = scriptId;
          script.src = `https://maps.googleapis.com/maps/api/js?key=${DEFAULT_MAP_KEY}&libraries=places`;
          script.async = true;
          script.defer = true;
          document.head.appendChild(script);
        }

        const handleLoad = () => {
          if (!isCancelled) setMapsLoaded(true);
        };
        const handleError = () => {
          console.warn("Google Maps Quota Limit Reached. Executing automated hot-swap to open-source Leaflet engine.");
          if (!isCancelled) setUseGoogleMaps(false);
        };

        script.addEventListener('load', handleLoad);
        script.addEventListener('error', handleError);
      }
    };

    checkAndInitMaps();

    return () => {
      isCancelled = true;
    };
  }, []);

  // 1, 2 & 3. EXCLUSIVE REACT REF INITIALIZATION & LIFECYCLE GUARDS: Main Stall Map
  useEffect(() => {
    // Rigid guard: Completely halt execution if not using Google Maps, print preview is active, data is loading, maps not loaded, or ref not attached
    if (!useGoogleMaps || isPrintPreviewMode || isLoading || hasError || !mapsLoaded || !(window as any).google?.maps) {
      if (mainMarkerRef.current) {
        try { mainMarkerRef.current.setMap(null); } catch (_) {}
        mainMarkerRef.current = null;
      }
      if (mainRectangleRef.current) {
        try { mainRectangleRef.current.setMap(null); } catch (_) {}
        mainRectangleRef.current = null;
      }
      mainMapInstance.current = null;
      return;
    }

    if (!mainMapContainerRef.current) {
      return;
    }

    try {
      const googleMaps = (window as any).google.maps;
      const center = stallCoordinates;
      const container = mainMapContainerRef.current;

      if (!mainMapInstance.current) {
        const map = new googleMaps.Map(container, {
          center,
          zoom: 19,
          mapTypeId: mainMapType,
          mapTypeControl: false,
          streetViewControl: false,
          fullscreenControl: true,
          tilt: 0,
          styles: [
            { featureType: 'poi', elementType: 'labels', stylers: [{ visibility: 'on' }] }
          ]
        });

        mainMapInstance.current = map;

        // Stall Pin Marker
        const marker = new googleMaps.Marker({
          position: center,
          map: map,
          draggable: false,
          title: `Stall #${assignedStallNumber} - ${locationData?.name || 'Assigned Spot'}`,
          label: {
            text: `${assignedStallNumber}`,
            color: '#ffffff',
            fontWeight: 'bold',
            fontSize: '14px'
          },
          icon: {
            path: googleMaps.SymbolPath.CIRCLE,
            scale: 14,
            fillColor: '#10b981', // Emerald 500
            fillOpacity: 1,
            strokeColor: '#ffffff',
            strokeWeight: 2.5
          }
        });
        mainMarkerRef.current = marker;

        // Stall Boundary Box
        const bounds = computeStallBounds(
          center.lat,
          center.lng,
          assignedStallConfig?.spotLengthFeet || 30,
          assignedStallConfig?.spotWidthFeet || 12
        );

        const rectangle = new googleMaps.Rectangle({
          strokeColor: '#10b981',
          strokeOpacity: 0.95,
          strokeWeight: 2.5,
          fillColor: '#34d399',
          fillOpacity: 0.25,
          map: map,
          bounds: bounds,
          clickable: false
        });
        mainRectangleRef.current = rectangle;
      } else {
        mainMapInstance.current.setMapTypeId(mainMapType);
      }

    } catch (err) {
      console.warn("Google Maps Quota Limit Reached. Executing automated hot-swap to open-source Leaflet engine.", err);
      setUseGoogleMaps(false);
    }

    // Clean up markers and instances on unmount / reset
    return () => {
      if (mainMarkerRef.current) {
        try { mainMarkerRef.current.setMap(null); } catch (_) {}
        mainMarkerRef.current = null;
      }
      if (mainRectangleRef.current) {
        try { mainRectangleRef.current.setMap(null); } catch (_) {}
        mainRectangleRef.current = null;
      }
      mainMapInstance.current = null;
    };
  }, [useGoogleMaps, isLoading, hasError, mapsLoaded, isPrintPreviewMode, stallCoordinates, assignedStallNumber, assignedStallConfig, mainMapType, locationData?.name]);

  // 1, 2 & 3. EXCLUSIVE REACT REF INITIALIZATION & LIFECYCLE GUARDS: Staff Parking Map
  useEffect(() => {
    // Rigid guard: Completely halt execution if not using Google Maps, print preview is active, data is loading, maps not loaded, or ref not attached
    if (!useGoogleMaps || isPrintPreviewMode || isLoading || hasError || !mapsLoaded || !(window as any).google?.maps) {
      if (staffMarkerRef.current) {
        try { staffMarkerRef.current.setMap(null); } catch (_) {}
        staffMarkerRef.current = null;
      }
      staffMapInstance.current = null;
      return;
    }

    if (!staffMapContainerRef.current) {
      return;
    }

    try {
      const googleMaps = (window as any).google.maps;
      const center = staffParkingCoordinates;
      const container = staffMapContainerRef.current;

      if (!staffMapInstance.current) {
        const map = new googleMaps.Map(container, {
          center,
          zoom: 18,
          mapTypeId: staffMapType,
          mapTypeControl: false,
          streetViewControl: false,
          fullscreenControl: false,
          zoomControl: true,
          tilt: 0
        });

        staffMapInstance.current = map;

        // Staff Pin Marker
        const marker = new googleMaps.Marker({
          position: center,
          map: map,
          draggable: false,
          title: `Off-Site Staff & Crew Parking: ${locationData?.name || ''}`,
          label: {
            text: 'P',
            color: '#ffffff',
            fontWeight: 'bold',
            fontSize: '12px'
          },
          icon: {
            path: googleMaps.SymbolPath.CIRCLE,
            scale: 13,
            fillColor: '#0284c7', // Sky 600
            fillOpacity: 1,
            strokeColor: '#ffffff',
            strokeWeight: 2.5
          }
        });
        staffMarkerRef.current = marker;
      } else {
        staffMapInstance.current.setMapTypeId(staffMapType);
      }

    } catch (err) {
      console.warn("Google Maps Quota Limit Reached. Executing automated hot-swap to open-source Leaflet engine.", err);
      setUseGoogleMaps(false);
    }

    // Clean up markers and instances on unmount / reset
    return () => {
      if (staffMarkerRef.current) {
        try { staffMarkerRef.current.setMap(null); } catch (_) {}
        staffMarkerRef.current = null;
      }
      staffMapInstance.current = null;
    };
  }, [useGoogleMaps, isLoading, hasError, mapsLoaded, isPrintPreviewMode, staffParkingCoordinates, staffMapType, locationData?.name]);

  // Clipboard Copy Handler
  const handleCopy = (text: string, keyIdentifier: string) => {
    if (!text || text === 'NOT REQUIRED') return;
    navigator.clipboard.writeText(text);
    setCopiedKey(keyIdentifier);
    setCopySuccess(true);
    setTimeout(() => {
      setCopiedKey(null);
      setCopySuccess(false);
    }, 2500);
  };

  // Copy Full Dispatch Summary to Clipboard (Helper for sandboxed drivers)
  const handleCopyFullDispatch = () => {
    const lines = [
      `=== OPERATIONAL DISPATCH BRIEFING ===`,
      `Location: ${locationData?.name || 'Assigned Location'}`,
      `Address: ${locationData?.address || ''}`,
      `Assigned Food Truck Stall: #${assignedStallNumber}`,
      `Date: ${bookingData?.targetDate || 'Scheduled Day'}`,
      `Shift Slot: ${bookingData?.targetTimeSlot || 'Operational Hours'}`,
      `Gate / Access Passcode: ${gateCode}`,
      `Stall Coordinates: ${stallCoordinates.lat.toFixed(5)}, ${stallCoordinates.lng.toFixed(5)}`,
      `Stall Dimensions: ${assignedStallConfig?.spotLengthFeet || 30}ft x ${assignedStallConfig?.spotWidthFeet || 12}ft`,
      assignedStallConfig?.parkingInstructions ? `Stall Notes: ${assignedStallConfig.parkingInstructions}` : '',
      `--- CONTACTS ---`,
      ...contactList.map((c: any) => `${c.name || 'Coordinator'} (${c.role || 'Site Lead'}): ${c.phone || 'No phone'}`),
      `--- CREW PARKING ---`,
      `Crew Depot GPS: ${staffParkingCoordinates.lat.toFixed(5)}, ${staffParkingCoordinates.lng.toFixed(5)}`,
      locationData?.staffParkingInstructions ? `Crew Notes: ${locationData.staffParkingInstructions}` : '',
      `=====================================`
    ].filter(Boolean).join('\n');

    navigator.clipboard.writeText(lines);
    setAllInfoCopied(true);
    setTimeout(() => setAllInfoCopied(false), 3000);
  };

  // Expandable Perks Badge Toggle
  const togglePerkExpand = (perkId: string) => {
    setExpandedPerkIds(prev => ({
      ...prev,
      [perkId]: !prev[perkId]
    }));
  };

  // Launch External Crew Navigation
  const handleLaunchStaffNavigation = () => {
    const lat = staffParkingCoordinates.lat;
    const lng = staffParkingCoordinates.lng;
    const navUrl = `https://www.google.com/maps/search/?api=1&query=${lat},${lng}`;
    window.open(navUrl, '_blank', 'noopener,noreferrer');
  };

  // 4. HIGH-RESOLUTION EXPORT COMPLIANCE: Download PDF via html2canvas & jsPDF with oklch sanitizer
  const handleDownloadPDF = async () => {
    const docElement = document.getElementById('dispatch-print-document');
    if (!docElement) return;

    try {
      setIsExportingPdf(true);
      const canvas = await html2canvas(docElement, {
        scale: 2,
        useCORS: true,
        logging: false,
        backgroundColor: '#ffffff',
        onclone: (clonedDoc) => {
          // Sanitizer 1: Strip/replace unsupported oklch color functions in all cloned style tags
          const styleElements = Array.from(clonedDoc.querySelectorAll('style'));
          styleElements.forEach(style => {
            if (style.textContent && style.textContent.includes('oklch')) {
              style.textContent = style.textContent.replace(/oklch\([^)]+\)/g, '#0f172a');
            }
          });

          // Sanitizer 2: Compute explicit RGB styles from original elements onto cloned document elements
          const clonedContainer = clonedDoc.getElementById('dispatch-print-document');
          const originalContainer = document.getElementById('dispatch-print-document');
          
          if (clonedContainer && originalContainer) {
            const origNodes = [originalContainer, ...Array.from(originalContainer.querySelectorAll('*'))] as HTMLElement[];
            const cloneNodes = [clonedContainer, ...Array.from(clonedContainer.querySelectorAll('*'))] as HTMLElement[];

            for (let i = 0; i < origNodes.length; i++) {
              const orig = origNodes[i];
              const clone = cloneNodes[i];
              if (!orig || !clone) continue;

              const computed = window.getComputedStyle(orig);
              const cleanColor = (val: string, fallback: string) => {
                if (!val || val.includes('oklch')) return fallback;
                return val;
              };

              clone.style.color = cleanColor(computed.color, '#0f172a');
              clone.style.backgroundColor = cleanColor(computed.backgroundColor, 'transparent');
              clone.style.borderColor = cleanColor(computed.borderColor, '#0f172a');
              clone.style.fontSize = computed.fontSize;
              clone.style.fontWeight = computed.fontWeight;
              clone.style.fontFamily = computed.fontFamily;
              clone.style.padding = computed.padding;
              clone.style.margin = computed.margin;
              clone.style.display = computed.display;
              clone.style.flexDirection = computed.flexDirection;
              clone.style.alignItems = computed.alignItems;
              clone.style.justifyContent = computed.justifyContent;
              clone.style.gap = computed.gap;
            }
          }
        }
      });
      const imgData = canvas.toDataURL('image/png');
      const pdf = new jsPDF({
        orientation: 'portrait',
        unit: 'in',
        format: 'letter'
      });
      const imgWidth = 8.5;
      const pageHeight = 11;
      const imgHeight = (canvas.height * imgWidth) / canvas.width;
      pdf.addImage(imgData, 'PNG', 0, 0, imgWidth, Math.min(imgHeight, pageHeight));
      pdf.save(`Dispatch-Briefing-${bookingData?.targetDate || 'Sheet'}.pdf`);
    } catch (err) {
      console.error("PDF generation failed:", err);
    } finally {
      setIsExportingPdf(false);
    }
  };

  // Open Pure React/CSS Print Preview Overlay
  const handleOpenPrintPreview = () => {
    setIsPrintPreviewMode(true);
  };

  // Trigger System Print Dialog (invokes window.print directly, falls back to shortcut helper on sandbox restriction)
  const handleTriggerSystemPrint = () => {
    try {
      window.print();
    } catch (err) {
      console.warn("window.print() blocked by environment, showing shortcut helper:", err);
      setShowPrintShortcutBanner(true);
    }
  };

  // =========================================================================
  // SAFE UI EARLY RENDERING STATES
  // =========================================================================
  if (isLoading) {
    return (
      <div className={`w-full min-h-[420px] flex flex-col items-center justify-center p-8 bg-zinc-900/60 border border-zinc-800 rounded-3xl ${className}`}>
        <div className="w-12 h-12 border-4 border-emerald-500/20 border-t-emerald-500 rounded-full animate-spin mb-4" />
        <p className="text-zinc-200 font-bold text-sm sm:text-base animate-pulse tracking-wide text-center">
          Loading Operational Dispatch Briefing & Satellite Maps...
        </p>
      </div>
    );
  }

  if (hasError || (!locationData && !bookingLoading && !locationLoading)) {
    return (
      <div className={`w-full p-8 bg-red-950/30 border border-red-900/50 rounded-3xl text-center ${className}`}>
        <AlertCircle className="w-12 h-12 text-red-400 mx-auto mb-3" />
        <h3 className="text-lg font-black text-white mb-1.5">Instruction Briefing Unavailable</h3>
        <p className="text-sm text-zinc-300 max-w-md mx-auto mb-6 break-words">
          Unable to locate the operational dispatch files for this venue. Please verify your booking status or contact support.
        </p>
        {onBack && (
          <button
            onClick={onBack}
            className="px-5 py-3 bg-zinc-800 hover:bg-zinc-700 text-white text-xs sm:text-sm font-bold rounded-xl transition-all cursor-pointer shadow-md"
          >
            ← Return to Calendar
          </button>
        )}
      </div>
    );
  }

  // =========================================================================
  // 3. PURE CSS/REACT PRINT PREVIEW MODE OVERLAY (SANDBOX WORKAROUND)
  // =========================================================================
  if (isPrintPreviewMode) {
    return (
      <div className="fixed inset-0 z-50 bg-slate-950/90 backdrop-blur-sm overflow-y-auto flex flex-col text-slate-900 antialiased p-3 sm:p-6 print-preview-container">
        <style>{`
          @media print {
            body {
              background-color: white !important;
              color: black !important;
            }
            .sticky, button, .no-print, .studio-toolbar {
              display: none !important;
            }
            .dispatch-print-document {
              width: 100% !important;
              max-width: 8.5in !important;
              margin: 0 auto !important;
              padding: 0.4in !important;
              box-shadow: none !important;
              border: 2px solid #000 !important;
              page-break-after: avoid !important;
              page-break-inside: avoid !important;
            }
            @page {
              size: 8.5in 11in portrait;
              margin: 0.4in;
            }
          }
        `}</style>
        
        {/* STICKY TOP STUDIO UTILITY BAR */}
        <header className="sticky top-0 z-50 bg-slate-900 border border-slate-800 text-white px-4 py-3 sm:px-6 sm:py-3.5 rounded-2xl shadow-2xl flex items-center justify-between gap-4 mb-6 max-w-5xl mx-auto w-full studio-toolbar">
          {/* Zone 1: Brand & Document Meta */}
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-emerald-500/15 border border-emerald-500/30 flex items-center justify-center text-emerald-400 shrink-0">
              <Printer className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <h2 className="text-sm sm:text-base font-black text-white tracking-tight truncate">
                Operational Dispatch Studio
              </h2>
              <div className="text-[11px] text-slate-400 font-medium truncate flex items-center gap-1.5">
                <span>Stall #{assignedStallNumber}</span>
                <span aria-hidden="true">·</span>
                <span>{bookingData?.targetDate || 'Scheduled Day'}</span>
              </div>
            </div>
          </div>

          {/* Zone 2 & 3: Controls & Primary Actions */}
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setIsCustomizerOpen(prev => !prev)}
              className={`flex items-center gap-1.5 px-3 py-2 text-xs font-bold rounded-xl transition-all cursor-pointer ${
                isCustomizerOpen
                  ? 'bg-emerald-500 text-slate-950 shadow-md font-black'
                  : 'bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700'
              }`}
              title="Toggle Layout Options Panel"
            >
              <Sliders className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Customize PDF</span>
            </button>

            <button
              type="button"
              onClick={handleCopyFullDispatch}
              className="hidden md:flex items-center gap-1.5 px-3 py-2 bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-bold rounded-xl border border-slate-700 transition-all cursor-pointer"
            >
              {allInfoCopied ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
              <span>{allInfoCopied ? 'Copied' : 'Copy Text'}</span>
            </button>

            <button
              type="button"
              onClick={handleTriggerSystemPrint}
              className="flex items-center gap-1.5 px-3 py-2 bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-bold rounded-xl border border-slate-700 transition-all cursor-pointer"
              title="Print via System Dialog"
            >
              <Printer className="w-3.5 h-3.5 text-emerald-400" />
              <span className="hidden sm:inline">Print</span>
            </button>

            <button
              type="button"
              onClick={handleDownloadPDF}
              disabled={isExportingPdf}
              className="flex items-center gap-1.5 px-3.5 py-2 bg-emerald-500 hover:bg-emerald-400 active:scale-95 text-slate-950 text-xs font-black rounded-xl shadow-lg transition-all cursor-pointer disabled:opacity-50"
            >
              <Download className="w-3.5 h-3.5" />
              <span>{isExportingPdf ? 'Exporting...' : 'Download PDF'}</span>
            </button>

            <button
              type="button"
              onClick={() => {
                setIsPrintPreviewMode(false);
                setShowPrintShortcutBanner(false);
              }}
              className="p-2 text-slate-400 hover:text-white hover:bg-slate-800 rounded-xl transition-colors cursor-pointer ml-1"
              title="Close Studio Overlay"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </header>

        {/* SANDBOX KEYBOARD PRINT SHORTCUT BANNER */}
        {showPrintShortcutBanner && (
          <div className="max-w-5xl mx-auto w-full mb-4 p-3.5 bg-amber-500/10 border border-amber-500/40 rounded-xl flex items-center justify-between gap-3 text-amber-200 shadow-lg text-xs font-medium no-print">
            <div className="flex items-center gap-2.5">
              <AlertCircle className="w-4 h-4 text-amber-400 shrink-0" />
              <span>Sandbox Notice: Press <strong>Ctrl + P</strong> (or <strong>Cmd + P</strong> on Mac) to print directly using device system dialog.</span>
            </div>
            <button
              type="button"
              onClick={() => setShowPrintShortcutBanner(false)}
              className="p-1 hover:bg-amber-500/20 rounded-lg text-amber-400 transition-colors shrink-0 cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        )}

        {/* SLEEK COLLAPSIBLE CUSTOMIZER PANEL */}
        {isCustomizerOpen && (
          <div className="bg-slate-900/95 border border-slate-800 text-white rounded-2xl p-4 shadow-2xl max-w-5xl mx-auto w-full mb-6 no-print text-xs animate-in fade-in slide-in-from-top-2 duration-200">
            <div className="flex items-center justify-between border-b border-slate-800 pb-2.5 mb-3">
              <div className="flex items-center gap-2 font-bold text-slate-200">
                <Sliders className="w-4 h-4 text-emerald-400" />
                <span>PDF Document Formatting Options</span>
              </div>
              <button
                type="button"
                onClick={() => setIsCustomizerOpen(false)}
                className="text-slate-400 hover:text-white text-[11px] font-semibold cursor-pointer"
              >
                Done
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
              {/* Section Toggles */}
              <div className="bg-slate-950 p-3 rounded-xl border border-slate-800/80 space-y-1.5">
                <span className="font-bold text-slate-400 uppercase text-[10px] tracking-wider block flex items-center gap-1">
                  <Eye className="w-3 h-3 text-sky-400" />
                  Visible Content
                </span>
                <label className="flex items-center gap-2 cursor-pointer text-slate-300 hover:text-white">
                  <input
                    type="checkbox"
                    checked={pdfLayoutConfig.showHeaderLogo}
                    onChange={e => setPdfLayoutConfig(prev => ({ ...prev, showHeaderLogo: e.target.checked }))}
                    className="accent-emerald-500 rounded cursor-pointer"
                  />
                  <span>Header Badge</span>
                </label>
                <label className="flex items-center gap-2 cursor-pointer text-slate-300 hover:text-white">
                  <input
                    type="checkbox"
                    checked={pdfLayoutConfig.visibleSections.maps}
                    onChange={e => setPdfLayoutConfig(prev => ({
                      ...prev,
                      visibleSections: { ...prev.visibleSections, maps: e.target.checked }
                    }))}
                    className="accent-emerald-500 rounded cursor-pointer"
                  />
                  <span>Stall GPS & Layout</span>
                </label>
                <label className="flex items-center gap-2 cursor-pointer text-slate-300 hover:text-white">
                  <input
                    type="checkbox"
                    checked={pdfLayoutConfig.visibleSections.contacts}
                    onChange={e => setPdfLayoutConfig(prev => ({
                      ...prev,
                      visibleSections: { ...prev.visibleSections, contacts: e.target.checked }
                    }))}
                    className="accent-emerald-500 rounded cursor-pointer"
                  />
                  <span>Contact Roster</span>
                </label>
                <label className="flex items-center gap-2 cursor-pointer text-slate-300 hover:text-white">
                  <input
                    type="checkbox"
                    checked={pdfLayoutConfig.visibleSections.perks}
                    onChange={e => setPdfLayoutConfig(prev => ({
                      ...prev,
                      visibleSections: { ...prev.visibleSections, perks: e.target.checked }
                    }))}
                    className="accent-emerald-500 rounded cursor-pointer"
                  />
                  <span>Sponsored Perks</span>
                </label>
              </div>

              {/* Font Scale */}
              <div className="bg-slate-950 p-3 rounded-xl border border-slate-800/80 space-y-2">
                <span className="font-bold text-slate-400 uppercase text-[10px] tracking-wider block flex items-center gap-1">
                  <Type className="w-3 h-3 text-amber-400" />
                  Text Density
                </span>
                <div className="flex items-center gap-1 bg-slate-900 p-1 rounded-lg border border-slate-700">
                  {(['small', 'normal', 'large'] as const).map(scale => (
                    <button
                      key={scale}
                      type="button"
                      onClick={() => setPdfLayoutConfig(prev => ({ ...prev, fontSize: scale }))}
                      className={`flex-1 py-1 text-[11px] font-bold rounded-md capitalize transition-colors cursor-pointer ${
                        pdfLayoutConfig.fontSize === scale
                          ? 'bg-emerald-500 text-slate-950 shadow-sm'
                          : 'text-slate-400 hover:text-white'
                      }`}
                    >
                      {scale}
                    </button>
                  ))}
                </div>
                <p className="text-[10px] text-slate-500">Adjust font density for print scaling.</p>
              </div>

              {/* Accent Color */}
              <div className="bg-slate-950 p-3 rounded-xl border border-slate-800/80 space-y-2">
                <span className="font-bold text-slate-400 uppercase text-[10px] tracking-wider block flex items-center gap-1">
                  <Palette className="w-3 h-3 text-emerald-400" />
                  Border Accent
                </span>
                <div className="flex items-center gap-2">
                  <input
                    type="color"
                    value={pdfLayoutConfig.accentColor}
                    onChange={e => setPdfLayoutConfig(prev => ({ ...prev, accentColor: e.target.value }))}
                    className="w-7 h-7 rounded-md border border-slate-700 bg-slate-900 cursor-pointer p-0.5 shrink-0"
                  />
                  <div className="flex items-center gap-1.5 flex-1">
                    {['#0f172a', '#047857', '#3730a3', '#9f1239', '#b45309'].map(color => (
                      <button
                        key={color}
                        type="button"
                        onClick={() => setPdfLayoutConfig(prev => ({ ...prev, accentColor: color }))}
                        style={{ backgroundColor: color }}
                        className="w-5 h-5 rounded-full border border-white/20 hover:scale-110 transition-transform cursor-pointer"
                        title={color}
                      />
                    ))}
                  </div>
                </div>
              </div>

              {/* Custom Guideline Note */}
              <div className="bg-slate-950 p-3 rounded-xl border border-slate-800/80 space-y-1.5">
                <span className="font-bold text-slate-400 uppercase text-[10px] tracking-wider block">
                  Footer Guidelines
                </span>
                <input
                  type="text"
                  placeholder="e.g., Check in with security upon arrival..."
                  value={pdfLayoutConfig.customFooterText}
                  onChange={e => setPdfLayoutConfig(prev => ({ ...prev, customFooterText: e.target.value }))}
                  className="w-full bg-slate-900 border border-slate-700 text-white p-2 rounded-lg text-xs outline-none focus:border-emerald-500 placeholder:text-slate-600"
                />
              </div>
            </div>
          </div>
        )}

        {/* 8.5" x 11" HIGH-CONTRAST DISPATCH DOCUMENT CANVAS */}
        <div
          id="dispatch-print-document"
          className={`bg-white border-2 rounded-2xl p-6 sm:p-10 max-w-4xl mx-auto w-full shadow-2xl space-y-6 dispatch-print-document transition-all ${
            pdfLayoutConfig.fontSize === 'small' ? 'text-xs' : (pdfLayoutConfig.fontSize === 'large' ? 'text-base' : 'text-sm')
          }`}
          style={{ borderColor: pdfLayoutConfig.accentColor }}
        >
          {/* HEADER SECTION */}
          <div className="border-b-2 pb-5" style={{ borderColor: pdfLayoutConfig.accentColor }}>
            <div className="flex items-center justify-between gap-2 flex-wrap mb-2">
              {pdfLayoutConfig.showHeaderLogo && (
                <span
                  className="text-xs font-black uppercase tracking-wider px-3 py-1 text-white rounded-md"
                  style={{ backgroundColor: pdfLayoutConfig.accentColor }}
                >
                  Official Operational Dispatch Sheet
                </span>
              )}
              <span className="text-xs font-mono font-bold text-slate-600">
                Generated: {new Date().toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })}
              </span>
            </div>

            <h1 className="text-2xl sm:text-3xl font-black text-slate-950 tracking-tight">
              {locationData?.name || 'Assigned Location'}
            </h1>
            <p className="text-sm font-bold text-slate-700 mt-1">
              📍 {locationData?.address || `${locationData?.city || ''}, ${locationData?.state || ''}`}
            </p>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 mt-4 pt-3 border-t border-slate-200 text-xs">
              <div className="p-2.5 bg-slate-50 border border-slate-300 rounded-lg">
                <span className="text-slate-500 font-bold block uppercase text-[10px]">Assigned Stall</span>
                <span className="text-base font-black text-emerald-700 font-mono">Stall #{assignedStallNumber}</span>
              </div>
              <div className="p-2.5 bg-slate-50 border border-slate-300 rounded-lg">
                <span className="text-slate-500 font-bold block uppercase text-[10px]">Service Date</span>
                <span className="text-sm font-bold text-slate-900 font-mono">{bookingData?.targetDate || 'Scheduled Day'}</span>
              </div>
              <div className="p-2.5 bg-slate-50 border border-slate-300 rounded-lg">
                <span className="text-slate-500 font-bold block uppercase text-[10px]">Shift Slot</span>
                <span className="text-sm font-bold text-slate-900">{bookingData?.targetTimeSlot || 'Operating Hours'}</span>
              </div>
              <div className="p-2.5 bg-slate-50 border border-slate-300 rounded-lg">
                <span className="text-slate-500 font-bold block uppercase text-[10px]">Status</span>
                <span className="text-sm font-bold uppercase text-slate-900">{bookingData?.status || 'Confirmed'}</span>
              </div>
            </div>
          </div>

          {/* GATE CODE & ACCESS BLOCK */}
          <div
            className="p-4 sm:p-5 border-2 border-dashed bg-slate-50 rounded-xl flex flex-col sm:flex-row sm:items-center justify-between gap-4"
            style={{ borderColor: pdfLayoutConfig.accentColor }}
          >
            <div>
              <span className="text-xs font-black uppercase text-slate-600 tracking-wider block">
                Perimeter Vehicle Gate / Keypad Access Code
              </span>
              <span className="text-3xl sm:text-4xl font-mono font-black text-slate-950 tracking-widest mt-1 block">
                {gateCode}
              </span>
            </div>
            <div className="text-xs text-slate-600 max-w-xs font-medium">
              Enter code directly at the security entry keypad upon arrival at the vehicle perimeter.
            </div>
          </div>

          {/* STALL SPECIFICATIONS & LOCATION GPS */}
          {pdfLayoutConfig.visibleSections.maps && (
            <div className="border border-slate-300 rounded-xl p-4 sm:p-5 space-y-3">
              <h3 className="text-sm font-black uppercase tracking-wider text-slate-900 border-b border-slate-200 pb-2">
                Food Truck Parking Stall Layout & GPS Coordinates
              </h3>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
                <div>
                  <span className="font-bold text-slate-700 block">Exact Stall GPS Coordinates:</span>
                  <span className="font-mono text-sm font-bold text-slate-900 tabular-nums">
                    {stallCoordinates.lat.toFixed(5)}, {stallCoordinates.lng.toFixed(5)}
                  </span>
                </div>
                <div>
                  <span className="font-bold text-slate-700 block">Allocated Footprint:</span>
                  <span className="font-mono text-sm font-bold text-slate-900 tabular-nums">
                    {assignedStallConfig?.spotLengthFeet || 30}ft length × {assignedStallConfig?.spotWidthFeet || 12}ft width
                  </span>
                </div>
              </div>
              {assignedStallConfig?.parkingInstructions && (
                <div className="pt-2 text-xs text-slate-800 bg-slate-50 p-3 rounded-lg border border-slate-200">
                  <strong>Driver Spot Notes:</strong> {assignedStallConfig.parkingInstructions}
                </div>
              )}
            </div>
          )}

          {/* ON-SITE COORDINATOR CONTACT ROSTER */}
          {pdfLayoutConfig.visibleSections.contacts && (
            <div className="border border-slate-300 rounded-xl p-4 sm:p-5 space-y-3">
              <h3 className="text-sm font-black uppercase tracking-wider text-slate-900 border-b border-slate-200 pb-2">
                On-Site Coordinator Roster (Direct Call)
              </h3>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                {contactList.map((contact: any, idx: number) => (
                  <div key={contact.id || idx} className="p-3 bg-slate-50 border border-slate-200 rounded-lg space-y-1">
                    <div className="font-black text-sm text-slate-950">{contact.name || 'Site Lead'}</div>
                    <div className="text-xs font-semibold text-slate-600">{contact.role || 'Site Operations'}</div>
                    <div className="font-mono font-bold text-slate-900 pt-1 tabular-nums">
                      📞 {contact.phone || 'No phone listed'}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* AMENITIES & SITE POLICIES */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="border border-slate-300 rounded-xl p-4 text-xs space-y-2">
              <h4 className="font-black uppercase tracking-wider text-slate-900">Restrooms & Sanitation</h4>
              <p className="text-slate-700 leading-relaxed font-medium">
                {locationData?.cmsText?.restroomsAndBadges || 
                 locationData?.bathroomLocation || 
                 locationData?.amenities?.bathroomLocation || 
                 'Restrooms located inside main lobby entrance (East Wing). Driver badge or vendor apron required for security desk pass.'}
              </p>
            </div>

            <div className="border border-slate-300 rounded-xl p-4 text-xs space-y-2">
              <h4 className="font-black uppercase tracking-wider text-slate-900">Off-Site Crew Parking</h4>
              <p className="text-slate-700 leading-relaxed font-medium">
                {locationData?.staffParkingInstructions || 
                 locationData?.amenities?.staffParkingInstructions || 
                 'Park support vehicles in designated Level P2 yellow stalls. Display Vendor Crew pass.'}
              </p>
              <div className="font-mono text-[11px] text-slate-600 pt-1 font-bold tabular-nums">
                Crew GPS: {staffParkingCoordinates.lat.toFixed(5)}, {staffParkingCoordinates.lng.toFixed(5)}
              </div>
            </div>
          </div>

          {/* SPONSORED PROMOTIONS (IF ACTIVE & TOGGLED VISIBLE) */}
          {pdfLayoutConfig.visibleSections.perks && activePerksList.length > 0 && (
            <div className="border border-slate-300 rounded-xl p-4 text-xs space-y-2 bg-slate-50">
              <h4 className="font-black uppercase tracking-wider text-slate-900">Sponsored Venue Promotions</h4>
              {activePerksList.map((perk, idx) => (
                <div key={perk.id || idx} className="p-2.5 bg-white border border-slate-200 rounded-lg">
                  <div className="font-black text-slate-900">{perk.campaignName} ({perk.discountValue}% OFF)</div>
                  <p className="text-slate-700 mt-0.5">{perk.redemptionTerms}</p>
                </div>
              ))}
            </div>
          )}

          {/* CUSTOM FOOTER GUIDELINE / LIABILITY NOTE */}
          {pdfLayoutConfig.customFooterText && (
            <div className="pt-2 text-center text-xs font-bold text-slate-800 bg-slate-50 p-3 rounded-lg border border-slate-300">
              📌 Driver Guideline: {pdfLayoutConfig.customFooterText}
            </div>
          )}

          {/* FOOTER NOTICE */}
          <div className="pt-4 border-t border-slate-200 text-center text-[11px] text-slate-500 font-medium">
            Food Truck Operational Logistics Sheet • Confidential Driver Briefing
          </div>
        </div>

      </div>
    );
  }

  // =========================================================================
  // STANDARD INTERACTIVE PORTAL VIEW
  // =========================================================================
  return (
    <div className={`w-full flex flex-col gap-6 sm:gap-8 text-zinc-100 ${className} location-instruction-container`}>
      
      {/* ========================================================================= */}
      {/* ADMINISTRATIVE MAP ENGINE SELECTOR BAR                                      */}
      {/* ========================================================================= */}
      <div className="bg-slate-900 border border-slate-800 text-slate-200 px-4 py-2.5 rounded-2xl shadow-lg flex flex-wrap items-center justify-between gap-3 w-full text-xs font-semibold">
        <div className="flex items-center gap-2">
          <Compass className="w-4 h-4 text-emerald-400 shrink-0" />
          <span>🗺️ Map Engine Selector:</span>
          <span className="text-slate-400 font-mono text-[11px]">
            ({useGoogleMaps ? 'Google Maps JS API' : 'OpenStreetMap / Leaflet Engine'})
          </span>
        </div>
        <div className="flex items-center gap-1.5 bg-slate-950 p-1 rounded-xl border border-slate-800">
          <button
            type="button"
            onClick={() => setUseGoogleMaps(false)}
            className={`px-3 py-1.5 rounded-lg font-bold transition-all cursor-pointer ${
              !useGoogleMaps
                ? 'bg-emerald-500 text-slate-950 shadow-md'
                : 'text-slate-400 hover:text-white hover:bg-slate-800'
            }`}
          >
            Use OpenStreetMap
          </button>
          <button
            type="button"
            onClick={() => setUseGoogleMaps(true)}
            className={`px-3 py-1.5 rounded-lg font-bold transition-all cursor-pointer ${
              useGoogleMaps
                ? 'bg-emerald-500 text-slate-950 shadow-md'
                : 'text-slate-400 hover:text-white hover:bg-slate-800'
            }`}
          >
            Use Google Maps
          </button>
        </div>
      </div>

      {/* ========================================================================= */}
      {/* SECTION 1: HEADER SUMMARY & OPERATIONAL DISPATCH BANNER                     */}
      {/* ========================================================================= */}
      <section className="bg-zinc-900 border border-zinc-800 p-5 sm:p-7 rounded-3xl shadow-xl">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-5">
          <div className="flex items-start gap-4 sm:gap-5 min-w-0">
            <div className="w-12 h-12 sm:w-14 sm:h-14 rounded-2xl bg-emerald-500/10 border border-emerald-500/25 flex items-center justify-center text-emerald-400 shrink-0 shadow-inner mt-0.5">
              <Compass className="w-6 h-6 sm:w-7 sm:h-7" />
            </div>
            
            {/* Context & Address Block with Text Wrapping */}
            <div className="min-w-0 flex-1 space-y-1.5">
              <div className="flex items-center gap-2 flex-wrap">
                <span className="text-xs font-black tracking-wider uppercase px-3 py-1 rounded-full bg-emerald-500/20 text-emerald-300 border border-emerald-500/30">
                  Operational Dispatch Sheet
                </span>
                <span className="text-xs font-black px-3 py-1 rounded-full bg-zinc-800 text-zinc-200 border border-zinc-700">
                  Assigned Stall #{assignedStallNumber}
                </span>
                {bookingData?.status && (
                  <span className="text-xs font-bold px-3 py-1 rounded-full bg-zinc-800 text-zinc-300 capitalize border border-zinc-700">
                    {bookingData.status}
                  </span>
                )}
                {(isOfflineMode || (!snapshotBooking && !fetchedBooking && cachedBriefing)) && (
                  <span className="text-xs font-black px-3 py-1 rounded-full bg-amber-500/20 text-amber-300 border border-amber-500/40 flex items-center gap-1.5 animate-pulse">
                    <span className="w-2 h-2 rounded-full bg-amber-400" />
                    <span>Offline Cache Active</span>
                  </span>
                )}
              </div>

              {/* Location Title - Wrapped cleanly */}
              <h1 className="text-xl sm:text-2xl md:text-3xl font-black tracking-tight text-white break-words leading-tight pt-1">
                {locationData?.name || 'Assigned Location'}
              </h1>

              {/* Full Address - No Truncate, Wrapped Fluidly */}
              <div className="text-xs sm:text-sm text-zinc-300 flex items-start gap-2 pt-0.5 font-medium break-words leading-relaxed">
                <MapPin className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
                <span className="break-words">
                  {locationData?.address || `${locationData?.city || 'Bellevue'}, ${locationData?.state || 'WA'} ${locationData?.zipCode || ''}`}
                </span>
              </div>

              {/* Target Date & Operating Slot */}
              {bookingData?.targetDate && (
                <div className="flex items-center gap-4 sm:gap-6 pt-1 text-xs sm:text-sm text-zinc-300 font-medium flex-wrap">
                  <span className="flex items-center gap-1.5">
                    <Calendar className="w-4 h-4 text-emerald-400 shrink-0" />
                    <strong>Date:</strong> {bookingData.targetDate}
                  </span>
                  {bookingData.targetTimeSlot && (
                    <span className="flex items-center gap-1.5">
                      <Clock className="w-4 h-4 text-sky-400 shrink-0" />
                      <strong>Shift Slot:</strong> {formatSlot12h(bookingData.targetTimeSlot)}
                    </span>
                  )}
                </div>
              )}
            </div>
          </div>

          {/* Action Button Controls: Open Dispatch Studio */}
          <div className="flex items-center gap-3 self-start lg:self-center shrink-0 pt-2 lg:pt-0">
            <button
              type="button"
              onClick={handleOpenPrintPreview}
              className="flex items-center gap-2 px-5 py-3.5 bg-emerald-500 hover:bg-emerald-400 active:scale-95 text-slate-950 text-xs sm:text-sm font-black rounded-2xl shadow-lg transition-all cursor-pointer min-h-[48px]"
              title="Open Print & PDF Customizer Studio"
            >
              <Printer className="w-4 h-4 text-slate-950" />
              <span>Print & PDF Studio</span>
            </button>

            {onBack && (
              <button
                type="button"
                onClick={onBack}
                className="px-4 py-3.5 bg-zinc-800/80 hover:bg-zinc-700 active:scale-95 text-zinc-300 text-xs sm:text-sm font-bold rounded-2xl border border-zinc-700 transition-all cursor-pointer min-h-[48px]"
              >
                Back
              </button>
            )}
          </div>
        </div>
      </section>

      {/* ========================================================================= */}
      {/* SECTION 2: ASSIGNED FOOD TRUCK STALL SATELLITE MAP CANVAS                  */}
      {/* ========================================================================= */}
      <section className="bg-zinc-900 border border-zinc-800 rounded-3xl p-5 sm:p-7 flex flex-col shadow-xl">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-4">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-emerald-500/20 text-emerald-300 flex items-center justify-center font-black text-sm shrink-0">
              #{assignedStallNumber}
            </div>
            <div>
              <h2 className="text-base sm:text-lg md:text-xl font-black text-white">
                Food Truck Stall Pin & Perimeter Boundary Box
              </h2>
              <p className="text-xs sm:text-sm text-zinc-400">
                Assigned parking stall #{assignedStallNumber} with high-precision bounding dimensions
              </p>
            </div>
          </div>

          {/* Interactive Satellite / Roadmap Switcher */}
          <div className="flex items-center gap-1 bg-zinc-950 p-1.5 rounded-2xl border border-zinc-800 self-start sm:self-auto">
            <button
              type="button"
              onClick={() => setMainMapType('hybrid')}
              className={`px-3.5 py-2 text-xs font-black rounded-xl transition-all cursor-pointer min-h-[38px] ${
                mainMapType === 'hybrid' ? 'bg-emerald-500 text-black shadow-md' : 'text-zinc-400 hover:text-white'
              }`}
            >
              Satellite
            </button>
            <button
              type="button"
              onClick={() => setMainMapType('roadmap')}
              className={`px-3.5 py-2 text-xs font-black rounded-xl transition-all cursor-pointer min-h-[38px] ${
                mainMapType === 'roadmap' ? 'bg-emerald-500 text-black shadow-md' : 'text-zinc-400 hover:text-white'
              }`}
            >
              Roadmap
            </button>
          </div>
        </div>

        {/* Map Canvas: Dynamic Engine Render */}
        <div className="w-full h-80 sm:h-96 rounded-2xl overflow-hidden border border-zinc-800 relative bg-zinc-950">
          {useGoogleMaps ? (
            <div ref={mainMapContainerRef} className="w-full h-full" />
          ) : (
            <MapContainer
              key={`osm-main-${stallCoordinates.lat}-${stallCoordinates.lng}`}
              center={[stallCoordinates.lat, stallCoordinates.lng]}
              zoom={19}
              scrollWheelZoom={false}
              style={{ height: '100%', width: '100%' }}
            >
              <TileLayer
                key={`tile-main-${mainMapType}`}
                url={mainMapType === 'hybrid' ? ESRI_SATELLITE_TILE_URL : OSM_TILE_URL}
                attribution={mainMapType === 'hybrid' ? ESRI_SATELLITE_ATTRIBUTION : OSM_TILE_ATTRIBUTION}
                maxZoom={19}
              />
              <Marker
                position={[stallCoordinates.lat, stallCoordinates.lng]}
                icon={stallLeafletIcon}
              >
                <Popup>
                  <div className="text-xs font-sans text-slate-900 font-bold p-1">
                    Stall #{assignedStallNumber} - {locationData?.name || 'Assigned Spot'}
                  </div>
                </Popup>
              </Marker>
              <Rectangle
                bounds={[
                  [stallLeafletBounds.south, stallLeafletBounds.west],
                  [stallLeafletBounds.north, stallLeafletBounds.east]
                ]}
                pathOptions={{ color: '#10b981', weight: 2.5, fillColor: '#34d399', fillOpacity: 0.35 }}
              />
            </MapContainer>
          )}
          
          <div className="absolute top-3 left-3 z-[1000] bg-zinc-950/90 backdrop-blur-md border border-emerald-500/30 px-3.5 py-2 rounded-xl text-xs font-black text-emerald-300 flex items-center gap-2 shadow-lg">
            <span className="w-2.5 h-2.5 rounded-full bg-emerald-400 animate-pulse" />
            <span>Assigned Stall #{assignedStallNumber} Active Pin ({useGoogleMaps ? 'Google Maps' : 'OpenStreetMap'})</span>
          </div>
        </div>

        {/* Stall Dimensions & Instructions */}
        <div className="mt-4 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 text-xs sm:text-sm text-zinc-300 pt-3.5 border-t border-zinc-800">
          <div className="flex items-center gap-2 flex-wrap">
            <span className="font-bold text-white">Stall Footprint:</span>
            <span className="font-mono text-emerald-400 font-bold">
              {assignedStallConfig?.spotLengthFeet || 30}ft length × {assignedStallConfig?.spotWidthFeet || 12}ft width
            </span>
          </div>
          {assignedStallConfig?.parkingInstructions && (
            <p className="text-zinc-300 text-xs sm:text-sm font-medium italic break-words">
              "{assignedStallConfig.parkingInstructions}"
            </p>
          )}
        </div>
      </section>

      {/* ========================================================================= */}
      {/* SECTION 3: PERIMETER GATE & ENTRY SECURITY ACCESS                         */}
      {/* ========================================================================= */}
      <section className="bg-zinc-900 border border-zinc-800 p-5 sm:p-7 rounded-3xl flex flex-col justify-between shadow-xl">
        <div>
          <div className="flex items-center justify-between gap-2 mb-3">
            <div className="flex items-center gap-2.5">
              <Key className="w-5 h-5 text-emerald-400 shrink-0" />
              <h2 className="text-sm sm:text-base font-black uppercase tracking-wider text-zinc-200">
                Gate & Perimeter Entry Passcode
              </h2>
            </div>
            <span className="text-xs font-bold px-3 py-1 rounded-full bg-zinc-800 text-zinc-300 border border-zinc-700">
              Authorized Crew
            </span>
          </div>

          <p className="text-xs sm:text-sm text-zinc-300 mb-4 leading-relaxed">
            Enter this static security passcode at the gatepad or entry call box upon arrival:
          </p>

          {/* High-contrast Passcode Block */}
          <div className="bg-zinc-950 border border-emerald-500/30 rounded-2xl p-4 sm:p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4 shadow-inner">
            <div>
              <span className="text-xs text-zinc-400 block uppercase font-mono tracking-wider font-bold mb-1">
                Perimeter Access Code
              </span>
              <span className="text-2xl sm:text-3xl md:text-4xl font-mono font-black tracking-widest text-emerald-300 break-all">
                {gateCode}
              </span>
            </div>

            {gateCode !== 'NOT REQUIRED' && (
              <button
                type="button"
                onClick={() => handleCopy(gateCode, 'gateCode')}
                className="flex items-center justify-center gap-2 px-5 py-3.5 bg-emerald-500/15 hover:bg-emerald-500/25 active:scale-95 border border-emerald-500/40 text-emerald-300 text-sm font-black rounded-xl transition-all cursor-pointer min-h-[48px] shadow-sm self-start sm:self-auto"
                title="Copy Access Code"
              >
                {copiedKey === 'gateCode' ? (
                  <>
                    <Check className="w-4 h-4 text-emerald-400" />
                    <span>Copied!</span>
                  </>
                ) : (
                  <>
                    <Copy className="w-4 h-4" />
                    <span>Copy Code</span>
                  </>
                )}
              </button>
            )}
          </div>
        </div>

        <div className="mt-4 pt-3.5 border-t border-zinc-800 text-xs sm:text-sm text-zinc-400 flex items-center gap-2">
          <ShieldCheck className="w-4 h-4 text-emerald-400 shrink-0" />
          <span>Passcodes are verified and maintained directly by the venue management team.</span>
        </div>
      </section>

      {/* ========================================================================= */}
      {/* SECTION 4: ON-SITE OPERATIONAL COORDINATOR DECK                           */}
      {/* ========================================================================= */}
      <section className="bg-zinc-900 border border-zinc-800 p-5 sm:p-7 rounded-3xl flex flex-col justify-between shadow-xl">
        <div>
          <div className="flex items-center justify-between gap-2 mb-3">
            <div className="flex items-center gap-2.5">
              <UserCheck className="w-5 h-5 text-sky-400 shrink-0" />
              <h2 className="text-sm sm:text-base font-black uppercase tracking-wider text-zinc-200">
                On-Site Coordinator & Dispatch Deck
              </h2>
            </div>
            <span className="text-xs font-bold px-3 py-1 rounded-full bg-sky-500/15 text-sky-300 border border-sky-500/30">
              Direct Contact
            </span>
          </div>

          <p className="text-xs sm:text-sm text-zinc-300 mb-4 leading-relaxed">
            Tap any contact profile below for immediate telephone dispatch with the site team:
          </p>

          {/* Contact Cards with Full Text Wrapping & Large Touch Targets */}
          <div className="flex flex-col gap-3.5">
            {contactList.length === 0 ? (
              <div className="p-5 bg-zinc-950/60 border border-zinc-800 rounded-2xl text-center text-xs sm:text-sm text-zinc-400">
                No direct telephone dispatch listed. Coordinate via in-app messaging.
              </div>
            ) : (
              contactList.map((contact: any, idx: number) => (
                <div 
                  key={contact.id || idx}
                  className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-4 sm:p-5 bg-zinc-950 border border-zinc-800 hover:border-zinc-700 rounded-2xl transition-all"
                >
                  <div className="min-w-0 flex-1 space-y-0.5">
                    <h3 className="text-base sm:text-lg font-black text-white break-words leading-tight">
                      {contact.name || 'Coordinator'}
                    </h3>
                    <p className="text-xs sm:text-sm font-bold text-sky-400 break-words">
                      {contact.role || 'Site Operations Manager'}
                    </p>
                    {contact.phone && (
                      <p className="text-xs font-mono text-zinc-400 sm:hidden pt-0.5 break-all">
                        {contact.phone}
                      </p>
                    )}
                  </div>

                  {contact.phone ? (
                    <a
                      href={`tel:${contact.phone.replace(/[^0-9+]/g, '')}`}
                      className="flex items-center justify-center gap-2 px-5 py-3.5 bg-sky-500 hover:bg-sky-400 active:scale-95 text-slate-950 text-xs sm:text-sm font-black rounded-xl transition-all shrink-0 cursor-pointer min-h-[48px] min-w-[90px] shadow-md self-start sm:self-auto"
                    >
                      <Phone className="w-4 h-4 shrink-0" />
                      <span>Call Now</span>
                    </a>
                  ) : (
                    <span className="text-xs text-zinc-500 italic">No Phone Listed</span>
                  )}
                </div>
              ))
            )}
          </div>
        </div>

        <div className="mt-4 pt-3.5 border-t border-zinc-800 text-xs sm:text-sm text-zinc-400 flex items-center gap-2">
          <Info className="w-4 h-4 text-sky-400 shrink-0" />
          <span>Drivers: Notify the on-site coordinator 15 minutes prior to lot arrival.</span>
        </div>
      </section>

      {/* ========================================================================= */}
      {/* SECTION 5: FACILITY AMENITIES & RESTROOM GUIDELINES                       */}
      {/* ========================================================================= */}
      <section className="bg-zinc-900 border border-zinc-800 p-5 sm:p-7 rounded-3xl flex flex-col justify-between shadow-xl">
        <div>
          <div className="flex items-center justify-between gap-2 mb-3">
            <div className="flex items-center gap-2.5">
              <FileText className="w-5 h-5 text-amber-400 shrink-0" />
              <h2 className="text-sm sm:text-base font-black uppercase tracking-wider text-zinc-200">
                Site Badging & Facility Restrooms
              </h2>
            </div>
            <span className="text-xs font-bold px-3 py-1 rounded-full bg-amber-500/15 text-amber-300 border border-amber-500/30">
              Facility Policy
            </span>
          </div>

          <div className="flex flex-col gap-4">
            {/* Restroom guidance */}
            <div className="p-4 sm:p-5 bg-zinc-950 border border-zinc-800 rounded-2xl">
              <span className="text-xs uppercase font-black text-amber-400 tracking-wider block mb-1.5">
                Restroom & Sanitation Access
              </span>
              <p className="text-xs sm:text-sm text-zinc-200 leading-relaxed font-medium break-words">
                {locationData?.cmsText?.restroomsAndBadges || 
                 locationData?.bathroomLocation || 
                 locationData?.amenities?.bathroomLocation || 
                 'Restrooms are located inside the main lobby entrance (East Wing). Driver badge or vendor apron is required for the security desk pass.'}
              </p>
            </div>

            {/* Badging & compliance */}
            <div className="p-4 sm:p-5 bg-zinc-950 border border-zinc-800 rounded-2xl">
              <span className="text-xs uppercase font-black text-zinc-400 tracking-wider block mb-1.5">
                Vendor Badging & Health Permits
              </span>
              <p className="text-xs sm:text-sm text-zinc-200 leading-relaxed font-medium break-words">
                {locationData?.complianceNotes || 
                 'All food service personnel must display current municipal health permits and vehicle registration clearly on the dashboard.'}
              </p>
            </div>
          </div>
        </div>

        <div className="mt-4 pt-3.5 border-t border-zinc-800 text-xs sm:text-sm text-zinc-400 flex items-center gap-2">
          <Info className="w-4 h-4 text-amber-400 shrink-0" />
          <span>Please comply with all local property health and security directives.</span>
        </div>
      </section>

      {/* ========================================================================= */}
      {/* SECTION 6: OFF-SITE STAFF & CREW DEPOT PARKING                            */}
      {/* ========================================================================= */}
      <section className="bg-zinc-900 border border-zinc-800 rounded-3xl p-5 sm:p-7 shadow-xl">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-5">
          <div className="flex items-start sm:items-center gap-3.5">
            <div className="w-11 h-11 rounded-2xl bg-sky-500/10 border border-sky-500/20 flex items-center justify-center text-sky-400 shrink-0 mt-0.5 sm:mt-0">
              <Car className="w-6 h-6" />
            </div>
            <div>
              <div className="flex items-center gap-2 flex-wrap">
                <h2 className="text-base sm:text-lg md:text-xl font-black text-white">
                  Off-Site Staff & Crew Parking
                </h2>
                <span className="text-xs font-black px-2.5 py-0.5 rounded-full bg-sky-500/20 text-sky-300 border border-sky-500/30">
                  {locationData?.staffParkingCount || locationData?.amenities?.staffParkingCount || 2} Reserved Stalls
                </span>
              </div>
              <p className="text-xs sm:text-sm text-zinc-400 mt-0.5">
                Dedicated secondary depot for prep staff, transport vans, and shift transfers.
              </p>
            </div>
          </div>

          {/* Action Button: Launch Crew Navigation */}
          <button
            type="button"
            onClick={handleLaunchStaffNavigation}
            className="flex items-center justify-center gap-2 px-5 py-3.5 bg-gradient-to-r from-sky-500 to-blue-600 hover:from-sky-400 hover:to-blue-500 active:scale-95 text-white text-xs sm:text-sm font-black rounded-2xl shadow-lg shadow-sky-500/20 transition-all cursor-pointer shrink-0 min-h-[48px] self-start sm:self-auto"
          >
            <Navigation className="w-4 h-4" />
            <span>🗺️ Launch Crew Navigation</span>
          </button>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          {/* Secondary Map Canvas: Exclusively Using React Ref */}
          <div className="lg:col-span-7 flex flex-col gap-2">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-bold text-zinc-400">Crew Depot Map View</span>
              
              {/* INTERACTIVE MAP TYPE SWITCHER BUTTON BLOCK */}
              <div className="flex items-center gap-1 bg-zinc-950 p-1 rounded-xl border border-zinc-800">
                <button
                  type="button"
                  onClick={() => setStaffMapType('hybrid')}
                  className={`px-3 py-1 text-xs font-bold rounded-lg transition-all cursor-pointer ${
                    staffMapType === 'hybrid' ? 'bg-sky-500 text-black shadow-sm' : 'text-zinc-400 hover:text-white'
                  }`}
                >
                  Satellite
                </button>
                <button
                  type="button"
                  onClick={() => setStaffMapType('roadmap')}
                  className={`px-3 py-1 text-xs font-bold rounded-lg transition-all cursor-pointer ${
                    staffMapType === 'roadmap' ? 'bg-sky-500 text-black shadow-sm' : 'text-zinc-400 hover:text-white'
                  }`}
                >
                  Roadmap
                </button>
              </div>
            </div>

            <div className="h-64 sm:h-72 rounded-2xl overflow-hidden border border-zinc-800 relative bg-zinc-950">
              {useGoogleMaps ? (
                <div ref={staffMapContainerRef} className="w-full h-full" />
              ) : (
                <MapContainer
                  key={`osm-staff-${staffParkingCoordinates.lat}-${staffParkingCoordinates.lng}`}
                  center={[staffParkingCoordinates.lat, staffParkingCoordinates.lng]}
                  zoom={18}
                  scrollWheelZoom={false}
                  style={{ height: '100%', width: '100%' }}
                >
                  <TileLayer
                    key={`tile-staff-${staffMapType}`}
                    url={staffMapType === 'hybrid' ? ESRI_SATELLITE_TILE_URL : OSM_TILE_URL}
                    attribution={staffMapType === 'hybrid' ? ESRI_SATELLITE_ATTRIBUTION : OSM_TILE_ATTRIBUTION}
                    maxZoom={19}
                  />
                  <Marker
                    position={[staffParkingCoordinates.lat, staffParkingCoordinates.lng]}
                    icon={staffLeafletIcon}
                  >
                    <Popup>
                      <div className="text-xs font-sans text-slate-900 font-bold p-1">
                        Off-Site Staff & Crew Parking: {locationData?.name || ''}
                      </div>
                    </Popup>
                  </Marker>
                </MapContainer>
              )}
              <div className="absolute top-3 left-3 z-[1000] bg-zinc-950/85 backdrop-blur-md px-3 py-1.5 rounded-xl text-xs font-bold text-sky-300 border border-sky-500/30 flex items-center gap-1.5 shadow-md">
                <span className="w-2 h-2 rounded-full bg-sky-400 animate-pulse" />
                <span>Crew Depot Location Pin ({useGoogleMaps ? 'Google Maps' : 'OpenStreetMap'})</span>
              </div>
            </div>
          </div>

          {/* Text Instructions & Coordinates */}
          <div className="lg:col-span-5 flex flex-col justify-between gap-3">
            <div className="p-4 sm:p-5 bg-zinc-950 border border-zinc-800 rounded-2xl flex-1">
              <span className="text-xs uppercase font-black text-sky-400 tracking-wider block mb-1.5">
                Crew Parking Instructions
              </span>
              <p className="text-xs sm:text-sm text-zinc-200 leading-relaxed font-medium break-words">
                {locationData?.staffParkingInstructions || 
                 locationData?.amenities?.staffParkingInstructions || 
                 locationData?.cmsText?.staffParkingInstructions || 
                 'Park in the designated secondary lower tiered garage (Level P2, marked Yellow Stalls). Display Vendor Crew pass on dashboard to prevent towing.'}
              </p>
            </div>

            <div className="p-3.5 bg-zinc-950 border border-zinc-800 rounded-2xl text-xs text-zinc-400 flex items-center gap-2 break-all">
              <Info className="w-4 h-4 text-sky-400 shrink-0" />
              <span>GPS Coordinates: {staffParkingCoordinates.lat.toFixed(5)}, {staffParkingCoordinates.lng.toFixed(5)}</span>
            </div>
          </div>
        </div>
      </section>

      {/* ========================================================================= */}
      {/* SECTION 7: SPONSORED VENUE PERKS & PROMOS                                 */}
      {/* ========================================================================= */}
      {activePerksList.length > 0 && (
        <section className="bg-gradient-to-r from-purple-950/40 via-zinc-900 to-indigo-950/30 border border-purple-800/40 rounded-3xl p-5 sm:p-7 shadow-xl relative overflow-hidden">
          <div className="flex items-start sm:items-center gap-3.5 mb-5">
            <div className="w-11 h-11 rounded-2xl bg-purple-500/10 border border-purple-500/20 flex items-center justify-center text-purple-400 shrink-0 mt-0.5 sm:mt-0">
              <Gift className="w-6 h-6" />
            </div>
            <div>
              <div className="flex items-center gap-2 flex-wrap">
                <h2 className="text-base sm:text-lg md:text-xl font-black text-white">
                  Sponsored Venue Perks & Tenant Promos
                </h2>
                <span className="text-xs font-black px-2.5 py-0.5 rounded-full bg-purple-500/20 text-purple-300 border border-purple-500/30">
                  Tap Badge to Expand
                </span>
              </div>
              <p className="text-xs sm:text-sm text-zinc-400 mt-0.5">
                Special terms provided by the property host to drive lunchtime traffic.
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {activePerksList.map((perk, idx) => {
              const perkKey = perk.id || `perk-${idx}`;
              const isExpanded = Boolean(expandedPerkIds[perkKey]);

              return (
                <div 
                  key={perkKey}
                  onClick={() => togglePerkExpand(perkKey)}
                  className={`bg-zinc-950/90 border p-4 sm:p-5 rounded-2xl flex flex-col justify-between gap-3 shadow-md transition-all cursor-pointer select-none ${
                    isExpanded 
                      ? 'border-purple-500 shadow-purple-500/10 ring-1 ring-purple-500/50' 
                      : 'border-purple-500/30 hover:border-purple-500/60'
                  }`}
                >
                  <div className="space-y-2">
                    <div className="flex items-start justify-between gap-2">
                      <h3 className="text-sm sm:text-base font-black text-purple-200 break-words leading-snug">
                        {perk.campaignName}
                      </h3>
                      <span className="text-xs font-black font-mono text-emerald-400 px-2.5 py-1 rounded-lg bg-emerald-500/15 border border-emerald-500/30 shrink-0">
                        {perk.discountType === 'percentage' 
                          ? `${perk.discountValue}% OFF` 
                          : perk.discountType === 'flat' 
                            ? `$${perk.discountValue.toFixed(2)} OFF` 
                            : 'SPECIAL PERK'}
                      </span>
                    </div>

                    {/* Expandable Terms - Fluid Wrapping */}
                    <div>
                      <p className={`text-xs sm:text-sm text-zinc-300 leading-relaxed font-medium break-words ${
                        !isExpanded ? 'line-clamp-2' : ''
                      }`}>
                        {perk.redemptionTerms}
                      </p>
                    </div>
                  </div>

                  <div className="pt-2.5 border-t border-zinc-800/80 flex items-center justify-between text-xs text-purple-300 font-bold">
                    <span className="flex items-center gap-1.5">
                      <Sparkles className="w-3.5 h-3.5 text-purple-400" />
                      <span>Host Sponsored</span>
                    </span>
                    
                    <div className="flex items-center gap-1 text-purple-400">
                      <span>{isExpanded ? 'Collapse' : 'Tap to Read'}</span>
                      {isExpanded ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      )}

    </div>
  );
};

export default LocationInstructionDetail;
