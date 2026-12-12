import React, { useState, useEffect, useMemo } from 'react';
import {
  X,
  MapPin,
  Zap,
  Calendar,
  Clock,
  Users,
  DollarSign,
  User,
  Mail,
  Phone,
  FileText,
  AlertTriangle,
  CheckCircle2,
  Building2,
  Loader2,
  Truck
} from 'lucide-react';
import { Timestamp } from 'firebase/firestore';
import { Location, ManualLead, ManualLeadStatus, Schedule, ShiftSchedule } from '../../types';
import { scheduleService, isDateInPast } from '../../services/scheduleService';
import { bookableSpotService } from '../../services/bookableSpotService';
import { cateringService } from '../../services/cateringService';
import { useAuth } from '../../firebase';

export type QuickAddMode = 'PARKING' | 'LEAD';

interface CalendarQuickAddModalProps {
  isOpen: boolean;
  isoDate: string | null;
  initialMode?: QuickAddMode;
  truckId: string;
  truckName: string;
  ownerId?: string;
  locations: Location[];
  existingDayShifts?: Schedule[];
  onClose: () => void;
  onParkingBookingCreated: (createdSchedule: Schedule, message: string) => void;
  onManualLeadCreated: (createdLead: ManualLead, message: string) => void;
}

const EVENT_TYPE_OPTIONS = [
  'Corporate',
  'Wedding',
  'Private Party',
  'Public Event / Market',
  'Community Festival',
  'Graduation / School',
  'Brewery / Pop-up'
];

const SHIFT_PRESETS = [
  { label: 'Lunch', start: '11:00', end: '14:30' },
  { label: 'Dinner', start: '17:00', end: '20:30' },
  { label: 'All Day', start: '11:00', end: '19:00' }
];

export function CalendarQuickAddModal({
  isOpen,
  isoDate,
  initialMode = 'PARKING',
  truckId,
  truckName,
  ownerId,
  locations,
  existingDayShifts = [],
  onClose,
  onParkingBookingCreated,
  onManualLeadCreated
}: CalendarQuickAddModalProps) {
  const { isSuperAdmin } = useAuth();

  const [mode, setMode] = useState<QuickAddMode>(initialMode);
  const [targetDate, setTargetDate] = useState<string>(isoDate || '');
  const [saving, setSaving] = useState<boolean>(false);
  const [error, setError] = useState<string>('');

  // Parking Booking Form State
  const [parkingSource, setParkingSource] = useState<'CUSTOM' | 'HUB'>('CUSTOM');
  const [customSpotName, setCustomSpotName] = useState<string>('');
  const [customSpotAddress, setCustomSpotAddress] = useState<string>('');
  const [selectedLocationId, setSelectedLocationId] = useState<string>('');
  const [spotNumber, setSpotNumber] = useState<number>(1);
  const [parkingStartTime, setParkingStartTime] = useState<string>('11:00');
  const [parkingEndTime, setParkingEndTime] = useState<string>('14:30');
  const [parkingNotes, setParkingNotes] = useState<string>('');
  const [openHubShifts, setOpenHubShifts] = useState<ShiftSchedule[]>([]);
  const [loadingHubShifts, setLoadingHubShifts] = useState<boolean>(false);
  const [selectedShiftId, setSelectedShiftId] = useState<string>('');
  const [confirmAdminOverride, setConfirmAdminOverride] = useState<boolean>(false);

  // Manual Lead Form State
  const [clientName, setClientName] = useState<string>('');
  const [clientEmail, setClientEmail] = useState<string>('');
  const [clientPhone, setClientPhone] = useState<string>('');
  const [eventType, setEventType] = useState<string>('Corporate');
  const [guestCount, setGuestCount] = useState<number>(75);
  const [budgetEstimate, setBudgetEstimate] = useState<string>('');
  const [leadStartTime, setLeadStartTime] = useState<string>('11:30');
  const [leadEndTime, setLeadEndTime] = useState<string>('14:30');
  const [eventLocation, setEventLocation] = useState<string>('');
  const [leadStatus, setLeadStatus] = useState<ManualLeadStatus>('NEW_LEAD');
  const [leadNotes, setLeadNotes] = useState<string>('');

  const availableLocations = useMemo(() => {
    return locations
      .filter(l => l && l.id && l.name && (isSuperAdmin || (!l.isGhost && l.managerUserId !== 'GHOST_UNCLAIMED')))
      .sort((a, b) => a.name.localeCompare(b.name));
  }, [locations, isSuperAdmin]);

  // Reset form when opened for a new date
  useEffect(() => {
    if (!isOpen || !isoDate) return;
    setTargetDate(isoDate);
    setMode(isDateInPast(isoDate) ? 'LEAD' : initialMode);
    setError('');
    setSaving(false);

    // Reset parking fields
    setParkingSource('CUSTOM');
    setCustomSpotName('');
    setCustomSpotAddress('');
    setSelectedLocationId(availableLocations[0]?.id || '');
    setSpotNumber(1);
    setParkingStartTime('11:00');
    setParkingEndTime('14:30');
    setParkingNotes('');
    setOpenHubShifts([]);
    setSelectedShiftId('');
    setConfirmAdminOverride(false);

    // Reset lead fields
    setClientName('');
    setClientEmail('');
    setClientPhone('');
    setEventType('Corporate');
    setGuestCount(75);
    setBudgetEstimate('');
    setLeadStartTime('11:30');
    setLeadEndTime('14:30');
    setEventLocation('');
    setLeadStatus('NEW_LEAD');
    setLeadNotes('');
  }, [isOpen, isoDate, initialMode]);

  // Close on Escape key
  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !saving) {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, saving, onClose]);

  // Load open coordinator shifts when Hub Location mode is active
  useEffect(() => {
    if (!isOpen || mode !== 'PARKING' || parkingSource !== 'HUB' || !selectedLocationId || !targetDate) {
      return;
    }
    let cancelled = false;
    setLoadingHubShifts(true);
    setOpenHubShifts([]);
    setSelectedShiftId('');

    bookableSpotService
      .getBookableSpotsForDate(selectedLocationId, targetDate)
      .then((shifts) => {
        if (cancelled) return;
        const openOnes = shifts.filter(s => s.isAvailable && s.status === 'available');
        setOpenHubShifts(openOnes);
        if (openOnes.length > 0) {
          const first = openOnes[0];
          setSelectedShiftId(first.id);
          setSpotNumber(Number(first.stallNumber) || 1);
          if (first.startTime) setParkingStartTime(first.startTime);
          if (first.endTime) setParkingEndTime(first.endTime);
        }
      })
      .catch((err) => {
        if (!cancelled) {
          console.warn('[CalendarQuickAddModal] Failed loading open shifts:', err);
        }
      })
      .finally(() => {
        if (!cancelled) setLoadingHubShifts(false);
      });

    return () => {
      cancelled = true;
    };
  }, [isOpen, mode, parkingSource, selectedLocationId, targetDate]);

  if (!isOpen || !isoDate) return null;

  const formattedDate = (() => {
    const dStr = targetDate || isoDate;
    const parsed = new Date(dStr + 'T12:00:00');
    if (isNaN(parsed.getTime())) return dStr;
    return parsed.toLocaleDateString('en-US', {
      weekday: 'long',
      month: 'long',
      day: 'numeric',
      year: 'numeric'
    });
  })();

  const isTargetDatePast = isDateInPast(targetDate);

  const handleSaveParkingBooking = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');

    if (!targetDate) {
      setError('Please select a booking date.');
      return;
    }
    if (isTargetDatePast) {
      setError('Parking bookings cannot be created in the past. Choose today or a future date, or switch to Manual Catering Lead.');
      return;
    }
    if (!parkingStartTime || !parkingEndTime || parkingEndTime <= parkingStartTime) {
      setError('End time must be after start time.');
      return;
    }

    if (parkingSource === 'CUSTOM' && !customSpotName.trim()) {
      setError('Please enter a spot or venue name (e.g., Fremont Brewing Pop-up).');
      return;
    }

    if (parkingSource === 'HUB') {
      if (!selectedLocationId) {
        setError('Please select a hub location or switch to Custom / Off-Platform Spot.');
        return;
      }
      if (openHubShifts.length === 0 && !(isSuperAdmin && confirmAdminOverride)) {
        setError('This hub location has no open coordinator shift on this date. Switch to Custom / Off-Platform Spot to log a manual booking.');
        return;
      }
    }

    setSaving(true);
    try {
      const selectedLoc = parkingSource === 'HUB'
        ? availableLocations.find(l => l.id === selectedLocationId)
        : undefined;
      const matchedShift = parkingSource === 'HUB'
        ? openHubShifts.find(s => s.id === selectedShiftId) || openHubShifts[0]
        : undefined;

      const resolvedEventName =
        parkingSource === 'CUSTOM'
          ? customSpotName.trim()
          : selectedLoc?.name || 'Hub Parking Spot';

      const combinedNotes = [
        parkingSource === 'CUSTOM' && customSpotAddress.trim() ? customSpotAddress.trim() : '',
        parkingNotes.trim()
      ]
        .filter(Boolean)
        .join(' — ');

      const newId = await scheduleService.createSchedule({
        truckId,
        truckName,
        ownerId: ownerId || '',
        locationId: parkingSource === 'HUB' ? selectedLocationId : '',
        date: targetDate,
        startTime: parkingStartTime,
        endTime: parkingEndTime,
        spotNumber: Number(spotNumber) || 1,
        eventName: resolvedEventName,
        notes: combinedNotes,
        status: parkingSource === 'CUSTOM' ? 'confirmed' : 'pending',
        complianceVerified: parkingSource === 'CUSTOM',
        superAdminOverrideConfirmed: Boolean(parkingSource === 'HUB' && isSuperAdmin && confirmAdminOverride),
        ...(matchedShift?.dailyFee !== undefined ? { feeAmount: matchedShift.dailyFee, dailyFee: matchedShift.dailyFee } : {})
      } as any);

      const nowTs = Timestamp.now();
      const createdSchedule: Schedule = {
        id: newId,
        truckId,
        locationId: parkingSource === 'HUB' ? selectedLocationId : '',
        date: targetDate,
        startTime: parkingStartTime,
        endTime: parkingEndTime,
        ownerId: ownerId || '',
        spotNumber: Number(spotNumber) || 1,
        eventName: resolvedEventName,
        notes: combinedNotes,
        status: parkingSource === 'CUSTOM' ? 'confirmed' : 'pending',
        complianceVerified: parkingSource === 'CUSTOM',
        createdAt: nowTs,
        updatedAt: nowTs
      };

      onParkingBookingCreated(
        createdSchedule,
        `Added parking booking "${resolvedEventName}" on ${targetDate} (${parkingStartTime} – ${parkingEndTime}).`
      );
      onClose();
    } catch (err: any) {
      console.error('[CalendarQuickAddModal] Failed creating parking booking:', err);
      setError(err?.message || 'Could not save parking booking to Firestore. Please try again.');
    } finally {
      setSaving(false);
    }
  };

  const handleSaveManualLead = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');

    if (!clientName.trim()) {
      setError('Client or Organization Name is required.');
      return;
    }
    if (!clientEmail.trim()) {
      setError('Client Email is required.');
      return;
    }
    if (!eventLocation.trim()) {
      setError('Event Venue or Address is required.');
      return;
    }
    if (!targetDate) {
      setError('Event Date is required.');
      return;
    }

    setSaving(true);
    try {
      const parsedBudget = budgetEstimate.trim() ? Number(budgetEstimate) : undefined;
      const newLead = await cateringService.saveManualLead({
        truckId,
        clientName: clientName.trim(),
        clientEmail: clientEmail.trim(),
        clientPhone: clientPhone.trim(),
        eventDate: targetDate,
        eventLocation: eventLocation.trim(),
        guestCount: Math.max(1, Number(guestCount) || 50),
        eventType,
        serviceTimeWindow: `${leadStartTime} - ${leadEndTime}`,
        budgetEstimate: parsedBudget && !isNaN(parsedBudget) ? parsedBudget : undefined,
        internalNotes: leadNotes.trim(),
        status: leadStatus,
        leadSource: 'manual'
      });

      onManualLeadCreated(
        newLead,
        `Logged ${leadStatus === 'WON' ? 'confirmed' : 'manual'} catering lead for "${newLead.clientName}" on ${targetDate}.`
      );
      onClose();
    } catch (err: any) {
      console.error('[CalendarQuickAddModal] Failed saving manual lead:', err);
      setError(err?.message || 'Could not save manual lead to Firestore. Please try again.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/60 backdrop-blur-xs overflow-y-auto"
      onClick={() => {
        if (!saving) onClose();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="quick-add-modal-title"
        onClick={(e) => e.stopPropagation()}
        className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl shadow-2xl w-full max-w-lg my-6 overflow-hidden"
      >
        {/* Header */}
        <div className="px-5 py-4 bg-slate-900 text-white border-b border-slate-800 flex items-start justify-between gap-3">
          <div className="min-w-0">
            <div className="flex items-center gap-2 text-xs text-slate-300 font-medium">
              <Calendar className="w-3.5 h-3.5 text-indigo-400 shrink-0" />
              <span className="truncate">{formattedDate}</span>
              <span aria-hidden="true">·</span>
              <span className="inline-flex items-center gap-1 text-amber-300 font-semibold truncate">
                <Truck className="w-3 h-3 shrink-0" />
                {truckName}
              </span>
            </div>
            <h3 id="quick-add-modal-title" className="text-base font-black tracking-tight text-white mt-1">
              Quick Add to Monthly Calendar
            </h3>
          </div>

          <button
            type="button"
            onClick={onClose}
            disabled={saving}
            aria-label="Close Quick Add overlay"
            className="p-1.5 text-slate-400 hover:text-white hover:bg-slate-800 rounded-lg transition-colors cursor-pointer disabled:opacity-40"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Mode Switcher */}
        <div className="px-5 pt-4 pb-2 bg-slate-50 dark:bg-slate-950/60 border-b border-slate-200 dark:border-slate-800">
          <div className="grid grid-cols-2 gap-1.5 p-1 bg-slate-200/70 dark:bg-slate-800 rounded-xl">
            <button
              type="button"
              onClick={() => {
                setMode('PARKING');
                setError('');
              }}
              className={`py-2 px-3 rounded-lg text-xs font-bold transition-all flex items-center justify-center gap-1.5 cursor-pointer whitespace-nowrap ${
                mode === 'PARKING'
                  ? 'bg-indigo-600 text-white shadow-xs'
                  : 'text-slate-700 dark:text-slate-300 hover:text-slate-950 dark:hover:text-white'
              }`}
            >
              <MapPin className="w-3.5 h-3.5 shrink-0" />
              <span>Manual Parking Booking</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setMode('LEAD');
                setError('');
              }}
              className={`py-2 px-3 rounded-lg text-xs font-bold transition-all flex items-center justify-center gap-1.5 cursor-pointer whitespace-nowrap ${
                mode === 'LEAD'
                  ? 'bg-amber-500 text-slate-950 font-extrabold shadow-xs'
                  : 'text-slate-700 dark:text-slate-300 hover:text-slate-950 dark:hover:text-white'
              }`}
            >
              <Zap className="w-3.5 h-3.5 shrink-0" />
              <span>Manual Catering Lead</span>
            </button>
          </div>
        </div>

        {/* Body */}
        <div className="p-5 max-h-[75vh] overflow-y-auto space-y-4">
          {error && (
            <div className="p-3 rounded-xl bg-rose-50 dark:bg-rose-950/50 border border-rose-200 dark:border-rose-800 text-rose-800 dark:text-rose-200 text-xs font-semibold flex items-start gap-2">
              <AlertTriangle className="w-4 h-4 text-rose-600 dark:text-rose-400 shrink-0 mt-0.5" />
              <span>{error}</span>
            </div>
          )}

          {existingDayShifts.length > 0 && (
            <div className="p-2.5 rounded-xl bg-amber-50/80 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800/60 text-amber-900 dark:text-amber-200 text-[11px] flex items-center gap-2">
              <Clock className="w-3.5 h-3.5 text-amber-600 shrink-0" />
              <span>
                You already have <strong>{existingDayShifts.length}</strong> parking booking{existingDayShifts.length > 1 ? 's' : ''} on this date. Check times to avoid overlap.
              </span>
            </div>
          )}

          {mode === 'PARKING' ? (
            <form onSubmit={handleSaveParkingBooking} className="space-y-4">
              {isTargetDatePast && (
                <div className="p-3 rounded-xl bg-amber-50 border border-amber-200 text-amber-900 text-xs font-medium flex items-start gap-2">
                  <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                  <span>
                    Selected date ({targetDate}) is in the past. Choose today or a future date below to create a parking booking, or switch to <strong>Manual Catering Lead</strong>.
                  </span>
                </div>
              )}

              {/* Source Switcher: Custom Spot vs Hub Location */}
              <div>
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1.5">
                  Parking Location Source
                </label>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setParkingSource('CUSTOM');
                      setError('');
                    }}
                    className={`p-2.5 rounded-xl border text-left transition-colors cursor-pointer ${
                      parkingSource === 'CUSTOM'
                        ? 'bg-indigo-50 dark:bg-indigo-950/60 border-indigo-500 text-indigo-950 dark:text-indigo-100'
                        : 'bg-white dark:bg-slate-800/60 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-50'
                    }`}
                  >
                    <div className="text-xs font-bold flex items-center gap-1.5">
                      <MapPin className="w-3.5 h-3.5 text-indigo-600 dark:text-indigo-400 shrink-0" />
                      <span>Custom / Street Spot</span>
                    </div>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                      Brewery, market, or private lot
                    </p>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setParkingSource('HUB');
                      setError('');
                    }}
                    className={`p-2.5 rounded-xl border text-left transition-colors cursor-pointer ${
                      parkingSource === 'HUB'
                        ? 'bg-indigo-50 dark:bg-indigo-950/60 border-indigo-500 text-indigo-950 dark:text-indigo-100'
                        : 'bg-white dark:bg-slate-800/60 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-50'
                    }`}
                  >
                    <div className="text-xs font-bold flex items-center gap-1.5">
                      <Building2 className="w-3.5 h-3.5 text-indigo-600 dark:text-indigo-400 shrink-0" />
                      <span>Platform Hub Shift</span>
                    </div>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                      Request an open hub stall
                    </p>
                  </button>
                </div>
              </div>

              {parkingSource === 'CUSTOM' ? (
                <div className="space-y-3">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                      Spot / Venue Name <span className="text-rose-500">*</span>
                    </label>
                    <input
                      type="text"
                      required
                      placeholder="e.g. Fremont Brewing Courtyard or Ballard Farmers Market"
                      value={customSpotName}
                      onChange={(e) => setCustomSpotName(e.target.value)}
                      className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-sm text-slate-900 dark:text-white focus:bg-white dark:focus:bg-slate-900 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                      Street Address
                    </label>
                    <input
                      type="text"
                      placeholder="e.g. 1050 N 34th St, Seattle, WA"
                      value={customSpotAddress}
                      onChange={(e) => setCustomSpotAddress(e.target.value)}
                      className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-sm text-slate-900 dark:text-white focus:bg-white dark:focus:bg-slate-900 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                    />
                  </div>
                </div>
              ) : (
                <div className="space-y-3">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                      Managed Hub Location <span className="text-rose-500">*</span>
                    </label>
                    <select
                      value={selectedLocationId}
                      onChange={(e) => setSelectedLocationId(e.target.value)}
                      className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-indigo-500"
                    >
                      {availableLocations.length === 0 ? (
                        <option value="">No hub locations available</option>
                      ) : (
                        availableLocations.map(loc => (
                          <option key={loc.id} value={loc.id}>
                            {loc.name}{loc.city ? ` (${loc.city})` : ''}
                          </option>
                        ))
                      )}
                    </select>
                  </div>

                  {loadingHubShifts ? (
                    <div className="flex items-center gap-2 text-xs text-slate-500 py-1">
                      <Loader2 className="w-3.5 h-3.5 animate-spin text-indigo-600" />
                      <span>Checking open coordinator shifts for {targetDate}...</span>
                    </div>
                  ) : openHubShifts.length > 0 ? (
                    <div className="space-y-1.5">
                      <span className="block text-[11px] font-semibold text-emerald-700 dark:text-emerald-400">
                        {openHubShifts.length} open coordinator shift{openHubShifts.length > 1 ? 's' : ''} available:
                      </span>
                      <div className="flex flex-wrap gap-1.5">
                        {openHubShifts.map(sh => {
                          const isChosen = selectedShiftId === sh.id;
                          return (
                            <button
                              key={sh.id}
                              type="button"
                              onClick={() => {
                                setSelectedShiftId(sh.id);
                                setSpotNumber(Number(sh.stallNumber) || 1);
                                if (sh.startTime) setParkingStartTime(sh.startTime);
                                if (sh.endTime) setParkingEndTime(sh.endTime);
                              }}
                              className={`px-2.5 py-1.5 rounded-lg text-xs font-bold border transition-colors cursor-pointer font-mono tabular-nums ${
                                isChosen
                                  ? 'bg-indigo-600 text-white border-indigo-600'
                                  : 'bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 border-slate-200 dark:border-slate-700 hover:bg-indigo-50'
                              }`}
                            >
                              Spot #{sh.stallNumber} · {sh.startTime}–{sh.endTime}
                              {sh.dailyFee !== undefined ? ` ($${sh.dailyFee})` : ''}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  ) : (
                    <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 text-xs text-slate-600 dark:text-slate-300 space-y-2">
                      <p>
                        No coordinator shift is open at this hub on <strong className="font-mono">{targetDate}</strong>.
                      </p>
                      <div className="flex flex-wrap items-center gap-2">
                        <button
                          type="button"
                          onClick={() => {
                            setParkingSource('CUSTOM');
                            setError('');
                          }}
                          className="px-2.5 py-1 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white font-bold text-[11px] cursor-pointer whitespace-nowrap"
                        >
                          Switch to Custom / Street Spot
                        </button>
                        {isSuperAdmin && (
                          <label className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-amber-700 dark:text-amber-300 cursor-pointer">
                            <input
                              type="checkbox"
                              checked={confirmAdminOverride}
                              onChange={(e) => setConfirmAdminOverride(e.target.checked)}
                              className="rounded text-amber-600 focus:ring-amber-500"
                            />
                            <span>Super Admin Override</span>
                          </label>
                        )}
                      </div>
                    </div>
                  )}
                </div>
              )}

              {/* Date, Time Window & Spot # */}
              <div className="space-y-2.5 pt-1">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-slate-700 dark:text-slate-300">Date &amp; Service Hours</span>
                  <div className="flex items-center gap-1">
                    {SHIFT_PRESETS.map(p => (
                      <button
                        key={p.label}
                        type="button"
                        onClick={() => {
                          setParkingStartTime(p.start);
                          setParkingEndTime(p.end);
                        }}
                        className="px-2 py-0.5 rounded-md bg-slate-100 dark:bg-slate-800 hover:bg-indigo-100 dark:hover:bg-indigo-900/50 text-[11px] font-semibold text-slate-700 dark:text-slate-300 transition-colors cursor-pointer whitespace-nowrap"
                      >
                        {p.label}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-500 dark:text-slate-400 mb-1">
                      Date
                    </label>
                    <input
                      type="date"
                      required
                      value={targetDate}
                      onChange={(e) => setTargetDate(e.target.value)}
                      className="w-full px-2.5 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-xs font-mono tabular-nums text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-indigo-500"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-500 dark:text-slate-400 mb-1">
                      Start Time
                    </label>
                    <input
                      type="time"
                      required
                      value={parkingStartTime}
                      onChange={(e) => setParkingStartTime(e.target.value)}
                      className="w-full px-2.5 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-xs font-mono tabular-nums text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-indigo-500"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-500 dark:text-slate-400 mb-1">
                      End Time
                    </label>
                    <input
                      type="time"
                      required
                      value={parkingEndTime}
                      onChange={(e) => setParkingEndTime(e.target.value)}
                      className="w-full px-2.5 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-xs font-mono tabular-nums text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-indigo-500"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-3 gap-2.5">
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-500 dark:text-slate-400 mb-1">
                      Spot / Bay #
                    </label>
                    <input
                      type="number"
                      min={1}
                      max={50}
                      value={spotNumber}
                      onChange={(e) => setSpotNumber(Math.max(1, parseInt(e.target.value, 10) || 1))}
                      className="w-full px-2.5 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-xs font-mono tabular-nums text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-indigo-500"
                    />
                  </div>
                  <div className="col-span-2">
                    <label className="block text-[11px] font-semibold text-slate-500 dark:text-slate-400 mb-1">
                      Notes (Optional)
                    </label>
                    <input
                      type="text"
                      placeholder="Generator rules, load-in gate, contact..."
                      value={parkingNotes}
                      onChange={(e) => setParkingNotes(e.target.value)}
                      className="w-full px-2.5 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-xs text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-indigo-500"
                    />
                  </div>
                </div>
              </div>

              {/* Footer Actions */}
              <div className="pt-3 border-t border-slate-200 dark:border-slate-800 flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={onClose}
                  disabled={saving}
                  className="px-4 py-2 rounded-xl text-xs font-semibold text-slate-700 dark:text-slate-300 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 transition-colors cursor-pointer whitespace-nowrap"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving || isTargetDatePast}
                  className="px-4 py-2 rounded-xl text-xs font-bold text-white bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 transition-colors inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap shadow-xs"
                >
                  {saving ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <CheckCircle2 className="w-3.5 h-3.5" />}
                  <span>{saving ? 'Saving Booking...' : 'Add Parking Booking'}</span>
                </button>
              </div>
            </form>
          ) : (
            <form onSubmit={handleSaveManualLead} className="space-y-3.5">
              {/* Client Contact */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="sm:col-span-2">
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Client / Organization Name <span className="text-rose-500">*</span>
                  </label>
                  <div className="relative">
                    <input
                      type="text"
                      required
                      placeholder="e.g. Apex BioTech Team Lunch or Sarah Vance"
                      value={clientName}
                      onChange={(e) => setClientName(e.target.value)}
                      className="w-full pl-8 pr-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-sm text-slate-900 dark:text-white focus:bg-white dark:focus:bg-slate-900 focus:outline-none focus:ring-2 focus:ring-amber-500"
                    />
                    <User className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-2.5" />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Email <span className="text-rose-500">*</span>
                  </label>
                  <div className="relative">
                    <input
                      type="email"
                      required
                      placeholder="client@company.com"
                      value={clientEmail}
                      onChange={(e) => setClientEmail(e.target.value)}
                      className="w-full pl-8 pr-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-xs text-slate-900 dark:text-white focus:bg-white dark:focus:bg-slate-900 focus:outline-none focus:ring-2 focus:ring-amber-500"
                    />
                    <Mail className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-2.5" />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Phone
                  </label>
                  <div className="relative">
                    <input
                      type="tel"
                      placeholder="(206) 555-0148"
                      value={clientPhone}
                      onChange={(e) => setClientPhone(e.target.value)}
                      className="w-full pl-8 pr-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-xs text-slate-900 dark:text-white focus:bg-white dark:focus:bg-slate-900 focus:outline-none focus:ring-2 focus:ring-amber-500"
                    />
                    <Phone className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-2.5" />
                  </div>
                </div>
              </div>

              {/* Event Logistics */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                <div>
                  <label className="block text-[11px] font-semibold text-slate-500 dark:text-slate-400 mb-1">
                    Event Date <span className="text-rose-500">*</span>
                  </label>
                  <input
                    type="date"
                    required
                    value={targetDate}
                    onChange={(e) => setTargetDate(e.target.value)}
                    className="w-full px-2.5 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-xs font-mono tabular-nums text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-amber-500"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-slate-500 dark:text-slate-400 mb-1">
                    Start Time
                  </label>
                  <input
                    type="time"
                    value={leadStartTime}
                    onChange={(e) => setLeadStartTime(e.target.value)}
                    className="w-full px-2.5 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-xs font-mono tabular-nums text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-amber-500"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-slate-500 dark:text-slate-400 mb-1">
                    End Time
                  </label>
                  <input
                    type="time"
                    value={leadEndTime}
                    onChange={(e) => setLeadEndTime(e.target.value)}
                    className="w-full px-2.5 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-xs font-mono tabular-nums text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-amber-500"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                <div>
                  <label className="block text-[11px] font-semibold text-slate-500 dark:text-slate-400 mb-1">
                    Event Type
                  </label>
                  <select
                    value={eventType}
                    onChange={(e) => setEventType(e.target.value)}
                    className="w-full px-2.5 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-xs text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-amber-500"
                  >
                    {EVENT_TYPE_OPTIONS.map(opt => (
                      <option key={opt} value={opt}>{opt}</option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-[11px] font-semibold text-slate-500 dark:text-slate-400 mb-1">
                    Est. Guests
                  </label>
                  <div className="relative">
                    <input
                      type="number"
                      min={1}
                      value={guestCount}
                      onChange={(e) => setGuestCount(Math.max(1, parseInt(e.target.value, 10) || 1))}
                      className="w-full pl-7 pr-2.5 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-xs font-mono tabular-nums text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-amber-500"
                    />
                    <Users className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-2.5" />
                  </div>
                </div>

                <div>
                  <label className="block text-[11px] font-semibold text-slate-500 dark:text-slate-400 mb-1">
                    Est. Value ($)
                  </label>
                  <div className="relative">
                    <input
                      type="number"
                      min={0}
                      placeholder="Auto"
                      value={budgetEstimate}
                      onChange={(e) => setBudgetEstimate(e.target.value)}
                      className="w-full pl-7 pr-2.5 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-xs font-mono tabular-nums text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-amber-500"
                    />
                    <DollarSign className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-2.5" />
                  </div>
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Event Venue / Service Address <span className="text-rose-500">*</span>
                </label>
                <div className="relative">
                  <input
                    type="text"
                    required
                    placeholder="e.g. 1200 Westlake Ave N, Seattle, WA"
                    value={eventLocation}
                    onChange={(e) => setEventLocation(e.target.value)}
                    className="w-full pl-8 pr-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-xs text-slate-900 dark:text-white focus:bg-white dark:focus:bg-slate-900 focus:outline-none focus:ring-2 focus:ring-amber-500"
                  />
                  <MapPin className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-2.5" />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <div>
                  <label className="block text-[11px] font-semibold text-slate-500 dark:text-slate-400 mb-1">
                    Initial Status
                  </label>
                  <select
                    value={leadStatus}
                    onChange={(e) => setLeadStatus(e.target.value as ManualLeadStatus)}
                    className="w-full px-2.5 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-xs font-semibold text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-amber-500"
                  >
                    <option value="NEW_LEAD">Pending Inquiry (Needs Quote)</option>
                    <option value="QUOTE_SENT">Quote Sent (Awaiting Approval)</option>
                    <option value="WON">Accepted &amp; Booked</option>
                  </select>
                </div>

                <div>
                  <label className="block text-[11px] font-semibold text-slate-500 dark:text-slate-400 mb-1">
                    Notes / Dietary
                  </label>
                  <div className="relative">
                    <input
                      type="text"
                      placeholder="Menu requests, dietary notes..."
                      value={leadNotes}
                      onChange={(e) => setLeadNotes(e.target.value)}
                      className="w-full pl-8 pr-2.5 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-xs text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-amber-500"
                    />
                    <FileText className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-2.5" />
                  </div>
                </div>
              </div>

              {/* Footer Actions */}
              <div className="pt-3 border-t border-slate-200 dark:border-slate-800 flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={onClose}
                  disabled={saving}
                  className="px-4 py-2 rounded-xl text-xs font-semibold text-slate-700 dark:text-slate-300 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 transition-colors cursor-pointer whitespace-nowrap"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="px-4 py-2 rounded-xl text-xs font-extrabold text-slate-950 bg-amber-500 hover:bg-amber-400 disabled:opacity-50 transition-colors inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap shadow-xs"
                >
                  {saving ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Zap className="w-3.5 h-3.5" />}
                  <span>{saving ? 'Saving Lead...' : 'Save Catering Lead'}</span>
                </button>
              </div>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}
