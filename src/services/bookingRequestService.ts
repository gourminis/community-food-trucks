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
  Unsubscribe,
  Timestamp
} from 'firebase/firestore';
import { db } from '../firebase';
import { BookingRequest, BookingRequestStatus, CreateBookingRequestDTO, CreateRfpBookingRequestDTO } from '../types';
import {
  isQuotaError,
  markQuotaExhausted,
  isQuotaExhausted,
  getCachedCollection,
  setCachedCollection
} from './quotaFallbackService';
import { isDateInPast, isCateringOrRfpScheduleRecord } from './scheduleService';
import { bookableSpotService } from './bookableSpotService';
import { emailNotificationService } from './emailNotificationService';
import { siteActivityService } from './siteActivityService';

const BOOKING_REQUESTS_COLLECTION = 'booking_requests';

export interface BookingRequestFilter {
  truckId?: string;
  locationId?: string;
  status?: BookingRequestStatus | 'all';
  targetDate?: string;
}

export const bookingRequestService = {
  /**
   * Event-driven submission: Food truck requests a spot.
   * Creates a single document in 'booking_requests' with default status 'pending' and parkingLocationNumber: null.
   */
  async createBookingRequest(dto: CreateBookingRequestDTO): Promise<BookingRequest> {
    if (!dto.truckId || !dto.locationId || !dto.targetDate || !dto.targetTimeSlot) {
      throw new Error('Missing required fields for booking request (truckId, locationId, targetDate, targetTimeSlot).');
    }

    if (isDateInPast(dto.targetDate)) {
      throw new Error(`Cannot create booking request for past date (${dto.targetDate}). Please choose today or a future date.`);
    }

    const explicitAdminOverride = Boolean((dto as any).superAdminOverrideConfirmed);

    // Availability Check: Ensure active shift schedule(s) exist for this location/date/spot
    if (dto.parkingLocationNumber !== null && dto.parkingLocationNumber !== undefined) {
      await bookableSpotService.ensureBookableSpot(
        dto.locationId,
        dto.targetDate,
        dto.parkingLocationNumber,
        '11:00',
        '14:30',
        explicitAdminOverride
      );
    } else {
      const hasShifts = await bookableSpotService.hasActiveShiftsForDate(dto.locationId, dto.targetDate, explicitAdminOverride);
      if (!hasShifts && !explicitAdminOverride) {
        const isGhost = await bookableSpotService.isGhostLocation(dto.locationId);
        if (isGhost) {
          throw new Error(`GHOST_LOCATION_RESTRICTED: Only Super Admins are allowed to book food trucks at unclaimed Ghost Locations.`);
        }
        throw new Error(`SHIFT_NOT_CREATED: Spots at this location on ${dto.targetDate} are locked until a shift is created in the Shift & Pricing Coordinator.`);
      }
    }

    // Auto-generate ID if not provided
    const requestId = crypto.randomUUID ? crypto.randomUUID() : `req_${Date.now()}_${Math.random().toString(36).substring(2, 9)}`;

    const newRequest: BookingRequest = {
      id: requestId,
      truckId: dto.truckId,
      truckName: dto.truckName || 'Food Truck',
      locationId: dto.locationId,
      targetDate: dto.targetDate,
      targetTimeSlot: dto.targetTimeSlot,
      status: dto.status || 'pending',
      parkingLocationNumber: dto.parkingLocationNumber !== undefined ? dto.parkingLocationNumber : null,
      ownerId: dto.ownerId || '',
      notes: dto.notes || '',
      createdAt: Timestamp.now(),
      updatedAt: Timestamp.now()
    };

    // 1. Update local cache
    const cached = getCachedCollection<BookingRequest>(BOOKING_REQUESTS_COLLECTION, []);
    setCachedCollection(BOOKING_REQUESTS_COLLECTION, [newRequest, ...cached]);

    // 2. Persist to Firestore
    if (!isQuotaExhausted()) {
      try {
        const docRef = doc(db, BOOKING_REQUESTS_COLLECTION, requestId);
        await setDoc(docRef, {
          ...newRequest,
          locationId: dto.locationId,
          truckId: dto.truckId,
          status: 'pending',
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp()
        });
        siteActivityService.logActivityEvent({
          type: 'truck_added',
          title: `Spot Booking Request: ${dto.truckName || 'Food Truck'}`,
          description: `${dto.truckName || 'Food Truck'} requested a shift on ${dto.targetDate} (${dto.targetTimeSlot}).`,
          actorUid: dto.ownerId || undefined,
          targetId: requestId,
          targetModule: 'locations'
        }).catch(() => {});
      } catch (err) {
        if (isQuotaError(err)) {
          markQuotaExhausted();
          console.warn('[bookingRequestService:createBookingRequest] Cloud quota reached. Saved to local cache.');
        } else {
          console.error('[bookingRequestService:createBookingRequest] Error writing to cloud:', err);
          throw err;
        }
      }
    }

    // 3. Dispatch automated Brevo Email Alert to Property Manager
    try {
      (async () => {
        let recipientEmail = 'support@bellevuefoodtrucks.com';
        let locationName = 'Commercial Property Hub';
        if (dto.locationId) {
          const locSnap = await getDoc(doc(db, 'locations', dto.locationId)).catch(() => null);
          if (locSnap && locSnap.exists()) {
            const locData = locSnap.data();
            recipientEmail = locData.contactEmail || locData.managerEmail || recipientEmail;
            locationName = locData.name || locationName;
          }
        }
        await emailNotificationService.dispatchLocationManagerSpotBookingAlert({
          recipientEmail,
          locationName,
          truckName: dto.truckName || 'Food Truck Operator',
          targetDate: dto.targetDate,
          targetTimeSlot: dto.targetTimeSlot,
          organizerName: dto.notes ? `Note: ${dto.notes}` : undefined,
          bookingRequestId: requestId
        }).catch(err => console.debug('Email alert notification notice:', err));
      })().catch(() => {});
    } catch (e) {
      console.debug('Email notification dispatch notice:', e);
    }

    return newRequest;
  },

  /**
   * Queue-Based RFP Submission:
   * Packages the entire 5-step layered questionnaire object and writes it as a single 'pending'
   * document inside the 'booking_requests' Firestore collection with parkingLocationNumber: null.
   * Past dates are strictly blocked.
   */
  async createRfpBookingRequest(dto: CreateRfpBookingRequestDTO): Promise<BookingRequest> {
    if (!dto.targetDate || !dto.organizerName || !dto.organizerEmail || !dto.eventAddress) {
      throw new Error('Missing required fields for catering RFP (event date, organizer name, email, event address).');
    }

    if (isDateInPast(dto.targetDate)) {
      throw new Error(`Cannot create booking request for past date (${dto.targetDate}). Please choose today or a future date.`);
    }

    const requestId = crypto.randomUUID ? crypto.randomUUID() : `rfp_${Date.now()}_${Math.random().toString(36).substring(2, 9)}`;
    const accessToken = dto.clientAccessToken || `tk_${Date.now()}_${Math.random().toString(36).substring(2, 10)}`;

    const targetTimeSlot = `${dto.serviceStartTime || '11:30'}-${dto.serviceEndTime || '14:00'}`;

    const newRequest: BookingRequest = {
      id: requestId,
      truckId: 'multi_truck_network',
      truckName: 'Bellevue Food Truck Bidding Network',
      locationId: 'client_specified_venue',
      targetDate: dto.targetDate,
      targetTimeSlot,
      status: 'pending',
      parkingLocationNumber: null,
      notes: dto.specialRequests || `RFP: ${dto.eventType} (${dto.eventDesignation}) for ${dto.headcount} guests.`,
      createdAt: Timestamp.now(),
      updatedAt: Timestamp.now(),
      // Layered questionnaire data binding
      requestType: 'rfp_catering_inquiry',
      eventDesignation: dto.eventDesignation,
      eventType: dto.eventType,
      serviceStartTime: dto.serviceStartTime,
      serviceEndTime: dto.serviceEndTime,
      additionalTimeSlots: dto.additionalTimeSlots || [],
      eventAddress: dto.eventAddress,
      venueStreet: dto.venueStreet,
      venueSuite: dto.venueSuite,
      venueCity: dto.venueCity,
      venueState: dto.venueState,
      venueZip: dto.venueZip,
      headcount: dto.headcount,
      budgetType: dto.budgetType,
      budgetAmount: dto.budgetAmount,
      calculatedTotalBudget: dto.calculatedTotalBudget,
      calculatedPerPersonRate: dto.calculatedPerPersonRate,
      dietaryPreferences: dto.dietaryPreferences || [],
      parkingDetails: dto.parkingDetails || '',
      loadInInstructions: dto.loadInInstructions || '',
      speedOfService: dto.speedOfService || 'standard',
      acceleratedThroughput: Boolean(dto.acceleratedThroughput),
      specialRequests: dto.specialRequests || '',
      customEventDescription: dto.customEventDescription || '',
      organizerName: dto.organizerName,
      organizerEmail: dto.organizerEmail,
      organizerPhone: dto.organizerPhone,
      organizationName: dto.organizationName || '',
      clientAccessToken: accessToken,
      utmAttribution: dto.utmAttribution || {}
    };

    // 1. Update local cache
    const cached = getCachedCollection<BookingRequest>(BOOKING_REQUESTS_COLLECTION, []);
    setCachedCollection(BOOKING_REQUESTS_COLLECTION, [newRequest, ...cached]);

    // 2. Persist to Firestore booking_requests collection
    if (!isQuotaExhausted()) {
      try {
        const docRef = doc(db, BOOKING_REQUESTS_COLLECTION, requestId);
        await setDoc(docRef, {
          ...newRequest,
          status: 'pending',
          parkingLocationNumber: null,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp()
        });
        siteActivityService.logActivityEvent({
          type: 'catering_inquiry',
          title: `New Catering RFP: ${dto.organizationName || dto.organizerName}`,
          description: `Catering request for ${dto.headcount} guests on ${dto.targetDate} at ${dto.eventAddress}.`,
          actorEmail: dto.organizerEmail,
          targetId: requestId,
          targetModule: 'catering'
        }).catch(() => {});
      } catch (err) {
        if (isQuotaError(err)) {
          markQuotaExhausted();
          console.warn('[bookingRequestService:createRfpBookingRequest] Cloud quota reached. Saved to local cache.');
        } else {
          console.error('[bookingRequestService:createRfpBookingRequest] Error writing to cloud:', err);
          throw err;
        }
      }
    }

    return newRequest;
  },

  /**
   * Fetch a single booking request by ID
   */
  async getBookingRequest(id: string): Promise<BookingRequest | null> {
    if (isQuotaExhausted()) {
      const cached = getCachedCollection<BookingRequest>(BOOKING_REQUESTS_COLLECTION, []);
      return cached.find(r => r.id === id) || null;
    }

    try {
      const docRef = doc(db, BOOKING_REQUESTS_COLLECTION, id);
      const snap = await getDoc(docRef);
      if (!snap.exists()) return null;
      return {
        id: snap.id,
        ...snap.data()
      } as BookingRequest;
    } catch (err) {
      if (isQuotaError(err)) {
        markQuotaExhausted();
      }
      const cached = getCachedCollection<BookingRequest>(BOOKING_REQUESTS_COLLECTION, []);
      return cached.find(r => r.id === id) || null;
    }
  },

  /**
   * Fetch all booking requests for a specific truck
   */
  async getBookingRequestsByTruck(truckId: string, status?: BookingRequestStatus | 'all'): Promise<BookingRequest[]> {
    if (isQuotaExhausted()) {
      const cached = getCachedCollection<BookingRequest>(BOOKING_REQUESTS_COLLECTION, []);
      return cached.filter(r => r.truckId === truckId && (!status || status === 'all' || r.status === status));
    }

    try {
      const reqRef = collection(db, BOOKING_REQUESTS_COLLECTION);
      const constraints: any[] = [where('truckId', '==', truckId)];
      if (status && status !== 'all') {
        constraints.push(where('status', '==', status));
      }
      constraints.push(orderBy('targetDate', 'desc'));

      const q = query(reqRef, ...constraints);
      const snap = await getDocs(q);
      const items = snap.docs
        .filter(d => !isCateringOrRfpScheduleRecord(d.id, d.data()))
        .map(d => ({ id: d.id, ...d.data() } as BookingRequest));

      if (items.length > 0) {
        const cached = getCachedCollection<BookingRequest>(BOOKING_REQUESTS_COLLECTION, [])
          .filter(c => !isCateringOrRfpScheduleRecord(c.id, c));
        const map = new Map<string, BookingRequest>();
        cached.forEach(c => map.set(c.id, c));
        items.forEach(i => map.set(i.id, i));
        setCachedCollection(BOOKING_REQUESTS_COLLECTION, Array.from(map.values()));
      }
      return items;
    } catch (err) {
      if (isQuotaError(err)) {
        markQuotaExhausted();
      }
      const cached = getCachedCollection<BookingRequest>(BOOKING_REQUESTS_COLLECTION, []);
      return cached.filter(r => !isCateringOrRfpScheduleRecord(r.id, r) && r.truckId === truckId && (!status || status === 'all' || r.status === status));
    }
  },

  /**
   * Fetch all booking requests for a specific location
   */
  async getBookingRequestsByLocation(locationId: string, status?: BookingRequestStatus | 'all', targetDate?: string): Promise<BookingRequest[]> {
    if (isQuotaExhausted()) {
      const cached = getCachedCollection<BookingRequest>(BOOKING_REQUESTS_COLLECTION, []);
      return cached.filter(r => 
        !isCateringOrRfpScheduleRecord(r.id, r) &&
        r.locationId === locationId &&
        (!status || status === 'all' || r.status === status) &&
        (!targetDate || r.targetDate === targetDate)
      );
    }

    try {
      const reqRef = collection(db, BOOKING_REQUESTS_COLLECTION);
      const constraints: any[] = [where('locationId', '==', locationId)];
      if (status && status !== 'all') {
        constraints.push(where('status', '==', status));
      }
      if (targetDate) {
        constraints.push(where('targetDate', '==', targetDate));
      }
      constraints.push(orderBy('targetDate', 'asc'));

      const q = query(reqRef, ...constraints);
      const snap = await getDocs(q);
      const items = snap.docs
        .map(d => ({ id: d.id, ...d.data() } as BookingRequest))
        .filter(r => !isCateringOrRfpScheduleRecord(r.id, r));

      return items;
    } catch (err) {
      if (isQuotaError(err)) {
        markQuotaExhausted();
      }
      const cached = getCachedCollection<BookingRequest>(BOOKING_REQUESTS_COLLECTION, []);
      return cached.filter(r => 
        !isCateringOrRfpScheduleRecord(r.id, r) &&
        r.locationId === locationId &&
        (!status || status === 'all' || r.status === status) &&
        (!targetDate || r.targetDate === targetDate)
      );
    }
  },

  /**
   * Fetch all booking requests with optional filtering
   */
  async getAllBookingRequests(filter?: BookingRequestFilter): Promise<BookingRequest[]> {
    if (isQuotaExhausted()) {
      let cached = getCachedCollection<BookingRequest>(BOOKING_REQUESTS_COLLECTION, [])
        .filter(r => !isCateringOrRfpScheduleRecord(r.id, r));
      if (filter?.truckId) cached = cached.filter(r => r.truckId === filter.truckId);
      if (filter?.locationId) cached = cached.filter(r => r.locationId === filter.locationId);
      if (filter?.status && filter.status !== 'all') cached = cached.filter(r => r.status === filter.status);
      if (filter?.targetDate) cached = cached.filter(r => r.targetDate === filter.targetDate);
      return cached;
    }

    try {
      const reqRef = collection(db, BOOKING_REQUESTS_COLLECTION);
      const constraints: any[] = [];
      if (filter?.truckId) constraints.push(where('truckId', '==', filter.truckId));
      if (filter?.locationId) constraints.push(where('locationId', '==', filter.locationId));
      if (filter?.status && filter.status !== 'all') constraints.push(where('status', '==', filter.status));
      if (filter?.targetDate) constraints.push(where('targetDate', '==', filter.targetDate));
      
      const q = constraints.length > 0 ? query(reqRef, ...constraints) : query(reqRef, orderBy('createdAt', 'desc'));
      const snap = await getDocs(q);
      const items = snap.docs
        .map(d => ({ id: d.id, ...d.data() } as BookingRequest))
        .filter(r => !isCateringOrRfpScheduleRecord(r.id, r));

      setCachedCollection(BOOKING_REQUESTS_COLLECTION, items);
      return items;
    } catch (err) {
      if (isQuotaError(err)) {
        markQuotaExhausted();
      }
      const cached = getCachedCollection<BookingRequest>(BOOKING_REQUESTS_COLLECTION, []);
      return cached.filter(r => !isCateringOrRfpScheduleRecord(r.id, r));
    }
  },

  /**
   * Location Manager updates request status (e.g. approve with assigned spot, or reject)
   */
  async updateBookingRequestStatus(
    id: string,
    status: BookingRequestStatus,
    parkingLocationNumber?: number | null,
    rejectionReason?: string,
    reviewerUid?: string
  ): Promise<void> {
    const updateData: Record<string, any> = {
      status,
      updatedAt: serverTimestamp()
    };

    if (parkingLocationNumber !== undefined) {
      updateData.parkingLocationNumber = parkingLocationNumber;
    }
    if (rejectionReason !== undefined) {
      updateData.rejectionReason = rejectionReason;
    }
    if (reviewerUid) {
      updateData.reviewedBy = reviewerUid;
      updateData.reviewedAt = serverTimestamp();
    }

    // 1. Update cache
    const cached = getCachedCollection<BookingRequest>(BOOKING_REQUESTS_COLLECTION, []);
    const idx = cached.findIndex(r => r.id === id);
    let targetBooking = idx >= 0 ? cached[idx] : null;
    if (idx >= 0) {
      targetBooking = { ...cached[idx], ...updateData, updatedAt: Timestamp.now() };
      cached[idx] = targetBooking;
      setCachedCollection(BOOKING_REQUESTS_COLLECTION, cached);
    }

    // 2. Persist to Firestore
    if (!isQuotaExhausted()) {
      try {
        const docRef = doc(db, BOOKING_REQUESTS_COLLECTION, id);
        await updateDoc(docRef, updateData);

        // 3. Keep 'schedules' collection in sync
        const scheduleRef = doc(db, 'schedules', id);
        if (status === 'approved') {
          // If we don't have targetBooking loaded from cache, fetch it
          if (!targetBooking) {
            const snap = await getDoc(docRef);
            if (snap.exists()) {
              targetBooking = { id: snap.id, ...snap.data() } as BookingRequest;
            }
          }

          if (targetBooking) {
            const targetDate = targetBooking.targetDate || '';
            let startTime = '11:00';
            let endTime = '14:30';
            const slot = targetBooking.targetTimeSlot || '';
            if (slot.includes('-')) {
              const parts = slot.split('-');
              startTime = parts[0].trim();
              endTime = parts[1].trim();
            } else if (slot.toLowerCase() === 'dinner') {
              startTime = '17:00';
              endTime = '21:00';
            }

            await setDoc(scheduleRef, {
              id: targetBooking.id,
              truckId: targetBooking.truckId || '',
              locationId: targetBooking.locationId || '',
              date: targetDate,
              startTime,
              endTime,
              spotNumber: Number(parkingLocationNumber || targetBooking.parkingLocationNumber) || 1,
              status: 'confirmed',
              complianceVerified: true,
              eventName: targetBooking.truckName || '',
              notes: targetBooking.notes || '',
              createdAt: serverTimestamp(),
              updatedAt: serverTimestamp()
            }, { merge: true });
          }
        } else if (status === 'rejected' || status === 'cancelled') {
          await updateDoc(scheduleRef, {
            status: status === 'rejected' ? 'rejected' : 'cancelled',
            updatedAt: serverTimestamp()
          }).catch(() => {});
        }
      } catch (err) {
        if (isQuotaError(err)) {
          markQuotaExhausted();
        } else {
          console.error('[bookingRequestService:updateBookingRequestStatus] Error:', err);
          throw err;
        }
      }
    }
  },

  /**
   * Helper: Approve a booking request and assign a parking spot number
   */
  async approveBookingRequest(id: string, parkingLocationNumber: number, reviewerUid?: string): Promise<void> {
    await this.updateBookingRequestStatus(id, 'approved', parkingLocationNumber, undefined, reviewerUid);
  },

  /**
   * Helper: Reject a booking request with a reason
   */
  async rejectBookingRequest(id: string, rejectionReason?: string, reviewerUid?: string): Promise<void> {
    await this.updateBookingRequestStatus(id, 'rejected', null, rejectionReason, reviewerUid);
  },

  /**
   * Helper: Cancel a booking request by the requesting food truck
   */
  async cancelBookingRequest(id: string): Promise<void> {
    await this.updateBookingRequestStatus(id, 'cancelled');
  },

  /**
   * Delete a booking request document
   */
  async deleteBookingRequest(id: string): Promise<void> {
    const cached = getCachedCollection<BookingRequest>(BOOKING_REQUESTS_COLLECTION, []);
    setCachedCollection(BOOKING_REQUESTS_COLLECTION, cached.filter(r => r.id !== id));

    if (!isQuotaExhausted()) {
      try {
        const docRef = doc(db, BOOKING_REQUESTS_COLLECTION, id);
        await deleteDoc(docRef);
        // Also cleanup matching schedule
        const schedRef = doc(db, 'schedules', id);
        await deleteDoc(schedRef).catch(() => {});
      } catch (err) {
        if (isQuotaError(err)) {
          markQuotaExhausted();
        } else {
          console.error('[bookingRequestService:deleteBookingRequest] Error:', err);
          throw err;
        }
      }
    }
  },

  /**
   * Drag-and-Drop Rescheduler:
   * Moves a booking request to a new target date and/or stall number, keeping 'schedules' in sync.
   */
  async rescheduleBookingRequest(
    id: string,
    newTargetDate: string,
    newParkingLocationNumber?: number | null,
    newTargetTimeSlot?: string
  ): Promise<void> {
    if (isDateInPast(newTargetDate)) {
      throw new Error(`Cannot reschedule booking to a past date (${newTargetDate}).`);
    }

    const updatePayload: Record<string, any> = {
      targetDate: newTargetDate,
      updatedAt: serverTimestamp()
    };

    if (newParkingLocationNumber !== undefined && newParkingLocationNumber !== null) {
      updatePayload.parkingLocationNumber = Number(newParkingLocationNumber);
    }
    if (newTargetTimeSlot) {
      updatePayload.targetTimeSlot = newTargetTimeSlot;
    }

    // 1. Update cache
    const cached = getCachedCollection<BookingRequest>(BOOKING_REQUESTS_COLLECTION, []);
    const idx = cached.findIndex(r => r.id === id);
    let targetBooking = idx >= 0 ? cached[idx] : null;
    if (idx >= 0) {
      targetBooking = { ...cached[idx], ...updatePayload, updatedAt: Timestamp.now() };
      cached[idx] = targetBooking;
      setCachedCollection(BOOKING_REQUESTS_COLLECTION, cached);
    }

    // 2. Persist to Firestore
    if (!isQuotaExhausted()) {
      try {
        const docRef = doc(db, BOOKING_REQUESTS_COLLECTION, id);
        await updateDoc(docRef, updatePayload);

        // 3. Keep 'schedules' in sync
        const schedRef = doc(db, 'schedules', id);
        const schedSnap = await getDoc(schedRef).catch(() => null);
        if (schedSnap && schedSnap.exists()) {
          const schedData = schedSnap.data();
          let startTime = schedData.startTime || '11:00';
          let endTime = schedData.endTime || '14:30';
          if (newTargetTimeSlot && newTargetTimeSlot.includes('-')) {
            const parts = newTargetTimeSlot.split('-');
            startTime = parts[0].trim();
            endTime = parts[1].trim();
          }

          await updateDoc(schedRef, {
            date: newTargetDate,
            startTime,
            endTime,
            spotNumber: Number(newParkingLocationNumber ?? schedData.spotNumber ?? 1),
            updatedAt: serverTimestamp()
          });
        }
      } catch (err) {
        if (isQuotaError(err)) {
          markQuotaExhausted();
        } else {
          console.error('[bookingRequestService:rescheduleBookingRequest] Error:', err);
          throw err;
        }
      }
    }

    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('bellevue_schedules_synced', { detail: { id, newTargetDate } }));
    }
  },

  /**
   * Real-time listener for incoming booking requests
   */
  subscribeToBookingRequests(
    callback: (requests: BookingRequest[]) => void,
    filter?: BookingRequestFilter
  ): Unsubscribe {
    const reqRef = collection(db, BOOKING_REQUESTS_COLLECTION);
    const constraints: any[] = [];
    if (filter?.locationId) constraints.push(where('locationId', '==', filter.locationId));
    if (filter?.truckId) constraints.push(where('truckId', '==', filter.truckId));
    if (filter?.status && filter.status !== 'all') constraints.push(where('status', '==', filter.status));
    if (filter?.targetDate) constraints.push(where('targetDate', '==', filter.targetDate));

    const q = constraints.length > 0 ? query(reqRef, ...constraints) : query(reqRef, orderBy('createdAt', 'desc'));

    return onSnapshot(
      q,
      (snapshot) => {
        const items = snapshot.docs
          .map(docSnap => ({
            id: docSnap.id,
            ...docSnap.data()
          } as BookingRequest))
          .filter(r => !isCateringOrRfpScheduleRecord(r.id, r));
        callback(items);
      },
      (err) => {
        console.warn('[bookingRequestService:subscribeToBookingRequests] Snapshot listener fallback:', err);
        const cached = getCachedCollection<BookingRequest>(BOOKING_REQUESTS_COLLECTION, []);
        callback(cached.filter(r => !isCateringOrRfpScheduleRecord(r.id, r)));
      }
    );
  }
};
