import React, { useState } from 'react';
import { X, User, Mail, Phone, Calendar, MapPin, Users, Tag, FileText, Zap, ArrowRight, Save, CheckCircle2, AlertTriangle } from 'lucide-react';
import { ManualLead, ManualLeadStatus } from '../../types';
import { cateringService } from '../../services/cateringService';
import { LiveAddressLookup, AddressSuggestion } from '../common/LiveAddressLookup';
import { verifyAddressTaxUnified, UnifiedTaxVerificationResult } from '../../services/unifiedTaxLookupMiddleware';

interface QuickLogLeadModalProps {
  truckId: string;
  isOpen: boolean;
  onClose: () => void;
  onLeadCreated?: (lead: ManualLead, openCompilerImmediately: boolean) => void;
}

export function QuickLogLeadModal({ truckId, isOpen, onClose, onLeadCreated }: QuickLogLeadModalProps) {
  const [clientName, setClientName] = useState('');
  const [clientEmail, setClientEmail] = useState('');
  const [clientPhone, setClientPhone] = useState('');
  const [eventDate, setEventDate] = useState(() => {
    const d = new Date();
    d.setDate(d.getDate() + 14);
    return d.toISOString().split('T')[0];
  });
  const [eventLocation, setEventLocation] = useState('');
  const [addressSearchQuery, setAddressSearchQuery] = useState('');
  const [resolvedFullAddress, setResolvedFullAddress] = useState('');
  const [verifiedAddressMeta, setVerifiedAddressMeta] = useState<AddressSuggestion | null>(null);
  const [taxLookupResult, setTaxLookupResult] = useState<UnifiedTaxVerificationResult | null>(null);
  const [isTaxLookingUp, setIsTaxLookingUp] = useState(false);
  const [isUnverifiedAddress, setIsUnverifiedAddress] = useState(false);
  const [confirmedUnverifiedProceed, setConfirmedUnverifiedProceed] = useState(false);
  const [guestCount, setGuestCount] = useState<number>(100);
  const [eventType, setEventType] = useState('Corporate');
  const [internalNotes, setInternalNotes] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  if (!isOpen) return null;

  const handleAddressSelect = async (selectedAddr: AddressSuggestion) => {
    const fullAddress = selectedAddr.formatted || selectedAddr.displayLabel || selectedAddr.fullAddress || selectedAddr.street || '';
    setEventLocation(fullAddress);
    setResolvedFullAddress(fullAddress);
    setAddressSearchQuery(fullAddress);
    setVerifiedAddressMeta(selectedAddr);
    const unverified = Boolean(selectedAddr.isUnverified);
    setIsUnverifiedAddress(unverified);
    if (unverified) {
      setConfirmedUnverifiedProceed(true);
    }

    // Trigger Unified Tax Lookup Tool
    setIsTaxLookingUp(true);
    try {
      const taxRes = await verifyAddressTaxUnified({
        address: fullAddress,
        street: selectedAddr.street,
        city: selectedAddr.city,
        state: selectedAddr.state,
        zip: selectedAddr.zip,
        plus4: selectedAddr.plus4,
        lat: selectedAddr.lat,
        lng: selectedAddr.lng || selectedAddr.lon,
        suggestion: selectedAddr,
      });
      setTaxLookupResult(taxRes);
    } catch (err) {
      console.warn('[QuickLogLeadModal] Tax lookup tool error:', err);
    } finally {
      setIsTaxLookingUp(false);
    }
  };

  const handleAddressChange = (val: string) => {
    setAddressSearchQuery(val);
    setEventLocation(val);
    if (resolvedFullAddress && val !== resolvedFullAddress) {
      setResolvedFullAddress('');
      setTaxLookupResult(null);
    }
  };

  const handleSubmit = async (openCompiler: boolean) => {
    if (!clientName.trim()) {
      setError('Client Name is required');
      return;
    }
    if (!clientEmail.trim()) {
      setError('Client Email is required');
      return;
    }
    const finalLocation = resolvedFullAddress || eventLocation.trim();
    if (!finalLocation) {
      setError('Event Location / Service Address is required');
      return;
    }
    if (isUnverifiedAddress && !confirmedUnverifiedProceed) {
      setError('Please confirm that you wish to proceed with this unverified address.');
      return;
    }

    setSaving(true);
    setError('');

    try {
      const newLead = await cateringService.saveManualLead({
        truckId,
        clientName: clientName.trim(),
        clientEmail: clientEmail.trim(),
        clientPhone: clientPhone.trim(),
        eventDate,
        eventLocation: finalLocation,
        guestCount: Math.max(1, guestCount),
        eventType,
        internalNotes: internalNotes.trim(),
        status: 'NEW_LEAD',
        locationCode: taxLookupResult?.locationCode || verifiedAddressMeta?.locationCode,
        taxRatePct: taxLookupResult?.ratePct ?? verifiedAddressMeta?.ratePct,
        jurisdictionName: taxLookupResult?.jurisdictionName,
        isUnverified: isUnverifiedAddress,
        addressMeta: verifiedAddressMeta,
      });

      if (onLeadCreated) {
        onLeadCreated(newLead, openCompiler);
      }
      onClose();
    } catch (err: any) {
      console.error('Failed to quick-log lead:', err);
      setError(err.message || 'Failed to save lead');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs animate-fadeIn overflow-y-auto">
      <div className="bg-white rounded-2xl shadow-2xl border border-slate-200 w-full max-w-xl my-8 overflow-hidden">
        {/* Header */}
        <div className="bg-slate-900 text-white p-5 flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="p-2 bg-amber-500 text-slate-950 rounded-xl font-bold">
              <Zap className="w-5 h-5" />
            </div>
            <div>
              <h3 className="font-bold text-lg leading-tight">Quick-Log Catering Inquiry</h3>
              <p className="text-xs text-slate-300">Fast CRM Lead Intake for Phone Calls, DMs & Manual Emails</p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 text-slate-400 hover:text-white hover:bg-slate-800 rounded-lg transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Content Form */}
        <div className="p-6 space-y-4 max-h-[80vh] overflow-y-auto">
          {error && (
            <div className="p-3 bg-red-50 border border-red-200 rounded-xl text-red-700 text-xs font-medium">
              {error}
            </div>
          )}

          {/* Client Details */}
          <div className="space-y-3">
            <h4 className="text-xs font-bold text-slate-500 uppercase tracking-wider flex items-center gap-1.5">
              <User className="w-3.5 h-3.5 text-amber-500" />
              Client Contact Information
            </h4>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="col-span-1 sm:col-span-2">
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Client / Organization Name <span className="text-red-500">*</span>
                </label>
                <input
                  type="text"
                  placeholder="e.g. Apex BioTech Corporate Gala or Sarah Vance"
                  value={clientName}
                  onChange={(e) => setClientName(e.target.value)}
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-sm font-medium text-slate-900 focus:bg-white focus:outline-none focus:ring-2 focus:ring-amber-500"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Email Address <span className="text-red-500">*</span>
                </label>
                <div className="relative">
                  <input
                    type="email"
                    placeholder="sarah@company.com"
                    value={clientEmail}
                    onChange={(e) => setClientEmail(e.target.value)}
                    className="w-full pl-9 pr-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-sm font-medium text-slate-900 focus:bg-white focus:outline-none focus:ring-2 focus:ring-amber-500"
                  />
                  <Mail className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Phone Number
                </label>
                <div className="relative">
                  <input
                    type="text"
                    placeholder="(206) 555-0199"
                    value={clientPhone}
                    onChange={(e) => setClientPhone(e.target.value)}
                    className="w-full pl-9 pr-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-sm font-medium text-slate-900 focus:bg-white focus:outline-none focus:ring-2 focus:ring-amber-500"
                  />
                  <Phone className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
                </div>
              </div>
            </div>
          </div>

          {/* Event Logistics */}
          <div className="space-y-3 pt-2 border-t border-slate-100">
            <h4 className="text-xs font-bold text-slate-500 uppercase tracking-wider flex items-center gap-1.5">
              <Calendar className="w-3.5 h-3.5 text-amber-500" />
              Event Logistics & Scale
            </h4>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Event Date
                </label>
                <input
                  type="date"
                  value={eventDate}
                  onChange={(e) => setEventDate(e.target.value)}
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-sm font-medium text-slate-900 focus:bg-white focus:outline-none focus:ring-2 focus:ring-amber-500"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Estimated Headcount
                </label>
                <div className="relative">
                  <input
                    type="number"
                    min="1"
                    value={guestCount}
                    onChange={(e) => setGuestCount(parseInt(e.target.value) || 1)}
                    className="w-full pl-9 pr-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-sm font-medium text-slate-900 focus:bg-white focus:outline-none focus:ring-2 focus:ring-amber-500"
                  />
                  <Users className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Event Type
                </label>
                <select
                  value={eventType}
                  onChange={(e) => setEventType(e.target.value)}
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-sm font-semibold text-slate-900 focus:bg-white focus:outline-none focus:ring-2 focus:ring-amber-500 cursor-pointer"
                >
                  <option value="Corporate">Corporate</option>
                  <option value="Wedding Rehearsal">Wedding Rehearsal</option>
                  <option value="Private Party">Private Party</option>
                  <option value="Public Event">Public Event</option>
                  <option value="Community Gathering">Community Gathering</option>
                  <option value="Other">Other</option>
                </select>
              </div>
            </div>

            {/* Live Address Lookup Component */}
            <div>
              <LiveAddressLookup
                label="Event Location / Service Address *"
                placeholder="Type or paste venue address (Street, City, State, ZIP)"
                required
                value={addressSearchQuery || eventLocation}
                initialValue={addressSearchQuery || eventLocation}
                onChange={handleAddressChange}
                onAddressSelect={handleAddressSelect}
              />

              {/* Exact RFP Verified / Unverified Banner with Tax Lookup Integration */}
              {resolvedFullAddress && (
                <div
                  className={`mt-2.5 p-3 rounded-xl border text-xs flex flex-col sm:flex-row sm:items-center justify-between gap-2 transition-all ${
                    isUnverifiedAddress
                      ? 'bg-amber-50/90 border-amber-300 text-amber-950'
                      : 'bg-emerald-50/80 border-emerald-200 text-slate-800'
                  }`}
                >
                  <div className="flex items-center gap-2 truncate">
                    <span
                      className={`font-bold flex-shrink-0 flex items-center gap-1 ${
                        isUnverifiedAddress ? 'text-amber-800' : 'text-emerald-800'
                      }`}
                    >
                      {isUnverifiedAddress ? (
                        <>
                          <AlertTriangle className="w-3.5 h-3.5 text-amber-600 inline flex-shrink-0" />
                          ⚠️ Unverified Venue Target:
                        </>
                      ) : (
                        <>
                          <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 inline flex-shrink-0" />
                          Verified Venue Target:
                        </>
                      )}
                    </span>
                    <span className="truncate font-mono font-semibold text-slate-900">{resolvedFullAddress}</span>
                  </div>

                  <div className="flex items-center gap-2 flex-shrink-0 self-start sm:self-auto">
                    {isTaxLookingUp ? (
                      <span className="px-2 py-0.5 rounded bg-slate-100 text-slate-600 font-mono text-[11px] animate-pulse">
                        Calculating Tax...
                      </span>
                    ) : taxLookupResult?.verified ? (
                      <div className="flex items-center gap-1.5">
                        <span className="px-2 py-0.5 rounded bg-emerald-100 text-emerald-800 font-mono font-bold border border-emerald-300 text-[11px]">
                          {taxLookupResult.ratePct > 0
                            ? `WA DOR ${taxLookupResult.ratePct}%`
                            : '0% (Out-of-State Exempt)'}
                        </span>
                        {taxLookupResult.locationCode && (
                          <span className="text-slate-500 font-mono text-[10px]">
                            Loc: {taxLookupResult.locationCode}
                          </span>
                        )}
                      </div>
                    ) : verifiedAddressMeta?.ratePct !== undefined && verifiedAddressMeta.ratePct > 0 ? (
                      <span className="px-2 py-0.5 rounded bg-emerald-100 text-emerald-800 font-mono font-bold border border-emerald-300 text-[11px]">
                        WA DOR {verifiedAddressMeta.ratePct}%
                      </span>
                    ) : null}
                  </div>
                </div>
              )}

              {/* Unverified Address Safeguard Confirmation */}
              {isUnverifiedAddress && (
                <div className="mt-2 p-2.5 bg-amber-100/70 border border-amber-300 rounded-xl text-xs text-amber-950 flex items-start gap-2">
                  <input
                    type="checkbox"
                    id="modal-unverified-confirm"
                    checked={confirmedUnverifiedProceed}
                    onChange={(e) => setConfirmedUnverifiedProceed(e.target.checked)}
                    className="mt-0.5 rounded text-amber-600 focus:ring-amber-500 cursor-pointer"
                  />
                  <label htmlFor="modal-unverified-confirm" className="cursor-pointer select-none">
                    <strong className="font-semibold text-amber-900">Confirm Address Accuracy:</strong> I confirm this event location is accurate and wish to proceed with this unverified address.
                  </label>
                </div>
              )}
            </div>
          </div>

          {/* Internal Operator Notes */}
          <div className="pt-2 border-t border-slate-100">
            <label className="block text-xs font-semibold text-slate-700 mb-1 flex items-center justify-between">
              <span className="flex items-center gap-1">
                <FileText className="w-3.5 h-3.5 text-slate-400" />
                Internal Vendor Call / DM Notes
              </span>
              <span className="text-[10px] text-slate-400">Private to operator</span>
            </label>
            <textarea
              rows={2}
              placeholder="e.g. Client requested taco fiesta package + drink bar. Requested gluten-free corn tortilla accommodations."
              value={internalNotes}
              onChange={(e) => setInternalNotes(e.target.value)}
              className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-medium text-slate-900 focus:bg-white focus:outline-none focus:ring-2 focus:ring-amber-500"
            />
          </div>
        </div>

        {/* Footer Actions */}
        <div className="p-4 bg-slate-50 border-t border-slate-200 flex flex-col sm:flex-row items-center justify-between gap-3">
          <button
            type="button"
            onClick={onClose}
            className="w-full sm:w-auto px-4 py-2 text-xs font-semibold text-slate-600 hover:text-slate-900 hover:bg-slate-200 rounded-xl transition-colors"
          >
            Cancel
          </button>

          <div className="w-full sm:w-auto flex items-center gap-2">
            <button
              type="button"
              disabled={saving}
              onClick={() => handleSubmit(false)}
              className="flex-1 sm:flex-none px-4 py-2 bg-white border border-slate-300 hover:bg-slate-100 text-slate-800 text-xs font-bold rounded-xl transition-all shadow-2xs flex items-center justify-center gap-1.5"
            >
              <Save className="w-3.5 h-3.5 text-slate-500" />
              <span>Save Lead Only</span>
            </button>

            <button
              type="button"
              disabled={saving}
              onClick={() => handleSubmit(true)}
              className="flex-1 sm:flex-none px-5 py-2 bg-amber-500 hover:bg-amber-400 text-slate-950 text-xs font-black rounded-xl transition-all shadow-md flex items-center justify-center gap-2"
            >
              <span>Compile Quote Now</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
