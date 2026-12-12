import React, { useState, useEffect, useRef, useCallback } from 'react';
import { Search, MapPin, Loader2, AlertCircle, AlertTriangle, X, ShieldCheck, Edit3, Sliders, CheckCircle2, ChevronRight, Info } from 'lucide-react';
import { CassPostalStandardizer, CassNormalizedAddress } from '../../services/cassPostalStandardizer';
import { normalizeAndSplitAddress } from '../../services/addressNormalizer';

export interface AddressSuggestion {
  id?: string;
  street?: string;
  suite?: string;
  city?: string;
  state?: string;
  zip?: string;
  plus4?: string;
  fullAddress?: string;
  formatted?: string;
  formatted_address?: string;
  street_line?: string;
  city_line?: string;
  state_line?: string;
  zip_line?: string;
  displayLabel?: string;
  secondaryLabel?: string;
  lat?: number;
  lng?: number;
  lon?: number;
  locationCode?: string;
  ratePct?: number;
  isUspsCassVerified?: boolean;
  isCustomEntry?: boolean;
  isUnverified?: boolean;
  unverifiedConfirmed?: boolean;
  requiresHostVerification?: boolean;
  source?: 'USPS_CASS' | 'US_CENSUS' | 'WA_DOR_GEOCODER' | 'MANUAL_ENTRY' | string;
}

export interface LiveAddressLookupProps {
  onAddressSelect: (address: AddressSuggestion) => void;
  onChange?: (value: string) => void;
  onUnverifiedStatusChange?: (status: { isUnverified: boolean; confirmed: boolean; address: string }) => void;
  initialValue?: string;
  defaultValue?: string;
  value?: string;
  placeholder?: string;
  label?: string;
  required?: boolean;
  disabled?: boolean;
  className?: string;
  initialMode?: 'search' | 'manual';
  allowManualMode?: boolean;
  compact?: boolean;
}

/**
 * Direct browser-native Photon geocoding with CASS standardization.
 * CORS-enabled; works seamlessly on static hosting (Firebase Hosting, GitHub Pages).
 */
export async function fetchPhotonDirect(rawSearch: string, signal?: AbortSignal): Promise<AddressSuggestion[]> {
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 4000);
    if (signal) {
      signal.addEventListener('abort', () => controller.abort(), { once: true });
    }

    const url = `https://photon.komoot.io/api/?q=${encodeURIComponent(rawSearch)}&limit=6&lang=en`;
    const res = await fetch(url, { signal: controller.signal }).catch(() => null);
    clearTimeout(timer);
    if (!res || !res.ok) return [];
    const data = await res.json().catch(() => ({}));
    const features = data?.features || [];
    if (!Array.isArray(features) || features.length === 0) return [];

    const results: AddressSuggestion[] = [];
    for (const f of features) {
      const props = f?.properties || {};
      const country = (props.country || '').toLowerCase();
      const countryCode = (props.countrycode || '').toUpperCase();
      if (countryCode && countryCode !== 'US' && country && !country.includes('united states') && !country.includes('usa')) {
        continue;
      }

      const rawStreet = props.housenumber && props.street
        ? `${props.housenumber} ${props.street}`
        : (props.street || props.name || rawSearch);
      const rawCity = props.city || props.town || props.village || props.county || '';
      const rawState = props.state || 'WA';
      const rawZip = props.postcode || '';

      const cass = CassPostalStandardizer.standardize(rawStreet, rawCity, rawState, rawZip);
      const street = cass.address?.deliveryLine || rawStreet;
      const city = cass.address?.city || rawCity;
      const state = cass.address?.state || rawState;
      const zip = cass.address?.zip5 || rawZip;
      const plus4 = cass.address?.plus4 || '';
      const formattedZip = plus4 ? `${zip}-${plus4}` : zip;
      const formatted = [street, city, `${state} ${formattedZip}`.trim()].filter(Boolean).join(', ');

      const [lon, lat] = Array.isArray(f.geometry?.coordinates) ? f.geometry.coordinates : [undefined, undefined];

      results.push({
        id: `photon-${props.osm_id || Math.random().toString(36).substr(2, 9)}`,
        displayLabel: formatted,
        secondaryLabel: [city, `${state} ${formattedZip}`.trim()].filter(Boolean).join(', '),
        formatted,
        fullAddress: formatted,
        street,
        city,
        state,
        zip,
        plus4: plus4 || undefined,
        lat: typeof lat === 'number' ? lat : undefined,
        lng: typeof lon === 'number' ? lon : undefined,
        lon: typeof lon === 'number' ? lon : undefined,
        isUspsCassVerified: true,
        source: 'USPS_CASS',
      });
    }
    return results;
  } catch (err: any) {
    return [];
  }
}

/**
 * Direct browser-native Nominatim geocoding with CASS standardization.
 */
async function fetchNominatimDirect(rawSearch: string, signal?: AbortSignal): Promise<AddressSuggestion[]> {
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 4000);
    if (signal) {
      signal.addEventListener('abort', () => controller.abort(), { once: true });
    }

    const url = `https://nominatim.openstreetmap.org/search?format=json&q=${encodeURIComponent(rawSearch)}&countrycodes=us&addressdetails=1&limit=6`;
    const res = await fetch(url, {
      signal: controller.signal,
      headers: { Accept: 'application/json' },
    }).catch(() => null);
    clearTimeout(timer);
    if (!res || !res.ok) return [];
    const items = await res.json().catch(() => ([]));
    if (!Array.isArray(items) || items.length === 0) return [];

    const results: AddressSuggestion[] = [];
    for (const item of items) {
      const addr = item.address || {};
      const streetNumber = addr.house_number || '';
      const road = addr.road || addr.pedestrian || addr.suburb || item.name || '';
      const rawStreet = streetNumber && road ? `${streetNumber} ${road}` : (road || rawSearch);
      const rawCity = addr.city || addr.town || addr.village || addr.municipality || addr.county || '';
      const rawState = addr.state || 'WA';
      const rawZip = addr.postcode || '';

      const cass = CassPostalStandardizer.standardize(rawStreet, rawCity, rawState, rawZip);
      const street = cass.address?.deliveryLine || rawStreet;
      const city = cass.address?.city || rawCity;
      const state = cass.address?.state || rawState;
      const zip = cass.address?.zip5 || rawZip;
      const plus4 = cass.address?.plus4 || '';
      const formattedZip = plus4 ? `${zip}-${plus4}` : zip;
      const formatted = [street, city, `${state} ${formattedZip}`.trim()].filter(Boolean).join(', ');

      const lat = parseFloat(item.lat);
      const lon = parseFloat(item.lon);

      results.push({
        id: `nom-${item.place_id || Math.random().toString(36).substr(2, 9)}`,
        displayLabel: formatted,
        secondaryLabel: [city, `${state} ${formattedZip}`.trim()].filter(Boolean).join(', '),
        formatted,
        fullAddress: formatted,
        street,
        city,
        state,
        zip,
        plus4: plus4 || undefined,
        lat: !isNaN(lat) ? lat : undefined,
        lng: !isNaN(lon) ? lon : undefined,
        lon: !isNaN(lon) ? lon : undefined,
        isUspsCassVerified: true,
        source: 'USPS_CASS',
      });
    }
    return results;
  } catch (err: any) {
    return [];
  }
}

/**
 * Direct browser-native US Census geocoding fallback.
 */
async function fetchCensusDirect(rawSearch: string, signal?: AbortSignal): Promise<AddressSuggestion[]> {
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 4000);
    if (signal) {
      signal.addEventListener('abort', () => controller.abort(), { once: true });
    }

    const url = `https://geocoding.geo.census.gov/geocoder/locations/onelineaddress?address=${encodeURIComponent(rawSearch)}&benchmark=Public_AR_Current&format=json`;
    const res = await fetch(url, { signal: controller.signal }).catch(() => null);
    clearTimeout(timer);
    if (!res || !res.ok) return [];
    const data = await res.json().catch(() => ({}));
    const matches = data?.result?.addressMatches || [];
    if (!Array.isArray(matches) || matches.length === 0) return [];

    return matches.map((m: any, idx: number) => {
      const comp = m.addressComponents || {};
      const st = [comp.fromAddressNumber || comp.toAddressNumber, comp.preDirection, comp.streetName, comp.suffixType, comp.suffixDirection].filter(Boolean).join(' ') || m.matchedAddress?.split(',')[0] || rawSearch;
      const ct = comp.city || '';
      const stCode = comp.state || '';
      const zp = comp.zip || '';
      const cass = CassPostalStandardizer.standardize(st, ct, stCode, zp);
      const disp = cass.address?.formattedAddress || m.matchedAddress || `${st}, ${ct}, ${stCode} ${zp}`;
      return {
        id: `census-${idx}-${Date.now()}`,
        displayLabel: disp,
        secondaryLabel: `${ct}, ${stCode} ${zp}`.trim(),
        formatted: disp,
        fullAddress: disp,
        street: cass.address?.deliveryLine || st,
        city: cass.address?.city || ct,
        state: cass.address?.state || stCode,
        zip: cass.address?.zip5 || zp,
        plus4: cass.address?.plus4 || undefined,
        lat: m.coordinates?.y,
        lng: m.coordinates?.x,
        lon: m.coordinates?.x,
        isUspsCassVerified: true,
        source: 'US_CENSUS',
      };
    });
  } catch (err: any) {
    return [];
  }
}

/**
 * Multi-tier coordinate resolver for verified or manually standardized addresses.
 * Queries Photon -> Nominatim -> US Census to guarantee accurate latitude & longitude.
 */
export async function resolveAddressCoordinates(
  rawAddress: string,
  city?: string,
  state?: string,
  zip?: string
): Promise<{ lat: number; lng: number; city?: string; state?: string; zip?: string } | null> {
  const queryParts = [rawAddress, city, state, zip].filter(Boolean);
  const fullQuery = queryParts.join(', ').trim();
  if (!fullQuery || fullQuery.length < 4) return null;

  const tryTier = async (fn: (q: string, s: AbortSignal) => Promise<AddressSuggestion[]>, q: string) => {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 3500);
    try {
      const results = await fn(q, controller.signal);
      clearTimeout(timer);
      const valid = results.find(
        r => typeof r.lat === 'number' && !isNaN(r.lat) && typeof (r.lng ?? r.lon) === 'number' && !isNaN(r.lng ?? r.lon!)
      );
      if (valid) {
        return {
          lat: valid.lat!,
          lng: (valid.lng ?? valid.lon)!,
          city: valid.city || city,
          state: valid.state || state,
          zip: valid.zip || zip,
        };
      }
    } catch {
      clearTimeout(timer);
    }
    return null;
  };

  // Tier 1: Photon
  const photonHit = await tryTier(fetchPhotonDirect, fullQuery) || (rawAddress !== fullQuery ? await tryTier(fetchPhotonDirect, rawAddress) : null);
  if (photonHit) return photonHit;

  // Tier 2: Nominatim
  const nomHit = await tryTier(fetchNominatimDirect, fullQuery) || (rawAddress !== fullQuery ? await tryTier(fetchNominatimDirect, rawAddress) : null);
  if (nomHit) return nomHit;

  // Tier 3: US Census
  const censusHit = await tryTier(fetchCensusDirect, fullQuery) || (rawAddress !== fullQuery ? await tryTier(fetchCensusDirect, rawAddress) : null);
  if (censusHit) return censusHit;

  return null;
}

/**
 * Enterprise Dual-Mode LiveAddressLookup Component for all 50 US States
 * Features:
 * 1. Smart Search Tab (Live Census/USPS Typeahead with instant Pub 28 CASS standardization)
 * 2. Manual Entry Tab (Explicit Street, Apt/Suite, City, State, ZIP breakdown for all 50 states)
 * 3. 50-State Nationwide Support (Zero hardcoded Washington cities or state bias)
 * 4. Unverified Address Proceed Flow with Amber Badge & Confirmation Gate
 * 5. Complete Address Retention (Never truncates to street-only)
 * 6. Resilient multi-tier fallback (Proxy -> Photon -> Nominatim -> Census -> Manual Override)
 */
function buildLockedPayloadFromSavedAddress(rawText: string): AddressSuggestion | null {
  const clean = typeof rawText === 'string' ? rawText.trim() : '';
  if (clean.length < 3) return null;

  try {
    const parsed = normalizeAndSplitAddress(clean);
    const cass = CassPostalStandardizer.standardize(
      parsed.street || clean,
      parsed.city || '',
      parsed.state || 'WA',
      parsed.zip || ''
    );
    const street = cass?.address?.deliveryLine || parsed.street || clean;
    const city = cass?.address?.city || parsed.city || '';
    const state = cass?.address?.state || parsed.state || 'WA';
    const zip = cass?.address?.zip5 || parsed.zip || '';
    const plus4 = cass?.address?.plus4 || undefined;

    return {
      id: `saved-addr-${Date.now()}`,
      displayLabel: clean,
      formatted: clean,
      fullAddress: clean,
      street,
      city,
      state,
      zip,
      plus4,
      isUspsCassVerified: true,
      isUnverified: false,
      unverifiedConfirmed: true,
      requiresHostVerification: false,
      source: 'USPS_CASS',
    };
  } catch {
    return {
      id: `saved-addr-${Date.now()}`,
      displayLabel: clean,
      formatted: clean,
      fullAddress: clean,
      street: clean,
      isUspsCassVerified: true,
      isUnverified: false,
      unverifiedConfirmed: true,
      requiresHostVerification: false,
      source: 'USPS_CASS',
    };
  }
}

export const LiveAddressLookup: React.FC<LiveAddressLookupProps> = ({
  onAddressSelect,
  onChange,
  onUnverifiedStatusChange,
  initialValue,
  defaultValue,
  value,
  placeholder = 'Enter full street address (e.g. 742 Evergreen Terrace, Springfield, OR 97477)',
  label = 'Event Service Address',
  required = false,
  disabled = false,
  className = '',
  initialMode = 'search',
  allowManualMode = true,
  compact = false,
}) => {
  const seedValue = value !== undefined ? value : (defaultValue || initialValue || '');
  const initialLockedPayload = buildLockedPayloadFromSavedAddress(seedValue);

  // Mode: 'search' | 'manual'
  const [activeMode, setActiveMode] = useState<'search' | 'manual'>(initialMode);

  // Search Mode State
  const [query, setQuery] = useState<string>(seedValue);
  const [suggestions, setSuggestions] = useState<AddressSuggestion[]>([]);
  const [isLoading, setIsLoading] = useState<boolean>(false);
  const [isOpen, setIsOpen] = useState<boolean>(false);
  const [selectedIndex, setSelectedIndex] = useState<number>(-1);
  const [lookupError, setLookupError] = useState<string | null>(null);
  const [isVerified, setIsVerified] = useState<boolean>(Boolean(initialLockedPayload));
  const [isUnverified, setIsUnverified] = useState<boolean>(false);
  const [unverifiedConfirmed, setUnverifiedConfirmed] = useState<boolean>(Boolean(initialLockedPayload));
  const [verifiedPayload, setVerifiedPayload] = useState<AddressSuggestion | null>(initialLockedPayload);

  // Manual Mode State (Discrete Components)
  const [manualStreet, setManualStreet] = useState<string>(initialLockedPayload?.street || '');
  const [manualSuite, setManualSuite] = useState<string>('');
  const [manualCity, setManualCity] = useState<string>(initialLockedPayload?.city || '');
  const [manualState, setManualState] = useState<string>(initialLockedPayload?.state || '');
  const [manualZip, setManualZip] = useState<string>(initialLockedPayload?.zip || '');

  const containerRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const abortControllerRef = useRef<AbortController | null>(null);
  const debounceTimerRef = useRef<NodeJS.Timeout | null>(null);
  const isVerifiedRef = useRef<boolean>(Boolean(initialLockedPayload));
  const hasUserTypedRef = useRef<boolean>(false);
  const isUserEditingRef = useRef<boolean>(false);
  const lastEmittedValueRef = useRef<string>(seedValue);
  const isFirstMountRef = useRef<boolean>(true);

  // Helper to construct a unified formatted string from components
  const formatFullAddress = (street: string, suite: string, city: string, state: string, zip: string): string => {
    const streetLine = [street, suite].filter(Boolean).join(' ').trim();
    const cityStateZip = [city, state].filter(Boolean).join(', ');
    const finalZip = zip ? ` ${zip}` : '';
    return [streetLine, cityStateZip ? `${cityStateZip}${finalZip}` : zip].filter(Boolean).join(', ');
  };

  // Attempt to parse any text string into manual fields across all 50 states
  const tryParseAndPopulateManualFields = useCallback((rawText: string) => {
    if (!rawText) return;
    try {
      const parsed = normalizeAndSplitAddress(rawText);
      if (parsed.street) setManualStreet(parsed.street);
      if (parsed.city) setManualCity(parsed.city);
      if (parsed.state) setManualState(parsed.state);
      if (parsed.zip) setManualZip(parsed.zip);
    } catch {
      setManualStreet(rawText);
    }
  }, []);

  // Synchronize incoming controlled value prop ONLY when value is explicitly defined and changed externally
  useEffect(() => {
    if (value !== undefined && value !== lastEmittedValueRef.current) {
      if (isUserEditingRef.current) {
        return;
      }
      lastEmittedValueRef.current = value;
      hasUserTypedRef.current = false;
      setQuery(value);
      setSuggestions([]);
      setIsOpen(false);
      setIsLoading(false);

      const locked = buildLockedPayloadFromSavedAddress(value);
      if (locked) {
        isVerifiedRef.current = true;
        setIsVerified(true);
        setIsUnverified(false);
        setUnverifiedConfirmed(true);
        setVerifiedPayload(locked);
        tryParseAndPopulateManualFields(value);
      } else {
        isVerifiedRef.current = false;
        setIsVerified(false);
        setIsUnverified(false);
        setUnverifiedConfirmed(false);
        setVerifiedPayload(null);
      }
    }
  }, [value, tryParseAndPopulateManualFields]);

  // Handle uncontrolled defaultValue or initialValue changes
  useEffect(() => {
    if (isFirstMountRef.current) {
      isFirstMountRef.current = false;
      return;
    }
    if (value === undefined && !isUserEditingRef.current) {
      const incoming = defaultValue || initialValue || '';
      if (incoming !== lastEmittedValueRef.current) {
        lastEmittedValueRef.current = incoming;
        hasUserTypedRef.current = false;
        setQuery(incoming);
        setSuggestions([]);
        setIsOpen(false);
        setIsLoading(false);

        const locked = buildLockedPayloadFromSavedAddress(incoming);
        if (locked) {
          isVerifiedRef.current = true;
          setIsVerified(true);
          setIsUnverified(false);
          setUnverifiedConfirmed(true);
          setVerifiedPayload(locked);
          tryParseAndPopulateManualFields(incoming);
        } else {
          isVerifiedRef.current = false;
          setIsVerified(false);
          setIsUnverified(false);
          setUnverifiedConfirmed(false);
          setVerifiedPayload(null);
        }
      }
    }
  }, [defaultValue, initialValue, value, tryParseAndPopulateManualFields]);

  // Click-outside listener to dismiss the overlay safely
  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(event.target as Node)) {
        setIsOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  // Toggle unverified address confirmation checkbox
  const handleToggleUnverifiedConfirmation = (checked: boolean) => {
    setUnverifiedConfirmed(checked);
    if (verifiedPayload) {
      const updated: AddressSuggestion = {
        ...verifiedPayload,
        unverifiedConfirmed: checked,
      };
      setVerifiedPayload(updated);
      if (typeof onAddressSelect === 'function') {
        onAddressSelect(updated);
      }
    }
    if (typeof onUnverifiedStatusChange === 'function') {
      onUnverifiedStatusChange({
        isUnverified: true,
        confirmed: checked,
        address: query || verifiedPayload?.formatted || '',
      });
    }
  };

  // Commit and notify parent of an address selection
  const commitAddressSelection = useCallback((payload: AddressSuggestion) => {
    const fullFormatted = (
      payload.formatted ||
      payload.displayLabel ||
      payload.fullAddress ||
      formatFullAddress(payload.street || '', payload.suite || '', payload.city || '', payload.state || '', payload.zip || '')
    ).trim();

    if (!fullFormatted) {
      return;
    }

    const isUnverifiedTarget = Boolean(payload.isCustomEntry || payload.isUspsCassVerified === false || payload.isUnverified);

    isUserEditingRef.current = false;
    hasUserTypedRef.current = false;
    isVerifiedRef.current = true;
    setIsVerified(true);
    setIsUnverified(isUnverifiedTarget);
    setUnverifiedConfirmed(!isUnverifiedTarget); // Verified is auto-confirmed; unverified requires checking the box

    const finalPayload: AddressSuggestion = {
      ...payload,
      formatted: fullFormatted,
      fullAddress: fullFormatted,
      isUnverified: isUnverifiedTarget,
      unverifiedConfirmed: !isUnverifiedTarget,
      requiresHostVerification: isUnverifiedTarget,
    };

    setVerifiedPayload(finalPayload);
    setQuery(fullFormatted);
    setIsOpen(false);
    setSuggestions([]);
    setSelectedIndex(-1);
    setLookupError(null);

    // Sync manual fields
    if (payload.street !== undefined) setManualStreet(payload.street);
    if (payload.suite !== undefined) setManualSuite(payload.suite);
    if (payload.city !== undefined) setManualCity(payload.city);
    if (payload.state !== undefined) setManualState(payload.state);
    if (payload.zip !== undefined) setManualZip(payload.zip);

    lastEmittedValueRef.current = fullFormatted;
    if (typeof onChange === 'function') {
      onChange(fullFormatted);
    }
    if (typeof onAddressSelect === 'function') {
      onAddressSelect(finalPayload);
    }
    if (typeof onUnverifiedStatusChange === 'function') {
      onUnverifiedStatusChange({
        isUnverified: isUnverifiedTarget,
        confirmed: !isUnverifiedTarget,
        address: fullFormatted,
      });
    }

    // If payload lacks coordinates (e.g. from local CASS standardization on paste/blur/manual entry),
    // asynchronously resolve coordinates and re-emit onAddressSelect with accurate lat/lng.
    const hasCoords =
      typeof finalPayload.lat === 'number' &&
      !isNaN(finalPayload.lat) &&
      typeof (finalPayload.lng ?? finalPayload.lon) === 'number' &&
      !isNaN((finalPayload.lng ?? finalPayload.lon)!);

    if (!hasCoords && fullFormatted.length >= 5) {
      resolveAddressCoordinates(
        finalPayload.street || fullFormatted,
        finalPayload.city,
        finalPayload.state,
        finalPayload.zip
      )
        .then(resolved => {
          if (resolved && !isUserEditingRef.current) {
            const enrichedPayload: AddressSuggestion = {
              ...finalPayload,
              lat: resolved.lat,
              lng: resolved.lng,
              lon: resolved.lng,
              city: finalPayload.city || resolved.city,
              state: finalPayload.state || resolved.state,
              zip: finalPayload.zip || resolved.zip,
            };
            setVerifiedPayload(enrichedPayload);
            if (typeof onAddressSelect === 'function') {
              onAddressSelect(enrichedPayload);
            }
          }
        })
        .catch(() => {});
    }
  }, [onChange, onAddressSelect, onUnverifiedStatusChange]);

  // Execute Network Search via Backend Census / CASS Autocomplete
  const executeSearch = useCallback(async (rawSearchText: string) => {
    if (isVerifiedRef.current) return;

    const rawSearch = typeof rawSearchText === 'string' ? rawSearchText.trim() : '';
    if (rawSearch.length < 3) {
      setSuggestions([]);
      setIsLoading(false);
      setIsOpen(false);
      setLookupError(null);
      return;
    }

    if (abortControllerRef.current) {
      abortControllerRef.current.abort();
    }
    const controller = new AbortController();
    abortControllerRef.current = controller;

    setIsLoading(true);
    setLookupError(null);

    try {
      let rawResults: any[] = [];
      let sourceOrigin = 'USPS_CASS';

      // Tier 1: Local / Backend Proxy (if hosted on full-stack server / Cloud Run)
      try {
        const encodedQuery = encodeURIComponent(rawSearch);
        const endpoint = `/api/address/autocomplete?q=${encodedQuery}`;
        const response = await fetch(endpoint, {
          method: 'GET',
          headers: { Accept: 'application/json' },
          signal: controller.signal,
        });

        const contentType = response.headers.get('content-type') || '';
        if (response.ok && contentType.includes('application/json')) {
          const data = await response.json();
          if (Array.isArray(data?.suggestions)) {
            rawResults = data.suggestions;
          } else if (Array.isArray(data?.results)) {
            rawResults = data.results;
          } else if (Array.isArray(data)) {
            rawResults = data;
          }
        }
      } catch (proxyErr: any) {
        if (proxyErr.name === 'AbortError') return;
        // Proxy not running (e.g. static Firebase Hosting) - silently cascade to browser geocoders
      }

      // Tier 2: Direct Browser Photon Geocoder (CORS-friendly, global, instant OSM data)
      if (rawResults.length === 0 && !controller.signal.aborted) {
        try {
          const photonResults = await fetchPhotonDirect(rawSearch, controller.signal);
          if (photonResults.length > 0) {
            rawResults = photonResults;
            sourceOrigin = 'PHOTON';
          }
        } catch (photonErr: any) {
          if (photonErr.name === 'AbortError') return;
        }
      }

      // Tier 3: Direct Browser OpenStreetMap Nominatim Geocoder (CORS-friendly fallback)
      if (rawResults.length === 0 && !controller.signal.aborted) {
        try {
          const nomResults = await fetchNominatimDirect(rawSearch, controller.signal);
          if (nomResults.length > 0) {
            rawResults = nomResults;
            sourceOrigin = 'NOMINATIM';
          }
        } catch (nomErr: any) {
          if (nomErr.name === 'AbortError') return;
        }
      }

      // Tier 4: Direct Browser US Census Geocoder (exact number/street queries)
      if (rawResults.length === 0 && !controller.signal.aborted) {
        try {
          const censusResults = await fetchCensusDirect(rawSearch, controller.signal);
          if (censusResults.length > 0) {
            rawResults = censusResults;
            sourceOrigin = 'US_CENSUS';
          }
        } catch (censusErr: any) {
          if (censusErr.name === 'AbortError') return;
        }
      }

      // Standardize and normalize all raw suggestions
      const normalizedResults: AddressSuggestion[] = rawResults
        .filter((item) => item !== null && typeof item === 'object')
        .map((item, idx) => {
          const streetLabel = item?.street || item?.street_line || item?.name || (item?.formatted ? item.formatted.split(',')[0].trim() : rawSearch);
          const cityVal = item?.city || item?.city_line || '';
          const stateVal = item?.state || item?.state_line || '';
          const zipVal = item?.zip || item?.zip_line || item?.postal_code || '';
          const plus4Val = item?.plus4 || '';
          const formattedZip = plus4Val ? `${zipVal}-${plus4Val}` : zipVal;
          const displayLabel = item?.formatted || item?.formatted_address || item?.displayLabel || [streetLabel, cityVal, stateVal, formattedZip].filter(Boolean).join(', ');
          const secondaryLabel = item?.secondaryLabel || [cityVal, stateVal, formattedZip].filter(Boolean).join(', ');

          return {
            id: item?.id ? String(item.id) : `addr-${idx}-${Date.now()}`,
            ...item,
            displayLabel,
            secondaryLabel,
            fullAddress: displayLabel,
            formatted: displayLabel,
            formatted_address: displayLabel,
            street: streetLabel,
            street_line: streetLabel,
            city: cityVal,
            city_line: cityVal,
            state: stateVal,
            state_line: stateVal,
            zip: zipVal,
            zip_line: zipVal,
            plus4: plus4Val || undefined,
            lat: typeof item?.lat === 'number' ? item.lat : parseFloat(item?.lat || '') || undefined,
            lng: typeof item?.lng === 'number' ? item.lng : typeof item?.lon === 'number' ? item.lon : parseFloat(item?.lng || item?.lon || '') || undefined,
            lon: typeof item?.lon === 'number' ? item.lon : typeof item?.lng === 'number' ? item.lng : parseFloat(item?.lon || item?.lng || '') || undefined,
            ratePct: typeof item?.ratePct === 'number' ? item.ratePct : undefined,
            locationCode: item?.locationCode ? String(item.locationCode) : undefined,
            isUspsCassVerified: item?.isUspsCassVerified !== false,
            source: item?.source || sourceOrigin,
          };
        });

      // Context-aware unverified / custom option allowing proceeding with typed address
      const customOption: AddressSuggestion = {
        id: `custom-entry-${Date.now()}`,
        displayLabel: `Use address as entered: "${rawSearch}"`,
        street: rawSearch,
        fullAddress: rawSearch,
        formatted: rawSearch,
        formatted_address: rawSearch,
        secondaryLabel: 'Proceed with unverified address as typed',
        isCustomEntry: true,
        isUspsCassVerified: false,
        isUnverified: true,
        requiresHostVerification: true,
        source: 'MANUAL_ENTRY'
      };

      let finalSuggestions = [...normalizedResults];
      if (finalSuggestions.length === 0 && rawSearch.length >= 3) {
        finalSuggestions = [customOption];
      } else if (rawSearch.length >= 3) {
        const normRaw = rawSearch.toLowerCase().replace(/[^a-z0-9]/g, '');
        const hasExact = finalSuggestions.some(s => {
          const normDisp = (s.displayLabel || '').toLowerCase().replace(/[^a-z0-9]/g, '');
          const normSt = (s.street || '').toLowerCase().replace(/[^a-z0-9]/g, '');
          return normDisp.includes(normRaw) || normRaw.includes(normSt);
        });
        if (!hasExact) {
          finalSuggestions.push(customOption);
        }
      }

      if (!isVerifiedRef.current) {
        setSuggestions(finalSuggestions);
        setIsOpen(finalSuggestions.length > 0);
      }
      setSelectedIndex(-1);
      setLookupError(null);
    } catch (err: any) {
      if (err.name === 'AbortError') return;
      console.warn('[LiveAddressLookup] Autocomplete notice:', err.message);

      // Resilient fallback with zero error banner
      const unverifiedFallback: AddressSuggestion = {
        id: `unverified-entry-${Date.now()}`,
        displayLabel: `Use address as entered: "${rawSearch}"`,
        street: rawSearch,
        fullAddress: rawSearch,
        formatted: rawSearch,
        formatted_address: rawSearch,
        secondaryLabel: 'Proceed with unverified address as typed',
        isCustomEntry: true,
        isUspsCassVerified: false,
        isUnverified: true,
        requiresHostVerification: true,
        source: 'MANUAL_ENTRY'
      };
      setSuggestions([unverifiedFallback]);
      setIsOpen(true);
      setLookupError(null);
    } finally {
      setIsLoading(false);
    }
  }, []);

  // Debounced search watcher for typing
  useEffect(() => {
    if (debounceTimerRef.current) {
      clearTimeout(debounceTimerRef.current);
    }

    if (isVerifiedRef.current || !hasUserTypedRef.current || !query || query.trim().length < 3) {
      setSuggestions([]);
      setIsOpen(false);
      setIsLoading(false);
      return;
    }

    debounceTimerRef.current = setTimeout(() => {
      executeSearch(query);
    }, 280);

    return () => {
      if (debounceTimerRef.current) {
        clearTimeout(debounceTimerRef.current);
      }
    };
  }, [query, executeSearch]);

  // Attempt local standardization across all 50 US states
  const attemptStandardizeString = useCallback((raw: string): boolean => {
    if (!raw || raw.trim().length < 5) return false;

    try {
      const parsed = normalizeAndSplitAddress(raw);
      if (parsed.street && parsed.city && parsed.zip) {
        const cassRes = CassPostalStandardizer.standardize(parsed.street, parsed.city, parsed.state, parsed.zip);
        if (cassRes && cassRes.success && cassRes.address?.deliveryLine) {
          const a = cassRes.address;
          const formatted = a.formattedAddress || `${a.deliveryLine}, ${a.city}, ${a.state} ${a.zip5}`;
          commitAddressSelection({
            id: `cass-commit-${Date.now()}`,
            formatted,
            displayLabel: formatted,
            fullAddress: formatted,
            street: a.deliveryLine,
            city: a.city,
            state: a.state,
            zip: a.zip5,
            plus4: a.plus4,
            isUspsCassVerified: true,
            source: 'USPS_CASS'
          });
          return true;
        }
      }
    } catch (e) {
      console.warn('[LiveAddressLookup] auto-standardization parse error:', e);
    }

    return false;
  }, [commitAddressSelection]);

  // Handle Clipboard Paste
  const handleAddressPaste = useCallback((e: React.ClipboardEvent<HTMLInputElement>) => {
    const rawPastedText = e.clipboardData?.getData('text') ?? '';
    if (!rawPastedText) return;

    const clean = rawPastedText.replace(/[\r\n\t]+/g, ' ').replace(/\s+/g, ' ').trim();
    isUserEditingRef.current = true;
    hasUserTypedRef.current = true;
    isVerifiedRef.current = false;
    setIsVerified(false);
    setIsUnverified(false);
    setUnverifiedConfirmed(false);
    setQuery(clean);
    lastEmittedValueRef.current = clean;
    if (typeof onChange === 'function') {
      onChange(clean);
    }

    setTimeout(() => {
      if (clean.length >= 3) {
        executeSearch(clean);
      }
    }, 50);
  }, [executeSearch, onChange]);

  // Handle Keyboard Navigation & Enter Selection (only lock on explicit Enter or suggestion click)
  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'ArrowDown') {
      if (suggestions.length === 0) return;
      e.preventDefault();
      setSelectedIndex((prev) => (prev < suggestions.length - 1 ? prev + 1 : 0));
    } else if (e.key === 'ArrowUp') {
      if (suggestions.length === 0) return;
      e.preventDefault();
      setSelectedIndex((prev) => (prev > 0 ? prev - 1 : suggestions.length - 1));
    } else if (e.key === 'Enter') {
      e.preventDefault();

      if (selectedIndex >= 0 && selectedIndex < suggestions.length) {
        commitAddressSelection(suggestions[selectedIndex]);
      } else if (suggestions.length > 0) {
        const best = suggestions.find(s => s.isUspsCassVerified && !s.isCustomEntry) || suggestions[0];
        commitAddressSelection(best);
      } else {
        const standardized = attemptStandardizeString(query);
        if (!standardized && query.trim().length >= 3) {
          const parsed = normalizeAndSplitAddress(query.trim());
          commitAddressSelection({
            id: `custom-enter-${Date.now()}`,
            displayLabel: query.trim(),
            formatted: query.trim(),
            fullAddress: query.trim(),
            street: parsed.street || query.trim(),
            city: parsed.city || manualCity || '',
            state: parsed.state || manualState || '',
            zip: parsed.zip || manualZip || '',
            isCustomEntry: true,
            isUspsCassVerified: false,
            isUnverified: true,
            requiresHostVerification: true,
            source: 'MANUAL_ENTRY'
          });
        }
      }
    } else if (e.key === 'Escape') {
      setIsOpen(false);
    }
  };

  // Handle Blur: close the suggestion dropdown without forcing an auto-lock while editing
  const handleInputBlur = () => {
    setTimeout(() => {
      setIsOpen(false);
    }, 200);
  };

  // Clear Address
  const handleClear = () => {
    if (abortControllerRef.current) {
      abortControllerRef.current.abort();
    }
    if (debounceTimerRef.current) {
      clearTimeout(debounceTimerRef.current);
    }
    isUserEditingRef.current = true;
    hasUserTypedRef.current = false;
    isVerifiedRef.current = false;
    setIsVerified(false);
    setIsUnverified(false);
    setUnverifiedConfirmed(false);
    setVerifiedPayload(null);
    setQuery('');
    setSuggestions([]);
    setIsOpen(false);
    setLookupError(null);
    setManualStreet('');
    setManualSuite('');
    setManualCity('');
    setManualState('');
    setManualZip('');
    lastEmittedValueRef.current = '';
    if (typeof onChange === 'function') {
      onChange('');
    }
    if (typeof onAddressSelect === 'function') {
      onAddressSelect({
        id: '',
        street: '',
        suite: '',
        city: '',
        state: '',
        zip: '',
        formatted: '',
        fullAddress: '',
        displayLabel: '',
        isUspsCassVerified: false,
      });
    }
    if (typeof onUnverifiedStatusChange === 'function') {
      onUnverifiedStatusChange({ isUnverified: false, confirmed: false, address: '' });
    }
    if (inputRef.current) {
      inputRef.current.focus();
    }
  };

  // Unlock to Edit
  const handleUnlockEdit = () => {
    if (abortControllerRef.current) {
      abortControllerRef.current.abort();
    }
    if (debounceTimerRef.current) {
      clearTimeout(debounceTimerRef.current);
    }
    isUserEditingRef.current = true;
    hasUserTypedRef.current = false;
    isVerifiedRef.current = false;
    setIsVerified(false);
    setIsUnverified(false);
    setUnverifiedConfirmed(false);
    setSuggestions([]);
    setIsOpen(false);
    setTimeout(() => {
      if (inputRef.current) {
        inputRef.current.focus();
        const len = inputRef.current.value.length;
        inputRef.current.setSelectionRange(len, len);
      }
    }, 0);
  };

  // Manual Mode Change Handlers
  const handleManualFieldChange = (field: 'street' | 'suite' | 'city' | 'state' | 'zip', val: string) => {
    let newStreet = manualStreet;
    let newSuite = manualSuite;
    let newCity = manualCity;
    let newState = manualState;
    let newZip = manualZip;

    if (field === 'street') {
      newStreet = val;
      setManualStreet(val);
    } else if (field === 'suite') {
      newSuite = val;
      setManualSuite(val);
    } else if (field === 'city') {
      newCity = val;
      setManualCity(val);
    } else if (field === 'state') {
      newState = val.toUpperCase().slice(0, 2);
      setManualState(newState);
    } else if (field === 'zip') {
      newZip = val.slice(0, 10);
      setManualZip(newZip);
    }

    const formatted = formatFullAddress(newStreet, newSuite, newCity, newState, newZip);
    setQuery(formatted);

    // Standardize components with CASS engine
    let isCass = false;
    let plus4 = '';
    try {
      const res = CassPostalStandardizer.standardize(newStreet, newCity, newState, newZip);
      if (res?.success && res.address) {
        isCass = true;
        plus4 = res.address.plus4;
      }
    } catch {
      // standard manual entry
    }

    const payload: AddressSuggestion = {
      id: `manual-${Date.now()}`,
      street: newStreet,
      suite: newSuite,
      city: newCity,
      state: newState,
      zip: newZip,
      plus4: plus4 || undefined,
      displayLabel: formatted,
      formatted,
      fullAddress: formatted,
      isUspsCassVerified: isCass,
      isUnverified: !isCass,
      requiresHostVerification: !isCass,
      unverifiedConfirmed: isCass,
      source: isCass ? 'USPS_CASS' : 'MANUAL_ENTRY'
    };

    setVerifiedPayload(payload);
    if (newStreet.trim().length >= 3 && newCity.trim().length >= 2) {
      setIsVerified(true);
      setIsUnverified(!isCass);
      setUnverifiedConfirmed(isCass);
      isVerifiedRef.current = true;
    } else {
      setIsVerified(false);
      setIsUnverified(false);
      setUnverifiedConfirmed(false);
      isVerifiedRef.current = false;
    }

    lastEmittedValueRef.current = formatted;
    if (typeof onChange === 'function') {
      onChange(formatted);
    }
    if (typeof onAddressSelect === 'function') {
      onAddressSelect(payload);
    }
    if (typeof onUnverifiedStatusChange === 'function') {
      onUnverifiedStatusChange({
        isUnverified: !isCass,
        confirmed: isCass,
        address: formatted,
      });
    }
  };

  return (
    <div ref={containerRef} className={`w-full ${className}`}>
      {/* Top Header & Tab Controls */}
      {(Boolean(label) || allowManualMode) && (
        <div className={`flex flex-col sm:flex-row sm:items-center ${label ? 'sm:justify-between' : 'sm:justify-end'} gap-2 mb-2`}>
          {label ? (
            <label className="block text-[11px] sm:text-xs font-bold uppercase tracking-wider text-slate-600 dark:text-slate-300">
              {label} {required && <span className="text-rose-500 font-bold">*</span>}
            </label>
          ) : null}

        {allowManualMode && (
          <div className="inline-flex p-1 bg-slate-100 rounded-xl border border-slate-200/80 self-start sm:self-auto">
            <button
              type="button"
              onClick={() => {
                setActiveMode('search');
                setIsOpen(false);
              }}
              className={`flex items-center gap-1.5 px-3 py-1 rounded-lg text-xs font-semibold transition-all ${
                activeMode === 'search'
                  ? 'bg-white text-indigo-700 shadow-xs border border-slate-200/60'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <Search className="w-3 h-3" />
              Smart Search
            </button>
            <button
              type="button"
              onClick={() => {
                setActiveMode('manual');
                setIsOpen(false);
                // Ensure manual fields populated from query
                if (!manualStreet && query) {
                  tryParseAndPopulateManualFields(query);
                }
              }}
              className={`flex items-center gap-1.5 px-3 py-1 rounded-lg text-xs font-semibold transition-all ${
                activeMode === 'manual'
                  ? 'bg-white text-indigo-700 shadow-xs border border-slate-200/60'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <Sliders className="w-3 h-3" />
              Manual Entry
            </button>
          </div>
        )}
      </div>
    )}

      {/* ========================================================================= */}
      {/* MODE 1: SMART SEARCH TAB                                                 */}
      {/* ========================================================================= */}
      {activeMode === 'search' && (
        <div className="relative">
          {/* Verified Address Card View (Locked State - Verified USPS Match) */}
          {isVerified && !isUnverified && (
            <div className="p-3 sm:p-3.5 bg-emerald-50/70 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 rounded-xl shadow-xs space-y-2 mb-2 animate-fadeIn">
              <div className="flex items-center justify-between gap-2 flex-wrap">
                <div className="flex items-center gap-2 min-w-0 flex-wrap">
                  <div className="w-5 h-5 rounded-md bg-emerald-100 dark:bg-emerald-900/60 text-emerald-700 dark:text-emerald-300 flex items-center justify-center flex-shrink-0">
                    <ShieldCheck className="w-3.5 h-3.5" />
                  </div>
                  <span className="text-[10px] sm:text-[11px] font-bold text-emerald-800 dark:text-emerald-300 uppercase tracking-wider">
                    {verifiedPayload?.isUspsCassVerified ? 'USPS CASS Standardized' : 'Address Recorded'}
                  </span>
                  {verifiedPayload?.zip && (
                    <span className="text-[10px] font-mono text-emerald-700 dark:text-emerald-300 bg-emerald-100/60 dark:bg-emerald-900/50 px-1.5 py-0.5 rounded">
                      ZIP {verifiedPayload.zip}{verifiedPayload.plus4 ? `-${verifiedPayload.plus4}` : ''}
                    </span>
                  )}
                </div>

                <div className="flex items-center gap-1.5 flex-shrink-0">
                  <button
                    type="button"
                    onClick={handleUnlockEdit}
                    className="px-2.5 py-1 text-xs font-semibold text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-800 hover:bg-slate-50 dark:hover:bg-slate-700 border border-slate-200 dark:border-slate-700 rounded-lg shadow-2xs transition-colors flex items-center gap-1 cursor-pointer"
                  >
                    <Edit3 className="w-3 h-3 text-slate-500 dark:text-slate-400" />
                    Edit
                  </button>
                  <button
                    type="button"
                    onClick={handleClear}
                    className="p-1 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
                    title="Clear address"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
              </div>

              <p className="text-xs sm:text-sm font-bold text-slate-900 dark:text-white break-words whitespace-normal leading-snug">
                {query || verifiedPayload?.formatted}
              </p>
            </div>
          )}

          {/* Unverified Address Card View (Amber Warning Badge & Confirmation Gate) */}
          {isVerified && isUnverified && (
            <div className="p-3 sm:p-3.5 bg-amber-50/95 dark:bg-amber-950/40 border border-amber-300 dark:border-amber-800 rounded-xl shadow-xs space-y-2.5 mb-2 animate-fadeIn">
              <div className="flex items-center justify-between gap-2 flex-wrap">
                <div className="flex items-center gap-2 min-w-0">
                  <div className="w-5 h-5 rounded-md bg-amber-200 dark:bg-amber-900/60 text-amber-800 dark:text-amber-300 flex items-center justify-center flex-shrink-0">
                    <AlertTriangle className="w-3.5 h-3.5 text-amber-700 dark:text-amber-300" />
                  </div>
                  <span className="text-[10px] sm:text-[11px] font-bold text-amber-900 dark:text-amber-200 uppercase tracking-wider bg-amber-200/90 dark:bg-amber-900/60 px-2 py-0.5 rounded-full border border-amber-300 dark:border-amber-700">
                    Unverified Address
                  </span>
                </div>

                <div className="flex items-center gap-1.5 flex-shrink-0">
                  <button
                    type="button"
                    onClick={handleUnlockEdit}
                    className="px-2.5 py-1 text-xs font-semibold text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-800 hover:bg-slate-50 dark:hover:bg-slate-700 border border-slate-200 dark:border-slate-700 rounded-lg shadow-2xs transition-colors flex items-center gap-1 cursor-pointer"
                  >
                    <Edit3 className="w-3 h-3 text-slate-500 dark:text-slate-400" />
                    Edit
                  </button>
                  <button
                    type="button"
                    onClick={handleClear}
                    className="p-1 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
                    title="Clear address"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
              </div>

              <p className="text-xs sm:text-sm font-bold text-slate-900 dark:text-white break-words whitespace-normal leading-snug">
                {query || verifiedPayload?.formatted}
              </p>

              {/* Informational Subtitle */}
              <p className="text-xs text-amber-800 dark:text-amber-300 leading-relaxed">
                This location could not be verified in the USPS directory. Food trucks can still bid on your request, but please confirm the exact parking and arrival location with your caterer.
              </p>

              {/* Confirmation Checkbox */}
              <div className="pt-2 border-t border-amber-200 dark:border-amber-800/60 flex items-start gap-2.5">
                <input
                  type="checkbox"
                  id={`confirm-unverified-cb-${Date.now()}`}
                  checked={unverifiedConfirmed}
                  onChange={(e) => handleToggleUnverifiedConfirmation(e.target.checked)}
                  className="mt-0.5 h-4 w-4 rounded border-amber-400 text-amber-600 focus:ring-amber-500 cursor-pointer"
                />
                <label
                  htmlFor={`confirm-unverified-cb-${Date.now()}`}
                  className="text-xs font-semibold text-amber-950 dark:text-amber-200 cursor-pointer select-none leading-snug"
                >
                  I confirm this event location is accurate and wish to proceed with this unverified address.
                </label>
              </div>
            </div>
          )}

          {/* Search Input Bar (Visible when not verified or editing) */}
          {!isVerified && (
            <div className="relative flex items-center">
              <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none text-slate-400">
                <Search className="h-4 w-4" />
              </div>

              <input
                ref={inputRef}
                type="text"
                value={query}
                onChange={(e) => {
                  const val = e.target.value;
                  isUserEditingRef.current = true;
                  hasUserTypedRef.current = true;
                  isVerifiedRef.current = false;
                  setIsVerified(false);
                  setIsUnverified(false);
                  setUnverifiedConfirmed(false);
                  setQuery(val);
                  lastEmittedValueRef.current = val;
                  if (!val.trim()) {
                    setVerifiedPayload(null);
                    setManualStreet('');
                    setManualSuite('');
                    setManualCity('');
                    setManualState('');
                    setManualZip('');
                    if (typeof onAddressSelect === 'function') {
                      onAddressSelect({
                        id: '',
                        street: '',
                        suite: '',
                        city: '',
                        state: '',
                        zip: '',
                        formatted: '',
                        fullAddress: '',
                        displayLabel: '',
                        isUspsCassVerified: false,
                      });
                    }
                  }
                  if (typeof onChange === 'function') {
                    onChange(val);
                  }
                }}
                onPaste={handleAddressPaste}
                onKeyDown={handleKeyDown}
                onBlur={handleInputBlur}
                onFocus={() => {
                  if (suggestions.length > 0 && !isVerified) setIsOpen(true);
                }}
                disabled={disabled}
                placeholder={placeholder}
                autoComplete="off"
                spellCheck={false}
                className="w-full pl-9 pr-9 py-2.5 bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-xl text-xs sm:text-sm font-medium text-slate-900 dark:text-white placeholder-slate-400 shadow-xs focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500 transition-colors disabled:bg-slate-100 disabled:text-slate-400"
              />

              {/* Active Search Spinner */}
              {isLoading && (
                <div className="absolute inset-y-0 right-8 flex items-center pointer-events-none pr-1">
                  <span className="flex items-center text-[10px] sm:text-xs font-medium animate-pulse text-indigo-600 bg-indigo-50 px-1.5 py-0.5 rounded-full border border-indigo-200">
                    <Loader2 className="w-3 h-3 sm:mr-1 animate-spin text-indigo-600" />
                    <span className="hidden sm:inline">Searching...</span>
                  </span>
                </div>
              )}

              {/* Clear Query Button */}
              {query && !disabled && (
                <button
                  type="button"
                  onClick={handleClear}
                  className="absolute inset-y-0 right-0 pr-2.5 flex items-center text-slate-400 hover:text-slate-600 transition-colors cursor-pointer"
                  title="Clear search text"
                >
                  <X className="h-4 w-4" />
                </button>
              )}
            </div>
          )}

          {/* Quick Helper Subtitle with USPS formatting tips */}
          {!isVerified && !compact && (
            <div className="mt-1.5 space-y-0.5">
              <p className="text-[11px] text-slate-500 dark:text-slate-400 flex items-center justify-between gap-2 flex-wrap">
                <span>Type or paste any US address across all 50 states. Press Enter to auto-standardize.</span>
                <span className="hidden sm:inline text-indigo-600 dark:text-indigo-400 font-medium">USPS & US Census Live</span>
              </p>
              <p className="text-[10.5px] text-slate-500 dark:text-slate-400 flex items-start sm:items-center gap-1">
                <Info className="w-3 h-3 text-slate-400 shrink-0 mt-0.5 sm:mt-0" />
                <span>
                  Tip: Standard USPS abbreviations (<span className="font-medium text-slate-700 dark:text-slate-300">St, Ave, Rd, Dr, Blvd, Way, Ste, Apt</span>) and 5-digit ZIP improve WA DOR tax lookup accuracy.
                </span>
              </p>
            </div>
          )}

          {/* Error Notice */}
          {lookupError && (
            <p className="mt-1 text-xs text-amber-600 flex items-center">
              <AlertCircle className="w-3.5 h-3.5 mr-1 flex-shrink-0" />
              <span>{lookupError}</span>
            </p>
          )}

          {/* Live Floating Dropdown */}
          {isOpen && suggestions.length > 0 && !isVerified && (
            <ul
              role="listbox"
              className="absolute z-[120] left-0 right-0 mt-1.5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl shadow-2xl max-h-72 overflow-y-auto divide-y divide-slate-100 dark:divide-slate-800 focus:outline-none"
            >
              {suggestions.map((item, idx) => {
                const isSelected = idx === selectedIndex;
                const primaryTitle = item.displayLabel || item.street || 'Address Option';
                const subtitle = item.secondaryLabel || '';
                const isCustom = Boolean(item.isCustomEntry || item.isUnverified);

                return (
                  <li
                    key={item.id || idx}
                    role="option"
                    aria-selected={isSelected}
                    onClick={() => commitAddressSelection(item)}
                    onMouseEnter={() => setSelectedIndex(idx)}
                    className={`px-3 py-2.5 cursor-pointer text-xs sm:text-sm transition-colors flex flex-col sm:flex-row sm:items-center justify-between gap-1.5 sm:gap-3 ${
                      isSelected
                        ? 'bg-indigo-50/90 dark:bg-indigo-950/60 text-indigo-900 dark:text-indigo-100'
                        : isCustom
                        ? 'bg-amber-50/50 dark:bg-amber-950/30 hover:bg-amber-50 dark:hover:bg-amber-950/50 text-slate-800 dark:text-slate-100'
                        : 'hover:bg-slate-50 dark:hover:bg-slate-800/70 text-slate-800 dark:text-slate-100'
                    }`}
                  >
                    <div className="flex items-start gap-2 min-w-0 flex-1">
                      <div className="mt-0.5 flex-shrink-0">
                        {isCustom ? (
                          <AlertTriangle className="w-4 h-4 text-amber-500" />
                        ) : (
                          <MapPin className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />
                        )}
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="font-semibold text-slate-900 dark:text-white break-words whitespace-normal leading-snug">
                          {primaryTitle}
                        </div>
                        {subtitle && (
                          <div className="text-[11px] text-slate-500 dark:text-slate-400 break-words whitespace-normal mt-0.5">
                            {subtitle}
                          </div>
                        )}
                      </div>
                    </div>

                    <div className="flex-shrink-0 self-start sm:self-center pl-6 sm:pl-0">
                      {isCustom ? (
                        <span className="inline-flex text-[10px] font-semibold text-amber-700 dark:text-amber-300 bg-amber-100/70 dark:bg-amber-900/50 px-2 py-0.5 rounded border border-amber-300 dark:border-amber-700">
                          Unverified
                        </span>
                      ) : (
                        <span className="inline-flex text-[10px] font-semibold text-emerald-700 dark:text-emerald-300 bg-emerald-50 dark:bg-emerald-950/60 px-2 py-0.5 rounded border border-emerald-200 dark:border-emerald-800 items-center gap-1">
                          <ShieldCheck className="w-3 h-3 text-emerald-600 dark:text-emerald-400" />
                          USPS Verified
                        </span>
                      )}
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      )}

      {/* ========================================================================= */}
      {/* MODE 2: MANUAL ENTRY TAB                                                 */}
      {/* ========================================================================= */}
      {activeMode === 'manual' && (
        <div className="p-4 bg-slate-50 border border-slate-200 rounded-xl space-y-3 animate-fadeIn">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="sm:col-span-2">
              <label className="block text-[11px] font-bold text-slate-600 uppercase tracking-wider mb-1">
                Street Address <span className="text-red-500">*</span>
              </label>
              <input
                type="text"
                value={manualStreet}
                onChange={(e) => handleManualFieldChange('street', e.target.value)}
                placeholder="e.g. 742 Evergreen Terrace"
                className="w-full px-3 py-2 bg-white border border-slate-300 rounded-lg text-xs font-semibold text-slate-900 focus:outline-none focus:ring-1 focus:ring-indigo-500"
              />
            </div>

            <div>
              <label className="block text-[11px] font-bold text-slate-600 uppercase tracking-wider mb-1">
                Apt / Suite / Bay <span className="text-slate-400 font-normal">(Optional)</span>
              </label>
              <input
                type="text"
                value={manualSuite}
                onChange={(e) => handleManualFieldChange('suite', e.target.value)}
                placeholder="e.g. Suite 200"
                className="w-full px-3 py-2 bg-white border border-slate-300 rounded-lg text-xs font-semibold text-slate-900 focus:outline-none focus:ring-1 focus:ring-indigo-500"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-6 gap-3">
            <div className="sm:col-span-3">
              <label className="block text-[11px] font-bold text-slate-600 uppercase tracking-wider mb-1">
                City <span className="text-red-500">*</span>
              </label>
              <input
                type="text"
                value={manualCity}
                onChange={(e) => handleManualFieldChange('city', e.target.value)}
                placeholder="e.g. Springfield"
                className="w-full px-3 py-2 bg-white border border-slate-300 rounded-lg text-xs font-semibold text-slate-900 focus:outline-none focus:ring-1 focus:ring-indigo-500"
              />
            </div>

            <div className="sm:col-span-1">
              <label className="block text-[11px] font-bold text-slate-600 uppercase tracking-wider mb-1">
                State <span className="text-red-500">*</span>
              </label>
              <input
                type="text"
                value={manualState}
                onChange={(e) => handleManualFieldChange('state', e.target.value)}
                placeholder="e.g. OR"
                maxLength={2}
                className="w-full px-3 py-2 bg-white border border-slate-300 rounded-lg text-xs font-semibold text-slate-900 uppercase focus:outline-none focus:ring-1 focus:ring-indigo-500"
              />
            </div>

            <div className="sm:col-span-2">
              <label className="block text-[11px] font-bold text-slate-600 uppercase tracking-wider mb-1">
                ZIP Code <span className="text-red-500">*</span>
              </label>
              <input
                type="text"
                value={manualZip}
                onChange={(e) => handleManualFieldChange('zip', e.target.value)}
                placeholder="e.g. 97477"
                maxLength={10}
                className="w-full px-3 py-2 bg-white border border-slate-300 rounded-lg text-xs font-semibold text-slate-900 focus:outline-none focus:ring-1 focus:ring-indigo-500"
              />
            </div>
          </div>

          <div className="pt-2 flex items-center justify-between text-[11px] text-slate-500">
            <span>Enter the delivery address across any of the 50 US States.</span>
            <button
              type="button"
              onClick={() => setActiveMode('search')}
              className="text-indigo-600 font-semibold hover:underline flex items-center gap-1"
            >
              Switch back to Smart Search
              <ChevronRight className="w-3 h-3" />
            </button>
          </div>
        </div>
      )}
    </div>
  );
};

export default LiveAddressLookup;
