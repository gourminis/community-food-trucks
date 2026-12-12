import { collection, doc, getDoc, deleteDoc, query, where, getDocs, Timestamp } from 'firebase/firestore';
import { db, auth } from '../firebase';
import { ShiftSchedule } from '../types';

const BOOKABLE_SPOTS_COLLECTION = 'shift_schedules'; // Mapping to existing collection
let hasPurgedAutoOpenedThisSession = false;

export const bookableSpotService = {
  /**
   * Check whether a location is an unclaimed Ghost Location
   */
  async isGhostLocation(locationId: string): Promise<boolean> {
    if (!locationId) return false;
    if (locationId.startsWith('ghost_')) return true;
    try {
      const snap = await getDoc(doc(db, 'locations', locationId));
      if (snap.exists()) {
        const data = snap.data();
        return Boolean(data?.isGhost || data?.managerUserId === 'GHOST_UNCLAIMED');
      }
    } catch (err) {
      console.warn('[bookableSpotService:isGhostLocation] Lookup warning:', err);
    }
    return false;
  },

  /**
   * Purge any legacy auto-generated shifts ('Auto-opened spot shift') from Firestore
   * so unconfigured dates immediately return to locked status.
   */
  async purgeAutoOpenedShifts(force: boolean = false): Promise<number> {
    if (hasPurgedAutoOpenedThisSession && !force) return 0;
    hasPurgedAutoOpenedThisSession = true;
    try {
      const colRef = collection(db, BOOKABLE_SPOTS_COLLECTION);
      const q = query(colRef, where('notes', '==', 'Auto-opened spot shift'));
      const snapshot = await getDocs(q);
      if (snapshot.empty) return 0;
      let deletedCount = 0;
      await Promise.all(
        snapshot.docs.map(async (d) => {
          try {
            await deleteDoc(doc(db, BOOKABLE_SPOTS_COLLECTION, d.id));
            deletedCount++;
          } catch (delErr) {
            console.debug('[bookableSpotService:purgeAutoOpenedShifts] Could not delete doc:', d.id, delErr);
          }
        })
      );
      return deletedCount;
    } catch (err) {
      console.debug('[bookableSpotService:purgeAutoOpenedShifts] Notice:', err);
      return 0;
    }
  },

  async getBookableSpot(locationId: string, date: string, stallNumber: number): Promise<ShiftSchedule[]> {
    try {
      const colRef = collection(db, BOOKABLE_SPOTS_COLLECTION);
      const targetStall = Number(stallNumber);
      const q = query(
        colRef, 
        where('locationId', '==', locationId),
        where('date', '==', date),
        where('stallNumber', '==', targetStall)
      );
      const snapshot = await getDocs(q);
      const validDocs: ShiftSchedule[] = [];
      for (const d of snapshot.docs) {
        const data = d.data();
        if (data.notes === 'Auto-opened spot shift') {
          deleteDoc(doc(db, BOOKABLE_SPOTS_COLLECTION, d.id)).catch(() => {});
          continue;
        }
        validDocs.push({
          id: d.id,
          ...data,
          createdAt: data.createdAt as Timestamp,
          updatedAt: data.updatedAt as Timestamp
        } as ShiftSchedule);
      }
      return validDocs;
    } catch (err) {
      console.error('[bookableSpotService:getBookableSpot] Error:', err);
      return [];
    }
  },

  /**
   * Get all defined/created shift schedule spots for a given location and date
   */
  async getBookableSpotsForDate(locationId: string, date: string): Promise<ShiftSchedule[]> {
    try {
      const colRef = collection(db, BOOKABLE_SPOTS_COLLECTION);
      const q = (!locationId || locationId === 'all')
        ? query(colRef, where('date', '==', date))
        : query(colRef, where('locationId', '==', locationId), where('date', '==', date));
      const snapshot = await getDocs(q);
      const validDocs: ShiftSchedule[] = [];
      for (const d of snapshot.docs) {
        const data = d.data();
        if (data.notes === 'Auto-opened spot shift') {
          deleteDoc(doc(db, BOOKABLE_SPOTS_COLLECTION, d.id)).catch(() => {});
          continue;
        }
        validDocs.push({
          id: d.id,
          ...data,
          createdAt: data.createdAt as Timestamp,
          updatedAt: data.updatedAt as Timestamp
        } as ShiftSchedule);
      }
      return validDocs;
    } catch (err) {
      console.error('[bookableSpotService:getBookableSpotsForDate] Error:', err);
      return [];
    }
  },

  /**
   * Verify that an active bookable spot exists in 'shift_schedules' for (locationId, date, stallNumber).
   * - Unclaimed Ghost Locations are strictly restricted to Super Admins (`explicitAdminOverride === true`).
   * - Managed locations are strictly LOCKED unless a shift was explicitly created in the Shift & Pricing Coordinator
   *   OR a Super Admin explicitly confirmed an override (`explicitAdminOverride === true`).
   */
  async ensureBookableSpot(
    locationId: string,
    date: string,
    stallNumber: number,
    startTime: string = '11:00',
    endTime: string = '14:30',
    explicitAdminOverride: boolean = false
  ): Promise<ShiftSchedule> {
    const isGhost = await this.isGhostLocation(locationId);
    if (isGhost && !explicitAdminOverride) {
      throw new Error(
        `GHOST_LOCATION_RESTRICTED: Only Super Admins are allowed to book food trucks at unclaimed Ghost Locations.`
      );
    }

    const targetStall = Number(stallNumber) || 1;
    const existing = await this.getBookableSpot(locationId, date, targetStall);
    const availableShift = existing.find(s => s.isAvailable && s.status === 'available');
    if (availableShift) {
      return availableShift;
    }

    if (existing.length > 0 && !explicitAdminOverride) {
      const explicitlyBlocked = existing.every(s => !s.isAvailable || s.status === 'blocked');
      if (explicitlyBlocked) {
        throw new Error(
          `Spot #${targetStall} is currently blocked on ${date} by the property manager.`
        );
      }
    }

    if (!isGhost && !explicitAdminOverride) {
      throw new Error(
        `SHIFT_NOT_CREATED: Spot #${targetStall} is locked on ${date} because no shift has been created in the Shift & Pricing Coordinator.`
      );
    }

    const hour = parseInt((startTime || '11:00').split(':')[0] || '11', 10);
    const timeSlotKey = hour >= 15 ? 'dinner' : 'lunch';
    const shiftName = hour >= 15 ? 'Dinner Shift' : 'Lunch Shift';
    const docId = `transient_${locationId}_stall${targetStall}_${date}_${timeSlotKey}`;

    return {
      id: docId,
      locationId,
      stallNumber: targetStall,
      shiftName,
      pattern: 'custom',
      date,
      startTime: startTime || '11:00',
      endTime: endTime || '14:30',
      timeSlotKey,
      daysOfWeek: [0, 1, 2, 3, 4, 5, 6],
      pricingMode: 'dynamic',
      dailyFee: 50,
      baseDailyFee: 50,
      pricingBreakdown: ['Base rate: $50.00/day'],
      depositRequired: 0,
      peakHourSurgePercent: 0,
      chargeTrigger: 'immediate_upon_approval',
      status: 'available',
      isAvailable: true,
      notes: isGhost ? 'Ghost location shift (Super Admin)' : 'Super Admin override shift',
      createdBy: auth?.currentUser?.uid || 'system',
      createdAt: Timestamp.now(),
      updatedAt: Timestamp.now()
    };
  },

  /**
   * Check if any active/available shift spots exist for a location on a specific date.
   * Unclaimed Ghost locations are only bookable by Super Admins.
   */
  async hasActiveShiftsForDate(locationId: string, date: string, isSuperAdmin: boolean = false): Promise<boolean> {
    const isGhost = await this.isGhostLocation(locationId);
    if (isGhost) return Boolean(isSuperAdmin);
    const spots = await this.getBookableSpotsForDate(locationId, date);
    if (spots.length === 0) {
      return false;
    }
    return spots.some(s => s.isAvailable && s.status === 'available');
  }
};


