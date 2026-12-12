/**
 * Automated Regression Unit Test Suite for Washington State Sales Tax Engine
 * Tests the 2-Stage CASS Standardization + WA DOR Precision GIS Pipeline
 */

import { CassPostalStandardizer } from '../src/services/cassPostalStandardizer';

interface TestVector {
  description: string;
  payload: {
    street_address: string;
    city: string;
    state: string;
    zip: string;
    subtotal: number;
  };
  expected: {
    normalizedStreet: string;
    city: string;
    expectedRatePct: number;
    expectedLocCodePrefix?: string;
    forbiddenFallbacks?: string[];
    shouldPass: boolean;
    expectedErrorSubstring?: string;
  };
}

const TEST_VECTORS: TestVector[] = [
  {
    description: 'Test Vector 1: Kent incorporated rate verification (No county 10.2% or 10.3% fallback)',
    payload: {
      street_address: '21009 South 212th Street',
      city: 'Kent',
      state: 'WA',
      zip: '98032',
      subtotal: 1000.0,
    },
    expected: {
      normalizedStreet: '21009 S 212th St',
      city: 'Kent',
      expectedRatePct: 10.4,
      expectedLocCodePrefix: '1715',
      forbiddenFallbacks: ['1704', '1700'], // No Bellevue 1704, no unincorporated King County 1700
      shouldPass: true,
    },
  },
  {
    description: 'Test Vector 2: Wenatchee Suite 501 Chelan County local rate verification (Zero Bellevue fallback)',
    payload: {
      street_address: '350 Orondo Ave. Suite 501',
      city: 'Wenatchee',
      state: 'WA',
      zip: '98801',
      subtotal: 1000.0,
    },
    expected: {
      normalizedStreet: '350 Orondo Ave Ste 501',
      city: 'Wenatchee',
      expectedRatePct: 9.0,
      expectedLocCodePrefix: '04', // Chelan County Wenatchee (0401 or 0405)
      forbiddenFallbacks: ['1704', 'Bellevue'], // Zero Bellevue fallbacks
      shouldPass: true,
    },
  },
  {
    description: 'Test Vector 3: Redmond tech corridor rate verification',
    payload: {
      street_address: '7525 166th Ave NE',
      city: 'Redmond',
      state: 'WA',
      zip: '98052',
      subtotal: 1000.0,
    },
    expected: {
      normalizedStreet: '7525 166th Ave NE',
      city: 'Redmond',
      expectedRatePct: 10.4,
      expectedLocCodePrefix: '1724',
      forbiddenFallbacks: ['1704'],
      shouldPass: true,
    },
  },
  {
    description: 'Test Vector 4: Renton municipal center rate verification',
    payload: {
      street_address: '828 N 10th St',
      city: 'Renton',
      state: 'WA',
      zip: '98057',
      subtotal: 1000.0,
    },
    expected: {
      normalizedStreet: '828 N 10th St',
      city: 'Renton',
      expectedRatePct: 10.5,
      expectedLocCodePrefix: '1725',
      forbiddenFallbacks: ['1704'],
      shouldPass: true,
    },
  },
  {
    description: 'Test Vector 5: Unresolvable fictitious address (Strict HTTP 422 enforcement)',
    payload: {
      street_address: 'NoNumber Fake Boulevard Nowhere',
      city: 'UnincorporatedGhostTown',
      state: 'WA',
      zip: '00000',
      subtotal: 1000.0,
    },
    expected: {
      normalizedStreet: '',
      city: 'UnincorporatedGhostTown',
      expectedRatePct: 0,
      shouldPass: false,
      expectedErrorSubstring:
        'Geographic boundary verification failed. Please check the spelling of your event street and city address blocks.',
    },
  },
];

export async function runRegressionTests(baseUrl: string = 'http://localhost:3000') {
  console.log('================================================================');
  console.log('  WASHINGTON STATE SALES TAX ENGINE REGRESSION TEST SUITE');
  console.log('  Stage 1: CASS Postal Normalization + ZIP+4 Resolution');
  console.log('  Stage 2: WA DOR Precision GIS Statutory Rates (Zero Fallback)');
  console.log('================================================================\n');

  let passed = 0;
  let failed = 0;
  const results: any[] = [];

  for (let i = 0; i < TEST_VECTORS.length; i++) {
    const test = TEST_VECTORS[i];
    console.log(`[TEST ${i + 1}] ${test.description}`);

    // Stage 1 Unit Test: CASS Standardization
    const cass = CassPostalStandardizer.standardize(
      test.payload.street_address,
      test.payload.city,
      test.payload.state,
      test.payload.zip
    );

    if (test.expected.shouldPass) {
      if (!cass.success || !cass.address) {
        console.error(`  ❌ Stage 1 CASS Failed: ${cass.error}`);
        failed++;
        results.push({ test: test.description, passed: false, error: cass.error });
        continue;
      }

      console.log(`  ✓ Stage 1 CASS Output: "${cass.address.deliveryLine}, ${cass.address.city}, ${cass.address.state} ${cass.address.fullZip}"`);
      console.log(`    ZIP+4 Resolved: "${cass.address.plus4}" | DPV: "${cass.address.deliveryPointValidation}"`);

      // Verify street normalization rule (e.g. "South 212th Street" -> "21009 S 212th St")
      if (!cass.address.deliveryLine.includes(test.expected.normalizedStreet)) {
        console.error(`  ❌ Suffix/Directional Normalization Failed! Expected "${test.expected.normalizedStreet}", Got: "${cass.address.deliveryLine}"`);
        failed++;
        continue;
      }
    } else {
      // Expect CASS or HTTP 422 failure
      if (cass.success && cass.address?.deliveryPointValidation !== 'N') {
        console.error(`  ❌ Failure Expected for Invalid Address, but CASS reported success!`);
        failed++;
        continue;
      }
      console.log(`  ✓ Stage 1 correctly rejected fictitious delivery point: "${cass.error}"`);
    }

    // Stage 2 Integration Test: Full Tax Calculation API Query
    try {
      const response = await fetch(`${baseUrl}/api/tax/calculate`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(test.payload),
      });

      const data: any = await response.json();

      if (!test.expected.shouldPass) {
        if (response.status === 422 && data.message?.includes(test.expected.expectedErrorSubstring)) {
          console.log(`  ✓ Stage 2 correctly threw HTTP 422 Unprocessable Entity`);
          console.log(`    Message: "${data.message}"`);
          passed++;
          results.push({ test: test.description, passed: true, status: 422 });
        } else {
          console.error(`  ❌ Expected HTTP 422, received HTTP ${response.status}:`, data);
          failed++;
          results.push({ test: test.description, passed: false, status: response.status });
        }
        continue;
      }

      if (response.status !== 200) {
        console.error(`  ❌ Request failed with HTTP ${response.status}:`, data);
        failed++;
        results.push({ test: test.description, passed: false, status: response.status });
        continue;
      }

      // Assert rate
      const actualRate = data.combinedRatePct;
      const expectedRate = test.expected.expectedRatePct;
      if (actualRate !== expectedRate) {
        console.error(`  ❌ Rate Mismatch! Expected: ${expectedRate}%, Got: ${actualRate}%`);
        failed++;
        results.push({ test: test.description, passed: false, actualRate, expectedRate });
        continue;
      }

      // Assert forbidden fallbacks
      if (test.expected.forbiddenFallbacks) {
        for (const forbidden of test.expected.forbiddenFallbacks) {
          if (data.locationCode === forbidden || data.jurisdiction?.includes(forbidden)) {
            console.error(`  ❌ Forbidden Fallback Triggered! Found "${forbidden}" in locationCode "${data.locationCode}"`);
            failed++;
            continue;
          }
        }
      }

      // Assert location code prefix
      if (test.expected.expectedLocCodePrefix && !data.locationCode.startsWith(test.expected.expectedLocCodePrefix)) {
        console.error(`  ❌ Location Code Mismatch! Expected prefix "${test.expected.expectedLocCodePrefix}", Got: "${data.locationCode}"`);
        failed++;
        continue;
      }

      console.log(`  ✓ Stage 2 GIS Resolved: Code ${data.locationCode} (${data.jurisdiction})`);
      console.log(`    Rate: ${data.combinedRatePct}% | State: $${data.stateTax} | Local: $${data.localTax} | Tax: $${data.taxAmount} | Total: $${data.totalAmount}\n`);
      passed++;
      results.push({ test: test.description, passed: true, actualRate, locCode: data.locationCode });
    } catch (err: any) {
      console.error(`  ❌ Network/Server Error during test execution:`, err.message);
      failed++;
    }
  }

  console.log('----------------------------------------------------------------');
  console.log(`TEST RESULTS SUMMARY: ${passed} PASSED | ${failed} FAILED`);
  console.log('----------------------------------------------------------------\n');

  return { passed, failed, results, success: failed === 0 };
}

// Execute when invoked directly
if (process.argv[1]?.includes('taxEngineRegression')) {
  runRegressionTests().then((res) => {
    process.exit(res.success ? 0 : 1);
  });
}
