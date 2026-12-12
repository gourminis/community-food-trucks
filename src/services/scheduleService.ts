import { 
  collection, 
  doc, 
  getDocs, 
  getDoc, 
  setDoc, 
  updateDoc, 
  deleteDoc, 
  query, 
  where, 
  orderBy, 
  serverTimestamp, 
  onSnapshot, 
  Unsubscribe 
} from 'firebase/firestore';
import { db } from '../firebase';
import { Schedule, ShiftSchedule } from '../types';
import { 
  isQuotaError, 
  markQuotaExhausted, 
  isQuotaExhausted, 
  getCachedCollection, 
  setCachedCollection, 
  FALLBACK_SCHEDULES 
} from './quotaFallbackService';
import { isDocumentDirty } from '../utils/writeOptimizationUtils';
import { bookableSpotService } from './bookableSpotService';
import { fastShiftPresetService } from './fastShiftPresetService';
import { getTodayIsoInTimeZone, isValidTimeZone } from '../utils/timeUtils';

// Unified single source of truth collection
const UNIFIED_BOOKING_COLLECTION = 'booking_requests';
const CACHE_KEY = 'unified_booking_schedules';

export function isDateInPast(dateStr?: string | null, timeZone?: string): boolean {
  if (!dateStr) return false;
  const resolvedTz = isValidTimeZone(timeZone) ? timeZone : fastShiftPresetService.getDefaultTimeZone();
  const todayStr = getTodayIsoInTimeZone(resolvedTz);
  const cleanDateStr = dateStr.includes('T') ? dateStr.split('T')[0] : dateStr;
  return cleanDateStr < todayStr;
}

export function isCateringOrRfpScheduleRecord(docId: string, data: any): boolean {
  if (!docId && !data) return false;
  const id = String(docId || data?.id || '');
  if (id.startsWith('rfp_') || id.startsWith('cat_booking_') || id.startsWith('cat-req-')) return true;
  if (data?.requestType === 'rfp_catering_inquiry') return true;
  if (data?.locationId === 'client_specified_venue' || data?.locationId === 'catering-event') return true;
  if (data?.truckId === 'multi_truck_network') return true;
  if (typeof data?.notes === 'string' && (data.notes.startsWith('RFP:') || data.notes.startsWith('Awarded Catering Event:'))) return true;
  return false;
}

/**
 * Transforms a raw Firestore document from 'booking_requests' into a normalized Schedule model
 */
export function mapBookingDocToSchedule(docId: string, data: any): Schedule {
  const date = data.targetDate || data.date || data.bookingDate || '';
  
  let startTime = data.startTime || '';
  let endTime = data.endTime || '';

  if ((!startTime || !endTime) && data.targetTimeSlot) {
    if (data.targetTimeSlot.includes('-')) {
      const parts = data.targetTimeSlot.split('-');
      if (!startTime) startTime = parts[0].trim();
      if (!endTime) endTime = parts[1].trim();
    } else if (data.targetTimeSlot.toLowerCase() === 'lunch') {
      if (!startTime) startTime = '11:00';
      if (!endTime) endTime = '14:30';
    } else if (data.targetTimeSlot.toLowerCase() === 'dinner') {
      if (!startTime) startTime = '17:00';
      if (!endTime) endTime = '21:00';
    }
  }
  if (!startTime) startTime = '11:00';
  if (!endTime) endTime = '14:30';

  let status: Schedule['status'] = 'pending';
  const rawStatus = (data.status || '').toLowerCase();
  if (rawStatus === 'approved' || rawStatus === 'confirmed') {
    status = 'confirmed';
  } else if (rawStatus === 'pending' || rawStatus === 'pending_approval') {
    status = 'pending';
  } else if (rawStatus === 'rejected' || rawStatus === 'declined') {
    status = 'rejected';
  } else if (rawStatus === 'cancelled') {
    status = 'cancelled';
  } else if (rawStatus === 'completed') {
    status = 'completed';
  }

  const spotNumber = Number(data.parkingLocationNumber || data.spotNumber) || 1;

  return {
    id: docId,
    truckId: data.truckId || '',
    locationId: data.locationId || '',
    date,
    startTime,
    endTime,
    timeZone: isValidTimeZone(data.timeZone) ? data.timeZone : undefined,
    ownerId: data.ownerId || '',
    spotNumber,
    notes: data.notes || '',
    eventName: data.eventName || (data.truckName ? `${data.truckName}` : ''),
    contactName: data.contactName || '',
    contactEmail: data.contactEmail || '',
    contactPhone: data.contactPhone || '',
    status,
    rejectionReason: data.rejectionReason || '',
    complianceVerified: data.complianceVerified ?? (status === 'confirmed'),
    reminderSent24h: !!data.reminderSent24h,
    reminderSentAt: data.reminderSentAt,
    superAdminOverrideConfirmed: Boolean(data.superAdminOverrideConfirmed),
    isGhostShift: Boolean(data.isGhostShift),
    createdAt: data.createdAt,
    updatedAt: data.updatedAt
  };
}

function parseScheduleMinutes(timeStr?: string): number {
  if (!timeStr) return 0;
  const clean = timeStr.trim().toUpperCase();
  const isPM = clean.includes('PM');
  const isAM = clean.includes('AM');
  const raw = clean.replace(/AM|PM/g, '').trim();
  const [hStr, mStr] = raw.split(':');
  let hours = parseInt(hStr || '0', 10);
  const minutes = parseInt(mStr || '0', 10);
  if (Number.isNaN(hours)) hours = 0;
  if (isPM && hours < 12) hours += 12;
  if (isAM && hours === 12) hours = 0;
  return hours * 60 + (Number.isNaN(minutes) ? 0 : minutes);
}

function isBlockingScheduleStatus(status?: string): boolean {
  const s = (status || 'confirmed').toLowerCase();
  return s === 'confirmed' || s === 'approved' || s === 'pending' || s === 'pending_approval';
}

export const scheduleService = {
  /**
   * Fetch schedules for a specific food truck from 'booking_requests'
   */
  async getSchedulesByTruck(truckId: string, minDate?: string, maxDate?: string, status?: string): Promise<Schedule[]> {
    if (isQuotaExhausted()) {
      const all = getCachedCollection<Schedule>(CACHE_KEY, FALLBACK_SCHEDULES);
      return all
        .filter(s => !isCateringOrRfpScheduleRecord(s.id, s) &&
          s.truckId === truckId && 
          (!status || status === 'all' || s.status === status || (status === 'confirmed' && s.status === 'confirmed')) &&
          (!minDate || (s.date && s.date >= minDate)) && 
          (!maxDate || (s.date && s.date <= maxDate)))
        .sort((a, b) => (b.date || '').localeCompare(a.date || ''));
    }

    try {
      const colRef = collection(db, UNIFIED_BOOKING_COLLECTION);
      const constraints: any[] = [where('truckId', '==', truckId)];
      if (status && status !== 'all') {
        if (status === 'confirmed') {
          // Can match 'approved' or 'confirmed'
          constraints.push(where('status', 'in', ['approved', 'confirmed']));
        } else {
          constraints.push(where('status', '==', status));
        }
      }
      
      const q = query(colRef, ...constraints);
      const snapshot = await getDocs(q);
      const items = snapshot.docs
        .filter(d => !isCateringOrRfpScheduleRecord(d.id, d.data()))
        .map(d => mapBookingDocToSchedule(d.id, d.data()))
        .filter(s => 
          (!minDate || (s.date && s.date >= minDate)) &&
          (!maxDate || (s.date && s.date <= maxDate))
        )
        .sort((a, b) => (b.date || '').localeCompare(a.date || ''));

      if (items.length > 0) {
        const cached = getCachedCollection<Schedule>(CACHE_KEY, FALLBACK_SCHEDULES)
          .filter(c => !isCateringOrRfpScheduleRecord(c.id, c));
        const map = new Map<string, Schedule>();
        cached.forEach(c => map.set(c.id, c));
        items.forEach(i => map.set(i.id, i));
        setCachedCollection(CACHE_KEY, Array.from(map.values()));
      }
      return items;
    } catch (err) {
      if (isQuotaError(err)) {
        markQuotaExhausted();
        console.warn(`[scheduleService:getSchedulesByTruck] Cloud quota reached. Using cached schedules for truck ${truckId}.`);
      } else {
        console.warn(`[scheduleService:getSchedulesByTruck] Query warning:`, err);
      }
      const all = getCachedCollection<Schedule>(CACHE_KEY, FALLBACK_SCHEDULES);
      return all
        .filter(s => !isCateringOrRfpScheduleRecord(s.id, s) &&
          s.truckId === truckId && 
          (!status || status === 'all' || s.status === status) &&
          (!minDate || (s.date && s.date >= minDate)) && 
          (!maxDate || (s.date && s.date <= maxDate)))
        .sort((a, b) => (b.date || '').localeCompare(a.date || ''));
    }
  },

  /**
   * Fetch all schedule entries exclusively from the unified 'booking_requests' collection
   */
  async getAllSchedules(): Promise<Schedule[]> {
    if (isQuotaExhausted()) {
      return getCachedCollection<Schedule>(CACHE_KEY, FALLBACK_SCHEDULES)
        .filter(s => !isCateringOrRfpScheduleRecord(s.id, s))
        .sort((a, b) => (a.date || '').localeCompare(b.date || ''));
    }

    try {
      const colRef = collection(db, UNIFIED_BOOKING_COLLECTION);
      const snapshot = await getDocs(colRef);
      const items: Schedule[] = snapshot.docs
        .filter(d => !isCateringOrRfpScheduleRecord(d.id, d.data()))
        .map(d => mapBookingDocToSchedule(d.id, d.data()))
        .sort((a, b) => (a.date || '').localeCompare(b.date || ''));

      setCachedCollection(CACHE_KEY, items);
      return items;
    } catch (e) {
      if (isQuotaError(e)) {
        markQuotaExhausted();
        console.warn('[scheduleService:getAllSchedules] Cloud quota reached. Serving cached schedules.');
      } else {
        console.warn('Error fetching schedules from booking_requests:', e);
      }
      return getCachedCollection<Schedule>(CACHE_KEY, FALLBACK_SCHEDULES)
        .filter(s => !isCateringOrRfpScheduleRecord(s.id, s));
    }
  },

  /**
   * Real-time onSnapshot subscription to 'booking_requests' collection
   * Updates immediately whenever a booking is created, modified, approved, or deleted
   */
  subscribeToSchedules(callback: (schedules: Schedule[]) => void): Unsubscribe {
    if (isQuotaExhausted()) {
      callback(getCachedCollection<Schedule>(CACHE_KEY, FALLBACK_SCHEDULES).filter(s => !isCateringOrRfpScheduleRecord(s.id, s)));
      return () => {};
    }

    try {
      const colRef = collection(db, UNIFIED_BOOKING_COLLECTION);
      return onSnapshot(colRef, (snapshot) => {
        const list: Schedule[] = snapshot.docs
          .filter(d => !isCateringOrRfpScheduleRecord(d.id, d.data()))
          .map(d => mapBookingDocToSchedule(d.id, d.data()))
          .sort((a, b) => (a.date || '').localeCompare(b.date || ''));
        
        setCachedCollection(CACHE_KEY, list);
        callback(list);
      }, (err) => {
        if (isQuotaError(err)) {
          markQuotaExhausted();
          callback(getCachedCollection<Schedule>(CACHE_KEY, FALLBACK_SCHEDULES).filter(s => !isCateringOrRfpScheduleRecord(s.id, s)));
        } else {
          console.warn('Realtime schedule subscription warning:', err);
        }
      });
    } catch (err) {
      callback(getCachedCollection<Schedule>(CACHE_KEY, FALLBACK_SCHEDULES).filter(s => !isCateringOrRfpScheduleRecord(s.id, s)));
      return () => {};
    }
  },

  /**
   * Real-time onSnapshot subscription to 'booking_requests' for a single food truck
   */
  subscribeToSchedulesByTruck(truckId: string, callback: (schedules: Schedule[]) => void): Unsubscribe {
    if (isQuotaExhausted()) {
      const all = getCachedCollection<Schedule>(CACHE_KEY, FALLBACK_SCHEDULES);
      callback(all.filter(s => !isCateringOrRfpScheduleRecord(s.id, s) && s.truckId === truckId));
      return () => {};
    }

    try {
      const colRef = collection(db, UNIFIED_BOOKING_COLLECTION);
      const q = query(colRef, where('truckId', '==', truckId));
      return onSnapshot(q, (snapshot) => {
        const list: Schedule[] = snapshot.docs
          .filter(d => !isCateringOrRfpScheduleRecord(d.id, d.data()))
          .map(d => mapBookingDocToSchedule(d.id, d.data()))
          .sort((a, b) => (b.date || '').localeCompare(a.date || ''));
        
        callback(list);
      }, (err) => {
        if (isQuotaError(err)) {
          markQuotaExhausted();
        } else {
          console.warn('Realtime truck schedule subscription warning:', err);
        }
        const all = getCachedCollection<Schedule>(CACHE_KEY, FALLBACK_SCHEDULES);
        callback(all.filter(s => !isCateringOrRfpScheduleRecord(s.id, s) && s.truckId === truckId));
      });
    } catch (err) {
      const all = getCachedCollection<Schedule>(CACHE_KEY, FALLBACK_SCHEDULES);
      callback(all.filter(s => !isCateringOrRfpScheduleRecord(s.id, s) && s.truckId === truckId));
      return () => {};
    }
  },

  async getPublicConfirmedSchedules(): Promise<Schedule[]> {
    const all = await this.getAllSchedules();
    return all.filter(s => s.status === 'confirmed' && !isCateringOrRfpScheduleRecord(s.id, s));
  },

  /**
   * Create a unified booking request document in 'booking_requests'
   * NEVER writes clone copies to legacy collections
   */
  async createSchedule(data: Omit<Schedule, 'id' | 'createdAt' | 'updatedAt'> & { id?: string; truckName?: string; superAdminOverrideConfirmed?: boolean; isGhostShift?: boolean }): Promise<string> {
    const resolvedTimeZone = isValidTimeZone(data.timeZone)
      ? data.timeZone!
      : fastShiftPresetService.getDefaultTimeZone();

    if (data.date && isDateInPast(data.date, resolvedTimeZone)) {
      throw new Error(`Cannot book a spot for a date in the past (${data.date}). Please select today or a future date.`);
    }

    const spotNum = data.spotNumber !== undefined ? Number(data.spotNumber) : 1;
    const explicitAdminOverride = Boolean((data as any).superAdminOverrideConfirmed);
    const reqStart = data.startTime || '11:00';
    const reqEnd = data.endTime || '14:30';

    // Guardrail: A Super Admin cannot override a booked location/stall unless the other truck is canceled or removed first
    if (data.locationId && data.date && (explicitAdminOverride || data.status === 'confirmed')) {
      const existingSchedules = getCachedCollection<Schedule>(CACHE_KEY, FALLBACK_SCHEDULES);
      const startMinA = parseScheduleMinutes(reqStart);
      const endMinA = parseScheduleMinutes(reqEnd);
      const occupyingBooking = existingSchedules.find(s => {
        if (data.id && s.id === data.id) return false;
        if (s.locationId !== data.locationId || s.date !== data.date) return false;
        if ((s.spotNumber || 1) !== spotNum) return false;
        if (!isBlockingScheduleStatus(s.status)) return false;
        const startMinB = parseScheduleMinutes(s.startTime);
        const endMinB = parseScheduleMinutes(s.endTime);
        return startMinA < endMinB && startMinB < endMinA;
      });

      if (occupyingBooking) {
        const occupyingTruck = occupyingBooking.eventName || 'Another food truck';
        throw new Error(
          `Cannot override or book Stall #${spotNum} on ${data.date} (${reqStart} - ${reqEnd}): ${occupyingTruck} is already booked (${occupyingBooking.status || 'confirmed'}). Cancel or remove the other truck first.`
        );
      }
    }

    let matchedShift: ShiftSchedule | null = null;
    // Cross-reference Coordinator shifts in shift_schedules (only overrides if explicitly confirmed or Ghost Location)
    if (data.locationId && data.date) {
      matchedShift = await bookableSpotService.ensureBookableSpot(
        data.locationId,
        data.date,
        spotNum,
        reqStart,
        reqEnd,
        explicitAdminOverride
      );
    }

    const newId = data.id || (crypto.randomUUID ? crypto.randomUUID() : `req_${Date.now()}_${Math.random().toString(36).substring(2, 9)}`);
    const statusVal = data.status === 'confirmed' ? 'approved' : (data.status || 'pending');
    const timeSlot = data.startTime && data.endTime ? `${data.startTime} - ${data.endTime}` : (data.startTime || '11:00-14:30');

    const calculatedFee = (data as any).feeAmount ?? (data as any).dailyFee ?? matchedShift?.dailyFee ?? 50;
    const baseFee = (data as any).baseDailyFee ?? matchedShift?.baseDailyFee ?? calculatedFee;
    const mode = (data as any).pricingMode || matchedShift?.pricingMode || 'dynamic';
    const breakdown = (data as any).pricingBreakdown || matchedShift?.pricingBreakdown || [`Standard spot fee: $${calculatedFee}`];

    const bookingDocPayload: Record<string, any> = {
      id: newId,
      truckId: data.truckId || '',
      truckName: data.truckName || data.eventName || 'Food Truck',
      locationId: data.locationId || '',
      targetDate: data.date || '',
      date: data.date || '',
      targetTimeSlot: timeSlot,
      startTime: data.startTime || '11:00',
      endTime: data.endTime || '14:30',
      timeZone: resolvedTimeZone,
      ownerId: data.ownerId || '',
      parkingLocationNumber: spotNum,
      spotNumber: spotNum,
      feeAmount: calculatedFee,
      dailyFee: calculatedFee,
      baseDailyFee: baseFee,
      pricingMode: mode,
      pricingBreakdown: breakdown,
      notes: data.notes || '',
      eventName: data.eventName || '',
      contactName: data.contactName || '',
      contactEmail: data.contactEmail || '',
      contactPhone: data.contactPhone || '',
      status: statusVal,
      complianceVerified: data.complianceVerified ?? (statusVal === 'approved'),
      superAdminOverrideConfirmed: Boolean(data.superAdminOverrideConfirmed || (matchedShift?.id?.startsWith('transient_') && !data.isGhostShift)),
      isGhostShift: Boolean(data.isGhostShift),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp()
    };

    // Optimistically update local cache
    const newSchedule = mapBookingDocToSchedule(newId, {
      ...bookingDocPayload,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString()
    });
    const cached = getCachedCollection<Schedule>(CACHE_KEY, FALLBACK_SCHEDULES);
    setCachedCollection(CACHE_KEY, [...cached.filter(s => s.id !== newId), newSchedule]);

    if (!isQuotaExhausted()) {
      try {
        const docRef = doc(db, UNIFIED_BOOKING_COLLECTION, newId);
        await setDoc(docRef, bookingDocPayload);
      } catch (err) {
        if (isQuotaError(err)) {
          markQuotaExhausted();
          console.warn('[scheduleService:createSchedule] Cloud write quota reached. Saved locally in cache.');
        } else {
          console.error('[scheduleService:createSchedule] Error writing to cloud:', err);
          throw err;
        }
      }
    }

    return newId;
  },

  /**
   * Update an existing booking request document in 'booking_requests'
   */
  async updateSchedule(id: string, data: Partial<Schedule> & { parkingLocationNumber?: number | null; truckName?: string }): Promise<void> {
    if (data.date && isDateInPast(data.date)) {
      throw new Error(`Cannot update schedule to a date in the past (${data.date}). Please select today or a future date.`);
    }

    const cached = getCachedCollection<Schedule>(CACHE_KEY, FALLBACK_SCHEDULES);
    const existing = cached.find(s => s.id === id);

    if (existing && !isDocumentDirty(existing, data)) {
      return;
    }

    setCachedCollection(
      CACHE_KEY,
      cached.map(s => (s.id === id ? { ...s, ...data, updatedAt: new Date().toISOString() as any } : s))
    );

    if (!isQuotaExhausted()) {
      try {
        const docRef = doc(db, UNIFIED_BOOKING_COLLECTION, id);
        const updatePayload: Record<string, any> = {
          updatedAt: serverTimestamp()
        };

        if (data.locationId !== undefined) updatePayload.locationId = data.locationId ?? '';
        if (data.truckId !== undefined) updatePayload.truckId = data.truckId ?? '';
        if (data.date !== undefined) {
          updatePayload.date = data.date ?? '';
          updatePayload.targetDate = data.date ?? '';
        }
        if (data.startTime !== undefined) updatePayload.startTime = data.startTime ?? '';
        if (data.endTime !== undefined) updatePayload.endTime = data.endTime ?? '';
        if (data.startTime !== undefined || data.endTime !== undefined) {
          const st = data.startTime || (existing?.startTime || '11:00');
          const et = data.endTime || (existing?.endTime || '14:30');
          updatePayload.targetTimeSlot = `${st} - ${et}`;
        }
        if (data.spotNumber !== undefined) {
          updatePayload.spotNumber = data.spotNumber;
          updatePayload.parkingLocationNumber = data.spotNumber;
        }
        if (data.parkingLocationNumber !== undefined) {
          updatePayload.parkingLocationNumber = data.parkingLocationNumber;
          updatePayload.spotNumber = data.parkingLocationNumber;
        }
        if (data.notes !== undefined) updatePayload.notes = data.notes ?? '';
        if (data.eventName !== undefined) updatePayload.eventName = data.eventName ?? '';
        if (data.contactName !== undefined) updatePayload.contactName = data.contactName ?? '';
        if (data.contactPhone !== undefined) updatePayload.contactPhone = data.contactPhone ?? '';
        if (data.contactEmail !== undefined) updatePayload.contactEmail = data.contactEmail ?? '';
        
        if (data.status !== undefined) {
          const sVal = data.status === 'confirmed' ? 'approved' : data.status;
          updatePayload.status = sVal;
        }
        if (data.rejectionReason !== undefined) updatePayload.rejectionReason = data.rejectionReason ?? '';
        if (data.complianceVerified !== undefined) updatePayload.complianceVerified = !!data.complianceVerified;

        await updateDoc(docRef, updatePayload);
      } catch (err) {
        if (isQuotaError(err)) {
          markQuotaExhausted();
          console.warn('[scheduleService:updateSchedule] Cloud write quota reached. Update saved locally.');
        } else {
          console.error('[scheduleService:updateSchedule] Error updating schedule in cloud:', err);
          throw err;
        }
      }
    }
  },

  async approveSchedule(id: string, spotNumber?: number): Promise<void> {
    const updatePayload: Partial<Schedule> & { parkingLocationNumber?: number } = {
      status: 'confirmed',
      complianceVerified: true
    };
    if (spotNumber !== undefined) {
      updatePayload.spotNumber = spotNumber;
      updatePayload.parkingLocationNumber = spotNumber;
    }
    await this.updateSchedule(id, updatePayload);
  },

  async rejectSchedule(id: string, rejectionReason?: string): Promise<void> {
    await this.updateSchedule(id, {
      status: 'rejected',
      rejectionReason: rejectionReason || 'Request declined by location manager.'
    });
  },

  async mark24hReminderSent(id: string): Promise<void> {
    if (!isQuotaExhausted()) {
      try {
        const docRef = doc(db, UNIFIED_BOOKING_COLLECTION, id);
        await updateDoc(docRef, {
          reminderSent24h: true,
          reminderSentAt: serverTimestamp(),
          updatedAt: serverTimestamp()
        });
      } catch (err) {
        if (isQuotaError(err)) {
          markQuotaExhausted();
        }
      }
    }
  },

  /**
   * Delete a schedule / booking request document from 'booking_requests'
   */
  async deleteSchedule(id: string): Promise<void> {
    const cached = getCachedCollection<Schedule>(CACHE_KEY, FALLBACK_SCHEDULES);
    setCachedCollection(CACHE_KEY, cached.filter(s => s.id !== id));

    if (!isQuotaExhausted()) {
      try {
        const docRef = doc(db, UNIFIED_BOOKING_COLLECTION, id);
        await deleteDoc(docRef);

        // Sweep legacy clone collections if any document with this id existed
        try {
          await deleteDoc(doc(db, 'schedules', id));
        } catch (_) {}
        try {
          await deleteDoc(doc(db, 'bookings', id));
        } catch (_) {}
      } catch (err) {
        if (isQuotaError(err)) {
          markQuotaExhausted();
        } else {
          console.error('[scheduleService:deleteSchedule] Error deleting schedule in cloud:', err);
          throw err;
        }
      }
    }
  },

  /**
   * Administrative cleanup utility:
   * Scans 'booking_requests' and sweeps all past records.
   */
  async cleanupPastSchedules(): Promise<{ deletedSchedulesCount: number; deletedBookingsCount: number; deletedIds: string[] }> {
    const deletedIds: string[] = [];
    let deletedSchedulesCount = 0;
    let deletedBookingsCount = 0;

    // 1. Clean up cached collection
    const cached = getCachedCollection<Schedule>(CACHE_KEY, FALLBACK_SCHEDULES);
    const validCached = cached.filter(s => !isDateInPast(s.date));
    setCachedCollection(CACHE_KEY, validCached);

    // 2. Scan and delete from Firestore 'booking_requests' collection
    try {
      const snap = await getDocs(collection(db, UNIFIED_BOOKING_COLLECTION));
      for (const docSnap of snap.docs) {
        const data = docSnap.data();
        const dateVal = data.targetDate || data.date || data.bookingDate;
        if (isDateInPast(dateVal)) {
          await deleteDoc(doc(db, UNIFIED_BOOKING_COLLECTION, docSnap.id));
          deletedSchedulesCount++;
          deletedIds.push(`booking_requests/${docSnap.id}`);
        }
      }
    } catch (err) {
      console.error('[scheduleService:cleanupPastSchedules] Error scanning booking_requests collection:', err);
    }

    // 3. Sweep any legacy 'schedules' or 'bookings' collections
    try {
      const legacySnap = await getDocs(collection(db, 'schedules'));
      for (const docSnap of legacySnap.docs) {
        await deleteDoc(doc(db, 'schedules', docSnap.id));
        deletedBookingsCount++;
      }
    } catch (_) {}

    try {
      const legacyBookings = await getDocs(collection(db, 'bookings'));
      for (const docSnap of legacyBookings.docs) {
        await deleteDoc(doc(db, 'bookings', docSnap.id));
        deletedBookingsCount++;
      }
    } catch (_) {}

    return {
      deletedSchedulesCount,
      deletedBookingsCount,
      deletedIds
    };
  }
};
