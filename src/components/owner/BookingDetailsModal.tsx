import React, { useState, useEffect, useMemo } from 'react';
import { 
  X, 
  Calendar, 
  Clock, 
  MapPin, 
  Phone, 
  Mail, 
  User, 
  FileText, 
  CheckCircle, 
  Clock3, 
  AlertTriangle, 
  XCircle, 
  Share2, 
  Edit2, 
  Trash2, 
  Navigation, 
  Zap, 
  ShieldCheck, 
  Copy, 
  Check, 
  ExternalLink,
  Save,
  Truck as TruckIcon,
  CalendarPlus,
  Info
} from 'lucide-react';
import { Schedule, Location, Truck } from '../../types';
import { calculateLocalWaDorSalesTax } from '../../services/taxService';
import { LocationInstructionDetail } from './LocationInstructionDetail';
import { Compass } from 'lucide-react';

interface BookingDetailsModalProps {
  isOpen: boolean;
  onClose: () => void;
  booking: Schedule | null;
  location?: Location | null;
  truck?: Truck | null;
  onStatusChange?: (id: string, newStatus: Schedule['status']) => Promise<void> | void;
  onSaveNotes?: (id: string, notes: string, contactUpdates?: {
    contactName?: string;
    contactPhone?: string;
    contactEmail?: string;
    eventName?: string;
  }) => Promise<void> | void;
  onEdit?: (booking: Schedule) => void;
  onDelete?: (id: string) => void;
  onBroadcast?: (id: string) => void;
}

function formatTime12h(timeStr?: string): string {
  if (!timeStr) return '';
  if (timeStr.includes('T')) {
    timeStr = timeStr.split('T')[1].substring(0, 5);
  }
  const parts = timeStr.split(':');
  if (parts.length < 2) return timeStr;
  let hours = parseInt(parts[0], 10);
  const minutes = parts[1];
  if (isNaN(hours)) return timeStr;
  const ampm = hours >= 12 ? 'PM' : 'AM';
  hours = hours % 12 || 12;
  return `${hours}:${minutes} ${ampm}`;
}

function calculateDuration(startTime?: string, endTime?: string): string {
  if (!startTime || !endTime) return '';
  const parseMins = (t: string) => {
    if (t.includes('T')) t = t.split('T')[1].substring(0, 5);
    const [h, m] = t.split(':');
    return (parseInt(h, 10) || 0) * 60 + (parseInt(m, 10) || 0);
  };
  try {
    const startMins = parseMins(startTime);
    const endMins = parseMins(endTime);
    let diff = endMins - startMins;
    if (diff <= 0) diff += 24 * 60;
    const hours = Math.floor(diff / 60);
    const mins = diff % 60;
    if (hours === 0) return `${mins} mins`;
    if (mins === 0) return `${hours} hr${hours > 1 ? 's' : ''}`;
    return `${hours} hr${hours > 1 ? 's' : ''} ${mins}m`;
  } catch {
    return '';
  }
}

export function BookingDetailsModal({
  isOpen,
  onClose,
  booking,
  location,
  truck,
  onStatusChange,
  onSaveNotes,
  onEdit,
  onDelete,
  onBroadcast
}: BookingDetailsModalProps) {
  // 1. All Hooks placed at the absolute top before any conditional returns
  // Editing state for custom notes & contacts
  const [isEditingNotes, setIsEditingNotes] = useState(false);
  const [notesDraft, setNotesDraft] = useState('');
  const [eventNameDraft, setEventNameDraft] = useState('');
  const [contactNameDraft, setContactNameDraft] = useState('');
  const [contactPhoneDraft, setContactPhoneDraft] = useState('');
  const [contactEmailDraft, setContactEmailDraft] = useState('');
  const [isSaving, setIsSaving] = useState(false);
  const [saveSuccess, setSaveSuccess] = useState(false);

  // Copy feedback
  const [copiedPhone, setCopiedPhone] = useState(false);
  const [copiedEmail, setCopiedEmail] = useState(false);
  const [copiedAddress, setCopiedAddress] = useState(false);

  // Tab state: booking details vs full location instruction & dispatch briefing
  const [activeTab, setActiveTab] = useState<'details' | 'instructions'>('details');

  // Native two-step deletion state (sandbox safe: zero window.confirm)
  const [confirmDelete, setConfirmDelete] = useState(false);

  // Resolve accurate Washington State Department of Revenue (WA DOR) destination sales tax details
  const waDorTaxDetails = useMemo(() => {
    if (!location) {
      return {
        jurisdiction: 'Bellevue, King County',
        code: '1704',
        stateRate: 6.5,
        localRate: 3.9,
        combinedRate: 10.4,
      };
    }
    try {
      const result = calculateLocalWaDorSalesTax({
        address: location.address,
        city: location.city,
        zip: location.zipCode,
        amount: 100,
      });
      return {
        jurisdiction: result.city ? `${result.city}, ${result.county || 'King County'}` : (location.taxJurisdictionName || 'Bellevue, King County'),
        code: result.taxCode || location.taxLocationCode || '1704',
        stateRate: result.stateRatePct ?? 6.5,
        localRate: result.cityRatePct && result.countyRatePct ? Number((result.cityRatePct + result.countyRatePct).toFixed(2)) : 3.9,
        combinedRate: result.combinedRatePct ?? (location.taxRatePct || 10.4),
      };
    } catch {
      return {
        jurisdiction: location.taxJurisdictionName || 'Bellevue, King County',
        code: location.taxLocationCode || '1704',
        stateRate: 6.5,
        localRate: 3.9,
        combinedRate: location.taxRatePct && location.taxRatePct > 10.1 ? location.taxRatePct : 10.4,
      };
    }
  }, [location]);

  useEffect(() => {
    if (booking) {
      setNotesDraft(booking.notes || '');
      setEventNameDraft(booking.eventName || '');
      setContactNameDraft(booking.contactName || location?.contactName || '');
      setContactPhoneDraft(booking.contactPhone || location?.contactPhone || '');
      setContactEmailDraft(booking.contactEmail || (location as any)?.contactEmail || '');
      setIsEditingNotes(false);
      setSaveSuccess(false);
      setConfirmDelete(false);
    }
  }, [booking, location]);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    if (isOpen) {
      window.addEventListener('keydown', handleKeyDown);
    }
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

  // 2. Early return AFTER all hooks
  if (!isOpen || !booking) return null;

  const effectiveStatus = booking.status || 'confirmed';

  // Derived contact info
  const displayContactName = booking.contactName || location?.contactName || 'On-Site Location Manager';
  const displayContactPhone = booking.contactPhone || location?.contactPhone;
  const displayContactEmail = booking.contactEmail || (location as any)?.contactEmail;

  const handleCopy = (text: string, type: 'phone' | 'email' | 'address') => {
    navigator.clipboard.writeText(text);
    if (type === 'phone') {
      setCopiedPhone(true);
      setTimeout(() => setCopiedPhone(false), 2000);
    } else if (type === 'email') {
      setCopiedEmail(true);
      setTimeout(() => setCopiedEmail(false), 2000);
    } else {
      setCopiedAddress(true);
      setTimeout(() => setCopiedAddress(false), 2000);
    }
  };

  const handleSaveCustomDetails = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!booking || !onSaveNotes) return;
    setIsSaving(true);
    try {
      await onSaveNotes(booking.id, notesDraft.trim(), {
        eventName: eventNameDraft.trim(),
        contactName: contactNameDraft.trim(),
        contactPhone: contactPhoneDraft.trim(),
        contactEmail: contactEmailDraft.trim()
      });
      setIsEditingNotes(false);
      setSaveSuccess(true);
      setTimeout(() => setSaveSuccess(false), 3000);
    } catch (err) {
      console.error('Failed to save booking details:', err);
      alert('Failed to save changes. Please try again.');
    } finally {
      setIsSaving(false);
    }
  };

  // Generate .ics download for this booking
  const handleDownloadIcs = () => {
    if (!booking) return;
    const cleanDate = booking.date.replace(/-/g, '');
    const cleanStart = booking.startTime.replace(/:/g, '') + '00';
    const cleanEnd = booking.endTime.replace(/:/g, '') + '00';
    const locName = location?.name || 'Food Truck Stop';
    const locAddr = location?.address || '';
    const title = booking.eventName || `${truck?.name || 'Food Truck'} at ${locName}`;
    const desc = booking.notes ? booking.notes.replace(/\n/g, '\\n') : `Scheduled stop for ${truck?.name || 'Food Truck'}`;

    const icsContent = [
      'BEGIN:VCALENDAR',
      'VERSION:2.0',
      'PRODID:-//StreetFoodPulse//BookingCalendar//EN',
      'CALSCALE:GREGORIAN',
      'METHOD:PUBLISH',
      'BEGIN:VEVENT',
      `DTSTART:${cleanDate}T${cleanStart}`,
      `DTEND:${cleanDate}T${cleanEnd}`,
      `SUMMARY:${title}`,
      `LOCATION:${locName}, ${locAddr}`,
      `DESCRIPTION:${desc}`,
      'STATUS:CONFIRMED',
      'END:VEVENT',
      'END:VCALENDAR'
    ].join('\r\n');

    const blob = new Blob([icsContent], { type: 'text/calendar;charset=utf-8' });
    const link = document.createElement('a');
    link.href = window.URL.createObjectURL(blob);
    link.setAttribute('download', `${title.replace(/[^a-z0-9]/gi, '_').toLowerCase()}_${booking.date}.ics`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  // Google Maps navigation link
  const mapsUrl = location?.address 
    ? `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(`${location.name ? location.name + ', ' : ''}${location.address}`)}`
    : null;

  // Relative date calculation
  const todayStr = new Date().toISOString().split('T')[0];
  const dateDiff = Math.round((new Date(booking.date + 'T00:00:00').getTime() - new Date(todayStr + 'T00:00:00').getTime()) / (1000 * 60 * 60 * 24));
  let relativeLabel = '';
  if (dateDiff === 0) relativeLabel = 'Today';
  else if (dateDiff === 1) relativeLabel = 'Tomorrow';
  else if (dateDiff === -1) relativeLabel = 'Yesterday';
  else if (dateDiff > 1 && dateDiff <= 7) relativeLabel = `In ${dateDiff} days`;
  else if (dateDiff > 7) relativeLabel = `Upcoming (${booking.date})`;
  else relativeLabel = `Past event (${Math.abs(dateDiff)}d ago)`;

  const durationStr = calculateDuration(booking.startTime, booking.endTime);

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-slate-900/60 backdrop-blur-xs overflow-y-auto">
      <div 
        className="relative w-full max-w-2xl bg-white rounded-2xl shadow-2xl border border-slate-200 overflow-hidden my-auto max-h-[92vh] flex flex-col animate-in fade-in zoom-in-95 duration-150"
        role="dialog"
        aria-modal="true"
      >
        {/* MODAL HEADER */}
        <div className="px-5 sm:px-6 py-4 bg-gradient-to-r from-slate-900 via-indigo-950 to-slate-900 text-white flex items-start justify-between gap-4 border-b border-slate-800 shrink-0">
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-2 flex-wrap mb-1">
              {/* Status Badge */}
              {effectiveStatus === 'pending' && (
                <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-bold bg-amber-400/20 text-amber-300 border border-amber-400/40">
                  <Clock3 className="h-3 w-3" /> Pending Approval
                </span>
              )}
              {effectiveStatus === 'confirmed' && (
                <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-bold bg-emerald-400/20 text-emerald-300 border border-emerald-400/40">
                  <CheckCircle className="h-3 w-3" /> Confirmed Stop
                </span>
              )}
              {effectiveStatus === 'completed' && (
                <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-bold bg-blue-400/20 text-blue-300 border border-blue-400/40">
                  <CheckCircle className="h-3 w-3" /> Service Completed
                </span>
              )}
              {effectiveStatus === 'cancelled' && (
                <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-bold bg-rose-400/20 text-rose-300 border border-rose-400/40">
                  <XCircle className="h-3 w-3" /> Cancelled
                </span>
              )}

              {booking.spotNumber && (
                <span className="inline-flex items-center px-2 py-0.5 rounded-full text-xs font-semibold bg-indigo-500/30 text-indigo-200 border border-indigo-400/30">
                  Parking Spot #{booking.spotNumber}
                </span>
              )}

              <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-medium bg-slate-800 text-slate-300">
                {relativeLabel}
              </span>
            </div>

            <h3 className="text-xl font-bold text-white truncate tracking-tight">
              {booking.eventName || location?.name || 'Scheduled Food Truck Stop'}
            </h3>

            <div className="flex items-center gap-2 text-xs text-slate-300 mt-1">
              <span className="flex items-center gap-1 font-medium text-amber-300">
                <TruckIcon className="h-3.5 w-3.5" />
                <span>{truck?.name || 'Your Food Truck'}</span>
              </span>
              <span>•</span>
              <span className="truncate">{location?.zone || location?.name || 'Scheduled Hub'}</span>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="p-1.5 text-slate-400 hover:text-white rounded-lg hover:bg-white/10 transition-colors shrink-0"
            title="Close dialog (Esc)"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* NOTIFICATION FEEDBACK BANNER */}
        {saveSuccess && (
          <div className="bg-emerald-50 border-b border-emerald-200 px-5 py-2 text-xs font-semibold text-emerald-800 flex items-center gap-2 shrink-0">
            <Check className="h-4 w-4 text-emerald-600" />
            <span>Booking details and custom notes saved successfully!</span>
          </div>
        )}

        {/* MODAL VIEW TABS */}
        <div className="flex border-b border-slate-200 bg-slate-50 px-5 sm:px-6 shrink-0">
          <button
            type="button"
            onClick={() => setActiveTab('details')}
            className={`py-3 px-4 text-xs font-bold border-b-2 flex items-center gap-2 transition-all cursor-pointer ${
              activeTab === 'details'
                ? 'border-indigo-600 text-indigo-700 bg-white shadow-2xs'
                : 'border-transparent text-slate-500 hover:text-slate-800'
            }`}
          >
            <Calendar className="w-3.5 h-3.5" />
            <span>Stop Overview & Edit</span>
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('instructions')}
            className={`py-3 px-4 text-xs font-bold border-b-2 flex items-center gap-2 transition-all cursor-pointer ${
              activeTab === 'instructions'
                ? 'border-emerald-600 text-emerald-700 bg-white shadow-2xs'
                : 'border-transparent text-slate-500 hover:text-slate-800'
            }`}
          >
            <Compass className="w-3.5 h-3.5 text-emerald-600" />
            <span>📍 Location Briefing & Dispatch Sheet</span>
            <span className="px-1.5 py-0.2 rounded-full text-[10px] font-extrabold bg-emerald-100 text-emerald-800">
              Interactive
            </span>
          </button>
        </div>

        {/* MODAL BODY (SCROLLABLE) */}
        {activeTab === 'instructions' ? (
          <div className="p-5 sm:p-6 overflow-y-auto flex-1 bg-zinc-950 text-zinc-100">
            <LocationInstructionDetail
              locationId={location?.id}
              locationDataOverride={location}
              bookingDataOverride={{
                ...booking,
                targetDate: booking.date,
                targetTimeSlot: `${booking.startTime} - ${booking.endTime}`,
                parkingLocationNumber: booking.spotNumber || 1,
              } as any}
            />
          </div>
        ) : (
          <div className="p-5 sm:p-6 space-y-6 overflow-y-auto flex-1">
          {/* SECTION 1: DATE & TIME HIGHLIGHT CARD */}
          <div className="bg-indigo-50/70 border border-indigo-100 rounded-xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="flex items-start gap-3.5">
              <div className="p-2.5 bg-indigo-600 text-white rounded-xl shadow-xs shrink-0">
                <Calendar className="h-5 w-5" />
              </div>
              <div>
                <p className="text-xs font-bold uppercase tracking-wider text-indigo-900">Date & Operating Hours</p>
                <h4 className="text-base font-bold text-slate-900 mt-0.5">
                  {new Date(booking.date + 'T00:00:00').toLocaleDateString('en-US', {
                    weekday: 'long',
                    month: 'long',
                    day: 'numeric',
                    year: 'numeric'
                  })}
                </h4>
                <div className="flex items-center gap-2 text-xs text-slate-600 mt-1 flex-wrap">
                  <span className="font-semibold text-slate-900 flex items-center gap-1">
                    <Clock className="h-3.5 w-3.5 text-indigo-600" />
                    {formatTime12h(booking.startTime)} – {formatTime12h(booking.endTime)}
                  </span>
                  {durationStr && (
                    <span className="px-2 py-0.5 rounded-full bg-white text-indigo-700 font-semibold border border-indigo-200 text-[11px]">
                      {durationStr} duration
                    </span>
                  )}
                </div>
              </div>
            </div>

            <div className="flex items-center gap-2 self-start sm:self-center">
              <button
                type="button"
                onClick={handleDownloadIcs}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg bg-white border border-indigo-200 text-indigo-700 hover:bg-indigo-50 shadow-xs transition-colors"
                title="Download .ics file to add to Apple Calendar, Outlook, or Google Calendar"
              >
                <CalendarPlus className="h-3.5 w-3.5 text-indigo-600" />
                <span>Add to Calendar</span>
              </button>
            </div>
          </div>

          {/* SECTION 2: LOCATION & SITE DETAILS */}
          <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-3.5 shadow-2xs">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <MapPin className="h-4 w-4 text-indigo-600" />
                <h4 className="text-xs font-bold uppercase tracking-wider text-slate-700">Location & Venue Details</h4>
              </div>
              {mapsUrl && (
                <a
                  href={mapsUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 text-xs font-semibold text-indigo-600 hover:text-indigo-800 hover:underline"
                >
                  <Navigation className="h-3 w-3" />
                  <span>Get Directions</span>
                  <ExternalLink className="h-2.5 w-2.5 opacity-70" />
                </a>
              )}
            </div>

            <div className="bg-slate-50 p-3 rounded-lg border border-slate-200/80">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <h5 className="text-sm font-bold text-slate-900">{location?.name || 'Location Not Specified'}</h5>
                  <p className="text-xs text-slate-600 mt-0.5">{location?.address || 'Address pending verification'}</p>
                  {location?.zone && (
                    <span className="inline-block mt-1 text-[11px] font-medium text-slate-500 bg-slate-200/70 px-2 py-0.5 rounded">
                      Zone: {location.zone}
                    </span>
                  )}
                </div>

                {location?.address && (
                  <button
                    type="button"
                    onClick={() => handleCopy(location.address, 'address')}
                    className="p-1.5 text-slate-400 hover:text-indigo-600 hover:bg-white rounded transition-colors"
                    title="Copy full address"
                  >
                    {copiedAddress ? <Check className="h-4 w-4 text-emerald-600" /> : <Copy className="h-4 w-4" />}
                  </button>
                )}
              </div>
            </div>

            {/* Parking Instructions */}
            {location?.parkingInstructions && (
              <div className="text-xs bg-amber-50/70 border border-amber-200/80 rounded-lg p-2.5 text-amber-900">
                <span className="font-bold flex items-center gap-1 text-amber-800 mb-0.5">
                  <TruckIcon className="h-3.5 w-3.5 text-amber-600" />
                  Parking & Arrival Instructions:
                </span>
                <p className="text-slate-700 leading-relaxed">{location.parkingInstructions}</p>
              </div>
            )}

            {/* Site Amenities Grid */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 pt-1 text-xs">
              <div className="p-2 rounded-lg bg-slate-50 border border-slate-100 flex items-center gap-2">
                <Zap className={`h-4 w-4 ${location?.has50AmpPower ? 'text-amber-500' : 'text-slate-300'}`} />
                <div>
                  <p className="font-semibold text-slate-800">{location?.has50AmpPower ? '50A Power' : 'No 50A Power'}</p>
                  <p className="text-[10px] text-slate-500">Electric Hookup</p>
                </div>
              </div>

              <div className="p-2 rounded-lg bg-slate-50 border border-slate-100 flex items-center gap-2">
                <Zap className={`h-4 w-4 ${location?.has30AmpPower ? 'text-amber-500' : 'text-slate-300'}`} />
                <div>
                  <p className="font-semibold text-slate-800">{location?.has30AmpPower ? '30A Power' : 'No 30A Power'}</p>
                  <p className="text-[10px] text-slate-500">Electric Hookup</p>
                </div>
              </div>

              <div className="p-2 rounded-lg bg-slate-50 border border-slate-100 flex items-center gap-2">
                <ShieldCheck className={`h-4 w-4 ${location?.hasPublicRestroom || location?.hasPrivateRestroom ? 'text-emerald-600' : 'text-slate-300'}`} />
                <div>
                  <p className="font-semibold text-slate-800">
                    {location?.hasPublicRestroom ? 'Public Bathrooms' : location?.hasPrivateRestroom ? 'Private Restroom' : 'No Restrooms'}
                  </p>
                  <p className="text-[10px] text-slate-500">Restroom Access</p>
                </div>
              </div>

              <div className="p-2 rounded-lg bg-slate-50 border border-slate-100 flex items-center gap-2">
                <TruckIcon className="h-4 w-4 text-indigo-500" />
                <div>
                  <p className="font-semibold text-slate-800">{location?.maxTruckCapacity ? `${location.maxTruckCapacity} Trucks` : 'Flexible'}</p>
                  <p className="text-[10px] text-slate-500">Site Capacity</p>
                </div>
              </div>
            </div>

            {/* WA Tax / DOR Compliance info */}
            <div className="text-[11px] text-slate-600 bg-slate-50 p-2.5 rounded-lg border border-slate-200/90 flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-1.5">
                <span className="inline-block w-2 h-2 rounded-full bg-emerald-500 shrink-0"></span>
                <span>
                  WA DOR Location: <strong className="text-slate-800">{waDorTaxDetails.jurisdiction}</strong> (Code: <strong className="text-indigo-700">{waDorTaxDetails.code}</strong>)
                </span>
              </div>
              <div className="flex items-center gap-2">
                <span className="text-[10px] text-slate-500 font-medium hidden sm:inline">
                  (State: {waDorTaxDetails.stateRate}% + Local: {waDorTaxDetails.localRate}%)
                </span>
                <span className="font-bold text-slate-900 bg-emerald-100 text-emerald-900 border border-emerald-300 px-2 py-0.5 rounded text-xs shadow-2xs">
                  Combined Tax Rate: {waDorTaxDetails.combinedRate}%
                </span>
              </div>
            </div>
          </div>

          {/* SECTION 3: ON-SITE CONTACT INFORMATION */}
          <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-3 shadow-2xs">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Phone className="h-4 w-4 text-indigo-600" />
                <h4 className="text-xs font-bold uppercase tracking-wider text-slate-700">Contact Information</h4>
              </div>
              <span className="text-[11px] text-slate-400">On-site manager or event coordinator</span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {/* Contact Person Name */}
              <div className="bg-slate-50 p-3 rounded-lg border border-slate-200/80 flex items-center gap-3">
                <div className="p-2 bg-indigo-100 text-indigo-700 rounded-full shrink-0">
                  <User className="h-4 w-4" />
                </div>
                <div className="min-w-0">
                  <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">Primary Contact</p>
                  <p className="text-xs font-semibold text-slate-900 truncate">
                    {displayContactName}
                  </p>
                </div>
              </div>

              {/* Phone with 1-click Call & Copy */}
              <div className="bg-slate-50 p-3 rounded-lg border border-slate-200/80 flex items-center justify-between gap-2">
                <div className="flex items-center gap-3 min-w-0">
                  <div className="p-2 bg-emerald-100 text-emerald-700 rounded-full shrink-0">
                    <Phone className="h-4 w-4" />
                  </div>
                  <div className="min-w-0">
                    <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">Phone</p>
                    {displayContactPhone ? (
                      <a 
                        href={`tel:${displayContactPhone}`}
                        className="text-xs font-semibold text-indigo-600 hover:text-indigo-800 hover:underline truncate block"
                      >
                        {displayContactPhone}
                      </a>
                    ) : (
                      <span className="text-xs text-slate-400 italic">Not provided</span>
                    )}
                  </div>
                </div>

                {displayContactPhone && (
                  <button
                    type="button"
                    onClick={() => handleCopy(displayContactPhone, 'phone')}
                    className="p-1.5 text-slate-400 hover:text-indigo-600 hover:bg-white rounded transition-colors shrink-0"
                    title="Copy phone number"
                  >
                    {copiedPhone ? <Check className="h-4 w-4 text-emerald-600" /> : <Copy className="h-4 w-4" />}
                  </button>
                )}
              </div>

              {/* Email with 1-click Email & Copy */}
              <div className="bg-slate-50 p-3 rounded-lg border border-slate-200/80 flex items-center justify-between gap-2 sm:col-span-2">
                <div className="flex items-center gap-3 min-w-0">
                  <div className="p-2 bg-blue-100 text-blue-700 rounded-full shrink-0">
                    <Mail className="h-4 w-4" />
                  </div>
                  <div className="min-w-0">
                    <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">Email Address</p>
                    {displayContactEmail ? (
                      <a 
                        href={`mailto:${displayContactEmail}`}
                        className="text-xs font-semibold text-indigo-600 hover:text-indigo-800 hover:underline truncate block"
                      >
                        {displayContactEmail}
                      </a>
                    ) : (
                      <span className="text-xs text-slate-400 italic">Not provided</span>
                    )}
                  </div>
                </div>

                {displayContactEmail && (
                  <button
                    type="button"
                    onClick={() => handleCopy(displayContactEmail, 'email')}
                    className="p-1.5 text-slate-400 hover:text-indigo-600 hover:bg-white rounded transition-colors shrink-0"
                    title="Copy email address"
                  >
                    {copiedEmail ? <Check className="h-4 w-4 text-emerald-600" /> : <Copy className="h-4 w-4" />}
                  </button>
                )}
              </div>
            </div>
          </div>

          {/* SECTION 4: CUSTOM EVENT NOTES & SPECIAL INSTRUCTIONS */}
          <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-3 shadow-2xs">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <FileText className="h-4 w-4 text-indigo-600" />
                <h4 className="text-xs font-bold uppercase tracking-wider text-slate-700">Custom Event Notes & Instructions</h4>
              </div>
              {!isEditingNotes && onSaveNotes && (
                <button
                  type="button"
                  onClick={() => setIsEditingNotes(true)}
                  className="inline-flex items-center gap-1 text-xs font-semibold text-indigo-600 hover:text-indigo-800 hover:underline"
                >
                  <Edit2 className="h-3 w-3" />
                  <span>Edit Notes & Contact</span>
                </button>
              )}
            </div>

            {isEditingNotes ? (
              <form onSubmit={handleSaveCustomDetails} className="space-y-3 bg-slate-50 p-3.5 rounded-lg border border-slate-200">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Custom Event Title / Shift Label</label>
                  <input
                    type="text"
                    value={eventNameDraft}
                    onChange={(e) => setEventNameDraft(e.target.value)}
                    placeholder="e.g. Amazon Bellevue Lunch Rush, Private Tech Catering"
                    className="w-full text-xs px-3 py-2 border border-slate-300 rounded-md bg-white focus:ring-1 focus:ring-indigo-500 focus:outline-none"
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">Contact Name</label>
                    <input
                      type="text"
                      value={contactNameDraft}
                      onChange={(e) => setContactNameDraft(e.target.value)}
                      placeholder="e.g. Sarah Jenkins"
                      className="w-full text-xs px-3 py-1.5 border border-slate-300 rounded-md bg-white focus:ring-1 focus:ring-indigo-500 focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">Contact Phone</label>
                    <input
                      type="tel"
                      value={contactPhoneDraft}
                      onChange={(e) => setContactPhoneDraft(e.target.value)}
                      placeholder="(425) 555-0199"
                      className="w-full text-xs px-3 py-1.5 border border-slate-300 rounded-md bg-white focus:ring-1 focus:ring-indigo-500 focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">Contact Email</label>
                    <input
                      type="email"
                      value={contactEmailDraft}
                      onChange={(e) => setContactEmailDraft(e.target.value)}
                      placeholder="coordinator@venue.com"
                      className="w-full text-xs px-3 py-1.5 border border-slate-300 rounded-md bg-white focus:ring-1 focus:ring-indigo-500 focus:outline-none"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Event Notes & Shift Instructions
                  </label>
                  <textarea
                    rows={3}
                    value={notesDraft}
                    onChange={(e) => setNotesDraft(e.target.value)}
                    placeholder="Enter any notes: special food prep requests, corporate contact name, expected customer count, power cord length, or gate codes..."
                    className="w-full text-xs p-3 border border-slate-300 rounded-md bg-white focus:ring-1 focus:ring-indigo-500 focus:outline-none leading-relaxed"
                  />
                  <p className="text-[10px] text-slate-400 mt-1">
                    Notes will be stored with this booking and synchronized across your team's dashboard.
                  </p>
                </div>

                <div className="flex items-center justify-end gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => {
                      setNotesDraft(booking.notes || '');
                      setEventNameDraft(booking.eventName || '');
                      setIsEditingNotes(false);
                    }}
                    className="px-3 py-1.5 text-xs font-semibold rounded-md border border-slate-300 text-slate-700 hover:bg-slate-100"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={isSaving}
                    className="inline-flex items-center gap-1.5 px-4 py-1.5 text-xs font-semibold rounded-md bg-indigo-600 text-white hover:bg-indigo-700 disabled:opacity-50 shadow-xs"
                  >
                    <Save className="h-3.5 w-3.5" />
                    <span>{isSaving ? 'Saving...' : 'Save Notes'}</span>
                  </button>
                </div>
              </form>
            ) : (
              <div className="bg-slate-50 rounded-lg p-3.5 border border-slate-200/80">
                {booking.notes ? (
                  <p className="text-xs text-slate-800 leading-relaxed whitespace-pre-line font-medium">
                    {booking.notes}
                  </p>
                ) : (
                  <div className="text-xs text-slate-400 italic flex items-center justify-between">
                    <span>No custom event notes recorded for this stop yet.</span>
                    {onSaveNotes && (
                      <button
                        type="button"
                        onClick={() => setIsEditingNotes(true)}
                        className="text-xs text-indigo-600 font-semibold hover:underline not-italic ml-2"
                      >
                        + Add notes
                      </button>
                    )}
                  </div>
                )}
              </div>
            )}
          </div>

          {/* SECTION 5: QUICK STATUS ACTION TOGGLE */}
          {onStatusChange && (
            <div className="bg-slate-50 border border-slate-200 rounded-xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <p className="text-xs font-bold uppercase tracking-wider text-slate-700">Update Booking Status</p>
                <p className="text-xs text-slate-500">Currently marked as <span className="font-semibold text-slate-800 capitalize">{effectiveStatus}</span></p>
              </div>

              <div className="flex items-center gap-2 flex-wrap">
                {effectiveStatus !== 'confirmed' && (
                  <button
                    type="button"
                    onClick={() => onStatusChange(booking.id, 'confirmed')}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white shadow-xs transition-colors"
                  >
                    <CheckCircle className="h-3.5 w-3.5" />
                    <span>Confirm Stop</span>
                  </button>
                )}

                {effectiveStatus !== 'completed' && (
                  <button
                    type="button"
                    onClick={() => onStatusChange(booking.id, 'completed')}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg bg-blue-50 hover:bg-blue-100 text-blue-700 border border-blue-200 transition-colors"
                  >
                    <CheckCircle className="h-3.5 w-3.5 text-blue-600" />
                    <span>Mark Completed</span>
                  </button>
                )}

                {effectiveStatus !== 'pending' && (
                  <button
                    type="button"
                    onClick={() => onStatusChange(booking.id, 'pending')}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium rounded-lg bg-white border border-slate-300 text-slate-700 hover:bg-slate-100 transition-colors"
                  >
                    <span>Set Pending</span>
                  </button>
                )}

                {effectiveStatus !== 'cancelled' && (
                  <button
                    type="button"
                    onClick={async () => {
                      try {
                        await onStatusChange(booking.id, 'cancelled');
                      } catch (error) {
                        console.error("Cancellation Error details:", error);
                      }
                    }}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium rounded-lg bg-rose-50 text-rose-700 border border-rose-200 hover:bg-rose-100 transition-colors"
                  >
                    <span>Cancel Stop</span>
                  </button>
                )}
              </div>
            </div>
          )}
        </div>
        )}

        {/* MODAL FOOTER ACTIONS */}
        <div className="px-5 sm:px-6 py-3.5 bg-slate-50 border-t border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-2">
            {onDelete && (
              confirmDelete ? (
                <div className="flex items-center gap-1.5 p-1 bg-rose-50 border border-rose-200 rounded-lg">
                  <span className="text-[11px] font-bold text-rose-800 pl-1">Delete?</span>
                  <button
                    type="button"
                    onClick={async () => {
                      try {
                        await onDelete(booking.id);
                        onClose();
                      } catch (error) {
                        console.error("Cancellation Error details:", error);
                      }
                    }}
                    className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-bold rounded-md bg-rose-600 hover:bg-rose-700 text-white shadow-xs transition-colors"
                  >
                    <Trash2 className="h-3 w-3" />
                    <span>Confirm Delete</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmDelete(false)}
                    className="px-2 py-1 text-xs font-medium rounded-md bg-white border border-slate-200 text-slate-700 hover:bg-slate-50 transition-colors"
                  >
                    Cancel
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => setConfirmDelete(true)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg text-rose-700 hover:text-rose-900 hover:bg-rose-100/60 transition-colors"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  <span>Delete Stop</span>
                </button>
              )
            )}
          </div>

          <div className="flex items-center gap-2 self-end sm:self-center">
            {onBroadcast && (
              <button
                type="button"
                onClick={() => {
                  onBroadcast(booking.id);
                  onClose();
                }}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-lg bg-purple-50 text-purple-700 border border-purple-200 hover:bg-purple-100 shadow-xs transition-colors"
              >
                <Share2 className="h-3.5 w-3.5" />
                <span>Broadcast Stop</span>
              </button>
            )}

            {onEdit && (
              <button
                type="button"
                onClick={() => {
                  onEdit(booking);
                  onClose();
                }}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-lg bg-indigo-50 text-indigo-700 border border-indigo-200 hover:bg-indigo-100 shadow-xs transition-colors"
              >
                <Edit2 className="h-3.5 w-3.5" />
                <span>Edit Stop</span>
              </button>
            )}

            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-xs font-bold rounded-lg bg-slate-800 text-white hover:bg-slate-900 shadow-xs transition-colors"
            >
              Done
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
