import { doc, getDoc, setDoc, onSnapshot, serverTimestamp } from 'firebase/firestore';
import { db } from '../firebase';
import { formatTime12h } from '../components/common/SleekDatePicker';
import { DEFAULT_TIMEZONE, isValidTimeZone } from '../utils/timeUtils';

export interface FastShiftPreset {
  id: string;
  label: string;
  start: string; // HH:MM 24hr format, e.g., "11:00"
  end: string;   // HH:MM 24hr format, e.g., "14:30"
  icon?: string; // Emoji or icon indicator, e.g., "☀️"
  display?: string; // Formatted 12h range, e.g., "11:00 AM - 2:30 PM"
}

export interface DefaultTimeSettings {
  presets: FastShiftPreset[];
  timeZone: string; // IANA timezone identifier, e.g., "America/Los_Angeles"
}

export const DEFAULT_FAST_SHIFT_PRESETS: FastShiftPreset[] = [
  { id: 'preset-lunch', label: 'Lunch Shift', start: '11:00', end: '14:30', icon: '☀️', display: '11:00 AM - 2:30 PM' },
  { id: 'preset-dinner', label: 'Dinner Shift', start: '16:30', end: '20:30', icon: '🌙', display: '4:30 PM - 8:30 PM' },
  { id: 'preset-allday', label: 'All-Day Peak', start: '11:00', end: '20:00', icon: '⚡', display: '11:00 AM - 8:00 PM' },
  { id: 'preset-morning', label: 'Morning Market', start: '08:00', end: '13:00', icon: '☕', display: '8:00 AM - 1:00 PM' },
  { id: 'preset-latenight', label: 'Late Night', start: '21:00', end: '23:30', icon: '🌃', display: '9:00 PM - 11:30 PM' },
  { id: 'preset-custom', label: 'Custom Hours', start: '', end: '', icon: '⏱️', display: 'Custom Hours' },
];

const STORAGE_KEY = 'gourmini_fast_shift_presets_cache';
const TIMEZONE_STORAGE_KEY = 'gourmini_fast_shift_timezone_cache';
const SETTINGS_COLLECTION = 'platformSettings';
const PRESETS_DOC = 'fastShiftPresets';

export function parseHHMMToMinutes(timeStr?: string): number | null {
  if (!timeStr) return null;
  const match = timeStr.trim().match(/^(\d{1,2}):(\d{2})$/);
  if (!match) return null;
  const hours = Number(match[1]);
  const minutes = Number(match[2]);
  if (Number.isNaN(hours) || Number.isNaN(minutes) || hours < 0 || hours > 23 || minutes < 0 || minutes > 59) {
    return null;
  }
  return hours * 60 + minutes;
}

export function validateShiftTimeRange(start?: string, end?: string): string | null {
  if (!start || !end) {
    return 'Both start time and end time are required.';
  }
  const startMinutes = parseHHMMToMinutes(start);
  const endMinutes = parseHHMMToMinutes(end);
  if (startMinutes === null || endMinutes === null) {
    return 'Please enter valid start and end times.';
  }
  if (endMinutes <= startMinutes) {
    return 'End time must be after start time.';
  }
  return null;
}

export function computePresetDisplay(start: string, end: string): string {
  if (!start && !end) return 'Custom Hours';
  const start12 = formatTime12h(start);
  const end12 = formatTime12h(end);
  return `${start12} - ${end12}`;
}

function resolveCachedTimeZone(): string {
  try {
    const cached = localStorage.getItem(TIMEZONE_STORAGE_KEY);
    if (cached && isValidTimeZone(cached)) {
      return cached;
    }
  } catch {
    // ignore storage access errors
  }
  return DEFAULT_TIMEZONE;
}

function resolveCachedPresets(): FastShiftPreset[] {
  try {
    const cached = localStorage.getItem(STORAGE_KEY);
    if (cached) {
      const parsed = JSON.parse(cached);
      if (Array.isArray(parsed) && parsed.length > 0) {
        return parsed;
      }
    }
  } catch {
    // ignore JSON parse error
  }
  return DEFAULT_FAST_SHIFT_PRESETS;
}

class FastShiftPresetService {
  /**
   * Synchronous getter for the currently cached default booking timezone
   */
  getDefaultTimeZone(): string {
    return resolveCachedTimeZone();
  }

  /**
   * Get current Default Time Settings (presets + timezone) from Firestore or local cache
   */
  async getSettings(): Promise<DefaultTimeSettings> {
    try {
      const docRef = doc(db, SETTINGS_COLLECTION, PRESETS_DOC);
      const snapshot = await getDoc(docRef);
      if (snapshot.exists()) {
        const data = snapshot.data();
        const presets =
          Array.isArray(data.presets) && data.presets.length > 0
            ? (data.presets as FastShiftPreset[])
            : resolveCachedPresets();
        const timeZone = isValidTimeZone(data.timeZone)
          ? String(data.timeZone)
          : resolveCachedTimeZone();

        try {
          localStorage.setItem(STORAGE_KEY, JSON.stringify(presets));
          localStorage.setItem(TIMEZONE_STORAGE_KEY, timeZone);
        } catch {
          // ignore storage quota errors
        }
        return { presets, timeZone };
      }
    } catch (err) {
      console.warn('[FastShiftPresetService] Could not read default time settings from Firestore:', err);
    }

    return {
      presets: resolveCachedPresets(),
      timeZone: resolveCachedTimeZone()
    };
  }

  /**
   * Get current Fast Shift Presets from Firestore or local storage cache
   */
  async getPresets(): Promise<FastShiftPreset[]> {
    const { presets } = await this.getSettings();
    return presets;
  }

  /**
   * Subscribe to real-time updates for Default Time Settings (presets + timezone)
   */
  subscribeSettings(onUpdate: (settings: DefaultTimeSettings) => void): () => void {
    const docRef = doc(db, SETTINGS_COLLECTION, PRESETS_DOC);

    // Immediate initial sync from cache or defaults
    onUpdate({
      presets: resolveCachedPresets(),
      timeZone: resolveCachedTimeZone()
    });

    const unsubscribe = onSnapshot(
      docRef,
      (snapshot) => {
        if (snapshot.exists()) {
          const data = snapshot.data();
          const presets =
            Array.isArray(data.presets) && data.presets.length > 0
              ? (data.presets as FastShiftPreset[])
              : resolveCachedPresets();
          const timeZone = isValidTimeZone(data.timeZone)
            ? String(data.timeZone)
            : resolveCachedTimeZone();

          try {
            localStorage.setItem(STORAGE_KEY, JSON.stringify(presets));
            localStorage.setItem(TIMEZONE_STORAGE_KEY, timeZone);
          } catch {
            // ignore storage errors
          }

          onUpdate({ presets, timeZone });
        }
      },
      (error) => {
        console.warn('[FastShiftPresetService] Error subscribing to default time settings:', error);
      }
    );

    return unsubscribe;
  }

  /**
   * Subscribe to real-time updates for Fast Shift Presets
   */
  subscribePresets(onUpdate: (presets: FastShiftPreset[]) => void): () => void {
    return this.subscribeSettings(({ presets }) => onUpdate(presets));
  }

  /**
   * Save updated Fast Shift Presets and optional default booking timezone to Firestore and sync local storage
   */
  async savePresets(presets: FastShiftPreset[], timeZone?: string): Promise<void> {
    for (const preset of presets) {
      const isCustom = preset.label.toLowerCase().includes('custom') && !preset.start && !preset.end;
      if (isCustom) continue;
      const rangeError = validateShiftTimeRange(preset.start, preset.end);
      if (rangeError) {
        throw new Error(`${preset.label?.trim() || 'Shift preset'}: ${rangeError}`);
      }
    }

    const resolvedTimeZone = timeZone !== undefined ? timeZone.trim() : resolveCachedTimeZone();
    if (!isValidTimeZone(resolvedTimeZone)) {
      throw new Error('Please select a valid IANA timezone for default booking times.');
    }

    const processed = presets.map((p) => ({
      ...p,
      display: computePresetDisplay(p.start, p.end)
    }));

    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(processed));
      localStorage.setItem(TIMEZONE_STORAGE_KEY, resolvedTimeZone);
    } catch {
      // ignore storage quota errors
    }

    try {
      const docRef = doc(db, SETTINGS_COLLECTION, PRESETS_DOC);
      await setDoc(docRef, {
        presets: processed,
        timeZone: resolvedTimeZone,
        updatedAt: serverTimestamp()
      }, { merge: true });
    } catch (err) {
      console.error('[FastShiftPresetService] Failed to save default time settings to Firestore:', err);
      throw new Error('Failed to save default time settings to the database. Please try again.');
    }
  }

  /**
   * Reset presets and timezone to original default configuration
   */
  async resetSettingsToDefaults(): Promise<DefaultTimeSettings> {
    await this.savePresets(DEFAULT_FAST_SHIFT_PRESETS, DEFAULT_TIMEZONE);
    return {
      presets: DEFAULT_FAST_SHIFT_PRESETS,
      timeZone: DEFAULT_TIMEZONE
    };
  }

  /**
   * Reset presets to original default configuration
   */
  async resetToDefaults(): Promise<FastShiftPreset[]> {
    const { presets } = await this.resetSettingsToDefaults();
    return presets;
  }
}

export const fastShiftPresetService = new FastShiftPresetService();

