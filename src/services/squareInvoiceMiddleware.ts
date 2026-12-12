import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import type { Request, Response, NextFunction } from 'express';
import { initializeApp, getApps, getApp } from 'firebase/app';
import { getFirestore, collection, doc, getDoc, getDocs, setDoc } from 'firebase/firestore/lite';
import { CateringInvoice, CateringInvoiceStatus, ERPSyncStatus } from '../types';

/**
 * Square Invoices API Configuration
 */
export interface SquareConfig {
  accessToken: string;
  environment: 'sandbox' | 'production';
  locationId: string;
  webhookSignatureKey?: string;
}

/**
 * Square Merchant / Food Truck Operating Location
 */
export interface SquareLocationItem {
  id: string;
  name: string;
  address?: string;
  isDefault?: boolean;
  status?: 'active' | 'inactive';
  createdAt?: string;
}

/**
 * Result returned after pushing an invoice to Square
 */
export interface SquareSyncResult {
  success: boolean;
  invoiceId: string;
  invoiceNumber: string;
  externalInvoiceId?: string;
  externalOrderId?: string;
  externalCustomerId?: string;
  paymentUrl?: string;
  version?: number;
  status: 'synced' | 'pending' | 'failed';
  paymentStatus?: string;
  contentHash: string;
  syncedAt: string;
  rawPayloadSummary: string;
  isSimulated: boolean;
  error?: string;
  payloadSnapshot?: any;
}

/**
 * Reconciliation report comparing platform state against Square financial records
 */
export interface SquareReconciliationResult {
  invoiceId: string;
  invoiceNumber: string;
  externalInvoiceId?: string;
  isConsistent: boolean;
  internalStatus: CateringInvoiceStatus;
  squareStatus?: string;
  internalTotal: number;
  squareTotal?: number;
  internalBalanceDue: number;
  squareBalanceDue?: number;
  discrepancies: string[];
  reconciledStatus?: CateringInvoiceStatus;
  actionsTaken: string[];
  reconciledAt: string;
}

// In-memory store for tracking and simulating Square invoices in development/sandbox
interface SimulatedSquareRecord {
  invoiceId: string;
  invoiceNumber: string;
  orderId: string;
  customerId: string;
  squareInvoiceId: string;
  publicUrl: string;
  version: number;
  status: 'DRAFT' | 'UNPAID' | 'PARTIALLY_PAID' | 'PAID' | 'CANCELED' | 'REFUNDED';
  totalMoney: number; // in cents
  depositMoney: number; // in cents
  balanceDueMoney: number; // in cents
  clientEmail: string;
  clientName?: string;
  truckName?: string;
  eventAddress?: string;
  eventDate?: string;
  headcount?: number;
  taxRatePct?: number;
  taxAmount?: number;
  taxJurisdictionName?: string;
  lineItems?: any[];
  contentHash: string;
  createdAt: string;
  updatedAt: string;
}

const simulatedSquareLedger = new Map<string, SimulatedSquareRecord>();

/**
 * Rewrites any simulated `https://squareup.com/pay-invoice/inv_...` URL
 * (where the ID starts with `inv_` rather than Square's live `inv:0-` prefix)
 * to our built-in Hosted Square Checkout Portal route `/api/square/pay-invoice/:id`
 * so clicking a simulated payment link never results in a 404 Page Not Found on squareup.com.
 */
export function normalizeSquarePaymentUrl(paymentUrl?: string, externalInvoiceId?: string): string {
  const rawUrl = String(paymentUrl || '').trim();
  const extId = String(externalInvoiceId || '').trim();
  if (extId.startsWith('inv_')) {
    return `/api/square/pay-invoice/${encodeURIComponent(extId)}`;
  }
  const simMatch = rawUrl.match(/\/pay-invoice\/(inv_[a-zA-Z0-9_\-]+)/);
  if (simMatch && simMatch[1]) {
    return `/api/square/pay-invoice/${encodeURIComponent(simMatch[1])}`;
  }
  return rawUrl;
}

/**
 * Computes deterministic content hash to ensure data consistency
 */
export function computeInvoiceContentHash(invoice: Partial<CateringInvoice> & Record<string, any>): string {
  const norm = {
    invoiceNumber: invoice.invoiceNumber || '',
    subtotal: Number(invoice.subtotalAmount || 0).toFixed(2),
    tax: Number(invoice.taxAmount || 0).toFixed(2),
    total: Number(invoice.totalAmount || 0).toFixed(2),
    deposit: Number(invoice.depositDueAmount || 0).toFixed(2),
    balance: Number(invoice.balanceDueAmount || 0).toFixed(2),
    itemsCount: (invoice.lineItems || []).length,
    clientName: String(invoice.clientName || invoice.contactName || invoice.customerName || '').trim().toLowerCase(),
    companyName: String(invoice.companyName || invoice.organizationName || '').trim().toLowerCase(),
    clientEmail: String(invoice.clientEmail || invoice.contactEmail || invoice.customerEmail || '').trim().toLowerCase(),
    clientPhone: String(invoice.clientPhone || invoice.contactPhone || invoice.customerPhone || '').trim(),
    eventAddress: String(invoice.eventAddress || invoice.eventLocation || '').trim().toLowerCase(),
    status: invoice.status || 'draft',
  };
  return crypto.createHash('sha256').update(JSON.stringify(norm)).digest('hex').substring(0, 16);
}

/**
 * Extracts and normalizes full customer contact, company, phone, and address details from an invoice payload
 */
export function extractNormalizedCustomerInfo(invoice: Partial<CateringInvoice> & Record<string, any>) {
  const rawNameCandidates = [
    invoice.clientName,
    invoice.contactName,
    invoice.customerName,
    invoice.organizerName,
    invoice.companyName,
    invoice.organizationName,
  ]
    .map(v => String(v || '').trim())
    .filter(Boolean);

  // Prefer any non-placeholder name if multiple candidates exist
  const nonSimName = rawNameCandidates.find(
    n => n.toLowerCase() !== 'pacific rim corporate tech summit' && n.toLowerCase() !== 'valued client'
  );
  const fullName = nonSimName || rawNameCandidates[0] || 'Catering Client';

  const rawCompany = String(
    invoice.companyName ||
      invoice.organizationName ||
      invoice.clientCompany ||
      invoice.eventName ||
      invoice.eventTitle ||
      ''
  ).trim();

  const email = String(
    invoice.clientEmail ||
      invoice.contactEmail ||
      invoice.customerEmail ||
      invoice.organizerEmail ||
      'catering-client@example.com'
  ).trim();

  const rawPhone = String(
    invoice.clientPhone ||
      invoice.contactPhone ||
      invoice.customerPhone ||
      invoice.organizerPhone ||
      ''
  ).trim();

  // Format phone to E.164 (+1XXXXXXXXXX), skipping fictitious 555-01XX numbers that Square Live API rejects
  const digitsOnly = rawPhone.replace(/\D/g, '');
  const isFictitious555 =
    (digitsOnly.length === 10 && digitsOnly.substring(3, 8) === '55501') ||
    (digitsOnly.length === 11 && digitsOnly.startsWith('1') && digitsOnly.substring(4, 9) === '55501');

  const e164Phone = !isFictitious555
    ? digitsOnly.length === 10
      ? `+1${digitsOnly}`
      : digitsOnly.length === 11 && digitsOnly.startsWith('1')
      ? `+${digitsOnly}`
      : undefined
    : undefined;

  // Split fullName into given_name and family_name
  const nameParts = fullName.split(/\s+/).filter(Boolean);
  const givenName = nameParts[0] || 'Catering';
  const familyName = nameParts.length > 1 ? nameParts.slice(1).join(' ') : 'Client';

  // Parse address components
  const rawAddress = String(
    invoice.eventAddress || invoice.eventLocation || invoice.address || ''
  ).trim();
  let addressLine1 = rawAddress;
  let locality = String(invoice.city || '').trim();
  let stateCode = String(invoice.state || 'WA').trim();
  let postalCode = String(invoice.zip || invoice.zipCode || '').trim();

  if (rawAddress.includes(',')) {
    const parts = rawAddress.split(',').map(p => p.trim()).filter(Boolean);
    addressLine1 = parts[0] || rawAddress;
    if (!locality && parts[1]) {
      locality = parts[1];
    }
    if (parts[2]) {
      const stateZipMatch = parts[2].match(/^([A-Za-z]{2})\s*(\d{5}(?:-\d{4})?)?$/);
      if (stateZipMatch) {
        stateCode = stateZipMatch[1].toUpperCase();
        if (stateZipMatch[2] && !postalCode) postalCode = stateZipMatch[2];
      }
    }
  }
  if (!postalCode) {
    const zipMatch = rawAddress.match(/\b(\d{5})\b/);
    if (zipMatch) postalCode = zipMatch[1];
  }

  return {
    displayName: fullName,
    givenName: givenName.slice(0, 100),
    familyName: familyName.slice(0, 100),
    companyName: (rawCompany || fullName).slice(0, 100),
    email,
    rawPhone,
    e164Phone,
    fullAddress: rawAddress,
    squareAddress: rawAddress
      ? {
          address_line_1: (addressLine1 || rawAddress).slice(0, 120),
          ...(locality ? { locality: locality.slice(0, 60) } : { locality: 'Bellevue' }),
          administrative_district_level_1: (stateCode || 'WA').slice(0, 2).toUpperCase(),
          ...(postalCode ? { postal_code: postalCode.slice(0, 12) } : {}),
          country: 'US',
        }
      : undefined,
    eventName: String(invoice.eventName || invoice.eventTitle || '').trim(),
  };
}

/**
 * Square Invoices Service & Middleware Engine
 */
export class SquareInvoiceMiddlewareService {
  private config: SquareConfig;
  private locations: SquareLocationItem[] = [
    {
      id: 'LOC_BELLEVUE_CENTRAL',
      name: 'Bellevue Central Marketplace',
      address: '500 108th Ave NE, Bellevue, WA 98004',
      isDefault: true,
      status: 'active',
      createdAt: '2026-01-01T00:00:00Z',
    },
    {
      id: 'LOC_DOWNTOWN_PARK',
      name: 'Bellevue Downtown Park Hub',
      address: '10201 NE 4th St, Bellevue, WA 98004',
      isDefault: false,
      status: 'active',
      createdAt: '2026-02-15T00:00:00Z',
    },
    {
      id: 'LOC_MICROSOFT_CAMPUS',
      name: 'Overlake / Microsoft Campus Hub',
      address: '156th Ave NE & NE 36th St, Redmond, WA 98052',
      isDefault: false,
      status: 'active',
      createdAt: '2026-03-01T00:00:00Z',
    },
  ];

  constructor(customConfig?: Partial<SquareConfig>) {
    this.config = {
      accessToken: process.env.SQUARE_ACCESS_TOKEN || customConfig?.accessToken || '',
      environment: (process.env.SQUARE_ENVIRONMENT as any) || customConfig?.environment || 'sandbox',
      locationId: process.env.SQUARE_LOCATION_ID || customConfig?.locationId || 'LOC_BELLEVUE_CENTRAL',
      webhookSignatureKey: process.env.SQUARE_WEBHOOK_SIGNATURE_KEY || customConfig?.webhookSignatureKey || '',
    };
  }

  getLocations(): SquareLocationItem[] {
    return [...this.locations];
  }

  addLocation(location: { id: string; name: string; address?: string; isDefault?: boolean }): SquareLocationItem {
    const trimmedId = (location.id || '').trim();
    if (!trimmedId) {
      throw new Error('Location ID is required.');
    }
    const existingIndex = this.locations.findIndex(l => l.id.toLowerCase() === trimmedId.toLowerCase());
    const newItem: SquareLocationItem = {
      id: trimmedId,
      name: (location.name || '').trim() || trimmedId,
      address: (location.address || '').trim(),
      isDefault: Boolean(location.isDefault),
      status: 'active',
      createdAt: new Date().toISOString(),
    };

    if (location.isDefault) {
      this.locations.forEach(l => { l.isDefault = false; });
      this.config.locationId = trimmedId;
    }

    if (existingIndex >= 0) {
      this.locations[existingIndex] = { ...this.locations[existingIndex], ...newItem };
      return this.locations[existingIndex];
    } else {
      this.locations.push(newItem);
      return newItem;
    }
  }

  /**
   * Pushes a platform or custom location to Square's Locations API (POST /v2/locations or PUT /v2/locations/:id)
   * when a live Square token is configured, or registers it in the Sandbox location ledger.
   */
  async pushLocationToSquare(locationInput: {
    id?: string;
    name: string;
    address?: string;
    city?: string;
    state?: string;
    zip?: string;
    description?: string;
    isDefault?: boolean;
  }): Promise<{
    success: boolean;
    isLive: boolean;
    location: SquareLocationItem;
    squareLocationId: string;
    message: string;
  }> {
    const cleanName = (locationInput.name || '').trim();
    if (!cleanName) {
      throw new Error('Location name is required to send a location to Square.');
    }

    const fullAddress = [
      (locationInput.address || '').trim(),
      (locationInput.city || '').trim(),
      (locationInput.state || '').trim(),
      (locationInput.zip || '').trim(),
    ]
      .filter(Boolean)
      .join(', ');

    if (this.isConfigured) {
      const headers = {
        Authorization: `Bearer ${this.config.accessToken}`,
        'Square-Version': '2024-10-17',
        'Content-Type': 'application/json',
      };

      // Parse street, city, state, zip for Square's Address object
      let addressLine1 = (locationInput.address || '').trim();
      let locality = (locationInput.city || '').trim();
      let stateCode = (locationInput.state || 'WA').trim();
      let postalCode = (locationInput.zip || '').trim();

      if (!locality && addressLine1.includes(',')) {
        const parts = addressLine1.split(',').map(p => p.trim());
        addressLine1 = parts[0] || addressLine1;
        locality = parts[1] || 'Bellevue';
        if (parts[2]) {
          const stateZip = parts[2].split(/\s+/);
          if (stateZip[0]) stateCode = stateZip[0];
          if (stateZip[1]) postalCode = stateZip[1];
        }
      }

      // First check if a location with this ID or exact name already exists on Square
      try {
        await this.discoverLiveLocations();
      } catch (e) {
        // Ignore non-fatal discovery error before push
      }

      const existingLive = this.locations.find(
        l =>
          (locationInput.id && l.id === locationInput.id) ||
          l.name.toLowerCase() === cleanName.toLowerCase()
      );

      const squareLocationPayload: Record<string, any> = {
        name: cleanName.slice(0, 255),
        description: (locationInput.description || `Food Truck Operating Location — ${cleanName}`).slice(0, 1024),
        address: {
          address_line_1: addressLine1 || '500 108th Ave NE',
          locality: locality || 'Bellevue',
          administrative_district_level_1: stateCode.slice(0, 2).toUpperCase() || 'WA',
          ...(postalCode ? { postal_code: postalCode } : {}),
          country: 'US',
        },
      };

      try {
        let resp: globalThis.Response;
        if (existingLive && !existingLive.id.startsWith('LOC_')) {
          // Update existing Square location via PUT /v2/locations/{location_id}
          resp = await fetch(`${this.baseUrl}/locations/${encodeURIComponent(existingLive.id)}`, {
            method: 'PUT',
            headers,
            body: JSON.stringify({ location: squareLocationPayload }),
          });
        } else {
          // Create new Square location via POST /v2/locations
          resp = await fetch(`${this.baseUrl}/locations`, {
            method: 'POST',
            headers,
            body: JSON.stringify({ location: squareLocationPayload }),
          });
        }

        const data = await resp.json().catch(() => ({}));
        if (resp.ok && data.location?.id) {
          const loc = data.location;
          const addrParts = [
            loc.address?.address_line_1,
            loc.address?.locality,
            loc.address?.administrative_district_level_1,
            loc.address?.postal_code,
          ].filter(Boolean);

          const savedItem = this.addLocation({
            id: loc.id,
            name: loc.name || cleanName,
            address: addrParts.join(', ') || fullAddress || 'Seattle / Bellevue Metro',
            isDefault: locationInput.isDefault,
          });

          return {
            success: true,
            isLive: true,
            location: savedItem,
            squareLocationId: loc.id,
            message: `Location "${savedItem.name}" sent to live Square (${this.config.environment.toUpperCase()}) with Square ID ${loc.id}.`,
          };
        } else {
          const errDetail = data.errors?.[0]?.detail || data.errors?.[0]?.code || `HTTP ${resp.status}`;
          throw new Error(`Square Locations API rejected request: ${errDetail}`);
        }
      } catch (liveErr: any) {
        throw new Error(liveErr.message || 'Failed to push location to live Square API.');
      }
    }

    // Fallback / Sandbox simulation mode
    const generatedId =
      locationInput.id && locationInput.id.trim()
        ? locationInput.id.trim().toUpperCase().replace(/\s+/g, '_')
        : `LOC_SQ_${cleanName.toUpperCase().replace(/[^A-Z0-9]+/g, '_').slice(0, 18)}`;

    const savedItem = this.addLocation({
      id: generatedId,
      name: cleanName,
      address: fullAddress || 'Seattle / Bellevue Food Truck Zone',
      isDefault: locationInput.isDefault,
    });

    return {
      success: true,
      isLive: false,
      location: savedItem,
      squareLocationId: savedItem.id,
      message: `Location "${savedItem.name}" added to Square Sandbox (${savedItem.id}). Connect a live Square token to push directly to your Square Merchant Dashboard.`,
    };
  }

  deleteLocation(id: string): boolean {
    const prevCount = this.locations.length;
    this.locations = this.locations.filter(l => l.id !== id);
    if (this.config.locationId === id && this.locations.length > 0) {
      this.locations[0].isDefault = true;
      this.config.locationId = this.locations[0].id;
    }
    return this.locations.length < prevCount;
  }

  setDefaultLocation(id: string): SquareLocationItem | null {
    const target = this.locations.find(l => l.id === id);
    if (!target) return null;
    this.locations.forEach(l => { l.isDefault = l.id === id; });
    this.config.locationId = id;
    return target;
  }

  getConfig(): SquareConfig & { isConfigured: boolean; maskedToken: string; activeLocation?: SquareLocationItem } {
    const token = this.config.accessToken || '';
    const maskedToken = token.length > 8
      ? `${token.substring(0, 4)}••••${token.substring(token.length - 4)}`
      : (token ? '••••••••' : '');
    const activeLocation = this.locations.find(l => l.id === this.config.locationId) || this.locations[0];

    return {
      ...this.config,
      isConfigured: this.isConfigured,
      maskedToken,
      activeLocation,
    };
  }

  updateConfig(updates: Partial<SquareConfig> & { locations?: SquareLocationItem[]; clearToken?: boolean }): SquareConfig & { isConfigured: boolean; maskedToken: string } {
    if (updates.clearToken) {
      this.config.accessToken = '';
    } else if (updates.accessToken !== undefined && updates.accessToken.trim()) {
      this.config.accessToken = updates.accessToken.trim();
    }
    if (updates.environment !== undefined) {
      this.config.environment = updates.environment;
    }
    if (Array.isArray(updates.locations) && updates.locations.length > 0) {
      this.locations = updates.locations.map(l => ({
        id: l.id,
        name: l.name || l.id,
        address: l.address || '',
        isDefault: Boolean(l.isDefault),
        status: l.status || 'active',
        createdAt: l.createdAt || new Date().toISOString(),
      }));
    }
    if (updates.locationId !== undefined && updates.locationId.trim()) {
      const locId = updates.locationId.trim();
      this.config.locationId = locId;
      const matched = this.locations.find(l => l.id === locId);
      if (matched) {
        this.locations.forEach(l => { l.isDefault = l.id === locId; });
      } else {
        this.addLocation({ id: locId, name: `Location ${locId}`, isDefault: true });
      }
    }
    if (updates.webhookSignatureKey !== undefined) {
      this.config.webhookSignatureKey = updates.webhookSignatureKey.trim();
    }
    return this.getConfig();
  }

  /**
   * Queries Square's /v2/locations endpoint to validate credentials, auto-detect environment
   * if sandbox/production was mismatched, and sync the merchant's real Square locations.
   */
  async discoverLiveLocations(): Promise<{
    success: boolean;
    isLive: boolean;
    locations: SquareLocationItem[];
    activeLocationId: string;
    activeLocationName: string;
    environment: 'sandbox' | 'production';
    errorMessage?: string;
  }> {
    if (!this.isConfigured) {
      const activeLoc = this.locations.find(l => l.id === this.config.locationId) || this.locations[0];
      return {
        success: true,
        isLive: false,
        locations: this.getLocations(),
        activeLocationId: activeLoc?.id || this.config.locationId,
        activeLocationName: activeLoc?.name || 'Sandbox Location',
        environment: this.config.environment,
      };
    }

    const tryEnv = async (env: 'sandbox' | 'production') => {
      const base = env === 'production'
        ? 'https://connect.squareup.com/v2'
        : 'https://connect.squareupsandbox.com/v2';
      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), 8000);
      try {
        const resp = await fetch(`${base}/locations`, {
          method: 'GET',
          headers: {
            Authorization: `Bearer ${this.config.accessToken}`,
            'Square-Version': '2024-10-17',
            'Content-Type': 'application/json',
          },
          signal: controller.signal,
        });
        clearTimeout(timeoutId);
        const body = await resp.json().catch(() => ({}));
        return { ok: resp.ok, status: resp.status, body, env };
      } catch (err: any) {
        clearTimeout(timeoutId);
        return { ok: false, status: 0, body: { error: err.message }, env };
      }
    };

    let attempt = await tryEnv(this.config.environment);
    if (!attempt.ok && (attempt.status === 401 || attempt.status === 403)) {
      const altEnv: 'sandbox' | 'production' = this.config.environment === 'sandbox' ? 'production' : 'sandbox';
      const altAttempt = await tryEnv(altEnv);
      if (altAttempt.ok) {
        this.config.environment = altEnv;
        attempt = altAttempt;
      }
    }

    if (attempt.ok && Array.isArray(attempt.body?.locations) && attempt.body.locations.length > 0) {
      const sqLocations: SquareLocationItem[] = attempt.body.locations.map((loc: any, idx: number) => {
        const addrParts = [
          loc.address?.address_line_1,
          loc.address?.locality,
          loc.address?.administrative_district_level_1,
          loc.address?.postal_code,
        ].filter(Boolean);
        return {
          id: loc.id,
          name: loc.name || loc.business_name || `Square Location ${idx + 1}`,
          address: addrParts.join(', ') || 'Square Merchant Location',
          isDefault: false,
          status: loc.status === 'INACTIVE' ? 'inactive' : 'active',
          createdAt: loc.created_at || new Date().toISOString(),
        };
      });

      const currentMatchesLive = sqLocations.find(l => l.id === this.config.locationId);
      const chosenPrimary = currentMatchesLive || sqLocations.find(l => l.status === 'active') || sqLocations[0];
      sqLocations.forEach(l => {
        l.isDefault = l.id === chosenPrimary.id;
      });

      this.locations = sqLocations;
      this.config.locationId = chosenPrimary.id;

      return {
        success: true,
        isLive: true,
        locations: this.getLocations(),
        activeLocationId: chosenPrimary.id,
        activeLocationName: chosenPrimary.name,
        environment: this.config.environment,
      };
    }

    const errDetail =
      attempt.body?.errors?.[0]?.detail ||
      attempt.body?.error ||
      `Square API returned HTTP ${attempt.status}`;

    return {
      success: false,
      isLive: false,
      locations: this.getLocations(),
      activeLocationId: this.config.locationId,
      activeLocationName: '',
      environment: this.config.environment,
      errorMessage: errDetail,
    };
  }

  async testConnection(): Promise<{
    success: boolean;
    message: string;
    isLive: boolean;
    locationId: string;
    locationName?: string;
    environment?: 'sandbox' | 'production';
    locations?: SquareLocationItem[];
    details?: any;
  }> {
    if (!this.isConfigured) {
      const activeLoc = this.locations.find(l => l.id === this.config.locationId) || this.locations[0];
      return {
        success: true,
        message: 'Running in built-in Square Sandbox/Simulation mode. Simulated Orders & Invoices pipeline is active and ready to transfer invoices. Enter a live Square Personal Access Token above to push directly to your Square Merchant Dashboard.',
        isLive: false,
        locationId: activeLoc?.id || this.config.locationId,
        locationName: activeLoc?.name || 'Primary Sandbox Location',
        environment: this.config.environment,
        locations: this.getLocations(),
        details: {
          mode: 'simulated_sandbox',
          activeLocation: this.config.locationId,
          ledgerCount: simulatedSquareLedger.size,
        },
      };
    }

    const discovery = await this.discoverLiveLocations();
    if (discovery.success && discovery.isLive) {
      return {
        success: true,
        message: `Connected to Square (${discovery.environment.toUpperCase()})! Verified ${discovery.locations.length} Square location(s). Active billing location: "${discovery.activeLocationName}" (${discovery.activeLocationId}).`,
        isLive: true,
        locationId: discovery.activeLocationId,
        locationName: discovery.activeLocationName,
        environment: discovery.environment,
        locations: discovery.locations,
      };
    }

    return {
      success: false,
      message: `Square API authentication failed: ${discovery.errorMessage || 'Invalid Access Token'}. Please verify your Access Token in the Square Developer Console.`,
      isLive: false,
      locationId: this.config.locationId,
      environment: this.config.environment,
      locations: this.getLocations(),
    };
  }

  private get baseUrl(): string {
    return this.config.environment === 'production'
      ? 'https://connect.squareup.com/v2'
      : 'https://connect.squareupsandbox.com/v2';
  }

  private get isConfigured(): boolean {
    return Boolean(this.config.accessToken && this.config.accessToken.trim().length > 5);
  }

  /**
   * Pushes a CateringInvoice record to the Square Invoices API.
   * Handles customer resolution, order creation, invoice generation,
   * idempotency gating, and automatic publishing.
   */
  async pushInvoiceToSquare(
    rawInvoice: CateringInvoice,
    options: { autoPublish?: boolean; forceResync?: boolean } = { autoPublish: true }
  ): Promise<SquareSyncResult> {
    const timestamp = new Date().toISOString();
    const safeId = String(rawInvoice.id || rawInvoice.invoiceNumber || `inv_${Date.now()}`);
    const safeInvoiceNumber = String(rawInvoice.invoiceNumber || safeId);
    const invoice: CateringInvoice = {
      ...rawInvoice,
      id: safeId,
      invoiceNumber: safeInvoiceNumber,
    };
    const contentHash = computeInvoiceContentHash(invoice);

    // Idempotency check: if already synced with the same content hash and not forced, return existing sync
    if (
      !options.forceResync &&
      invoice.erpSync?.square?.status === 'synced' &&
      invoice.erpSync?.square?.contentHash === contentHash &&
      invoice.erpSync?.square?.externalInvoiceId
    ) {
      const normalizedUrl = normalizeSquarePaymentUrl(
        invoice.erpSync.square.paymentUrl,
        invoice.erpSync.square.externalInvoiceId
      );
      return {
        success: true,
        invoiceId: invoice.id,
        invoiceNumber: invoice.invoiceNumber,
        externalInvoiceId: invoice.erpSync.square.externalInvoiceId,
        externalOrderId: invoice.erpSync.square.externalOrderId,
        externalCustomerId: invoice.erpSync.square.externalCustomerId,
        paymentUrl: normalizedUrl,
        version: invoice.erpSync.square.version || 1,
        status: 'synced',
        paymentStatus: invoice.erpSync.square.paymentStatus || 'UNPAID',
        contentHash,
        syncedAt: invoice.erpSync.square.syncedAt || timestamp,
        rawPayloadSummary: 'Square Invoices API record is already synchronized with identical content hash.',
        isSimulated: invoice.erpSync.square.externalInvoiceId.startsWith('inv_'),
      };
    }

    // If live Square credentials are provided, call live Square Invoices API
    if (this.isConfigured) {
      try {
        return await this.executeLiveSquareSync(invoice, contentHash, timestamp, options.autoPublish !== false);
      } catch (liveError: any) {
        console.warn('Live Square Invoices API warning, falling back to simulated sandbox ledger:', liveError.message);
        const simRes = this.executeSimulatedSquareSync(invoice, contentHash, timestamp);
        return {
          ...simRes,
          rawPayloadSummary: `${simRes.rawPayloadSummary} (Note: Live Square API returned: ${liveError.message})`,
        };
      }
    }

    // Resilient simulated sandbox execution
    return this.executeSimulatedSquareSync(invoice, contentHash, timestamp);
  }

  /**
   * Live Square Invoices API execution pipeline
   */
  private async executeLiveSquareSync(
    invoice: CateringInvoice,
    contentHash: string,
    timestamp: string,
    autoPublish: boolean
  ): Promise<SquareSyncResult> {
    // Ensure we have a valid live Square Location ID before creating Orders/Invoices
    const requestedLocationId = String((invoice as any).squareLocationId || '').trim();
    if (requestedLocationId && !requestedLocationId.startsWith('LOC_')) {
      this.config.locationId = requestedLocationId;
    } else if (!this.config.locationId || this.config.locationId.startsWith('LOC_')) {
      await this.discoverLiveLocations();
    }

    const headers = {
      'Square-Version': '2024-10-17',
      Authorization: `Bearer ${this.config.accessToken}`,
      'Content-Type': 'application/json',
    };

    const uniqueSuffix = Date.now().toString(36).slice(-5);
    const custInfo = extractNormalizedCustomerInfo(invoice as any);

    // 1. Resolve, Update, or Create Square Customer with full customer contact details
    let customerId: string | undefined;
    let existingCustomerData: any = null;

    if (custInfo.email) {
      try {
        const searchRes = await fetch(`${this.baseUrl}/customers/search`, {
          method: 'POST',
          headers,
          body: JSON.stringify({
            query: {
              filter: {
                email_address: { exact: custInfo.email },
              },
            },
          }),
        });
        if (searchRes.ok) {
          const searchJson = await searchRes.json();
          if (searchJson.customers && searchJson.customers.length > 0) {
            const exactNameMatch = searchJson.customers.find((c: any) => {
              const sqFull = `${c.given_name || ''} ${c.family_name || ''}`.trim().toLowerCase();
              return sqFull === custInfo.displayName.toLowerCase();
            });
            existingCustomerData = exactNameMatch || searchJson.customers[0];
            customerId = existingCustomerData?.id;
          }
        }
      } catch (err) {
        console.warn('Square customer search error:', err);
      }
    }

    const buildCustomerBody = (includePhone: boolean, includeIdempotency: boolean) => {
      const body: Record<string, any> = {
        ...(includeIdempotency ? { idempotency_key: `cust_${invoice.id}_${uniqueSuffix}`.slice(0, 45) } : {}),
        given_name: custInfo.givenName,
        family_name: custInfo.familyName,
        company_name: custInfo.companyName,
        nickname: custInfo.displayName.slice(0, 100),
        email_address: custInfo.email,
        reference_id: String(invoice.id || invoice.invoiceNumber).slice(0, 40),
        note: [
          `Client: ${custInfo.displayName}`,
          custInfo.companyName && custInfo.companyName !== custInfo.displayName ? `Org: ${custInfo.companyName}` : '',
          custInfo.rawPhone ? `Phone: ${custInfo.rawPhone}` : '',
          custInfo.fullAddress ? `Event Address: ${custInfo.fullAddress}` : '',
          `Invoice #${invoice.invoiceNumber}`,
        ]
          .filter(Boolean)
          .join(' | ')
          .slice(0, 500),
      };
      if (includePhone && custInfo.e164Phone) {
        body.phone_number = custInfo.e164Phone;
      }
      if (custInfo.squareAddress) {
        body.address = custInfo.squareAddress;
      }
      return body;
    };

    if (customerId) {
      try {
        let updateRes = await fetch(`${this.baseUrl}/customers/${encodeURIComponent(customerId)}`, {
          method: 'PUT',
          headers,
          body: JSON.stringify(buildCustomerBody(true, false)),
        });
        if (!updateRes.ok && custInfo.e164Phone) {
          updateRes = await fetch(`${this.baseUrl}/customers/${encodeURIComponent(customerId)}`, {
            method: 'PUT',
            headers,
            body: JSON.stringify(buildCustomerBody(false, false)),
          });
        }
        if (!updateRes.ok) {
          customerId = undefined;
        }
      } catch (updateErr) {
        console.warn('Square customer update warning, will create fresh customer record:', updateErr);
        customerId = undefined;
      }
    }

    if (!customerId) {
      let createCustRes = await fetch(`${this.baseUrl}/customers`, {
        method: 'POST',
        headers,
        body: JSON.stringify(buildCustomerBody(true, true)),
      });

      if (!createCustRes.ok && custInfo.e164Phone) {
        createCustRes = await fetch(`${this.baseUrl}/customers`, {
          method: 'POST',
          headers,
          body: JSON.stringify(buildCustomerBody(false, true)),
        });
      }

      if (!createCustRes.ok) {
        const custErr = await createCustRes.text();
        throw new Error(`Square Customer creation failed: ${custErr}`);
      }
      const custData = await createCustRes.json();
      customerId = custData.customer?.id;
    }

    // 2. Create Order in Square Orders API (handling both positive line items and negative discount adjusters)
    const rawItems = Array.isArray(invoice.lineItems) ? invoice.lineItems : [];
    const orderLineItems: any[] = [];
    const orderDiscounts: any[] = [];
    let computedLinesCents = 0;
    let computedDiscountsCents = 0;

    for (const item of rawItems as any[]) {
      const isFlatOrSingle = item.category === 'service' || item.unitLabel === 'flat fee' || item.quantity === 1;
      const qty = Math.max(1, Number(item.quantity !== undefined ? item.quantity : (isFlatOrSingle ? 1 : (invoice.headcount || 1))));
      const unitDollars = Number(
        item.unitPrice !== undefined
          ? item.unitPrice
          : item.price !== undefined
          ? item.price
          : item.amount !== undefined
          ? item.amount
          : item.totalPrice !== undefined
          ? Number(item.totalPrice) / qty
          : 0
      );

      if (unitDollars < 0 || Number(item.totalPrice || 0) < 0) {
        const discountDollars = Math.abs(Number(item.totalPrice !== undefined ? item.totalPrice : unitDollars * qty));
        const discountCents = Math.round(discountDollars * 100);
        if (discountCents > 0) {
          computedDiscountsCents += discountCents;
          orderDiscounts.push({
            name: String(item.title || item.description || 'Catering Discount').slice(0, 250),
            type: 'FIXED_AMOUNT',
            amount_money: {
              amount: discountCents,
              currency: 'USD',
            },
            scope: 'ORDER',
          });
        }
        continue;
      }

      const unitCents = Math.max(0, Math.round(unitDollars * 100));
      computedLinesCents += unitCents * qty;
      orderLineItems.push({
        name: String(item.title || item.description || 'Catering Service Line Item').slice(0, 250),
        quantity: String(qty),
        ...(item.description && item.description !== item.title
          ? { note: String(item.description).slice(0, 500) }
          : {}),
        base_price_money: {
          amount: unitCents,
          currency: 'USD',
        },
      });
    }

    const impliedPreTaxCents =
      Number(invoice.totalAmount || 0) > 0 && Number(invoice.taxAmount || 0) >= 0
        ? Math.round((Number(invoice.totalAmount) - Number(invoice.taxAmount || 0)) * 100)
        : 0;
    const targetSubtotalCents = Math.max(
      Math.round(Number(invoice.subtotalAmount || invoice.totalAmount || 0) * 100),
      impliedPreTaxCents
    );

    const netComputedCents = computedLinesCents - computedDiscountsCents;
    if (orderLineItems.length === 0 || computedLinesCents === 0) {
      const fallbackAmount = targetSubtotalCents > 0 ? targetSubtotalCents : Math.round(Number(invoice.totalAmount || 100) * 100);
      orderLineItems.length = 0;
      orderLineItems.push({
        name: `${invoice.truckName || 'Food Truck'} Catering Package — ${custInfo.displayName} (${invoice.invoiceNumber})`.slice(0, 250),
        quantity: '1',
        base_price_money: {
          amount: fallbackAmount,
          currency: 'USD',
        },
      });
    } else if (targetSubtotalCents > netComputedCents) {
      orderLineItems.push({
        name: 'Catering Package Service & Event Fee Adjustment',
        quantity: '1',
        base_price_money: {
          amount: targetSubtotalCents - netComputedCents,
          currency: 'USD',
        },
      });
    }

    const taxes: any[] = [];
    const taxRateNum = Number(invoice.taxRatePct || 0);
    if (taxRateNum > 0 && Number(invoice.taxAmount || 0) > 0) {
      taxes.push({
        name: String(invoice.taxJurisdictionName || 'WA Destination Sales Tax').slice(0, 100),
        percentage: String(taxRateNum),
        type: 'ADDITIVE',
        scope: 'ORDER',
      });
    }

    const buildOrderPayload = (locId: string, suffixKey: string) => ({
      idempotency_key: `ord_${invoice.id}_${suffixKey}`.slice(0, 45),
      order: {
        location_id: locId,
        reference_id: String(invoice.invoiceNumber).slice(0, 40),
        customer_id: customerId,
        line_items: orderLineItems,
        ...(orderDiscounts.length > 0 ? { discounts: orderDiscounts } : {}),
        ...(taxes.length > 0 ? { taxes } : {}),
        metadata: {
          platformInvoiceId: String(invoice.id).slice(0, 40),
          clientName: custInfo.displayName.slice(0, 40),
          clientEmail: custInfo.email.slice(0, 40),
          truckId: String(invoice.truckId || 'truck').slice(0, 40),
          contentHash,
        },
      },
    });

    let orderRes = await fetch(`${this.baseUrl}/orders`, {
      method: 'POST',
      headers,
      body: JSON.stringify(buildOrderPayload(this.config.locationId, uniqueSuffix)),
    });

    if (!orderRes.ok) {
      // Discover live locations in case location_id belonged to a different Square environment/account
      const discovery = await this.discoverLiveLocations();
      if (discovery.isLive && discovery.activeLocationId) {
        orderRes = await fetch(`${this.baseUrl}/orders`, {
          method: 'POST',
          headers,
          body: JSON.stringify(buildOrderPayload(discovery.activeLocationId, `${uniqueSuffix}r`)),
        });
      }
    }

    if (!orderRes.ok) {
      const orderErr = await orderRes.text();
      throw new Error(`Square Order creation failed: ${orderErr}`);
    }
    const orderData = await orderRes.json();
    const orderId = orderData.order?.id;
    const orderTotalMoneyCents = Number(orderData.order?.total_money?.amount || Math.round(Number(invoice.totalAmount || 0) * 100));

    // 3. Create Square Invoice
    // Square API rule: due_date cannot be in the past, AND when both DEPOSIT and BALANCE
    // payment_requests exist, the BALANCE due_date MUST be strictly AFTER (>) the DEPOSIT due_date.
    const todayStr = new Date().toISOString().split('T')[0];
    const futureSevenDays = new Date(Date.now() + 7 * 86400000).toISOString().split('T')[0];
    const normalizeDueDate = (rawDate?: string, fallbackDate: string = futureSevenDays): string => {
      if (!rawDate) return fallbackDate;
      const clean = rawDate.split('T')[0];
      return clean >= todayStr ? clean : fallbackDate;
    };

    const depositDueStr = normalizeDueDate(invoice.depositDueDate, todayStr);
    let balanceDueStr = normalizeDueDate(invoice.balanceDueDate || invoice.eventDate, futureSevenDays);
    const depMs = new Date(`${depositDueStr}T12:00:00Z`).getTime();
    const balMs = new Date(`${balanceDueStr}T12:00:00Z`).getTime();
    if (isNaN(balMs) || balMs <= depMs) {
      balanceDueStr = new Date(depMs + 7 * 86400000).toISOString().split('T')[0];
    }

    const paymentRequests: any[] = [];
    const depositAmountCents = Math.round(Number(invoice.depositDueAmount || 0) * 100);

    if (depositAmountCents > 0 && depositAmountCents < orderTotalMoneyCents) {
      paymentRequests.push({
        request_type: 'DEPOSIT',
        due_date: depositDueStr,
        fixed_amount_requested_money: {
          amount: depositAmountCents,
          currency: 'USD',
        },
        tipping_enabled: false,
      });
      paymentRequests.push({
        request_type: 'BALANCE',
        due_date: balanceDueStr,
        tipping_enabled: true,
      });
    } else {
      paymentRequests.push({
        request_type: 'BALANCE',
        due_date: balanceDueStr,
        tipping_enabled: true,
      });
    }

    const safeInvNum = String(invoice.invoiceNumber || `INV-${Date.now()}`).replace(/[^a-zA-Z0-9\-]/g, '-');

    const invoiceDescriptionParts = [
      `Client: ${custInfo.displayName}`,
      custInfo.companyName && custInfo.companyName !== custInfo.displayName ? `Organization: ${custInfo.companyName}` : '',
      `Email: ${custInfo.email}`,
      custInfo.rawPhone ? `Phone: ${custInfo.rawPhone}` : '',
      custInfo.eventName ? `Event: ${custInfo.eventName}` : '',
      `Service Date: ${invoice.eventDate || todayStr}${invoice.eventTime ? ` (${invoice.eventTime})` : ''}`,
      custInfo.fullAddress ? `Location: ${custInfo.fullAddress}` : '',
      invoice.headcount ? `Headcount: ${invoice.headcount} Guests` : '',
    ].filter(Boolean);

    const buildInvoicePayload = (includeCustomFields: boolean, deliveryMethod: 'EMAIL' | 'SHARE_MANUALLY') => ({
      idempotency_key: `inv_${invoice.id}_${uniqueSuffix}_${includeCustomFields ? '1' : '0'}_${deliveryMethod === 'EMAIL' ? 'e' : 's'}`.slice(0, 45),
      invoice: {
        order_id: orderId,
        location_id: this.config.locationId,
        primary_recipient: {
          customer_id: customerId,
        },
        payment_requests: paymentRequests,
        delivery_method: deliveryMethod,
        invoice_number: `${safeInvNum}-${uniqueSuffix}`.slice(0, 191),
        title: `${invoice.truckName || 'Bellevue Food Trucks'} — Catering Invoice for ${custInfo.displayName}`.slice(0, 250),
        description: invoiceDescriptionParts.join(' | ').slice(0, 400),
        accepted_payment_methods: {
          card: true,
          square_gift_card: false,
          bank_account: false,
          buy_now_pay_later: false,
        },
        ...(includeCustomFields
          ? {
              custom_fields: [
                {
                  label: 'Client Contact',
                  value: `${custInfo.displayName}${custInfo.rawPhone ? ` (${custInfo.rawPhone})` : ''}`.slice(0, 40),
                  placement: 'ABOVE_LINE_ITEMS',
                },
                {
                  label: 'Event Location',
                  value: String(custInfo.fullAddress || 'Seattle / Bellevue, WA').slice(0, 40),
                  placement: 'ABOVE_LINE_ITEMS',
                },
              ],
            }
          : {}),
      },
    });

    let invoicePayload = buildInvoicePayload(true, 'EMAIL');
    let invoiceRes = await fetch(`${this.baseUrl}/invoices`, {
      method: 'POST',
      headers,
      body: JSON.stringify(invoicePayload),
    });

    if (!invoiceRes.ok) {
      invoicePayload = buildInvoicePayload(false, 'EMAIL');
      invoiceRes = await fetch(`${this.baseUrl}/invoices`, {
        method: 'POST',
        headers,
        body: JSON.stringify(invoicePayload),
      });
    }

    if (!invoiceRes.ok) {
      invoicePayload = buildInvoicePayload(false, 'SHARE_MANUALLY');
      invoiceRes = await fetch(`${this.baseUrl}/invoices`, {
        method: 'POST',
        headers,
        body: JSON.stringify(invoicePayload),
      });
    }

    if (!invoiceRes.ok) {
      const invErr = await invoiceRes.text();
      throw new Error(`Square Invoice creation failed: ${invErr}`);
    }

    const invData = await invoiceRes.json();
    let externalInvoice = invData.invoice;
    let paymentUrl = externalInvoice?.public_url;
    let version = externalInvoice?.version || 0;

    // 4. Publish Invoice if requested to activate Square's hosted payment link (public_url)
    if (autoPublish && externalInvoice?.id && externalInvoice?.status === 'DRAFT') {
      try {
        let publishRes = await fetch(`${this.baseUrl}/invoices/${externalInvoice.id}/publish`, {
          method: 'POST',
          headers,
          body: JSON.stringify({
            version,
            idempotency_key: `pub_${invoice.id}_${uniqueSuffix}`.slice(0, 45),
          }),
        });

        if (!publishRes.ok) {
          // If EMAIL delivery failed during publish, switch delivery_method to SHARE_MANUALLY and retry publish
          const updateDraftRes = await fetch(`${this.baseUrl}/invoices/${externalInvoice.id}`, {
            method: 'PUT',
            headers,
            body: JSON.stringify({
              idempotency_key: `upd_${invoice.id}_${uniqueSuffix}`.slice(0, 45),
              invoice: {
                version,
                delivery_method: 'SHARE_MANUALLY',
              },
            }),
          });
          if (updateDraftRes.ok) {
            const updData = await updateDraftRes.json();
            version = updData.invoice?.version ?? version;
          }
          publishRes = await fetch(`${this.baseUrl}/invoices/${externalInvoice.id}/publish`, {
            method: 'POST',
            headers,
            body: JSON.stringify({
              version,
              idempotency_key: `pub2_${invoice.id}_${uniqueSuffix}`.slice(0, 45),
            }),
          });
        }

        if (publishRes.ok) {
          const publishedData = await publishRes.json();
          externalInvoice = publishedData.invoice || externalInvoice;
          paymentUrl = externalInvoice.public_url || paymentUrl;
          version = externalInvoice.version || version;
        }

        // If public_url was not immediately returned in publish response, fetch the published invoice once
        if (!paymentUrl && externalInvoice?.id) {
          const getInvRes = await fetch(`${this.baseUrl}/invoices/${externalInvoice.id}`, {
            method: 'GET',
            headers,
          });
          if (getInvRes.ok) {
            const getInvData = await getInvRes.json();
            paymentUrl = getInvData.invoice?.public_url || paymentUrl;
          }
        }
      } catch (pubErr) {
        console.warn('Square invoice publish warning:', pubErr);
      }
    }

    const resolvedPayUrl =
      paymentUrl ||
      (this.config.environment === 'sandbox'
        ? `https://squareupsandbox.com/pay-invoice/${externalInvoice.id}`
        : `https://squareup.com/pay-invoice/${externalInvoice.id}`);

    return {
      success: true,
      invoiceId: invoice.id,
      invoiceNumber: invoice.invoiceNumber,
      externalInvoiceId: externalInvoice.id,
      externalOrderId: orderId,
      externalCustomerId: customerId,
      paymentUrl: resolvedPayUrl,
      version,
      status: 'synced',
      paymentStatus: externalInvoice.status || 'UNPAID',
      contentHash,
      syncedAt: timestamp,
      rawPayloadSummary: `Square Invoice ${externalInvoice.id} created & published for ${custInfo.displayName} (${custInfo.email}${custInfo.rawPhone ? `, ${custInfo.rawPhone}` : ''}) — $${Number(invoice.totalAmount || 0).toFixed(2)}.`,
      isSimulated: false,
      payloadSnapshot: {
        ...invoicePayload,
        customerSynced: {
          customerId,
          displayName: custInfo.displayName,
          givenName: custInfo.givenName,
          familyName: custInfo.familyName,
          companyName: custInfo.companyName,
          email: custInfo.email,
          phone: custInfo.rawPhone,
          address: custInfo.fullAddress,
        },
      },
    };
  }

  /**
   * Resilient simulated sandbox execution for offline/preview mode
   */
  private executeSimulatedSquareSync(
    invoice: CateringInvoice,
    contentHash: string,
    timestamp: string
  ): SquareSyncResult {
    const custInfo = extractNormalizedCustomerInfo(invoice as any);
    const safeId = String(invoice.id || invoice.invoiceNumber || `inv_${Date.now()}`);
    const safeInvNum = String(invoice.invoiceNumber || safeId);
    const sqCustomerId = `sq_cust_${custInfo.email ? crypto.createHash('md5').update(`${custInfo.displayName}_${custInfo.email}`).digest('hex').substring(0, 10) : Date.now()}`;
    const sqOrderId = `sq_ord_${safeId.substring(0, 8)}_${contentHash.substring(0, 6)}`;
    const sqInvoiceId = `inv_${safeInvNum.replace(/[^a-zA-Z0-9]/g, '_')}_${contentHash.substring(0, 6)}`;
    const mockPaymentUrl = `/api/square/pay-invoice/${encodeURIComponent(sqInvoiceId)}`;

    const totalCents = Math.round(Number(invoice.totalAmount || 0) * 100);
    const depositCents = Math.round(Number(invoice.depositDueAmount || 0) * 100);
    const balanceCents = Math.round(Number(invoice.balanceDueAmount || invoice.totalAmount || 0) * 100);

    const record: SimulatedSquareRecord = {
      invoiceId: safeId,
      invoiceNumber: safeInvNum,
      orderId: sqOrderId,
      customerId: sqCustomerId,
      squareInvoiceId: sqInvoiceId,
      publicUrl: mockPaymentUrl,
      version: 1,
      status: (invoice.status === 'PAID_IN_FULL' || invoice.status === 'paid') ? 'PAID' : invoice.status === 'DEPOSIT_PAID' ? 'PARTIALLY_PAID' : 'UNPAID',
      totalMoney: totalCents,
      depositMoney: depositCents,
      balanceDueMoney: balanceCents,
      clientEmail: custInfo.email,
      clientName: custInfo.displayName,
      truckName: invoice.truckName || 'Food Truck Catering',
      eventAddress: custInfo.fullAddress,
      eventDate: invoice.eventDate,
      headcount: invoice.headcount,
      taxRatePct: invoice.taxRatePct,
      taxAmount: invoice.taxAmount,
      taxJurisdictionName: invoice.taxJurisdictionName,
      lineItems: invoice.lineItems || [],
      contentHash,
      createdAt: timestamp,
      updatedAt: timestamp,
    };

    // Save in simulated ledger by id, invoiceNumber, and squareInvoiceId so lookups always succeed
    simulatedSquareLedger.set(safeId, record);
    simulatedSquareLedger.set(safeInvNum, record);
    simulatedSquareLedger.set(sqInvoiceId, record);
    const prevExtId = String(
      invoice.erpSync?.square?.externalInvoiceId ||
      (invoice as any).externalInvoiceId ||
      (invoice as any).squareInvoiceId ||
      ''
    ).trim();
    if (prevExtId) {
      simulatedSquareLedger.set(prevExtId, record);
    }

    return {
      success: true,
      invoiceId: safeId,
      invoiceNumber: safeInvNum,
      externalInvoiceId: sqInvoiceId,
      externalOrderId: sqOrderId,
      externalCustomerId: sqCustomerId,
      paymentUrl: mockPaymentUrl,
      version: 1,
      status: 'synced',
      paymentStatus: record.status,
      contentHash,
      syncedAt: timestamp,
      rawPayloadSummary: `[Sandbox Engine] Square Invoice ${sqInvoiceId} created for ${custInfo.displayName} (${custInfo.email}${custInfo.rawPhone ? `, ${custInfo.rawPhone}` : ''}) — Total: $${Number(invoice.totalAmount || 0).toFixed(2)}.`,
      isSimulated: true,
      payloadSnapshot: {
        orderId: sqOrderId,
        customerId: sqCustomerId,
        customerSynced: {
          customerId: sqCustomerId,
          displayName: custInfo.displayName,
          givenName: custInfo.givenName,
          familyName: custInfo.familyName,
          companyName: custInfo.companyName,
          email: custInfo.email,
          phone: custInfo.rawPhone,
          address: custInfo.fullAddress,
        },
        lineItemsCount: (invoice.lineItems || []).length,
        totalAmount: invoice.totalAmount,
        depositDueAmount: invoice.depositDueAmount,
        balanceDueAmount: invoice.balanceDueAmount,
      },
    };
  }

  /**
   * Reconciles an invoice's internal billing state against Square financial records.
   * Identifies discrepancies between internal status and Square payment status,
   * returning any necessary status transitions to maintain 100% data consistency.
   */
  async reconcileInvoiceWithSquare(invoice: CateringInvoice): Promise<SquareReconciliationResult> {
    const timestamp = new Date().toISOString();
    const externalInvoiceId = invoice.erpSync?.square?.externalInvoiceId;
    const discrepancies: string[] = [];
    const actionsTaken: string[] = [];
    let squareStatus = 'UNPAID';
    let squareTotal = invoice.totalAmount;
    let squareBalanceDue = invoice.balanceDueAmount;

    // Check if live API is available and external ID is present
    if (this.isConfigured && externalInvoiceId && !externalInvoiceId.startsWith('inv_mock')) {
      try {
        const headers = {
          'Square-Version': '2024-10-17',
          Authorization: `Bearer ${this.config.accessToken}`,
        };
        const res = await fetch(`${this.baseUrl}/invoices/${externalInvoiceId}`, { headers });
        if (res.ok) {
          const resJson = await res.json();
          const sqInv = resJson.invoice;
          if (sqInv) {
            squareStatus = sqInv.status; // DRAFT, UNPAID, SCHEDULED, PARTIALLY_PAID, PAID, REFUNDED, CANCELED
            const paymentRequests = sqInv.payment_requests || [];
            const balanceReq = paymentRequests.find((p: any) => p.request_type === 'BALANCE');
            if (balanceReq?.computed_amount_money?.amount) {
              squareBalanceDue = balanceReq.computed_amount_money.amount / 100;
            }
          }
        }
      } catch (err: any) {
        console.warn('Failed to query live Square invoice for reconciliation:', err.message);
      }
    } else {
      // Use simulated ledger
      const record = simulatedSquareLedger.get(invoice.id);
      if (record) {
        squareStatus = record.status;
        squareTotal = record.totalMoney / 100;
        squareBalanceDue = record.balanceDueMoney / 100;
      }
    }

    // Determine consistency and map Square status to CateringInvoiceStatus
    let reconciledStatus: CateringInvoiceStatus | undefined;
    const internalStatus = invoice.status;

    // Map Square Status to Platform Internal Billing Status
    if (squareStatus === 'PAID') {
      reconciledStatus = 'PAID_IN_FULL';
      if (internalStatus !== 'PAID_IN_FULL' && internalStatus !== 'paid') {
        discrepancies.push(`Square reports invoice PAID in full, but internal billing status is '${internalStatus}'.`);
        actionsTaken.push(`Transitioned internal invoice status to 'PAID_IN_FULL'.`);
      }
    } else if (squareStatus === 'PARTIALLY_PAID') {
      reconciledStatus = 'DEPOSIT_PAID';
      if (internalStatus !== 'DEPOSIT_PAID') {
        discrepancies.push(`Square reports deposit PARTIALLY_PAID, but internal billing status is '${internalStatus}'.`);
        actionsTaken.push(`Transitioned internal invoice status to 'DEPOSIT_PAID'.`);
      }
    } else if (squareStatus === 'CANCELED' || squareStatus === 'REFUNDED') {
      reconciledStatus = 'VOID';
      if (internalStatus !== 'VOID') {
        discrepancies.push(`Square reports invoice ${squareStatus}, but internal billing status is '${internalStatus}'.`);
        actionsTaken.push(`Transitioned internal invoice status to 'VOID'.`);
      }
    } else if (squareStatus === 'UNPAID') {
      if (internalStatus === 'draft') {
        discrepancies.push(`Square has published and awaiting payment, but internal status is still 'draft'.`);
        reconciledStatus = 'ISSUED';
        actionsTaken.push(`Transitioned internal invoice status from 'draft' to 'ISSUED'.`);
      }
    }

    // Check content hash alignment
    const currentHash = computeInvoiceContentHash(invoice);
    if (invoice.erpSync?.square?.contentHash && invoice.erpSync.square.contentHash !== currentHash) {
      discrepancies.push('Invoice details (totals, taxes, or line items) modified since last Square synchronization.');
      actionsTaken.push('Flagged invoice for updated Square synchronization push.');
    }

    const isConsistent = discrepancies.length === 0;

    return {
      invoiceId: invoice.id,
      invoiceNumber: invoice.invoiceNumber,
      externalInvoiceId,
      isConsistent,
      internalStatus,
      squareStatus,
      internalTotal: invoice.totalAmount,
      squareTotal,
      internalBalanceDue: invoice.balanceDueAmount,
      squareBalanceDue,
      discrepancies,
      reconciledStatus,
      actionsTaken,
      reconciledAt: timestamp,
    };
  }

  /**
   * Ingests and processes inbound Square webhook notifications
   * (e.g., invoice.payment_made, invoice.published, invoice.canceled)
   */
  async handleSquareWebhook(
    payload: any,
    signatureHeader?: string
  ): Promise<{
    success: boolean;
    eventType: string;
    invoiceId?: string;
    externalInvoiceId?: string;
    newStatus?: CateringInvoiceStatus;
    actionTaken: string;
  }> {
    const eventType = payload?.type || 'unknown';
    const squareInvoice = payload?.data?.object?.invoice;
    const externalInvoiceId = squareInvoice?.id;
    const invoiceNumber = squareInvoice?.invoice_number;

    // Find in ledger or match by invoiceNumber
    let matchedInvoiceId: string | undefined;
    for (const [id, rec] of simulatedSquareLedger.entries()) {
      if (rec.squareInvoiceId === externalInvoiceId || rec.invoiceNumber === invoiceNumber) {
        matchedInvoiceId = id;
        break;
      }
    }

    let newStatus: CateringInvoiceStatus | undefined;
    let actionTaken = 'No action required';

    if (eventType === 'invoice.payment_made') {
      const paymentRequests = squareInvoice?.payment_requests || [];
      const balanceRequest = paymentRequests.find((p: any) => p.request_type === 'BALANCE');
      const isPaidInFull = balanceRequest?.status === 'PAID' || squareInvoice?.status === 'PAID';

      if (isPaidInFull) {
        newStatus = 'PAID_IN_FULL';
        actionTaken = 'Reconciled invoice state to PAID_IN_FULL after Square payment notification.';
      } else {
        newStatus = 'DEPOSIT_PAID';
        actionTaken = 'Reconciled invoice state to DEPOSIT_PAID after Square partial payment notification.';
      }

      if (matchedInvoiceId && simulatedSquareLedger.has(matchedInvoiceId)) {
        const rec = simulatedSquareLedger.get(matchedInvoiceId)!;
        rec.status = isPaidInFull ? 'PAID' : 'PARTIALLY_PAID';
        rec.updatedAt = new Date().toISOString();
      }

      // Update Firestore document in real time so listeners update
      try {
        const dbInstance = getServerFirestore();
        if (dbInstance) {
          const payStatus = isPaidInFull ? 'paid_in_full' : 'deposit_paid';
          const tagLabel = isPaidInFull ? 'Paid in Full' : 'Deposit Paid';
          for (const colName of ['cateringInvoices', 'catering_invoices']) {
            if (matchedInvoiceId) {
              const docRef = doc(dbInstance, colName, matchedInvoiceId);
              const snap = await getDoc(docRef);
              if (snap.exists()) {
                const existingData = snap.data();
                const totalAmt = Number(existingData.totalAmount || 0);
                const depAmt = Number(existingData.depositDueAmount || Number((totalAmt * 0.5).toFixed(2)));
                const newBalance = isPaidInFull ? 0 : Number(Math.max(0, totalAmt - depAmt).toFixed(2));
                await setDoc(
                  docRef,
                  {
                    status: newStatus,
                    isSentToSquare: true,
                    paymentStatus: payStatus,
                    tags: ['Sent To Square', tagLabel],
                    balanceDueAmount: newBalance,
                    updatedAt: new Date().toISOString(),
                    erpSync: {
                      ...(existingData.erpSync || {}),
                      square: {
                        ...(existingData.erpSync?.square || {}),
                        paymentStatus: isPaidInFull ? 'PAID' : 'PARTIALLY_PAID',
                        reconciledAt: new Date().toISOString(),
                      },
                    },
                  },
                  { merge: true }
                );
              }
            }
          }
        }
      } catch (dbErr) {
        console.warn('[Square Webhook] Firestore sync warning:', dbErr);
      }
    } else if (eventType === 'invoice.canceled' || eventType === 'invoice.refunded') {
      newStatus = 'VOID';
      actionTaken = `Reconciled invoice state to VOID after Square ${eventType} notification.`;
      if (matchedInvoiceId && simulatedSquareLedger.has(matchedInvoiceId)) {
        const rec = simulatedSquareLedger.get(matchedInvoiceId)!;
        rec.status = 'CANCELED';
        rec.updatedAt = new Date().toISOString();
      }
    } else if (eventType === 'invoice.published') {
      newStatus = 'PENDING_PAYMENT';
      actionTaken = 'Marked invoice PENDING_PAYMENT following Square publish event.';
    }

    return {
      success: true,
      eventType,
      invoiceId: matchedInvoiceId,
      externalInvoiceId,
      newStatus,
      actionTaken,
    };
  }

  /**
   * Helper method to simulate external payment on an invoice (useful for testing and QA)
   */
  simulateSquarePayment(invoiceId: string, paymentType: 'deposit' | 'full'): boolean {
    let record = simulatedSquareLedger.get(invoiceId);
    if (!record) {
      for (const [, rec] of simulatedSquareLedger.entries()) {
        if (rec.invoiceId === invoiceId || rec.invoiceNumber === invoiceId || rec.squareInvoiceId === invoiceId) {
          record = rec;
          break;
        }
      }
    }
    if (!record) {
      const now = new Date().toISOString();
      record = {
        invoiceId,
        invoiceNumber: invoiceId,
        orderId: `sq_ord_${invoiceId.slice(0, 8)}`,
        customerId: `sq_cust_${Date.now()}`,
        squareInvoiceId: `inv_${invoiceId.replace(/[^a-zA-Z0-9]/g, '_')}`,
        publicUrl: `https://squareup.com/pay-invoice/${invoiceId}`,
        version: 1,
        status: 'UNPAID',
        totalMoney: 120000,
        depositMoney: 45000,
        balanceDueMoney: 120000,
        clientEmail: 'catering-client@example.com',
        contentHash: 'sim',
        createdAt: now,
        updatedAt: now,
      };
      simulatedSquareLedger.set(invoiceId, record);
    }

    if (paymentType === 'deposit') {
      record.status = 'PARTIALLY_PAID';
      record.balanceDueMoney = Math.max(0, record.totalMoney - record.depositMoney);
    } else {
      record.status = 'PAID';
      record.balanceDueMoney = 0;
    }
    record.updatedAt = new Date().toISOString();
    return true;
  }
}

export const squareInvoiceService = new SquareInvoiceMiddlewareService();

// Per-owner Square services registry supporting multi-tenant food truck owners
const ownerSquareServices = new Map<string, SquareInvoiceMiddlewareService>();

// ============================================================================
// PERSISTENT SQUARE CONFIGURATION VAULT (DISK + FIRESTORE HYDRATION)
// Ensures Square Access Tokens, Environment, and Locations survive server restarts
// ============================================================================

const SQUARE_STORE_FILE = path.join(process.cwd(), '.square-config-store.json');

interface PersistedSquareEntry {
  accessToken: string;
  environment: 'sandbox' | 'production';
  locationId: string;
  webhookSignatureKey?: string;
  locations?: SquareLocationItem[];
  updatedAt: string;
}

interface PersistedSquareStore {
  global?: PersistedSquareEntry;
  owners: Record<string, PersistedSquareEntry>;
}

let serverFirestoreDb: any = null;
function getServerFirestore() {
  if (serverFirestoreDb) return serverFirestoreDb;
  try {
    const configPath = path.join(process.cwd(), 'firebase-applet-config.json');
    if (fs.existsSync(configPath)) {
      const firebaseConfig = JSON.parse(fs.readFileSync(configPath, 'utf-8'));
      const app = getApps().length > 0 ? getApp() : initializeApp(firebaseConfig);
      serverFirestoreDb = getFirestore(app, firebaseConfig.firestoreDatabaseId);
    }
  } catch {
    // Non-fatal
  }
  return serverFirestoreDb;
}

function readDiskSquareStore(): PersistedSquareStore {
  try {
    if (fs.existsSync(SQUARE_STORE_FILE)) {
      const raw = fs.readFileSync(SQUARE_STORE_FILE, 'utf-8');
      const parsed = JSON.parse(raw);
      return {
        global: parsed.global,
        owners: parsed.owners || {},
      };
    }
  } catch {
    // Ignore read error
  }
  return { owners: {} };
}

function writeDiskSquareStore(store: PersistedSquareStore) {
  try {
    fs.writeFileSync(SQUARE_STORE_FILE, JSON.stringify(store, null, 2), 'utf-8');
  } catch {
    // Ignore write error in read-only environments
  }
}

async function persistSquareServiceConfig(ownerId: string | undefined, service: SquareInvoiceMiddlewareService) {
  const cfg = service.getConfig();
  const locations = service.getLocations();
  const store = readDiskSquareStore();
  const cleanId = (ownerId || '').trim();

  // Preserve previously saved token if current memory doesn't have one and user didn't clear it
  const existingEntry = cleanId && cleanId !== 'admin' && cleanId !== 'default' && cleanId !== 'platform'
    ? store.owners[cleanId]
    : store.global;

  const entry: PersistedSquareEntry = {
    accessToken: cfg.accessToken || existingEntry?.accessToken || '',
    environment: cfg.environment || existingEntry?.environment || 'sandbox',
    locationId: cfg.locationId || existingEntry?.locationId || 'LOC_BELLEVUE_CENTRAL',
    webhookSignatureKey: cfg.webhookSignatureKey || existingEntry?.webhookSignatureKey || '',
    locations: locations.length > 0 ? locations : existingEntry?.locations,
    updatedAt: new Date().toISOString(),
  };

  if (!cleanId || cleanId === 'admin' || cleanId === 'default' || cleanId === 'platform') {
    store.global = entry;
  } else {
    store.owners[cleanId] = entry;
  }
  writeDiskSquareStore(store);

  // Also persist to Firestore system_settings/square_config so Cloud Run container restarts keep tokens
  const db = getServerFirestore();
  if (db) {
    try {
      await setDoc(
        doc(db, 'system_settings', 'square_config'),
        {
          global: store.global || null,
          owners: store.owners || {},
          updatedAt: new Date().toISOString(),
        },
        { merge: true }
      );
    } catch {
      // Non-fatal
    }
  }
}

let firestoreHydrationPromise: Promise<void> | null = null;

async function hydrateSquareServicesFromPersistence(): Promise<void> {
  // 1. Hydrate synchronously from local disk store first
  try {
    const store = readDiskSquareStore();
    if (store.global) {
      squareInvoiceService.updateConfig({
        accessToken: store.global.accessToken,
        environment: store.global.environment,
        locationId: store.global.locationId,
        webhookSignatureKey: store.global.webhookSignatureKey,
        locations: store.global.locations,
      });
    }
    for (const [oid, entry] of Object.entries(store.owners || {})) {
      let svc = ownerSquareServices.get(oid);
      if (!svc) {
        svc = new SquareInvoiceMiddlewareService();
        ownerSquareServices.set(oid, svc);
      }
      svc.updateConfig({
        accessToken: entry.accessToken,
        environment: entry.environment,
        locationId: entry.locationId,
        webhookSignatureKey: entry.webhookSignatureKey,
        locations: entry.locations,
      });
    }
  } catch {
    // Non-fatal
  }

  // 2. Hydrate asynchronously from Firestore (`system_settings/square_config` + `owners` collection)
  const db = getServerFirestore();
  if (!db) return;

  try {
    const sysSnap = await getDoc(doc(db, 'system_settings', 'square_config'));
    if (sysSnap.exists()) {
      const data = sysSnap.data() || {};
      if (data.global) {
        squareInvoiceService.updateConfig({
          accessToken: data.global.accessToken,
          environment: data.global.environment,
          locationId: data.global.locationId,
          webhookSignatureKey: data.global.webhookSignatureKey,
          locations: data.global.locations,
        });
      }
      if (data.owners && typeof data.owners === 'object') {
        for (const [oid, entry] of Object.entries(data.owners as Record<string, any>)) {
          if (!entry) continue;
          let svc = ownerSquareServices.get(oid);
          if (!svc) {
            svc = new SquareInvoiceMiddlewareService();
            ownerSquareServices.set(oid, svc);
          }
          svc.updateConfig({
            accessToken: entry.accessToken,
            environment: entry.environment,
            locationId: entry.locationId,
            webhookSignatureKey: entry.webhookSignatureKey,
            locations: entry.locations,
          });
        }
      }
    }

    // Also inspect `owners` collection in Firestore for any saved `squareConfig`
    const ownersSnap = await getDocs(collection(db, 'owners'));
    ownersSnap.docs.forEach(d => {
      const oData = d.data() || {};
      const sqCfg = oData.squareConfig;
      if (sqCfg && typeof sqCfg === 'object') {
        let svc = ownerSquareServices.get(d.id);
        if (!svc) {
          svc = new SquareInvoiceMiddlewareService();
          ownerSquareServices.set(d.id, svc);
        }
        const currentCfg = svc.getConfig();
        svc.updateConfig({
          ...(sqCfg.accessToken && !currentCfg.accessToken ? { accessToken: sqCfg.accessToken } : {}),
          ...(sqCfg.environment ? { environment: sqCfg.environment } : {}),
          ...(sqCfg.locationId ? { locationId: sqCfg.locationId } : {}),
          ...(Array.isArray(sqCfg.locations) && sqCfg.locations.length > 0 ? { locations: sqCfg.locations } : {}),
        });
      }
    });
  } catch {
    // Non-fatal
  }
}

// Kick off hydration immediately on module load
firestoreHydrationPromise = hydrateSquareServicesFromPersistence();

export function getOwnerSquareService(ownerId?: string): SquareInvoiceMiddlewareService {
  const cleanId = (ownerId || '').trim();
  if (!cleanId || cleanId === 'admin' || cleanId === 'default' || cleanId === 'platform') {
    if (!squareInvoiceService.getConfig().isConfigured) {
      for (const [, svc] of ownerSquareServices.entries()) {
        if (svc.getConfig().isConfigured) {
          return svc;
        }
      }
    }
    return squareInvoiceService;
  }
  let service = ownerSquareServices.get(cleanId);
  if (!service) {
    service = new SquareInvoiceMiddlewareService();
    ownerSquareServices.set(cleanId, service);
  }
  // If this owner's service doesn't have an accessToken in RAM, inherit from global or another configured owner service
  if (!service.getConfig().isConfigured) {
    if (squareInvoiceService.getConfig().isConfigured) {
      const globalCfg = squareInvoiceService.getConfig();
      const ownerLocId = service.getConfig().locationId;
      service.updateConfig({
        accessToken: globalCfg.accessToken,
        environment: globalCfg.environment,
        locationId: ownerLocId && ownerLocId !== 'LOC_BELLEVUE_CENTRAL' ? ownerLocId : globalCfg.locationId,
      });
    } else {
      for (const [, otherSvc] of ownerSquareServices.entries()) {
        if (otherSvc.getConfig().isConfigured) {
          const otherCfg = otherSvc.getConfig();
          const ownerLocId = service.getConfig().locationId;
          service.updateConfig({
            accessToken: otherCfg.accessToken,
            environment: otherCfg.environment,
            locationId: ownerLocId && ownerLocId !== 'LOC_BELLEVUE_CENTRAL' ? ownerLocId : otherCfg.locationId,
          });
          break;
        }
      }
    }
  }
  return service;
}

// ============================================================================
// EXPRESS MIDDLEWARE & ROUTE HANDLERS
// ============================================================================

/**
 * Express middleware that intercepts an invoice push request,
 * invokes the Square Invoices API, and attaches the synchronization
 * result to the request context.
 */
export async function squareInvoiceSyncMiddleware(req: Request, res: Response, next: NextFunction) {
  try {
    if (firestoreHydrationPromise) {
      await firestoreHydrationPromise.catch(() => {});
    }
    const invoice = req.body?.invoice || req.body;
    if (!invoice || !invoice.invoiceNumber) {
      return next();
    }
    const ownerId = (req.params?.ownerId || req.query?.ownerId || req.body?.ownerId || invoice?.ownerId || '') as string;
    const service = getOwnerSquareService(ownerId);
    const syncResult = await service.pushInvoiceToSquare(invoice);
    (req as any).squareSyncResult = syncResult;
    next();
  } catch (err: any) {
    console.error('squareInvoiceSyncMiddleware Error:', err);
    (req as any).squareSyncError = err.message;
    next();
  }
}

/**
 * Route handler: POST /api/square/push-invoice or POST /api/owner/:ownerId/square/push-invoice
 * Explicitly pushes an invoice payload to Square Invoices API
 */
export async function handleSquarePushInvoice(req: Request, res: Response) {
  try {
    if (firestoreHydrationPromise) {
      await firestoreHydrationPromise.catch(() => {});
    }
    const invoice = req.body?.invoice || req.body;
    if (!invoice || (!invoice.invoiceNumber && !invoice.id)) {
      return res.status(400).json({ error: 'Missing required invoice object with invoiceNumber or id.' });
    }

    const ownerId = (req.params?.ownerId || req.query?.ownerId || req.body?.ownerId || invoice?.ownerId || '') as string;
    let service = getOwnerSquareService(ownerId);

    // If caller supplied inline Square credentials or locationId, apply them before pushing
    const inlineToken = String(req.body?.accessToken || req.body?.squareAccessToken || invoice?.squareAccessToken || '').trim();
    const inlineEnv = (req.body?.environment || req.body?.squareEnvironment || invoice?.squareEnvironment) as 'sandbox' | 'production' | undefined;
    const inlineLocId = String(req.body?.squareLocationId || req.body?.locationId || invoice?.squareLocationId || '').trim();

    if (inlineToken || inlineEnv || (inlineLocId && !inlineLocId.startsWith('LOC_'))) {
      service.updateConfig({
        ...(inlineToken ? { accessToken: inlineToken } : {}),
        ...(inlineEnv ? { environment: inlineEnv } : {}),
        ...(inlineLocId ? { locationId: inlineLocId } : {}),
      });
      if (inlineToken) {
        await persistSquareServiceConfig(ownerId, service);
      }
    }

    // If still not configured, re-check Firestore before falling back to simulation
    if (!service.getConfig().isConfigured) {
      await hydrateSquareServicesFromPersistence();
      service = getOwnerSquareService(ownerId);
    }

    const autoPublish = req.body?.autoPublish !== false;
    const forceResync = Boolean(req.body?.forceResync);

    const result = await service.pushInvoiceToSquare(invoice, { autoPublish, forceResync });

    // Persist updated invoice lineItems & Square sync metadata to server Firestore so hosted checkout is never stale
    if (result.success) {
      const db = getServerFirestore();
      const docId = String(invoice.id || invoice.invoiceNumber || '').trim();
      if (db && docId) {
        const syncedPayload = {
          ...invoice,
          id: docId,
          isSentToSquare: true,
          invoiceCreatedByOwner: true,
          ownerVerifiedEvent: true,
          externalInvoiceId: result.externalInvoiceId || invoice.externalInvoiceId,
          squareInvoiceId: result.externalInvoiceId || (invoice as any).squareInvoiceId,
          externalPaymentUrl: result.paymentUrl || invoice.externalPaymentUrl,
          squarePaymentUrl: result.paymentUrl || (invoice as any).squarePaymentUrl,
          updatedAt: result.syncedAt || new Date().toISOString(),
          erpSync: {
            ...(invoice.erpSync || {}),
            square: {
              ...(invoice.erpSync?.square || {}),
              provider: 'SQUARE',
              externalInvoiceId: result.externalInvoiceId,
              externalOrderId: result.externalOrderId,
              externalCustomerId: result.externalCustomerId,
              paymentUrl: result.paymentUrl,
              status: result.status,
              paymentStatus: result.paymentStatus || 'UNPAID',
              lastSyncedAt: result.syncedAt,
              version: result.version,
              lastSyncedHash: result.contentHash,
            },
          },
        };
        const cleanPayload = JSON.parse(JSON.stringify(syncedPayload));
        for (const colName of ['cateringInvoices', 'catering_invoices']) {
          setDoc(doc(db, colName, docId), cleanPayload, { merge: true }).catch(() => {});
        }
      }
    }

    return res.json(result);
  } catch (err: any) {
    console.error('Error in /api/square/push-invoice:', err);
    return res.status(500).json({
      success: false,
      error: 'Failed to push invoice to Square Invoices API',
      details: err.message,
    });
  }
}

/**
 * Route handler: POST /api/square/reconcile
 * Checks for discrepancies between platform billing state and Square records
 */
export async function handleSquareReconcile(req: Request, res: Response) {
  try {
    if (firestoreHydrationPromise) {
      await firestoreHydrationPromise.catch(() => {});
    }
    const invoice = req.body?.invoice || req.body;
    if (!invoice || (!invoice.id && !invoice.invoiceNumber)) {
      return res.status(400).json({ error: 'Missing invoice object with id or invoiceNumber for reconciliation.' });
    }
    if (!invoice.id) {
      invoice.id = invoice.invoiceNumber;
    }

    const ownerId = (req.params?.ownerId || req.query?.ownerId || req.body?.ownerId || invoice?.ownerId || '') as string;
    const service = getOwnerSquareService(ownerId);

    const reconciliation = await service.reconcileInvoiceWithSquare(invoice);
    return res.json(reconciliation);
  } catch (err: any) {
    console.error('Error in /api/square/reconcile:', err);
    return res.status(500).json({
      success: false,
      error: 'Failed to reconcile invoice with Square',
      details: err.message,
    });
  }
}

/**
 * Route handler: POST /api/square/webhooks
 * Ingests asynchronous webhook events from Square with HMAC-SHA256 signature verification
 */
export async function handleSquareWebhookEndpoint(req: Request, res: Response) {
  try {
    const signature = (req.headers['x-square-hmacsha256-signature'] as string | undefined)?.trim();
    const ownerId = (req.params?.ownerId || req.query?.ownerId || '') as string;
    const service = getOwnerSquareService(ownerId);
    const sigKey = (service.getConfig().webhookSignatureKey || process.env.SQUARE_WEBHOOK_SIGNATURE_KEY || '').trim();

    if (!sigKey) {
      if (process.env.NODE_ENV === 'production') {
        return res.status(503).json({
          success: false,
          error: 'Square webhook signature key is not configured on this server.',
        });
      }
      return res.status(401).json({
        success: false,
        error: 'Unauthorized: SQUARE_WEBHOOK_SIGNATURE_KEY must be configured to verify Square webhooks.',
      });
    }

    if (!signature) {
      return res.status(401).json({
        success: false,
        error: 'Unauthorized: Missing x-square-hmacsha256-signature header.',
      });
    }

    const rawBody = typeof (req as any).rawBody === 'string' ? (req as any).rawBody : JSON.stringify(req.body || {});
    const configuredBase = (process.env.APP_BASE_URL || process.env.APP_URL || '').replace(/\/+$/, '');
    const notificationUrl =
      process.env.SQUARE_WEBHOOK_NOTIFICATION_URL ||
      (configuredBase ? `${configuredBase}${req.originalUrl}` : `${req.protocol}://${req.get('host')}${req.originalUrl}`);

    const expectedSig = crypto
      .createHmac('sha256', sigKey)
      .update(`${notificationUrl}${rawBody}`, 'utf8')
      .digest('base64');

    const sigBuf = Buffer.from(signature, 'utf8');
    const expBuf = Buffer.from(expectedSig, 'utf8');
    if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) {
      console.warn('[Square Webhook] Rejected request with invalid HMAC-SHA256 signature.');
      return res.status(401).json({
        success: false,
        error: 'Unauthorized: Invalid Square webhook signature.',
      });
    }

    const result = await service.handleSquareWebhook(req.body, signature);
    return res.json(result);
  } catch (err: any) {
    console.error('Error in /api/square/webhooks:', err);
    return res.status(500).json({
      success: false,
      error: 'Failed to process Square webhook',
      details: err.message,
    });
  }
}

/**
 * Route handler: POST /api/square/simulate-payment
 * Utility for developer/preview testing of payment callbacks and reconciliation
 */
export async function handleSquareSimulatePayment(req: Request, res: Response) {
  try {
    const { invoiceId, squareInvoiceId, paymentType } = req.body || {};
    const targetId = invoiceId || squareInvoiceId;
    if (!targetId) {
      return res.status(400).json({ error: 'Missing invoiceId.' });
    }
    const ownerId = (req.params?.ownerId || req.query?.ownerId || req.body?.ownerId || '') as string;
    const service = getOwnerSquareService(ownerId);
    const pType: 'deposit' | 'full' = paymentType === 'deposit' ? 'deposit' : 'full';
    const success = service.simulateSquarePayment(targetId, pType);

    // Also update Firestore catering_invoices & cateringInvoices if present so UI reflects payment
    const db = getServerFirestore();
    if (db) {
      try {
        const nowIso = new Date().toISOString();
        const newStatus = pType === 'deposit' ? 'DEPOSIT_PAID' : 'PAID_IN_FULL';
        const newPaymentStatus = pType === 'deposit' ? 'deposit_paid' : 'paid_in_full';
        const sqStatus = pType === 'deposit' ? 'PARTIALLY_PAID' : 'PAID';
        for (const colName of ['catering_invoices', 'cateringInvoices']) {
          const snap = await getDocs(collection(db, colName));
          for (const d of snap.docs) {
            const data = d.data() || {};
            if (
              d.id === targetId ||
              data.invoiceNumber === targetId ||
              data.externalInvoiceId === targetId ||
              data.erpSync?.square?.externalInvoiceId === targetId
            ) {
              const totalAmt = Number(data.totalAmount || 0);
              const depAmt = Number(data.depositDueAmount || Number((totalAmt * 0.5).toFixed(2)));
              const newBalance = pType === 'deposit' ? Number(Math.max(0, totalAmt - depAmt).toFixed(2)) : 0;
              const paidAmount = pType === 'deposit' ? depAmt : totalAmt;
              await setDoc(
                doc(db, colName, d.id),
                {
                  status: newStatus,
                  paymentStatus: newPaymentStatus,
                  amountPaid: paidAmount,
                  paidAt: nowIso,
                  depositPaidAt: data.depositPaidAt || nowIso,
                  ...(pType === 'full' ? { paidInFullAt: nowIso } : {}),
                  balanceDueAmount: newBalance,
                  updatedAt: nowIso,
                  erpSync: {
                    ...(data.erpSync || {}),
                    square: {
                      ...(data.erpSync?.square || {}),
                      paymentStatus: sqStatus,
                      amountPaid: paidAmount,
                      paidAt: nowIso,
                      depositPaidAt: data.depositPaidAt || nowIso,
                      ...(pType === 'full' ? { paidInFullAt: nowIso } : {}),
                      lastWebhookAt: nowIso,
                    },
                  },
                },
                { merge: true }
              );
            }
          }
        }
      } catch {
        // Non-fatal
      }
    }

    return res.json({ success, invoiceId: targetId, ownerId: ownerId || null, paymentType: pType });
  } catch (err: any) {
    return res.status(500).json({ error: err.message });
  }
}

/**
 * Route handler: GET /api/square/config or GET /api/owner/:ownerId/square/config
 * Returns current configuration status, locations, and active mode
 */
export async function handleSquareGetConfig(req: Request, res: Response) {
  try {
    if (firestoreHydrationPromise) {
      await firestoreHydrationPromise.catch(() => {});
    }
    const ownerId = (req.params?.ownerId || req.query?.ownerId || req.body?.ownerId || '') as string;
    const service = getOwnerSquareService(ownerId);
    const config = service.getConfig();
    const locations = service.getLocations();
    return res.json({
      success: true,
      ownerId: ownerId || null,
      config,
      locations,
    });
  } catch (err: any) {
    return res.status(500).json({ success: false, error: err.message });
  }
}

/**
 * Route handler: POST /api/square/config or POST /api/owner/:ownerId/square/config
 * Updates Square configuration dynamically (tokens, environment, location, webhook key)
 * and automatically discovers real Square locations when an accessToken is supplied.
 */
export async function handleSquareUpdateConfig(req: Request, res: Response) {
  try {
    if (firestoreHydrationPromise) {
      await firestoreHydrationPromise.catch(() => {});
    }
    const ownerId = (req.params?.ownerId || req.query?.ownerId || req.body?.ownerId || '') as string;
    const updates = req.body || {};
    const service = getOwnerSquareService(ownerId);
    service.updateConfig(updates);

    let connectionVerified = false;
    let verificationMessage = '';
    if (updates.accessToken && String(updates.accessToken).trim().length > 5) {
      const discovery = await service.discoverLiveLocations();
      connectionVerified = discovery.isLive;
      verificationMessage = discovery.isLive
        ? `Connected to live Square (${discovery.environment.toUpperCase()}) — synced ${discovery.locations.length} location(s).`
        : discovery.errorMessage || '';
    }

    await persistSquareServiceConfig(ownerId, service);

    const updatedConfig = service.getConfig();
    const locations = service.getLocations();
    return res.json({
      success: true,
      ownerId: ownerId || null,
      connectionVerified,
      verificationMessage,
      message: verificationMessage || `Square configuration ${ownerId ? 'for owner ' + ownerId : ''} updated successfully.`,
      config: updatedConfig,
      locations,
    });
  } catch (err: any) {
    return res.status(500).json({ success: false, error: err.message });
  }
}

/**
 * Route handler: POST /api/square/test-connection or POST /api/owner/:ownerId/square/test-connection
 * Tests authentication against Square API or confirms sandbox simulated engine
 */
export async function handleSquareTestConnection(req: Request, res: Response) {
  try {
    if (firestoreHydrationPromise) {
      await firestoreHydrationPromise.catch(() => {});
    }
    const ownerId = (req.params?.ownerId || req.query?.ownerId || req.body?.ownerId || '') as string;
    const service = getOwnerSquareService(ownerId);
    if (req.body?.accessToken || req.body?.environment || req.body?.locationId) {
      service.updateConfig(req.body);
      await persistSquareServiceConfig(ownerId, service);
    }
    const result = await service.testConnection();
    await persistSquareServiceConfig(ownerId, service);
    return res.json({ ...result, ownerId: ownerId || null, config: service.getConfig() });
  } catch (err: any) {
    return res.status(500).json({ success: false, error: err.message });
  }
}

/**
 * Route handler: POST /api/square/locations or POST /api/owner/:ownerId/square/locations
 * Adds or updates a Square operating location and pushes it to Square's Locations API if configured.
 */
export async function handleSquareAddLocation(req: Request, res: Response) {
  try {
    if (firestoreHydrationPromise) {
      await firestoreHydrationPromise.catch(() => {});
    }
    const ownerId = (req.params?.ownerId || req.query?.ownerId || req.body?.ownerId || '') as string;
    const service = getOwnerSquareService(ownerId);
    const { id, name, address, city, state, zip, description, isDefault, pushToSquare } = req.body || {};
    if ((!id || !String(id).trim()) && (!name || !String(name).trim())) {
      return res.status(400).json({ success: false, error: 'Location Name or ID is required.' });
    }

    if (pushToSquare !== false) {
      const pushed = await service.pushLocationToSquare({
        id,
        name: name || id,
        address,
        city,
        state,
        zip,
        description,
        isDefault,
      });
      await persistSquareServiceConfig(ownerId, service);
      return res.json({
        success: true,
        isLive: pushed.isLive,
        ownerId: ownerId || null,
        message: pushed.message,
        location: pushed.location,
        squareLocationId: pushed.squareLocationId,
        locations: service.getLocations(),
      });
    }

    const location = service.addLocation({ id: id || name, name: name || id, address, isDefault });
    await persistSquareServiceConfig(ownerId, service);
    return res.json({
      success: true,
      ownerId: ownerId || null,
      message: `Square location "${location.name}" saved.`,
      location,
      locations: service.getLocations(),
    });
  } catch (err: any) {
    return res.status(400).json({ success: false, error: err.message });
  }
}

/**
 * Route handler: POST /api/square/locations/push or POST /api/owner/:ownerId/square/locations/push
 * Pushes one or multiple platform locations to Square's /v2/locations endpoint
 */
export async function handleSquarePushLocations(req: Request, res: Response) {
  try {
    if (firestoreHydrationPromise) {
      await firestoreHydrationPromise.catch(() => {});
    }
    const ownerId = (req.params?.ownerId || req.query?.ownerId || req.body?.ownerId || '') as string;
    const service = getOwnerSquareService(ownerId);
    const items = Array.isArray(req.body?.locations)
      ? req.body.locations
      : req.body?.location
      ? [req.body.location]
      : [req.body];

    if (!items.length || !items[0]?.name) {
      return res.status(400).json({
        success: false,
        error: 'Provide at least one location object with a name to push to Square.',
      });
    }

    const results = [];
    const errors = [];
    for (const loc of items) {
      try {
        const resItem = await service.pushLocationToSquare(loc);
        results.push(resItem);
      } catch (e: any) {
        errors.push({ name: loc?.name, error: e.message });
      }
    }

    await persistSquareServiceConfig(ownerId, service);

    return res.json({
      success: errors.length === 0,
      ownerId: ownerId || null,
      pushedCount: results.length,
      failedCount: errors.length,
      results,
      errors,
      locations: service.getLocations(),
      message:
        errors.length === 0
          ? `Successfully sent ${results.length} location(s) to Square.`
          : `Sent ${results.length} location(s) to Square; ${errors.length} failed.`,
    });
  } catch (err: any) {
    return res.status(500).json({ success: false, error: err.message });
  }
}

/**
 * Route handler: DELETE /api/square/locations/:id or DELETE /api/owner/:ownerId/square/locations/:id
 * Removes a Square operating location
 */
export async function handleSquareDeleteLocation(req: Request, res: Response) {
  try {
    const ownerId = (req.params?.ownerId || req.query?.ownerId || req.body?.ownerId || '') as string;
    const service = getOwnerSquareService(ownerId);
    const { id } = req.params;
    if (!id) {
      return res.status(400).json({ success: false, error: 'Missing location ID parameter.' });
    }
    const success = service.deleteLocation(id);
    await persistSquareServiceConfig(ownerId, service);
    return res.json({
      success,
      ownerId: ownerId || null,
      locations: service.getLocations(),
    });
  } catch (err: any) {
    return res.status(500).json({ success: false, error: err.message });
  }
}

/**
 * Route handler: GET /api/square/pay-invoice/:squareInvoiceId
 * Renders an interactive Hosted Square Invoice Checkout page for simulated/sandbox Square invoices
 * (where externalInvoiceId starts with `inv_`), preventing 404 Page Not Found errors on squareup.com.
 */
export async function handleSquareHostedCheckoutPage(req: Request, res: Response) {
  try {
    const rawId = String(req.params?.squareInvoiceId || '').trim();
    if (!rawId || !/^[a-zA-Z0-9_:-]{1,128}$/.test(rawId)) {
      return res.status(400).send('Invalid Square Invoice ID.');
    }

    // 1. Check in-memory simulatedSquareLedger
    let record: SimulatedSquareRecord | undefined;
    for (const [, rec] of simulatedSquareLedger.entries()) {
      if (rec.squareInvoiceId === rawId || rec.invoiceId === rawId || rec.invoiceNumber === rawId) {
        record = rec;
        break;
      }
    }

    // 2. Also look up in Firestore catering_invoices / cateringInvoices to get full details
    let firestoreInvoice: Record<string, any> | null = null;
    const db = getServerFirestore();
    if (db) {
      try {
        for (const colName of ['catering_invoices', 'cateringInvoices']) {
          const snap = await getDocs(collection(db, colName));
          for (const d of snap.docs) {
            const data = d.data() || {};
            if (
              d.id === rawId ||
              data.invoiceNumber === rawId ||
              data.externalInvoiceId === rawId ||
              data.erpSync?.square?.externalInvoiceId === rawId
            ) {
              firestoreInvoice = { id: d.id, ...data };
              break;
            }
          }
          if (firestoreInvoice) break;
        }
      } catch {
        // Non-fatal
      }
    }

    // If Firestore has a live Square URL (e.g. inv:0-...) for this invoice, validate host strictly before redirecting!
    const existingLiveUrl = String(
      firestoreInvoice?.erpSync?.square?.paymentUrl || firestoreInvoice?.externalPaymentUrl || ''
    ).trim();
    if (existingLiveUrl && !existingLiveUrl.includes(rawId)) {
      try {
        const parsedLive = new URL(existingLiveUrl);
        const host = parsedLive.hostname.toLowerCase();
        const isSquareHost =
          parsedLive.protocol === 'https:' &&
          (host === 'squareup.com' || host.endsWith('.squareup.com') || host === 'squareupsandbox.com' || host.endsWith('.squareupsandbox.com'));
        if (isSquareHost && parsedLive.pathname.includes('/pay-invoice/inv:')) {
          return res.redirect(302, parsedLive.toString());
        }
      } catch {
        // Ignore malformed URL
      }
    }

    const invoiceId = firestoreInvoice?.id || record?.invoiceId || rawId;
    const invoiceNumber = firestoreInvoice?.invoiceNumber || record?.invoiceNumber || rawId;
    const truckName = firestoreInvoice?.truckName || record?.truckName || 'Bellevue Food Truck Collective';
    const clientName = firestoreInvoice?.clientName || record?.clientName || 'Valued Catering Client';
    const clientEmail = firestoreInvoice?.clientEmail || record?.clientEmail || '';
    const eventAddress = firestoreInvoice?.eventAddress || record?.eventAddress || 'Bellevue, WA';
    const eventDate = firestoreInvoice?.eventDate || record?.eventDate || new Date().toISOString().split('T')[0];
    const preferLedgerRecord = Boolean(
      record &&
      (record.squareInvoiceId === rawId ||
        !firestoreInvoice ||
        (record.updatedAt && (!firestoreInvoice.updatedAt || record.updatedAt >= firestoreInvoice.updatedAt)) ||
        (Array.isArray(record.lineItems) &&
          Array.isArray(firestoreInvoice?.lineItems) &&
          record.lineItems.length > firestoreInvoice.lineItems.length))
    );

    const totalAmount =
      preferLedgerRecord && record
        ? record.totalMoney / 100
        : firestoreInvoice?.totalAmount !== undefined
        ? Number(firestoreInvoice.totalAmount)
        : record
        ? record.totalMoney / 100
        : 0;
    const taxAmount =
      preferLedgerRecord && record?.taxAmount !== undefined
        ? Number(record.taxAmount)
        : firestoreInvoice?.taxAmount !== undefined
        ? Number(firestoreInvoice.taxAmount)
        : Number(record?.taxAmount || 0);
    const subtotalAmount =
      !preferLedgerRecord && firestoreInvoice?.subtotalAmount !== undefined
        ? Number(firestoreInvoice.subtotalAmount)
        : Math.max(0, Number((totalAmount - taxAmount).toFixed(2)));
    const taxRatePct =
      firestoreInvoice?.taxRatePct !== undefined
        ? Number(firestoreInvoice.taxRatePct)
        : Number(record?.taxRatePct || 10.2);
    const taxJurisdictionName =
      firestoreInvoice?.taxJurisdictionName || record?.taxJurisdictionName || 'WA DOR Destination Tax';
    const depositAmount =
      preferLedgerRecord && record
        ? Number((record.depositMoney / 100).toFixed(2))
        : firestoreInvoice?.depositDueAmount !== undefined
        ? Number(Number(firestoreInvoice.depositDueAmount).toFixed(2))
        : record
        ? Number((record.depositMoney / 100).toFixed(2))
        : Number((totalAmount * 0.5).toFixed(2));
    const balanceDueAmount =
      preferLedgerRecord && record
        ? Number((record.balanceDueMoney / 100).toFixed(2))
        : firestoreInvoice?.balanceDueAmount !== undefined
        ? Number(Number(firestoreInvoice.balanceDueAmount).toFixed(2))
        : record
        ? Number((record.balanceDueMoney / 100).toFixed(2))
        : Number(totalAmount.toFixed(2));

    const rawStatus = String(
      record?.status ||
        firestoreInvoice?.erpSync?.square?.paymentStatus ||
        (firestoreInvoice?.status === 'paid_in_full'
          ? 'PAID'
          : firestoreInvoice?.status === 'deposit_paid'
          ? 'PARTIALLY_PAID'
          : 'UNPAID')
    ).toUpperCase();

    const lineItems: any[] =
      preferLedgerRecord && Array.isArray(record?.lineItems) && record.lineItems.length > 0
        ? record.lineItems
        : Array.isArray(firestoreInvoice?.lineItems) && firestoreInvoice.lineItems.length > 0
        ? firestoreInvoice.lineItems
        : Array.isArray(record?.lineItems) && record.lineItems.length > 0
        ? record.lineItems
        : [
            {
              description: `Full-Service Food Truck Catering (${truckName})`,
              quantity: 1,
              unitPrice: subtotalAmount,
              totalPrice: subtotalAmount,
            },
          ];

    const escapeHtml = (str: string) =>
      String(str || '')
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#39;');

    const safeJsonForScript = (val: unknown) =>
      JSON.stringify(val)
        .replace(/</g, '\\u003c')
        .replace(/>/g, '\\u003e')
        .replace(/&/g, '\\u0026')
        .replace(/\u2028/g, '\\u2028')
        .replace(/\u2029/g, '\\u2029');

    const allowSimulationUi = process.env.NODE_ENV !== 'production';

    const lineItemsHtml = lineItems
      .map(li => {
        const qty = Number(li.quantity || 1);
        const unit = Number(li.unitPrice || 0);
        const total = Number(li.totalPrice !== undefined ? li.totalPrice : qty * unit);
        return `
          <tr style="border-bottom: 1px solid #e2e8f0;">
            <td style="padding: 12px 0; color: #0f172a; font-size: 14px; font-weight: 500;">
              ${escapeHtml(li.description || li.name || 'Catering Item')}
              <div style="font-size: 12px; color: #64748b; font-weight: 400;">Qty ${qty} × $${unit.toFixed(2)}</div>
            </td>
            <td style="padding: 12px 0; text-align: right; color: #0f172a; font-size: 14px; font-weight: 600; font-family: monospace;">
              ${total < 0 ? `-$${Math.abs(total).toFixed(2)}` : `$${total.toFixed(2)}`}
            </td>
          </tr>
        `;
      })
      .join('');

    const html = `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>Square Invoice ${escapeHtml(invoiceNumber)} — ${escapeHtml(truckName)}</title>
  <style>
    * { box-sizing: border-box; }
    body {
      margin: 0;
      padding: 32px 16px;
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Helvetica, Arial, sans-serif;
      background: #f1f5f9;
      color: #0f172a;
    }
    .container {
      max-width: 640px;
      margin: 0 auto;
      background: #ffffff;
      border-radius: 16px;
      box-shadow: 0 10px 30px rgba(15, 23, 42, 0.08);
      border: 1px solid #e2e8f0;
      overflow: hidden;
    }
    .banner {
      background: #0f172a;
      color: #ffffff;
      padding: 24px 28px;
      display: flex;
      align-items: center;
      justify-content: space-between;
      flex-wrap: wrap;
      gap: 12px;
    }
    .square-logo {
      display: flex;
      align-items: center;
      gap: 10px;
      font-weight: 700;
      font-size: 18px;
      letter-spacing: -0.02em;
    }
    .square-box {
      width: 28px;
      height: 28px;
      border: 3px solid #ffffff;
      border-radius: 6px;
      display: flex;
      align-items: center;
      justify-content: center;
    }
    .square-dot {
      width: 10px;
      height: 10px;
      background: #ffffff;
      border-radius: 2px;
    }
    .badge {
      padding: 5px 12px;
      border-radius: 999px;
      font-size: 11px;
      font-weight: 700;
      text-transform: uppercase;
      letter-spacing: 0.05em;
    }
    .badge-paid { background: #10b981; color: #ffffff; }
    .badge-partial { background: #f59e0b; color: #0f172a; }
    .badge-unpaid { background: #38bdf8; color: #0f172a; }
    .sim-notice {
      background: #fffbeb;
      border-bottom: 1px solid #fde68a;
      color: #92400e;
      padding: 12px 28px;
      font-size: 12px;
      line-height: 1.5;
    }
    .content { padding: 28px; }
    .amount-box {
      text-align: center;
      padding: 20px;
      background: #f8fafc;
      border: 1px solid #e2e8f0;
      border-radius: 12px;
      margin-bottom: 24px;
    }
    .btn {
      display: inline-flex;
      align-items: center;
      justify-content: center;
      width: 100%;
      padding: 14px 20px;
      border-radius: 10px;
      font-size: 14px;
      font-weight: 700;
      cursor: pointer;
      border: none;
      transition: all 0.15s ease;
      margin-bottom: 10px;
    }
    .btn-primary {
      background: #006aff;
      color: #ffffff;
    }
    .btn-primary:hover { background: #0055cc; }
    .btn-secondary {
      background: #0f172a;
      color: #ffffff;
    }
    .btn-secondary:hover { background: #1e293b; }
    .btn:disabled {
      opacity: 0.5;
      cursor: not-allowed;
    }
    .meta-grid {
      display: grid;
      grid-template-columns: 1fr 1fr;
      gap: 12px;
      margin-bottom: 24px;
      font-size: 13px;
    }
    .meta-card {
      padding: 12px;
      background: #f8fafc;
      border-radius: 8px;
      border: 1px solid #e2e8f0;
    }
    .meta-label {
      font-size: 11px;
      text-transform: uppercase;
      color: #64748b;
      font-weight: 700;
      margin-bottom: 4px;
    }
  </style>
</head>
<body>
  <div class="container">
    <div class="banner">
      <div class="square-logo">
        <div class="square-box"><div class="square-dot"></div></div>
        <span>Square Invoices · ${escapeHtml(truckName)}</span>
      </div>
      <span id="statusBadge" class="badge ${
        rawStatus === 'PAID' ? 'badge-paid' : rawStatus === 'PARTIALLY_PAID' ? 'badge-partial' : 'badge-unpaid'
      }">${escapeHtml(rawStatus)}</span>
    </div>
    <div class="sim-notice">
      <strong>Square Sandbox Hosted Invoice Preview (${escapeHtml(rawId)})</strong> — This invoice was generated in Sandbox Simulation Mode. To generate live <code>squareup.com</code> hosted invoices, verify your Square Sandbox/Production Access Token in <strong>Owner Portal → Square Setup</strong> and click <strong>Re-Sync to Square</strong> on the invoice.
    </div>
    <div class="content">
      <div class="amount-box">
        <div style="font-size: 12px; text-transform: uppercase; color: #64748b; font-weight: 700; letter-spacing: 0.05em;">
          Invoice ${escapeHtml(invoiceNumber)} Balance Due
        </div>
        <div id="balanceDisplay" style="font-size: 36px; font-weight: 800; color: #0f172a; margin: 6px 0; font-family: monospace;">
          $${(rawStatus === 'PAID' ? 0 : balanceDueAmount).toFixed(2)}
        </div>
        <div style="font-size: 13px; color: #475569;">
          Total Invoice: <strong>$${totalAmount.toFixed(2)}</strong> · 50% Deposit: <strong>$${depositAmount.toFixed(2)}</strong>
        </div>
      </div>

      <div id="paymentActions" style="${rawStatus === 'PAID' || !allowSimulationUi ? 'display:none;' : ''}">
        ${
          rawStatus !== 'PARTIALLY_PAID' && depositAmount > 0 && depositAmount < totalAmount
            ? `<button class="btn btn-primary" onclick="processPayment('deposit')">Pay 50% Deposit Now ($${depositAmount.toFixed(2)})</button>`
            : ''
        }
        <button class="btn btn-secondary" onclick="processPayment('full')">
          Pay ${rawStatus === 'PARTIALLY_PAID' ? 'Remaining Balance' : 'Full Invoice Amount'} ($${balanceDueAmount.toFixed(2)})
        </button>
      </div>

      <div id="paidConfirmation" style="${
        rawStatus === 'PAID' || rawStatus === 'PARTIALLY_PAID' ? 'display:block;' : 'display:none;'
      }; padding: 16px; background: #ecfdf5; border: 1px solid #a7f3d0; border-radius: 10px; color: #065f46; text-align: center; font-weight: 600; margin-bottom: 20px;">
        <div>✅ ${rawStatus === 'PAID' ? 'Payment Receipt — Paid in Full' : 'Deposit Payment Receipt — Deposit Paid'}</div>
        <div style="font-size: 13px; margin-top: 6px; font-weight: 700;">
          Amount Paid: $${(rawStatus === 'PAID' ? totalAmount : depositAmount).toFixed(2)} · Date Paid: ${escapeHtml(
            new Date(
              firestoreInvoice?.paidInFullAt ||
              firestoreInvoice?.paidAt ||
              firestoreInvoice?.depositPaidAt ||
              record?.updatedAt ||
              new Date().toISOString()
            ).toLocaleDateString('en-US', { year: 'numeric', month: 'short', day: 'numeric' })
          )}
        </div>
      </div>

      <div class="meta-grid">
        <div class="meta-card">
          <div class="meta-label">Billed To</div>
          <div style="font-weight: 600;">${escapeHtml(clientName)}</div>
          <div style="color: #475569; font-size: 12px;">${escapeHtml(clientEmail)}</div>
        </div>
        <div class="meta-card">
          <div class="meta-label">Event Details</div>
          <div style="font-weight: 600;">Date: ${escapeHtml(eventDate)}</div>
          <div style="color: #475569; font-size: 12px;">${escapeHtml(eventAddress)}</div>
        </div>
      </div>

      <table style="width: 100%; border-collapse: collapse; margin-bottom: 16px;">
        <thead>
          <tr style="border-bottom: 2px solid #cbd5e1;">
            <th style="text-align: left; padding-bottom: 8px; font-size: 11px; text-transform: uppercase; color: #64748b;">Description</th>
            <th style="text-align: right; padding-bottom: 8px; font-size: 11px; text-transform: uppercase; color: #64748b;">Amount</th>
          </tr>
        </thead>
        <tbody>
          ${lineItemsHtml}
        </tbody>
      </table>

      <div style="border-top: 2px solid #e2e8f0; padding-top: 12px; font-size: 14px;">
        <div style="display: flex; justify-content: space-between; margin-bottom: 6px; color: #475569;">
          <span>Subtotal</span>
          <span style="font-family: monospace;">$${subtotalAmount.toFixed(2)}</span>
        </div>
        <div style="display: flex; justify-content: space-between; margin-bottom: 6px; color: #475569;">
          <span>${escapeHtml(taxJurisdictionName)} (${taxRatePct.toFixed(2)}%)</span>
          <span style="font-family: monospace;">$${taxAmount.toFixed(2)}</span>
        </div>
        <div style="display: flex; justify-content: space-between; margin-top: 10px; padding-top: 10px; border-top: 1px solid #cbd5e1; font-weight: 800; font-size: 16px;">
          <span>Total</span>
          <span style="font-family: monospace;">$${totalAmount.toFixed(2)}</span>
        </div>
      </div>
    </div>
  </div>

  <script>
    async function processPayment(paymentType) {
      const buttons = document.querySelectorAll('button');
      buttons.forEach(b => b.disabled = true);
      try {
        const res = await fetch('/api/square/simulate-payment', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            invoiceId: ${safeJsonForScript(invoiceId)},
            squareInvoiceId: ${safeJsonForScript(rawId)},
            paymentType
          })
        });
        const data = await res.json();
        if (res.ok && data.success) {
          window.location.reload();
        } else {
          alert('Payment error: ' + (data.error || 'Unable to process payment'));
          buttons.forEach(b => b.disabled = false);
        }
      } catch (err) {
        alert('Network error processing payment');
        buttons.forEach(b => b.disabled = false);
      }
    }
  </script>
</body>
</html>`;

    res.setHeader('Content-Type', 'text/html; charset=utf-8');
    return res.status(200).send(html);
  } catch (err: any) {
    console.error('Error in handleSquareHostedCheckoutPage:', err);
    return res.status(500).send('Error loading Square invoice checkout page.');
  }
}

