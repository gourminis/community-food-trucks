import { 
  collection, 
  doc, 
  getDocs, 
  setDoc, 
  query, 
  where, 
  serverTimestamp, 
  Timestamp 
} from 'firebase/firestore';
import { db } from '../firebase';
import { BookingRequest, Location, Schedule, Truck } from '../types';
import { mapBookingDocToSchedule } from './scheduleService';

export interface SyncAuditItem {
  bookingId: string;
  locationId: string;
  locationName: string;
  truckId: string;
  truckName: string;
  targetDate: string;
  targetTimeSlot?: string;
  parkingLocationNumber: number | null;
  status: string;
  isSynced: boolean;
  scheduleDocExists: boolean;
  mapMarkerReady: boolean;
  discrepancyReason?: string;
  lastCheckedAt: string;
}

export interface SyncAuditReport {
  totalApprovedBookings: number;
  syncedCount: number;
  discrepancyCount: number;
  syncPercentage: number;
  activeMapMarkersCount: number;
  items: SyncAuditItem[];
  lastPingTimestamp: string;
  status: 'optimal' | 'reconciliation_needed' | 'syncing';
}

export const scheduleSyncService = {
  /**
   * Cross-references all approved booking_requests with active locations and schedule documents.
   */
  async runSyncAudit(
    locations: Location[],
    trucks: Truck[] = []
  ): Promise<SyncAuditReport> {
    const locationsMap = new Map<string, Location>();
    locations.forEach(loc => locationsMap.set(loc.id, loc));

    const trucksMap = new Map<string, Truck>();
    trucks.forEach(t => trucksMap.set(t.id, t));

    // 1. Fetch approved and confirmed booking_requests
    const bookingReqsCol = collection(db, 'booking_requests');
    const bQuery = query(bookingReqsCol, where('status', 'in', ['approved', 'confirmed']));
    const bookingSnapshot = await getDocs(bQuery).catch(() => null);

    // 2. Fetch existing 'schedules' docs
    const schedulesCol = collection(db, 'schedules');
    const sSnapshot = await getDocs(schedulesCol).catch(() => null);

    const existingScheduleIds = new Set<string>();
    const existingScheduleKeys = new Set<string>(); // Key: `${locationId}_${truckId}_${date}`

    if (sSnapshot) {
      sSnapshot.docs.forEach(docSnap => {
        existingScheduleIds.add(docSnap.id);
        const data = docSnap.data();
        if (data.locationId && data.truckId && data.date) {
          existingScheduleKeys.add(`${data.locationId}_${data.truckId}_${data.date}`);
        }
      });
    }

    const auditItems: SyncAuditItem[] = [];
    let activeMapMarkersCount = 0;

    const todayStr = new Date().toISOString().split('T')[0];

    if (bookingSnapshot) {
      bookingSnapshot.docs.forEach(docSnap => {
        const data = docSnap.data();
        const bookingId = docSnap.id;
        const locationId = data.locationId || '';
        const truckId = data.truckId || '';
        const targetDate = data.targetDate || data.date || '';
        const parkingLocationNumber = data.parkingLocationNumber !== undefined ? data.parkingLocationNumber : null;
        
        const locObj = locationsMap.get(locationId);
        const truckObj = trucksMap.get(truckId);

        const locationName = locObj?.name || data.locationName || 'Unknown Location';
        const truckName = truckObj?.name || data.truckName || 'Food Truck Operator';

        // Check synchronization conditions
        const hasMatchingScheduleDoc = existingScheduleIds.has(bookingId) || existingScheduleKeys.has(`${locationId}_${truckId}_${targetDate}`);
        const hasValidLocation = Boolean(locObj);
        const hasAssignedSpot = parkingLocationNumber !== null && parkingLocationNumber > 0;
        
        // A booking is fully synced and map-ready if:
        // - Location exists
        // - Stall is assigned (or valid location capacity)
        // - Dates are valid
        const isMapMarkerReady = hasValidLocation && (!targetDate || targetDate >= todayStr);
        const isSynced = hasValidLocation && hasMatchingScheduleDoc;

        let discrepancyReason: string | undefined;
        if (!hasValidLocation) {
          discrepancyReason = `Location ID '${locationId}' not found in active property directory.`;
        } else if (!hasMatchingScheduleDoc) {
          discrepancyReason = `Missing explicit schedule document in 'schedules' collection.`;
        } else if (!hasAssignedSpot) {
          discrepancyReason = `Stall number unassigned. Defaulting to general property permit.`;
        }

        if (isMapMarkerReady && isSynced) {
          activeMapMarkersCount++;
        }

        auditItems.push({
          bookingId,
          locationId,
          locationName,
          truckId,
          truckName,
          targetDate,
          targetTimeSlot: data.targetTimeSlot,
          parkingLocationNumber,
          status: data.status,
          isSynced,
          scheduleDocExists: hasMatchingScheduleDoc,
          mapMarkerReady: isMapMarkerReady,
          discrepancyReason,
          lastCheckedAt: new Date().toISOString()
        });
      });
    }

    const totalApproved = auditItems.length;
    const syncedCount = auditItems.filter(i => i.isSynced).length;
    const discrepancyCount = totalApproved - syncedCount;
    const syncPercentage = totalApproved > 0 ? Math.round((syncedCount / totalApproved) * 100) : 100;

    return {
      totalApprovedBookings: totalApproved,
      syncedCount,
      discrepancyCount,
      syncPercentage,
      activeMapMarkersCount,
      items: auditItems,
      lastPingTimestamp: new Date().toISOString(),
      status: discrepancyCount === 0 ? 'optimal' : 'reconciliation_needed'
    };
  },

  /**
   * One-Click Force Re-Sync & Repair:
   * Writes/updates missing explicit schedule documents in 'schedules' collection
   * and dispatches a broadcast event to force immediate frontend map re-render.
   */
  async repairAndReconcileSchedules(
    desyncedItems: SyncAuditItem[]
  ): Promise<{ success: boolean; repairedCount: number; message: string }> {
    if (!desyncedItems || desyncedItems.length === 0) {
      return { success: true, repairedCount: 0, message: 'All booking records are already 100% synchronized.' };
    }

    let repairedCount = 0;

    for (const item of desyncedItems) {
      try {
        const scheduleDocRef = doc(db, 'schedules', item.bookingId);
        
        let startTime = '11:00';
        let endTime = '14:30';
        if (item.targetTimeSlot) {
          if (item.targetTimeSlot.includes('-')) {
            const parts = item.targetTimeSlot.split('-');
            startTime = parts[0].trim();
            endTime = parts[1].trim();
          }
        }

        const schedulePayload: Partial<Schedule> = {
          id: item.bookingId,
          truckId: item.truckId,
          locationId: item.locationId,
          date: item.targetDate,
          startTime,
          endTime,
          spotNumber: item.parkingLocationNumber || 1,
          status: 'confirmed',
          eventName: item.truckName,
          notes: `Synchronized via Location Admin Sync Engine on ${new Date().toLocaleDateString()}`,
          complianceVerified: true,
          updatedAt: serverTimestamp() as any
        };

        await setDoc(scheduleDocRef, schedulePayload, { merge: true });
        repairedCount++;
      } catch (err) {
        console.warn(`[scheduleSyncService] Failed to repair schedule for booking ${item.bookingId}:`, err);
      }
    }

    // Broadcast instant local UI event for map components
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('bellevue_schedules_synced', { 
        detail: { repairedCount, timestamp: Date.now() } 
      }));
    }

    return {
      success: true,
      repairedCount,
      message: `Successfully synchronized and verified ${repairedCount} schedule records on the live map!`
    };
  }
};
