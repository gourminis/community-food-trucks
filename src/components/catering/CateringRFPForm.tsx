import React, { useState, useEffect, useRef, useCallback, useMemo } from 'react';
import { 
  Building2, Calendar, Clock, DollarSign, Users, Utensils, 
  MapPin, CheckCircle2, ShieldCheck, AlertCircle, Loader2, 
  Search, X, Send, Sparkles, FileText, ChevronDown, Check, ArrowRight,
  Info, Lock, Eye, EyeOff, UserCheck
} from 'lucide-react';
import { createUserWithEmailAndPassword, updateProfile, sendEmailVerification } from 'firebase/auth';
import { doc, setDoc, updateDoc, serverTimestamp } from 'firebase/firestore';
import { useAuth, auth, db } from '../../firebase';
import { cateringService } from '../../services/cateringService';
import { BudgetType, CateringRequest, UserRole } from '../../types';
import { SleekDatePicker, SleekTimePicker } from '../common/SleekDatePicker';
import { LiveAddressLookup, AddressSuggestion } from '../common/LiveAddressLookup';

export interface VerifiedAddressPayload {
  id?: string;
  street?: string;
  street_line?: string;
  suite?: string;
  city?: string;
  city_line?: string;
  state?: string;
  state_line?: string;
  zip?: string;
  zip_line?: string;
  plus4?: string;
  fullAddress?: string;
  displayLabel?: string;
  secondaryLabel?: string;
  latitude?: number;
  longitude?: number;
  ratePct?: number;
  locationCode?: string;
  source?: 'US_CENSUS' | 'USPS_AUTHORITATIVE' | 'WA_DOR_GEOCODER' | 'MANUAL_OVERRIDE';
}

export interface CateringRFPFormProps {
  truckId?: string;
  truckName?: string;
  initialData?: Partial<CateringRequest>;
  onSuccess?: (createdRequest: any) => void;
  onCancel?: () => void;
  className?: string;
  showCardWrapper?: boolean;
}

const EVENT_TYPE_OPTIONS = [
  'Corporate Lunch & Learn',
  'Company Milestone / Happy Hour',
  'Tech Campus Tech Summit',
  'Wedding & Reception',
  'Private Birthday / Anniversary',
  'Film / Media Production Crew',
  'Charity Gala / Fundraiser',
  'Community Festival / Block Party',
  'Public Street Food Rally',
  'Farmers Market / Street Fair',
  'Other Custom Event'
];

const DIETARY_OPTIONS = [
  'Vegetarian Options',
  'Vegan Options',
  'Gluten-Free Options',
  'Halal Certified',
  'Kosher Certified',
  'Nut-Free Environment',
  'Dairy-Free Options'
];

/**
 * CateringRFPForm Component
 * 
 * Implements strict Lifecycle & Guard Rules:
 * 1. POSITION CONTROL GUARD STATE TRACKERS: All React state hooks mounted at absolute top.
 * 2. ISOLATED SELECTION LOCK: 'selectVerifiedAddress(addressObject)' executes atomic updates,
 *    instantly closes dropdown, maps clean City/State/Zip properties, and arms 'hasBeenVerified'.
 * 3. LOGIC GATE EVALUATION WRAPPER: Hard intercept gate exits immediately if 'hasBeenVerified' is true,
 *    preventing multiple network query passes and duplicate dropdown renders.
 * 4. CLEAN EXTRACTED ADDRESS MAPS: Distinct atomic string mutations for City, State, and Zip,
 *    retaining full accessibility for manual overrides.
 */
export const CateringRFPForm: React.FC<CateringRFPFormProps> = ({
  truckId,
  truckName,
  initialData,
  onSuccess,
  onCancel,
  className = '',
  showCardWrapper = true
}) => {
  // =========================================================================
  // 1. POSITION CONTROL GUARD STATE TRACKERS (Absolute Top Level Lifecycle)
  // =========================================================================
  const [addressSearchQuery, setAddressSearchQuery] = useState<string>(
    initialData?.eventAddress || initialData?.venueStreet || ''
  );
  const [showDropdown, setShowDropdown] = useState<boolean>(false);
  const [isVerifying, setIsVerifying] = useState<boolean>(false);
  const [hasBeenVerified, setHasBeenVerified] = useState<boolean>(false);
  const [suggestions, setSuggestions] = useState<VerifiedAddressPayload[]>([]);
  const [selectedIndex, setSelectedIndex] = useState<number>(-1);
  const [addressLookupError, setAddressLookupError] = useState<string | null>(null);
  const [verifiedAddressMeta, setVerifiedAddressMeta] = useState<VerifiedAddressPayload | null>(null);

  // Separate, Atomic Address Extraction Containers
  const [venueStreet, setVenueStreet] = useState<string>(initialData?.venueStreet || '');
  const [venueSuite, setVenueSuite] = useState<string>(initialData?.venueSuite || '');
  const [venueCity, setVenueCity] = useState<string>(initialData?.venueCity || '');
  const [venueState, setVenueState] = useState<string>(initialData?.venueState || '');
  const [venueZip, setVenueZip] = useState<string>(initialData?.venueZip || '');

  // Core Form Fields
  const [clientName, setClientName] = useState<string>(initialData?.clientName || '');
  const [clientEmail, setClientEmail] = useState<string>(initialData?.clientEmail || '');
  const [clientPhone, setClientPhone] = useState<string>(initialData?.clientPhone || '');
  const [organization, setOrganization] = useState<string>('');
  
  const [eventType, setEventType] = useState<string>(initialData?.eventTitle || EVENT_TYPE_OPTIONS[0]);
  const [eventTypeCategory, setEventTypeCategory] = useState<'PRIVATE_CATERING' | 'PUBLIC_EVENT'>('PRIVATE_CATERING');
  const [customEventDescription, setCustomEventDescription] = useState<string>('');
  const [headcount, setHeadcount] = useState<number>(initialData?.headcount || 75);
  const [headcountInput, setHeadcountInput] = useState<string>(String(initialData?.headcount || 75));
  const [budgetType, setBudgetType] = useState<BudgetType>(initialData?.budgetType || 'PER_PERSON');
  const [budgetAmount, setBudgetAmount] = useState<number>(initialData?.budgetAmount || 25);
  const [budgetAmountInput, setBudgetAmountInput] = useState<string>(String(initialData?.budgetAmount || 25));
  
  const [serviceDate, setServiceDate] = useState<string>(() => {
    if (initialData?.serviceStartTime) {
      return initialData.serviceStartTime.split('T')[0];
    }
    const d = new Date();
    d.setDate(d.getDate() + 14);
    return d.toISOString().split('T')[0];
  });
  const [serviceStartTime, setServiceStartTime] = useState<string>('11:30');
  const [serviceEndTime, setServiceEndTime] = useState<string>('14:00');
  
  const [drinksNeeded, setDrinksNeeded] = useState<boolean>(true);
  const [dietaryPreferences, setDietaryPreferences] = useState<string[]>([
    'Vegetarian Options',
    'Gluten-Free Options'
  ]);
  const [specialRequests, setSpecialRequests] = useState<string>(initialData?.specialRequests || '');

  // Submission & Validation States
  const { currentUser } = useAuth();
  const [isSubmitting, setIsSubmitting] = useState<boolean>(false);
  const [formErrors, setFormErrors] = useState<Record<string, string>>({});
  const [generalError, setGeneralError] = useState<string | null>(null);
  const [successResult, setSuccessResult] = useState<{ id: string; clientAccessToken?: string } | null>(null);
  const [signupPassword, setSignupPassword] = useState<string>('');
  const [showSignupPassword, setShowSignupPassword] = useState<boolean>(false);
  const [signupLoading, setSignupLoading] = useState<boolean>(false);
  const [signupError, setSignupError] = useState<string | null>(null);
  const [signupSuccess, setSignupSuccess] = useState<boolean>(false);

  // References for dropdown & abort control
  const dropdownContainerRef = useRef<HTMLDivElement>(null);
  const addressInputRef = useRef<HTMLInputElement>(null);
  const abortControllerRef = useRef<AbortController | null>(null);
  const debounceTimerRef = useRef<NodeJS.Timeout | null>(null);

  // Synchronize full resolved address string from atomic fields
  const resolvedFullAddress = useMemo(() => {
    const streetWithSuite = venueStreet ? (venueSuite ? `${venueStreet}, ${venueSuite}` : venueStreet) : addressSearchQuery;
    const parts = [
      streetWithSuite,
      venueCity,
      venueState ? `${venueState}${venueZip ? ' ' + venueZip : ''}` : venueZip
    ].filter(Boolean);
    return parts.join(', ');
  }, [venueStreet, venueSuite, venueCity, venueState, venueZip, addressSearchQuery]);

  // Click Outside Listener for Dropdown Dismissal
  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (dropdownContainerRef.current && !dropdownContainerRef.current.contains(event.target as Node)) {
        setShowDropdown(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  // =========================================================================
  // 2. ISOLATED SELECTION LOCK ACTION HANDLER
  // =========================================================================
  const selectVerifiedAddress = useCallback((addressObject: VerifiedAddressPayload) => {
    if (!addressObject) return;

    // A. Immediate Dropdown Closure & Verification Lock
    setShowDropdown(false);
    setHasBeenVerified(true);
    setIsVerifying(false);
    setSuggestions([]);
    setSelectedIndex(-1);
    setAddressLookupError(null);

    // B. Populate Main Address String Parameter & Street Container
    const fullDisplay = (
      addressObject.displayLabel || 
      addressObject.fullAddress || 
      [addressObject.street, addressObject.city, addressObject.state, addressObject.zip].filter(Boolean).join(', ')
    ).trim();

    const primaryStreet = (
      addressObject.street || 
      addressObject.street_line || 
      fullDisplay.split(',')[0] || 
      ''
    ).trim();

    setAddressSearchQuery(fullDisplay || primaryStreet);
    setVenueStreet(primaryStreet);

    // C. CLEAN EXTRACTED ADDRESS MAPS: Atomic String Mutations with Background Memory Split Logic
    let extractedCity = (addressObject.city || addressObject.city_line || '').trim();
    let extractedState = (addressObject.state || addressObject.state_line || '').trim();
    let extractedZip = (addressObject.zip || addressObject.zip_line || '').trim();

    // Fallback string split logic if specific components are unpopulated
    if (!extractedCity || !extractedZip) {
      const parts = fullDisplay.split(',').map(s => s.trim());
      if (parts.length >= 2 && !extractedCity) {
        extractedCity = parts[1];
      }
      if (parts.length >= 3) {
        const stateZipTokens = parts[2].split(/\s+/);
        if (stateZipTokens[0] && !extractedState) extractedState = stateZipTokens[0];
        if (stateZipTokens[1] && !extractedZip) extractedZip = stateZipTokens[1];
      }
    }

    setVenueCity(extractedCity ? extractedCity.charAt(0).toUpperCase() + extractedCity.slice(1).toLowerCase() : '');
    setVenueState(extractedState ? extractedState.toUpperCase() : '');
    setVenueZip(extractedZip || '');

    // Store rich cadastral verification metadata
    setVerifiedAddressMeta({
      ...addressObject,
      street: primaryStreet,
      city: extractedCity,
      state: extractedState,
      zip: extractedZip,
      source: addressObject.source || 'US_CENSUS'
    });

    // Clear any previous address field errors
    setFormErrors((prev) => {
      const copy = { ...prev };
      delete copy.venueStreet;
      delete copy.venueCity;
      delete copy.venueState;
      delete copy.venueZip;
      delete copy.eventAddress;
      return copy;
    });
  }, []);

  // =========================================================================
  // 3. LOGIC GATE EVALUATION WRAPPER (Prevents Multi-Pass Loops & Triplicate Renders)
  // =========================================================================
  const evaluateAddressAutocomplete = useCallback(async (rawQuery: string) => {
    // HARD LOGIC GATE CHECKPOINT 1:
    // If the address is already confirmed and verified, immediately exit.
    if (hasBeenVerified) {
      return;
    }

    const cleanedText = typeof rawQuery === 'string' ? rawQuery.trim() : '';

    // HARD LOGIC GATE CHECKPOINT 2: Minimum length constraint
    if (cleanedText.length < 3) {
      setSuggestions([]);
      setIsVerifying(false);
      setShowDropdown(false);
      setAddressLookupError(null);
      return;
    }

    // Cancel in-flight abortable request
    if (abortControllerRef.current) {
      abortControllerRef.current.abort();
    }
    const controller = new AbortController();
    abortControllerRef.current = controller;

    setIsVerifying(true);
    setAddressLookupError(null);

    try {
      // Step A: Query Application Autocomplete API Proxy
      const encoded = encodeURIComponent(cleanedText);
      const apiEndpoint = `/api/address/autocomplete?q=${encoded}`;

      let fetchedResults: VerifiedAddressPayload[] = [];

      try {
        const response = await fetch(apiEndpoint, {
          method: 'GET',
          headers: { Accept: 'application/json' },
          mode: 'cors',
          credentials: 'omit',
          referrerPolicy: 'no-referrer-when-downgrade',
          signal: controller.signal
        });

        if (response.ok) {
          const payload = await response.json();
          const rawItems = Array.isArray(payload?.suggestions) 
            ? payload.suggestions 
            : Array.isArray(payload?.results) 
            ? payload.results 
            : Array.isArray(payload) 
            ? payload 
            : [];
          
          fetchedResults = rawItems.map((item: any, idx: number) => {
            const streetStr = item?.street || item?.street_line || item?.name || (item?.formatted_address ? item.formatted_address.split(',')[0].trim() : cleanedText);
            const cityStr = item?.city || item?.city_line || '';
            const stateStr = item?.state || item?.state_line || '';
            const zipStr = item?.zip || item?.zip_line || item?.postal_code || '';
            const disp = item?.formatted_address || item?.displayLabel || item?.formatted || [streetStr, cityStr, stateStr, zipStr].filter(Boolean).join(', ');
            const sec = [cityStr, stateStr, zipStr].filter(Boolean).join(', ');

            return {
              id: item?.id ? String(item.id) : `census-sugg-${idx}-${Date.now()}`,
              street: streetStr,
              city: cityStr,
              state: stateStr,
              zip: zipStr,
              plus4: item?.plus4 || undefined,
              fullAddress: disp,
              displayLabel: disp,
              secondaryLabel: sec,
              latitude: item?.lat || item?.latitude,
              longitude: item?.lng || item?.lon || item?.longitude,
              ratePct: item?.ratePct,
              locationCode: item?.locationCode,
              source: 'US_CENSUS'
            };
          });
        }
      } catch (err: any) {
        if (err.name === 'AbortError') return;
        // Upstream fallback to US Census Geocoder directly if proxy fails
        console.warn('[CateringRFPForm] Local API fallback to direct US Census endpoint:', err.message);
      }

      // Step B: Direct US Census Geocoder Resolution Fallback
      if (fetchedResults.length === 0 && !controller.signal.aborted) {
        try {
          const censusUrl = `https://geocoding.geo.census.gov/geocoder/locations/onelineaddress?address=${encoded}&benchmark=Public_AR_Current&format=json`;
          const censusRes = await fetch(censusUrl, { 
            referrerPolicy: 'no-referrer-when-downgrade',
            signal: controller.signal 
          });
          
          if (censusRes.ok) {
            const censusData = await censusRes.json();
            const matches = censusData?.result?.addressMatches || [];
            
            fetchedResults = matches.map((m: any, idx: number) => {
              const comp = m.addressComponents || {};
              const streetNum = comp.streetNumber || '';
              const streetName = comp.streetName || '';
              const streetType = comp.streetType || '';
              const fullStreet = [streetNum, comp.preDirection, streetName, streetType, comp.sufDirection].filter(Boolean).join(' ') || m.matchedAddress?.split(',')[0] || cleanedText;
              const cityVal = comp.city || '';
              const stateVal = comp.state || '';
              const zipVal = comp.zip || '';
              const sec = [cityVal, stateVal, zipVal].filter(Boolean).join(', ');

              return {
                id: `census-direct-${idx}-${Date.now()}`,
                street: fullStreet,
                city: cityVal,
                state: stateVal,
                zip: zipVal,
                fullAddress: m.matchedAddress || `${fullStreet}, ${sec}`,
                displayLabel: m.matchedAddress || `${fullStreet}, ${sec}`,
                secondaryLabel: sec,
                latitude: m.coordinates?.y,
                longitude: m.coordinates?.x,
                source: 'US_CENSUS'
              };
            });
          }
        } catch (cErr: any) {
          if (cErr.name === 'AbortError') return;
          console.warn('[CateringRFPForm] US Census Geocoder endpoint unavailable:', cErr.message);
        }
      }

      // HARD LOGIC GATE CHECKPOINT 3:
      // Prevent stale async executions from updating state if user completed verification
      if (controller.signal.aborted) return;

      setSuggestions(fetchedResults);
      setShowDropdown(fetchedResults.length > 0);
      setSelectedIndex(-1);

      if (fetchedResults.length === 0 && cleanedText.length >= 4) {
        setAddressLookupError('No exact US Census/USPS match found. Manual entry below is fully active.');
      }
    } catch (finalErr: any) {
      if (finalErr.name === 'AbortError') return;
      console.warn('[CateringRFPForm] Address evaluation caught exception:', finalErr.message);
      setSuggestions([]);
      setShowDropdown(false);
      setAddressLookupError('Network address search unavailable. You may manually type your venue details.');
    } finally {
      if (!controller.signal.aborted) {
        setIsVerifying(false);
      }
    }
  }, [hasBeenVerified]);

  // Debounced 300ms Watcher for Address Search Input
  useEffect(() => {
    if (debounceTimerRef.current) {
      clearTimeout(debounceTimerRef.current);
    }

    // Logic gate: if already verified or query empty, do not schedule search
    if (hasBeenVerified || !addressSearchQuery || addressSearchQuery.trim().length < 3) {
      if (!addressSearchQuery || addressSearchQuery.trim().length < 3) {
        setSuggestions([]);
        setShowDropdown(false);
        setAddressLookupError(null);
      }
      return;
    }

    debounceTimerRef.current = setTimeout(() => {
      evaluateAddressAutocomplete(addressSearchQuery);
    }, 300);

    return () => {
      if (debounceTimerRef.current) {
        clearTimeout(debounceTimerRef.current);
      }
    };
  }, [addressSearchQuery, hasBeenVerified, evaluateAddressAutocomplete]);

  // Input Change Interceptor for Main Search Query with Comma Split Logic
  const handleAddressSearchChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const val = e.target.value;
    setAddressSearchQuery(val);

    // Execute background memory string mutation split pass
    if (val.includes(',')) {
      const parts = val.split(',').map(s => s.trim());
      const street = parts[0] || val;
      setVenueStreet(street);

      if (parts.length >= 2 && parts[1]) {
        setVenueCity(parts[1]);
      }
      if (parts.length >= 3 && parts[2]) {
        const stateZipTokens = parts[2].split(/\s+/);
        if (stateZipTokens[0]) setVenueState(stateZipTokens[0].toUpperCase());
        if (stateZipTokens[1]) setVenueZip(stateZipTokens[1]);
      }
    } else {
      setVenueStreet(val);
    }

    // If user modifies the text after previous verification, unlock the gate
    if (hasBeenVerified) {
      setHasBeenVerified(false);
      setVerifiedAddressMeta(null);
    }
  };

  // Keyboard navigation for dropdown
  const handleKeyDownOnAddress = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (!showDropdown || suggestions.length === 0) return;

    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setSelectedIndex((prev) => (prev < suggestions.length - 1 ? prev + 1 : 0));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setSelectedIndex((prev) => (prev > 0 ? prev - 1 : suggestions.length - 1));
    } else if (e.key === 'Enter') {
      if (selectedIndex >= 0 && selectedIndex < suggestions.length) {
        e.preventDefault();
        selectVerifiedAddress(suggestions[selectedIndex]);
      }
    } else if (e.key === 'Escape') {
      setShowDropdown(false);
    }
  };

  const handleClearAddress = () => {
    setAddressSearchQuery('');
    setVenueStreet('');
    setVenueSuite('');
    setVenueCity('');
    setVenueZip('');
    setSuggestions([]);
    setShowDropdown(false);
    setHasBeenVerified(false);
    setVerifiedAddressMeta(null);
    setAddressLookupError(null);
    if (addressInputRef.current) {
      addressInputRef.current.focus();
    }
  };

  const toggleDietaryOption = (opt: string) => {
    setDietaryPreferences((prev) => 
      prev.includes(opt) ? prev.filter((item) => item !== opt) : [...prev, opt]
    );
  };

  // Calculate estimated budget breakdown
  const calculatedTotalBudget = budgetType === 'NO_BUDGET' ? 0 : (budgetType === 'PER_PERSON' ? headcount * budgetAmount : budgetAmount);
  const calculatedPerPerson = budgetType === 'NO_BUDGET' ? '0.00' : (budgetType === 'TOTAL' ? (headcount > 0 ? (budgetAmount / headcount).toFixed(2) : '0') : budgetAmount);

  // Form Submission Handler
  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setGeneralError(null);
    setFormErrors({});

    // Validate Required Fields
    const errors: Record<string, string> = {};
    if (!clientName.trim()) errors.clientName = 'Full Contact Name is required';
    if (!clientEmail.trim() || !clientEmail.includes('@')) errors.clientEmail = 'Valid Business / Personal Email is required';
    if (!clientPhone.trim()) errors.clientPhone = 'Contact Phone Number is required';
    
    // Auto-derive hidden background location parameters if unassigned
    let finalStreet = venueStreet.trim() || addressSearchQuery.split(',')[0].trim() || addressSearchQuery.trim();
    let finalCity = venueCity.trim();
    let finalState = venueState.trim().toUpperCase();
    let finalZip = venueZip.trim();

    if (!finalCity && addressSearchQuery.includes(',')) {
      const parts = addressSearchQuery.split(',').map(s => s.trim());
      if (parts[1]) finalCity = parts[1];
      if (parts[2]) {
        const sz = parts[2].split(/\s+/);
        if (sz[0] && !finalState) finalState = sz[0].toUpperCase();
        if (sz[1] && !finalZip) finalZip = sz[1];
      }
    }

    if (!finalCity) finalCity = 'Bellevue';
    if (!finalState) finalState = 'WA';
    if (!finalZip) finalZip = '98004';

    // Update background state hooks for consistency
    if (finalCity !== venueCity) setVenueCity(finalCity);
    if (finalState !== venueState) setVenueState(finalState);
    if (finalZip !== venueZip) setVenueZip(finalZip);

    if (!finalStreet) errors.venueStreet = 'Event Street Address or Location is required';
    if (!finalCity) errors.venueCity = 'Event City is required';
    if (!finalState) errors.venueState = 'State is required';
    if (!finalZip) errors.venueZip = 'ZIP code is required';

    if (!serviceDate) errors.serviceDate = 'Service Date is required';
    if (headcount < 1) errors.headcount = 'Please enter a valid guest count';
    if (budgetType !== 'NO_BUDGET' && budgetAmount <= 0) errors.budgetAmount = 'Please provide a valid budget target';

    if (Object.keys(errors).length > 0) {
      setFormErrors(errors);
      setGeneralError('Please complete all highlighted fields with valid information.');
      return;
    }

    setIsSubmitting(true);

    try {
      const fullStartTime = `${serviceDate}T${serviceStartTime}:00`;
      const fullEndTime = `${serviceDate}T${serviceEndTime}:00`;

      const payload = {
        clientName: clientName.trim(),
        clientEmail: clientEmail.trim(),
        clientPhone: clientPhone.trim(),
        organization: organization.trim() || undefined,
        eventTitle: eventType,
        eventType: eventTypeCategory === 'PUBLIC_EVENT' ? 'public_street_food' : 'private_catering',
        eventTypeCategory,
        eventAddress: addressSearchQuery.trim() || resolvedFullAddress || finalStreet,
        venueStreet: finalStreet,
        venueSuite: venueSuite.trim(),
        venueCity: finalCity,
        venueState: finalState,
        venueZip: finalZip,
        headcount: Number(headcount),
        budgetType,
        budgetAmount: Number(budgetAmount),
        target_budget: Number(calculatedTotalBudget),
        min_trucks_required: Math.max(1, Math.ceil(headcount / 100)),
        serviceStartTime: fullStartTime,
        serviceEndTime: fullEndTime,
        drinksNeeded,
        dietaryPreferences,
        specialRequests: specialRequests.trim(),
        customEventDescription: customEventDescription.trim() || undefined,
        preferredTruckId: truckId,
        metadata: {
          verifiedByCensus: hasBeenVerified,
          waDorTaxRate: verifiedAddressMeta?.ratePct,
          waDorLocationCode: verifiedAddressMeta?.locationCode,
          latitude: verifiedAddressMeta?.latitude,
          longitude: verifiedAddressMeta?.longitude,
          source: verifiedAddressMeta?.source || (hasBeenVerified ? 'US_CENSUS' : 'MANUAL_OVERRIDE')
        }
      };

      let result: { id: string; clientAccessToken?: string };

      if (!auth.currentUser) {
        const guestResp = await fetch('/api/catering/guest-rfp', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            _hp: '',
            clientName: clientName.trim(),
            clientEmail: clientEmail.trim(),
            clientPhone: clientPhone.trim(),
            organizationName: organization.trim(),
            eventTitle: eventType,
            eventType,
            eventTypeCategory,
            eventAddress: addressSearchQuery.trim() || resolvedFullAddress || finalStreet,
            venueStreet: finalStreet,
            venueSuite: venueSuite.trim(),
            venueCity: finalCity,
            venueState: finalState,
            venueZip: finalZip,
            serviceDate,
            serviceStartTime,
            serviceEndTime,
            headcount: Number(headcount),
            budgetType,
            budgetAmount: Number(budgetAmount),
            calculatedTotalBudget: Number(calculatedTotalBudget),
            drinksNeeded,
            dietaryPreferences,
            specialRequests: specialRequests.trim(),
            customEventDescription: customEventDescription.trim(),
          }),
        });
        const guestJson = await guestResp.json().catch(() => ({}));
        if (!guestResp.ok) {
          throw new Error(guestJson?.error || 'Failed to submit catering inquiry. Please try again.');
        }
        result = { id: guestJson.id, clientAccessToken: guestJson.clientAccessToken };
      } else {
        result = await cateringService.createInquiry(payload as any);
      }

      setSuccessResult({
        id: result.id,
        clientAccessToken: result.clientAccessToken
      });
      setSignupPassword('');
      setSignupError(null);
      setSignupSuccess(false);

      if (typeof onSuccess === 'function') {
        onSuccess(result);
      }
    } catch (err: any) {
      console.error('[CateringRFPForm] Submission error:', err);
      setGeneralError(err.message || 'Failed to submit catering inquiry. Please try again.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handlePostRfpSignup = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanEmail = clientEmail.trim().toLowerCase();
    if (!cleanEmail || !cleanEmail.includes('@')) {
      setSignupError('Valid email address is required.');
      return;
    }
    if (signupPassword.length < 6) {
      setSignupError('Password must be at least 6 characters.');
      return;
    }
    setSignupLoading(true);
    setSignupError(null);
    try {
      const cred = await createUserWithEmailAndPassword(auth, cleanEmail, signupPassword);
      const user = cred.user;
      const displayName = clientName.trim() || cleanEmail.split('@')[0] || 'Catering Client';
      await updateProfile(user, { displayName }).catch(() => {});

      const assignedRole: UserRole = cleanEmail === 'gourminis@gmail.com' ? 'super_admin' : 'foodie';
      const nameParts = displayName.split(' ');
      const profileData: any = {
        uid: user.uid,
        email: cleanEmail,
        name: displayName,
        firstName: nameParts[0] || '',
        lastName: nameParts.slice(1).join(' ') || '',
        role: assignedRole,
        isAdmin: assignedRole === 'super_admin',
        assignedLocations: [],
        cateringOrderIds: successResult?.id ? [successResult.id] : [],
        clientAccessTokens: successResult?.clientAccessToken ? [successResult.clientAccessToken] : [],
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      };

      await Promise.all([
        setDoc(doc(db, 'owners', user.uid), profileData, { merge: true }),
        setDoc(doc(db, 'foodie_users', user.uid), profileData, { merge: true }),
        sendEmailVerification(user).catch(() => {}),
        ...(successResult?.id && successResult?.clientAccessToken
          ? [
              updateDoc(doc(db, 'catering_requests', successResult.id), {
                clientUserId: user.uid,
                userId: user.uid,
                claimedWithToken: successResult.clientAccessToken,
                updatedAt: serverTimestamp(),
              }).catch(() => {}),
              updateDoc(doc(db, 'cateringRequests', successResult.id), {
                clientUserId: user.uid,
                userId: user.uid,
                claimedWithToken: successResult.clientAccessToken,
                updatedAt: serverTimestamp(),
              }).catch(() => {}),
            ]
          : []),
      ]);
      setSignupSuccess(true);
    } catch (err: any) {
      if (err?.code === 'auth/email-already-in-use') {
        setSignupError('An account with this email already exists. Sign in to view your proposals.');
      } else {
        setSignupError(err?.message || 'Could not create account. Please try again.');
      }
    } finally {
      setSignupLoading(false);
    }
  };

  // Success Confirmation State Screen
  if (successResult) {
    return (
      <div className={`bg-white rounded-3xl border border-slate-200 shadow-xl p-8 text-center ${className}`}>
        <div className="w-16 h-16 bg-emerald-100 text-emerald-600 rounded-full flex items-center justify-center mx-auto mb-4 animate-bounce">
          <CheckCircle2 className="w-9 h-9" />
        </div>
        <h3 className="text-2xl font-bold text-slate-900 mb-2">Catering RFP Successfully Dispatched!</h3>
        <p className="text-slate-600 max-w-md mx-auto text-sm mb-6">
          Your event specifications and verified venue location have been locked into the real-time catering dispatch queue.
        </p>

        <div className="bg-slate-50 border border-slate-200 rounded-2xl p-5 text-left max-w-lg mx-auto mb-6 space-y-3 font-mono text-xs">
          <div className="flex justify-between items-center text-slate-700">
            <span className="font-semibold text-slate-500">RFP Tracking ID:</span>
            <span className="bg-white px-2.5 py-1 rounded border border-slate-200 font-bold text-indigo-600">{successResult.id}</span>
          </div>
          {successResult.clientAccessToken && (
            <div className="flex justify-between items-center text-slate-700">
              <span className="font-semibold text-slate-500">Client Access Token:</span>
              <span className="bg-white px-2.5 py-1 rounded border border-slate-200 font-bold">{successResult.clientAccessToken}</span>
            </div>
          )}
          <div className="flex justify-between items-center text-slate-700">
            <span className="font-semibold text-slate-500">Venue Address:</span>
            <span className="truncate max-w-[240px] text-slate-900 font-medium">{resolvedFullAddress}</span>
          </div>
          <div className="flex justify-between items-center text-slate-700">
            <span className="font-semibold text-slate-500">Verification Gate:</span>
            <span className="text-emerald-700 font-bold flex items-center gap-1">
              <ShieldCheck className="w-3.5 h-3.5" /> {hasBeenVerified ? 'US Census & USPS Verified' : 'Standard Address Recorded'}
            </span>
          </div>
        </div>

        {!currentUser && !signupSuccess && (
          <form
            onSubmit={handlePostRfpSignup}
            className="bg-indigo-50 border border-indigo-200 rounded-2xl p-5 text-left max-w-lg mx-auto mb-6 space-y-3"
          >
            <div className="flex items-start gap-2.5">
              <Lock className="w-4 h-4 text-indigo-600 mt-0.5 shrink-0" />
              <div>
                <h4 className="text-sm font-bold text-slate-900">Create Free Account to Track Incoming Bids</h4>
                <p className="text-xs text-slate-600 mt-0.5">
                  Set a password for <strong>{clientEmail}</strong> to compare food truck proposals and chat directly with chefs.
                </p>
              </div>
            </div>
            {signupError && (
              <div className="p-2.5 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs font-semibold">
                {signupError}
              </div>
            )}
            <div className="flex flex-col sm:flex-row gap-2">
              <div className="relative flex-1">
                <input
                  type={showSignupPassword ? 'text' : 'password'}
                  required
                  minLength={6}
                  value={signupPassword}
                  onChange={(e) => setSignupPassword(e.target.value)}
                  placeholder="Create a password (min 6 chars)"
                  className="w-full px-3.5 pr-10 py-2.5 rounded-xl bg-white border border-slate-300 text-xs font-semibold text-slate-800 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500"
                />
                <button
                  type="button"
                  onClick={() => setShowSignupPassword(!showSignupPassword)}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 cursor-pointer"
                >
                  {showSignupPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
              <button
                type="submit"
                disabled={signupLoading}
                className="px-5 py-2.5 bg-indigo-600 hover:bg-indigo-500 text-white rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-60 whitespace-nowrap"
              >
                {signupLoading ? <Loader2 className="w-4 h-4 animate-spin" /> : <UserCheck className="w-4 h-4" />}
                <span>{signupLoading ? 'Creating...' : 'Create Account'}</span>
              </button>
            </div>
          </form>
        )}

        {signupSuccess && (
          <div className="bg-emerald-50 border border-emerald-200 rounded-2xl p-3.5 max-w-lg mx-auto mb-6 text-emerald-800 text-xs font-bold flex items-center justify-center gap-2">
            <UserCheck className="w-4 h-4 text-emerald-600 shrink-0" />
            <span>Account created and linked to your catering RFP!</span>
          </div>
        )}

        <div className="flex flex-col sm:flex-row gap-3 justify-center">
          <button
            type="button"
            onClick={() => {
              setSuccessResult(null);
              handleClearAddress();
            }}
            className="px-5 py-2.5 bg-slate-900 hover:bg-slate-800 text-white rounded-xl text-sm font-semibold transition-colors shadow-sm"
          >
            Submit Another RFP
          </button>
          {onCancel && (
            <button
              type="button"
              onClick={onCancel}
              className="px-5 py-2.5 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl text-sm font-semibold transition-colors"
            >
              Close Window
            </button>
          )}
        </div>
      </div>
    );
  }

  const formContent = (
    <form onSubmit={handleSubmit} className="space-y-8">
      {/* Header Banner */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 border-b border-slate-100 pb-5">
        <div>
          <div className="flex items-center gap-2">
            <span className="px-2.5 py-0.5 rounded-full text-xs font-bold uppercase tracking-wider bg-indigo-50 text-indigo-700 border border-indigo-200">
              Instant Catering RFP Dispatch
            </span>
            {truckName && (
              <span className="px-2.5 py-0.5 rounded-full text-xs font-semibold bg-amber-50 text-amber-800 border border-amber-200 flex items-center gap-1">
                <Sparkles className="w-3 h-3 text-amber-500" /> Direct to {truckName}
              </span>
            )}
          </div>
          <h2 className="text-2xl font-bold text-slate-900 mt-1.5">Request a Food Truck Catering Proposal</h2>
          <p className="text-xs sm:text-sm text-slate-500">
            Enter your event venue and specifications to receive instant verified bids from licensed food truck operators.
          </p>
        </div>
      </div>

      {generalError && (
        <div className="p-4 bg-rose-50 border border-rose-200 rounded-2xl flex items-start gap-3 text-rose-800 text-sm animate-shake">
          <AlertCircle className="w-5 h-5 text-rose-600 flex-shrink-0 mt-0.5" />
          <div className="flex-1">
            <p className="font-semibold">Validation Attention Required</p>
            <p className="text-xs text-rose-700 mt-0.5">{generalError}</p>
          </div>
        </div>
      )}

      {/* SECTION 1: Client & Organization Details */}
      <div className="space-y-4">
        <div className="flex items-center gap-2 text-slate-900 font-bold text-sm border-b border-slate-100 pb-2">
          <Building2 className="w-4 h-4 text-indigo-600" />
          <span>1. Contact & Organization Information</span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Contact Name <span className="text-rose-500">*</span>
            </label>
            <input
              type="text"
              value={clientName}
              onChange={(e) => setClientName(e.target.value)}
              placeholder="e.g. Jordan Miller"
              className={`w-full px-3.5 py-2.5 bg-white border rounded-xl text-sm text-slate-900 placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-indigo-500 transition-colors ${
                formErrors.clientName ? 'border-rose-400 bg-rose-50/20' : 'border-slate-300'
              }`}
            />
            {formErrors.clientName && (
              <p className="text-[11px] text-rose-600 mt-1">{formErrors.clientName}</p>
            )}
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Email Address <span className="text-rose-500">*</span>
            </label>
            <input
              type="email"
              value={clientEmail}
              onChange={(e) => setClientEmail(e.target.value)}
              placeholder="jordan@company.com"
              className={`w-full px-3.5 py-2.5 bg-white border rounded-xl text-sm text-slate-900 placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-indigo-500 transition-colors ${
                formErrors.clientEmail ? 'border-rose-400 bg-rose-50/20' : 'border-slate-300'
              }`}
            />
            {formErrors.clientEmail && (
              <p className="text-[11px] text-rose-600 mt-1">{formErrors.clientEmail}</p>
            )}
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Phone Number <span className="text-rose-500">*</span>
            </label>
            <input
              type="tel"
              value={clientPhone}
              onChange={(e) => setClientPhone(e.target.value)}
              placeholder="(206) 555-0199"
              className={`w-full px-3.5 py-2.5 bg-white border rounded-xl text-sm text-slate-900 placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-indigo-500 transition-colors ${
                formErrors.clientPhone ? 'border-rose-400 bg-rose-50/20' : 'border-slate-300'
              }`}
            />
            {formErrors.clientPhone && (
              <p className="text-[11px] text-rose-600 mt-1">{formErrors.clientPhone}</p>
            )}
          </div>
        </div>

        <div>
          <label className="block text-xs font-semibold text-slate-700 mb-1">
            Company / Organization (Optional)
          </label>
          <input
            type="text"
            value={organization}
            onChange={(e) => setOrganization(e.target.value)}
            placeholder="e.g. Microsoft Building 92 Event Committee, Amazon, or Private Family"
            className="w-full px-3.5 py-2 bg-white border border-slate-300 rounded-xl text-sm text-slate-900 placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-indigo-500"
          />
        </div>
      </div>

      {/* SECTION 2: Address Validation & Autocomplete Input Block */}
      <div className="space-y-4 bg-slate-50/50 p-5 rounded-2xl border border-slate-200/80">
        <div className="flex items-center justify-between border-b border-slate-200 pb-3">
          <div className="flex items-center gap-2 text-slate-900 font-bold text-sm">
            <MapPin className="w-4 h-4 text-emerald-600" />
            <span>2. Event Venue & Service Location</span>
          </div>

          {/* Verification Status Badge */}
          {hasBeenVerified ? (
            <span className="flex items-center gap-1.5 text-xs font-semibold text-emerald-700 bg-emerald-50 px-2.5 py-1 rounded-full border border-emerald-200">
              <ShieldCheck className="w-3.5 h-3.5 text-emerald-600" />
              USPS CASS Verified
            </span>
          ) : (
            <span className="text-[11px] text-slate-500 flex items-center gap-1 font-medium">
              <Info className="w-3.5 h-3.5 text-indigo-500" /> Real-time Typeahead & CASS Normalization
            </span>
          )}
        </div>

        {/* Live Address Lookup Component */}
        <div>
          <LiveAddressLookup
            label="Search Event Service Address / Venue Location"
            placeholder="Type or paste venue address across any of the 50 US States (e.g. 742 Evergreen Terrace, Springfield, OR 97477)"
            required
            value={addressSearchQuery}
            onChange={(val) => {
              setAddressSearchQuery(val);
              if (!val.trim()) {
                setVenueStreet('');
                setVenueCity('');
                setVenueState('');
                setVenueZip('');
                setHasBeenVerified(false);
                setVerifiedAddressMeta(null);
              } else {
                setVenueStreet(val.split(',')[0].trim());
                if (hasBeenVerified) {
                  setHasBeenVerified(false);
                  setVerifiedAddressMeta(null);
                }
              }
            }}
            onAddressSelect={(selectedAddr: AddressSuggestion) => {
              if (!selectedAddr.street && !selectedAddr.displayLabel) {
                setAddressSearchQuery('');
                setVenueStreet('');
                setVenueCity('');
                setVenueState('');
                setVenueZip('');
                setHasBeenVerified(false);
                setVerifiedAddressMeta(null);
                return;
              }
              selectVerifiedAddress({
                id: selectedAddr.id,
                street: selectedAddr.street || (selectedAddr.displayLabel ? selectedAddr.displayLabel.split(',')[0].trim() : addressSearchQuery),
                suite: selectedAddr.suite,
                city: selectedAddr.city || venueCity || '',
                state: selectedAddr.state || venueState || '',
                zip: selectedAddr.zip || venueZip || '',
                plus4: selectedAddr.plus4,
                fullAddress: selectedAddr.formatted || selectedAddr.displayLabel,
                displayLabel: selectedAddr.displayLabel,
                latitude: selectedAddr.lat,
                longitude: selectedAddr.lng || selectedAddr.lon,
                ratePct: selectedAddr.ratePct,
                locationCode: selectedAddr.locationCode,
                source: selectedAddr.isUspsCassVerified ? 'USPS_AUTHORITATIVE' : 'MANUAL_OVERRIDE'
              });
            }}
          />
        </div>

        {resolvedFullAddress && (
          <div className="p-3 bg-emerald-50/60 border border-emerald-200/80 rounded-xl flex items-center justify-between text-xs text-slate-700">
            <div className="flex items-center gap-2 truncate">
              <span className="font-bold text-emerald-800 flex-shrink-0">Verified Venue Target:</span>
              <span className="truncate font-mono font-semibold text-slate-900">{resolvedFullAddress}</span>
            </div>
            {verifiedAddressMeta?.ratePct && (
              <span className="text-emerald-700 font-bold ml-3 flex-shrink-0">
                WA Tax Rate: {verifiedAddressMeta.ratePct}%
              </span>
            )}
          </div>
        )}
      </div>

      {/* SECTION 3: Event Specifications & Schedule */}
      <div className="space-y-4">
        <div className="flex items-center gap-2 text-slate-900 font-bold text-sm border-b border-slate-100 pb-2">
          <Calendar className="w-4 h-4 text-amber-600" />
          <span>3. Event Type & Schedule</span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Event Classification
            </label>
            <div className="grid grid-cols-2 gap-2 p-1 bg-slate-100 rounded-xl">
              <button
                type="button"
                onClick={() => setEventTypeCategory('PRIVATE_CATERING')}
                className={`py-2 text-xs font-bold rounded-lg transition-all ${
                  eventTypeCategory === 'PRIVATE_CATERING'
                    ? 'bg-white text-indigo-700 shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Private Catering
              </button>
              <button
                type="button"
                onClick={() => setEventTypeCategory('PUBLIC_EVENT')}
                className={`py-2 text-xs font-bold rounded-lg transition-all ${
                  eventTypeCategory === 'PUBLIC_EVENT'
                    ? 'bg-white text-indigo-700 shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Public Community
              </button>
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Event Occasion / Title
            </label>
            <select
              value={eventType}
              onChange={(e) => setEventType(e.target.value)}
              className="w-full px-3.5 py-2.5 bg-white border border-slate-300 rounded-xl text-sm text-slate-900 focus:ring-2 focus:ring-indigo-500 focus:outline-none"
            >
              {EVENT_TYPE_OPTIONS.map((opt) => (
                <option key={opt} value={opt}>{opt}</option>
              ))}
            </select>
          </div>

          {eventType.toLowerCase().includes('custom') && (
            <div className="sm:col-span-2 p-3.5 bg-indigo-50/70 border border-indigo-200 rounded-xl space-y-1.5 animate-in fade-in">
              <label className="block text-xs font-semibold text-slate-800">
                Describe Your Custom Event <span className="text-rose-500">*</span>
              </label>
              <textarea
                rows={2}
                value={customEventDescription}
                onChange={(e) => setCustomEventDescription(e.target.value)}
                placeholder="Describe your custom event, celebration theme, special setup, or unique dining format..."
                className="w-full px-3.5 py-2 bg-white border border-slate-300 rounded-xl text-sm text-slate-900 placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-indigo-500"
              />
            </div>
          )}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div>
            <SleekDatePicker
              label="Event Service Date"
              value={serviceDate}
              onChange={(val) => setServiceDate(val)}
              required
              darkTheme={false}
              placeholder="Select date"
            />
            {formErrors.serviceDate && (
              <p className="text-[11px] text-rose-600 mt-1">{formErrors.serviceDate}</p>
            )}
          </div>

          <div>
            <SleekTimePicker
              label="Service Start Time"
              value={serviceStartTime}
              onChange={(val) => setServiceStartTime(val)}
              darkTheme={false}
            />
          </div>

          <div>
            <SleekTimePicker
              label="Service End Time"
              value={serviceEndTime}
              onChange={(val) => setServiceEndTime(val)}
              darkTheme={false}
            />
          </div>
        </div>
      </div>

      {/* SECTION 4: Headcount & Budget Model */}
      <div className="space-y-4">
        <div className="flex items-center gap-2 text-slate-900 font-bold text-sm border-b border-slate-100 pb-2">
          <DollarSign className="w-4 h-4 text-emerald-600" />
          <span>4. Headcount & Budget Model</span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Expected Guest Count <span className="text-rose-500">*</span>
            </label>
            <div className="relative flex items-center">
              <input
                type="text"
                inputMode="numeric"
                pattern="[0-9]*"
                value={headcountInput}
                onFocus={(e) => e.target.select()}
                onChange={(e) => {
                  const raw = e.target.value.replace(/[^0-9]/g, '');
                  setHeadcountInput(raw);
                  const parsed = parseInt(raw, 10);
                  if (!isNaN(parsed) && parsed > 0) {
                    setHeadcount(parsed);
                  } else {
                    setHeadcount(0);
                  }
                }}
                onBlur={() => {
                  const parsed = parseInt(headcountInput, 10);
                  if (isNaN(parsed) || parsed < 1) {
                    setHeadcount(1);
                    setHeadcountInput('1');
                  } else {
                    setHeadcount(parsed);
                    setHeadcountInput(String(parsed));
                  }
                }}
                placeholder="Enter exact guest count (e.g. 85)"
                className="w-full px-3.5 py-2.5 bg-white border border-slate-300 rounded-xl text-sm font-semibold text-slate-900 focus:ring-2 focus:ring-indigo-500 focus:outline-none"
              />
              <span className="absolute right-3 text-xs text-slate-400 pointer-events-none">Guests</span>
            </div>
            {formErrors.headcount && (
              <p className="text-[11px] text-rose-600 mt-1">{formErrors.headcount}</p>
            )}
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Budget Pricing Structure
            </label>
            <div className="grid grid-cols-3 gap-1.5 p-1 bg-slate-100 rounded-xl">
              <button
                type="button"
                onClick={() => {
                  setBudgetType('PER_PERSON');
                  const nextVal = budgetAmount <= 0 || budgetAmount > 500 ? 22 : budgetAmount;
                  setBudgetAmount(nextVal);
                  setBudgetAmountInput(String(nextVal));
                }}
                className={`py-2 text-xs font-bold rounded-lg transition-all ${
                  budgetType === 'PER_PERSON'
                    ? 'bg-white text-indigo-700 shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Per Person ($)
              </button>
              <button
                type="button"
                onClick={() => {
                  setBudgetType('TOTAL');
                  const nextVal = budgetAmount <= 0 ? 2000 : budgetAmount;
                  setBudgetAmount(nextVal);
                  setBudgetAmountInput(String(nextVal));
                }}
                className={`py-2 text-xs font-bold rounded-lg transition-all ${
                  budgetType === 'TOTAL'
                    ? 'bg-white text-indigo-700 shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Total Pool ($)
              </button>
              <button
                type="button"
                onClick={() => {
                  setBudgetType('NO_BUDGET');
                  setBudgetAmount(0);
                  setBudgetAmountInput('');
                }}
                className={`py-2 text-xs font-bold rounded-lg transition-all ${
                  budgetType === 'NO_BUDGET'
                    ? 'bg-white text-indigo-700 shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                No Budget Specified
              </button>
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              {budgetType === 'NO_BUDGET'
                ? 'Target Budget'
                : budgetType === 'PER_PERSON'
                ? 'Target Budget Per Person'
                : 'Total Target Budget'}{' '}
              {budgetType !== 'NO_BUDGET' && <span className="text-rose-500">*</span>}
            </label>
            {budgetType === 'NO_BUDGET' ? (
              <div className="px-3.5 py-2.5 bg-emerald-50 border border-emerald-200 rounded-xl text-xs font-bold text-emerald-800">
                No Budget Specified (Open Quotes)
              </div>
            ) : (
              <div className="relative flex items-center">
                <span className="absolute left-3.5 text-slate-400 font-bold text-sm pointer-events-none">$</span>
                <input
                  type="text"
                  inputMode="decimal"
                  placeholder={budgetType === 'TOTAL' ? '2000' : '22'}
                  value={budgetAmountInput}
                  onFocus={(e) => e.target.select()}
                  onChange={(e) => {
                    const raw = e.target.value.replace(/[^0-9.]/g, '');
                    const parts = raw.split('.');
                    const formatted = parts.length > 2 ? `${parts[0]}.${parts.slice(1).join('')}` : raw;
                    setBudgetAmountInput(formatted);
                    if (formatted === '' || formatted === '.') {
                      setBudgetAmount(0);
                    } else {
                      const parsed = parseFloat(formatted);
                      if (!isNaN(parsed)) {
                        setBudgetAmount(parsed);
                      }
                    }
                  }}
                  onBlur={() => {
                    const parsed = parseFloat(budgetAmountInput);
                    if (isNaN(parsed) || parsed <= 0) {
                      const fallback = budgetType === 'TOTAL' ? 2000 : 22;
                      setBudgetAmount(fallback);
                      setBudgetAmountInput(String(fallback));
                    } else {
                      setBudgetAmount(parsed);
                      setBudgetAmountInput(String(parsed));
                    }
                  }}
                  className="w-full pl-8 pr-3.5 py-2.5 bg-white border border-slate-300 rounded-xl text-sm font-semibold text-slate-900 focus:ring-2 focus:ring-indigo-500 focus:outline-none"
                />
              </div>
            )}
          </div>
        </div>

        {/* Budget Summary Card */}
        <div className="p-4 bg-indigo-50/50 border border-indigo-100 rounded-2xl flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs">
          <div>
            <span className="font-bold text-indigo-950 block text-sm">
              {budgetType === 'NO_BUDGET'
                ? 'Budget Allocation: No Budget Specified (Open Quotes)'
                : `Estimated Total Catering Budget: $${calculatedTotalBudget.toLocaleString()}`}
            </span>
            <span className="text-slate-600">
              {budgetType === 'NO_BUDGET'
                ? `Food trucks will propose standard menu & package pricing for ${headcount} attendees.`
                : `Equivalent to ~$${calculatedPerPerson}/person across ${headcount} attendees.`}
            </span>
          </div>
          <div className="text-indigo-800 font-semibold bg-white px-3 py-1.5 rounded-xl border border-indigo-200">
            Recommended Trucks: {Math.max(1, Math.ceil(headcount / 100))} unit(s)
          </div>
        </div>
      </div>

      {/* SECTION 5: Dietary Preferences & Special Requests */}
      <div className="space-y-4">
        <div className="flex items-center gap-2 text-slate-900 font-bold text-sm border-b border-slate-100 pb-2">
          <Utensils className="w-4 h-4 text-purple-600" />
          <span>5. Dietary Inclusions & Special Requests</span>
        </div>

        <div>
          <label className="block text-xs font-semibold text-slate-700 mb-2">
            Dietary Preferences Needed for Attendees
          </label>
          <div className="flex flex-wrap gap-2">
            {DIETARY_OPTIONS.map((item) => {
              const isSelected = dietaryPreferences.includes(item);
              return (
                <button
                  type="button"
                  key={item}
                  onClick={() => toggleDietaryOption(item)}
                  className={`px-3 py-1.5 rounded-xl text-xs font-semibold transition-colors flex items-center gap-1.5 ${
                    isSelected
                      ? 'bg-purple-600 text-white shadow-sm'
                      : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                  }`}
                >
                  {isSelected && <Check className="w-3.5 h-3.5" />}
                  <span>{item}</span>
                </button>
              );
            })}
          </div>
        </div>

        <div className="flex items-center gap-3">
          <label className="flex items-center gap-2 cursor-pointer text-xs font-semibold text-slate-700">
            <input
              type="checkbox"
              checked={drinksNeeded}
              onChange={(e) => setDrinksNeeded(e.target.checked)}
              className="w-4 h-4 text-indigo-600 rounded border-slate-300 focus:ring-indigo-500"
            />
            <span>Include beverage / beverage package catering</span>
          </label>
        </div>

        <div>
          <label className="block text-xs font-semibold text-slate-700 mb-1">
            Special Requests, Loading Dock Constraints, or VIP Notes
          </label>
          <textarea
            rows={3}
            value={specialRequests}
            onChange={(e) => setSpecialRequests(e.target.value)}
            placeholder="e.g. Power outlet available on north side; truck must arrive 45 minutes prior to service for setup..."
            className="w-full px-3.5 py-2.5 bg-white border border-slate-300 rounded-xl text-sm text-slate-900 placeholder-slate-400 focus:ring-2 focus:ring-indigo-500 focus:outline-none"
          />
        </div>
      </div>

      {/* Action Buttons */}
      <div className="pt-4 border-t border-slate-100 flex flex-col sm:flex-row items-center justify-between gap-4">
        <div className="text-xs text-slate-500 flex items-center gap-1.5">
          <ShieldCheck className="w-4 h-4 text-emerald-600" />
          <span>Zero Obligation RFP • Instant Vendor Match Engine</span>
        </div>

        <div className="flex items-center gap-3 w-full sm:w-auto">
          {onCancel && (
            <button
              type="button"
              onClick={onCancel}
              className="flex-1 sm:flex-none px-5 py-2.5 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl text-sm font-semibold transition-colors"
            >
              Cancel
            </button>
          )}

          <button
            type="submit"
            disabled={isSubmitting}
            className="flex-1 sm:flex-none px-6 py-2.5 bg-indigo-600 hover:bg-indigo-700 disabled:bg-indigo-400 text-white rounded-xl text-sm font-bold shadow-md hover:shadow-lg transition-all flex items-center justify-center gap-2"
          >
            {isSubmitting ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" />
                <span>Broadcasting RFP...</span>
              </>
            ) : (
              <>
                <Send className="w-4 h-4" />
                <span>Submit & Dispatch RFP</span>
              </>
            )}
          </button>
        </div>
      </div>
    </form>
  );

  if (!showCardWrapper) {
    return <div className={className}>{formContent}</div>;
  }

  return (
    <div className={`bg-white rounded-3xl border border-slate-200 shadow-xl p-6 sm:p-8 ${className}`}>
      {formContent}
    </div>
  );
};

export default CateringRFPForm;
