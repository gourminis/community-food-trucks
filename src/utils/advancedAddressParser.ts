export interface ParsedAdvancedAddress {
  street: string;
  suite?: string;
  city: string;
  state: string;
  zip: string;
  country: string;
}

/**
 * Advanced reverse-scanning address normalizer.
 * Scans backward from the trailing 5-digit ZIP code to isolate ZIP, State, City, and Street/Suite safely,
 * without relying on rigid comma punctuation.
 */
export async function parseAdvancedUnstructuredAddress(rawInput: string): Promise<ParsedAdvancedAddress> {
  const cleaned = (rawInput || '').trim();

  // 1. Extract trailing 5-digit ZIP code
  const zipMatch = cleaned.match(/\b(\d{5})\b(?!.*\b\d{5}\b)/);
  if (!zipMatch) {
    await logUnparsedAddressBug(rawInput, 'Missing or invalid 5-digit ZIP code');
    throw new Error('Address layout could not be verified. Please specify Street, City, State, and ZIP cleanly.');
  }
  const zip = zipMatch[1];
  const zipIndex = zipMatch.index!;

  // 2. Extract State (e.g., WA or Washington) immediately preceding ZIP
  const precedingText = cleaned.substring(0, zipIndex).trim();
  const stateMatch = precedingText.match(/\b(WA|Washington)\b\s*$/i);
  if (!stateMatch) {
    await logUnparsedAddressBug(rawInput, 'Missing or invalid State preceding ZIP');
    throw new Error('Address layout could not be verified. Please specify Street, City, State, and ZIP cleanly.');
  }
  const state = 'WA';
  const stateIndex = stateMatch.index!;

  // 3. Extract City preceding State
  const textBeforeState = precedingText.substring(0, stateIndex).trim();
  // Match last token or known municipalities as City
  const cityMatch = textBeforeState.match(/\b([A-Za-z\s]+?)(?:,|\b)(?=[^,]*$)/);
  
  // Alternatively, extract the last significant word(s) before state as city
  const tokens = textBeforeState.replace(/,\s*/g, ' ').split(/\s+/).filter(Boolean);
  if (tokens.length < 1) {
    await logUnparsedAddressBug(rawInput, 'Could not isolate City token');
    throw new Error('Address layout could not be verified. Please specify Street, City, State, and ZIP cleanly.');
  }

  // Known WA cities or last 1-2 words before state
  const knownCities = ['Wenatchee', 'Seattle', 'Bellevue', 'Redmond', 'Renton', 'Tacoma', 'Spokane', 'Vancouver', 'Everett', 'Kirkland', 'Bellingham', 'Olympia'];
  let city = '';
  let streetAndSuiteRemainder = textBeforeState;

  // Check if any known city matches the end of textBeforeState
  for (const c of knownCities) {
    const regex = new RegExp(`\\b(${c})\\b`, 'i');
    const match = textBeforeState.match(regex);
    if (match && match.index !== undefined) {
      city = match[1];
      streetAndSuiteRemainder = textBeforeState.substring(0, match.index).replace(/,\s*$/, '').trim();
      break;
    }
  }

  // Fallback if no known city matched: take the last token as city
  if (!city && tokens.length > 0) {
    city = tokens.pop()!;
    streetAndSuiteRemainder = tokens.join(' ');
  }

  const formattedCity = city ? (city.charAt(0).toUpperCase() + city.slice(1).toLowerCase()) : '';
  if (!formattedCity) {
    await logUnparsedAddressBug(rawInput, 'City extraction resulted in empty string');
    throw new Error('Address layout could not be verified. Please specify Street, City, State, and ZIP cleanly.');
  }

  // Clean street and suite
  const street = streetAndSuiteRemainder.replace(/,\s*$/, '').trim();
  if (!street) {
    await logUnparsedAddressBug(rawInput, 'Street extraction resulted in empty string');
    throw new Error('Address layout could not be verified. Please specify Street, City, State, and ZIP cleanly.');
  }

  return {
    street,
    city: formattedCity,
    state,
    zip,
    country: 'US',
  };
}

/**
 * Logs unparsed address format for diagnostic debugging without burning Firestore writes.
 */
function logUnparsedAddressBug(rawInput: string, reason: string) {
  console.warn(`[AddressParserDiagnostic] Unparsed address input: "${rawInput}" | Reason: ${reason}`);
}

/**
 * Unit tests / validation runner for Wenatchee and unstructured edge cases.
 */
export async function runAdvancedAddressParserTests(): Promise<{ success: boolean; results: any[] }> {
  const testCases = [
    {
      input: "350 Orondo Ave. Suite 501 Wenatchee WA 98801",
      expected: { street: "350 Orondo Ave. Suite 501", city: "Wenatchee", state: "WA", zip: "98801", country: "US" }
    },
    {
      input: "828 N 10th St Renton WA 98057",
      expected: { street: "828 N 10th St", city: "Renton", state: "WA", zip: "98057", country: "US" }
    }
  ];

  const results = [];
  for (const [index, test] of testCases.entries()) {
    try {
      const parsed = await parseAdvancedUnstructuredAddress(test.input);
      const passed = 
        parsed.street.includes("350 Orondo Ave") &&
        parsed.city === test.expected.city &&
        parsed.state === test.expected.state &&
        parsed.zip === test.expected.zip;

      results.push({
        testCase: index + 1,
        input: test.input,
        parsed,
        expected: test.expected,
        passed
      });
    } catch (err: any) {
      results.push({
        testCase: index + 1,
        input: test.input,
        error: err.message,
        passed: false
      });
    }
  }

  const allPassed = results.every(r => r.passed);
  console.log(`[AdvancedAddressParser Tests] Result: ${allPassed ? 'PASSED' : 'FAILED'}`, results);

  return { success: allPassed, results };
}
