import React, { useEffect, useRef, useState } from 'react';
import { useSearchParams, useNavigate } from 'react-router-dom';
import { qrAnalyticsService, QrGeoSource } from '../services/qrAnalyticsService';
import { qrCodeService } from '../services/qrCodeService';
import { foodieGpsCacheService } from '../services/foodieGpsCacheService';
import { useAuth } from '../firebase';
import { sanitizePublicQrUrl } from '../utils/qrUrlGuard';
import { RefreshCw, QrCode, MapPin, ArrowRight, CheckCircle2, ExternalLink, Globe } from 'lucide-react';

interface IpGeoResult {
  lat: number;
  lng: number;
  label: string;
}

async function fetchIpGeolocation(): Promise<IpGeoResult | null> {
  // Primary IP geolocation lookup (HTTPS, CORS-enabled, no key required)
  try {
    const controller = new AbortController();
    const t = setTimeout(() => controller.abort(), 3500);
    const res = await fetch('https://ipwho.is/', { signal: controller.signal });
    clearTimeout(t);
    if (res.ok) {
      const data = await res.json();
      if (data && data.success !== false && typeof data.latitude === 'number' && typeof data.longitude === 'number') {
        const city = data.city || 'Unknown City';
        const region = data.region_code || data.region || '';
        return {
          lat: data.latitude,
          lng: data.longitude,
          label: `IP Location (${city}${region ? `, ${region}` : ''})`
        };
      }
    }
  } catch {
    // Fallback below
  }

  // Secondary fallback IP geolocation lookup
  try {
    const controller = new AbortController();
    const t = setTimeout(() => controller.abort(), 3000);
    const res = await fetch('https://ipapi.co/json/', { signal: controller.signal });
    clearTimeout(t);
    if (res.ok) {
      const data = await res.json();
      if (data && typeof data.latitude === 'number' && typeof data.longitude === 'number') {
        const city = data.city || 'Unknown City';
        const region = data.region_code || data.region || '';
        return {
          lat: data.latitude,
          lng: data.longitude,
          label: `IP Location (${city}${region ? `, ${region}` : ''})`
        };
      }
    }
  } catch {
    // Ignore network error
  }

  return null;
}

export const QrRedirectTracker: React.FC = () => {
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const { currentUser, userProfile } = useAuth();
  const hasRecordedRef = useRef(false);
  const ipGeoPromiseRef = useRef<Promise<IpGeoResult | null> | null>(null);

  const truckId = searchParams.get('truckId') || searchParams.get('truck') || '';
  const truckName = searchParams.get('truckName') || 'Food Truck';
  const presetType = (searchParams.get('preset') || searchParams.get('type') || 'menu') as any;
  const posterId = searchParams.get('posterId') || searchParams.get('assetId') || undefined;
  const posterTitle = searchParams.get('posterTitle') || undefined;
  const geoMode = searchParams.get('geoMode') || 'auto_all';
  const locationId = searchParams.get('loc') || searchParams.get('locationId') || undefined;
  const locationName = searchParams.get('locName') || undefined;
  const rawLat = searchParams.get('lat');
  const rawLng = searchParams.get('lng');
  const rawDest = searchParams.get('dest') || searchParams.get('redirect');

  const posterQuerySuffix = [
    posterId ? `posterId=${encodeURIComponent(posterId)}` : '',
    posterTitle ? `posterTitle=${encodeURIComponent(posterTitle)}` : ''
  ]
    .filter(Boolean)
    .join('&');

  const safeFallbackPath = truckId ? `/trucks/${truckId}?qr_action=menu#menu` : '/trucks';
  let destinationUrl = safeFallbackPath;
  if (presetType === 'review' && truckId) {
    destinationUrl = `/trucks/${truckId}/review?source=qr${posterQuerySuffix ? `&${posterQuerySuffix}` : ''}`;
  } else if (presetType === 'catering' && truckId) {
    destinationUrl = `/catering?truck=${encodeURIComponent(truckId)}&source=qr${posterQuerySuffix ? `&${posterQuerySuffix}` : ''}`;
  } else if (rawDest) {
    let decoded = rawDest.trim();
    try {
      decoded = decodeURIComponent(rawDest).trim();
    } catch {
      decoded = rawDest.trim();
    }
    if (presetType === 'custom') {
      destinationUrl = qrCodeService.normalizeCustomUrl(decoded, safeFallbackPath);
    } else if (presetType === 'menu' && truckId && (decoded.endsWith(`/trucks/${truckId}`) || decoded === `/trucks/${truckId}`)) {
      destinationUrl = `/trucks/${truckId}?qr_action=menu#menu`;
    } else {
      destinationUrl = sanitizePublicQrUrl(decoded, safeFallbackPath).url;
    }
  }

  // Final runtime guarantee: never redirect any QR scan to a protected route or unsafe scheme
  destinationUrl = sanitizePublicQrUrl(destinationUrl, safeFallbackPath).url;

  const currentOrigin = typeof window !== 'undefined' ? window.location.origin : '';
  const isExternalDestination =
    presetType === 'custom' ||
    ((destinationUrl.startsWith('http://') || destinationUrl.startsWith('https://')) &&
      !destinationUrl.startsWith(currentOrigin));

  const [externalBridgeActive, setExternalBridgeActive] = useState(false);
  const [statusLabel, setStatusLabel] = useState('Loading menu & verifying nearest stop...');

  const performRedirect = () => {
    if (destinationUrl.startsWith(currentOrigin)) {
      const relativePath = destinationUrl.slice(currentOrigin.length) || '/';
      navigate(relativePath, { replace: true });
      return;
    }
    if (isExternalDestination) {
      // Prevent silent open-redirect phishing by requiring explicit user confirmation before leaving the site
      setExternalBridgeActive(true);
      setStatusLabel('Scan recorded! Confirm below to continue to the external destination.');
      return;
    }
    navigate(destinationUrl, { replace: true });
  };

  const finalizeScanAndRedirect = async (resolvedGps?: {
    lat?: number;
    lng?: number;
    geoSource?: QrGeoSource;
    customLocationName?: string;
  }) => {
    if (hasRecordedRef.current) return;
    hasRecordedRef.current = true;

    if (truckId) {
      try {
        const parsedUrlLat = rawLat ? parseFloat(rawLat) : undefined;
        const parsedUrlLng = rawLng ? parseFloat(rawLng) : undefined;
        const cachedGps = foodieGpsCacheService.getSavedFoodieOrSearchGps(userProfile);

        let finalLat = resolvedGps?.lat;
        let finalLng = resolvedGps?.lng;
        let finalGeoSource = resolvedGps?.geoSource;
        let finalLocationName = resolvedGps?.customLocationName || locationName;

        // If device GPS timed out or was skipped, try IP Geolocation first as requested
        if (finalLat === undefined || finalLng === undefined) {
          try {
            if (!ipGeoPromiseRef.current) {
              ipGeoPromiseRef.current = fetchIpGeolocation();
            }
            const ipGeo = await Promise.race([
              ipGeoPromiseRef.current,
              new Promise<null>((resolve) => setTimeout(() => resolve(null), 1500))
            ]);
            if (ipGeo) {
              finalLat = ipGeo.lat;
              finalLng = ipGeo.lng;
              finalGeoSource = 'ip_geolocation';
              if (!finalLocationName) {
                finalLocationName = ipGeo.label;
              }
            }
          } catch {
            // Fall through to cached or URL coords
          }
        }

        // Next fallback: Saved Foodie / Locations GPS Search cache
        if (
          (finalLat === undefined || finalLng === undefined) &&
          cachedGps &&
          (geoMode === 'saved_foodie_gps' || geoMode === 'auto_all' || geoMode === 'device_gps')
        ) {
          finalLat = cachedGps.lat;
          finalLng = cachedGps.lng;
          finalGeoSource = 'saved_foodie_gps';
          if (!finalLocationName) {
            finalLocationName = cachedGps.label;
          }
        }

        // Final fallback: URL-embedded assigned venue coordinates
        if (
          (finalLat === undefined || finalLng === undefined) &&
          typeof parsedUrlLat === 'number' &&
          !Number.isNaN(parsedUrlLat) &&
          typeof parsedUrlLng === 'number' &&
          !Number.isNaN(parsedUrlLng)
        ) {
          finalLat = parsedUrlLat;
          finalLng = parsedUrlLng;
          if (!finalGeoSource) {
            finalGeoSource = 'assigned_location';
          }
        }

        await Promise.race([
          qrAnalyticsService.recordScan({
            truckId,
            truckName,
            posterId,
            posterTitle,
            presetType,
            locationId,
            locationName: finalLocationName,
            latitude: finalLat,
            longitude: finalLng,
            geoSource: finalGeoSource,
            geoMode,
            userId: currentUser?.uid,
            referrer: document.referrer
          }),
          new Promise((resolve) => setTimeout(resolve, 1600))
        ]);
      } catch (err) {
        console.warn('QR scan tracking err:', err);
      }
    }

    performRedirect();
  };

  useEffect(() => {
    let cancelled = false;
    // Start IP geolocation lookup silently in parallel so it's ready if GPS is skipped or times out after 7s
    ipGeoPromiseRef.current = fetchIpGeolocation();

    const startSubtleGpsAndRedirectFlow = async () => {
      const cached = foodieGpsCacheService.getSavedFoodieOrSearchGps(userProfile);

      // 1. If mode is explicitly 'saved_foodie_gps' and we have saved coordinates, use immediately
      if (geoMode === 'saved_foodie_gps' && cached) {
        await finalizeScanAndRedirect({
          lat: cached.lat,
          lng: cached.lng,
          geoSource: 'saved_foodie_gps',
          customLocationName: cached.label
        });
        return;
      }

      // 2. If mode is 'active_shift' or 'assigned_location', redirect immediately without prompting device GPS
      if (geoMode === 'active_shift' || geoMode === 'assigned_location') {
        await finalizeScanAndRedirect();
        return;
      }

      // 3. Automatically trigger browser GPS request and wait up to 7 seconds;
      // if denied or 7s elapses, automatically skip and use IP address location.
      if (typeof navigator !== 'undefined' && navigator.geolocation) {
        navigator.geolocation.getCurrentPosition(
          async (pos) => {
            if (cancelled || hasRecordedRef.current) return;
            const lat = pos.coords.latitude;
            const lng = pos.coords.longitude;
            await foodieGpsCacheService.saveUserGpsSearchLocation({
              lat,
              lng,
              label: `QR Check-In GPS (${lat.toFixed(4)}, ${lng.toFixed(4)})`,
              source: 'qr_device_gps',
              uid: currentUser?.uid
            });
            await finalizeScanAndRedirect({
              lat,
              lng,
              geoSource: 'device_gps',
              customLocationName: locationName || `Customer Live GPS (${lat.toFixed(4)}, ${lng.toFixed(4)})`
            });
          },
          async () => {
            // User declined or error: immediately fall back to IP address location
            if (!cancelled && !hasRecordedRef.current) {
              await finalizeScanAndRedirect();
            }
          },
          {
            enableHighAccuracy: true,
            timeout: 7000,
            maximumAge: 120000
          }
        );
      } else {
        await finalizeScanAndRedirect();
      }
    };

    startSubtleGpsAndRedirectFlow();

    // 7-second timer: if the user ignores the browser GPS prompt, skip it and use IP address location
    const sevenSecondTimer = setTimeout(() => {
      if (!cancelled && !hasRecordedRef.current) {
        finalizeScanAndRedirect();
      }
    }, 7000);

    return () => {
      cancelled = true;
      clearTimeout(sevenSecondTimer);
    };
  }, []);

  return (
    <div className="min-h-[65vh] flex flex-col items-center justify-center p-6 text-center">
      <div className="max-w-sm w-full bg-slate-900/95 border border-slate-800 rounded-3xl p-6 shadow-2xl text-white space-y-4">
        <div className="mx-auto w-14 h-14 bg-amber-500/15 text-amber-400 rounded-2xl border border-amber-500/30 flex items-center justify-center space-x-1 shadow-md">
          {isExternalDestination ? (
            <Globe className="w-7 h-7 text-amber-400" />
          ) : (
            <>
              <QrCode className="w-7 h-7" />
              <MapPin className="w-4 h-4 text-emerald-400" />
            </>
          )}
        </div>

        <div className="space-y-1">
          <h2 className="text-lg font-black tracking-tight text-white">
            {isExternalDestination ? `Opening ${truckName}` : `Connecting to ${truckName}`}
          </h2>
          <p className="text-xs text-slate-400">{statusLabel}</p>
        </div>

        {externalBridgeActive && isExternalDestination ? (
          <div className="space-y-3 pt-2 text-left bg-slate-950/90 border border-amber-500/30 rounded-2xl p-4">
            <div className="flex items-center justify-between text-[11px] text-emerald-400 font-bold">
              <span className="flex items-center gap-1.5">
                <CheckCircle2 className="w-4 h-4 shrink-0" />
                <span>Verified Redirect</span>
              </span>
            </div>

            <a
              href={destinationUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="w-full py-3 px-4 bg-amber-500 hover:bg-amber-400 text-slate-950 font-black rounded-2xl text-xs transition cursor-pointer flex items-center justify-between shadow-lg"
            >
              <span className="flex items-center space-x-2">
                <ExternalLink className="w-4 h-4" />
                <span>Open Destination</span>
              </span>
              <ArrowRight className="w-4 h-4" />
            </a>
          </div>
        ) : (
          <div className="pt-1 space-y-3">
            <div className="flex items-center justify-center space-x-2 text-xs text-amber-300 font-semibold">
              <RefreshCw className="w-4 h-4 animate-spin text-amber-400" />
              <span>Opening right now...</span>
            </div>

            <button
              type="button"
              onClick={() => finalizeScanAndRedirect()}
              className="text-[11px] text-slate-400 hover:text-white underline transition cursor-pointer"
            >
              Continue immediately &rarr;
            </button>
          </div>
        )}
      </div>
    </div>
  );
};
