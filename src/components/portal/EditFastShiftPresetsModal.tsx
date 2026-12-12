import React, { useState, useEffect, useMemo } from 'react';
import { 
  X, 
  Plus, 
  Trash2, 
  RotateCcw, 
  Save, 
  Clock, 
  Zap, 
  Check, 
  ChevronUp, 
  ChevronDown, 
  Sparkles,
  SlidersHorizontal,
  Info,
  AlertCircle,
  Globe,
  LocateFixed
} from 'lucide-react';
import { 
  FastShiftPreset, 
  DEFAULT_FAST_SHIFT_PRESETS, 
  fastShiftPresetService, 
  computePresetDisplay,
  validateShiftTimeRange
} from '../../services/fastShiftPresetService';
import { formatTime12h } from '../common/SleekDatePicker';
import { audioChime } from '../../utils/audioChime';
import {
  DEFAULT_TIMEZONE,
  SUPPORTED_TIMEZONES,
  formatTimeInTimeZone,
  getBrowserTimeZone,
  getTimeZoneAbbreviation,
  getTimeZoneOffsetLabel,
  isValidTimeZone
} from '../../utils/timeUtils';

const QUICK_EMOJIS = ['☀️', '🌙', '⚡', '☕', '🌃', '⏱️', '🍳', '🌮', '🍕', '🔥', '🚚', '⭐'];

interface EditFastShiftPresetsModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSaved?: (updatedPresets: FastShiftPreset[], updatedTimeZone?: string) => void;
}

export function EditFastShiftPresetsModal({
  isOpen,
  onClose,
  onSaved
}: EditFastShiftPresetsModalProps) {
  const [presets, setPresets] = useState<FastShiftPreset[]>([]);
  const [timeZone, setTimeZone] = useState<string>(() => fastShiftPresetService.getDefaultTimeZone());
  const [nowTick, setNowTick] = useState<Date>(() => new Date());
  const [isSaving, setIsSaving] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; message: string } | null>(null);

  useEffect(() => {
    if (isOpen) {
      setFeedback(null);
      setNowTick(new Date());
      loadCurrentSettings();
    }
  }, [isOpen]);

  useEffect(() => {
    if (!isOpen) return;
    const timer = window.setInterval(() => setNowTick(new Date()), 30000);
    return () => window.clearInterval(timer);
  }, [isOpen]);

  const loadCurrentSettings = async () => {
    try {
      const settings = await fastShiftPresetService.getSettings();
      setPresets(settings.presets);
      setTimeZone(settings.timeZone || DEFAULT_TIMEZONE);
    } catch (err) {
      console.error('Failed to load default time settings:', err);
      setPresets(DEFAULT_FAST_SHIFT_PRESETS);
      setTimeZone(DEFAULT_TIMEZONE);
    }
  };

  const browserTimeZone = useMemo(() => getBrowserTimeZone(), []);

  const groupedTimeZones = useMemo(() => {
    const knownValues = new Set(SUPPORTED_TIMEZONES.map((tz) => tz.value));
    const extras: Array<{ value: string; label: string; region: 'US & Canada' | 'International' }> = [];

    if (browserTimeZone && !knownValues.has(browserTimeZone)) {
      extras.push({
        value: browserTimeZone,
        label: `${browserTimeZone.replace(/_/g, ' ')} (Device Local)`,
        region: 'International',
      });
      knownValues.add(browserTimeZone);
    }

    if (timeZone && isValidTimeZone(timeZone) && !knownValues.has(timeZone)) {
      extras.push({
        value: timeZone,
        label: `${timeZone.replace(/_/g, ' ')} (Current)`,
        region: 'International',
      });
    }

    const combined = [...SUPPORTED_TIMEZONES, ...extras];
    return {
      northAmerica: combined.filter((tz) => tz.region === 'US & Canada'),
      international: combined.filter((tz) => tz.region === 'International'),
    };
  }, [browserTimeZone, timeZone]);

  if (!isOpen) return null;

  const tzAbbrev = getTimeZoneAbbreviation(timeZone, nowTick);
  const tzOffset = getTimeZoneOffsetLabel(timeZone, nowTick);
  const tzCurrentClock = formatTimeInTimeZone(timeZone, nowTick);
  const isTimeZoneValid = isValidTimeZone(timeZone);

  const getPresetValidationError = (preset: FastShiftPreset): string | null => {
    if (!preset.label.trim()) {
      return 'Shift name is required.';
    }
    const isCustom = preset.label.toLowerCase().includes('custom');
    if (isCustom) return null;
    return validateShiftTimeRange(preset.start, preset.end);
  };

  const presetErrors = presets.map((p) => getPresetValidationError(p));
  const hasValidationErrors = !isTimeZoneValid || presetErrors.some(Boolean);

  const handleFieldChange = (index: number, field: keyof FastShiftPreset, value: string) => {
    setFeedback(null);
    setPresets((prev) => {
      const updated = [...prev];
      const target = { ...updated[index], [field]: value };
      if (field === 'start' || field === 'end') {
        target.display = computePresetDisplay(
          field === 'start' ? value : target.start,
          field === 'end' ? value : target.end
        );
      }
      updated[index] = target;
      return updated;
    });
  };

  const handleAddPreset = () => {
    const newId = `preset-${Date.now()}`;
    const newPreset: FastShiftPreset = {
      id: newId,
      label: 'New Fast Shift',
      start: '12:00',
      end: '16:00',
      icon: '⚡',
      display: '12:00 PM - 4:00 PM'
    };
    setPresets((prev) => [...prev, newPreset]);
  };

  const handleDeletePreset = (index: number) => {
    if (presets.length <= 1) {
      setFeedback({ type: 'error', message: 'You must maintain at least one Fast Shift preset.' });
      return;
    }
    setPresets((prev) => prev.filter((_, i) => i !== index));
  };

  const handleMovePreset = (index: number, direction: 'up' | 'down') => {
    const newIndex = direction === 'up' ? index - 1 : index + 1;
    if (newIndex < 0 || newIndex >= presets.length) return;
    setPresets((prev) => {
      const copy = [...prev];
      const temp = copy[index];
      copy[index] = copy[newIndex];
      copy[newIndex] = temp;
      return copy;
    });
  };

  const handleResetDefaults = async () => {
    if (window.confirm('Are you sure you want to restore the original system default shift presets and timezone?')) {
      setIsSaving(true);
      try {
        const defaults = await fastShiftPresetService.resetSettingsToDefaults();
        setPresets(defaults.presets);
        setTimeZone(defaults.timeZone);
        audioChime.playApprovalChime();
        setFeedback({ type: 'success', message: 'Reset shift presets and booking timezone back to system defaults!' });
        if (onSaved) onSaved(defaults.presets, defaults.timeZone);
      } catch (err: any) {
        setFeedback({ type: 'error', message: err?.message || 'Failed to reset shift presets.' });
      } finally {
        setIsSaving(false);
      }
    }
  };

  const handleSave = async () => {
    if (!isTimeZoneValid) {
      setFeedback({
        type: 'error',
        message: 'Please select a valid default booking timezone before saving.'
      });
      return;
    }

    const firstInvalidIdx = presetErrors.findIndex(Boolean);
    if (firstInvalidIdx !== -1) {
      const badPreset = presets[firstInvalidIdx];
      const label = badPreset?.label?.trim() || `Shift #${firstInvalidIdx + 1}`;
      setFeedback({
        type: 'error',
        message: `${label}: ${presetErrors[firstInvalidIdx]}`
      });
      return;
    }

    setIsSaving(true);
    setFeedback(null);
    try {
      await fastShiftPresetService.savePresets(presets, timeZone);
      audioChime.playApprovalChime();
      setFeedback({
        type: 'success',
        message: `Default shift times & timezone (${tzAbbrev}) updated successfully!`
      });
      if (onSaved) onSaved(presets, timeZone);
      setTimeout(() => {
        onClose();
      }, 600);
    } catch (err: any) {
      console.error('Failed to save shift presets:', err);
      setFeedback({ type: 'error', message: err?.message || 'Error saving presets to database.' });
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-slate-950/70 backdrop-blur-sm animate-in fade-in">
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl shadow-2xl max-w-3xl w-full max-h-[90vh] flex flex-col overflow-hidden text-slate-800 dark:text-slate-100">
        
        {/* Header */}
        <div className="px-6 py-5 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between bg-slate-50 dark:bg-slate-900/80">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-2xl bg-indigo-500/10 text-indigo-600 dark:text-indigo-400 flex items-center justify-center font-bold">
              <Zap className="w-5 h-5 text-indigo-500 fill-indigo-500/20" />
            </div>
            <div>
              <h2 className="text-lg font-bold tracking-tight">Fast Shift Preset Settings</h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Configure default start/end times & 12-hour shortcuts for rapid shift allocation
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-2 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 rounded-xl hover:bg-slate-200/50 dark:hover:bg-slate-800 transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Feedback Message */}
        {feedback && (
          <div className={`mx-6 mt-4 p-3 rounded-xl text-xs font-semibold flex items-center gap-2 ${
            feedback.type === 'success' 
              ? 'bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-200 dark:border-emerald-800 text-emerald-700 dark:text-emerald-300' 
              : 'bg-rose-50 dark:bg-rose-950/50 border border-rose-200 dark:border-rose-800 text-rose-700 dark:text-rose-300'
          }`}>
            <Sparkles className="w-4 h-4 shrink-0" />
            <span>{feedback.message}</span>
          </div>
        )}

        {/* Content Body */}
        <div className="p-6 overflow-y-auto space-y-4 flex-1">
          <div className="p-3.5 rounded-2xl bg-indigo-50/70 dark:bg-indigo-950/30 border border-indigo-100 dark:border-indigo-900/50 text-xs text-indigo-900 dark:text-indigo-200 flex items-start gap-2.5">
            <Info className="w-4 h-4 text-indigo-500 shrink-0 mt-0.5" />
            <div>
              <span className="font-semibold">Live Operational Impact:</span> Changes made here will instantly update the default timezone and 12-hour preset time slots available in the Spot Matrix Schedule, Weekly Roster Calendar, Shift Builder, and Calendar Sync portals.
            </div>
          </div>

          {/* Default Booking Timezone Selector */}
          <div className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700/80 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2.5">
                <div className="w-8 h-8 rounded-xl bg-indigo-500/10 text-indigo-600 dark:text-indigo-400 flex items-center justify-center shrink-0">
                  <Globe className="w-4 h-4" />
                </div>
                <div>
                  <label
                    htmlFor="default-booking-timezone"
                    className="block text-xs font-bold text-slate-900 dark:text-white"
                  >
                    Default Booking Timezone
                  </label>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">
                    Anchors shift times, date rollovers, and calendar exports for multi-location food trucks
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={() => {
                  setFeedback(null);
                  setTimeZone(browserTimeZone);
                }}
                className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl text-[11px] font-semibold bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:border-indigo-400 hover:text-indigo-600 dark:hover:text-indigo-400 transition-colors cursor-pointer"
                title={`Detect device timezone (${browserTimeZone})`}
              >
                <LocateFixed className="w-3.5 h-3.5" />
                <span>Use My Device</span>
              </button>
            </div>

            <div className="flex flex-col sm:flex-row sm:items-center gap-2.5">
              <select
                id="default-booking-timezone"
                value={timeZone}
                onChange={(e) => {
                  setFeedback(null);
                  setTimeZone(e.target.value);
                }}
                className="flex-1 px-3 py-2.5 bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-xl text-xs font-semibold text-slate-900 dark:text-slate-100 focus:outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20"
              >
                <optgroup label="US & Canada">
                  {groupedTimeZones.northAmerica.map((tz) => (
                    <option key={tz.value} value={tz.value}>
                      {tz.label} — {getTimeZoneAbbreviation(tz.value, nowTick)} ({getTimeZoneOffsetLabel(tz.value, nowTick)})
                    </option>
                  ))}
                </optgroup>
                <optgroup label="International">
                  {groupedTimeZones.international.map((tz) => (
                    <option key={tz.value} value={tz.value}>
                      {tz.label} — {getTimeZoneAbbreviation(tz.value, nowTick)} ({getTimeZoneOffsetLabel(tz.value, nowTick)})
                    </option>
                  ))}
                </optgroup>
              </select>

              <div className="flex items-center gap-2 px-3 py-2 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-[11px] font-mono tabular-nums text-slate-700 dark:text-slate-300 shrink-0">
                <Clock className="w-3.5 h-3.5 text-indigo-500 shrink-0" />
                <span className="text-slate-400 font-sans font-medium">Now:</span>
                <span className="font-bold text-slate-900 dark:text-white">{tzCurrentClock}</span>
                <span className="text-[10px] text-slate-400">({tzOffset})</span>
              </div>
            </div>
          </div>

          <div className="space-y-3">
            {presets.map((preset, index) => {
              const isCustom = preset.label.toLowerCase().includes('custom');
              const rowError = presetErrors[index];
              const hasTimeError = !isCustom && Boolean(validateShiftTimeRange(preset.start, preset.end));
              return (
                <div 
                  key={preset.id || index}
                  className={`p-4 rounded-2xl bg-slate-50 dark:bg-slate-800/60 border transition-all space-y-3 ${
                    rowError
                      ? 'border-rose-400 dark:border-rose-700 bg-rose-50/40 dark:bg-rose-950/20'
                      : 'border-slate-200 dark:border-slate-700/80 hover:border-indigo-300 dark:hover:border-indigo-700'
                  }`}
                >
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    
                    {/* Emoji + Label Field */}
                    <div className="flex items-center gap-2.5 flex-1 min-w-[200px]">
                      {/* Icon / Emoji Selector */}
                      <input
                        type="text"
                        value={preset.icon || '⚡'}
                        onChange={(e) => handleFieldChange(index, 'icon', e.target.value)}
                        className="w-10 h-10 text-center text-lg bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-xl focus:outline-none focus:border-indigo-500 font-emoji"
                        title="Preset Emoji Symbol"
                      />

                      {/* Label Input */}
                      <input
                        type="text"
                        value={preset.label}
                        onChange={(e) => handleFieldChange(index, 'label', e.target.value)}
                        placeholder="Preset Name (e.g. Lunch Shift)"
                        className="flex-1 px-3 py-2 bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-xl text-xs font-semibold focus:outline-none focus:border-indigo-500"
                      />
                    </div>

                    {/* Time Settings */}
                    {!isCustom ? (
                      <div className="flex flex-wrap items-center gap-2">
                        <div className="flex items-center gap-2">
                          <div className={`flex items-center gap-1.5 bg-white dark:bg-slate-900 px-3 py-1.5 rounded-xl border ${
                            hasTimeError
                              ? 'border-rose-400 dark:border-rose-600'
                              : 'border-slate-300 dark:border-slate-700'
                          }`}>
                            <Clock className="w-3.5 h-3.5 text-slate-400" />
                            <span className="text-[10px] uppercase font-bold text-slate-400">Start:</span>
                            <input
                              type="time"
                              value={preset.start}
                              onChange={(e) => handleFieldChange(index, 'start', e.target.value)}
                              className="bg-transparent text-xs font-medium font-mono tabular-nums focus:outline-none"
                            />
                          </div>

                          <span className="text-slate-400 font-bold text-xs">-</span>

                          <div className={`flex items-center gap-1.5 bg-white dark:bg-slate-900 px-3 py-1.5 rounded-xl border ${
                            hasTimeError
                              ? 'border-rose-400 dark:border-rose-600'
                              : 'border-slate-300 dark:border-slate-700'
                          }`}>
                            <Clock className="w-3.5 h-3.5 text-slate-400" />
                            <span className="text-[10px] uppercase font-bold text-slate-400">End:</span>
                            <input
                              type="time"
                              value={preset.end}
                              onChange={(e) => handleFieldChange(index, 'end', e.target.value)}
                              className="bg-transparent text-xs font-medium font-mono tabular-nums focus:outline-none"
                            />
                          </div>
                        </div>
                        <span className={`text-[11px] font-black px-2.5 py-1 rounded-lg border font-mono tabular-nums ${
                          hasTimeError
                            ? 'text-rose-700 dark:text-rose-300 bg-rose-50 dark:bg-rose-950/60 border-rose-200 dark:border-rose-800'
                            : 'text-indigo-600 dark:text-indigo-400 bg-indigo-50 dark:bg-indigo-950/50 border-indigo-200 dark:border-indigo-800'
                        }`}>
                          {computePresetDisplay(preset.start, preset.end)} {tzAbbrev}
                        </span>
                      </div>
                    ) : (
                      <div className="px-3 py-1.5 rounded-xl bg-slate-200/60 dark:bg-slate-700/50 text-[11px] font-medium text-slate-500 dark:text-slate-400">
                        Manual time selection at booking time
                      </div>
                    )}

                    {/* Reorder & Action Controls */}
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => handleMovePreset(index, 'up')}
                        disabled={index === 0}
                        className="p-1.5 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 disabled:opacity-30 rounded-lg hover:bg-slate-200/50 dark:hover:bg-slate-700"
                        title="Move Up"
                      >
                        <ChevronUp className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => handleMovePreset(index, 'down')}
                        disabled={index === presets.length - 1}
                        className="p-1.5 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 disabled:opacity-30 rounded-lg hover:bg-slate-200/50 dark:hover:bg-slate-700"
                        title="Move Down"
                      >
                        <ChevronDown className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDeletePreset(index)}
                        className="p-1.5 text-rose-500 hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40 rounded-lg transition-colors ml-1"
                        title="Delete Preset"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>

                  {rowError && (
                    <div className="flex items-center gap-1.5 text-xs font-semibold text-rose-600 dark:text-rose-400">
                      <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                      <span>{rowError}</span>
                    </div>
                  )}

                  {/* 12-Hour Formatted Display Badge & Quick Emoji Bar */}
                  <div className="flex flex-wrap items-center justify-between gap-2 pt-1 border-t border-slate-200/60 dark:border-slate-700/50 text-[11px]">
                    <div className="flex items-center gap-1.5">
                      <span className="text-slate-400">Display Badge (12h format):</span>
                      <span className="px-2.5 py-0.5 rounded-full bg-indigo-50 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-300 font-bold border border-indigo-200/60 dark:border-indigo-800/60">
                        {preset.icon || '⚡'} {preset.label} ({preset.display || computePresetDisplay(preset.start, preset.end)}{!isCustom ? ` ${tzAbbrev}` : ''})
                      </span>
                    </div>

                    <div className="flex items-center gap-1">
                      <span className="text-slate-400 text-[10px]">Emoji:</span>
                      {QUICK_EMOJIS.slice(0, 6).map((emoji) => (
                        <button
                          key={emoji}
                          type="button"
                          onClick={() => handleFieldChange(index, 'icon', emoji)}
                          className={`w-5 h-5 rounded hover:bg-slate-200 dark:hover:bg-slate-700 flex items-center justify-center text-xs ${preset.icon === emoji ? 'bg-indigo-100 dark:bg-indigo-900 border border-indigo-400' : ''}`}
                        >
                          {emoji}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>

          {/* Add Preset Button */}
          <button
            type="button"
            onClick={handleAddPreset}
            className="w-full py-3 border-2 border-dashed border-slate-300 dark:border-slate-700 hover:border-indigo-500 dark:hover:border-indigo-400 rounded-2xl text-xs font-bold text-slate-600 dark:text-slate-300 hover:text-indigo-600 dark:hover:text-indigo-400 hover:bg-indigo-50/50 dark:hover:bg-indigo-950/20 transition-all flex items-center justify-center gap-2"
          >
            <Plus className="w-4 h-4" />
            Add New Fast Shift Preset
          </button>
        </div>

        {/* Footer Actions */}
        <div className="px-6 py-4 border-t border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/80 flex items-center justify-between">
          <button
            type="button"
            onClick={handleResetDefaults}
            disabled={isSaving}
            className="px-4 py-2 rounded-xl border border-slate-300 dark:border-slate-700 hover:bg-slate-200/60 dark:hover:bg-slate-800 text-xs font-semibold text-slate-600 dark:text-slate-300 flex items-center gap-1.5 transition-colors disabled:opacity-50"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            Reset System Defaults
          </button>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              disabled={isSaving}
              className="px-4 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 text-xs font-semibold transition-colors"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={handleSave}
              disabled={isSaving || hasValidationErrors}
              title={hasValidationErrors ? 'Fix invalid shift times before saving' : undefined}
              className="px-5 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-bold shadow-lg shadow-indigo-600/30 flex items-center gap-2 transition-all disabled:opacity-50 disabled:cursor-not-allowed"
            >
              <Save className="w-4 h-4" />
              {isSaving ? 'Saving Presets...' : 'Save Shift Settings'}
            </button>
          </div>
        </div>

      </div>
    </div>
  );
}
