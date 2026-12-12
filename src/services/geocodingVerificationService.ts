import fs from 'fs';
import path from 'path';
import { initializeApp, getApps, getApp } from 'firebase/app';
import { getFirestore, collection, addDoc, serverTimestamp } from 'firebase/firestore/lite';

export interface VerifiedAddress {
  street: string;
  city: string;
  state: string;
  zip: string;
  country: string;
  source: 'EXTERNAL_GEOCODER' | 'PROBABILISTIC_FALLBACK';
}

/**
 * 1. External Geocoding Resolution Engine
 * Queries the US Census Geocoder or authoritative geocoding endpoints for unstructured text.
 */
async function queryExternalGeocoder(rawInput: string): Promise<VerifiedAddress | null> {
  try {
    // Using US Census Geocoder One-Line Address endpoint (free, public, no key required)
    const encoded = encodeURIComponent(rawInput);
    const url = `https://geocoding.geo.census.gov/geocoder/locations/onelineaddress?address=${encoded}&benchmark=Public_AR_Current&format=json`;

    const response = await fetch(url, { signal: AbortSignal.timeout(5000) });
    if (!response.ok) return null;

    const data = await response.json() as any;
    const matches = data?.result?.addressMatches;
    if (!matches || matches.length === 0) return null;

    const match = matches[0];
    const components = match.addressComponents;
    if (!components) return null;

    const street = `${components.streetNumber || ''} ${components.streetName || ''}`.trim() || match.matchedAddress?.split(',')[0] || '';
    const city = components.city || '';
    const state = components.state || 'WA';
    const zip = components.zip || '';

    if (!city || !zip) {
      return null;
    }

    return {
      street: street || rawInput,
      city: city.charAt(0).toUpperCase() + city.slice(1).toLowerCase(),
      state,
      zip,
      country: 'US',
      source: 'EXTERNAL_GEOCODER'
    };
  } catch (err) {
    console.warn('[GeocodingService] External geocoder timeout or network error, falling back to probabilistic parser:', err);
    return null;
  }
}

/**
 * 2. Safe Local Mapping Fallback (Probabilistic Tokenizer)
 * Handles unpunctuated suites and addresses when external geocoding is unreachable.
 */
function probabilisticLocalFallback(rawInput: string): VerifiedAddress {
  const cleaned = (rawInput || '').trim();

  // Extract 5-digit ZIP code at tail
  const zipMatch = cleaned.match(/\b(\d{5})\b(?!.*\b\d{5}\b)/);
  const zip = zipMatch ? zipMatch[1] : '';

  // Extract State
  const stateMatch = cleaned.match(/\b(WA|Washington)\b/i);
  const state = stateMatch ? 'WA' : '';

  // Extract known municipalities
  const knownCities = ['Kent', 'Wenatchee', 'Seattle', 'Bellevue', 'Redmond', 'Renton', 'Tacoma', 'Spokane', 'Vancouver', 'Everett', 'Kirkland', 'Bellingham', 'Olympia'];
  let city = '';
  let streetPart = cleaned;

  for (const c of knownCities) {
    const regex = new RegExp(`\\b(${c})\\b`, 'i');
    const match = cleaned.match(regex);
    if (match && match.index !== undefined) {
      city = match[1];
      streetPart = cleaned.substring(0, match.index).replace(/,\s*$/, '').trim();
      break;
    }
  }

  // If city is found and zip is found, return verified structure
  if (city && zip) {
    return {
      street: streetPart || cleaned,
      city: city.charAt(0).toUpperCase() + city.slice(1).toLowerCase(),
      state: state || 'WA',
      zip,
      country: 'US',
      source: 'PROBABILISTIC_FALLBACK'
    };
  }

  throw new Error('Address verification failed. Please manually format your input into Street, City, State, and ZIP fields.');
}

/**
 * Primary verification wrapper with zero-fallback mutation protection.
 * Rejects with 422 if unresolvable.
 */
export async function verifyAndNormalizeAddress(rawInput: string): Promise<VerifiedAddress> {
  const cleaned = (rawInput || '').trim();
  if (!cleaned) {
    await logAddressVerificationFailure(rawInput, 'Empty input string');
    throw new Error('Address verification failed. Please manually format your input into Street, City, State, and ZIP fields.');
  }

  // 1. Try External Geocoder
  const externalResult = await queryExternalGeocoder(cleaned);
  if (externalResult) {
    return externalResult;
  }

  // 2. Try Probabilistic Local Fallback
  try {
    const localResult = probabilisticLocalFallback(cleaned);
    return localResult;
  } catch (err: any) {
    await logAddressVerificationFailure(rawInput, err.message);
    throw new Error('Address verification failed. Please manually format your input into Street, City, State, and ZIP fields.');
  }
}

/**
 * Logging Middleware: Route parsing failures directly to Super Admin Bug Tracker (`admin_bug_logs`).
 */
async function logAddressVerificationFailure(rawInput: string, reason: string) {
  try {
    const configPath = path.join(process.cwd(), 'firebase-applet-config.json');
    if (!fs.existsSync(configPath)) return;
    const firebaseConfig = JSON.parse(fs.readFileSync(configPath, 'utf-8'));
    const firebaseApp = getApps().length > 0 ? getApp() : initializeApp(firebaseConfig);
    const db = getFirestore(firebaseApp, firebaseConfig.firestoreDatabaseId);
    await addDoc(collection(db, 'admin_bug_logs'), {
      severity: 'P2_HIGH',
      category: 'GEOCODING_VERIFICATION_FAILURE',
      rawInput,
      reason,
      timestamp: serverTimestamp(),
      status: 'OPEN'
    });
  } catch (err) {
    console.error('Failed to log geocoding verification failure:', err);
  }
}

/**
 * 4. Automated Integration Verification Test Suite
 */
export async function runGeocodingIntegrationTests(): Promise<{ success: boolean; results: any[] }> {
  const testInputs = [
    "350 Orondo Ave. Suite 501 Wenatchee WA 98801",
    "828 N 10th St Renton WA 98057"
  ];

  const results = [];
  for (const [index, input] of testInputs.entries()) {
    try {
      const verified = await verifyAndNormalizeAddress(input);
      const passed = Boolean(verified.city && verified.zip && verified.state);
      results.push({
        testCase: index + 1,
        input,
        verified,
        passed
      });
    } catch (err: any) {
      results.push({
        testCase: index + 1,
        input,
        error: err.message,
        passed: false
      });
    }
  }

  const allPassed = results.every(r => r.passed);
  console.log(`[GeocodingIntegrationTests] Result: ${allPassed ? 'PASSED' : 'FAILED'}`, results);
  return { success: allPassed, results };
}
