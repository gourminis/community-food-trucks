import { 
  collection, doc, getDocs, getDoc, setDoc, updateDoc, deleteDoc, 
  addDoc, query, where, orderBy, onSnapshot, serverTimestamp, writeBatch 
} from 'firebase/firestore';
import { db } from '../firebase';
import { 
  Location, 
  LocationStatus, 
  LocationSiteContact, 
  ParkingLocationConfig, 
  ParkingLocationBoundingBox,
  HostLocationApplication,
  LocationManagerInvite,
  UserProfile 
} from '../types';
import { 
  isQuotaError, 
  markQuotaExhausted, 
  isQuotaExhausted, 
  getCachedCollection, 
  setCachedCollection, 
  FALLBACK_LOCATIONS 
} from './quotaFallbackService';

/**
 * Computes rectangular bounding box coordinates in lat/lng around center point.
 */
export function computeSpotBounds(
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

export function boundsToStruct(bounds: [[number, number], [number, number]]): ParkingLocationBoundingBox {
  return {
    south: bounds[0][0],
    west: bounds[0][1],
    north: bounds[1][0],
    east: bounds[1][1]
  };
}

/**
 * Centralized Locations Registry Service
 * Normalizes, centralizes, and manages location records from all disparate Firestore paths
 * into a single canonical source-of-truth collection: `locations`.
 */
export class LocationsRegistryService {
  private canonicalCollectionName = 'locations';

  /**
   * Normalizes any raw document object (from locations, hosts, applications, or legacy caches)
   * into a clean, strictly typed canonical Location model.
   */
  public normalizeLocationDoc(raw: any, docId?: string): Location {
    const id = String(docId || raw.id || raw.locationId || raw.location_id || `loc_${Date.now()}`);
    const baseLat = Number(raw.latitude ?? raw.lat ?? raw.locationLat ?? 47.6101);
    const baseLng = Number(raw.longitude ?? raw.lng ?? raw.locationLng ?? -122.2015);

    // Normalize Stalls Configuration Array
    let stalls: ParkingLocationConfig[] = [];
    if (Array.isArray(raw.parkingLocationConfigs) && raw.parkingLocationConfigs.length > 0) {
      stalls = raw.parkingLocationConfigs.map((s: any, idx: number) => {
        const spotNum = Number(s.spotNumber ?? idx + 1);
        const stallLat = Number(s.latitude ?? baseLat + (idx * 0.00015));
        const stallLng = Number(s.longitude ?? baseLng + (idx * 0.00018));
        const lengthFeet = Number(s.spotLengthFeet || 30);
        const widthFeet = Number(s.spotWidthFeet || 12);
        const bounds = computeSpotBounds(stallLat, stallLng, lengthFeet, widthFeet, 'north-south');

        return {
          spotNumber: spotNum,
          name: String(s.name || `Stall #${spotNum}`).trim(),
          latitude: stallLat,
          longitude: stallLng,
          spotLengthFeet: lengthFeet,
          spotWidthFeet: widthFeet,
          parkingInstructions: String(s.parkingInstructions || '').trim(),
          photoUrl: String(s.photoUrl || '').trim(),
          boxBounds: s.boxBounds || boundsToStruct(bounds),
          updatedAt: s.updatedAt || new Date().toISOString()
        };
      });
    } else if (raw.parkingLocations) {
      if (Array.isArray(raw.parkingLocations)) {
        stalls = raw.parkingLocations.map((s: any, idx: number) => ({
          spotNumber: Number(s.spotNumber ?? idx + 1),
          name: String(s.name || `Stall #${idx + 1}`).trim(),
          latitude: Number(s.latitude ?? baseLat),
          longitude: Number(s.longitude ?? baseLng),
          spotLengthFeet: Number(s.spotLengthFeet || 30),
          spotWidthFeet: Number(s.spotWidthFeet || 12),
          parkingInstructions: String(s.parkingInstructions || '').trim(),
          photoUrl: String(s.photoUrl || '').trim()
        }));
      } else if (typeof raw.parkingLocations === 'object') {
        stalls = Object.entries(raw.parkingLocations).map(([key, cfg]: [string, any], idx: number) => {
          const spotNum = Number(cfg?.spotNumber ?? key.replace('spot_', '') ?? idx + 1);
          return {
            spotNumber: isNaN(spotNum) ? idx + 1 : spotNum,
            name: String(cfg?.name || `Stall #${idx + 1}`).trim(),
            latitude: Number(cfg?.latitude ?? baseLat),
            longitude: Number(cfg?.longitude ?? baseLng),
            spotLengthFeet: Number(cfg?.spotLengthFeet || 30),
            spotWidthFeet: Number(cfg?.spotWidthFeet || 12),
            parkingInstructions: String(cfg?.parkingInstructions || '').trim(),
            photoUrl: String(cfg?.photoUrl || '').trim()
          };
        });
      }
    }

    // Default capacity if not set
    const capacity = Number(raw.maxTruckCapacity ?? raw.totalSpots ?? raw.capacity ?? (stalls.length > 0 ? stalls.length : 4));

    if (stalls.length === 0 && capacity > 0) {
      stalls = Array.from({ length: capacity }, (_, i) => ({
        spotNumber: i + 1,
        name: `Stall #${i + 1}`,
        latitude: baseLat + (i * 0.00015),
        longitude: baseLng + (i * 0.00018),
        spotLengthFeet: 30,
        spotWidthFeet: 12,
        parkingInstructions: `Designated food truck bay #${i + 1}`
      }));
    }

    // Keyed stalls object map
    const keyedStalls: Record<string, ParkingLocationConfig> = {};
    stalls.forEach(st => {
      keyedStalls[`spot_${st.spotNumber}`] = st;
    });

    // Amenities normalization
    const amenitiesObj = raw.amenities || {};
    const has50A = Boolean(raw.has50AmpPower ?? raw.has_50_amp_power ?? amenitiesObj.has50AmpPower ?? true);
    const has30A = Boolean(raw.has30AmpPower ?? raw.has_30_amp_power ?? amenitiesObj.has30AmpPower ?? true);
    const hasPubRest = Boolean(raw.hasPublicRestroom ?? raw.has_restroom_access ?? amenitiesObj.hasPublicRestroom ?? true);
    const hasPrivRest = Boolean(raw.hasPrivateRestroom ?? amenitiesObj.hasPrivateRestroom ?? false);
    const gateCode = String(raw.gateAccessCode ?? raw.gate_code ?? amenitiesObj.gateAccessCode ?? '').trim();
    const bathLoc = String(raw.bathroomLocation ?? raw.restroom_instructions ?? amenitiesObj.bathroomLocation ?? '').trim();

    // Staff Parking normalization
    const staffCount = Number(raw.staffParkingCount ?? amenitiesObj.staffParkingCount ?? 4);
    const staffLat = Number(raw.staffParkingLat ?? amenitiesObj.staffParkingLat ?? (baseLat + 0.0005));
    const staffLng = Number(raw.staffParkingLng ?? amenitiesObj.staffParkingLng ?? (baseLng + 0.0006));
    const staffInstr = String(raw.staffParkingInstructions ?? amenitiesObj.staffParkingInstructions ?? 'Staff garage parking stalls on site.').trim();
    const staffPhoto = String(raw.staffParkingPhotoUrl ?? amenitiesObj.staffParkingPhotoUrl ?? '').trim();

    // Contacts normalization
    const siteContacts: LocationSiteContact[] = Array.isArray(raw.siteContacts) 
      ? raw.siteContacts 
      : (raw.contactName ? [{ id: `cnt_1`, name: raw.contactName, role: 'Site Director', phone: raw.contactPhone || '' }] : []);

    // Ownership & Manager account normalization
    const mgrUid = String(raw.managerUserId || raw.primaryManagerUid || raw.assignedAdminUid || raw.applicantUid || '').trim();
    const mgrEmail = String(raw.managerEmail || raw.contactEmail || raw.assignedAdminEmail || '').trim().toLowerCase();
    const coMgrs: string[] = Array.isArray(raw.coManagerUserIds) 
      ? raw.coManagerUserIds.map(String) 
      : (Array.isArray(raw.coManagers) ? raw.coManagers.map(String) : []);

    const statusVal: LocationStatus = raw.status === 'closed' || raw.status === 'maintenance' ? raw.status : 'active';

    return {
      id,
      name: String(raw.name || raw.propertyName || raw.title || 'Food Truck Hub').trim(),
      address: String(raw.address || raw.streetAddress || raw.fullAddress || '').trim(),
      city: String(raw.city || 'Bellevue').trim(),
      state: String(raw.state || 'WA').trim().toUpperCase(),
      zipCode: String(raw.zipCode || raw.zip || raw.zip_code || '').trim(),
      zone: String(raw.zone || raw.region || `${raw.city || 'Bellevue'} District`).trim(),
      latitude: baseLat,
      longitude: baseLng,
      maxTruckCapacity: capacity,
      totalSpots: capacity,
      dailyFee: Number(raw.dailyFee ?? raw.spotFee ?? 0),
      operatingHours: String(raw.operatingHours || raw.operating_hours || '11:00 AM - 2:30 PM').trim(),
      status: statusVal,
      isArchived: Boolean(raw.isArchived),
      archivedAt: raw.archivedAt || undefined,

      has50AmpPower: has50A,
      has30AmpPower: has30A,
      hasPublicRestroom: hasPubRest,
      hasPrivateRestroom: hasPrivRest,
      gateAccessCode: gateCode,
      bathroomLocation: bathLoc,

      parkingInstructions: String(raw.parkingInstructions || raw.parking_instructions || '').trim(),
      complianceNotes: String(raw.complianceNotes || 'Valid King County Health Permit and Bellevue Fire Clearance required.').trim(),
      parkingLocationConfigs: stalls,
      parkingLocations: keyedStalls,

      staffParkingCount: staffCount,
      staffParkingLat: staffLat,
      staffParkingLng: staffLng,
      staffParkingInstructions: staffInstr,
      staffParkingPhotoUrl: staffPhoto,

      contactName: String(raw.contactName || raw.contact_name || '').trim(),
      contactPhone: String(raw.contactPhone || raw.contact_phone || '').trim(),
      siteContacts,

      managerUserId: mgrUid,
      managerEmail: mgrEmail,
      primaryManagerUid: mgrUid,
      coManagerUserIds: coMgrs,
      assignedAdminUid: mgrUid,
      assignedAdminEmail: mgrEmail,

      banner_url: raw.banner_url || raw.bannerUrl || raw.photoUrl || '',
      amenities: {
        has50AmpPower: has50A,
        has30AmpPower: has30A,
        hasPublicRestroom: hasPubRest,
        hasPrivateRestroom: hasPrivRest,
        gateAccessCode: gateCode,
        bathroomLocation: bathLoc,
        staffParkingCount: staffCount,
        staffParkingLat: staffLat,
        staffParkingLng: staffLng,
        staffParkingInstructions: staffInstr,
        staffParkingPhotoUrl: staffPhoto
      },
      createdAt: raw.createdAt || new Date(),
      updatedAt: raw.updatedAt || new Date()
    };
  }

  /**
   * Retrieves all canonical locations from the `locations` collection.
   * Leverages local caching and fallback seeds if quota is exhausted.
   */
  public async getAllLocations(options?: {
    includeClosed?: boolean;
    includeArchived?: boolean;
    forceFresh?: boolean;
  }): Promise<Location[]> {
    const includeClosed = options?.includeClosed ?? true;
    const includeArchived = options?.includeArchived ?? false;
    let locationsList: Location[] = [];

    if (isQuotaExhausted() && !options?.forceFresh) {
      locationsList = getCachedCollection<Location>(this.canonicalCollectionName, FALLBACK_LOCATIONS)
        .map(doc => this.normalizeLocationDoc(doc));
    } else {
      try {
        const colRef = collection(db, this.canonicalCollectionName);
        const snapshot = await getDocs(colRef);
        const rawDocs = snapshot.docs.map(d => ({ id: d.id, ...d.data() }));
        locationsList = rawDocs.map(r => this.normalizeLocationDoc(r));

        if (locationsList.length > 0) {
          setCachedCollection(this.canonicalCollectionName, locationsList);
        } else {
          locationsList = getCachedCollection<Location>(this.canonicalCollectionName, FALLBACK_LOCATIONS)
            .map(doc => this.normalizeLocationDoc(doc));
        }
      } catch (err) {
        if (isQuotaError(err)) {
          markQuotaExhausted();
          console.warn('[LocationsRegistry] Firestore quota exhausted, returning cached locations.');
        } else {
          console.error('[LocationsRegistry] Error querying locations collection:', err);
        }
        locationsList = getCachedCollection<Location>(this.canonicalCollectionName, FALLBACK_LOCATIONS)
          .map(doc => this.normalizeLocationDoc(doc));
      }
    }

    // Filter results
    let filtered = locationsList;
    if (!includeArchived) {
      filtered = filtered.filter(l => l.isArchived !== true);
    }
    if (!includeClosed) {
      filtered = filtered.filter(l => l.status !== 'closed');
    }

    return filtered.sort((a, b) => (a.name || '').localeCompare(b.name || ''));
  }

  /**
   * Retrieves a single canonical location document by ID.
   */
  public async getLocationById(id: string): Promise<Location | null> {
    if (!id) return null;
    const all = await this.getAllLocations({ includeClosed: true, includeArchived: true });
    const found = all.find(l => l.id === id);
    if (found) return found;

    if (!isQuotaExhausted()) {
      try {
        const docRef = doc(db, this.canonicalCollectionName, id);
        const snap = await getDoc(docRef);
        if (snap.exists()) {
          return this.normalizeLocationDoc({ id: snap.id, ...snap.data() });
        }
      } catch (err) {
        if (isQuotaError(err)) markQuotaExhausted();
      }
    }
    return null;
  }

  /**
   * Retrieves locations assigned to a specific manager or co-manager.
   */
  public async getLocationsByManager(managerUid: string): Promise<Location[]> {
    if (!managerUid) return [];
    const all = await this.getAllLocations({ includeClosed: true, includeArchived: false });
    return all.filter(l => 
      l.managerUserId === managerUid || 
      l.primaryManagerUid === managerUid || 
      (Array.isArray(l.coManagerUserIds) && l.coManagerUserIds.includes(managerUid))
    );
  }

  /**
   * Upserts a location into the canonical `locations` collection.
   * Atomically synchronizes both flat fields and sub-objects, and updates cache.
   */
  public async upsertLocation(locationPayload: Partial<Location> & { id?: string; name: string; address: string }): Promise<string> {
    const targetId = locationPayload.id || `loc_${Date.now()}`;
    const normalized = this.normalizeLocationDoc({ ...locationPayload, id: targetId }, targetId);

    // Optimistic cache update
    const currentCached = getCachedCollection<Location>(this.canonicalCollectionName, FALLBACK_LOCATIONS);
    const existingIdx = currentCached.findIndex(l => l.id === targetId);
    let nextCached: Location[];
    if (existingIdx >= 0) {
      nextCached = currentCached.map(l => l.id === targetId ? normalized : l);
    } else {
      nextCached = [...currentCached, normalized];
    }
    setCachedCollection(this.canonicalCollectionName, nextCached);

    if (!isQuotaExhausted()) {
      try {
        const docRef = doc(db, this.canonicalCollectionName, targetId);
        await setDoc(docRef, {
          ...normalized,
          updatedAt: serverTimestamp(),
          createdAt: locationPayload.id ? serverTimestamp() : serverTimestamp()
        }, { merge: true });

        // Synchronize assignedLocations in user profile if manager assigned
        if (normalized.managerUserId) {
          try {
            const ownerRef = doc(db, 'owners', normalized.managerUserId);
            const ownerSnap = await getDoc(ownerRef);
            if (ownerSnap.exists()) {
              const ownerData = ownerSnap.data();
              const currentAssigned = Array.isArray(ownerData.assignedLocations) ? ownerData.assignedLocations : [];
              if (!currentAssigned.includes(targetId)) {
                await updateDoc(ownerRef, {
                  assignedLocations: [...currentAssigned, targetId],
                  role: ownerData.role === 'super_admin' ? 'super_admin' : 'location_admin',
                  updatedAt: serverTimestamp()
                });
              }
            }
          } catch (e) {
            console.warn('[LocationsRegistry] Manager profile sync notice:', e);
          }
        }
      } catch (err) {
        if (isQuotaError(err)) {
          markQuotaExhausted();
          console.warn('[LocationsRegistry] Quota reached. Saved location locally.');
        } else {
          console.error('[LocationsRegistry] Upsert error:', err);
          throw err;
        }
      }
    }

    return targetId;
  }

  /**
   * Synchronizes and normalizes all legacy & secondary Firestore paths (e.g. `location_applications`, `hosts`, `spot_fees`)
   * into the canonical `locations` collection.
   */
  public async normalizeAndSyncAllSources(): Promise<{
    syncedCount: number;
    errors: string[];
    canonicalTotal: number;
  }> {
    const errors: string[] = [];
    let syncedCount = 0;

    try {
      // 1. Fetch from 'location_applications' approved sites
      try {
        const appsRef = collection(db, 'location_applications');
        const appsSnap = await getDocs(query(appsRef, where('status', '==', 'approved')));
        for (const docSnap of appsSnap.docs) {
          const appData = docSnap.data() as HostLocationApplication;
          if (appData.propertyName && appData.streetAddress) {
            await this.upsertLocation({
              id: appData.approvedLocationId || `loc_app_${docSnap.id}`,
              name: appData.propertyName,
              address: `${appData.streetAddress}, ${appData.city || 'Bellevue'}, ${appData.state || 'WA'} ${appData.zipCode || ''}`.replace(/,\s*,/g, ',').trim(),
              city: appData.city || 'Bellevue',
              state: appData.state || 'WA',
              zipCode: appData.zipCode || '',
              latitude: appData.latitude,
              longitude: appData.longitude,
              maxTruckCapacity: appData.maxTruckCapacity || 4,
              operatingHours: appData.operatingHours,
              contactName: appData.contactName,
              contactPhone: appData.contactPhone,
              managerEmail: appData.contactEmail,
              has50AmpPower: appData.has50AmpPower,
              has30AmpPower: appData.has30AmpPower,
              hasPublicRestroom: appData.hasPublicRestroom,
              status: 'active'
            });
            syncedCount++;
          }
        }
      } catch (e: any) {
        errors.push(`location_applications sync: ${e.message}`);
      }

      // 2. Fetch from legacy 'hosts' collection if present
      try {
        const hostsRef = collection(db, 'hosts');
        const hostsSnap = await getDocs(hostsRef);
        for (const docSnap of hostsSnap.docs) {
          const hostData = docSnap.data();
          if (hostData.name || hostData.propertyName) {
            await this.upsertLocation(hostData as any);
            syncedCount++;
          }
        }
      } catch (e: any) {
        // Collection might not exist, non-fatal
      }

      // 3. Ensure fallback seed locations are populated in canonical collection
      for (const fallback of FALLBACK_LOCATIONS) {
        await this.upsertLocation(fallback as any);
      }

      const allCanonical = await this.getAllLocations({ includeClosed: true, includeArchived: true, forceFresh: true });
      return {
        syncedCount,
        errors,
        canonicalTotal: allCanonical.length
      };
    } catch (err: any) {
      console.error('[LocationsRegistry] normalizeAndSyncAllSources error:', err);
      return {
        syncedCount,
        errors: [...errors, err.message || 'Unknown migration error'],
        canonicalTotal: 0
      };
    }
  }

  /**
   * Provides real-time subscription to the canonical `locations` collection.
   */
  public subscribeToLocations(
    callback: (locations: Location[]) => void,
    options?: { managerUserId?: string }
  ): () => void {
    if (isQuotaExhausted()) {
      this.getAllLocations().then(callback);
      return () => {};
    }

    try {
      const colRef = collection(db, this.canonicalCollectionName);
      const unsubscribe = onSnapshot(colRef, (snapshot) => {
        const rawDocs = snapshot.docs.map(d => ({ id: d.id, ...d.data() }));
        let normalized = rawDocs.map(r => this.normalizeLocationDoc(r));

        if (options?.managerUserId) {
          const mId = options.managerUserId;
          normalized = normalized.filter(l => 
            l.managerUserId === mId || 
            l.primaryManagerUid === mId || 
            (Array.isArray(l.coManagerUserIds) && l.coManagerUserIds.includes(mId))
          );
        }

        normalized.sort((a, b) => (a.name || '').localeCompare(b.name || ''));
        setCachedCollection(this.canonicalCollectionName, normalized);
        callback(normalized);
      }, (err) => {
        console.warn('[LocationsRegistry] Snapshot listener error, using cache:', err);
        this.getAllLocations().then(callback);
      });

      return unsubscribe;
    } catch (err) {
      console.warn('[LocationsRegistry] Realtime subscription fallback:', err);
      this.getAllLocations().then(callback);
      return () => {};
    }
  }
}

export const locationsRegistry = new LocationsRegistryService();
export default locationsRegistry;
