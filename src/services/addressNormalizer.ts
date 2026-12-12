import { AddressPermutationNormalizer } from './addressPermutationNormalizer';

export interface StructuredAddress {
  street: string;
  city: string;
  state: string;
  zip: string;
  plus4?: string;
  country: string;
}

/**
 * 50 US States + DC + PR Postal Dictionary (Full name to 2-letter USPS code)
 */
export const US_STATE_NAME_TO_CODE: Record<string, string> = {
  alabama: 'AL', alaska: 'AK', arizona: 'AZ', arkansas: 'AR', california: 'CA',
  colorado: 'CO', connecticut: 'CT', delaware: 'DE', florida: 'FL', georgia: 'GA',
  hawaii: 'HI', idaho: 'ID', illinois: 'IL', indiana: 'IN', iowa: 'IA',
  kansas: 'KS', kentucky: 'KY', louisiana: 'LA', maine: 'ME', maryland: 'MD',
  massachusetts: 'MA', michigan: 'MI', minnesota: 'MN', mississippi: 'MS', missouri: 'MO',
  montana: 'MT', nebraska: 'NE', nevada: 'NV', 'new hampshire': 'NH', 'new jersey': 'NJ',
  'new mexico': 'NM', 'new york': 'NY', 'north carolina': 'NC', 'north dakota': 'ND', ohio: 'OH',
  oklahoma: 'OK', oregon: 'OR', pennsylvania: 'PA', 'rhode island': 'RI', 'south carolina': 'SC',
  'south dakota': 'SD', tennessee: 'TN', texas: 'TX', utah: 'UT', vermont: 'VT',
  virginia: 'VA', washington: 'WA', 'west virginia': 'WV', wisconsin: 'WI', wyoming: 'WY',
  'district of columbia': 'DC', 'puerto rico': 'PR',
};

export const US_STATE_CODES = new Set(Object.values(US_STATE_NAME_TO_CODE));

/**
 * Robust regex-based address normalization utility for all 50 United States.
 * Completely dynamic: zero hardcoded addresses, zero city name whitelists, zero state bias.
 * Standardizes directionals (USPS Pub 28) and cleanly extracts street, city, state, zip & plus4.
 */
export function normalizeAndSplitAddress(rawInput: string): StructuredAddress {
  const cleaned = (rawInput || '').trim();
  if (!cleaned) {
    return {
      street: '',
      city: '',
      state: '',
      zip: '',
      country: 'US',
    };
  }

  // 1. Extract 5-digit ZIP and optional 4-digit extension across all 50 states (00000 - 99999)
  // ZIP codes appear after state or at the end of the address string, NOT at the beginning (which is street number)
  let zip = '';
  let plus4: string | undefined = undefined;

  const allZipMatches = Array.from(cleaned.matchAll(/\b(\d{5})(?:[-–](\d{4}))?\b/g));
  if (allZipMatches.length > 0) {
    // If there is more than 1 match, the house number is at index 0, so postal zip is the last match
    const postalMatch = allZipMatches[allZipMatches.length - 1];
    // Check if the match is not the leading house number (unless the address has no house number)
    if (allZipMatches.length === 1 && postalMatch.index === 0 && cleaned.length > 10) {
      // It's the street number, not the zip code
      zip = '';
    } else {
      zip = postalMatch[1];
      plus4 = postalMatch[2];
    }
  }

  // 2. Identify State (Full Name or 2-letter Code)
  let state = '';
  let stateMatchIndex = -1;
  let stateMatchedLength = 0;

  // 2a. Check full state names first (e.g., "California", "New York", "Washington")
  const stateNames = Object.keys(US_STATE_NAME_TO_CODE).sort((a, b) => b.length - a.length);
  for (const name of stateNames) {
    const regex = new RegExp(`\\b${name}\\b`, 'i');
    const match = cleaned.match(regex);
    if (match && match.index !== undefined) {
      state = US_STATE_NAME_TO_CODE[name];
      stateMatchIndex = match.index;
      stateMatchedLength = match[0].length;
      break;
    }
  }

  // 2b. If ZIP code is present, check if 2-letter state code directly precedes it (e.g. "WA 98052", "CA 94043")
  if (!state && zip) {
    const preZipRegex = new RegExp(`\\b([A-Za-z]{2})\\s+${zip}\\b`, 'i');
    const preZipMatch = cleaned.match(preZipRegex);
    if (preZipMatch && US_STATE_CODES.has(preZipMatch[1].toUpperCase())) {
      state = preZipMatch[1].toUpperCase();
      stateMatchIndex = preZipMatch.index !== undefined ? preZipMatch.index : -1;
      stateMatchedLength = 2;
    }
  }

  // 2c. Check 2-letter state preceded by comma (e.g. ", CA", ", WA")
  if (!state) {
    const commaStateRegex = /,\s*([A-Za-z]{2})(?:[,\s]+|$)/g;
    let csMatch: RegExpExecArray | null;
    while ((csMatch = commaStateRegex.exec(cleaned)) !== null) {
      const cand = csMatch[1].toUpperCase();
      if (US_STATE_CODES.has(cand)) {
        // If candidate is NE, ensure it's not preceded by a street suffix like "Ave, NE"
        const beforeComma = cleaned.substring(0, csMatch.index).toLowerCase().trim();
        const isStreetDirectional = ['ave', 'avenue', 'st', 'street', 'dr', 'drive', 'rd', 'road', 'blvd', 'way', 'ct', 'pl', 'ln'].some(sfx => beforeComma.endsWith(sfx));
        if (!isStreetDirectional || cand !== 'NE') {
          state = cand;
          stateMatchIndex = csMatch.index;
          stateMatchedLength = cand.length;
          break;
        }
      }
    }
  }

  // 2d. General scan for 2-letter USPS codes (avoiding directional tags)
  if (!state) {
    const codeRegex = /\b([A-Za-z]{2})\b/g;
    let codeMatch: RegExpExecArray | null;
    while ((codeMatch = codeRegex.exec(cleaned)) !== null) {
      const candidate = codeMatch[1].toUpperCase();
      if (US_STATE_CODES.has(candidate)) {
        const isDirectional = ['NW', 'SE', 'SW'].includes(candidate) || candidate === 'NE';
        if (!isDirectional) {
          state = candidate;
          stateMatchIndex = codeMatch.index;
          stateMatchedLength = 2;
          break;
        }
      }
    }
  }

  // 3. Extract City and Street
  let street = '';
  let city = '';

  // Case A: Natural language format e.g. "1600 Amphitheatre Parkway in Mountain View, California"
  const inCityMatch = cleaned.match(/(.+?)\s+\bin\b\s+([^,]+)(?:,\s*|\s+)?(.*)/i);
  if (inCityMatch) {
    street = inCityMatch[1].trim();
    city = inCityMatch[2].trim();
    if (!state && inCityMatch[3]) {
      const remState = inCityMatch[3].trim().toLowerCase();
      if (US_STATE_NAME_TO_CODE[remState]) {
        state = US_STATE_NAME_TO_CODE[remState];
      }
    }
  } else if (cleaned.includes(',')) {
    // Case B: Comma-separated address e.g. "1600 Amphitheatre Pkwy, Mountain View, CA 94043"
    const parts = cleaned.split(',').map((p) => p.trim());
    street = parts[0] || '';

    if (parts.length === 2) {
      // E.g. "1600 Amphitheatre Pkwy, Mountain View" or "Mountain View, CA"
      if (stateMatchIndex !== -1) {
        city = parts[1].replace(/\b[A-Za-z]{2}\b|\b\d{5}(?:-\d{4})?\b/gi, '').trim();
      } else {
        city = parts[1];
      }
    } else if (parts.length >= 3) {
      // E.g. "1600 Amphitheatre Pkwy, Mountain View, CA 94043"
      city = parts[1];
      if (!state) {
        const statePart = parts[2].trim();
        const codePart = statePart.match(/\b([A-Za-z]{2})\b/);
        if (codePart && US_STATE_CODES.has(codePart[1].toUpperCase())) {
          state = codePart[1].toUpperCase();
        }
      }
    }
  } else {
    // Case C: Single line with no commas e.g. "1600 Amphitheatre Pkwy Mountain View CA 94043"
    let working = cleaned;
    if (zip) {
      working = working.replace(new RegExp(`\\b${zip}(?:-\\d{4})?\\b`), '').trim();
    }
    if (state && stateMatchIndex !== -1) {
      const beforeState = cleaned.substring(0, stateMatchIndex).trim();
      const tokens = beforeState.split(/\s+/);
      if (tokens.length >= 3) {
        // Assume last 1 or 2 tokens before state are the city
        const cityCandidate = tokens.slice(-1)[0];
        city = cityCandidate;
        street = tokens.slice(0, -1).join(' ');
      } else {
        street = beforeState;
      }
    } else {
      street = working;
    }
  }

  // Clean trailing punctuation and strip state/zip from city if mistakenly included
  city = city.replace(/,\s*$/, '').trim();
  if (state) {
    city = city.replace(new RegExp(`\\b${state}\\b`, 'gi'), '').trim();
  }
  if (zip) {
    city = city.replace(new RegExp(`\\b${zip}\\b`, 'g'), '').trim();
  }

  // Standardize directionals & suffixes in street (USPS Pub 28)
  street = AddressPermutationNormalizer.standardizeDirectionals(street.replace(/,\s*$/, '').trim());

  // Capitalize city words nicely
  const formattedCity = city
    ? city
        .split(' ')
        .filter(Boolean)
        .map((w) => w.charAt(0).toUpperCase() + w.slice(1).toLowerCase())
        .join(' ')
    : '';

  return {
    street: street || cleaned,
    city: formattedCity,
    state: state.toUpperCase(),
    zip,
    plus4,
    country: 'US',
  };
}
