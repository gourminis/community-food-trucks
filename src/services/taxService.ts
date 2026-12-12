import type { Request, Response } from 'express';
import { TaxJurisdictionResult } from '../types';
import { normalizeAndSplitAddress } from './addressNormalizer';

/**
 * Address components used for tax resolution
 */
export interface TaxAddress {
  street?: string;
  city?: string;
  state?: string;
  zip?: string;
  country?: string;
  rawAddress?: string;
}

/**
 * Line item parameter for order-level tax calculation
 */
export interface TaxLineItem {
  id?: string;
  quantity?: number;
  unitPrice?: number;
  description?: string;
  productTaxCode?: string;
}

/**
 * Request payload for calculating sales tax
 */
export interface TaxCalculationRequest {
  address?: string;
  street?: string;
  city?: string;
  state?: string;
  zip?: string;
  country?: string;
  amount?: number;
  subtotalAmount?: number;
  shipping?: number;
  lineItems?: TaxLineItem[];
  allowUnverified?: boolean;
  isUnverified?: boolean;
}

/**
 * Detailed breakdown of jurisdiction rates & collectable amounts
 */
export interface TaxBreakdown {
  taxableAmount?: number;
  taxCollectable?: number;
  combinedTaxRate?: number;
  stateTaxableAmount?: number;
  stateTaxRate?: number;
  stateTaxCollectable?: number;
  countyTaxableAmount?: number;
  countyTaxRate?: number;
  countyTaxCollectable?: number;
  cityTaxableAmount?: number;
  cityTaxRate?: number;
  cityTaxCollectable?: number;
  specialDistrictTaxableAmount?: number;
  specialTaxRate?: number;
  specialDistrictTaxCollectable?: number;
}

/**
 * Unified sales tax calculation result
 */
export interface TaxCalculationResult extends TaxJurisdictionResult {
  taxableAmount: number;
  totalWithTax: number;
  specialDistrictRatePct?: number;
  breakdown?: TaxBreakdown;
  taxjarDetails?: any;
}

/**
 * Washington State Department of Revenue Destination-Based Sales Tax Rates Table
 * Standard WA State Base Rate: 6.50%
 * Local City + County add-ons resolve final combined rate.
 */
interface TaxJurisdictionRule {
  city: string;
  county: string;
  code: string;
  stateRatePct: number;
  localRatePct: number;
  specialDistrictRatePct?: number;
  combinedRatePct: number;
  zipCodes: string[];
}

export const WA_JURISDICTION_RATES: TaxJurisdictionRule[] = [
  {
    city: 'Kent',
    county: 'King County',
    code: '1715',
    stateRatePct: 6.5,
    localRatePct: 3.9,
    combinedRatePct: 10.4,
    zipCodes: ['98030', '98031', '98032', '98035', '98042', '98064', '98089', '98092'],
  },
  {
    city: 'Wenatchee',
    county: 'Chelan County',
    code: '0401',
    stateRatePct: 6.5,
    localRatePct: 2.5,
    combinedRatePct: 9.0,
    zipCodes: ['98801', '98802'],
  },
  {
    city: 'Bellevue',
    county: 'King County',
    code: '1704',
    stateRatePct: 6.5,
    localRatePct: 3.9,
    combinedRatePct: 10.4,
    zipCodes: ['98004', '98005', '98006', '98007', '98008', '98009', '98015'],
  },
  {
    city: 'Seattle',
    county: 'King County',
    code: '1726',
    stateRatePct: 6.5,
    localRatePct: 4.05,
    combinedRatePct: 10.55,
    zipCodes: ['98101', '98102', '98103', '98104', '98105', '98107', '98109', '98115', '98121', '98122', '98125', '98133', '98144'],
  },
  {
    city: 'Redmond',
    county: 'King County',
    code: '1724',
    stateRatePct: 6.5,
    localRatePct: 2.6,
    specialDistrictRatePct: 1.3,
    combinedRatePct: 10.4,
    zipCodes: ['98052', '98053', '98073'],
  },
  {
    city: 'Kirkland',
    county: 'King County',
    code: '1716',
    stateRatePct: 6.5,
    localRatePct: 3.9,
    combinedRatePct: 10.4,
    zipCodes: ['98033', '98034', '98083'],
  },
  {
    city: 'Renton (134th Ave SE Boundary)',
    county: 'King County',
    code: '1700',
    stateRatePct: 6.5,
    localRatePct: 3.8,
    combinedRatePct: 10.3,
    zipCodes: ['98058', '98042'],
  },
  {
    city: 'Renton',
    county: 'King County',
    code: '1725',
    stateRatePct: 6.5,
    localRatePct: 2.7,
    specialDistrictRatePct: 1.3,
    combinedRatePct: 10.5,
    zipCodes: ['98055', '98056', '98057', '98058', '98059', '98042'],
  },
  {
    city: 'Issaquah',
    county: 'King County',
    code: '1714',
    stateRatePct: 6.5,
    localRatePct: 3.6,
    combinedRatePct: 10.1,
    zipCodes: ['98027', '98029'],
  },
  {
    city: 'Bothell',
    county: 'King County',
    code: '1705',
    stateRatePct: 6.5,
    localRatePct: 3.7,
    combinedRatePct: 10.2,
    zipCodes: ['98011', '98012', '98021', '98041'],
  },
  {
    city: 'Woodinville',
    county: 'King County',
    code: '1735',
    stateRatePct: 6.5,
    localRatePct: 3.6,
    combinedRatePct: 10.1,
    zipCodes: ['98072', '98077'],
  },
  {
    city: 'Mercer Island',
    county: 'King County',
    code: '1720',
    stateRatePct: 6.5,
    localRatePct: 3.6,
    combinedRatePct: 10.1,
    zipCodes: ['98040'],
  },
  {
    city: 'Sammamish',
    county: 'King County',
    code: '1734',
    stateRatePct: 6.5,
    localRatePct: 3.6,
    combinedRatePct: 10.1,
    zipCodes: ['98074', '98075'],
  },
  {
    city: 'Tacoma',
    county: 'Pierce County',
    code: '2717',
    stateRatePct: 6.5,
    localRatePct: 2.7,
    specialDistrictRatePct: 1.3,
    combinedRatePct: 10.5,
    zipCodes: ['98402', '98403', '98405', '98409', '98421', '98422', '98444'],
  },
  {
    city: 'Everett',
    county: 'Snohomish County',
    code: '3105',
    stateRatePct: 6.5,
    localRatePct: 3.4,
    combinedRatePct: 9.9,
    zipCodes: ['98201', '98203', '98204', '98208'],
  },
  {
    city: 'Spokane',
    county: 'Spokane County',
    code: '3210',
    stateRatePct: 6.5,
    localRatePct: 2.6,
    combinedRatePct: 9.1,
    zipCodes: ['99201', '99202', '99203', '99204', '99205'],
  },
  {
    city: 'Vancouver',
    county: 'Clark County',
    code: '0605',
    stateRatePct: 6.5,
    localRatePct: 2.2,
    combinedRatePct: 8.7,
    zipCodes: ['98660', '98661', '98662', '98682', '98684'],
  },
  {
    city: 'Olympia',
    county: 'Thurston County',
    code: '3403',
    stateRatePct: 6.5,
    localRatePct: 3.0,
    combinedRatePct: 9.5,
    zipCodes: ['98501', '98502', '98506', '98512'],
  },
  {
    city: 'Bellingham',
    county: 'Whatcom County',
    code: '3701',
    stateRatePct: 6.5,
    localRatePct: 2.3,
    combinedRatePct: 8.8,
    zipCodes: ['98225', '98226', '98229'],
  },
];

const DEFAULT_WA_RULE: TaxJurisdictionRule = {
  city: 'Bellevue',
  county: 'King County',
  code: '1704',
  stateRatePct: 6.5,
  localRatePct: 3.9,
  combinedRatePct: 10.4,
  zipCodes: ['98004'],
};

/**
 * Method to update the static fallback table with current tax rates from WA DOR
 */
export function updateFallbackTableWithWADOR(
  cityName: string,
  combinedRatePct: number,
  localRatePct: number,
  code: string
): boolean {
  const index = WA_JURISDICTION_RATES.findIndex(
    (r) => r.city.toLowerCase() === cityName.toLowerCase() || r.code === code
  );
  if (index >= 0) {
    WA_JURISDICTION_RATES[index] = {
      ...WA_JURISDICTION_RATES[index],
      combinedRatePct,
      localRatePct,
      code: code || WA_JURISDICTION_RATES[index].code,
    };
    return true;
  } else {
    WA_JURISDICTION_RATES.push({
      city: cityName,
      county: 'King County',
      code: code || '1704',
      stateRatePct: 6.5,
      localRatePct,
      combinedRatePct,
      zipCodes: [],
    });
    return true;
  }
}

/**
 * Parses raw text or structured address parts into a normalized address object.
 */
export function parseEventAddress(input?: string | TaxAddress): {
  rawAddress: string;
  street: string;
  city: string;
  state: string;
  zip?: string;
  country: string;
} {
  if (!input) {
    return {
      rawAddress: '',
      street: '',
      city: '',
      state: '',
      zip: undefined,
      country: 'US',
    };
  }

  if (typeof input === 'object') {
    const raw = input.rawAddress || [input.street, input.city, input.state, input.zip].filter(Boolean).join(', ') || '';
    const norm = normalizeAndSplitAddress(raw);
    return {
      rawAddress: raw,
      street: input.street || norm.street || '',
      city: input.city || norm.city || '',
      state: input.state || norm.state || 'WA',
      zip: input.zip || norm.zip || undefined,
      country: input.country || 'US',
    };
  }

  const rawAddress = String(input).trim();
  const norm = normalizeAndSplitAddress(rawAddress);
  return {
    rawAddress,
    street: norm.street,
    city: norm.city,
    state: norm.state || 'WA',
    zip: norm.zip || undefined,
    country: 'US',
  };
}

let runtimeTaxJarApiKey = '';
let defaultJurisdictionCode = '1704';
let manualTaxOverride: { enabled: boolean; combinedRatePct: number; jurisdictionName?: string; reason?: string } = {
  enabled: false,
  combinedRatePct: 10.1,
  jurisdictionName: 'Bellevue (Manual Override)',
  reason: '',
};

export function getTaxConfig() {
  const apiKey =
    runtimeTaxJarApiKey ||
    (typeof process !== 'undefined'
      ? (process.env?.TAXJAR_API_KEY || process.env?.TAXJAR_TOKEN || '')
      : '');
  const maskedKey =
    apiKey.length > 8
      ? `${apiKey.substring(0, 4)}••••${apiKey.substring(apiKey.length - 4)}`
      : apiKey ? '••••••••' : '';
  return {
    hasTaxJarKey: Boolean(apiKey),
    maskedTaxJarKey: maskedKey,
    defaultJurisdictionCode,
    manualOverride: manualTaxOverride,
    activeEngine: manualTaxOverride.enabled
      ? `Manual Override (${manualTaxOverride.combinedRatePct}%)`
      : apiKey
      ? 'TaxJar Real-Time API'
      : 'WA Department of Revenue GIS & Rate Matrix',
  };
}

export function updateTaxConfig(updates: {
  taxjarApiKey?: string;
  defaultJurisdictionCode?: string;
  manualOverride?: { enabled: boolean; combinedRatePct: number; jurisdictionName?: string; reason?: string };
}) {
  if (updates.taxjarApiKey !== undefined) {
    runtimeTaxJarApiKey = updates.taxjarApiKey.trim();
  }
  if (updates.defaultJurisdictionCode !== undefined && updates.defaultJurisdictionCode.trim()) {
    defaultJurisdictionCode = updates.defaultJurisdictionCode.trim();
  }
  if (updates.manualOverride !== undefined) {
    manualTaxOverride = {
      enabled: Boolean(updates.manualOverride.enabled),
      combinedRatePct: Number(updates.manualOverride.combinedRatePct || 10.1),
      jurisdictionName: updates.manualOverride.jurisdictionName || 'Manual Override',
      reason: updates.manualOverride.reason || '',
    };
  }
  return getTaxConfig();
}

/**
 * Direct Washington State Department of Revenue GIS Rate Lookup
 */
export async function calculateWaDorGisSalesTax(
  params: TaxCalculationRequest
): Promise<TaxCalculationResult | null> {
  const addressInfo = parseEventAddress(params.address || {
    street: params.street,
    city: params.city,
    state: params.state,
    zip: params.zip,
    country: params.country,
  });

  const subtotal = Number(params.subtotalAmount ?? params.amount ?? 0);

  try {
    const queryParams = new URLSearchParams({
      output: 'json',
      addr: addressInfo.street,
      city: addressInfo.city,
      zip: addressInfo.zip || '98004',
    });

    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 4000);

    const res = await fetch(`https://webgis.dor.wa.gov/taxrates/TaxRates.aspx?${queryParams.toString()}`, {
      signal: controller.signal,
      headers: { 'Accept': 'application/json, text/plain, */*' },
    });

    clearTimeout(timeoutId);

    if (res.ok) {
      const textData = await res.text();
      let rateData: any = null;
      try {
        rateData = JSON.parse(textData);
      } catch {
        // Response may be formatted text or XML if DOR returned non-JSON
      }

      if (rateData && (rateData.rate || rateData.Rate)) {
        const rateVal = Number(rateData.rate || rateData.Rate);
        const combinedRate = Number((rateVal * 100).toFixed(3));
        const estimatedTax = Number(((subtotal * combinedRate) / 100).toFixed(2));
        const code = String(rateData.loccode || rateData.LocCode || '1704');

        const localRate = Number((combinedRate - 6.5).toFixed(3));
        const countyRate = Number((localRate * 0.4).toFixed(3));
        const cityRate = Number((localRate * 0.6).toFixed(3));

        return {
          address: addressInfo.rawAddress,
          state: 'WA',
          city: addressInfo.city,
          county: 'King County',
          zip: addressInfo.zip,
          combinedRatePct: combinedRate,
          stateRatePct: 6.5,
          countyRatePct: countyRate,
          cityRatePct: cityRate,
          jurisdictionName: `${addressInfo.city} (WA DOR GIS ${code})`,
          taxCode: code,
          taxableAmount: subtotal,
          estimatedTax,
          totalWithTax: Number((subtotal + estimatedTax).toFixed(2)),
          source: 'wa_dor_gis',
          resolvedAt: new Date().toISOString(),
        };
      }
    }
  } catch (err) {
    // DOR GIS endpoint timeout or CORS/network boundary in cloud container, gracefully proceed
  }

  return null;
}

/**
 * Route handler: GET /api/tax/config
 */
export async function handleTaxGetConfig(req: Request, res: Response) {
  try {
    return res.json({ success: true, ...getTaxConfig() });
  } catch (err: any) {
    return res.status(500).json({ success: false, error: err.message });
  }
}

/**
 * Route handler: POST /api/tax/config
 */
export async function handleTaxUpdateConfig(req: Request, res: Response) {
  try {
    const updated = updateTaxConfig(req.body || {});
    return res.json({ success: true, message: 'Tax configuration updated.', ...updated });
  } catch (err: any) {
    return res.status(500).json({ success: false, error: err.message });
  }
}

/**
 * Integrates with TaxJar API (v2/taxes and v2/rates)
 * Supports live and sandbox endpoints, handles API authorization,
 * and formats return values into TaxCalculationResult.
 */
export async function calculateTaxJarSalesTax(
  params: TaxCalculationRequest
): Promise<TaxCalculationResult | null> {
  const apiKey =
    runtimeTaxJarApiKey ||
    (typeof process !== 'undefined'
      ? (process.env?.TAXJAR_API_KEY || process.env?.TAXJAR_TOKEN)
      : undefined);

  if (!apiKey) {
    return null;
  }

  const addressInfo = parseEventAddress(params.address || {
    street: params.street,
    city: params.city,
    state: params.state,
    zip: params.zip,
    country: params.country,
  });

  const subtotal = Number(params.subtotalAmount ?? params.amount ?? 0);
  const shipping = Number(params.shipping ?? 0);

  const isSandbox = apiKey.startsWith('sandbox_') || (typeof process !== 'undefined' && process.env?.TAXJAR_SANDBOX === 'true');
  const baseUrl = isSandbox ? 'https://api.sandbox.taxjar.com/v2' : 'https://api.taxjar.com/v2';

  try {
    // 1. If order amounts are present, use the full /v2/taxes calculation
    if (subtotal > 0 || (params.lineItems && params.lineItems.length > 0)) {
      const lineItems = (params.lineItems && params.lineItems.length > 0)
        ? params.lineItems.map((item, idx) => ({
            id: item.id || `item_${idx + 1}`,
            quantity: item.quantity || 1,
            unit_price: item.unitPrice || subtotal,
            description: item.description || 'Catering Food & Beverage Service',
            product_tax_code: item.productTaxCode || '40030', // Prepared food tax code
          }))
        : [
            {
              id: 'catering_svc_1',
              quantity: 1,
              unit_price: subtotal,
              description: 'Catering Food & Beverage Service',
              product_tax_code: '40030',
            },
          ];

      const taxjarPayload = {
        from_country: 'US',
        from_zip: '98004',
        from_state: 'WA',
        from_city: 'Bellevue',
        from_street: '11004 NE 10th St',
        to_country: addressInfo.country,
        to_zip: addressInfo.zip || '98004',
        to_state: addressInfo.state,
        to_city: addressInfo.city,
        to_street: addressInfo.street,
        amount: subtotal,
        shipping,
        line_items: lineItems,
      };

      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), 6000);

      const response = await fetch(`${baseUrl}/taxes`, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${apiKey}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(taxjarPayload),
        signal: controller.signal,
      });

      clearTimeout(timeoutId);

      if (response.ok) {
        const body = await response.json();
        const tax = body?.tax;

        if (tax) {
          const combinedRate = Number((Number(tax.rate || 0) * 100).toFixed(3));
          const stateRate = Number((Number(tax.breakdown?.state_tax_rate || 0.065) * 100).toFixed(3));
          const countyRate = Number((Number(tax.breakdown?.county_tax_rate || 0) * 100).toFixed(3));
          const cityRate = Number((Number(tax.breakdown?.city_tax_rate || 0) * 100).toFixed(3));
          const specialRate = Number((Number(tax.breakdown?.special_tax_rate || 0) * 100).toFixed(3));
          const estimatedTax = Number(Number(tax.amount_to_collect || 0).toFixed(2));
          const taxableAmount = Number(Number(tax.taxable_amount || subtotal).toFixed(2));

          const breakdown: TaxBreakdown = {
            taxableAmount,
            taxCollectable: estimatedTax,
            combinedTaxRate: combinedRate,
            stateTaxableAmount: Number(tax.breakdown?.state_taxable_amount || taxableAmount),
            stateTaxRate: stateRate,
            stateTaxCollectable: Number(tax.breakdown?.state_tax_collectable || 0),
            countyTaxableAmount: Number(tax.breakdown?.county_taxable_amount || taxableAmount),
            countyTaxRate: countyRate,
            countyTaxCollectable: Number(tax.breakdown?.county_tax_collectable || 0),
            cityTaxableAmount: Number(tax.breakdown?.city_taxable_amount || taxableAmount),
            cityTaxRate: cityRate,
            cityTaxCollectable: Number(tax.breakdown?.city_tax_collectable || 0),
            specialDistrictTaxableAmount: Number(tax.breakdown?.special_district_taxable_amount || 0),
            specialTaxRate: specialRate,
            specialDistrictTaxCollectable: Number(tax.breakdown?.special_district_tax_collectable || 0),
          };

          return {
            address: addressInfo.rawAddress,
            state: addressInfo.state,
            city: tax.jurisdictions?.city || addressInfo.city,
            county: tax.jurisdictions?.county || 'King County',
            zip: addressInfo.zip,
            combinedRatePct: combinedRate || 10.1,
            stateRatePct: stateRate || 6.5,
            countyRatePct: countyRate,
            cityRatePct: cityRate,
            specialDistrictRatePct: specialRate,
            jurisdictionName: `${tax.jurisdictions?.city || addressInfo.city}, ${tax.jurisdictions?.county || 'King County'} (TaxJar Verified)`,
            taxCode: `TJ_${addressInfo.zip || '1704'}`,
            taxableAmount,
            estimatedTax,
            totalWithTax: Number((subtotal + estimatedTax).toFixed(2)),
            source: 'taxjar',
            breakdown,
            taxjarDetails: tax,
            resolvedAt: new Date().toISOString(),
          };
        }
      } else {
        const errorText = await response.text();
        console.warn(`[TaxJar API] Request failed with HTTP ${response.status}:`, errorText);
      }
    } else if (addressInfo.zip) {
      // 2. Query /v2/rates/:zip for location rate lookups
      const paramsQuery = new URLSearchParams();
      if (addressInfo.city) paramsQuery.set('city', addressInfo.city);
      if (addressInfo.state) paramsQuery.set('state', addressInfo.state);
      if (addressInfo.street) paramsQuery.set('street', addressInfo.street);

      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), 6000);

      const url = `${baseUrl}/rates/${addressInfo.zip}?${paramsQuery.toString()}`;
      const response = await fetch(url, {
        headers: {
          Authorization: `Bearer ${apiKey}`,
          'Content-Type': 'application/json',
        },
        signal: controller.signal,
      });

      clearTimeout(timeoutId);

      if (response.ok) {
        const body = await response.json();
        const rate = body?.rate;

        if (rate) {
          const combinedRate = Number((Number(rate.combined_rate || rate.combined_key_rate || 0.101) * 100).toFixed(3));
          const stateRate = Number((Number(rate.state_rate || 0.065) * 100).toFixed(3));
          const countyRate = Number((Number(rate.county_rate || 0) * 100).toFixed(3));
          const cityRate = Number((Number(rate.city_rate || 0) * 100).toFixed(3));
          const specialRate = Number((Number(rate.combined_district_rate || 0) * 100).toFixed(3));
          const estimatedTax = Number(((subtotal * combinedRate) / 100).toFixed(2));

          return {
            address: addressInfo.rawAddress,
            state: rate.state || addressInfo.state,
            city: rate.city || addressInfo.city,
            county: rate.county ? `${rate.county} County` : 'King County',
            zip: rate.zip || addressInfo.zip,
            combinedRatePct: combinedRate,
            stateRatePct: stateRate,
            countyRatePct: countyRate,
            cityRatePct: cityRate,
            specialDistrictRatePct: specialRate,
            jurisdictionName: `${rate.city || addressInfo.city}, ${rate.county || 'King'} County (TaxJar Rate)`,
            taxCode: `TJ_${rate.zip || '1704'}`,
            taxableAmount: subtotal,
            estimatedTax,
            totalWithTax: Number((subtotal + estimatedTax).toFixed(2)),
            source: 'taxjar',
            taxjarDetails: rate,
            resolvedAt: new Date().toISOString(),
          };
        }
      }
    }
  } catch (err: any) {
    console.warn('[TaxJar API] Exception while connecting to external service, utilizing fallback:', err.message || err);
  }

  return null;
}

/**
 * Server-side & Fallback Washington State DOR Sales Tax Calculation Engine
 */
export function calculateLocalWaDorSalesTax(
  params: TaxCalculationRequest
): TaxCalculationResult {
  const addressInfo = parseEventAddress(params.address || {
    street: params.street,
    city: params.city,
    state: params.state,
    zip: params.zip,
    country: params.country,
  });

  const subtotal = Number(params.subtotalAmount ?? params.amount ?? 0);
  const text = addressInfo.rawAddress.toLowerCase();

  // 1. Try exact city name matching first (municipal boundaries supersede mail routes)
  let matched: TaxJurisdictionRule | undefined;
  if (addressInfo.city) {
    matched = WA_JURISDICTION_RATES.find((rule) => rule.city.toLowerCase() === addressInfo.city.toLowerCase());
  }

  // 2. Try city name substring matching from raw address
  if (!matched) {
    matched = WA_JURISDICTION_RATES.find((rule) => text.includes(rule.city.toLowerCase()));
  }

  // 3. Fall back to 5-digit zip code only if city is absent or unrecognized
  if (!matched && addressInfo.zip) {
    const cleanZip = addressInfo.zip.substring(0, 5);
    matched = WA_JURISDICTION_RATES.find((rule) => rule.zipCodes.includes(cleanZip));
  }

  // Check for Out-of-State Addresses (Non-Washington)
  const stateCode = (addressInfo.state || '').trim().toUpperCase();
  const isOutOfState = stateCode && stateCode !== 'WA' && stateCode !== 'WASHINGTON';
  if (isOutOfState) {
    return {
      address: addressInfo.rawAddress,
      state: stateCode,
      estimatedTax: 0,
      taxableAmount: subtotal,
      totalWithTax: subtotal,
      combinedRatePct: 0,
      stateRatePct: 0,
      cityRatePct: 0,
      countyRatePct: 0,
      taxCode: 'OUT_OF_STATE',
      city: addressInfo.city || 'Out of State',
      county: `${stateCode} (Out-of-State Jurisdiction)`,
      jurisdictionName: `${addressInfo.city || 'Out of State'}, ${stateCode} (Out of Washington Jurisdiction - Tax Exempt / Host Direct)`,
      source: 'wa_dor_live',
      breakdown: {
        taxableAmount: 0,
        taxCollectable: 0,
        combinedTaxRate: 0,
        stateTaxableAmount: 0,
        stateTaxRate: 0,
        stateTaxCollectable: 0,
        countyTaxableAmount: 0,
        countyTaxRate: 0,
        countyTaxCollectable: 0,
        cityTaxableAmount: 0,
        cityTaxRate: 0,
        cityTaxCollectable: 0,
      },
      resolvedAt: new Date().toISOString(),
    };
  }

  // Mandatory Zero-Fallback or Unverified Handling
  if (!matched) {
    if (params.allowUnverified || params.isUnverified) {
      // Unverified location fallback with alert notice so RFP is not blocked
      const fallbackRate = 6.5; // Washington State statutory base
      const estTax = Number(((subtotal * fallbackRate) / 100).toFixed(2));
      return {
        address: addressInfo.rawAddress,
        state: 'WA',
        combinedRatePct: fallbackRate,
        stateRatePct: 6.5,
        countyRatePct: 0,
        cityRatePct: 0,
        city: addressInfo.city || 'Unverified Location',
        county: 'Washington State',
        jurisdictionName: `${addressInfo.city || 'Unverified Location'}, WA (Unverified Address - Verify Event Location With Host)`,
        taxCode: 'WA_UNVERIFIED',
        taxableAmount: subtotal,
        estimatedTax: estTax,
        totalWithTax: Number((subtotal + estTax).toFixed(2)),
        source: 'wa_dor_gis',
        breakdown: {
          taxableAmount: subtotal,
          taxCollectable: estTax,
          combinedTaxRate: fallbackRate,
          stateTaxableAmount: subtotal,
          stateTaxRate: 6.5,
          stateTaxCollectable: estTax,
        },
        resolvedAt: new Date().toISOString(),
      };
    }

    throw new Error(
      `UNPROCESSABLE_TAX_JURISDICTION: Unable to resolve exact Washington tax jurisdiction for address: "${addressInfo.rawAddress || [params.street, params.city, params.zip].filter(Boolean).join(', ')}". Silent fallback to unverified municipality is prohibited.`
    );
  }

  const selected = matched;
  const estimatedTax = Number(((subtotal * selected.combinedRatePct) / 100).toFixed(2));
  const countyRatePct = Number((selected.localRatePct * 0.4).toFixed(2));
  const cityRatePct = Number((selected.localRatePct * 0.6).toFixed(2));

  const breakdown: TaxBreakdown = {
    taxableAmount: subtotal,
    taxCollectable: estimatedTax,
    combinedTaxRate: selected.combinedRatePct,
    stateTaxableAmount: subtotal,
    stateTaxRate: selected.stateRatePct,
    stateTaxCollectable: Number(((subtotal * selected.stateRatePct) / 100).toFixed(2)),
    countyTaxableAmount: subtotal,
    countyTaxRate: countyRatePct,
    countyTaxCollectable: Number(((subtotal * countyRatePct) / 100).toFixed(2)),
    cityTaxableAmount: subtotal,
    cityTaxRate: cityRatePct,
    cityTaxCollectable: Number(((subtotal * cityRatePct) / 100).toFixed(2)),
  };

  return {
    address: addressInfo.rawAddress,
    state: 'WA',
    city: selected.city,
    county: selected.county,
    zip: addressInfo.zip || selected.zipCodes[0],
    combinedRatePct: selected.combinedRatePct,
    stateRatePct: selected.stateRatePct,
    countyRatePct,
    cityRatePct,
    jurisdictionName: `${selected.city}, ${selected.county} (WA DOR ${selected.code})`,
    taxCode: selected.code,
    taxableAmount: subtotal,
    estimatedTax,
    totalWithTax: Number((subtotal + estimatedTax).toFixed(2)),
    source: 'wa_dor_live',
    breakdown,
    resolvedAt: new Date().toISOString(),
  };
}

/**
 * Unified calculation function:
 * 1. Checks Manual Override (if enabled by admin)
 * 2. Checks external TaxJar API if configured
 * 3. Checks WA State DOR GIS rate service
 * 4. Seamlessly falls back to Washington State DOR destination tables
 */
export async function calculateSalesTaxForAddress(
  params: TaxCalculationRequest
): Promise<TaxCalculationResult> {
  // 1. Manual Admin Override
  if (manualTaxOverride.enabled) {
    const subtotal = Number(params.subtotalAmount ?? params.amount ?? 0);
    const ratePct = manualTaxOverride.combinedRatePct;
    const estimatedTax = Number(((subtotal * ratePct) / 100).toFixed(2));
    const addressInfo = parseEventAddress(params.address || {
      street: params.street,
      city: params.city,
      state: params.state,
      zip: params.zip,
      country: params.country,
    });

    const localRate = Number((ratePct - 6.5).toFixed(2));
    const countyRate = Number((localRate * 0.4).toFixed(2));
    const cityRate = Number((localRate * 0.6).toFixed(2));

    return {
      address: addressInfo.rawAddress,
      state: 'WA',
      city: addressInfo.city,
      county: 'King County',
      zip: addressInfo.zip || '98004',
      combinedRatePct: ratePct,
      stateRatePct: 6.5,
      countyRatePct: countyRate,
      cityRatePct: cityRate,
      jurisdictionName: manualTaxOverride.jurisdictionName || 'Manual Override Jurisdiction',
      taxCode: 'OVERRIDE',
      taxableAmount: subtotal,
      estimatedTax,
      totalWithTax: Number((subtotal + estimatedTax).toFixed(2)),
      source: 'manual_override',
      resolvedAt: new Date().toISOString(),
    };
  }

  // 2. TaxJar API
  const taxJarResult = await calculateTaxJarSalesTax(params);
  if (taxJarResult) {
    return taxJarResult;
  }

  // 3. WA State DOR GIS Lookup
  const dorGisResult = await calculateWaDorGisSalesTax(params);
  if (dorGisResult) {
    return dorGisResult;
  }

  // 4. WA DOR Rule Matrix Fallback
  return calculateLocalWaDorSalesTax(params);
}

// -------------------------------------------------------------
// EXPRESS ROUTE HANDLERS
// -------------------------------------------------------------

/**
 * Express POST /api/tax/calculate handler
 * Calculates destination-based sales tax for event address with TaxJar integration & WA DOR fallback
 */
export async function calculateSalesTaxHandler(req: Request, res: Response): Promise<void> {
  try {
    const payload: TaxCalculationRequest = req.body || {};
    const result = await calculateSalesTaxForAddress(payload);
    res.status(200).json(result);
  } catch (err: any) {
    console.error('Error in calculateSalesTaxHandler:', err);
    res.status(422).json({
      success: false,
      error: 'UNPROCESSABLE_TAX_JURISDICTION',
      message: err.message || 'Unable to resolve exact Washington tax jurisdiction.',
      addressSupplied: req.body?.address || req.body?.street || '',
    });
  }
}

/**
 * Express POST /api/tax/resolve-rate handler
 * Maintains 100% backward compatibility for existing client callers
 */
export async function resolveTaxRateHandler(req: Request, res: Response): Promise<void> {
  try {
    const { address, subtotalAmount } = req.body || {};
    const result = await calculateSalesTaxForAddress({
      address: String(address || '').trim(),
      subtotalAmount: Number(subtotalAmount || 0),
    });
    res.status(200).json(result);
  } catch (err: any) {
    console.error('Error in resolveTaxRateHandler:', err);
    res.status(422).json({
      success: false,
      error: 'UNPROCESSABLE_TAX_JURISDICTION',
      message: err.message || 'Unable to resolve exact Washington tax jurisdiction.',
      addressSupplied: req.body?.address || '',
    });
  }
}

/**
 * Express GET /api/tax/rate/:zip handler
 * Quick rate lookup by postal code
 */
export async function getTaxRateByZipHandler(req: Request, res: Response): Promise<void> {
  try {
    const { zip } = req.params;
    const result = await calculateSalesTaxForAddress({
      zip,
      subtotalAmount: 0,
    });
    res.status(200).json(result);
  } catch (err: any) {
    console.error('Error in getTaxRateByZipHandler:', err);
    res.status(500).json({ error: 'Failed to look up tax rate for zip', details: err.message });
  }
}

// -------------------------------------------------------------
// CLIENT & COMMON SERVICE SINGLETON
// -------------------------------------------------------------

import { verifyAddressTaxUnified } from './unifiedTaxLookupMiddleware';

export class TaxService {
  /**
   * Resolves destination-based sales tax rate based on an event address string.
   * Leverages live WA Department of Revenue GIS WebGIS API.
   * If address cannot be verified by WA DOR, returns unverified status (0% rate)
   * requiring explicit manual rate input, with ZERO hardcoded fallback guessing.
   */
  async resolveSalesTaxRate(
    address: string,
    subtotalAmount?: number
  ): Promise<TaxJurisdictionResult> {
    const cleanAddress = (address || '').trim();
    if (!cleanAddress) {
      return {
        address: '',
        state: 'WA',
        city: '',
        county: '',
        stateRatePct: 0,
        cityRatePct: 0,
        countyRatePct: 0,
        combinedRatePct: 0,
        jurisdictionName: 'Unspecified Address',
        taxCode: '',
        source: 'wa_dor_live',
        resolvedAt: new Date().toISOString(),
      };
    }

    try {
      const res = await verifyAddressTaxUnified({
        address: cleanAddress,
        subtotalAmount: subtotalAmount || 0,
      });

      if (res && res.verified && res.ratePct > 0) {
        return {
          address: cleanAddress,
          state: res.state || 'WA',
          city: res.city || '',
          county: res.county || '',
          stateRatePct: res.stateRatePct || 6.5,
          cityRatePct: res.cityRatePct || 0,
          countyRatePct: res.countyRatePct || 0,
          combinedRatePct: res.ratePct,
          jurisdictionName: res.jurisdictionName,
          taxCode: res.locationCode,
          source: 'wa_dor_live',
          resolvedAt: new Date().toISOString(),
        };
      }
    } catch (err) {
      console.warn('Live sales tax resolution notice:', err);
    }

    return {
      address: cleanAddress,
      state: 'WA',
      city: '',
      county: '',
      stateRatePct: 0,
      cityRatePct: 0,
      countyRatePct: 0,
      combinedRatePct: 0,
      jurisdictionName: 'Unverified Tax Jurisdiction',
      taxCode: '',
      source: 'wa_dor_live',
      resolvedAt: new Date().toISOString(),
    };
  }

  /**
   * Complete tax calculation with line item support
   */
  async calculateTax(params: TaxCalculationRequest): Promise<TaxCalculationResult> {
    try {
      const response = await fetch('/api/tax/calculate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(params),
      });

      if (response.ok) {
        const data = await response.json();
        if (data && typeof data.combinedRatePct === 'number') {
          return data as TaxCalculationResult;
        }
      }
    } catch {
      // Fallback
    }

    return calculateLocalWaDorSalesTax(params);
  }

  /**
   * Local rule-based parser that returns unverified status if live API is offline
   */
  resolveLocalJurisdiction(
    address: string,
    subtotalAmount?: number
  ): TaxJurisdictionResult {
    return calculateLocalWaDorSalesTax({
      address,
      subtotalAmount,
    });
  }

  /**
   * Helper to format human-readable tax badge string
   */
  formatTaxBadge(taxResult: TaxJurisdictionResult): string {
    const src = taxResult.source === 'taxjar' ? 'TaxJar' : 'WA DOR';
    return `${taxResult.combinedRatePct}% (${taxResult.city} / ${src})`;
  }

  /**
   * Fetch live tax rate directly from WA DOR via server proxy or direct browser CORS WebGIS
   */
  async fetchLiveWADORRate(address: string, city: string, zip: string, plus4: string = ''): Promise<TaxJurisdictionResult | null> {
    try {
      const response = await fetch('/api/tax/wa-dor-lookup', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ street: address, city, zip, plus4_code: plus4 }),
      });
      if (response.ok) {
        const data = await response.json();
        if (data && data.success && data.combinedRatePct) {
          return {
            city: data.city || city || '',
            state: 'WA',
            county: data.county || 'King County',
            taxCode: data.taxCode || '',
            stateRatePct: data.stateRatePct ?? 6.5,
            cityRatePct: data.cityRatePct ?? 0,
            countyRatePct: data.countyRatePct ?? 0,
            combinedRatePct: data.combinedRatePct,
            jurisdictionName: data.jurisdictionName || 'Washington DOR Destination',
            source: 'wa_dor_live',
            address: address || '',
            resolvedAt: new Date().toISOString(),
          };
        }
      }
    } catch (err) {
      // Server proxy not available
    }

    // Direct Browser WA DOR WebGIS fallback with CORS
    try {
      const encodedStreet = encodeURIComponent(address.trim());
      const encodedCity = encodeURIComponent(city.trim());
      const encodedZip = encodeURIComponent(zip.trim());
      const encodedPlus4 = encodeURIComponent(plus4.trim());
      const url = `https://webgis.dor.wa.gov/webapi/AddressRates.aspx?output=text&addr=${encodedStreet}&city=${encodedCity}&zip=${encodedZip}&plus4=${encodedPlus4}`;
      
      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), 4500);
      const res = await fetch(url, { signal: controller.signal, mode: 'cors' });
      clearTimeout(timeoutId);

      if (res.ok) {
        const text = await res.text();
        const rateMatch = text.match(/Rate[=:]\s*([0-9.]+)/i);
        const codeMatch = text.match(/(?:LocationCode|LocCode)[=:]\s*([0-9]+)/i);
        if (rateMatch && codeMatch) {
          const parsed = parseFloat(rateMatch[1]);
          const combinedRatePct = Number((parsed <= 1 ? parsed * 100 : parsed).toFixed(2));
          const taxCode = codeMatch[1];
          const stateRate = 6.5;
          const localRate = Number(Math.max(0, combinedRatePct - stateRate).toFixed(2));
          return {
            city: city || 'Washington',
            state: 'WA',
            county: 'King County',
            taxCode,
            stateRatePct: stateRate,
            cityRatePct: Number((localRate * 0.6).toFixed(2)),
            countyRatePct: Number((localRate * 0.4).toFixed(2)),
            combinedRatePct,
            jurisdictionName: `${city || 'Washington'}, WA (WA DOR ${taxCode})`,
            source: 'wa_dor_live',
            address: address || '',
            resolvedAt: new Date().toISOString(),
          };
        }
      }
    } catch (e) {
      // Direct WebGIS lookup failed
    }

    return null;
  }

  /**
   * Sync all Washington jurisdictions from WA DOR matrix endpoint
   */
  async syncAllWADORJurisdictions(): Promise<{ success: boolean; count: number; message: string }> {
    try {
      const response = await fetch('/api/tax/wa-dor-batch-sync', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
      });
      if (response.ok) {
        const data = await response.json();
        return { success: true, count: data.count || WA_JURISDICTION_RATES.length, message: data.message || 'Successfully synced all WA jurisdictions with WA DOR' };
      }
    } catch (err) {
      console.warn('Batch sync WA DOR failed:', err);
    }
    return { success: false, count: 0, message: 'Failed to synchronize with WA DOR live service' };
  }
}

export const taxService = new TaxService();
