import React, { useState, useEffect, useRef } from 'react';
import { 
  MapPin, Copy, Check, ExternalLink, Phone, User, 
  FileText, Upload, Sparkles, Zap, CheckSquare, 
  Clock, ShieldAlert, AlertCircle, RefreshCw, X, Info,
  Compass, ShieldCheck, CheckCircle2, Sliders, ChevronRight, AlertTriangle
} from 'lucide-react';
import { Location, LocationStatus, OperatingZone } from '../../types';
import { LiveAddressLookup, AddressSuggestion } from '../common/LiveAddressLookup';
import { platformSettingsService, INITIAL_OPERATING_ZONES } from '../../services/platformSettingsService';
import { verifyAddressTaxUnified } from '../../services/unifiedTaxLookupMiddleware';

export interface LocationFormData {
  name: string;
  address: string;
  zone: string;
  latitude: number;
  longitude: number;
  maxTruckCapacity: number;
  contactName: string;
  contactPhone: string;
  parkingInstructions: string;
  has50AmpPower: boolean;
  has30AmpPower: boolean;
  hasPublicRestroom: boolean;
  hasPrivateRestroom: boolean;
  operatingHours: string;
  complianceNotes: string;
  status: LocationStatus;
  // Enhanced Tax & CASS Normalization metadata
  taxRatePct?: number;
  taxLocationCode?: string;
  taxJurisdictionName?: string;
  taxVerifiedAt?: string;
  taxVerifiedBy?: string;
  streetLine?: string;
  city?: string;
  state?: string;
  zipCode?: string;
  plus4?: string;
}

interface LocationFormProps {
  initialData?: Partial<Location> | null;
  onSubmit: (data: LocationFormData) => Promise<void> | void;
  onCancel?: () => void;
  isSubmitting?: boolean;
  title?: string;
  submitButtonText?: string;
}

const OPERATING_HOUR_CHIPS = [
  { label: '☀️ Lunch Rush', value: '10:30 AM - 2:30 PM' },
  { label: '🌙 Evening Dinner', value: '4:30 PM - 8:30 PM' },
  { label: '⚡ Dual Peak', value: '10:30 AM - 2:30 PM & 5:00 PM - 8:30 PM' },
  { label: '☕ All-Day Market', value: '08:00 AM - 6:00 PM' }
];

export function LocationForm({
  initialData,
  onSubmit,
  onCancel,
  isSubmitting = false,
  title,
  submitButtonText
}: LocationFormProps) {
  // Operating Zones from dynamic tenant configuration
  const [operatingZones, setOperatingZones] = useState<OperatingZone[]>(INITIAL_OPERATING_ZONES);

  useEffect(() => {
    let isMounted = true;
    platformSettingsService.getOperatingZones().then((zones) => {
      if (isMounted && zones && zones.length > 0) {
        setOperatingZones(zones);
        if (!initialData?.zone) {
          setZone(zones[0].name);
        }
      }
    });
    return () => {
      isMounted = false;
    };
  }, [initialData]);

  // Form States
  const [name, setName] = useState(initialData?.name || '');
  const [address, setAddress] = useState(initialData?.address || '');
  const [zone, setZone] = useState(initialData?.zone || INITIAL_OPERATING_ZONES[0]?.name || 'Primary Operating Zone');
  const [latitude, setLatitude] = useState<number | string>(
    typeof initialData?.latitude === 'number' ? initialData.latitude : (INITIAL_OPERATING_ZONES[0]?.centerLat || 47.6062)
  );
  const [longitude, setLongitude] = useState<number | string>(
    typeof initialData?.longitude === 'number' ? initialData.longitude : (INITIAL_OPERATING_ZONES[0]?.centerLng || -122.3321)
  );
  const [maxTruckCapacity, setMaxTruckCapacity] = useState<number>(
    typeof initialData?.maxTruckCapacity === 'number' ? initialData.maxTruckCapacity : 4
  );
  const [contactName, setContactName] = useState(initialData?.contactName || '');
  const [contactPhone, setContactPhone] = useState(initialData?.contactPhone || '');
  const [parkingInstructions, setParkingInstructions] = useState(
    initialData?.parkingInstructions || ''
  );

  // Amenities
  const [has50AmpPower, setHas50AmpPower] = useState(
    Boolean(initialData?.has50AmpPower ?? initialData?.amenities?.has50AmpPower ?? false)
  );
  const [has30AmpPower, setHas30AmpPower] = useState(
    Boolean(initialData?.has30AmpPower ?? initialData?.amenities?.has30AmpPower ?? true)
  );
  const [hasPublicRestroom, setHasPublicRestroom] = useState(
    Boolean(initialData?.hasPublicRestroom ?? initialData?.amenities?.hasPublicRestroom ?? true)
  );
  const [hasPrivateRestroom, setHasPrivateRestroom] = useState(
    Boolean(initialData?.hasPrivateRestroom ?? initialData?.amenities?.hasPrivateRestroom ?? false)
  );

  // Operational & compliance
  const [operatingHours, setOperatingHours] = useState(
    initialData?.operatingHours || '10:30 AM - 2:30 PM'
  );
  const [complianceNotes, setComplianceNotes] = useState(
    initialData?.complianceNotes || 'Standard Local County Health & Municipal Fire code compliance required.'
  );
  const [status, setStatus] = useState<LocationStatus>(initialData?.status || 'active');
  const [addressMeta, setAddressMeta] = useState<AddressSuggestion | null>(null);

  // Tax Resolution & CASS Normalization State Engine
  const [isVerifyingTax, setIsVerifyingTax] = useState<boolean>(false);
  const [taxVerifiedInfo, setTaxVerifiedInfo] = useState<{
    verified: boolean;
    ratePct?: number;
    locationCode?: string;
    jurisdictionName?: string;
    county?: string;
    city?: string;
    streetLine?: string;
    zipCode?: string;
    plus4?: string;
    verifiedAt?: string;
    verifiedBy?: string;
    error?: string;
  } | null>(() => {
    if (initialData?.taxRatePct && initialData?.taxLocationCode) {
      return {
        verified: true,
        ratePct: initialData.taxRatePct,
        locationCode: initialData.taxLocationCode,
        jurisdictionName: initialData.taxJurisdictionName || 'Verified Statutory Jurisdiction',
        city: initialData.city,
        streetLine: initialData.streetLine,
        zipCode: initialData.zipCode,
        plus4: initialData.plus4,
        verifiedAt: initialData.taxVerifiedAt,
        verifiedBy: initialData.taxVerifiedBy || 'CASS_WA_DOR_LIVE_SYNC',
      };
    }
    return null;
  });

  // UI Feedback states
  const [copiedField, setCopiedField] = useState<string | null>(null);
  const [formError, setFormError] = useState<string>('');
  const fileInputRef = useRef<HTMLInputElement>(null);

  // Live 2-Stage Tax Resolution Hook (CASS Postal Standardization -> WA DOR WebGIS Polygon)
  const verifyAddressTax = async (
    targetAddress: string,
    suggestion?: AddressSuggestion | null,
    coordsOverride?: { lat?: number; lng?: number }
  ) => {
    if (!targetAddress || targetAddress.trim().length < 5) {
      setTaxVerifiedInfo(null);
      return null;
    }

    setIsVerifyingTax(true);
    setFormError('');

    try {
      const effectiveLat = coordsOverride?.lat ?? (typeof latitude === 'number' ? latitude : parseFloat(String(latitude)));
      const effectiveLng = coordsOverride?.lng ?? (typeof longitude === 'number' ? longitude : parseFloat(String(longitude)));

      const unifiedRes = await verifyAddressTaxUnified({
        address: targetAddress,
        suggestion,
        lat: !isNaN(effectiveLat) ? effectiveLat : undefined,
        lng: !isNaN(effectiveLng) ? effectiveLng : undefined,
      });

      if (!unifiedRes.verified && unifiedRes.error) {
        setTaxVerifiedInfo({
          verified: false,
          error: unifiedRes.error,
          streetLine: unifiedRes.streetLine,
          city: unifiedRes.city,
          zipCode: unifiedRes.zipCode,
          plus4: unifiedRes.plus4,
        });
        return { success: false, error: unifiedRes.error };
      }

      const verifiedPayload = {
        verified: true,
        ratePct: unifiedRes.ratePct,
        locationCode: unifiedRes.locationCode,
        jurisdictionName: unifiedRes.jurisdictionName,
        county: unifiedRes.county,
        city: unifiedRes.city,
        streetLine: unifiedRes.streetLine,
        zipCode: unifiedRes.zipCode,
        plus4: unifiedRes.plus4,
        verifiedAt: unifiedRes.verifiedAt,
        verifiedBy: unifiedRes.verifiedBy,
      };

      setTaxVerifiedInfo(verifiedPayload);
      return { success: true, data: verifiedPayload };
    } catch (err: any) {
      const errorMsg = err.message || 'Unable to connect to WA DOR tax calculation service.';
      setTaxVerifiedInfo({
        verified: false,
        error: errorMsg,
      });
      return { success: false, error: errorMsg };
    } finally {
      setIsVerifyingTax(false);
    }
  };

  // Synchronize when initialData updates
  useEffect(() => {
    if (initialData) {
      setName(initialData.name || '');
      setAddress(initialData.address || '');
      setZone(initialData.zone || 'Downtown Bellevue');
      setLatitude(typeof initialData.latitude === 'number' ? initialData.latitude : 47.6101);
      setLongitude(typeof initialData.longitude === 'number' ? initialData.longitude : -122.2015);
      setMaxTruckCapacity(typeof initialData.maxTruckCapacity === 'number' ? initialData.maxTruckCapacity : 4);
      setContactName(initialData.contactName || '');
      setContactPhone(initialData.contactPhone || '');
      setParkingInstructions(initialData.parkingInstructions || '');
      setHas50AmpPower(Boolean(initialData.has50AmpPower ?? initialData.amenities?.has50AmpPower ?? false));
      setHas30AmpPower(Boolean(initialData.has30AmpPower ?? initialData.amenities?.has30AmpPower ?? true));
      setHasPublicRestroom(Boolean(initialData.hasPublicRestroom ?? initialData.amenities?.hasPublicRestroom ?? true));
      setHasPrivateRestroom(Boolean(initialData.hasPrivateRestroom ?? initialData.amenities?.hasPrivateRestroom ?? false));
      setOperatingHours(initialData.operatingHours || '10:30 AM - 2:30 PM');
      setComplianceNotes(initialData.complianceNotes || '');
      setStatus(initialData.status || 'active');
    }
  }, [initialData]);

  // Copy helper
  const copyToClipboard = (text: string, fieldKey: string) => {
    if (!text) return;
    navigator.clipboard.writeText(text);
    setCopiedField(fieldKey);
    setTimeout(() => setCopiedField(null), 2000);
  };

  // Coordinates copy helper
  const copyCoordinates = () => {
    const coords = `${latitude}, ${longitude}`;
    copyToClipboard(coords, 'coordinates');
  };

  // Estimate coordinates based on address autocomplete metadata or geocoding service
  const handleEstimateCoordinates = async () => {
    // 1. If addressMeta already contains lat/lng from autocomplete, prioritize it
    if (addressMeta?.lat && (addressMeta?.lon || addressMeta?.lng)) {
      const targetLat = addressMeta.lat;
      const targetLng = (addressMeta.lon ?? addressMeta.lng) as number;
      setLatitude(targetLat);
      setLongitude(targetLng);
      return;
    }

    // 2. Query address autocomplete geocoder if we have an address string
    if (address && address.trim().length >= 3) {
      try {
        const res = await fetch(`/api/address/autocomplete?q=${encodeURIComponent(address.trim())}`, {
          method: 'GET',
          headers: { Accept: 'application/json' },
          mode: 'cors',
          credentials: 'omit',
          referrerPolicy: 'no-referrer-when-downgrade',
        });
        if (res.ok) {
          const data = await res.json();
          const first = data?.suggestions?.[0] || data?.results?.[0];
          if (first && first.lat && (first.lon || first.lng)) {
            const targetLat = first.lat;
            const targetLng = first.lon ?? first.lng;
            setLatitude(targetLat);
            setLongitude(targetLng);
            setAddressMeta(first);
            return;
          }
        }
      } catch (err) {
        console.warn('Could not estimate coordinates from autocomplete:', err);
      }
    }

    // 3. Fallback to active operating zone center coordinates
    const matchedZone = operatingZones.find(z => z.name === zone);
    if (matchedZone?.centerLat && matchedZone?.centerLng) {
      setLatitude(matchedZone.centerLat);
      setLongitude(matchedZone.centerLng);
    } else if (operatingZones[0]?.centerLat && operatingZones[0]?.centerLng) {
      setLatitude(operatingZones[0].centerLat);
      setLongitude(operatingZones[0].centerLng);
    }
  };

  // Handle uploading text-based parking instructions
  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = (event) => {
      const content = event.target?.result as string;
      if (content) {
        setParkingInstructions((prev) => (prev ? `${prev}\n\n${content}` : content));
      }
    };
    reader.readAsText(file);
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  // Form submission
  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError('');

    if (!name.trim()) {
      setFormError('Please enter a location name.');
      return;
    }

    if (!address.trim()) {
      setFormError('Please enter a physical street address.');
      return;
    }

    const numLat = Number(latitude);
    const numLng = Number(longitude);

    if (isNaN(numLat) || isNaN(numLng)) {
      setFormError('Please enter valid numerical latitude and longitude coordinates.');
      return;
    }

    if (numLat < -90 || numLat > 90 || numLng < -180 || numLng > 180) {
      setFormError('Coordinates out of range. Latitude (-90 to 90), Longitude (-180 to 180).');
      return;
    }

    const capacity = Number(maxTruckCapacity);
    if (isNaN(capacity) || capacity < 1) {
      setFormError('Available parking spots must be at least 1.');
      return;
    }

    // STRICT 2-STAGE TAX VALIDATION SAFEGUARD:
    // If tax verification hasn't completed or is invalid, attempt an immediate resolution before allowing write
    let currentTax = taxVerifiedInfo;
    if (!currentTax || !currentTax.verified) {
      const verifyRes = await verifyAddressTax(address.trim(), addressMeta, { lat: numLat, lng: numLng });
      if (!verifyRes || !verifyRes.success || !verifyRes.data?.verified) {
        setFormError(
          `Tax Verification Failed (HTTP 422): ${
            verifyRes?.error || 'Address cannot be localized to a statutory WA DOR tax jurisdiction. Please check street, city, and ZIP code.'
          }`
        );
        return;
      }
      currentTax = verifyRes.data;
    }

    try {
      await onSubmit({
        name: name.trim(),
        address: address.trim(),
        zone,
        latitude: numLat,
        longitude: numLng,
        maxTruckCapacity: capacity,
        contactName: contactName.trim(),
        contactPhone: contactPhone.trim(),
        parkingInstructions: parkingInstructions.trim(),
        has50AmpPower,
        has30AmpPower,
        hasPublicRestroom,
        hasPrivateRestroom,
        operatingHours: operatingHours.trim(),
        complianceNotes: complianceNotes.trim(),
        status,
        // Captured verified tax and postal metadata
        taxRatePct: currentTax.ratePct,
        taxLocationCode: currentTax.locationCode,
        taxJurisdictionName: currentTax.jurisdictionName,
        taxVerifiedAt: currentTax.verifiedAt || new Date().toISOString(),
        taxVerifiedBy: currentTax.verifiedBy || 'CASS_WA_DOR_LIVE_SYNC',
        streetLine: currentTax.streetLine || addressMeta?.street,
        city: currentTax.city || addressMeta?.city,
        state: addressMeta?.state || 'WA',
        zipCode: currentTax.zipCode || addressMeta?.zip,
        plus4: currentTax.plus4 || addressMeta?.plus4,
      });
    } catch (err: any) {
      setFormError(err.message || 'An error occurred while saving the location.');
    }
  };

  const googleMapsUrl = `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(
    latitude && longitude ? `${latitude},${longitude}` : address || name
  )}`;

  return (
    <form id="location-admin-form" onSubmit={handleSubmit} className="space-y-6">
      {/* Header section if title provided */}
      {title && (
        <div className="flex items-center justify-between border-b border-slate-100 pb-4">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 bg-indigo-50 border border-indigo-100 text-indigo-700 rounded-2xl flex items-center justify-center font-bold">
              <MapPin className="h-5 w-5" />
            </div>
            <div>
              <h2 className="text-lg font-extrabold text-slate-900 tracking-tight">{title}</h2>
              <p className="text-xs text-slate-500">
                Configure logistical specs, spot allocations, power hookups, and on-site contacts.
              </p>
            </div>
          </div>

          {onCancel && (
            <button
              type="button"
              onClick={onCancel}
              className="p-1.5 text-slate-400 hover:text-slate-700 hover:bg-slate-100 rounded-xl transition-colors"
            >
              <X className="h-5 w-5" />
            </button>
          )}
        </div>
      )}

      {/* Error alert */}
      {formError && (
        <div className="p-3.5 bg-rose-50 border border-rose-200 rounded-2xl text-xs text-rose-800 flex items-start gap-2.5 shadow-2xs">
          <AlertCircle className="h-4 w-4 text-rose-600 shrink-0 mt-0.5" />
          <div className="flex-1 font-medium">{formError}</div>
        </div>
      )}

      {/* ================= 1. CORE IDENTITY & STATUS ================= */}
      <div className="bg-white border border-slate-200 rounded-2xl p-5 space-y-4 shadow-2xs">
        <div className="flex items-center justify-between border-b border-slate-100 pb-3">
          <div className="flex items-center gap-2">
            <span className="w-6 h-6 rounded-full bg-indigo-50 text-indigo-700 font-extrabold text-xs flex items-center justify-center border border-indigo-100">
              1
            </span>
            <h3 className="text-sm font-extrabold text-slate-900 tracking-tight">Core Location Identification</h3>
          </div>
          <span className="text-[10px] font-bold text-indigo-600 bg-indigo-50 border border-indigo-100 px-2 py-0.5 rounded uppercase">
            Required
          </span>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-12 gap-4">
          <div className="md:col-span-7">
            <label className="block text-xs font-bold text-slate-700 mb-1.5" htmlFor="location-name">
              Location Name <span className="text-rose-500">*</span>
            </label>
            <input
              id="location-name"
              type="text"
              required
              placeholder="e.g. Innovation Technology Campus Food Bay"
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="w-full px-3.5 py-2.5 bg-slate-50/50 border border-slate-300 rounded-xl text-xs font-semibold focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:bg-white text-slate-900 transition-all"
            />
          </div>

          <div className="md:col-span-5">
            <label className="block text-xs font-bold text-slate-700 mb-1.5" htmlFor="location-zone">
              Regional Sub-Market / Zone
            </label>
            <select
              id="location-zone"
              value={zone}
              onChange={(e) => setZone(e.target.value)}
              className="w-full px-3.5 py-2.5 bg-slate-50/50 border border-slate-300 rounded-xl text-xs font-semibold focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:bg-white text-slate-900 transition-all"
            >
              {operatingZones.map((z) => (
                <option key={z.id || z.name} value={z.name}>
                  {z.name} ({z.county}, {z.state})
                </option>
              ))}
            </select>
          </div>
        </div>

        {/* Operating Status Selector */}
        <div>
          <label className="block text-xs font-bold text-slate-700 mb-1.5">
            Operational Booking Status
          </label>
          <div className="grid grid-cols-3 gap-2.5">
            {[
              { id: 'active', label: 'Active & Bookable', color: 'border-emerald-400 bg-emerald-50 text-emerald-900 ring-2 ring-emerald-500/30' },
              { id: 'maintenance', label: 'Under Maintenance', color: 'border-amber-400 bg-amber-50 text-amber-900 ring-2 ring-amber-500/30' },
              { id: 'closed', label: 'Temporarily Closed', color: 'border-rose-400 bg-rose-50 text-rose-900 ring-2 ring-rose-500/30' },
            ].map((st) => (
              <button
                type="button"
                key={st.id}
                onClick={() => setStatus(st.id as LocationStatus)}
                className={`py-2 px-3 rounded-xl border text-xs font-bold transition-all text-center ${
                  status === st.id ? st.color : 'border-slate-200 hover:bg-slate-50 text-slate-700 bg-white'
                }`}
              >
                {st.label}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* ================= 2. PHYSICAL ADDRESS & GPS COORDINATES ================= */}
      <div className="bg-white border border-slate-200 rounded-2xl p-5 space-y-4 shadow-2xs">
        <div className="flex items-center justify-between border-b border-slate-100 pb-3">
          <div className="flex items-center gap-2">
            <span className="w-6 h-6 rounded-full bg-indigo-50 text-indigo-700 font-extrabold text-xs flex items-center justify-center border border-indigo-100">
              2
            </span>
            <h3 className="text-sm font-extrabold text-slate-900 tracking-tight">Physical Address & GPS Mapping</h3>
          </div>
          <span className="text-[11px] text-slate-500">Navigation for Food Truck Drivers</span>
        </div>

        {/* Address with Copy Address Button */}
        <div>
          <div className="flex items-center justify-between mb-1.5">
            <label className="block text-xs font-bold text-slate-700" htmlFor="location-address">
              Street Address <span className="text-rose-500">*</span>
            </label>
            {address && (
              <button
                type="button"
                onClick={() => copyToClipboard(address, 'address')}
                className="inline-flex items-center gap-1 text-[11px] font-bold text-indigo-600 hover:text-indigo-800 bg-indigo-50 px-2 py-0.5 rounded-lg transition-colors"
              >
                {copiedField === 'address' ? (
                  <>
                    <Check className="h-3 w-3 text-emerald-600" />
                    <span className="text-emerald-700">Copied!</span>
                  </>
                ) : (
                  <>
                    <Copy className="h-3 w-3" />
                    <span>Copy Address</span>
                  </>
                )}
              </button>
            )}
          </div>
          <LiveAddressLookup
            defaultValue={address}
            value={address}
            placeholder="Search address (e.g. 350 Orondo Ave, Wenatchee, WA)..."
            onAddressSelect={(suggestion: AddressSuggestion) => {
              const fullAddr = suggestion.formatted || suggestion.fullAddress || suggestion.street || '';
              setAddress(fullAddr);
              setAddressMeta(suggestion);
              let targetLat = typeof latitude === 'number' ? latitude : parseFloat(String(latitude)) || 0;
              let targetLng = typeof longitude === 'number' ? longitude : parseFloat(String(longitude)) || 0;
              if (suggestion.lat && (suggestion.lon || suggestion.lng)) {
                targetLat = suggestion.lat;
                targetLng = suggestion.lon || suggestion.lng || 0;
                setLatitude(targetLat);
                setLongitude(targetLng);
              }
              // Immediately trigger 2-stage verification (CASS postal standardization -> WA DOR WebGIS sync)
              verifyAddressTax(fullAddr, suggestion, { lat: targetLat, lng: targetLng });
            }}
          />

          {/* Read-Only Jurisdictional Confirmation Tag & Live Tax Rate Verified Safeguard Badge */}
          {address && (
            <div className="mt-2.5 p-3.5 bg-slate-50 border border-slate-200 rounded-xl flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-slate-700">
              <div className="flex items-start space-x-2.5">
                <MapPin className="w-4 h-4 text-indigo-600 mt-0.5 flex-shrink-0" />
                <div>
                  <div className="flex items-center gap-1.5 text-[11px] font-bold text-slate-900 uppercase tracking-wider">
                    <span>Verified Host Property Address</span>
                    {taxVerifiedInfo?.verified && (
                      <span className="inline-flex items-center gap-1 text-[10px] text-emerald-700 font-semibold lowercase bg-emerald-50 border border-emerald-200 px-1.5 py-0.2 rounded">
                        <CheckCircle2 className="w-3 h-3 text-emerald-600" />
                        dor verified
                      </span>
                    )}
                  </div>
                  <div className="text-xs font-medium text-slate-800 mt-0.5">
                    {taxVerifiedInfo?.streetLine ? (
                      <span>
                        {taxVerifiedInfo.streetLine}, {taxVerifiedInfo.city || addressMeta?.city || ''}, WA{' '}
                        <span className="font-mono">
                          {taxVerifiedInfo.zipCode || addressMeta?.zip || ''}
                          {taxVerifiedInfo.plus4 ? `-${taxVerifiedInfo.plus4}` : ''}
                        </span>
                      </span>
                    ) : addressMeta?.city ? (
                      `${addressMeta.city}, ${addressMeta.state || 'WA'} ${addressMeta.zip || ''}${addressMeta.plus4 ? `-${addressMeta.plus4}` : ''}`
                    ) : (
                      address
                    )}
                  </div>
                  {latitude && longitude && (
                    <div className="text-[10px] text-slate-500 font-mono mt-0.5">
                      GPS: {Number(latitude).toFixed(4)}, {Number(longitude).toFixed(4)}
                    </div>
                  )}
                  {taxVerifiedInfo?.jurisdictionName && (
                    <div className="text-[10px] text-indigo-700 font-medium mt-0.5">
                      Jurisdiction: {taxVerifiedInfo.jurisdictionName}
                    </div>
                  )}
                </div>
              </div>

              <div className="flex items-center space-x-2 self-start sm:self-center flex-wrap gap-y-1">
                {isVerifyingTax ? (
                  <span className="px-2.5 py-1 rounded-md bg-amber-50 border border-amber-200 text-amber-800 text-[11px] font-mono font-medium flex items-center gap-1">
                    <RefreshCw className="w-3 h-3 animate-spin text-amber-600" />
                    Resolving Tax...
                  </span>
                ) : taxVerifiedInfo?.verified ? (
                  <>
                    {taxVerifiedInfo.locationCode && (
                      <span className="px-2 py-0.5 rounded-md bg-indigo-50 border border-indigo-200 text-indigo-800 text-[11px] font-mono font-bold">
                        Loc: {taxVerifiedInfo.locationCode}
                      </span>
                    )}
                    <span className="px-2.5 py-0.5 rounded-md bg-emerald-100 border border-emerald-300 text-emerald-900 text-[11px] font-mono font-bold flex items-center gap-1">
                      <ShieldCheck className="w-3 h-3 text-emerald-700" />
                      WA Tax: {taxVerifiedInfo.ratePct !== undefined ? `${taxVerifiedInfo.ratePct}%` : '10.4%'}
                    </span>
                  </>
                ) : taxVerifiedInfo?.error ? (
                  <span className="px-2 py-0.5 rounded-md bg-rose-50 border border-rose-200 text-rose-800 text-[11px] font-medium flex items-center gap-1">
                    <AlertCircle className="w-3 h-3 text-rose-600" />
                    Tax Unverified (422)
                  </span>
                ) : (
                  <span className="px-2 py-0.5 rounded-md bg-slate-100 border border-slate-200 text-slate-700 text-[11px] font-mono">
                    Tax Pending
                  </span>
                )}
              </div>
            </div>
          )}

          {taxVerifiedInfo?.error && (
            <div className="mt-2.5 p-3.5 bg-amber-500/10 border border-amber-400/40 rounded-xl flex items-start gap-2.5 text-amber-950">
              <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
              <div>
                <p className="text-xs font-bold leading-snug">
                  {taxVerifiedInfo.error}
                </p>
                <p className="text-[11px] text-amber-800/80 mt-0.5">
                  Please verify street spelling, house number, and 5-digit ZIP code.
                </p>
              </div>
            </div>
          )}
        </div>

        {/* Lat / Long Panel with Copy and Maps Link */}
        <div className="p-3.5 bg-slate-50/80 border border-slate-200/80 rounded-2xl space-y-3">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
            <div>
              <span className="text-xs font-bold text-slate-900">Google Maps GPS Pin</span>
              <p className="text-[11px] text-slate-500">Precise decimal coordinates for map rendering and route guidance.</p>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={handleEstimateCoordinates}
                className="inline-flex items-center gap-1 text-[11px] font-bold text-slate-700 hover:text-indigo-700 bg-white hover:bg-slate-100 border border-slate-300 px-2.5 py-1 rounded-lg transition-colors shadow-2xs"
                title="Calculate approximate coordinates from address or operating zone"
              >
                <Compass className="h-3.5 w-3.5 text-indigo-600" />
                <span>Estimate from Address</span>
              </button>

              <button
                type="button"
                onClick={copyCoordinates}
                disabled={!latitude || !longitude}
                className="inline-flex items-center gap-1 text-[11px] font-bold text-slate-700 hover:text-indigo-700 bg-white hover:bg-slate-100 border border-slate-300 px-2.5 py-1 rounded-lg transition-colors disabled:opacity-50 shadow-2xs"
              >
                {copiedField === 'coordinates' ? (
                  <>
                    <Check className="h-3.5 w-3.5 text-emerald-600" />
                    <span className="text-emerald-700">Copied</span>
                  </>
                ) : (
                  <>
                    <Copy className="h-3.5 w-3.5" />
                    <span>Copy Lat/Long</span>
                  </>
                )}
              </button>

              <a
                href={googleMapsUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 text-[11px] font-bold text-indigo-600 hover:text-indigo-800 bg-white hover:bg-indigo-50 border border-indigo-200 px-2.5 py-1 rounded-lg transition-colors shadow-2xs"
              >
                <ExternalLink className="h-3.5 w-3.5" />
                <span>Open in Maps</span>
              </a>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-[11px] font-bold text-slate-700 mb-1" htmlFor="location-latitude">
                Latitude (e.g. 47.6133)
              </label>
              <input
                id="location-latitude"
                type="number"
                step="any"
                required
                placeholder="47.6133"
                value={latitude}
                onChange={(e) => setLatitude(e.target.value)}
                className="w-full px-3 py-2 bg-white border border-slate-300 rounded-xl text-xs font-mono font-semibold focus:outline-none focus:ring-2 focus:ring-indigo-500"
              />
            </div>

            <div>
              <label className="block text-[11px] font-bold text-slate-700 mb-1" htmlFor="location-longitude">
                Longitude (e.g. -122.2045)
              </label>
              <input
                id="location-longitude"
                type="number"
                step="any"
                required
                placeholder="-122.2045"
                value={longitude}
                onChange={(e) => setLongitude(e.target.value)}
                className="w-full px-3 py-2 bg-white border border-slate-300 rounded-xl text-xs font-mono font-semibold focus:outline-none focus:ring-2 focus:ring-indigo-500"
              />
            </div>
          </div>
        </div>
      </div>

      {/* ================= 3. SPOT CAPACITY & INFRASTRUCTURE MATRIX ================= */}
      <div className="bg-white border border-slate-200 rounded-2xl p-5 space-y-4 shadow-2xs">
        <div className="flex items-center justify-between border-b border-slate-100 pb-3">
          <div className="flex items-center gap-2">
            <span className="w-6 h-6 rounded-full bg-indigo-50 text-indigo-700 font-extrabold text-xs flex items-center justify-center border border-indigo-100">
              3
            </span>
            <h3 className="text-sm font-extrabold text-slate-900 tracking-tight">Spot Capacity & Electrical Utilities</h3>
          </div>
          <span className="text-[11px] text-slate-500">Power & Water Amenities</span>
        </div>

        {/* Spot Capacity Stepper */}
        <div className="p-4 bg-slate-50/70 border border-slate-200 rounded-2xl flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div>
            <label className="block text-xs font-bold text-slate-900" htmlFor="max-capacity-input">
              Designated Parking Bays Available to Book <span className="text-rose-500">*</span>
            </label>
            <p className="text-[11px] text-slate-500">
              Maximum concurrent food trucks that can schedule a shift at this hub.
            </p>
          </div>

          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setMaxTruckCapacity((prev) => Math.max(1, prev - 1))}
              className="w-9 h-9 rounded-xl bg-white border border-slate-300 hover:bg-slate-100 text-slate-800 font-extrabold text-sm flex items-center justify-center transition-colors shadow-2xs"
              aria-label="Decrease parking spot capacity"
            >
              -
            </button>

            <input
              id="max-capacity-input"
              type="number"
              min="1"
              max="25"
              required
              value={maxTruckCapacity}
              onChange={(e) => setMaxTruckCapacity(Math.max(1, parseInt(e.target.value, 10) || 1))}
              className="w-16 px-2 py-2 text-center font-bold text-sm bg-white border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-indigo-500"
            />

            <button
              type="button"
              onClick={() => setMaxTruckCapacity((prev) => Math.min(25, prev + 1))}
              className="w-9 h-9 rounded-xl bg-white border border-slate-300 hover:bg-slate-100 text-slate-800 font-extrabold text-sm flex items-center justify-center transition-colors shadow-2xs"
              aria-label="Increase parking spot capacity"
            >
              +
            </button>

            <span className="text-xs font-bold text-slate-700 whitespace-nowrap">Bays</span>
          </div>
        </div>

        {/* Amenity Interactive Toggles Grid */}
        <div className="space-y-2">
          <span className="block text-xs font-bold text-slate-700">
            Available Site Utilities & Restroom Facilities (Click to Toggle)
          </span>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {/* 50A Power */}
            <button
              type="button"
              onClick={() => setHas50AmpPower(!has50AmpPower)}
              className={`p-3.5 rounded-2xl border text-left transition-all flex items-start justify-between gap-3 ${
                has50AmpPower 
                  ? 'bg-indigo-50/70 border-indigo-400 ring-2 ring-indigo-500/20 shadow-2xs' 
                  : 'bg-white border-slate-200 hover:bg-slate-50'
              }`}
            >
              <div className="flex items-start gap-2.5">
                <div className={`p-2 rounded-xl mt-0.5 ${has50AmpPower ? 'bg-indigo-600 text-white' : 'bg-slate-100 text-slate-500'}`}>
                  <Zap className="h-4 w-4" />
                </div>
                <div>
                  <span className="text-xs font-bold text-slate-900 block">50 Amp Dedicated Power</span>
                  <span className="text-[11px] text-slate-500 leading-tight block mt-0.5">
                    High-voltage NEMA 14-50R pedestals for heavy commercial kitchen appliances.
                  </span>
                </div>
              </div>
              <span className={`px-2 py-0.5 rounded text-[10px] font-bold uppercase shrink-0 ${
                has50AmpPower ? 'bg-indigo-600 text-white' : 'bg-slate-100 text-slate-500'
              }`}>
                {has50AmpPower ? 'Enabled' : 'None'}
              </span>
            </button>

            {/* 30A Power */}
            <button
              type="button"
              onClick={() => setHas30AmpPower(!has30AmpPower)}
              className={`p-3.5 rounded-2xl border text-left transition-all flex items-start justify-between gap-3 ${
                has30AmpPower 
                  ? 'bg-indigo-50/70 border-indigo-400 ring-2 ring-indigo-500/20 shadow-2xs' 
                  : 'bg-white border-slate-200 hover:bg-slate-50'
              }`}
            >
              <div className="flex items-start gap-2.5">
                <div className={`p-2 rounded-xl mt-0.5 ${has30AmpPower ? 'bg-indigo-600 text-white' : 'bg-slate-100 text-slate-500'}`}>
                  <Zap className="h-4 w-4" />
                </div>
                <div>
                  <span className="text-xs font-bold text-slate-900 block">30 Amp Standard Power</span>
                  <span className="text-[11px] text-slate-500 leading-tight block mt-0.5">
                    Standard 120V/30A trailer electrical hookups (TT-30R).
                  </span>
                </div>
              </div>
              <span className={`px-2 py-0.5 rounded text-[10px] font-bold uppercase shrink-0 ${
                has30AmpPower ? 'bg-indigo-600 text-white' : 'bg-slate-100 text-slate-500'
              }`}>
                {has30AmpPower ? 'Enabled' : 'None'}
              </span>
            </button>

            {/* Public Restrooms */}
            <button
              type="button"
              onClick={() => setHasPublicRestroom(!hasPublicRestroom)}
              className={`p-3.5 rounded-2xl border text-left transition-all flex items-start justify-between gap-3 ${
                hasPublicRestroom 
                  ? 'bg-indigo-50/70 border-indigo-400 ring-2 ring-indigo-500/20 shadow-2xs' 
                  : 'bg-white border-slate-200 hover:bg-slate-50'
              }`}
            >
              <div className="flex items-start gap-2.5">
                <div className={`p-2 rounded-xl mt-0.5 ${hasPublicRestroom ? 'bg-indigo-600 text-white' : 'bg-slate-100 text-slate-500'}`}>
                  <CheckSquare className="h-4 w-4" />
                </div>
                <div>
                  <span className="text-xs font-bold text-slate-900 block">Public Restroom Access</span>
                  <span className="text-[11px] text-slate-500 leading-tight block mt-0.5">
                    Municipal / park restrooms open to both diners and staff.
                  </span>
                </div>
              </div>
              <span className={`px-2 py-0.5 rounded text-[10px] font-bold uppercase shrink-0 ${
                hasPublicRestroom ? 'bg-indigo-600 text-white' : 'bg-slate-100 text-slate-500'
              }`}>
                {hasPublicRestroom ? 'Enabled' : 'None'}
              </span>
            </button>

            {/* Private Restrooms */}
            <button
              type="button"
              onClick={() => setHasPrivateRestroom(!hasPrivateRestroom)}
              className={`p-3.5 rounded-2xl border text-left transition-all flex items-start justify-between gap-3 ${
                hasPrivateRestroom 
                  ? 'bg-indigo-50/70 border-indigo-400 ring-2 ring-indigo-500/20 shadow-2xs' 
                  : 'bg-white border-slate-200 hover:bg-slate-50'
              }`}
            >
              <div className="flex items-start gap-2.5">
                <div className={`p-2 rounded-xl mt-0.5 ${hasPrivateRestroom ? 'bg-indigo-600 text-white' : 'bg-slate-100 text-slate-500'}`}>
                  <CheckSquare className="h-4 w-4" />
                </div>
                <div>
                  <span className="text-xs font-bold text-slate-900 block">Private Operator Restroom</span>
                  <span className="text-[11px] text-slate-500 leading-tight block mt-0.5">
                    Code/keycard secured facilities for food truck crew members.
                  </span>
                </div>
              </div>
              <span className={`px-2 py-0.5 rounded text-[10px] font-bold uppercase shrink-0 ${
                hasPrivateRestroom ? 'bg-indigo-600 text-white' : 'bg-slate-100 text-slate-500'
              }`}>
                {hasPrivateRestroom ? 'Enabled' : 'None'}
              </span>
            </button>
          </div>
        </div>
      </div>

      {/* ================= 4. OPERATIONAL DIRECTIVES & ON-SITE CONTACTS ================= */}
      <div className="bg-white border border-slate-200 rounded-2xl p-5 space-y-4 shadow-2xs">
        <div className="flex items-center justify-between border-b border-slate-100 pb-3">
          <div className="flex items-center gap-2">
            <span className="w-6 h-6 rounded-full bg-indigo-50 text-indigo-700 font-extrabold text-xs flex items-center justify-center border border-indigo-100">
              4
            </span>
            <h3 className="text-sm font-extrabold text-slate-900 tracking-tight">Logistics, Parking Directives & Contacts</h3>
          </div>
          <span className="text-[11px] text-slate-500">Day-of-Shift Operations</span>
        </div>

        {/* Operating Hours with Quick Preset Chips */}
        <div className="space-y-2">
          <div className="flex items-center justify-between">
            <label className="block text-xs font-bold text-slate-700" htmlFor="operating-hours">
              Standard Operating Shift Window
            </label>
            <span className="text-[11px] text-slate-400">Quick-select shift template:</span>
          </div>

          <div className="flex flex-wrap gap-1.5 mb-2">
            {OPERATING_HOUR_CHIPS.map(chip => (
              <button
                type="button"
                key={chip.label}
                onClick={() => setOperatingHours(chip.value)}
                className={`px-2.5 py-1 rounded-lg text-xs font-semibold border transition-all ${
                  operatingHours === chip.value 
                    ? 'bg-indigo-50 border-indigo-300 text-indigo-700 font-bold shadow-2xs' 
                    : 'bg-slate-50 hover:bg-slate-100 border-slate-200 text-slate-600'
                }`}
              >
                {chip.label}
              </button>
            ))}
          </div>

          <input
            id="operating-hours"
            type="text"
            placeholder="e.g. 10:30 AM - 2:30 PM & 5:00 PM - 8:30 PM"
            value={operatingHours}
            onChange={(e) => setOperatingHours(e.target.value)}
            className="w-full px-3.5 py-2.5 bg-slate-50/50 border border-slate-300 rounded-xl text-xs font-semibold focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:bg-white text-slate-900 transition-all"
          />
        </div>

        {/* On-Site Contact Details */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1.5 flex items-center gap-1.5" htmlFor="contact-name">
              <User className="h-3.5 w-3.5 text-slate-400" />
              On-Site Coordinator Name
            </label>
            <input
              id="contact-name"
              type="text"
              placeholder="e.g. Marcus Vance (Parks Lead)"
              value={contactName}
              onChange={(e) => setContactName(e.target.value)}
              className="w-full px-3.5 py-2.5 bg-slate-50/50 border border-slate-300 rounded-xl text-xs font-semibold focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:bg-white text-slate-900 transition-all"
            />
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1.5 flex items-center gap-1.5" htmlFor="contact-phone">
              <Phone className="h-3.5 w-3.5 text-slate-400" />
              Contact Cell Phone Number
            </label>
            <input
              id="contact-phone"
              type="tel"
              placeholder="e.g. (425) 555-0142"
              value={contactPhone}
              onChange={(e) => setContactPhone(e.target.value)}
              className="w-full px-3.5 py-2.5 bg-slate-50/50 border border-slate-300 rounded-xl text-xs font-mono font-semibold focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:bg-white text-slate-900 transition-all"
            />
          </div>
        </div>

        {/* Text-Based Parking Instructions */}
        <div className="space-y-2">
          <div className="flex items-center justify-between">
            <label className="block text-xs font-bold text-slate-700 flex items-center gap-1.5" htmlFor="parking-instructions">
              <FileText className="h-3.5 w-3.5 text-slate-400" />
              Parking & Load-In Instructions
            </label>
            <div className="flex items-center gap-2">
              <input
                type="file"
                ref={fileInputRef}
                accept=".txt,.md,.text"
                onChange={handleFileUpload}
                className="hidden"
                id="instructions-file-upload"
              />
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="inline-flex items-center gap-1 text-[11px] font-bold text-slate-600 hover:text-indigo-600 bg-slate-100 hover:bg-slate-200 px-2 py-0.5 rounded-lg transition-colors"
                title="Upload instructions from text file"
              >
                <Upload className="h-3 w-3" />
                <span>Upload .txt File</span>
              </button>
            </div>
          </div>

          <textarea
            id="parking-instructions"
            rows={3}
            placeholder="e.g. Ingress via Gate 2 from 100th Ave NE. Show vendor parking pass. Position truck on the north asphalt pad with grease traps placed under fryers. Gate code is #4921."
            value={parkingInstructions}
            onChange={(e) => setParkingInstructions(e.target.value)}
            className="w-full px-3.5 py-2.5 bg-slate-50/50 border border-slate-300 rounded-xl text-xs leading-relaxed focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:bg-white text-slate-900 transition-all"
          />
        </div>

        {/* Compliance Notes */}
        <div>
          <label className="block text-xs font-bold text-slate-700 mb-1.5" htmlFor="compliance-notes">
            Site Health & Safety Compliance Notes
          </label>
          <input
            id="compliance-notes"
            type="text"
            placeholder="e.g. 10ft fire clearance setback, commissary sign-in required"
            value={complianceNotes}
            onChange={(e) => setComplianceNotes(e.target.value)}
            className="w-full px-3.5 py-2.5 bg-slate-50/50 border border-slate-300 rounded-xl text-xs font-semibold focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:bg-white text-slate-900 transition-all"
          />
        </div>
      </div>

      {/* Form Action Buttons */}
      <div className="flex items-center justify-end gap-3 pt-2">
        {onCancel && (
          <button
            type="button"
            onClick={onCancel}
            disabled={isSubmitting}
            className="px-5 py-2.5 text-xs font-bold text-slate-600 hover:text-slate-800 hover:bg-slate-100 rounded-xl transition-colors disabled:opacity-50"
          >
            Cancel
          </button>
        )}

        <button
          type="submit"
          disabled={isSubmitting}
          className="inline-flex items-center gap-2 px-6 py-2.5 text-xs font-bold text-white bg-indigo-600 hover:bg-indigo-700 rounded-xl transition-all shadow-xs disabled:opacity-50"
        >
          {isSubmitting ? (
            <>
              <RefreshCw className="h-3.5 w-3.5 animate-spin" />
              <span>Saving Location...</span>
            </>
          ) : (
            <>
              <Check className="h-4 w-4" />
              <span>{submitButtonText || (initialData?.id ? 'Update Location' : 'Add New Location')}</span>
            </>
          )}
        </button>
      </div>
    </form>
  );
}
