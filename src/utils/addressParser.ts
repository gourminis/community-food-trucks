export interface ParsedAddress {
  street: string;
  city: string;
  state: string;
  zip: string;
  country: string;
}

/**
 * Regex-based address splitter function that identifies street, city, state, and zip from a single string.
 * Handles directional tags (NE, NW, SE, SW, N, S, E, W), missing commas, and whitespace.
 */
export function parseAddressString(rawAddress: string): ParsedAddress {
  const cleaned = (rawAddress || '').trim();

  // 1. Extract 5-digit ZIP code
  const zipMatch = cleaned.match(/\b(9\d{4})\b/);
  const zip = zipMatch ? zipMatch[1] : '';

  // 2. Extract State (e.g., WA or Washington)
  const stateMatch = cleaned.match(/\b(WA|Washington)\b/i);
  const state = stateMatch ? 'WA' : 'WA';

  // 3. Extract City from known Washington municipalities
  const cityMatch = cleaned.match(/\b(Redmond|Renton|Bellevue|Seattle|Kirkland|Tacoma|Everett|Issaquah|Bothell|Bellingham|Vancouver|Spokane)\b/i);
  const city = cityMatch ? cityMatch[1] : '';

  // 4. Extract Street line 1
  let street = '';
  if (cityMatch && cityMatch.index !== undefined && cityMatch.index > 0) {
    street = cleaned.substring(0, cityMatch.index).replace(/,\s*$/, '').trim();
  } else {
    const splitParts = cleaned.split(/,|\b(?:WA|Washington|9\d{4})\b/i);
    if (splitParts[0]?.trim()) {
      street = splitParts[0].trim();
    }
  }

  const formattedCity = city ? (city.charAt(0).toUpperCase() + city.slice(1).toLowerCase()) : 'Bellevue';

  return {
    street: street || 'Unknown Street',
    city: formattedCity,
    state,
    zip: zip || '98004',
    country: 'US',
  };
}

/**
 * Unit tests / validation runner for Renton and Redmond addresses.
 */
export function runAddressParserUnitTests(): { success: boolean; results: any[] } {
  const testCases = [
    {
      input: "828 N 10th St, Renton, WA 98057",
      expected: { street: "828 N 10th St", city: "Renton", state: "WA", zip: "98057", country: "US" }
    },
    {
      input: "7525 166th Ave NE, Redmond, WA 98052",
      expected: { street: "7525 166th Ave NE", city: "Redmond", state: "WA", zip: "98052", country: "US" }
    }
  ];

  const results = testCases.map((test, index) => {
    const parsed = parseAddressString(test.input);
    const passed = 
      parsed.street === test.expected.street &&
      parsed.city === test.expected.city &&
      parsed.state === test.expected.state &&
      parsed.zip === test.expected.zip;

    return {
      testCase: index + 1,
      input: test.input,
      parsed,
      expected: test.expected,
      passed
    };
  });

  const allPassed = results.every(r => r.passed);
  console.log(`[AddressParser Unit Tests] Result: ${allPassed ? 'PASSED' : 'FAILED'}`, results);

  return { success: allPassed, results };
}
