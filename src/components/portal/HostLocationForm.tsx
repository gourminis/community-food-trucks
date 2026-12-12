import React, { useState } from 'react';
import { 
  Building2, User, Phone, Mail, MapPin, 
  Sliders, CheckCircle2, AlertCircle, Save 
} from 'lucide-react';
import { LiveAddressLookup } from '../common/LiveAddressLookup';
import { locationService } from '../../services/locationService';
import { useAuth } from '../../firebase';

export interface HostLocationFormProps {
  onSubmitSuccess?: (locationResult: any) => void;
  initialValues?: any;
  onCancel?: () => void;
}

/**
 * HostLocationForm Component
 * Property onboarding form for hosts registering private parking lots, corporate campuses,
 * and event plazas for regular food truck rotation services.
 */
export const HostLocationForm: React.FC<HostLocationFormProps> = ({ 
  onSubmitSuccess, 
  initialValues = null, 
  onCancel 
}) => {
  const { currentUser } = useAuth();
  // 1. Structured Multi-Column Location Form State
  const [formData, setFormData] = useState({
    property_name: initialValues?.name || '',
    contact_name: initialValues?.contactName || '',
    contact_phone: initialValues?.contactPhone || '',
    contact_email: initialValues?.contactEmail || currentUser?.email || '',
    max_truck_capacity: initialValues?.maxTruckCapacity || 4,
    operating_hours: initialValues?.operatingHours || '11:00 AM - 2:30 PM',
    has_50_amp_power: initialValues?.has50AmpPower || false,
    has_30_amp_power: initialValues?.has30AmpPower || true,
    has_restroom_access: initialValues?.hasPublicRestroom || true,
    parking_instructions: initialValues?.parkingInstructions || '',
    // Multi-column address data
    street_address: initialValues?.address || '',
    city: '',
    state: 'WA',
    zip_code: '',
    latitude: initialValues?.latitude || 47.6104,
    longitude: initialValues?.longitude || -122.2007,
    wa_tax_rate_pct: 10.1,
    location_code: '1704',
  });

  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState('');
  const [isSuccess, setIsSuccess] = useState(false);

  // 2. Address Selection Hook
  const handleAddressSelect = (addressData: any) => {
    setFormData((prev) => ({
      ...prev,
      street_address: addressData.street || addressData.fullAddress || '',
      city: addressData.city || prev.city,
      state: addressData.state || 'WA',
      zip_code: addressData.zip || prev.zip_code,
      latitude: addressData.lat ?? prev.latitude,
      longitude: addressData.lng ?? prev.longitude,
      wa_tax_rate_pct: addressData.ratePct ?? prev.wa_tax_rate_pct,
      location_code: addressData.locationCode ?? prev.location_code,
    }));
  };

  const handleInputChange = (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => {
    const target = e.target;
    const name = target.name;
    const value = target.type === 'checkbox' ? (target as HTMLInputElement).checked : target.value;
    setFormData((prev) => ({
      ...prev,
      [name]: value,
    }));
  };

  // 3. Direct Firestore Submission + Server Notification
  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage('');

    if (!formData.property_name.trim()) {
      setErrorMessage('Please provide a Property or Plaza Name.');
      return;
    }
    if (!formData.street_address.trim()) {
      setErrorMessage('Please provide a physical street address.');
      return;
    }
    if (!formData.contact_name.trim()) {
      setErrorMessage('Site contact name is required.');
      return;
    }
    if (!formData.contact_email.trim()) {
      setErrorMessage('A valid contact email address is required.');
      return;
    }

    setIsSubmitting(true);

    try {
      // 1. Submit directly to Firestore collection 'location_applications'
      const appId = await locationService.submitHostLocationApplication({
        propertyName: formData.property_name.trim(),
        contactName: formData.contact_name.trim(),
        contactPhone: formData.contact_phone.trim(),
        contactEmail: formData.contact_email.trim().toLowerCase(),
        streetAddress: formData.street_address.trim(),
        city: formData.city.trim() || 'Bellevue',
        state: formData.state.trim() || 'WA',
        zipCode: formData.zip_code.trim(),
        latitude: Number(formData.latitude) || 47.6104,
        longitude: Number(formData.longitude) || -122.2007,
        maxTruckCapacity: Number(formData.max_truck_capacity) || 4,
        operatingHours: formData.operating_hours.trim(),
        has50AmpPower: Boolean(formData.has_50_amp_power),
        has30AmpPower: Boolean(formData.has_30_amp_power),
        hasPublicRestroom: Boolean(formData.has_restroom_access),
        parkingInstructions: formData.parking_instructions.trim(),
        applicantUid: currentUser?.uid || ''
      });

      // 2. Also dispatch background server ping if server is available
      try {
        await fetch('/api/hosts/location', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            applicationId: appId,
            propertyName: formData.property_name.trim(),
            contactName: formData.contact_name.trim(),
            email: formData.contact_email.trim(),
            phone: formData.contact_phone.trim(),
            address: `${formData.street_address.trim()}, ${formData.city.trim() || 'Bellevue'}, ${formData.state.trim() || 'WA'} ${formData.zip_code.trim()}`,
            parkingSpacesCount: Number(formData.max_truck_capacity)
          }),
        });
      } catch (_) {}

      setIsSuccess(true);

      if (typeof onSubmitSuccess === 'function') {
        onSubmitSuccess({
          id: appId,
          name: formData.property_name.trim(),
          status: 'pending'
        });
      }
    } catch (err: any) {
      console.error('[HostLocationForm] Submission error:', err);
      setErrorMessage(err.message || 'Unable to register location.');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="bg-white rounded-2xl shadow-xl border border-slate-200 overflow-hidden max-w-3xl mx-auto">
      {/* Top Banner */}
      <div className="bg-slate-900 px-6 py-5 text-white flex items-center justify-between">
        <div className="flex items-center space-x-3">
          <div className="p-2.5 bg-blue-600 rounded-xl">
            <Building2 className="w-5 h-5 text-white" />
          </div>
          <div>
            <h2 className="text-lg font-bold">Host Location Registration</h2>
            <p className="text-xs text-slate-400">Onboard private lots, business parks, and plaza rotation sites</p>
          </div>
        </div>
        <span className="px-3 py-1 rounded-full text-xs font-medium bg-blue-900/60 text-blue-300 border border-blue-700/50">
          Partner Portal
        </span>
      </div>

      <form onSubmit={handleSubmit} className="p-6 sm:p-8 space-y-6">
        {errorMessage && (
          <div className="p-3 bg-red-50 border border-red-200 rounded-xl flex items-center space-x-2 text-xs text-red-700">
            <AlertCircle className="w-4 h-4 flex-shrink-0" />
            <span>{errorMessage}</span>
          </div>
        )}

        {isSuccess && (
          <div className="p-4 bg-emerald-50 border border-emerald-200 rounded-xl flex items-center space-x-3 text-sm text-emerald-800">
            <CheckCircle2 className="w-5 h-5 text-emerald-600 flex-shrink-0" />
            <div>
              <p className="font-semibold">Host Property Application Submitted for Review!</p>
              <p className="text-xs text-emerald-700">Your site details have been sent directly to our Super Admin team for review. Upon approval, your account will gain location management access.</p>
            </div>
          </div>
        )}

        {/* Property Identity */}
        <div>
          <label className="block text-xs font-semibold text-slate-700 uppercase tracking-wider mb-1.5">
            Property / Venue Name *
          </label>
          <div className="relative">
            <Building2 className="w-4 h-4 absolute left-3.5 top-3 text-slate-400" />
            <input
              type="text"
              name="property_name"
              value={formData.property_name}
              onChange={handleInputChange}
              placeholder="The Spring District Innovation Plaza"
              required
              className="w-full pl-10 pr-4 py-2.5 bg-slate-50 border border-slate-300 rounded-lg text-sm text-slate-900 focus:bg-white focus:ring-2 focus:ring-blue-500 focus:outline-none"
            />
          </div>
        </div>

        {/* 
          INTEGRATION POINT: LiveAddressLookup Autocomplete 
        */}
        <div className="space-y-3">
          <LiveAddressLookup
            label="Property Physical Street Address"
            required
            value={formData.street_address}
            onAddressSelect={handleAddressSelect}
            placeholder="Type or paste address (e.g., 10201 NE 4th St, Bellevue, WA 98004)"
          />

          {/* 
            MANDATORY READ-ONLY TAILWIND CSS VISUAL CONFIRMATION BLOCK
          */}
          {formData.city && (
            <div className="p-4 bg-slate-50 border border-slate-200 rounded-xl flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-slate-700">
              <div className="flex items-start space-x-3">
                <MapPin className="w-4 h-4 text-blue-600 mt-0.5 flex-shrink-0" />
                <div>
                  <div className="text-xs font-semibold text-slate-900 uppercase tracking-wider">
                    Verified Jurisdictional Location
                  </div>
                  <div className="text-sm font-medium text-slate-800">
                    {formData.street_address}, {formData.city}, {formData.state} {formData.zip_code}
                  </div>
                  <div className="text-xs text-slate-500 mt-0.5">
                    Lat: {Number(formData.latitude).toFixed(4)}, Lng: {Number(formData.longitude).toFixed(4)}
                  </div>
                </div>
              </div>
              <div className="flex items-center space-x-2 self-start sm:self-center">
                <span className="px-2.5 py-1 rounded-md bg-blue-100 text-blue-800 text-xs font-mono font-medium">
                  Loc: {formData.location_code}
                </span>
                <span className="px-2.5 py-1 rounded-md bg-emerald-100 text-emerald-800 text-xs font-mono font-semibold">
                  WA Tax: {formData.wa_tax_rate_pct}%
                </span>
              </div>
            </div>
          )}
        </div>

        {/* Primary Contact Details */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 pt-2">
          <div>
            <label className="block text-xs font-semibold text-slate-700 uppercase tracking-wider mb-1.5">
              Contact Name *
            </label>
            <div className="relative">
              <User className="w-4 h-4 absolute left-3.5 top-3 text-slate-400" />
              <input
                type="text"
                name="contact_name"
                value={formData.contact_name}
                onChange={handleInputChange}
                placeholder="Marcus Vance (Property Mgr)"
                required
                className="w-full pl-10 pr-4 py-2.5 bg-slate-50 border border-slate-300 rounded-lg text-sm text-slate-900 focus:bg-white focus:ring-2 focus:ring-blue-500 focus:outline-none"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 uppercase tracking-wider mb-1.5">
              Contact Phone
            </label>
            <div className="relative">
              <Phone className="w-4 h-4 absolute left-3.5 top-3 text-slate-400" />
              <input
                type="tel"
                name="contact_phone"
                value={formData.contact_phone}
                onChange={handleInputChange}
                placeholder="(425) 555-0142"
                className="w-full pl-10 pr-4 py-2.5 bg-slate-50 border border-slate-300 rounded-lg text-sm text-slate-900 focus:bg-white focus:ring-2 focus:ring-blue-500 focus:outline-none"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 uppercase tracking-wider mb-1.5">
              Contact Email
            </label>
            <div className="relative">
              <Mail className="w-4 h-4 absolute left-3.5 top-3 text-slate-400" />
              <input
                type="email"
                name="contact_email"
                value={formData.contact_email}
                onChange={handleInputChange}
                placeholder="manager@springdistrict.com"
                className="w-full pl-10 pr-4 py-2.5 bg-slate-50 border border-slate-300 rounded-lg text-sm text-slate-900 focus:bg-white focus:ring-2 focus:ring-blue-500 focus:outline-none"
              />
            </div>
          </div>
        </div>

        {/* Capacity and Service Hours */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-semibold text-slate-700 uppercase tracking-wider mb-1.5">
              Simultaneous Truck Capacity
            </label>
            <input
              type="number"
              name="max_truck_capacity"
              value={formData.max_truck_capacity}
              onChange={handleInputChange}
              min="1"
              max="20"
              className="w-full px-4 py-2.5 bg-slate-50 border border-slate-300 rounded-lg text-sm text-slate-900 focus:bg-white focus:ring-2 focus:ring-blue-500 focus:outline-none"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 uppercase tracking-wider mb-1.5">
              Allowed Operating Window
            </label>
            <input
              type="text"
              name="operating_hours"
              value={formData.operating_hours}
              onChange={handleInputChange}
              placeholder="10:30 AM - 2:30 PM & 5:00 PM - 8:30 PM"
              className="w-full px-4 py-2.5 bg-slate-50 border border-slate-300 rounded-lg text-sm text-slate-900 focus:bg-white focus:ring-2 focus:ring-blue-500 focus:outline-none"
            />
          </div>
        </div>

        {/* Electrical & Utility Amenities */}
        <div className="p-4 bg-slate-50 border border-slate-200 rounded-xl space-y-3">
          <div className="text-xs font-semibold text-slate-800 uppercase tracking-wider flex items-center">
            <Sliders className="w-4 h-4 mr-1.5 text-blue-600" />
            On-Site Utilities & Truck Amenities
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <label className="flex items-center space-x-2 text-sm text-slate-700 cursor-pointer">
              <input
                type="checkbox"
                name="has_50_amp_power"
                checked={formData.has_50_amp_power}
                onChange={handleInputChange}
                className="w-4 h-4 text-blue-600 rounded border-slate-300 focus:ring-blue-500"
              />
              <span>50-Amp Shore Power</span>
            </label>

            <label className="flex items-center space-x-2 text-sm text-slate-700 cursor-pointer">
              <input
                type="checkbox"
                name="has_30_amp_power"
                checked={formData.has_30_amp_power}
                onChange={handleInputChange}
                className="w-4 h-4 text-blue-600 rounded border-slate-300 focus:ring-blue-500"
              />
              <span>30-Amp Hookup</span>
            </label>

            <label className="flex items-center space-x-2 text-sm text-slate-700 cursor-pointer">
              <input
                type="checkbox"
                name="has_restroom_access"
                checked={formData.has_restroom_access}
                onChange={handleInputChange}
                className="w-4 h-4 text-blue-600 rounded border-slate-300 focus:ring-blue-500"
              />
              <span>Restroom Access</span>
            </label>
          </div>
        </div>

        {/* Parking & Ingress Instructions */}
        <div>
          <label className="block text-xs font-semibold text-slate-700 uppercase tracking-wider mb-1.5">
            Arrival, Leveling & Ingress Instructions
          </label>
          <textarea
            name="parking_instructions"
            value={formData.parking_instructions}
            onChange={handleInputChange}
            rows={2}
            placeholder="Enter from north gate. Designated food truck stalls 1 through 4 on level asphalt pad."
            className="w-full px-4 py-2.5 bg-slate-50 border border-slate-300 rounded-lg text-sm text-slate-900 focus:bg-white focus:ring-2 focus:ring-blue-500 focus:outline-none"
          />
        </div>

        {/* Submit Buttons */}
        <div className="pt-4 flex items-center justify-end space-x-4 border-t border-slate-200">
          {onCancel && (
            <button
              type="button"
              onClick={onCancel}
              disabled={isSubmitting}
              className="px-5 py-2.5 text-sm font-medium text-slate-600 hover:text-slate-800 transition-colors"
            >
              Cancel
            </button>
          )}
          <button
            type="submit"
            disabled={isSubmitting}
            className="inline-flex items-center px-6 py-2.5 bg-blue-600 text-white rounded-lg text-sm font-semibold shadow-md hover:bg-blue-700 focus:ring-2 focus:ring-blue-500 focus:outline-none transition-all disabled:opacity-50"
          >
            <Save className="w-4 h-4 mr-2" />
            {isSubmitting ? 'Registering...' : 'Register Host Location'}
          </button>
        </div>
      </form>
    </div>
  );
};

export default HostLocationForm;
