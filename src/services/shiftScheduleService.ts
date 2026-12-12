import {
  collection,
  doc,
  getDocs,
  setDoc,
  deleteDoc,
  updateDoc,
  query,
  where,
  onSnapshot,
  writeBatch,
  serverTimestamp
} from 'firebase/firestore';
import { db, auth } from '../firebase';
import { ShiftSchedule, ShiftPatternType } from '../types';
import { fetchActiveLocationRate, calculateDynamicSpotFee } from './ledgerService';
import { fastShiftPresetService } from './fastShiftPresetService';
import { isValidTimeZone } from '../utils/timeUtils';

enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
    tenantId?: string | null;
    providerInfo?: {
      providerId?: string | null;
      email?: string | null;
    }[];
  };
}

function handleFirestoreError(error: unknown, operationType: OperationType, path: string | null) {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth?.currentUser?.uid || null,
      email: auth?.currentUser?.email || null,
      emailVerified: auth?.currentUser?.emailVerified || null,
      isAnonymous: auth?.currentUser?.isAnonymous || null,
      tenantId: auth?.currentUser?.tenantId || null,
      providerInfo: auth?.currentUser?.providerData?.map((provider) => ({
        providerId: provider.providerId,
        email: provider.email,
      })) || []
    },
    operationType,
    path
  };
  console.error('Firestore Error in shiftScheduleService: ', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

const SHIFT_SCHEDULES_COLLECTION = 'shift_schedules';

export interface CreateShiftPatternParams {
  locationId: string;
  stallNumbers: number[]; // 1-indexed stall / spot numbers (e.g. [1, 2, 3])
  shiftName: string; // e.g. "Lunch Shift", "Evening Service"
  pattern: ShiftPatternType; // 'daily' | 'weekly' | 'custom'
  startDate: string; // YYYY-MM-DD
  endDate: string; // YYYY-MM-DD
  startTime: string; // HH:MM
  endTime: string; // HH:MM
  timeZone?: string; // IANA timezone identifier, e.g. "America/Los_Angeles"
  timeSlotKey?: string; // 'lunch' | 'dinner' | 'full_day' | 'breakfast' | 'late_night' | 'custom'
  daysOfWeek?: number[]; // [0..6] (0 = Sunday, 1 = Monday, ...)
  specificDates?: string[]; // Array of YYYY-MM-DD strings for custom pattern
  pricingMode?: 'dynamic' | 'fixed_override';
  dailyFee?: number;
  baseDailyFee?: number;
  depositRequired?: number;
  peakHourSurgePercent?: number;
  chargeTrigger?: string;
  notes?: string;
  createdBy?: string;
}

/**
  Generates target dates YYYY-MM-DD for a shift pattern
 */
export function calculatePatternDates(
  pattern: ShiftPatternType,
  startDateStr: string,
  endDateStr: string,
  daysOfWeek: number[] = [0, 1, 2, 3, 4, 5, 6],
  specificDates: string[] = []
): string[] {
  if (pattern === 'custom' && specificDates.length > 0) {
    return Array.from(new Set(specificDates)).sort();
  }

  const resultDates: string[] = [];
  const start = new Date(`${startDateStr}T00:00:00`);
  const end = new Date(`${endDateStr}T23:59:59`);

  if (isNaN(start.getTime()) || isNaN(end.getTime()) || start > end) {
    return [startDateStr];
  }

  const current = new Date(start);
  while (current <= end) {
    const year = current.getFullYear();
    const month = String(current.getMonth() + 1).padStart(2, '0');
    const day = String(current.getDate()).padStart(2, '0');
    const dateIso = `${year}-${month}-${day}`;
    const dayOfWeek = current.getDay(); // 0 = Sun

    if (pattern === 'daily') {
      resultDates.push(dateIso);
    } else if (pattern === 'weekly') {
      if (daysOfWeek.includes(dayOfWeek)) {
        resultDates.push(dateIso);
      }
    } else if (pattern === 'custom') {
      resultDates.push(dateIso);
    }

    current.setDate(current.getDate() + 1);
  }

  return resultDates;
}

export const shiftScheduleService = {
  /**
   * Subscribe to real-time shift schedules for a specific location
   */
  subscribeShiftSchedules(
    locationId: string,
    onData: (schedules: ShiftSchedule[]) => void,
    onError?: (error: any) => void
  ) {
    const path = SHIFT_SCHEDULES_COLLECTION;
    try {
      const q = (!locationId || locationId === 'all')
        ? query(collection(db, SHIFT_SCHEDULES_COLLECTION))
        : query(
            collection(db, SHIFT_SCHEDULES_COLLECTION),
            where('locationId', '==', locationId)
          );

      return onSnapshot(
        q,
        (snapshot) => {
          const items: ShiftSchedule[] = [];
          snapshot.forEach((docSnap) => {
            const data = docSnap.data();
            if (data.notes === 'Auto-opened spot shift') {
              deleteDoc(doc(db, SHIFT_SCHEDULES_COLLECTION, docSnap.id)).catch(() => {});
              return;
            }
            items.push({
              id: docSnap.id,
              locationId: data.locationId || locationId,
              stallNumber: typeof data.stallNumber === 'number' ? data.stallNumber : 1,
              shiftName: data.shiftName || 'Standard Shift',
              pattern: data.pattern || 'daily',
              date: data.date || '',
              startTime: data.startTime || '11:00',
              endTime: data.endTime || '14:30',
              timeSlotKey: data.timeSlotKey || 'custom',
              daysOfWeek: data.daysOfWeek || [0, 1, 2, 3, 4, 5, 6],
              dailyFee: data.dailyFee,
              depositRequired: data.depositRequired,
              peakHourSurgePercent: data.peakHourSurgePercent,
              chargeTrigger: data.chargeTrigger,
              status: data.status || 'available',
              isAvailable: data.isAvailable ?? true,
              notes: data.notes || '',
              createdBy: data.createdBy || '',
              createdAt: data.createdAt,
              updatedAt: data.updatedAt
            });
          });

          // Sort by date then stallNumber then startTime
          items.sort((a, b) => {
            if (a.date !== b.date) return a.date.localeCompare(b.date);
            if (a.stallNumber !== b.stallNumber) return a.stallNumber - b.stallNumber;
            return a.startTime.localeCompare(b.startTime);
          });

          onData(items);
        },
        (error) => {
          console.error(`Error listening to shift_schedules for location ${locationId}:`, error);
          if (onError) onError(error);
          handleFirestoreError(error, OperationType.GET, path);
        }
      );
    } catch (err) {
      handleFirestoreError(err, OperationType.GET, path);
      return () => {};
    }
  },

  /**
   * Fetch one-time list of shift schedules for a location
   */
  async getShiftSchedulesByLocation(locationId: string): Promise<ShiftSchedule[]> {
    const path = SHIFT_SCHEDULES_COLLECTION;
    try {
      const q = (!locationId || locationId === 'all')
        ? query(collection(db, SHIFT_SCHEDULES_COLLECTION))
        : query(
            collection(db, SHIFT_SCHEDULES_COLLECTION),
            where('locationId', '==', locationId)
          );
      const snapshot = await getDocs(q);
      const items: ShiftSchedule[] = [];
      snapshot.forEach((docSnap) => {
        const data = docSnap.data();
        if (data.notes === 'Auto-opened spot shift') {
          deleteDoc(doc(db, SHIFT_SCHEDULES_COLLECTION, docSnap.id)).catch(() => {});
          return;
        }
        items.push({
          id: docSnap.id,
          locationId: data.locationId || locationId,
          stallNumber: typeof data.stallNumber === 'number' ? data.stallNumber : 1,
          shiftName: data.shiftName || 'Standard Shift',
          pattern: data.pattern || 'daily',
          date: data.date || '',
          startTime: data.startTime || '11:00',
          endTime: data.endTime || '14:30',
          timeSlotKey: data.timeSlotKey || 'custom',
          daysOfWeek: data.daysOfWeek || [0, 1, 2, 3, 4, 5, 6],
          dailyFee: data.dailyFee,
          depositRequired: data.depositRequired,
          peakHourSurgePercent: data.peakHourSurgePercent,
          chargeTrigger: data.chargeTrigger,
          status: data.status || 'available',
          isAvailable: data.isAvailable ?? true,
          notes: data.notes || '',
          createdBy: data.createdBy || '',
          createdAt: data.createdAt,
          updatedAt: data.updatedAt
        });
      });
      return items;
    } catch (error) {
      handleFirestoreError(error, OperationType.LIST, path);
      return [];
    }
  },

  /**
   * Generates and writes shift availability documents into the `shift_schedules` collection
   */
  async syncShiftScheduleBlocks(params: CreateShiftPatternParams): Promise<{ count: number }> {
    const path = SHIFT_SCHEDULES_COLLECTION;
    const {
      locationId,
      stallNumbers,
      shiftName,
      pattern,
      startDate,
      endDate,
      startTime,
      endTime,
      timeZone,
      timeSlotKey = 'custom',
      daysOfWeek = [0, 1, 2, 3, 4, 5, 6],
      specificDates = [],
      pricingMode = 'dynamic',
      dailyFee,
      baseDailyFee,
      depositRequired,
      peakHourSurgePercent,
      chargeTrigger = 'immediate_upon_approval',
      notes = '',
      createdBy = auth?.currentUser?.uid || ''
    } = params;

    const resolvedTimeZone = isValidTimeZone(timeZone)
      ? timeZone!
      : fastShiftPresetService.getDefaultTimeZone();

    if (!locationId) {
      throw new Error('locationId is required to sync shift schedule blocks.');
    }

    if (!stallNumbers || stallNumbers.length === 0) {
      throw new Error('At least one stallNumber must be specified.');
    }

    const dates = calculatePatternDates(pattern, startDate, endDate, daysOfWeek, specificDates);
    if (dates.length === 0) {
      throw new Error('No valid dates calculated for the selected pattern range.');
    }

    let createdCount = 0;

    try {
      // 1. Fetch active location pricing matrix rules if dynamic mode is active
      const isFixedOverride = pricingMode === 'fixed_override';
      let rateConfig: any = null;
      if (!isFixedOverride) {
        try {
          rateConfig = await fetchActiveLocationRate(locationId);
        } catch (rateErr) {
          console.warn('[shiftScheduleService] Error fetching location rate matrix, using defaults:', rateErr);
        }
      }

      // Process in batches of 400 writes (Firestore max is 500 per batch)
      const maxBatchSize = 400;
      let currentBatch = writeBatch(db);
      let batchOperationsCount = 0;

      for (const date of dates) {
        for (const stallNumber of stallNumbers) {
          const docId = `shift_${locationId}_stall${stallNumber}_${date}_${timeSlotKey || 'custom'}`;
          const docRef = doc(db, SHIFT_SCHEDULES_COLLECTION, docId);

          let evaluatedFee: number = 50;
          let evaluatedBaseFee: number = 50;
          let evaluatedBreakdown: string[] = [];
          let evaluatedDeposit: number = 0;
          let evaluatedSurge: number = 0;
          let evaluatedTrigger = chargeTrigger;

          if (isFixedOverride) {
            // Manual Flat Shift Fee Override: replaces and overrides all matrix rules
            evaluatedFee = typeof dailyFee === 'number' && !isNaN(dailyFee) ? dailyFee : 50;
            evaluatedBaseFee = evaluatedFee;
            evaluatedBreakdown = [`Manual flat shift override fee: $${evaluatedFee.toFixed(2)}/day (property matrix bypassed)`];
            evaluatedDeposit = typeof depositRequired === 'number' ? depositRequired : 0;
            evaluatedSurge = typeof peakHourSurgePercent === 'number' ? peakHourSurgePercent : 0;
            evaluatedTrigger = chargeTrigger || 'immediate_upon_approval';
          } else {
            // Dynamic Pricing Matrix: evaluates location_rates multipliers, day of week, surges
            if (rateConfig) {
              const dynamicRes = calculateDynamicSpotFee(rateConfig, {
                assignedStallNumber: stallNumber,
                targetDate: date,
                startTime: startTime
              });
              evaluatedFee = dynamicRes.finalFee;
              evaluatedBaseFee = dynamicRes.baseRate;
              evaluatedBreakdown = dynamicRes.calculationSteps;
              evaluatedDeposit = typeof depositRequired === 'number' ? depositRequired : (rateConfig.depositRequired || 0);
              evaluatedSurge = dynamicRes.timeWindowSurgePercent || 0;
              evaluatedTrigger = chargeTrigger || rateConfig.chargeTrigger || 'immediate_upon_approval';
            } else {
              evaluatedFee = typeof dailyFee === 'number' ? dailyFee : 50;
              evaluatedBaseFee = evaluatedFee;
              evaluatedBreakdown = [`Base rate: $${evaluatedFee.toFixed(2)}/day`];
            }
          }

          const payload = {
            id: docId,
            locationId,
            stallNumber,
            shiftName: shiftName.trim() || 'Standard Shift',
            pattern,
            date,
            startTime,
            endTime,
            timeZone: resolvedTimeZone,
            timeSlotKey,
            daysOfWeek,
            pricingMode: isFixedOverride ? 'fixed_override' : 'dynamic',
            dailyFee: evaluatedFee,
            baseDailyFee: evaluatedBaseFee,
            pricingBreakdown: evaluatedBreakdown,
            depositRequired: evaluatedDeposit,
            peakHourSurgePercent: evaluatedSurge,
            chargeTrigger: evaluatedTrigger,
            status: 'available',
            isAvailable: true,
            notes: notes.trim(),
            createdBy,
            createdAt: Date.now(),
            updatedAt: Date.now()
          };

          currentBatch.set(docRef, payload, { merge: true });
          batchOperationsCount++;
          createdCount++;

          if (batchOperationsCount >= maxBatchSize) {
            await currentBatch.commit();
            currentBatch = writeBatch(db);
            batchOperationsCount = 0;
          }
        }
      }

      if (batchOperationsCount > 0) {
        await currentBatch.commit();
      }

      return { count: createdCount };
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, path);
      return { count: 0 };
    }
  },

  /**
   * Delete a single shift schedule block
   */
  async deleteShiftSchedule(id: string): Promise<void> {
    const path = `${SHIFT_SCHEDULES_COLLECTION}/${id}`;
    try {
      await deleteDoc(doc(db, SHIFT_SCHEDULES_COLLECTION, id));
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, path);
    }
  },

  /**
   * Delete multiple shift schedule blocks by IDs
   */
  async deleteShiftSchedulesBatch(ids: string[]): Promise<void> {
    if (!ids || ids.length === 0) return;
    const path = SHIFT_SCHEDULES_COLLECTION;
    try {
      const batch = writeBatch(db);
      for (const id of ids) {
        batch.delete(doc(db, SHIFT_SCHEDULES_COLLECTION, id));
      }
      await batch.commit();
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, path);
    }
  },

  /**
   * Update status of a shift schedule block
   */
  async updateShiftStatus(id: string, status: 'available' | 'booked' | 'blocked' | 'inactive'): Promise<void> {
    const path = `${SHIFT_SCHEDULES_COLLECTION}/${id}`;
    try {
      await updateDoc(doc(db, SHIFT_SCHEDULES_COLLECTION, id), {
        status,
        isAvailable: status === 'available',
        updatedAt: Date.now()
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, path);
    }
  },

  /**
   * Update availability status of a shift schedule block
   */
  async updateSpotAvailability(id: string, isAvailable: boolean): Promise<void> {
    const path = `${SHIFT_SCHEDULES_COLLECTION}/${id}`;
    try {
      await updateDoc(doc(db, SHIFT_SCHEDULES_COLLECTION, id), {
        isAvailable,
        status: isAvailable ? 'available' : 'blocked',
        updatedAt: serverTimestamp()
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, path);
    }
  }
};
