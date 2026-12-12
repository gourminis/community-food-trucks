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
  serverTimestamp
} from 'firebase/firestore';
import { db } from '../firebase';
import {
  Truck,
  Location,
  Schedule,
  GhostClaimRequest,
  GhostClaimVerificationChecklist,
  GhostClaimAuditLogEntry,
  TruckBookingHistoryEntry,
  BookingHistorySourceType
} from '../types';
import { truckService } from './truckService';
import { locationService } from './locationService';
import { scheduleService, mapBookingDocToSchedule } from './scheduleService';
import {
  isQuotaError,
  markQuotaExhausted,
  isQuotaExhausted,
  getCachedCollection,
  setCachedCollection,
  FALLBACK_SCHEDULES
} from './quotaFallbackService';
import { MAJOR_CITIES_GHOST_PACKS, MajorCityGhostPack } from '../data/majorCitiesGhostData';

const CLAIM_REQUESTS_COLLECTION = 'ghost_claim_requests';
const BOOKING_HISTORY_COLLECTION = 'truck_booking_history';
const UNIFIED_BOOKING_COLLECTION = 'booking_requests';
const SCHEDULE_CACHE_KEY = 'unified_booking_schedules';

export interface IcalParsedEvent {
  uid: string;
  summary: string;
  description: string;
  locationText: string;
  date: string; // YYYY-MM-DD
  startTime: string; // HH:MM
  endTime: string; // HH:MM
}

function formatIcalDateToYmdAndTime(rawVal: string): { date: string; time: string } {
  const clean = rawVal.replace(/^.*:/, '').trim();
  // Format 1: YYYYMMDDTHHMMSSZ or YYYYMMDDTHHMMSS
  const matchDateTime = clean.match(/^(\d{4})(\d{2})(\d{2})T(\d{2})(\d{2})/);
  if (matchDateTime) {
    return {
      date: `${matchDateTime[1]}-${matchDateTime[2]}-${matchDateTime[3]}`,
      time: `${matchDateTime[4]}:${matchDateTime[5]}`
    };
  }
  // Format 2: YYYYMMDD (all-day event)
  const matchDateOnly = clean.match(/^(\d{4})(\d{2})(\d{2})/);
  if (matchDateOnly) {
    return {
      date: `${matchDateOnly[1]}-${matchDateOnly[2]}-${matchDateOnly[3]}`,
      time: '11:00'
    };
  }
  const today = new Date().toISOString().split('T')[0];
  return { date: today, time: '11:00' };
}

export function parseRawIcsText(icsText: string): IcalParsedEvent[] {
  if (!icsText || !icsText.includes('BEGIN:VEVENT')) return [];
  // Unfold RFC 5545 folded lines
  const unfolded = icsText.replace(/\r?\n[ \t]/g, '');
  const blocks = unfolded.split('BEGIN:VEVENT').slice(1);
  const events: IcalParsedEvent[] = [];

  for (const rawBlock of blocks) {
    const block = rawBlock.split('END:VEVENT')[0] || '';
    const lines = block.split(/\r?\n/);
    let uid = `ics_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
    let summary = '';
    let description = '';
    let locationText = '';
    let date = '';
    let startTime = '11:00';
    let endTime = '14:30';

    for (const line of lines) {
      const upper = line.toUpperCase();
      if (upper.startsWith('UID:')) {
        uid = line.slice(4).trim();
      } else if (upper.startsWith('SUMMARY')) {
        summary = line.replace(/^SUMMARY[^:]*:/i, '').replace(/\\,/g, ',').replace(/\\n/g, ' ').trim();
      } else if (upper.startsWith('DESCRIPTION')) {
        description = line.replace(/^DESCRIPTION[^:]*:/i, '').replace(/\\,/g, ',').replace(/\\n/g, ' ').trim();
      } else if (upper.startsWith('LOCATION')) {
        locationText = line.replace(/^LOCATION[^:]*:/i, '').replace(/\\,/g, ',').trim();
      } else if (upper.startsWith('DTSTART')) {
        const parsed = formatIcalDateToYmdAndTime(line);
        date = parsed.date;
        startTime = parsed.time;
      } else if (upper.startsWith('DTEND')) {
        const parsed = formatIcalDateToYmdAndTime(line);
        if (parsed.time && parsed.time !== '11:00') {
          endTime = parsed.time;
        }
      }
    }

    if (summary && date) {
      events.push({
        uid,
        summary,
        description,
        locationText,
        date,
        startTime,
        endTime
      });
    }
  }

  return events;
}

export function parseSpreadsheetRows(rawText: string): { headers: string[]; rows: Record<string, string>[] } {
  const trimmed = rawText.trim();
  if (!trimmed) return { headers: [], rows: [] };

  const lines = trimmed.split(/\r?\n/).filter(l => l.trim().length > 0);
  if (lines.length === 0) return { headers: [], rows: [] };

  // Detect delimiter: tab vs comma vs semicolon
  const firstLine = lines[0];
  const delimiter = firstLine.includes('\t') ? '\t' : firstLine.includes(';') && !firstLine.includes(',') ? ';' : ',';

  const splitLine = (line: string): string[] => {
    if (delimiter === '\t') {
      return line.split('\t').map(c => c.trim().replace(/^"|"$/g, ''));
    }
    const result: string[] = [];
    let current = '';
    let inQuotes = false;
    for (let i = 0; i < line.length; i++) {
      const ch = line[i];
      if (ch === '"') {
        if (inQuotes && line[i + 1] === '"') {
          current += '"';
          i++;
        } else {
          inQuotes = !inQuotes;
        }
      } else if (ch === delimiter && !inQuotes) {
        result.push(current.trim());
        current = '';
      } else {
        current += ch;
      }
    }
    result.push(current.trim());
    return result;
  };

  const rawHeaders = splitLine(lines[0]).map((h, i) => h || `Column_${i + 1}`);
  const rows: Record<string, string>[] = [];

  for (let r = 1; r < lines.length; r++) {
    const values = splitLine(lines[r]);
    if (values.every(v => !v)) continue;
    const rowObj: Record<string, string> = {};
    rawHeaders.forEach((h, idx) => {
      rowObj[h] = values[idx] ?? '';
    });
    rows.push(rowObj);
  }

  return { headers: rawHeaders, rows };
}

export function normalizeGoogleSheetToCsvUrl(sheetUrl: string): string {
  const clean = sheetUrl.trim();
  if (!clean) return '';
  if (clean.includes('/export?format=csv') || clean.endsWith('.csv')) {
    return clean;
  }
  const matchId = clean.match(/\/spreadsheets\/d\/([a-zA-Z0-9-_]+)/);
  if (matchId && matchId[1]) {
    const gidMatch = clean.match(/[#&?]gid=(\d+)/);
    const gidParam = gidMatch ? `&gid=${gidMatch[1]}` : '';
    return `https://docs.google.com/spreadsheets/d/${matchId[1]}/export?format=csv${gidParam}`;
  }
  return clean;
}

export const ghostNetworkService = {
  /**
   * Create an unclaimed Ghost Food Truck
   */
  async createGhostTruck(data: {
    name: string;
    cuisine: string;
    description?: string;
    priceCategory?: string;
    city?: string;
    state?: string;
    phone?: string;
    website?: string;
    instagram?: string;
    rating?: number;
    reviewCount?: number;
    promoBannerText?: string;
    truckPhoto?: string;
    profileImage?: string;
    image?: string;
    logo?: string;
    menuPhoto?: string;
    ghostSource?: Truck['ghostSource'];
  }): Promise<string> {
    try {
      const primaryPhoto = data.truckPhoto?.trim() || data.profileImage?.trim() || data.image?.trim() || '';
      const id = await truckService.createTruck({
        name: data.name.trim(),
        cuisine: data.cuisine.trim() || 'Street Food',
        description:
          data.description?.trim() ||
          `Popular local food truck serving ${data.cuisine || 'specialty street fare'} in ${data.city || 'the metro area'}.`,
        priceCategory: data.priceCategory || '$$',
        city: data.city?.trim() || 'Seattle',
        state: data.state?.trim() || 'WA',
        homeBaseCity: data.city?.trim() || 'Seattle',
        homeBaseState: data.state?.trim() || 'WA',
        phone: data.phone?.trim() || '',
        website: data.website?.trim() || '',
        instagram: data.instagram?.trim() || '',
        rating: data.rating ?? 4.8,
        reviewCount: data.reviewCount ?? 45,
        promoBannerText: data.promoBannerText?.trim() || '',
        ...(primaryPhoto ? { truckPhoto: primaryPhoto, profileImage: primaryPhoto, image: primaryPhoto } : {}),
        ...(data.logo?.trim() ? { logo: data.logo.trim() } : {}),
        ...(data.menuPhoto?.trim() ? { menuPhoto: data.menuPhoto.trim() } : {}),
        isGhost: true,
        verificationStatus: 'unverified',
        ghostSource: data.ghostSource || 'manual',
        ownerId: 'GHOST_UNCLAIMED'
      });
      return id;
    } catch (err: any) {
      console.error('[ghostNetworkService:createGhostTruck] Error:', err);
      throw new Error(err?.message || 'Failed to create Ghost Truck.');
    }
  },

  /**
   * Create an unclaimed Ghost Location (external / community hub)
   */
  async createGhostLocation(data: {
    name: string;
    address: string;
    city: string;
    state: string;
    zipCode?: string;
    zone?: string;
    latitude?: number;
    longitude?: number;
    maxTruckCapacity?: number;
    operatingHours?: string;
    parkingInstructions?: string;
    publicCalendarEmbedUrl?: string;
    externalScheduleUrl?: string;
    icalFeedUrl?: string;
    ghostSource?: Location['ghostSource'];
  }): Promise<string> {
    try {
      const id = await locationService.createLocation({
        name: data.name.trim(),
        address: data.address.trim(),
        city: data.city.trim() || 'Seattle',
        state: data.state.trim() || 'WA',
        zipCode: data.zipCode?.trim() || '',
        zone: data.zone?.trim() || `${data.city.trim()} Hub`,
        latitude: typeof data.latitude === 'number' && !isNaN(data.latitude) ? data.latitude : 47.6101,
        longitude: typeof data.longitude === 'number' && !isNaN(data.longitude) ? data.longitude : -122.2015,
        maxTruckCapacity: data.maxTruckCapacity || 6,
        operatingHours: data.operatingHours?.trim() || '11:00 AM - 3:00 PM',
        parkingInstructions:
          data.parkingInstructions?.trim() ||
          'Community food truck gathering spot. Check public schedule for active trucks.',
        publicCalendarEmbedUrl: data.publicCalendarEmbedUrl?.trim() || '',
        externalScheduleUrl: data.externalScheduleUrl?.trim() || '',
        icalFeedUrl: data.icalFeedUrl?.trim() || '',
        isGhost: true,
        verificationStatus: 'unverified',
        ghostSource: data.ghostSource || 'manual',
        managerUserId: 'GHOST_UNCLAIMED',
        status: 'active'
      });
      return id;
    } catch (err: any) {
      console.error('[ghostNetworkService:createGhostLocation] Error:', err);
      throw new Error(err?.message || 'Failed to create Ghost Location.');
    }
  },

  /**
   * Directly schedule a Ghost Shift (or regular truck shift) at a Ghost Location without requiring
   * pre-opened host stalls, and simultaneously append an archival booking history log record.
   */
  async createGhostShiftAndLog(params: {
    truckId: string;
    truckName: string;
    truckCuisine?: string;
    isGhostTruck?: boolean;
    locationId: string;
    locationName: string;
    locationAddress?: string;
    city?: string;
    state?: string;
    date: string; // YYYY-MM-DD
    startTime: string; // HH:MM
    endTime: string; // HH:MM
    spotNumber?: number;
    notes?: string;
    sourceType?: BookingHistorySourceType;
    externalEventUid?: string;
    recordedByUid?: string;
    recordedByEmail?: string;
  }): Promise<{ scheduleId: string; historyId: string }> {
    try {
      const scheduleId =
        typeof crypto !== 'undefined' && crypto.randomUUID
          ? crypto.randomUUID()
          : `ghost_sched_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;

      const spotNum = params.spotNumber || 1;
      const timeSlot = `${params.startTime || '11:00'} - ${params.endTime || '14:30'}`;

      const bookingPayload: Record<string, any> = {
        id: scheduleId,
        truckId: params.truckId,
        truckName: params.truckName,
        locationId: params.locationId,
        targetDate: params.date,
        date: params.date,
        targetTimeSlot: timeSlot,
        startTime: params.startTime || '11:00',
        endTime: params.endTime || '14:30',
        ownerId: 'GHOST_UNCLAIMED',
        parkingLocationNumber: spotNum,
        spotNumber: spotNum,
        feeAmount: 0,
        dailyFee: 0,
        baseDailyFee: 0,
        pricingMode: 'fixed_override',
        pricingBreakdown: ['Community / Ghost Schedule Entry'],
        notes: params.notes || 'Posted via Ghost Network Schedule',
        eventName: params.truckName,
        status: 'approved',
        complianceVerified: true,
        isGhostShift: true,
        sourceType: params.sourceType || 'manual_ghost_shift',
        externalEventUid: params.externalEventUid || '',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp()
      };

      // Update local schedule cache immediately so maps and calendars reflect it
      const newSched = mapBookingDocToSchedule(scheduleId, {
        ...bookingPayload,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString()
      });
      const cached = getCachedCollection<Schedule>(SCHEDULE_CACHE_KEY, FALLBACK_SCHEDULES);
      setCachedCollection(SCHEDULE_CACHE_KEY, [...cached.filter(s => s.id !== scheduleId), newSched]);

      if (!isQuotaExhausted()) {
        try {
          await setDoc(doc(db, UNIFIED_BOOKING_COLLECTION, scheduleId), bookingPayload);
        } catch (err) {
          if (isQuotaError(err)) {
            markQuotaExhausted();
          } else {
            throw err;
          }
        }
      }

      // Also record in permanent Archival Booking History Log
      const historyId = await this.logBookingHistoryEntry({
        truckId: params.truckId,
        truckName: params.truckName,
        truckCuisine: params.truckCuisine || '',
        isGhostTruck: params.isGhostTruck ?? true,
        locationId: params.locationId,
        locationName: params.locationName,
        locationAddress: params.locationAddress || '',
        city: params.city || 'Seattle',
        state: params.state || 'WA',
        date: params.date,
        startTime: params.startTime || '11:00',
        endTime: params.endTime || '14:30',
        timeSlot,
        spotNumber: spotNum,
        sourceType: params.sourceType || 'manual_ghost_shift',
        scheduleId,
        externalEventUid: params.externalEventUid || '',
        notes: params.notes || '',
        recordedByUid: params.recordedByUid || '',
        recordedByEmail: params.recordedByEmail || ''
      });

      return { scheduleId, historyId };
    } catch (err: any) {
      console.error('[ghostNetworkService:createGhostShiftAndLog] Error:', err);
      throw new Error(err?.message || 'Failed to schedule Ghost Shift.');
    }
  },

  /**
   * Append an entry to the permanent Truck Booking History Archive ('truck_booking_history')
   */
  async logBookingHistoryEntry(
    entry: Omit<TruckBookingHistoryEntry, 'id' | 'createdAt'>
  ): Promise<string> {
    const historyId =
      typeof crypto !== 'undefined' && crypto.randomUUID
        ? crypto.randomUUID()
        : `hist_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;

    const record: TruckBookingHistoryEntry = {
      ...entry,
      id: historyId,
      createdAt: new Date().toISOString()
    };

    const cached = getCachedCollection<TruckBookingHistoryEntry>(BOOKING_HISTORY_COLLECTION, []);
    setCachedCollection(BOOKING_HISTORY_COLLECTION, [record, ...cached]);

    if (!isQuotaExhausted()) {
      try {
        await setDoc(doc(db, BOOKING_HISTORY_COLLECTION, historyId), {
          ...entry,
          id: historyId,
          createdAt: serverTimestamp()
        });
      } catch (err) {
        if (isQuotaError(err)) {
          markQuotaExhausted();
        } else {
          console.error('[ghostNetworkService:logBookingHistoryEntry] Firestore write error:', err);
          throw err;
        }
      }
    }

    return historyId;
  },

  /**
   * Retrieve all archival booking history records, sorted newest date first
   */
  async getBookingHistoryLog(): Promise<TruckBookingHistoryEntry[]> {
    const cached = getCachedCollection<TruckBookingHistoryEntry>(BOOKING_HISTORY_COLLECTION, []);
    if (isQuotaExhausted()) {
      return cached.sort((a, b) => (b.date || '').localeCompare(a.date || ''));
    }

    try {
      const snap = await getDocs(collection(db, BOOKING_HISTORY_COLLECTION));
      const list = snap.docs.map(d => ({
        id: d.id,
        ...d.data()
      })) as TruckBookingHistoryEntry[];

      if (list.length > 0) {
        const sorted = list.sort((a, b) => (b.date + (b.startTime || '')).localeCompare(a.date + (a.startTime || '')));
        setCachedCollection(BOOKING_HISTORY_COLLECTION, sorted);
        return sorted;
      }
      return cached;
    } catch (err) {
      if (isQuotaError(err)) {
        markQuotaExhausted();
      } else {
        console.warn('[ghostNetworkService:getBookingHistoryLog] Warning:', err);
      }
      return cached;
    }
  },

  /**
   * Backfill existing platform schedules into the archival booking history log if not already logged
   */
  async syncExistingSchedulesToHistoryArchive(
    schedules: Schedule[],
    trucks: Truck[],
    locations: Location[],
    adminEmail?: string
  ): Promise<number> {
    const existingHistory = await this.getBookingHistoryLog();
    const existingSchedIds = new Set(existingHistory.map(h => h.scheduleId).filter(Boolean));
    const truckMap = new Map(trucks.map(t => [t.id, t]));
    const locMap = new Map(locations.map(l => [l.id, l]));

    let addedCount = 0;
    for (const sched of schedules) {
      if (!sched.id || existingSchedIds.has(sched.id)) continue;
      const t = truckMap.get(sched.truckId);
      const l = locMap.get(sched.locationId);
      if (!t && !l) continue;

      await this.logBookingHistoryEntry({
        truckId: sched.truckId,
        truckName: t?.name || sched.eventName || 'Food Truck',
        truckCuisine: t?.cuisine || '',
        isGhostTruck: Boolean(t?.isGhost),
        locationId: sched.locationId,
        locationName: l?.name || 'Scheduled Hub',
        locationAddress: l?.address || '',
        city: l?.city || t?.city || 'Bellevue',
        state: l?.state || t?.state || 'WA',
        date: sched.date,
        startTime: sched.startTime || '11:00',
        endTime: sched.endTime || '14:30',
        timeSlot: `${sched.startTime || '11:00'} - ${sched.endTime || '14:30'}`,
        spotNumber: sched.spotNumber || 1,
        sourceType: t?.isGhost || l?.isGhost ? 'manual_ghost_shift' : 'platform_booking',
        scheduleId: sched.id,
        notes: sched.notes || 'Synced from platform schedule ledger',
        recordedByEmail: adminEmail || 'system'
      });
      addedCount++;
    }
    return addedCount;
  },

  async deleteBookingHistoryEntry(historyId: string): Promise<void> {
    const cached = getCachedCollection<TruckBookingHistoryEntry>(BOOKING_HISTORY_COLLECTION, []);
    setCachedCollection(
      BOOKING_HISTORY_COLLECTION,
      cached.filter(h => h.id !== historyId)
    );
    if (!isQuotaExhausted()) {
      try {
        await deleteDoc(doc(db, BOOKING_HISTORY_COLLECTION, historyId));
      } catch (err) {
        if (isQuotaError(err)) {
          markQuotaExhausted();
        } else {
          throw err;
        }
      }
    }
  },

  /**
   * Super Admin full shift update (supports updating truck, location, date, start/end time,
   * spot/stall number, status, and notes for both upcoming and past shifts, syncing both
   * 'booking_requests' and 'truck_booking_history').
   */
  async updateManagedShift(
    scheduleId: string,
    updates: {
      truckId?: string;
      truckName?: string;
      truckCuisine?: string;
      locationId?: string;
      locationName?: string;
      locationAddress?: string;
      city?: string;
      state?: string;
      date?: string;
      startTime?: string;
      endTime?: string;
      spotNumber?: number;
      status?: Schedule['status'];
      notes?: string;
      historyId?: string;
    }
  ): Promise<void> {
    const cachedSchedules = getCachedCollection<Schedule>(SCHEDULE_CACHE_KEY, FALLBACK_SCHEDULES);
    const existingSched = cachedSchedules.find(s => s.id === scheduleId);

    const nextDate = updates.date ?? existingSched?.date ?? new Date().toISOString().split('T')[0];
    const nextStart = updates.startTime ?? existingSched?.startTime ?? '11:00';
    const nextEnd = updates.endTime ?? existingSched?.endTime ?? '14:30';
    const nextSpot = updates.spotNumber !== undefined ? Number(updates.spotNumber) || 1 : (existingSched?.spotNumber || 1);
    const nextStatus: Schedule['status'] = updates.status ?? existingSched?.status ?? 'confirmed';
    const firestoreStatus = nextStatus === 'confirmed' ? 'approved' : nextStatus;
    const nextTimeSlot = `${nextStart} - ${nextEnd}`;

    const mergedSchedule: Schedule = {
      id: scheduleId,
      truckId: updates.truckId ?? existingSched?.truckId ?? '',
      locationId: updates.locationId ?? existingSched?.locationId ?? '',
      date: nextDate,
      startTime: nextStart,
      endTime: nextEnd,
      ownerId: existingSched?.ownerId || 'GHOST_UNCLAIMED',
      spotNumber: nextSpot,
      notes: updates.notes !== undefined ? updates.notes : (existingSched?.notes || ''),
      eventName: updates.truckName ?? existingSched?.eventName ?? 'Food Truck',
      status: nextStatus,
      complianceVerified: nextStatus === 'confirmed',
      isGhostShift: existingSched?.isGhostShift ?? true,
      createdAt: existingSched?.createdAt || (new Date().toISOString() as any),
      updatedAt: new Date().toISOString() as any
    };

    const updatedScheduleList = existingSched
      ? cachedSchedules.map(s => (s.id === scheduleId ? mergedSchedule : s))
      : [mergedSchedule, ...cachedSchedules];
    setCachedCollection(SCHEDULE_CACHE_KEY, updatedScheduleList);

    if (!isQuotaExhausted()) {
      try {
        const docPayload: Record<string, any> = {
          id: scheduleId,
          truckId: mergedSchedule.truckId,
          truckName: mergedSchedule.eventName,
          eventName: mergedSchedule.eventName,
          locationId: mergedSchedule.locationId,
          date: nextDate,
          targetDate: nextDate,
          startTime: nextStart,
          endTime: nextEnd,
          targetTimeSlot: nextTimeSlot,
          spotNumber: nextSpot,
          parkingLocationNumber: nextSpot,
          status: firestoreStatus,
          complianceVerified: nextStatus === 'confirmed',
          notes: mergedSchedule.notes || '',
          updatedAt: serverTimestamp()
        };
        await setDoc(doc(db, UNIFIED_BOOKING_COLLECTION, scheduleId), docPayload, { merge: true });
      } catch (err) {
        if (isQuotaError(err)) {
          markQuotaExhausted();
        } else {
          console.error('[ghostNetworkService:updateManagedShift] Error updating booking_requests:', err);
          throw err;
        }
      }
    }

    // Also synchronize matching entry in truck_booking_history if present
    const cachedHistory = getCachedCollection<TruckBookingHistoryEntry>(BOOKING_HISTORY_COLLECTION, []);
    const matchedHist = cachedHistory.find(
      h => (updates.historyId && h.id === updates.historyId) || h.scheduleId === scheduleId || h.id === scheduleId
    );

    if (matchedHist) {
      const updatedHist: TruckBookingHistoryEntry = {
        ...matchedHist,
        truckId: updates.truckId ?? matchedHist.truckId,
        truckName: updates.truckName ?? matchedHist.truckName,
        truckCuisine: updates.truckCuisine ?? matchedHist.truckCuisine,
        locationId: updates.locationId ?? matchedHist.locationId,
        locationName: updates.locationName ?? matchedHist.locationName,
        locationAddress: updates.locationAddress ?? matchedHist.locationAddress,
        city: updates.city ?? matchedHist.city,
        state: updates.state ?? matchedHist.state,
        date: nextDate,
        startTime: nextStart,
        endTime: nextEnd,
        timeSlot: nextTimeSlot,
        spotNumber: nextSpot,
        notes: updates.notes !== undefined ? updates.notes : matchedHist.notes
      };
      setCachedCollection(
        BOOKING_HISTORY_COLLECTION,
        cachedHistory.map(h => (h.id === matchedHist.id ? updatedHist : h))
      );

      if (!isQuotaExhausted()) {
        try {
          await setDoc(
            doc(db, BOOKING_HISTORY_COLLECTION, matchedHist.id),
            {
              ...updatedHist,
              updatedAt: serverTimestamp()
            },
            { merge: true }
          );
        } catch (err) {
          if (isQuotaError(err)) {
            markQuotaExhausted();
          }
        }
      }
    }
  },

  /**
   * Delete a scheduled shift from 'booking_requests' and remove any linked 'truck_booking_history' entry
   */
  async deleteManagedShift(scheduleId: string, historyId?: string): Promise<void> {
    await scheduleService.deleteSchedule(scheduleId);

    const cachedHistory = getCachedCollection<TruckBookingHistoryEntry>(BOOKING_HISTORY_COLLECTION, []);
    const toRemove = cachedHistory.filter(
      h => (historyId && h.id === historyId) || h.scheduleId === scheduleId || h.id === scheduleId
    );

    if (toRemove.length > 0) {
      const removeIds = new Set(toRemove.map(r => r.id));
      setCachedCollection(
        BOOKING_HISTORY_COLLECTION,
        cachedHistory.filter(h => !removeIds.has(h.id))
      );

      if (!isQuotaExhausted()) {
        for (const rem of toRemove) {
          try {
            await deleteDoc(doc(db, BOOKING_HISTORY_COLLECTION, rem.id));
          } catch (err) {
            if (isQuotaError(err)) {
              markQuotaExhausted();
            }
          }
        }
      }
    }
  },

  /**
   * Import iCal (.ics) feed events into a Ghost Location's schedule and archival booking log.
   * Matches event summary to existing trucks or auto-creates a Ghost Truck if requested.
   */
  async importIcalEventsToLocation(params: {
    location: Location;
    icsText: string;
    existingTrucks: Truck[];
    autoCreateMissingTrucks: boolean;
    adminUid?: string;
    adminEmail?: string;
  }): Promise<{ eventsParsed: number; shiftsCreated: number; newTrucksCreated: number }> {
    const parsedEvents = parseRawIcsText(params.icsText);
    if (parsedEvents.length === 0) {
      throw new Error('No valid VEVENT entries found in the provided iCal/ICS data.');
    }

    const truckByName = new Map<string, Truck>();
    params.existingTrucks.forEach(t => {
      truckByName.set(t.name.toLowerCase().trim(), t);
    });

    let shiftsCreated = 0;
    let newTrucksCreated = 0;

    for (const ev of parsedEvents) {
      // Clean summary (e.g. "Kogi BBQ at Wilshire" -> "Kogi BBQ")
      const cleanTruckName = ev.summary
        .replace(/\s+at\s+.*$/i, '')
        .replace(/\s+@\s+.*$/i, '')
        .trim();
      if (!cleanTruckName) continue;

      let matchedTruck = truckByName.get(cleanTruckName.toLowerCase());
      if (!matchedTruck) {
        // Also try partial match
        for (const [k, t] of truckByName.entries()) {
          if (cleanTruckName.toLowerCase().includes(k) || k.includes(cleanTruckName.toLowerCase())) {
            matchedTruck = t;
            break;
          }
        }
      }

      let targetTruckId = matchedTruck?.id || '';
      let targetTruckName = matchedTruck?.name || cleanTruckName;
      let targetCuisine = matchedTruck?.cuisine || 'Street Food';

      if (!targetTruckId && params.autoCreateMissingTrucks) {
        targetTruckId = await this.createGhostTruck({
          name: cleanTruckName,
          cuisine: 'Street Food',
          description: ev.description || `Discovered via ${params.location.name} public schedule feed.`,
          city: params.location.city || 'Seattle',
          state: params.location.state || 'WA',
          ghostSource: 'manual'
        });
        newTrucksCreated++;
        const createdObj: Truck = {
          id: targetTruckId,
          name: cleanTruckName,
          cuisine: 'Street Food',
          description: ev.description || '',
          ownerId: 'GHOST_UNCLAIMED',
          isGhost: true,
          verificationStatus: 'unverified',
          createdAt: new Date().toISOString() as any,
          updatedAt: new Date().toISOString() as any
        };
        truckByName.set(cleanTruckName.toLowerCase(), createdObj);
      }

      if (targetTruckId) {
        await this.createGhostShiftAndLog({
          truckId: targetTruckId,
          truckName: targetTruckName,
          truckCuisine: targetCuisine,
          isGhostTruck: true,
          locationId: params.location.id,
          locationName: params.location.name,
          locationAddress: params.location.address,
          city: params.location.city || 'Seattle',
          state: params.location.state || 'WA',
          date: ev.date,
          startTime: ev.startTime,
          endTime: ev.endTime,
          notes: ev.description || `Imported from iCal feed for ${params.location.name}`,
          sourceType: 'ical_import',
          externalEventUid: ev.uid,
          recordedByUid: params.adminUid,
          recordedByEmail: params.adminEmail
        });
        shiftsCreated++;
      }
    }

    await locationService.updateLocation(params.location.id, {
      lastIcalSyncAt: new Date().toISOString()
    });

    return {
      eventsParsed: parsedEvents.length,
      shiftsCreated,
      newTrucksCreated
    };
  },

  /**
   * Seed a curated Major City Ghost Pack (Locations + Trucks + Upcoming Shifts + Archival History)
   */
  async seedMajorCityPack(
    cityPackId: string,
    existingTrucks: Truck[],
    existingLocations: Location[],
    adminEmail?: string
  ): Promise<{ locationsAdded: number; trucksAdded: number; shiftsAdded: number }> {
    const pack = MAJOR_CITIES_GHOST_PACKS.find(p => p.id === cityPackId);
    if (!pack) throw new Error(`City pack "${cityPackId}" not found.`);

    const locMapByName = new Map<string, string>();
    existingLocations.forEach(l => locMapByName.set(l.name.toLowerCase().trim(), l.id));

    const truckMapByName = new Map<string, { id: string; name: string; cuisine: string }>();
    existingTrucks.forEach(t =>
      truckMapByName.set(t.name.toLowerCase().trim(), { id: t.id, name: t.name, cuisine: t.cuisine })
    );

    let locationsAdded = 0;
    let trucksAdded = 0;
    let shiftsAdded = 0;

    const createdLocationObjects: { id: string; name: string; address: string; city: string; state: string }[] = [];

    for (const locItem of pack.locations) {
      const key = locItem.name.toLowerCase().trim();
      let locId = locMapByName.get(key);
      if (!locId) {
        locId = await this.createGhostLocation({
          ...locItem,
          ghostSource: 'city_seed'
        });
        locMapByName.set(key, locId);
        locationsAdded++;
      }
      createdLocationObjects.push({
        id: locId,
        name: locItem.name,
        address: locItem.address,
        city: locItem.city,
        state: locItem.state
      });
    }

    const createdTruckObjects: { id: string; name: string; cuisine: string }[] = [];

    for (const truckItem of pack.trucks) {
      const key = truckItem.name.toLowerCase().trim();
      let existing = truckMapByName.get(key);
      if (!existing) {
        const newTruckId = await this.createGhostTruck({
          ...truckItem,
          ghostSource: 'city_seed'
        });
        existing = { id: newTruckId, name: truckItem.name, cuisine: truckItem.cuisine };
        truckMapByName.set(key, existing);
        trucksAdded++;
      }
      createdTruckObjects.push(existing);
    }

    // Create sample upcoming shifts + archival history logs across the next 5 days so the city feels alive
    const today = new Date();
    for (let i = 0; i < createdTruckObjects.length; i++) {
      const truckObj = createdTruckObjects[i];
      const targetLoc = createdLocationObjects[i % createdLocationObjects.length];
      if (!targetLoc) continue;

      const shiftDate = new Date(today);
      shiftDate.setDate(today.getDate() + (i % 4));
      const yyyy = shiftDate.getFullYear();
      const mm = String(shiftDate.getMonth() + 1).padStart(2, '0');
      const dd = String(shiftDate.getDate()).padStart(2, '0');
      const dateStr = `${yyyy}-${mm}-${dd}`;

      await this.createGhostShiftAndLog({
        truckId: truckObj.id,
        truckName: truckObj.name,
        truckCuisine: truckObj.cuisine,
        isGhostTruck: true,
        locationId: targetLoc.id,
        locationName: targetLoc.name,
        locationAddress: targetLoc.address,
        city: targetLoc.city,
        state: targetLoc.state,
        date: dateStr,
        startTime: '11:00',
        endTime: '14:30',
        spotNumber: (i % 4) + 1,
        notes: `Seeded via ${pack.metroLabel} City Pack`,
        sourceType: 'city_seed',
        recordedByEmail: adminEmail || 'super_admin'
      });
      shiftsAdded++;
    }

    return { locationsAdded, trucksAdded, shiftsAdded };
  },

  // =========================================================================
  // CLAIM LISTING WORKFLOW & SUPER ADMIN APPROVAL QUEUE
  // =========================================================================

  async submitClaimRequest(data: {
    targetType: 'truck' | 'location';
    targetId: string;
    targetName: string;
    targetCity?: string;
    claimantUid: string;
    claimantName: string;
    claimantEmail: string;
    claimantPhone: string;
    businessRole: string;
    verificationProofUrl: string;
    permitNumber?: string;
    instagramOrSocial?: string;
    priority?: 'normal' | 'high' | 'urgent';
    verificationChecklist?: GhostClaimVerificationChecklist;
    notes?: string;
  }): Promise<string> {
    const claimId =
      typeof crypto !== 'undefined' && crypto.randomUUID
        ? crypto.randomUUID()
        : `claim_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;

    const nowIso = new Date().toISOString();

    const claimRecord: GhostClaimRequest = {
      id: claimId,
      targetType: data.targetType,
      targetId: data.targetId,
      targetName: data.targetName,
      targetCity: data.targetCity || '',
      claimantUid: data.claimantUid || 'guest_claimant',
      claimantName: data.claimantName.trim(),
      claimantEmail: data.claimantEmail.trim().toLowerCase(),
      claimantPhone: data.claimantPhone.trim(),
      businessRole: data.businessRole.trim() || 'Owner / Operator',
      verificationProofUrl: data.verificationProofUrl.trim(),
      permitNumber: data.permitNumber?.trim() || '',
      instagramOrSocial: data.instagramOrSocial?.trim() || '',
      priority: data.priority || 'normal',
      verificationChecklist: data.verificationChecklist || {
        emailVerified: false,
        proofUrlVerified: Boolean(data.verificationProofUrl?.trim()),
        permitVerified: Boolean(data.permitNumber?.trim()),
        phoneVerified: Boolean(data.claimantPhone?.trim())
      },
      notes: data.notes?.trim() || '',
      status: 'pending',
      adminCommunicationLog: [
        {
          timestamp: nowIso,
          adminEmail: data.claimantEmail.trim().toLowerCase(),
          action: 'CLAIM_SUBMITTED',
          note: data.notes?.trim() || 'Ownership claim submitted for review.'
        }
      ],
      createdAt: nowIso
    };

    const cached = getCachedCollection<GhostClaimRequest>(CLAIM_REQUESTS_COLLECTION, []);
    setCachedCollection(CLAIM_REQUESTS_COLLECTION, [claimRecord, ...cached]);

    if (!isQuotaExhausted()) {
      try {
        await setDoc(doc(db, CLAIM_REQUESTS_COLLECTION, claimId), {
          ...claimRecord,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp()
        });
      } catch (err) {
        if (isQuotaError(err)) {
          markQuotaExhausted();
        } else {
          console.error('[ghostNetworkService:submitClaimRequest] Error:', err);
          throw err;
        }
      }
    }

    // Mark the target truck or location as 'claim_pending'
    try {
      if (data.targetType === 'truck') {
        await truckService.updateTruck(data.targetId, {
          verificationStatus: 'claim_pending'
        });
      } else {
        await locationService.updateLocation(data.targetId, {
          verificationStatus: 'claim_pending'
        });
      }
    } catch (e) {
      console.warn('Non-critical warning updating target verificationStatus:', e);
    }

    return claimId;
  },

  async getClaimRequests(): Promise<GhostClaimRequest[]> {
    const cached = getCachedCollection<GhostClaimRequest>(CLAIM_REQUESTS_COLLECTION, []);
    if (isQuotaExhausted()) {
      return cached;
    }

    try {
      const snap = await getDocs(collection(db, CLAIM_REQUESTS_COLLECTION));
      const list = snap.docs.map(d => ({
        id: d.id,
        ...d.data()
      })) as GhostClaimRequest[];

      if (list.length > 0) {
        setCachedCollection(CLAIM_REQUESTS_COLLECTION, list);
        return list;
      }
      return cached;
    } catch (err) {
      if (isQuotaError(err)) {
        markQuotaExhausted();
      }
      return cached;
    }
  },

  /**
   * Super Admin approves a Ghost listing claim:
   * - Converts listing in-place (isGhost: false, verificationStatus: 'verified')
   * - Assigns ownerId / managerUserId to targetOwnerUid (overrideTargetUid || claimantUid || reviewerUid)
   * - Optionally transfers existing Ghost schedules/shifts to the new owner
   * - Updates user's role in 'owners' collection if targetOwnerUid is a registered user
   */
  async approveClaimRequest(
    claim: GhostClaimRequest,
    reviewerUid: string,
    reviewerEmail: string,
    reviewNotes?: string,
    options?: {
      overrideTargetUid?: string;
      transferSchedules?: boolean;
      verificationChecklist?: GhostClaimVerificationChecklist;
    }
  ): Promise<void> {
    const nowIso = new Date().toISOString();
    const resolvedOwnerUid =
      options?.overrideTargetUid?.trim() ||
      claim.assignedOwnerUid?.trim() ||
      (claim.claimantUid && claim.claimantUid !== 'guest_claimant' ? claim.claimantUid : reviewerUid);
    const shouldTransferSchedules = options?.transferSchedules !== undefined ? options.transferSchedules : true;

    if (claim.targetType === 'truck') {
      await truckService.updateTruck(claim.targetId, {
        isGhost: false,
        verificationStatus: 'verified',
        ownerId: resolvedOwnerUid,
        claimedAt: nowIso,
        claimedByUid: resolvedOwnerUid,
        claimedByEmail: claim.claimantEmail
      });

      // Transfer existing schedules for this truck to the newly verified owner
      if (shouldTransferSchedules) {
        try {
          const cachedScheds = getCachedCollection<Schedule>(SCHEDULE_CACHE_KEY, FALLBACK_SCHEDULES);
          const updatedScheds = cachedScheds.map(s =>
            s.truckId === claim.targetId ? { ...s, ownerId: resolvedOwnerUid } : s
          );
          setCachedCollection(SCHEDULE_CACHE_KEY, updatedScheds);

          if (!isQuotaExhausted()) {
            const q = query(
              collection(db, UNIFIED_BOOKING_COLLECTION),
              where('truckId', '==', claim.targetId)
            );
            const snap = await getDocs(q);
            for (const docSnap of snap.docs) {
              await updateDoc(doc(db, UNIFIED_BOOKING_COLLECTION, docSnap.id), {
                ownerId: resolvedOwnerUid,
                isGhostBooking: false,
                updatedAt: serverTimestamp()
              });
            }
          }
        } catch (schedErr) {
          console.warn('[ghostNetworkService:approveClaimRequest] Schedule transfer warning:', schedErr);
        }
      }

      // Upgrade claimant account role to truck_owner if not super_admin
      if (resolvedOwnerUid && resolvedOwnerUid !== 'guest_claimant' && !isQuotaExhausted()) {
        try {
          const ownerRef = doc(db, 'owners', resolvedOwnerUid);
          const ownerSnap = await getDoc(ownerRef);
          if (ownerSnap.exists()) {
            const currentRole = ownerSnap.data().role;
            if (currentRole !== 'super_admin') {
              await updateDoc(ownerRef, {
                role: 'truck_owner',
                updatedAt: serverTimestamp()
              });
            }
          }
        } catch (e) {
          console.warn('Could not auto-upgrade claimant user role:', e);
        }
      }
    } else {
      await locationService.updateLocation(claim.targetId, {
        isGhost: false,
        verificationStatus: 'verified',
        managerUserId: resolvedOwnerUid,
        primaryManagerUid: resolvedOwnerUid,
        managerEmail: claim.claimantEmail,
        claimedAt: nowIso,
        claimedByUid: resolvedOwnerUid,
        claimedByEmail: claim.claimantEmail
      });

      if (resolvedOwnerUid && resolvedOwnerUid !== 'guest_claimant' && !isQuotaExhausted()) {
        try {
          const ownerRef = doc(db, 'owners', resolvedOwnerUid);
          const ownerSnap = await getDoc(ownerRef);
          if (ownerSnap.exists()) {
            const data = ownerSnap.data();
            const currentAssigned = Array.isArray(data.assignedLocations) ? data.assignedLocations : [];
            const nextAssigned = Array.from(new Set([...currentAssigned, claim.targetId]));
            const nextRole = data.role === 'super_admin' ? 'super_admin' : 'location_admin';
            await updateDoc(ownerRef, {
              role: nextRole,
              assignedLocations: nextAssigned,
              updatedAt: serverTimestamp()
            });
          }
        } catch (e) {
          console.warn('Could not auto-upgrade claimant location admin role:', e);
        }
      }
    }

    const logEntry: GhostClaimAuditLogEntry = {
      timestamp: nowIso,
      adminEmail: reviewerEmail,
      action: 'APPROVED_AND_TRANSFERRED',
      note: `${reviewNotes?.trim() || 'Approved by Super Admin'} (Assigned UID: ${resolvedOwnerUid})`
    };

    // Update claim status in cache & Firestore
    const updatedClaim: GhostClaimRequest = {
      ...claim,
      status: 'approved',
      assignedOwnerUid: resolvedOwnerUid,
      transferSchedulesToOwner: shouldTransferSchedules,
      verificationChecklist: options?.verificationChecklist || claim.verificationChecklist || {
        emailVerified: true,
        proofUrlVerified: true,
        permitVerified: true,
        phoneVerified: true
      },
      reviewedByUid: reviewerUid,
      reviewedByEmail: reviewerEmail,
      reviewedAt: nowIso,
      reviewNotes: reviewNotes?.trim() || 'Approved by Super Admin',
      adminCommunicationLog: [...(claim.adminCommunicationLog || []), logEntry]
    };

    const cached = getCachedCollection<GhostClaimRequest>(CLAIM_REQUESTS_COLLECTION, []);
    setCachedCollection(
      CLAIM_REQUESTS_COLLECTION,
      cached.map(c => (c.id === claim.id ? updatedClaim : c))
    );

    if (!isQuotaExhausted()) {
      await setDoc(
        doc(db, CLAIM_REQUESTS_COLLECTION, claim.id),
        {
          ...updatedClaim,
          updatedAt: serverTimestamp()
        },
        { merge: true }
      );
    }
  },

  async rejectClaimRequest(
    claim: GhostClaimRequest,
    reviewerUid: string,
    reviewerEmail: string,
    reviewNotes?: string,
    verificationChecklist?: GhostClaimVerificationChecklist
  ): Promise<void> {
    const nowIso = new Date().toISOString();

    // Revert target listing back to 'unverified'
    if (claim.targetType === 'truck') {
      await truckService.updateTruck(claim.targetId, {
        verificationStatus: 'unverified'
      });
    } else {
      await locationService.updateLocation(claim.targetId, {
        verificationStatus: 'unverified'
      });
    }

    const logEntry: GhostClaimAuditLogEntry = {
      timestamp: nowIso,
      adminEmail: reviewerEmail,
      action: 'DECLINED',
      note: reviewNotes?.trim() || 'Claim declined by Super Admin'
    };

    const updatedClaim: GhostClaimRequest = {
      ...claim,
      status: 'rejected',
      verificationChecklist: verificationChecklist || claim.verificationChecklist,
      reviewedByUid: reviewerUid,
      reviewedByEmail: reviewerEmail,
      reviewedAt: nowIso,
      reviewNotes: reviewNotes?.trim() || 'Claim declined by Super Admin',
      adminCommunicationLog: [...(claim.adminCommunicationLog || []), logEntry]
    };

    const cached = getCachedCollection<GhostClaimRequest>(CLAIM_REQUESTS_COLLECTION, []);
    setCachedCollection(
      CLAIM_REQUESTS_COLLECTION,
      cached.map(c => (c.id === claim.id ? updatedClaim : c))
    );

    if (!isQuotaExhausted()) {
      await setDoc(
        doc(db, CLAIM_REQUESTS_COLLECTION, claim.id),
        {
          ...updatedClaim,
          updatedAt: serverTimestamp()
        },
        { merge: true }
      );
    }
  },

  /**
   * Request additional verification documentation / clarification from claimant
   */
  async requestMoreInfoOnClaim(
    claim: GhostClaimRequest,
    reviewerUid: string,
    reviewerEmail: string,
    reviewNotes: string,
    verificationChecklist?: GhostClaimVerificationChecklist
  ): Promise<void> {
    const nowIso = new Date().toISOString();
    const noteText =
      reviewNotes.trim() ||
      'Additional verification proof requested (e.g. Health Permit #, Business License, or official domain email).';

    const logEntry: GhostClaimAuditLogEntry = {
      timestamp: nowIso,
      adminEmail: reviewerEmail,
      action: 'REQUESTED_MORE_INFO',
      note: noteText
    };

    const updatedClaim: GhostClaimRequest = {
      ...claim,
      status: 'needs_info',
      verificationChecklist: verificationChecklist || claim.verificationChecklist,
      reviewedByUid: reviewerUid,
      reviewedByEmail: reviewerEmail,
      reviewedAt: nowIso,
      reviewNotes: noteText,
      adminCommunicationLog: [...(claim.adminCommunicationLog || []), logEntry]
    };

    const cached = getCachedCollection<GhostClaimRequest>(CLAIM_REQUESTS_COLLECTION, []);
    setCachedCollection(
      CLAIM_REQUESTS_COLLECTION,
      cached.map(c => (c.id === claim.id ? updatedClaim : c))
    );

    if (!isQuotaExhausted()) {
      await setDoc(
        doc(db, CLAIM_REQUESTS_COLLECTION, claim.id),
        {
          ...updatedClaim,
          updatedAt: serverTimestamp()
        },
        { merge: true }
      );
    }
  },

  /**
   * Revoke a previously approved ownership claim and revert listing back to an Unclaimed Ghost Profile
   */
  async revokeClaimRequest(
    claim: GhostClaimRequest,
    reviewerUid: string,
    reviewerEmail: string,
    reviewNotes?: string
  ): Promise<void> {
    const nowIso = new Date().toISOString();
    const noteText = reviewNotes?.trim() || 'Ownership revoked by Super Admin; listing reverted to Ghost Network.';

    if (claim.targetType === 'truck') {
      await truckService.updateTruck(claim.targetId, {
        isGhost: true,
        verificationStatus: 'unverified',
        ownerId: 'GHOST_UNCLAIMED'
      });
    } else {
      await locationService.updateLocation(claim.targetId, {
        isGhost: true,
        verificationStatus: 'unverified',
        managerUserId: 'GHOST_UNCLAIMED',
        primaryManagerUid: 'GHOST_UNCLAIMED'
      });
    }

    const logEntry: GhostClaimAuditLogEntry = {
      timestamp: nowIso,
      adminEmail: reviewerEmail,
      action: 'OWNERSHIP_REVOKED',
      note: noteText
    };

    const updatedClaim: GhostClaimRequest = {
      ...claim,
      status: 'revoked',
      reviewedByUid: reviewerUid,
      reviewedByEmail: reviewerEmail,
      reviewedAt: nowIso,
      reviewNotes: noteText,
      adminCommunicationLog: [...(claim.adminCommunicationLog || []), logEntry]
    };

    const cached = getCachedCollection<GhostClaimRequest>(CLAIM_REQUESTS_COLLECTION, []);
    setCachedCollection(
      CLAIM_REQUESTS_COLLECTION,
      cached.map(c => (c.id === claim.id ? updatedClaim : c))
    );

    if (!isQuotaExhausted()) {
      await setDoc(
        doc(db, CLAIM_REQUESTS_COLLECTION, claim.id),
        {
          ...updatedClaim,
          updatedAt: serverTimestamp()
        },
        { merge: true }
      );
    }
  },

  /**
   * Update verification checklist, priority, or assignedOwnerUid on a claim
   */
  async updateClaimMetadata(
    claimId: string,
    updates: Partial<
      Pick<
        GhostClaimRequest,
        | 'verificationChecklist'
        | 'priority'
        | 'assignedOwnerUid'
        | 'transferSchedulesToOwner'
        | 'permitNumber'
        | 'instagramOrSocial'
        | 'reviewNotes'
        | 'adminCommunicationLog'
      >
    >
  ): Promise<void> {
    const cached = getCachedCollection<GhostClaimRequest>(CLAIM_REQUESTS_COLLECTION, []);
    const nextList = cached.map(c => (c.id === claimId ? { ...c, ...updates } : c));
    setCachedCollection(CLAIM_REQUESTS_COLLECTION, nextList);

    if (!isQuotaExhausted()) {
      const sanitizedUpdates = Object.fromEntries(
        Object.entries(updates as Record<string, any>).filter(([, v]) => v !== undefined)
      );
      await setDoc(
        doc(db, CLAIM_REQUESTS_COLLECTION, claimId),
        {
          ...sanitizedUpdates,
          updatedAt: serverTimestamp()
        },
        { merge: true }
      );
    }
  },

  /**
   * Permanently delete a spam or obsolete claim record
   */
  async deleteClaimRequest(claimId: string): Promise<void> {
    const cached = getCachedCollection<GhostClaimRequest>(CLAIM_REQUESTS_COLLECTION, []);
    setCachedCollection(
      CLAIM_REQUESTS_COLLECTION,
      cached.filter(c => c.id !== claimId)
    );

    if (!isQuotaExhausted()) {
      await deleteDoc(doc(db, CLAIM_REQUESTS_COLLECTION, claimId));
    }
  }
};
