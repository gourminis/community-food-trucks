import { collection, doc, getDocs, getDoc, setDoc, updateDoc, deleteDoc, addDoc, query, orderBy, serverTimestamp, writeBatch, where } from 'firebase/firestore';
import { db } from '../firebase';
import { Location, HostLocationApplication, LocationManagerInvite } from '../types';
import { 
  isQuotaError, 
  markQuotaExhausted, 
  isQuotaExhausted, 
  getCachedCollection, 
  setCachedCollection,
  FALLBACK_LOCATIONS 
} from './quotaFallbackService';
import { isDocumentDirty, hasSeededThisSession, markSeededThisSession } from '../utils/writeOptimizationUtils';
import { locationsRegistry } from './locationsRegistry';
import { siteActivityService } from './siteActivityService';

export { locationsRegistry };

export interface RealSpot {
  spotNumber: string;
  label: string;
  details?: string;
}

export function getRealSpotsForLocation(location: Location | null): RealSpot[] {
  if (!location) return [];

  const spotsMap = new Map<string, RealSpot>();

  // 1. Check explicit parkingLocationConfigs
  if (Array.isArray(location.parkingLocationConfigs) && location.parkingLocationConfigs.length > 0) {
    location.parkingLocationConfigs.forEach((cfg) => {
      if (cfg && cfg.spotNumber != null) {
        const numStr = String(cfg.spotNumber);
        const name = cfg.name ? cfg.name : `Stall #${numStr}`;
        spotsMap.set(numStr, {
          spotNumber: numStr,
          label: `${name} (Stall #${numStr})`,
          details: cfg.parkingInstructions || undefined
        });
      }
    });
  }

  // 2. Check explicit parkingLocations
  if (location.parkingLocations) {
    if (Array.isArray(location.parkingLocations)) {
      location.parkingLocations.forEach((cfg) => {
        if (cfg && cfg.spotNumber != null) {
          const numStr = String(cfg.spotNumber);
          const name = cfg.name ? cfg.name : `Stall #${numStr}`;
          spotsMap.set(numStr, {
            spotNumber: numStr,
            label: `${name} (Stall #${numStr})`,
            details: cfg.parkingInstructions || undefined
          });
        }
      });
    } else if (typeof location.parkingLocations === 'object') {
      Object.entries(location.parkingLocations).forEach(([key, cfg]) => {
        if (cfg) {
          const spotNum = cfg.spotNumber != null ? String(cfg.spotNumber) : String(key);
          const name = cfg.name ? cfg.name : `Stall #${spotNum}`;
          spotsMap.set(spotNum, {
            spotNumber: spotNum,
            label: `${name} (Stall #${spotNum})`,
            details: cfg.parkingInstructions || undefined
          });
        }
      });
    }
  }

  // 3. Check maxTruckCapacity if no explicit spot map entries found
  const capacity = Number(location.maxTruckCapacity) || 0;
  if (spotsMap.size === 0 && capacity > 0) {
    for (let i = 1; i <= capacity; i++) {
      const numStr = String(i);
      spotsMap.set(numStr, {
        spotNumber: numStr,
        label: `Stall #${numStr}`
      });
    }
  }

  return Array.from(spotsMap.values()).sort((a, b) => {
    const numA = parseInt(a.spotNumber, 10);
    const numB = parseInt(b.spotNumber, 10);
    if (!isNaN(numA) && !isNaN(numB)) return numA - numB;
    return a.spotNumber.localeCompare(b.spotNumber);
  });
}

export const locationService = {
  async getAllLocations(options?: { includeClosed?: boolean; includeArchived?: boolean }): Promise<Location[]> {
    return locationsRegistry.getAllLocations(options);
  },

  /**
   * Retrieves all archived properties (accessible to Super Admin for restore)
   */
  async getArchivedLocations(): Promise<Location[]> {
    const all = await this.getAllLocations({ includeClosed: true, includeArchived: true });
    return all.filter(loc => loc.isArchived === true);
  },

  /**
   * Soft-archives a property: sets isArchived to true and status to 'closed'
   */
  async archiveLocation(id: string): Promise<void> {
    const patch = {
      isArchived: true,
      status: 'closed' as const,
      archivedAt: new Date().toISOString(),
      updatedAt: new Date().toISOString()
    };

    // Update local cache optimistically
    const currentCached = getCachedCollection<Location>('locations', FALLBACK_LOCATIONS);
    setCachedCollection(
      'locations',
      currentCached.map(loc => (loc.id === id ? { ...loc, ...patch } : loc))
    );

    if (!isQuotaExhausted()) {
      try {
        const locRef = doc(db, 'locations', id);
        await updateDoc(locRef, {
          isArchived: true,
          status: 'closed',
          archivedAt: new Date().toISOString(),
          updatedAt: serverTimestamp()
        });
      } catch (err) {
        if (isQuotaError(err)) {
          markQuotaExhausted();
          console.warn('[locationService:archiveLocation] Cloud quota reached. Archival saved locally.');
        } else {
          console.error('[locationService:archiveLocation] Cloud write error:', err);
          throw err;
        }
      }
    }
  },

  /**
   * Restores an archived property: resets isArchived to false and updates status back to 'active'
   */
  async restoreLocation(id: string): Promise<void> {
    const patch = {
      isArchived: false,
      status: 'active' as const,
      archivedAt: undefined,
      updatedAt: new Date().toISOString()
    };

    // Update local cache optimistically
    const currentCached = getCachedCollection<Location>('locations', FALLBACK_LOCATIONS);
    setCachedCollection(
      'locations',
      currentCached.map(loc => (loc.id === id ? { ...loc, ...patch } : loc))
    );

    if (!isQuotaExhausted()) {
      try {
        const locRef = doc(db, 'locations', id);
        await updateDoc(locRef, {
          isArchived: false,
          status: 'active',
          updatedAt: serverTimestamp()
        });
      } catch (err) {
        if (isQuotaError(err)) {
          markQuotaExhausted();
          console.warn('[locationService:restoreLocation] Cloud quota reached. Restoration saved locally.');
        } else {
          console.error('[locationService:restoreLocation] Cloud write error:', err);
          throw err;
        }
      }
    }
  },

  /**
   * Retrieves only active/open locations, automatically filtering out 'closed' locations
   * for public directories, client bookings, and map feeds.
   */
  async getActiveLocations(): Promise<Location[]> {
    return this.getAllLocations({ includeClosed: false, includeArchived: false });
  },

  /**
   * Alias for public-facing queries that strictly omit closed or disabled hubs.
   */
  async getPublicLocations(): Promise<Location[]> {
    return this.getAllLocations({ includeClosed: false, includeArchived: false });
  },

  async getLocationById(id: string): Promise<Location | null> {
    return locationsRegistry.getLocationById(id);
  },

  async createLocation(
    nameOrData: string | (Partial<Omit<Location, 'id' | 'createdAt' | 'updatedAt'>> & { name?: string; address?: string }),
    legacyAddress?: string
  ): Promise<string> {
    const locationsRef = collection(db, 'locations');
    const newLocRef = doc(locationsRef);
    
    let locData: any;
    if (typeof nameOrData === 'string') {
      locData = {
        id: newLocRef.id,
        name: nameOrData.trim(),
        address: (legacyAddress || '').trim(),
        zone: 'Downtown Bellevue',
        maxTruckCapacity: 4,
        latitude: 47.6101,
        longitude: -122.2015,
        contactName: 'Bellevue Parks & Logistics',
        contactPhone: '(425) 452-6800',
        has50AmpPower: true,
        has30AmpPower: true,
        hasPublicRestroom: true,
        hasPrivateRestroom: false,
        parkingInstructions: 'Park only in designated bays. Display vendor permits in windshield.',
        operatingHours: '10:00 AM - 3:00 PM',
        complianceNotes: 'Valid King County Health Permit and Bellevue Fire Clearance required.',
        status: 'active',
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString()
      };
    } else {
      const cleaned: any = Object.fromEntries(
        Object.entries(nameOrData).filter(([_, v]) => v !== undefined)
      );
      locData = {
        ...cleaned,
        id: newLocRef.id,
        name: String(cleaned.name || '').trim(),
        address: String(cleaned.address || '').trim(),
        city: cleaned.city || 'Bellevue',
        state: cleaned.state || 'WA',
        zipCode: cleaned.zipCode || '',
        zone: cleaned.zone || 'Downtown Bellevue',
        maxTruckCapacity: typeof cleaned.maxTruckCapacity === 'number' ? cleaned.maxTruckCapacity : (Array.isArray(cleaned.parkingLocationConfigs) ? cleaned.parkingLocationConfigs.length : 4),
        latitude: typeof cleaned.latitude === 'number' ? cleaned.latitude : 47.6101,
        longitude: typeof cleaned.longitude === 'number' ? cleaned.longitude : -122.2015,
        contactName: cleaned.contactName || '',
        contactPhone: cleaned.contactPhone || '',
        has50AmpPower: Boolean(cleaned.has50AmpPower),
        has30AmpPower: Boolean(cleaned.has30AmpPower),
        hasPublicRestroom: Boolean(cleaned.hasPublicRestroom),
        hasPrivateRestroom: Boolean(cleaned.hasPrivateRestroom),
        gateAccessCode: cleaned.gateAccessCode || '',
        bathroomLocation: cleaned.bathroomLocation || '',
        parkingInstructions: cleaned.parkingInstructions || '',
        operatingHours: cleaned.operatingHours || '10:00 AM - 3:00 PM',
        complianceNotes: cleaned.complianceNotes || 'Standard site compliance active.',
        status: cleaned.status || 'active',
        parkingLocationConfigs: Array.isArray(cleaned.parkingLocationConfigs) ? cleaned.parkingLocationConfigs : [],
        parkingLocations: cleaned.parkingLocations || {},
        siteContacts: Array.isArray(cleaned.siteContacts) ? cleaned.siteContacts : [],
        staffParkingCount: typeof cleaned.staffParkingCount === 'number' ? cleaned.staffParkingCount : 4,
        staffParkingLat: typeof cleaned.staffParkingLat === 'number' ? cleaned.staffParkingLat : 47.6108,
        staffParkingLng: typeof cleaned.staffParkingLng === 'number' ? cleaned.staffParkingLng : -122.2008,
        staffParkingInstructions: cleaned.staffParkingInstructions || '',
        staffParkingPhotoUrl: cleaned.staffParkingPhotoUrl || '',
        managerUserId: cleaned.managerUserId || '',
        managerEmail: cleaned.managerEmail || '',
        primaryManagerUid: cleaned.primaryManagerUid || cleaned.managerUserId || '',
        coManagerUserIds: Array.isArray(cleaned.coManagerUserIds) ? cleaned.coManagerUserIds : [],
        assignedAdminUid: cleaned.assignedAdminUid || cleaned.managerUserId || '',
        assignedAdminEmail: cleaned.assignedAdminEmail || cleaned.managerEmail || '',
        banner_url: cleaned.banner_url || '',
        amenities: cleaned.amenities || {
          has50AmpPower: Boolean(cleaned.has50AmpPower),
          has30AmpPower: Boolean(cleaned.has30AmpPower),
          hasPublicRestroom: Boolean(cleaned.hasPublicRestroom),
          hasPrivateRestroom: Boolean(cleaned.hasPrivateRestroom),
          gateAccessCode: cleaned.gateAccessCode || '',
          bathroomLocation: cleaned.bathroomLocation || '',
          staffParkingCount: typeof cleaned.staffParkingCount === 'number' ? cleaned.staffParkingCount : 4,
          staffParkingLat: typeof cleaned.staffParkingLat === 'number' ? cleaned.staffParkingLat : 47.6108,
          staffParkingLng: typeof cleaned.staffParkingLng === 'number' ? cleaned.staffParkingLng : -122.2008,
          staffParkingInstructions: cleaned.staffParkingInstructions || '',
          staffParkingPhotoUrl: cleaned.staffParkingPhotoUrl || ''
        },
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString()
      };
    }

    // Update local cache optimistically
    const currentCached = getCachedCollection<Location>('locations', FALLBACK_LOCATIONS);
    setCachedCollection('locations', [...currentCached.filter(l => l.id !== newLocRef.id), locData]);

    if (!isQuotaExhausted()) {
      try {
        await setDoc(newLocRef, {
          ...locData,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp()
        });
        siteActivityService.logActivityEvent({
          type: 'location_added',
          title: `New City Hub Added: ${locData.name}`,
          description: `Hub "${locData.name}" (${locData.address || locData.city || 'Bellevue'}) added to active locations.`,
          actorEmail: locData.managerEmail || undefined,
          targetId: newLocRef.id,
          targetModule: 'locations'
        }).catch(() => {});
      } catch (err) {
        if (isQuotaError(err)) {
          markQuotaExhausted();
          console.warn('[locationService:createLocation] Cloud write quota reached. Location saved locally to device cache.');
        } else {
          console.error('Error saving location to cloud:', err);
        }
      }
    }

    return newLocRef.id;
  },

  async updateLocation(
    id: string, 
    dataOrName: string | Partial<Omit<Location, 'id' | 'createdAt' | 'updatedAt'>>, 
    legacyAddress?: string
  ): Promise<void> {
    let updatePayload: any;
    if (typeof dataOrName === 'string') {
      updatePayload = {
        name: dataOrName.trim(),
        address: (legacyAddress || '').trim(),
        updatedAt: new Date().toISOString()
      };
    } else {
      const cleaned = Object.fromEntries(
        Object.entries(dataOrName).filter(([_, v]) => v !== undefined)
      );
      updatePayload = {
        ...cleaned,
        updatedAt: new Date().toISOString()
      };
    }

    // Update in local cache
    const currentCached = getCachedCollection<Location>('locations', FALLBACK_LOCATIONS);
    const existingLoc = currentCached.find(loc => loc.id === id);

    // Skip redundant network write if document is not dirty
    if (existingLoc && !isDocumentDirty(existingLoc, updatePayload)) {
      return;
    }

    setCachedCollection(
      'locations',
      currentCached.map(loc => (loc.id === id ? { ...loc, ...updatePayload } : loc))
    );

    if (!isQuotaExhausted()) {
      try {
        const locRef = doc(db, 'locations', id);
        await setDoc(locRef, {
          ...updatePayload,
          updatedAt: serverTimestamp()
        }, { merge: true });
      } catch (err) {
        if (isQuotaError(err)) {
          markQuotaExhausted();
          console.warn('[locationService:updateLocation] Cloud write quota reached. Update saved locally.');
        } else {
          console.error('Error updating location in cloud:', err);
        }
      }
    }
  },

  async unarchiveLocation(id: string): Promise<void> {
    return this.restoreLocation(id);
  },

  async deleteLocation(id: string): Promise<void> {
    const currentCached = getCachedCollection<Location>('locations', FALLBACK_LOCATIONS);
    setCachedCollection('locations', currentCached.filter(loc => loc.id !== id));

    if (!isQuotaExhausted()) {
      try {
        const locRef = doc(db, 'locations', id);
        await deleteDoc(locRef);
      } catch (err) {
        if (isQuotaError(err)) {
          markQuotaExhausted();
        } else {
          console.error('Error deleting location in cloud:', err);
        }
      }
    }
  },

  async deleteLocationAndPurge(id: string): Promise<{
    schedulesDeleted: number;
    shiftSchedulesDeleted: number;
    bookingRequestsDeleted: number;
    bookingsDeleted: number;
  }> {
    // 1. Evict from local cache immediately so UI updates without delay
    const currentCached = getCachedCollection<Location>('locations', FALLBACK_LOCATIONS);
    setCachedCollection('locations', currentCached.filter(loc => loc.id !== id));

    let schedulesDeleted = 0;
    let shiftSchedulesDeleted = 0;
    let bookingRequestsDeleted = 0;
    let bookingsDeleted = 0;

    if (!isQuotaExhausted()) {
      try {
        const batch = writeBatch(db);

        // A. Delete location document
        const locRef = doc(db, 'locations', id);
        batch.delete(locRef);

        // B. Cascade delete all schedules at this location
        const schedSnap = await getDocs(query(collection(db, 'schedules'), where('locationId', '==', id)));
        schedSnap.forEach(d => {
          batch.delete(d.ref);
          schedulesDeleted++;
        });

        // C. Cascade delete all shift_schedules at this location
        const shiftSchedSnap = await getDocs(query(collection(db, 'shift_schedules'), where('locationId', '==', id)));
        shiftSchedSnap.forEach(d => {
          batch.delete(d.ref);
          shiftSchedulesDeleted++;
        });

        // D. Cascade delete all booking_requests at this location
        const bookingReqSnap = await getDocs(query(collection(db, 'booking_requests'), where('locationId', '==', id)));
        bookingReqSnap.forEach(d => {
          batch.delete(d.ref);
          bookingRequestsDeleted++;
        });

        // E. Cascade delete any legacy bookings at this location
        const bookingsSnap = await getDocs(query(collection(db, 'bookings'), where('locationId', '==', id)));
        bookingsSnap.forEach(d => {
          batch.delete(d.ref);
          bookingsDeleted++;
        });

        // F. Ancillary spot fees and location settings
        try {
          batch.delete(doc(db, 'spot_fees', id));
          batch.delete(doc(db, 'location_settings', id));
        } catch (_) {}

        // Commit batch atomically
        await batch.commit();
      } catch (err) {
        if (isQuotaError(err)) {
          markQuotaExhausted();
        } else {
          console.error('Error during cascade purge of location:', err);
          throw err;
        }
      }
    }

    return {
      schedulesDeleted,
      shiftSchedulesDeleted,
      bookingRequestsDeleted,
      bookingsDeleted
    };
  },

  async seedDefaultLocations(force = false): Promise<Location[]> {
    if (isQuotaExhausted() || (!force && hasSeededThisSession('locations'))) {
      return getCachedCollection<Location>('locations', FALLBACK_LOCATIONS);
    }

    try {
      const existing = await this.getAllLocations();
      if (existing.length > 0 && !force) {
        markSeededThisSession('locations');
        return existing;
      }

      for (const item of FALLBACK_LOCATIONS) {
        if (!existing.some(e => e.name.toLowerCase() === item.name.toLowerCase())) {
          await this.createLocation(item);
        }
      }
      markSeededThisSession('locations');
      return this.getAllLocations();
    } catch (err) {
      if (isQuotaError(err)) {
        markQuotaExhausted();
      }
      markSeededThisSession('locations');
      return getCachedCollection<Location>('locations', FALLBACK_LOCATIONS);
    }
  },

  // =========================================================================
  // HOST LOCATION APPLICATIONS (Onboarding & Super Admin Review)
  // =========================================================================

  async submitHostLocationApplication(data: Partial<HostLocationApplication>): Promise<string> {
    const payload: Omit<HostLocationApplication, 'id'> = {
      propertyName: String(data.propertyName || '').trim(),
      contactName: String(data.contactName || '').trim(),
      contactEmail: String(data.contactEmail || '').trim().toLowerCase(),
      contactPhone: String(data.contactPhone || '').trim(),
      streetAddress: String(data.streetAddress || '').trim(),
      city: String(data.city || 'Bellevue').trim(),
      state: String(data.state || 'WA').trim(),
      zipCode: String(data.zipCode || '').trim(),
      latitude: typeof data.latitude === 'number' ? data.latitude : 47.6101,
      longitude: typeof data.longitude === 'number' ? data.longitude : -122.2015,
      maxTruckCapacity: typeof data.maxTruckCapacity === 'number' ? data.maxTruckCapacity : 4,
      operatingHours: String(data.operatingHours || '11:00 AM - 2:30 PM').trim(),
      has50AmpPower: Boolean(data.has50AmpPower),
      has30AmpPower: Boolean(data.has30AmpPower),
      hasPublicRestroom: Boolean(data.hasPublicRestroom),
      parkingInstructions: String(data.parkingInstructions || '').trim(),
      notes: String(data.notes || '').trim(),
      applicantUid: data.applicantUid || '',
      status: 'pending',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp()
    };

    const docRef = await addDoc(collection(db, 'location_applications'), payload);
    return docRef.id;
  },

  async getHostLocationApplications(options?: { status?: string }): Promise<HostLocationApplication[]> {
    try {
      const q = options?.status 
        ? query(collection(db, 'location_applications'), where('status', '==', options.status))
        : query(collection(db, 'location_applications'), orderBy('createdAt', 'desc'));
      const snap = await getDocs(q);
      return snap.docs.map(d => ({
        id: d.id,
        ...d.data()
      })) as HostLocationApplication[];
    } catch (err) {
      console.warn('[locationService:getHostLocationApplications] Fallback query:', err);
      const snap = await getDocs(collection(db, 'location_applications'));
      let results = snap.docs.map(d => ({
        id: d.id,
        ...d.data()
      })) as HostLocationApplication[];
      if (options?.status) {
        results = results.filter(r => r.status === options.status);
      }
      return results;
    }
  },

  async approveHostLocationApplication(applicationId: string, reviewerUid: string): Promise<string> {
    const appRef = doc(db, 'location_applications', applicationId);
    const appSnap = await getDoc(appRef);
    if (!appSnap.exists()) {
      throw new Error('Application document not found.');
    }
    const appData = appSnap.data() as HostLocationApplication;

    // 1. Create the official Location
    const capacity = appData.maxTruckCapacity || 4;
    const initialStalls = Array.from({ length: capacity }, (_, i) => ({
      spotNumber: i + 1,
      name: `Stall #${i + 1}`,
      latitude: appData.latitude + (i * 0.00015),
      longitude: appData.longitude + (i * 0.00018),
      spotLengthFeet: 30,
      spotWidthFeet: 12,
      parkingInstructions: `Designated food truck stall #${i + 1}`
    }));

    const newLocId = await this.createLocation({
      name: appData.propertyName,
      address: `${appData.streetAddress}, ${appData.city}, ${appData.state} ${appData.zipCode}`.replace(/,\s*,/g, ',').trim(),
      city: appData.city,
      state: appData.state,
      zipCode: appData.zipCode,
      zone: `${appData.city} District`,
      latitude: appData.latitude,
      longitude: appData.longitude,
      maxTruckCapacity: capacity,
      operatingHours: appData.operatingHours,
      contactName: appData.contactName,
      contactPhone: appData.contactPhone,
      has50AmpPower: appData.has50AmpPower,
      has30AmpPower: appData.has30AmpPower,
      hasPublicRestroom: appData.hasPublicRestroom,
      parkingInstructions: appData.parkingInstructions || 'Designated parking bays on site.',
      status: 'active',
      parkingLocationConfigs: initialStalls,
      managerEmail: appData.contactEmail
    });

    // 2. Link manager user account if already registered
    try {
      const ownersSnap = await getDocs(query(collection(db, 'owners'), where('email', '==', appData.contactEmail.toLowerCase())));
      if (!ownersSnap.empty) {
        const ownerDoc = ownersSnap.docs[0];
        const ownerData = ownerDoc.data();
        const currentAssigned = Array.isArray(ownerData.assignedLocations) ? ownerData.assignedLocations : [];
        const nextAssigned = Array.from(new Set([...currentAssigned, newLocId]));
        const nextRole = ownerData.role === 'super_admin' ? 'super_admin' : 'location_admin';

        await updateDoc(ownerDoc.ref, {
          role: nextRole,
          assignedLocations: nextAssigned,
          updatedAt: serverTimestamp()
        });

        await this.updateLocation(newLocId, {
          managerUserId: ownerDoc.id,
          managerEmail: appData.contactEmail,
          primaryManagerUid: ownerDoc.id,
          assignedAdminUid: ownerDoc.id,
          assignedAdminEmail: appData.contactEmail
        });
      }
    } catch (e) {
      console.warn('Could not auto-link manager profile upon approval:', e);
    }

    // 3. Mark application as approved
    await updateDoc(appRef, {
      status: 'approved',
      approvedLocationId: newLocId,
      reviewedBy: reviewerUid,
      reviewedAt: new Date().toISOString(),
      updatedAt: serverTimestamp()
    });

    return newLocId;
  },

  async declineHostLocationApplication(applicationId: string, reason: string, reviewerUid: string): Promise<void> {
    const appRef = doc(db, 'location_applications', applicationId);
    await updateDoc(appRef, {
      status: 'declined',
      reviewNotes: reason.trim(),
      reviewedBy: reviewerUid,
      reviewedAt: new Date().toISOString(),
      updatedAt: serverTimestamp()
    });
  },

  // =========================================================================
  // SUB-MANAGER INVITE CODES (Location Manager Delegation Without User DB Leak)
  // =========================================================================

  async createSubManagerInvite(
    locationId: string,
    locationName: string,
    inviterUid: string,
    inviterEmail: string,
    subManagerEmail?: string
  ): Promise<{ code: string; inviteId: string }> {
    const randomChars = Math.random().toString(36).substring(2, 8).toUpperCase();
    const code = `MGR-${randomChars}`;

    const payload: Omit<LocationManagerInvite, 'id'> = {
      code,
      locationId,
      locationName,
      invitedByUid: inviterUid,
      invitedByEmail: inviterEmail,
      subManagerEmail: (subManagerEmail || '').trim().toLowerCase() || undefined,
      status: 'active',
      createdAt: serverTimestamp(),
      expiresAt: new Date(Date.now() + 14 * 24 * 60 * 60 * 1000).toISOString() // 14 days
    };

    const docRef = await addDoc(collection(db, 'location_manager_invites'), payload);
    return { code, inviteId: docRef.id };
  },

  async getSubManagerInvitesForLocation(locationId: string): Promise<LocationManagerInvite[]> {
    try {
      const q = query(
        collection(db, 'location_manager_invites'),
        where('locationId', '==', locationId)
      );
      const snap = await getDocs(q);
      return snap.docs.map(d => ({
        id: d.id,
        ...d.data()
      })) as LocationManagerInvite[];
    } catch (err) {
      console.warn('Could not query invites for location:', err);
      return [];
    }
  },

  async redeemSubManagerInvite(
    code: string,
    userUid: string,
    userEmail: string
  ): Promise<{ success: boolean; locationId?: string; locationName?: string; error?: string }> {
    const cleanCode = code.trim().toUpperCase();
    if (!cleanCode) return { success: false, error: 'Invite code is required.' };

    try {
      const q = query(
        collection(db, 'location_manager_invites'),
        where('code', '==', cleanCode)
      );
      const snap = await getDocs(q);
      if (snap.empty) {
        return { success: false, error: 'Invalid invite code.' };
      }

      const inviteDoc = snap.docs[0];
      const inviteData = inviteDoc.data() as LocationManagerInvite;

      if (inviteData.status !== 'active') {
        return { success: false, error: `This invite code is already ${inviteData.status}.` };
      }

      if (inviteData.subManagerEmail && inviteData.subManagerEmail !== userEmail.toLowerCase()) {
        return { success: false, error: `This invite was designated for ${inviteData.subManagerEmail}.` };
      }

      // 1. Update user in 'owners' collection
      const ownerRef = doc(db, 'owners', userUid);
      const ownerSnap = await getDoc(ownerRef);
      const existing = ownerSnap.exists() ? ownerSnap.data() : {};
      const currentAssigned = Array.isArray(existing.assignedLocations) ? existing.assignedLocations : [];
      const nextAssigned = Array.from(new Set([...currentAssigned, inviteData.locationId]));
      const nextRole = existing.role === 'super_admin' ? 'super_admin' : 'location_admin';

      await setDoc(ownerRef, {
        ...existing,
        uid: userUid,
        email: userEmail,
        role: nextRole,
        assignedLocations: nextAssigned,
        updatedAt: serverTimestamp()
      }, { merge: true });

      // 2. Add to location's coManagerUserIds
      const locRef = doc(db, 'locations', inviteData.locationId);
      const locSnap = await getDoc(locRef);
      if (locSnap.exists()) {
        const locData = locSnap.data();
        const currentCo = Array.isArray(locData.coManagerUserIds) ? locData.coManagerUserIds : [];
        if (!currentCo.includes(userUid)) {
          await updateDoc(locRef, {
            coManagerUserIds: [...currentCo, userUid],
            updatedAt: serverTimestamp()
          });
        }
      }

      // 3. Mark invite as redeemed
      await updateDoc(inviteDoc.ref, {
        status: 'redeemed',
        redeemedByUid: userUid,
        redeemedByEmail: userEmail,
        redeemedAt: new Date().toISOString(),
        updatedAt: serverTimestamp()
      });

      return {
        success: true,
        locationId: inviteData.locationId,
        locationName: inviteData.locationName
      };
    } catch (err: any) {
      console.error('Error redeeming invite:', err);
      return { success: false, error: err.message || 'Failed to redeem invite.' };
    }
  },

  async revokeSubManagerInvite(inviteId: string): Promise<void> {
    const inviteRef = doc(db, 'location_manager_invites', inviteId);
    await updateDoc(inviteRef, {
      status: 'revoked',
      updatedAt: serverTimestamp()
    });
  },

  async removeSubManager(locationId: string, subManagerUid: string): Promise<void> {
    // 1. Remove from location coManagerUserIds
    const locRef = doc(db, 'locations', locationId);
    const locSnap = await getDoc(locRef);
    if (locSnap.exists()) {
      const locData = locSnap.data();
      const currentCo = Array.isArray(locData.coManagerUserIds) ? locData.coManagerUserIds : [];
      await updateDoc(locRef, {
        coManagerUserIds: currentCo.filter(id => id !== subManagerUid),
        updatedAt: serverTimestamp()
      });
    }

    // 2. Remove from user assignedLocations
    const ownerRef = doc(db, 'owners', subManagerUid);
    const ownerSnap = await getDoc(ownerRef);
    if (ownerSnap.exists()) {
      const ownerData = ownerSnap.data();
      const currentAssigned = Array.isArray(ownerData.assignedLocations) ? ownerData.assignedLocations : [];
      await updateDoc(ownerRef, {
        assignedLocations: currentAssigned.filter(id => id !== locationId),
        updatedAt: serverTimestamp()
      });
    }
  }
};
