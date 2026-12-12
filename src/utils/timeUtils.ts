/**
 * Time utility functions for 12-hour AM/PM formatting and timezone-accurate calendar exports.
 */

/**
 * Formats any time string ("11:00", "14:30", "11:00:00", "2:30pm", "11:00 AM")
 * into a standardized uppercase 12-hour time format with space (e.g., "11:00 AM", "2:30 PM").
 */
export function formatTime12h(timeStr?: string): string {
  if (!timeStr) return '';

  const cleanTime = timeStr.trim();
  if (!cleanTime) return '';

  const isPm = /pm/i.test(cleanTime);
  const isAm = /am/i.test(cleanTime);

  // Extract pure digits and colon
  const digits = cleanTime.replace(/[^0-9:]/g, '');
  const parts = digits.split(':');

  if (parts.length === 0 || parts[0] === '') {
    return cleanTime;
  }

  let h = parseInt(parts[0], 10);
  let m = parts.length >= 2 ? parseInt(parts[1], 10) : 0;

  if (isNaN(h)) return cleanTime;
  if (isNaN(m)) m = 0;

  let period = 'AM';

  if (isPm) {
    period = 'PM';
    if (h < 12) h += 0; // Keep 12h representation for conversion below
  } else if (isAm) {
    period = 'AM';
  } else {
    // If no explicit am/pm found, treat 24h format (0-23)
    if (h >= 12) {
      period = 'PM';
    } else {
      period = 'AM';
    }
  }

  // Normalize 24h values if passed as numbers (e.g. 14 -> 2 PM, 0 -> 12 AM)
  if (h >= 12) {
    period = 'PM';
    if (h > 12) h -= 12;
  } else if (h === 0) {
    h = 12;
    period = 'AM';
  }

  const paddedMinutes = m < 10 ? `0${m}` : `${m}`;
  return `${h}:${paddedMinutes} ${period}`;
}

/**
 * Formats a start and end time range into "11:00 AM - 2:00 PM"
 */
export function formatTimeRange12h(startTime?: string, endTime?: string): string {
  const start = formatTime12h(startTime);
  const end = formatTime12h(endTime);

  if (start && end) {
    return `${start} - ${end}`;
  }
  if (start) return start;
  if (end) return end;
  return '';
}

/**
 * Formats a shift slot string (e.g. "11:00 - 14:30", "lunch", "11:00") into 12-hour format with AM/PM.
 */
export function formatSlot12h(slotStr?: string): string {
  if (!slotStr) return '11:00 AM - 2:30 PM';
  const clean = slotStr.trim();
  if (clean.includes('-') || clean.includes('–')) {
    const parts = clean.split(/[-–]/).map(p => p.trim());
    if (parts.length === 2) {
      const s1 = formatTime12h(parts[0]);
      const s2 = formatTime12h(parts[1]);
      if (s1 && s2) {
        return `${s1} - ${s2}`;
      }
    }
  }
  const lower = clean.toLowerCase();
  if (lower === 'lunch' || lower === 'lunch shift') return 'Lunch Shift (11:00 AM - 2:30 PM)';
  if (lower === 'dinner' || lower === 'dinner shift') return 'Dinner Shift (5:00 PM - 9:00 PM)';
  if (lower === 'full_day' || lower === 'full day' || lower === 'all day') return 'Full Day (10:00 AM - 9:00 PM)';
  if (lower === 'breakfast' || lower === 'breakfast shift') return 'Breakfast (7:00 AM - 10:30 AM)';
  if (lower === 'late_night' || lower === 'late night') return 'Late Night (9:00 PM - 1:00 AM)';

  const formatted = formatTime12h(clean);
  if (formatted && formatted !== clean) return formatted;
  return clean;
}

/**
 * Parses date string (YYYY-MM-DD) and time string ("11:00 AM", "11:00", "14:30")
 * into a JavaScript Date object in local time context.
 */
export function parseLocalDateTime(dateStr: string, timeStr?: string, defaultHour = 11): Date {
  if (!dateStr) return new Date();

  const [yearStr, monthStr, dayStr] = dateStr.split('-');
  const year = parseInt(yearStr, 10) || new Date().getFullYear();
  const month = (parseInt(monthStr, 10) || 1) - 1;
  const day = parseInt(dayStr, 10) || 1;

  let hours = defaultHour;
  let minutes = 0;

  if (timeStr) {
    const cleanTime = timeStr.trim();
    const isPm = /pm/i.test(cleanTime);
    const isAm = /am/i.test(cleanTime);
    const timeDigits = cleanTime.replace(/[^0-9:]/g, '');
    const parts = timeDigits.split(':');

    if (parts.length >= 1 && parts[0]) {
      let h = parseInt(parts[0], 10);
      let m = parts.length >= 2 ? parseInt(parts[1], 10) : 0;

      if (isPm && h < 12) {
        h += 12;
      } else if (isAm && h === 12) {
        h = 0;
      } else if (!isPm && !isAm) {
        // Raw 24-hour format
        // h is already 0-23
      }

      hours = h;
      minutes = m;
    }
  }

  return new Date(year, month, day, hours, minutes, 0);
}

/**
 * Formats a Date object to RFC 5545 UTC calendar string format (YYYYMMDDTHHMMSSZ).
 * Converted from the local timezone representation to UTC.
 */
export function formatUTCForCalendar(d: Date): string {
  const pad = (n: number) => (n < 10 ? '0' + n : '' + n);
  return (
    d.getUTCFullYear().toString() +
    pad(d.getUTCMonth() + 1) +
    pad(d.getUTCDate()) +
    'T' +
    pad(d.getUTCHours()) +
    pad(d.getUTCMinutes()) +
    pad(d.getUTCSeconds()) +
    'Z'
  );
}

// =========================================================================
// MULTI-LOCATION TIMEZONE CONFIGURATION & FORMATTING HELPERS
// =========================================================================

export interface TimeZoneOption {
  value: string; // IANA timezone identifier, e.g., "America/Los_Angeles"
  label: string; // Human-readable label
  region: 'US & Canada' | 'International';
}

export const DEFAULT_TIMEZONE = 'America/Los_Angeles';

export const SUPPORTED_TIMEZONES: TimeZoneOption[] = [
  // US & Canada
  { value: 'America/Los_Angeles', label: 'Pacific Time (Los Angeles, Seattle, Bellevue)', region: 'US & Canada' },
  { value: 'America/Denver', label: 'Mountain Time (Denver, Salt Lake City)', region: 'US & Canada' },
  { value: 'America/Phoenix', label: 'Arizona Time — No DST (Phoenix)', region: 'US & Canada' },
  { value: 'America/Chicago', label: 'Central Time (Chicago, Dallas, Austin)', region: 'US & Canada' },
  { value: 'America/New_York', label: 'Eastern Time (New York, Miami, Atlanta)', region: 'US & Canada' },
  { value: 'America/Anchorage', label: 'Alaska Time (Anchorage)', region: 'US & Canada' },
  { value: 'Pacific/Honolulu', label: 'Hawaii-Aleutian Time (Honolulu)', region: 'US & Canada' },
  { value: 'America/Vancouver', label: 'Pacific Time — Canada (Vancouver)', region: 'US & Canada' },
  { value: 'America/Edmonton', label: 'Mountain Time — Canada (Calgary, Edmonton)', region: 'US & Canada' },
  { value: 'America/Toronto', label: 'Eastern Time — Canada (Toronto, Montreal)', region: 'US & Canada' },
  { value: 'America/Halifax', label: 'Atlantic Time (Halifax)', region: 'US & Canada' },
  { value: 'America/St_Johns', label: 'Newfoundland Time (St. John\'s)', region: 'US & Canada' },
  // International
  { value: 'UTC', label: 'Coordinated Universal Time (UTC)', region: 'International' },
  { value: 'America/Mexico_City', label: 'Central Time — Mexico (Mexico City)', region: 'International' },
  { value: 'America/Puerto_Rico', label: 'Atlantic Time (San Juan, Puerto Rico)', region: 'International' },
  { value: 'Europe/London', label: 'United Kingdom (London)', region: 'International' },
  { value: 'Europe/Paris', label: 'Central European Time (Paris, Berlin)', region: 'International' },
  { value: 'Asia/Tokyo', label: 'Japan Standard Time (Tokyo)', region: 'International' },
  { value: 'Australia/Sydney', label: 'Australian Eastern Time (Sydney)', region: 'International' },
];

/**
 * Validates whether a string is a recognized IANA timezone identifier.
 */
export function isValidTimeZone(timeZone?: string): boolean {
  if (!timeZone || typeof timeZone !== 'string') return false;
  const trimmed = timeZone.trim();
  if (!trimmed) return false;
  try {
    Intl.DateTimeFormat('en-US', { timeZone: trimmed });
    return true;
  } catch {
    return false;
  }
}

/**
 * Detects the current browser's IANA timezone, falling back to DEFAULT_TIMEZONE.
 */
export function getBrowserTimeZone(): string {
  try {
    const detected = Intl.DateTimeFormat().resolvedOptions().timeZone;
    if (detected && isValidTimeZone(detected)) {
      return detected;
    }
  } catch {
    // fallback below
  }
  return DEFAULT_TIMEZONE;
}

/**
 * Returns the short timezone abbreviation (e.g. "PST", "PDT", "EST", "CST", "UTC").
 */
export function getTimeZoneAbbreviation(timeZone?: string, date: Date = new Date()): string {
  const tz = isValidTimeZone(timeZone) ? timeZone! : DEFAULT_TIMEZONE;
  try {
    const parts = new Intl.DateTimeFormat('en-US', {
      timeZone: tz,
      timeZoneName: 'short',
    }).formatToParts(date);
    const tzPart = parts.find((p) => p.type === 'timeZoneName')?.value;
    return tzPart || tz;
  } catch {
    return tz;
  }
}

/**
 * Returns a clean UTC offset string (e.g. "UTC-08:00", "UTC+00:00") for the given timezone.
 */
export function getTimeZoneOffsetLabel(timeZone?: string, date: Date = new Date()): string {
  const tz = isValidTimeZone(timeZone) ? timeZone! : DEFAULT_TIMEZONE;
  try {
    const parts = new Intl.DateTimeFormat('en-US', {
      timeZone: tz,
      timeZoneName: 'longOffset',
    }).formatToParts(date);
    const raw = parts.find((p) => p.type === 'timeZoneName')?.value || '';
    if (raw === 'GMT') return 'UTC+00:00';
    if (raw.startsWith('GMT')) return raw.replace('GMT', 'UTC');
    return raw || 'UTC';
  } catch {
    return 'UTC';
  }
}

/**
 * Returns the formatted current clock time in the given IANA timezone (e.g. "2:45 PM PST").
 */
export function formatTimeInTimeZone(timeZone?: string, date: Date = new Date()): string {
  const tz = isValidTimeZone(timeZone) ? timeZone! : DEFAULT_TIMEZONE;
  try {
    return new Intl.DateTimeFormat('en-US', {
      timeZone: tz,
      hour: 'numeric',
      minute: '2-digit',
      hour12: true,
      timeZoneName: 'short',
    }).format(date);
  } catch {
    return formatTime12h(`${date.getHours()}:${String(date.getMinutes()).padStart(2, '0')}`);
  }
}

/**
 * Returns YYYY-MM-DD for "today" evaluated in the specified IANA timezone.
 */
export function getTodayIsoInTimeZone(timeZone?: string, date: Date = new Date()): string {
  const tz = isValidTimeZone(timeZone) ? timeZone! : DEFAULT_TIMEZONE;
  try {
    const parts = new Intl.DateTimeFormat('en-CA', {
      timeZone: tz,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).formatToParts(date);
    const year = parts.find((p) => p.type === 'year')?.value;
    const month = parts.find((p) => p.type === 'month')?.value;
    const day = parts.find((p) => p.type === 'day')?.value;
    if (year && month && day) {
      return `${year}-${month}-${day}`;
    }
  } catch {
    // fallback below
  }
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

/**
 * Builds an RFC 3339 datetime string (YYYY-MM-DDTHH:MM:00±HH:MM) anchored to the specified
 * IANA timezone so bookings and calendar exports remain accurate regardless of the user's browser timezone.
 */
export function buildZonedDateTimeIso(
  isoDate: string,
  timeStr?: string,
  timeZone?: string,
  defaultHour = 11
): string {
  const tz = isValidTimeZone(timeZone) ? timeZone! : DEFAULT_TIMEZONE;
  const local = parseLocalDateTime(isoDate, timeStr, defaultHour);
  const year = local.getFullYear();
  const month = String(local.getMonth() + 1).padStart(2, '0');
  const day = String(local.getDate()).padStart(2, '0');
  const hour = String(local.getHours()).padStart(2, '0');
  const minute = String(local.getMinutes()).padStart(2, '0');

  // Probe the offset for that target calendar date in the target timezone (handles DST accurately)
  const probeUtc = new Date(Date.UTC(year, local.getMonth(), local.getDate(), local.getHours(), local.getMinutes(), 0));
  const offsetLabel = getTimeZoneOffsetLabel(tz, probeUtc); // e.g. "UTC-08:00" or "UTC+05:30"
  const offsetMatch = offsetLabel.match(/([+-]\d{2}:\d{2})$/);
  const offset = offsetMatch ? offsetMatch[1] : 'Z';

  return `${year}-${month}-${day}T${hour}:${minute}:00${offset}`;
}

