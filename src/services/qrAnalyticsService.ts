import { 
  collection, addDoc, getDocs, getDoc, query, where, 
  serverTimestamp, doc, setDoc, deleteDoc, increment, onSnapshot 
} from 'firebase/firestore';
import { db, auth } from '../firebase';
import { foodieGpsCacheService } from './foodieGpsCacheService';

export type QrGeoSource = 'device_gps' | 'saved_foodie_gps' | 'active_shift' | 'assigned_location' | 'ip_geolocation';

export interface QrScanEvent {
  id?: string;
  truckId: string;
  truckName?: string;
  posterId?: string;
  posterTitle?: string;
  presetType: 'menu' | 'review' | 'catering' | 'custom';
  locationId?: string;
  locationName?: string;
  latitude?: number;
  longitude?: number;
  geoSource?: QrGeoSource;
  geoMode?: string;
  userId?: string;
  deviceType?: string;
  browser?: string;
  referrer?: string;
  timestamp: string;
}

export interface QrLocationStat {
  locationId: string;
  locationName: string;
  latitude?: number;
  longitude?: number;
  geoSource?: QrGeoSource;
  count: number;
  percentage: number;
}

export interface QrPosterStat {
  posterId: string;
  posterTitle: string;
  presetType: string;
  count: number;
  percentage: number;
  lastScannedAt?: string;
}

export interface QrAnalyticsSummary {
  totalScans: number;
  todayScans: number;
  weekScans: number;
  topLocations: QrLocationStat[];
  topPosters: QrPosterStat[];
  presetBreakdown: Record<string, number>;
  deviceBreakdown: Record<string, number>;
  recentScans: QrScanEvent[];
}

const COLLECTION_NAME = 'qr_scans';

/**
 * Helper to detect device & OS from User-Agent string
 */
function detectDeviceType(): string {
  if (typeof window === 'undefined' || !navigator) return 'Unknown';
  const ua = navigator.userAgent;
  if (/iPad|iPhone|iPod/.test(ua)) return 'iOS Mobile';
  if (/Android/.test(ua)) return 'Android Mobile';
  if (/Tablet|iPad/i.test(ua)) return 'Tablet';
  if (/Windows|Macintosh|Linux/i.test(ua)) return 'Desktop';
  return 'Mobile';
}

function detectBrowser(): string {
  if (typeof window === 'undefined' || !navigator) return 'Unknown';
  const ua = navigator.userAgent;
  if (ua.indexOf('Edg') > -1) return 'Edge';
  if (ua.indexOf('Chrome') > -1) return 'Chrome';
  if (ua.indexOf('Safari') > -1) return 'Safari';
  if (ua.indexOf('Firefox') > -1) return 'Firefox';
  return 'Browser';
}

export const qrAnalyticsService = {
  /**
   * Record a QR Code scan event via backend /api/qr/scan (with keepalive + Firestore fallback)
   */
  async recordScan(eventData: {
    truckId: string;
    truckName?: string;
    posterId?: string;
    posterTitle?: string;
    presetType: 'menu' | 'review' | 'catering' | 'custom';
    locationId?: string;
    locationName?: string;
    latitude?: number;
    longitude?: number;
    geoSource?: QrGeoSource;
    geoMode?: string;
    userId?: string;
    destinationUrl?: string;
    referrer?: string;
  }): Promise<string | null> {
    const now = new Date().toISOString();
    const deviceType = detectDeviceType();
    const browser = detectBrowser();
    const referrer = eventData.referrer || (typeof document !== 'undefined' ? document.referrer : '');
    const activeUserId = eventData.userId || auth.currentUser?.uid || undefined;

    // Resolve saved Foodie / Locations GPS Search coordinates if needed
    let resolvedInputLat = eventData.latitude;
    let resolvedInputLng = eventData.longitude;
    let resolvedInputSource = eventData.geoSource;
    let resolvedInputLocName = eventData.locationName;

    if (
      (resolvedInputLat === undefined || resolvedInputLng === undefined) &&
      (eventData.geoMode === 'saved_foodie_gps' || eventData.geoMode === 'auto_all' || !eventData.geoMode)
    ) {
      const savedFoodieGps = foodieGpsCacheService.getSavedFoodieOrSearchGps();
      if (savedFoodieGps) {
        resolvedInputLat = savedFoodieGps.lat;
        resolvedInputLng = savedFoodieGps.lng;
        resolvedInputSource = 'saved_foodie_gps';
        if (!resolvedInputLocName) {
          resolvedInputLocName = savedFoodieGps.label || 'Saved Foodie / GPS Truck Search';
        }
      }
    }

    // 1. Primary path: Backend API endpoint (/api/qr/scan) with keepalive
    try {
      const response = await fetch('/api/qr/scan', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        keepalive: true,
        body: JSON.stringify({
          truckId: eventData.truckId,
          truckName: eventData.truckName || 'Food Truck',
          posterId: eventData.posterId,
          posterTitle: eventData.posterTitle,
          presetType: eventData.presetType || 'menu',
          locationId: eventData.locationId,
          locationName: resolvedInputLocName,
          latitude: resolvedInputLat,
          longitude: resolvedInputLng,
          geoSource: resolvedInputSource,
          geoMode: eventData.geoMode || 'auto_all',
          userId: activeUserId,
          deviceType,
          browser,
          referrer
        })
      });

      if (response.ok) {
        const data = await response.json();
        if (data?.id) {
          return data.id;
        }
      }
    } catch (apiErr) {
      console.warn('Backend /api/qr/scan fallback to client Firestore:', apiErr);
    }

    // 2. Fallback path: Direct Firestore client writes with multi-tier GPS resolution
    try {
      let resolvedLat = resolvedInputLat;
      let resolvedLng = resolvedInputLng;
      let resolvedLocId = eventData.locationId || 'unassigned';
      let resolvedLocName = resolvedInputLocName || '';
      let resolvedGeoSource: QrGeoSource = resolvedInputSource || 'ip_geolocation';
      const mode = eventData.geoMode || 'auto_all';

      // Tier A: If device GPS or saved foodie GPS coordinates were passed
      if (typeof resolvedLat === 'number' && typeof resolvedLng === 'number') {
        if (resolvedInputSource === 'device_gps') {
          resolvedGeoSource = 'device_gps';
          if (!resolvedLocName) resolvedLocName = 'Customer Live GPS Scan';
        } else if (resolvedInputSource === 'saved_foodie_gps') {
          resolvedGeoSource = 'saved_foodie_gps';
          if (!resolvedLocName) resolvedLocName = 'Saved Foodie / GPS Search';
        }
      }

      // Tier B: Assigned Location lookup
      if ((mode === 'assigned_location' || mode === 'auto_all') && (!resolvedLat || !resolvedLng) && resolvedLocId && resolvedLocId !== 'unassigned') {
        try {
          const locSnap = await getDoc(doc(db, 'locations', resolvedLocId));
          if (locSnap.exists()) {
            const locData = locSnap.data();
            if (typeof locData.latitude === 'number' && typeof locData.longitude === 'number') {
              resolvedLat = locData.latitude;
              resolvedLng = locData.longitude;
              resolvedLocName = locData.name || resolvedLocName;
              resolvedGeoSource = 'assigned_location';
            }
          }
        } catch {}
      }

      // Tier C: Active Truck Shift Schedule lookup
      if ((mode === 'active_shift' || mode === 'auto_all') && (!resolvedLat || !resolvedLng)) {
        try {
          const todayStr = new Date().toISOString().split('T')[0];
          const schedSnap = await getDocs(query(collection(db, 'schedules'), where('truckId', '==', eventData.truckId)));
          const schedules = schedSnap.docs.map((d) => ({ id: d.id, ...(d.data() as any) }));
          const activeShift =
            schedules.find((s) => s.date === todayStr) ||
            schedules.sort((a, b) => String(b.date || '').localeCompare(String(a.date || '')))[0];

          if (activeShift?.locationId) {
            resolvedLocId = activeShift.locationId;
            const locSnap = await getDoc(doc(db, 'locations', activeShift.locationId));
            if (locSnap.exists()) {
              const locData = locSnap.data();
              resolvedLocName = locData.name || resolvedLocName || 'Active Truck Shift Spot';
              if (typeof locData.latitude === 'number' && typeof locData.longitude === 'number') {
                resolvedLat = locData.latitude;
                resolvedLng = locData.longitude;
              }
            }
            resolvedGeoSource = 'active_shift';
          }
        } catch {}
      }

      const scanDoc: Omit<QrScanEvent, 'id'> = {
        truckId: eventData.truckId,
        truckName: eventData.truckName || 'Food Truck',
        ...(eventData.posterId ? { posterId: eventData.posterId } : {}),
        ...(eventData.posterTitle ? { posterTitle: eventData.posterTitle } : {}),
        presetType: eventData.presetType || 'menu',
        locationId: resolvedLocId || 'unassigned',
        locationName: resolvedLocName || 'Service Window / Street Spot',
        ...(typeof resolvedLat === 'number' && !Number.isNaN(resolvedLat) ? { latitude: resolvedLat } : {}),
        ...(typeof resolvedLng === 'number' && !Number.isNaN(resolvedLng) ? { longitude: resolvedLng } : {}),
        geoSource: resolvedGeoSource,
        geoMode: mode,
        deviceType,
        browser,
        referrer,
        timestamp: now
      };

      const docRef = await addDoc(collection(db, COLLECTION_NAME), {
        ...scanDoc,
        createdAt: serverTimestamp()
      });

      try {
        const configRef = doc(db, 'truck_qr_configs', eventData.truckId);
        await setDoc(
          configRef,
          {
            truckId: eventData.truckId,
            ...(eventData.truckName ? { truckName: eventData.truckName } : {}),
            totalScans: increment(1),
            lastScannedAt: now,
            updatedAt: now
          },
          { merge: true }
        );
      } catch {
        // non-critical
      }

      if (eventData.posterId) {
        try {
          const posterRef = doc(db, 'truck_qr_posters', eventData.posterId);
          await setDoc(
            posterRef,
            {
              id: eventData.posterId,
              truckId: eventData.truckId,
              ...(eventData.posterTitle ? { posterTitle: eventData.posterTitle } : {}),
              totalScans: increment(1),
              lastScannedAt: now,
              updatedAt: now
            },
            { merge: true }
          );
        } catch {
          // non-critical
        }
      }

      return docRef.id;
    } catch (e) {
      console.warn('Could not log QR scan event:', e);
      return null;
    }
  },

  /**
   * Reset / clear test scans for a specific poster or truck via backend /api/qr/reset-scans
   */
  async resetScans(params: { truckId?: string; posterId?: string }): Promise<{ deletedCount: number }> {
    try {
      const response = await fetch('/api/qr/reset-scans', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(params)
      });
      if (response.ok) {
        const data = await response.json();
        return { deletedCount: data.deletedCount || 0 };
      }
    } catch (apiErr) {
      console.warn('Backend /api/qr/reset-scans fallback to client Firestore:', apiErr);
    }

    // Fallback client-side reset
    let deletedCount = 0;
    try {
      const q = params.posterId
        ? query(collection(db, COLLECTION_NAME), where('posterId', '==', params.posterId))
        : params.truckId
          ? query(collection(db, COLLECTION_NAME), where('truckId', '==', params.truckId))
          : null;

      if (q) {
        const snap = await getDocs(q);
        for (const d of snap.docs) {
          await deleteDoc(doc(db, COLLECTION_NAME, d.id));
          deletedCount++;
        }
      }

      if (params.posterId) {
        await setDoc(
          doc(db, 'truck_qr_posters', params.posterId),
          { totalScans: 0, lastScannedAt: '' },
          { merge: true }
        );
      } else if (params.truckId) {
        await setDoc(
          doc(db, 'truck_qr_configs', params.truckId),
          { totalScans: 0, lastScannedAt: '' },
          { merge: true }
        );
      }
    } catch (e) {
      console.warn('Error resetting scans:', e);
    }
    return { deletedCount };
  },

  /**
   * Fetch all scan events for a specific truck
   */
  async getScansByTruck(truckId: string): Promise<QrScanEvent[]> {
    try {
      const q = query(
        collection(db, COLLECTION_NAME),
        where('truckId', '==', truckId)
      );
      const snap = await getDocs(q);
      const scans = snap.docs.map(d => ({ id: d.id, ...d.data() } as QrScanEvent));
      return scans.sort((a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime());
    } catch (e) {
      console.warn('Could not fetch truck QR scans:', e);
      return [];
    }
  },

  /**
   * Fetch all scan events for a specific saved poster asset
   */
  async getScansByPoster(posterId: string): Promise<QrScanEvent[]> {
    try {
      const q = query(
        collection(db, COLLECTION_NAME),
        where('posterId', '==', posterId)
      );
      const snap = await getDocs(q);
      const scans = snap.docs.map(d => ({ id: d.id, ...d.data() } as QrScanEvent));
      return scans.sort((a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime());
    } catch (e) {
      console.warn('Could not fetch poster QR scans:', e);
      return [];
    }
  },

  /**
   * Fetch all scan events across platform (for admin)
   */
  async getAllScans(): Promise<QrScanEvent[]> {
    try {
      const snap = await getDocs(collection(db, COLLECTION_NAME));
      const scans = snap.docs.map(d => ({ id: d.id, ...d.data() } as QrScanEvent));
      return scans.sort((a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime());
    } catch (e) {
      console.warn('Could not fetch all QR scans:', e);
      return [];
    }
  },

  /**
   * Subscribe to real-time QR scan events (optionally filtered by truckId or posterId)
   */
  subscribeToScans(
    truckId: string | undefined, 
    onUpdate: (summary: QrAnalyticsSummary) => void,
    posterId?: string
  ): () => void {
    try {
      const q = posterId
        ? query(collection(db, COLLECTION_NAME), where('posterId', '==', posterId))
        : truckId 
          ? query(collection(db, COLLECTION_NAME), where('truckId', '==', truckId))
          : collection(db, COLLECTION_NAME);

      return onSnapshot(q as any, (snap: any) => {
        const scans = snap.docs.map((d: any) => ({ id: d.id, ...d.data() } as QrScanEvent));
        const sortedScans = scans.sort((a: QrScanEvent, b: QrScanEvent) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime());
        const summary = this.computeSummaryFromScans(sortedScans);
        onUpdate(summary);
      }, (err: any) => {
        console.warn('Error listening to scan events:', err);
      });
    } catch (e) {
      console.warn('Could not subscribe to scan events:', e);
      return () => {};
    }
  },

  /**
   * Helper to compute summary statistics from raw scan array
   */
  computeSummaryFromScans(scans: QrScanEvent[]): QrAnalyticsSummary {
    const now = new Date();
    const oneDayAgo = new Date(now.getTime() - 24 * 60 * 60 * 1000);
    const sevenDaysAgo = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000);

    let todayScans = 0;
    let weekScans = 0;

    const locationMap = new Map<string, { id: string; name: string; count: number }>();
    const posterMap = new Map<string, { id: string; title: string; presetType: string; count: number; lastScannedAt: string }>();
    const presetMap: Record<string, number> = { menu: 0, review: 0, catering: 0, custom: 0 };
    const deviceMap: Record<string, number> = {};

    scans.forEach((s) => {
      const scanDate = new Date(s.timestamp);

      if (scanDate >= oneDayAgo) todayScans++;
      if (scanDate >= sevenDaysAgo) weekScans++;

      // Location breakdown
      const locId = s.locationId || 'unassigned';
      const locName = s.locationName || 'Service Window / Counter';
      const existingLoc = locationMap.get(locId) || { id: locId, name: locName, count: 0 };
      existingLoc.count++;
      locationMap.set(locId, existingLoc);

      // Poster breakdown
      if (s.posterId) {
        const existingPoster = posterMap.get(s.posterId) || {
          id: s.posterId,
          title: s.posterTitle || 'Saved Marketing Poster',
          presetType: s.presetType || 'menu',
          count: 0,
          lastScannedAt: s.timestamp
        };
        existingPoster.count++;
        if (new Date(s.timestamp) > new Date(existingPoster.lastScannedAt)) {
          existingPoster.lastScannedAt = s.timestamp;
        }
        posterMap.set(s.posterId, existingPoster);
      }

      // Preset breakdown
      const preset = s.presetType || 'menu';
      presetMap[preset] = (presetMap[preset] || 0) + 1;

      // Device breakdown
      const dev = s.deviceType || 'Mobile';
      deviceMap[dev] = (deviceMap[dev] || 0) + 1;
    });

    const totalScans = scans.length;

    const topLocations: QrLocationStat[] = Array.from(locationMap.values())
      .map(loc => ({
        locationId: loc.id,
        locationName: loc.name,
        count: loc.count,
        percentage: totalScans > 0 ? Math.round((loc.count / totalScans) * 100) : 0
      }))
      .sort((a, b) => b.count - a.count);

    const topPosters: QrPosterStat[] = Array.from(posterMap.values())
      .map(p => ({
        posterId: p.id,
        posterTitle: p.title,
        presetType: p.presetType,
        count: p.count,
        percentage: totalScans > 0 ? Math.round((p.count / totalScans) * 100) : 0,
        lastScannedAt: p.lastScannedAt
      }))
      .sort((a, b) => b.count - a.count);

    return {
      totalScans,
      todayScans,
      weekScans,
      topLocations,
      topPosters,
      presetBreakdown: presetMap,
      deviceBreakdown: deviceMap,
      recentScans: scans.slice(0, 20)
    };
  },

  /**
   * Calculate aggregated engagement analytics summary (queries backend /api/qr/analytics first)
   */
  async getAnalyticsSummary(truckId?: string, posterId?: string): Promise<QrAnalyticsSummary> {
    try {
      const params = new URLSearchParams();
      if (truckId) params.set('truckId', truckId);
      if (posterId) params.set('posterId', posterId);
      const queryString = params.toString();
      const res = await fetch(`/api/qr/analytics${queryString ? `?${queryString}` : ''}`);
      if (res.ok) {
        return await res.json();
      }
    } catch (err) {
      console.warn('Backend /api/qr/analytics fallback to client computation:', err);
    }

    const scans = posterId
      ? await this.getScansByPoster(posterId)
      : truckId 
        ? await this.getScansByTruck(truckId) 
        : await this.getAllScans();

    return this.computeSummaryFromScans(scans);
  },
};
