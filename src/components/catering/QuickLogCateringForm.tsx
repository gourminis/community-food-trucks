import React, { useState } from 'react';
import { 
  User, Mail, Phone, Calendar, Users, 
  Tag, FileText, Zap, Save, CheckCircle2, AlertCircle, X, DollarSign, AlertTriangle 
} from 'lucide-react';
import { LiveAddressLookup, AddressSuggestion } from '../common/LiveAddressLookup';
import { SleekDatePicker } from '../common/SleekDatePicker';
import { verifyAddressTaxUnified, UnifiedTaxVerificationResult } from '../../services/unifiedTaxLookupMiddleware';

export interface QuickLogCateringFormProps {
  truckId?: string;
  isOpen?: boolean;
  onClose?: () => void;
  onLeadSuccess?: (leadResult: any) => void;
}

/**
 * QuickLogCateringForm Component
 * Fast-entry CRM form designed for logging incoming phone, email, and live leads.
 * Automatically resolves physical addresses and locks in WA DOR jurisdictional tax codes.
 */
export const QuickLogCateringForm: React.FC<QuickLogCateringFormProps> = ({ 
  truckId, 
  isOpen = true, 
  onClose, 
  onLeadSuccess 
}) => {
  // 1. Structured Form State with Expanded Multi-Column Address Fields
  const [formData, setFormData] = useState({
    client_name: '',
    client_email: '',
    client_phone: '',
    event_date: (() => {
      const d = new Date();
      d.setDate(d.getDate() + 14);
      return d.toISOString().split('T')[0];
    })(),
    event_type: 'Corporate',
    guest_count: 100,
    estimated_budget: '',
    internal_notes: '',
    // Cadastral data points
    street_address: '',
    city: '',
    state: 'WA',
    zip_code: '',
    latitude: undefined as number | undefined,
    longitude: undefined as number | undefined,
    wa_tax_rate_pct: 0,
    location_code: '',
  });

  const [addressSearchQuery, setAddressSearchQuery] = useState('');
  const [resolvedFullAddress, setResolvedFullAddress] = useState('');
  const [taxLookupResult, setTaxLookupResult] = useState<UnifiedTaxVerificationResult | null>(null);
  const [isTaxLookingUp, setIsTaxLookingUp] = useState(false);
  const [isUnverifiedAddress, setIsUnverifiedAddress] = useState(false);
  const [confirmedUnverifiedProceed, setConfirmedUnverifiedProceed] = useState(false);

  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState('');
  const [isSuccess, setIsSuccess] = useState(false);

  if (!isOpen) return null;

  // 2. Address Selection Hook: Unpacks structured multi-column variables and fires Tax Lookup Tool
  const handleAddressSelect = async (addressData: AddressSuggestion) => {
    const fullAddress = addressData.formatted || addressData.displayLabel || addressData.fullAddress || addressData.street || '';
    const unverified = Boolean(addressData.isUnverified);

    setResolvedFullAddress(fullAddress);
    setAddressSearchQuery(fullAddress);
    setIsUnverifiedAddress(unverified);
    if (unverified) {
      setConfirmedUnverifiedProceed(true);
    }

    setFormData((prev) => ({
      ...prev,
      street_address: fullAddress,
      city: addressData.city || prev.city,
      state: addressData.state || prev.state || 'WA',
      zip_code: addressData.zip || prev.zip_code,
      latitude: addressData.lat ?? prev.latitude,
      longitude: (addressData.lng || addressData.lon) ?? prev.longitude,
      wa_tax_rate_pct: addressData.ratePct ?? prev.wa_tax_rate_pct,
      location_code: addressData.locationCode ?? prev.location_code,
    }));

    // Trigger Unified Tax Lookup Tool
    setIsTaxLookingUp(true);
    try {
      const taxRes = await verifyAddressTaxUnified({
        address: fullAddress,
        street: addressData.street,
        city: addressData.city,
        state: addressData.state,
        zip: addressData.zip,
        plus4: addressData.plus4,
        lat: addressData.lat,
        lng: addressData.lng || addressData.lon,
        suggestion: addressData,
      });
      setTaxLookupResult(taxRes);
      if (taxRes && taxRes.verified) {
        setFormData((prev) => ({
          ...prev,
          city: taxRes.city || prev.city,
          state: taxRes.state || prev.state,
          zip_code: taxRes.zipCode || prev.zip_code,
          wa_tax_rate_pct: taxRes.ratePct,
          location_code: taxRes.locationCode,
        }));
      }
    } catch (err) {
      console.warn('[QuickLogCateringForm] Tax lookup failed:', err);
    } finally {
      setIsTaxLookingUp(false);
    }
  };

  const handleAddressChange = (val: string) => {
    setAddressSearchQuery(val);
    setFormData((prev) => ({ ...prev, street_address: val }));
    if (resolvedFullAddress && val !== resolvedFullAddress) {
      setResolvedFullAddress('');
      setTaxLookupResult(null);
    }
  };

  const handleInputChange = (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) => {
    const { name, value } = e.target;
    setFormData((prev) => ({ ...prev, [name]: value }));
  };

  // 3. Network Dispatch: POST /api/catering/quick-log with aligned multi-column parameters
  const handleSubmit = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    setErrorMessage('');

    if (!formData.client_name.trim()) {
      setErrorMessage('Client Name is required.');
      return;
    }
    if (!formData.client_email.trim()) {
      setErrorMessage('Client Email is required.');
      return;
    }
    if (!formData.street_address.trim()) {
      setErrorMessage('Event Location / Service Address is required.');
      return;
    }
    if (isUnverifiedAddress && !confirmedUnverifiedProceed) {
      setErrorMessage('Please confirm that you wish to proceed with this unverified address.');
      return;
    }

    setIsSubmitting(true);

    try {
      const payload = {
        truck_id: truckId,
        client_name: formData.client_name.trim(),
        client_email: formData.client_email.trim(),
        client_phone: formData.client_phone.trim(),
        event_date: formData.event_date,
        event_type: formData.event_type,
        guest_count: Number(formData.guest_count) || 1,
        estimated_budget: formData.estimated_budget ? Number(formData.estimated_budget) : null,
        internal_notes: formData.internal_notes.trim(),
        // Multi-column address data
        street_address: formData.street_address.trim(),
        city: formData.city.trim(),
        state: formData.state.trim(),
        zip_code: formData.zip_code.trim(),
        latitude: formData.latitude,
        longitude: formData.longitude,
        tax_rate_pct: formData.wa_tax_rate_pct,
        location_code: formData.location_code,
      };

      const response = await fetch('/api/catering/quick-log', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });

      if (!response.ok) {
        const errorText = await response.text();
        throw new Error(errorText || `Server responded with HTTP ${response.status}`);
      }

      const result = await response.json();
      setIsSuccess(true);

      setTimeout(() => {
        if (typeof onLeadSuccess === 'function') {
          onLeadSuccess(result);
        }
        if (typeof onClose === 'function') {
          onClose();
        }
      }, 1000);
    } catch (err: any) {
      console.error('[QuickLogCateringForm] Submission failed:', err);
      setErrorMessage(err.message || 'Failed to submit quick-log lead.');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs animate-fadeIn overflow-y-auto">
      <div className="relative w-full max-w-xl bg-white rounded-2xl shadow-2xl border border-slate-100 overflow-hidden my-8">
        {/* Header */}
        <div className="bg-gradient-to-r from-amber-600 to-orange-600 px-6 py-4 text-white flex items-center justify-between">
          <div className="flex items-center space-x-2">
            <div className="p-2 bg-white/10 rounded-lg">
              <Zap className="w-5 h-5 text-amber-200" />
            </div>
            <div>
              <h2 className="text-lg font-bold">Quick-Log Catering Inquiry</h2>
              <p className="text-xs text-amber-100">Direct CRM ingestion with instant tax code resolution</p>
            </div>
          </div>
          {onClose && (
            <button 
              type="button" 
              onClick={onClose} 
              className="p-1 rounded-lg hover:bg-white/20 transition-colors"
            >
              <X className="w-5 h-5" />
            </button>
          )}
        </div>

        {/* Form Body */}
        <form onSubmit={handleSubmit} className="p-6 space-y-4">
          {errorMessage && (
            <div className="p-3 bg-red-50 border border-red-200 rounded-lg flex items-center space-x-2 text-xs text-red-700">
              <AlertCircle className="w-4 h-4 flex-shrink-0" />
              <span>{errorMessage}</span>
            </div>
          )}

          {isSuccess && (
            <div className="p-3 bg-emerald-50 border border-emerald-200 rounded-lg flex items-center space-x-2 text-xs text-emerald-700">
              <CheckCircle2 className="w-4 h-4 flex-shrink-0" />
              <span>Lead logged successfully! Opening pipeline record...</span>
            </div>
          )}

          {/* Client Details Grid */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-slate-700 uppercase tracking-wider mb-1">
                Client / Company Name *
              </label>
              <div className="relative">
                <User className="w-4 h-4 absolute left-3 top-3 text-slate-400" />
                <input
                  type="text"
                  name="client_name"
                  value={formData.client_name}
                  onChange={handleInputChange}
                  placeholder="Acme Corp / Sarah Jenkins"
                  required
                  className="w-full pl-9 pr-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-sm text-slate-900 focus:bg-white focus:ring-2 focus:ring-amber-500 focus:outline-none"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 uppercase tracking-wider mb-1">
                Client Email Address *
              </label>
              <div className="relative">
                <Mail className="w-4 h-4 absolute left-3 top-3 text-slate-400" />
                <input
                  type="email"
                  name="client_email"
                  value={formData.client_email}
                  onChange={handleInputChange}
                  placeholder="sarah@acme.com"
                  required
                  className="w-full pl-9 pr-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-sm text-slate-900 focus:bg-white focus:ring-2 focus:ring-amber-500 focus:outline-none"
                />
              </div>
            </div>
          </div>

          {/* Phone & Date */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-slate-700 uppercase tracking-wider mb-1">
                Direct Phone
              </label>
              <div className="relative">
                <Phone className="w-4 h-4 absolute left-3 top-3 text-slate-400" />
                <input
                  type="tel"
                  name="client_phone"
                  value={formData.client_phone}
                  onChange={handleInputChange}
                  placeholder="(206) 555-0199"
                  className="w-full pl-9 pr-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-sm text-slate-900 focus:bg-white focus:ring-2 focus:ring-amber-500 focus:outline-none"
                />
              </div>
            </div>

            <SleekDatePicker
              label="Target Event Date"
              value={formData.event_date}
              onChange={(val) => setFormData((prev) => ({ ...prev, event_date: val }))}
              placeholder="Select Event Date"
              required
              darkTheme={false}
            />
          </div>

          {/* 
            INTEGRATION POINT: LiveAddressLookup Autocomplete Widget with Unified Tax Integration
          */}
          <div className="pt-1">
            <LiveAddressLookup
              label="Event Location / Service Address *"
              placeholder="Type or paste venue address (Street, City, State, ZIP)"
              required
              value={addressSearchQuery || formData.street_address}
              initialValue={addressSearchQuery || formData.street_address}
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
                  ) : formData.wa_tax_rate_pct > 0 ? (
                    <span className="px-2 py-0.5 rounded bg-emerald-100 text-emerald-800 font-mono font-bold border border-emerald-300 text-[11px]">
                      WA Tax: {formData.wa_tax_rate_pct}%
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
                  id="form-unverified-confirm"
                  checked={confirmedUnverifiedProceed}
                  onChange={(e) => setConfirmedUnverifiedProceed(e.target.checked)}
                  className="mt-0.5 rounded text-amber-600 focus:ring-amber-500 cursor-pointer"
                />
                <label htmlFor="form-unverified-confirm" className="cursor-pointer select-none">
                  <strong className="font-semibold text-amber-900">Confirm Address Accuracy:</strong> I confirm this event location is accurate and wish to proceed with this unverified address.
                </label>
              </div>
            )}
          </div>

          {/* Guest Count & Event Type */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <label className="block text-xs font-semibold text-slate-700 uppercase tracking-wider mb-1">
                Guest Count
              </label>
              <div className="relative">
                <Users className="w-4 h-4 absolute left-3 top-3 text-slate-400" />
                <input
                  type="number"
                  name="guest_count"
                  value={formData.guest_count}
                  onChange={handleInputChange}
                  min="1"
                  max="10000"
                  className="w-full pl-9 pr-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-sm text-slate-900 focus:bg-white focus:ring-2 focus:ring-amber-500 focus:outline-none"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 uppercase tracking-wider mb-1">
                Event Type
              </label>
              <div className="relative">
                <Tag className="w-4 h-4 absolute left-3 top-3 text-slate-400 pointer-events-none" />
                <select
                  name="event_type"
                  value={formData.event_type}
                  onChange={handleInputChange}
                  className="w-full pl-9 pr-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-sm text-slate-900 focus:bg-white focus:ring-2 focus:ring-amber-500 focus:outline-none appearance-none"
                >
                  <option value="Corporate">Corporate Gathering</option>
                  <option value="Wedding">Wedding Reception</option>
                  <option value="Private Party">Private Party</option>
                  <option value="Community Festival">Community Festival</option>
                  <option value="Brewery Pop-Up">Brewery Pop-Up</option>
                  <option value="School / Non-Profit">School / Non-Profit</option>
                </select>
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 uppercase tracking-wider mb-1">
                Estimated Budget
              </label>
              <div className="relative">
                <DollarSign className="w-4 h-4 absolute left-3 top-3 text-slate-400" />
                <input
                  type="number"
                  name="estimated_budget"
                  value={formData.estimated_budget}
                  onChange={handleInputChange}
                  placeholder="2500"
                  className="w-full pl-9 pr-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-sm text-slate-900 focus:bg-white focus:ring-2 focus:ring-amber-500 focus:outline-none"
                />
              </div>
            </div>
          </div>

          {/* Internal Notes */}
          <div>
            <label className="block text-xs font-semibold text-slate-700 uppercase tracking-wider mb-1">
              Internal Intake Notes
            </label>
            <div className="relative">
              <FileText className="w-4 h-4 absolute left-3 top-3 text-slate-400" />
              <textarea
                name="internal_notes"
                value={formData.internal_notes}
                onChange={handleInputChange}
                rows={2}
                placeholder="Caller inquired about gluten-free package options for 120 guests..."
                className="w-full pl-9 pr-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-sm text-slate-900 focus:bg-white focus:ring-2 focus:ring-amber-500 focus:outline-none"
              />
            </div>
          </div>

          {/* Action Buttons */}
          <div className="pt-3 flex items-center justify-end space-x-3 border-t border-slate-100">
            {onClose && (
              <button
                type="button"
                onClick={onClose}
                disabled={isSubmitting}
                className="px-4 py-2 text-sm font-medium text-slate-600 hover:text-slate-800 transition-colors"
              >
                Cancel
              </button>
            )}
            <button
              type="submit"
              disabled={isSubmitting}
              className="inline-flex items-center px-5 py-2.5 bg-gradient-to-r from-amber-600 to-orange-600 text-white rounded-lg text-sm font-semibold shadow-md hover:from-amber-700 hover:to-orange-700 focus:ring-2 focus:ring-amber-500 focus:outline-none transition-all disabled:opacity-50"
            >
              <Save className="w-4 h-4 mr-2" />
              {isSubmitting ? 'Logging Lead...' : 'Save Catering Lead'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

export default QuickLogCateringForm;
