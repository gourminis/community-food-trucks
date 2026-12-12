import { Schedule, Location } from '../types';

export interface ScheduleConflict {
  id: string; // Composite key: `${bookingA.id}_${bookingB.id}`
  date: string;
  bookingA: Schedule;
  bookingB: Schedule;
  locationA?: Location;
  locationB?: Location;
  overlapStartMinutes: number;
  overlapEndMinutes: number;
  overlapStartTime: string;
  overlapEndTime: string;
  overlapMinutes: number;
  severity: 'critical' | 'warning';
  reason: string;
}

/**
 * Converts "HH:MM" (24-hour format) string to total minutes from midnight.
 */
export function parseTimeToMinutes(timeStr?: string): number {
  if (!timeStr) return 0;
  const parts = timeStr.trim().split(':');
  const hours = parseInt(parts[0], 10) || 0;
  const minutes = parseInt(parts[1], 10) || 0;
  return hours * 60 + minutes;
}

/**
 * Formats minutes from midnight back into "HH:MM" (or 12-hour am/pm display).
 */
export function formatMinutesToTime(totalMinutes: number, format12Hour = true): string {
  const norm = ((totalMinutes % 1440) + 1440) % 1440;
  const hours24 = Math.floor(norm / 60);
  const minutes = norm % 60;
  const padMin = String(minutes).padStart(2, '0');

  if (!format12Hour) {
    return `${String(hours24).padStart(2, '0')}:${padMin}`;
  }

  const period = hours24 >= 12 ? 'PM' : 'AM';
  const hours12 = hours24 % 12 === 0 ? 12 : hours24 % 12;
  return `${hours12}:${padMin} ${period}`;
}

/**
 * Formats "HH:MM" into "11:00 AM" style string.
 */
export function formatTimeString(timeStr?: string): string {
  if (!timeStr) return '';
  return formatMinutesToTime(parseTimeToMinutes(timeStr), true);
}

/**
 * Checks if two schedule time windows on the same date overlap.
 * Overlap condition: startA < endB && startB < endA
 */
export function doIntervalsOverlap(
  startA: string,
  endA: string,
  startB: string,
  endB: string
): { overlaps: boolean; overlapStartMin: number; overlapEndMin: number; durationMin: number } {
  const sA = parseTimeToMinutes(startA);
  const eA = parseTimeToMinutes(endA);
  const sB = parseTimeToMinutes(startB);
  const eB = parseTimeToMinutes(endB);

  // If start is after end (e.g. crossing midnight), adjust end by +1440
  const adjustedEndA = eA <= sA ? eA + 1440 : eA;
  const adjustedEndB = eB <= sB ? eB + 1440 : eB;

  const overlaps = sA < adjustedEndB && sB < adjustedEndA;
  if (!overlaps) {
    return { overlaps: false, overlapStartMin: 0, overlapEndMin: 0, durationMin: 0 };
  }

  const overlapStartMin = Math.max(sA, sB);
  const overlapEndMin = Math.min(adjustedEndA, adjustedEndB);
  const durationMin = Math.max(0, overlapEndMin - overlapStartMin);

  return { overlaps: durationMin > 0, overlapStartMin, overlapEndMin, durationMin };
}

/**
 * Detects all overlapping schedule pairs in a list of schedules.
 * Ignores cancelled or rejected bookings.
 */
export function detectScheduleConflicts(
  schedules: Schedule[],
  locations: Location[] = []
): ScheduleConflict[] {
  if (!schedules || schedules.length < 2) return [];

  // Map locations for instant lookup
  const locMap = new Map<string, Location>();
  locations.forEach(loc => locMap.set(loc.id, loc));

  // Filter out cancelled or rejected bookings
  const activeSchedules = schedules.filter(
    s => s.status !== 'cancelled' && s.status !== 'rejected' && s.date && s.startTime && s.endTime
  );

  const conflicts: ScheduleConflict[] = [];
  const seenPairs = new Set<string>();

  for (let i = 0; i < activeSchedules.length; i++) {
    const a = activeSchedules[i];
    for (let j = i + 1; j < activeSchedules.length; j++) {
      const b = activeSchedules[j];

      // Must be on the exact same date
      if (a.date !== b.date) continue;
      if (a.id === b.id) continue;

      const pairKey = [a.id, b.id].sort().join('::');
      if (seenPairs.has(pairKey)) continue;

      const { overlaps, overlapStartMin, overlapEndMin, durationMin } = doIntervalsOverlap(
        a.startTime,
        a.endTime,
        b.startTime,
        b.endTime
      );

      if (overlaps) {
        seenPairs.add(pairKey);
        const locA = locMap.get(a.locationId);
        const locB = locMap.get(b.locationId);
        const isDifferentLocation = a.locationId !== b.locationId;

        const overlapStartTime = formatMinutesToTime(overlapStartMin);
        const overlapEndTime = formatMinutesToTime(overlapEndMin);

        const severity: 'critical' | 'warning' = isDifferentLocation ? 'critical' : 'warning';
        const reason = isDifferentLocation
          ? `Impossible Conflict: Booked at two different locations (${locA?.name || 'Loc A'} & ${locB?.name || 'Loc B'}) simultaneously for ${durationMin} min (${overlapStartTime} – ${overlapEndTime}).`
          : `Double-Booking: Overlapping stops at the same location (${locA?.name || 'Location'}) for ${durationMin} min (${overlapStartTime} – ${overlapEndTime}).`;

        conflicts.push({
          id: `${a.id}_${b.id}`,
          date: a.date,
          bookingA: a,
          bookingB: b,
          locationA: locA,
          locationB: locB,
          overlapStartMinutes: overlapStartMin,
          overlapEndMinutes: overlapEndMin,
          overlapStartTime,
          overlapEndTime,
          overlapMinutes: durationMin,
          severity,
          reason
        });
      }
    }
  }

  // Sort conflicts chronologically by date and overlap start time
  return conflicts.sort((x, y) => {
    if (x.date !== y.date) return x.date.localeCompare(y.date);
    return x.overlapStartMinutes - y.overlapStartMinutes;
  });
}

/**
 * Checks if a candidate booking overlaps with any existing schedule items.
 * Useful for real-time validation in add/edit forms before saving.
 */
export function checkCandidateConflict(
  candidate: {
    id?: string;
    date: string;
    startTime: string;
    endTime: string;
    locationId: string;
  },
  existingSchedules: Schedule[],
  locations: Location[] = []
): ScheduleConflict[] {
  if (!candidate.date || !candidate.startTime || !candidate.endTime) return [];

  const locMap = new Map<string, Location>();
  locations.forEach(loc => locMap.set(loc.id, loc));

  const conflicts: ScheduleConflict[] = [];

  for (const existing of existingSchedules) {
    if (candidate.id && existing.id === candidate.id) continue;
    if (existing.status === 'cancelled' || existing.status === 'rejected') continue;
    if (existing.date !== candidate.date) continue;

    const { overlaps, overlapStartMin, overlapEndMin, durationMin } = doIntervalsOverlap(
      candidate.startTime,
      candidate.endTime,
      existing.startTime,
      existing.endTime
    );

    if (overlaps) {
      const locCand = locMap.get(candidate.locationId);
      const locExist = locMap.get(existing.locationId);
      const isDifferentLocation = candidate.locationId !== existing.locationId;
      const overlapStartTime = formatMinutesToTime(overlapStartMin);
      const overlapEndTime = formatMinutesToTime(overlapEndMin);

      conflicts.push({
        id: `cand_${existing.id}`,
        date: candidate.date,
        bookingA: candidate as Schedule,
        bookingB: existing,
        locationA: locCand,
        locationB: locExist,
        overlapStartMinutes: overlapStartMin,
        overlapEndMinutes: overlapEndMin,
        overlapStartTime,
        overlapEndTime,
        overlapMinutes: durationMin,
        severity: isDifferentLocation ? 'critical' : 'warning',
        reason: isDifferentLocation
          ? `Overlaps with existing stop at ${locExist?.name || 'other location'} by ${durationMin} min (${overlapStartTime} – ${overlapEndTime}).`
          : `Overlaps with another stop at the same location by ${durationMin} min (${overlapStartTime} – ${overlapEndTime}).`
      });
    }
  }

  return conflicts;
}
