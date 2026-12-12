import { 
  collection, 
  doc, 
  getDocs, 
  getDoc, 
  setDoc, 
  updateDoc, 
  deleteDoc,
  serverTimestamp 
} from 'firebase/firestore';
import { db } from '../firebase';
import { OperatingZone, TenantCorporateIdentity } from '../types';

const ZONES_COLLECTION = 'operatingZones';
const SETTINGS_COLLECTION = 'platformSettings';
const CORPORATE_IDENTITY_DOC = 'corporateIdentity';

const LOCAL_ZONES_KEY = 'foodtruck_operating_zones_cache';
const LOCAL_IDENTITY_KEY = 'foodtruck_corporate_identity_cache';

export const DEFAULT_CORPORATE_IDENTITY: TenantCorporateIdentity = {
  legalEntityName: '',
  brandDisplayName: '',
  tagline: 'Licensed & Permitted Mobile Catering',
  streetAddress: '',
  city: 'Bellevue',
  state: 'WA',
  zipCode: '98004',
  phone: '',
  email: '',
  website: '',
  taxIdUbi: '',
  invoiceTermsNotes: 'Standard mobile catering agreement. Terms are subject to local park, municipal and health permits. Cancellations within 72 hours of scheduled service time forfeit the initial reservation deposit.'
};

export const INITIAL_OPERATING_ZONES: OperatingZone[] = [
  {
    id: 'zone-downtown-bellevue',
    name: 'Downtown Bellevue & Tech Core',
    county: 'King County',
    state: 'WA',
    status: 'active',
    description: 'Urban high-density tech corridor, corporate campuses, Meydenbauer Bay.',
    taxCodes: ['1704'],
    defaultTaxRatePct: 10.1,
    centerLat: 47.6101,
    centerLng: -122.2015,
    priorityOrder: 1
  },
  {
    id: 'zone-redmond-marymoor',
    name: 'Redmond & Overlake Innovation Zone',
    county: 'King County',
    state: 'WA',
    status: 'active',
    description: 'Microsoft campus core, Marymoor Park events, Willows tech corridor.',
    taxCodes: ['1724'],
    defaultTaxRatePct: 10.4,
    centerLat: 47.6740,
    centerLng: -122.1215,
    priorityOrder: 2
  },
  {
    id: 'zone-seattle-slu',
    name: 'Seattle Metro & South Lake Union',
    county: 'King County',
    state: 'WA',
    status: 'active',
    description: 'Seattle biotech district, downtown financial core, and waterfront plazas.',
    taxCodes: ['1726'],
    defaultTaxRatePct: 10.35,
    centerLat: 47.6205,
    centerLng: -122.3493,
    priorityOrder: 3
  },
  {
    id: 'zone-kent-valley',
    name: 'Kent Valley Industrial & Commercial Center',
    county: 'King County',
    state: 'WA',
    status: 'active',
    description: 'Distribution centers, manufacturing hubs, and ShoWare Center.',
    taxCodes: ['1715'],
    defaultTaxRatePct: 10.4,
    centerLat: 47.3809,
    centerLng: -122.2348,
    priorityOrder: 4
  },
  {
    id: 'zone-tacoma-pierce',
    name: 'Tacoma & Pierce County Urban Center',
    county: 'Pierce County',
    state: 'WA',
    status: 'active',
    description: 'Downtown Pacific Ave, Museum District, Port of Tacoma.',
    taxCodes: ['2717'],
    defaultTaxRatePct: 10.3,
    centerLat: 47.2529,
    centerLng: -122.4443,
    priorityOrder: 5
  }
];

class PlatformSettingsService {
  // ----------------------------------------------------
  // 1. CORPORATE IDENTITY & WHITE-LABELING CMS
  // ----------------------------------------------------
  async getCorporateIdentity(): Promise<TenantCorporateIdentity> {
    try {
      const docRef = doc(db, SETTINGS_COLLECTION, CORPORATE_IDENTITY_DOC);
      const snapshot = await getDoc(docRef);
      if (snapshot.exists()) {
        const data = snapshot.data() as TenantCorporateIdentity;
        localStorage.setItem(LOCAL_IDENTITY_KEY, JSON.stringify(data));
        return { ...DEFAULT_CORPORATE_IDENTITY, ...data };
      }
    } catch (err) {
      console.warn('Could not read corporate identity from Firestore, falling back to cache:', err);
    }

    try {
      const cached = localStorage.getItem(LOCAL_IDENTITY_KEY);
      if (cached) {
        return { ...DEFAULT_CORPORATE_IDENTITY, ...JSON.parse(cached) };
      }
    } catch (e) {
      // ignore
    }

    return DEFAULT_CORPORATE_IDENTITY;
  }

  async updateCorporateIdentity(identity: Partial<TenantCorporateIdentity>): Promise<TenantCorporateIdentity> {
    const current = await this.getCorporateIdentity();
    const updated: TenantCorporateIdentity = {
      ...current,
      ...identity,
      updatedAt: new Date().toISOString()
    };

    localStorage.setItem(LOCAL_IDENTITY_KEY, JSON.stringify(updated));

    try {
      const docRef = doc(db, SETTINGS_COLLECTION, CORPORATE_IDENTITY_DOC);
      await setDoc(docRef, { ...updated, serverUpdatedAt: serverTimestamp() }, { merge: true });
    } catch (err) {
      console.warn('Could not persist corporate identity to Firestore:', err);
    }

    return updated;
  }

  // ----------------------------------------------------
  // 2. REGIONAL SUB-MARKETS & OPERATING ZONES CRUD
  // ----------------------------------------------------
  async getOperatingZones(): Promise<OperatingZone[]> {
    try {
      const colRef = collection(db, ZONES_COLLECTION);
      const snapshot = await getDocs(colRef);
      if (!snapshot.empty) {
        const items = snapshot.docs.map(d => ({ ...d.data(), id: d.id } as OperatingZone));
        items.sort((a, b) => (a.priorityOrder || 99) - (b.priorityOrder || 99));
        localStorage.setItem(LOCAL_ZONES_KEY, JSON.stringify(items));
        return items;
      }
    } catch (err) {
      console.warn('Could not fetch operating zones from Firestore, using local cache/seed:', err);
    }

    try {
      const cached = localStorage.getItem(LOCAL_ZONES_KEY);
      if (cached) {
        const parsed = JSON.parse(cached);
        if (Array.isArray(parsed) && parsed.length > 0) return parsed;
      }
    } catch (e) {
      // ignore
    }

    // Seed defaults
    localStorage.setItem(LOCAL_ZONES_KEY, JSON.stringify(INITIAL_OPERATING_ZONES));
    return INITIAL_OPERATING_ZONES;
  }

  async createOperatingZone(zoneData: Omit<OperatingZone, 'id'>): Promise<OperatingZone> {
    const id = `zone-${Date.now()}`;
    const newZone: OperatingZone = {
      ...zoneData,
      id,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString()
    };

    const current = await this.getOperatingZones();
    const updated = [...current, newZone];
    localStorage.setItem(LOCAL_ZONES_KEY, JSON.stringify(updated));

    try {
      const docRef = doc(db, ZONES_COLLECTION, id);
      await setDoc(docRef, { ...newZone, serverCreatedAt: serverTimestamp() });
    } catch (err) {
      console.warn('Could not save new zone to Firestore:', err);
    }

    return newZone;
  }

  async updateOperatingZone(id: string, updates: Partial<OperatingZone>): Promise<OperatingZone> {
    const current = await this.getOperatingZones();
    const existingIndex = current.findIndex(z => z.id === id);
    if (existingIndex === -1) {
      throw new Error(`Zone ${id} not found.`);
    }

    const updatedZone: OperatingZone = {
      ...current[existingIndex],
      ...updates,
      updatedAt: new Date().toISOString()
    };

    current[existingIndex] = updatedZone;
    localStorage.setItem(LOCAL_ZONES_KEY, JSON.stringify(current));

    try {
      const docRef = doc(db, ZONES_COLLECTION, id);
      await updateDoc(docRef, { ...updates, serverUpdatedAt: serverTimestamp() });
    } catch (err) {
      console.warn('Could not update zone in Firestore:', err);
    }

    return updatedZone;
  }

  async deleteOperatingZone(id: string): Promise<void> {
    const current = await this.getOperatingZones();
    const filtered = current.filter(z => z.id !== id);
    localStorage.setItem(LOCAL_ZONES_KEY, JSON.stringify(filtered));

    try {
      const docRef = doc(db, ZONES_COLLECTION, id);
      await deleteDoc(docRef);
    } catch (err) {
      console.warn('Could not delete zone from Firestore:', err);
    }
  }

  // ----------------------------------------------------
  // 3. PLATFORM DYNAMIC PRICING POLICY & BREAKDOWN DISPLAY
  // ----------------------------------------------------
  async getPricingPolicy(): Promise<PlatformPricingPolicy> {
    const LOCAL_POLICY_KEY = 'foodtruck_pricing_policy_cache';
    const PRICING_POLICY_DOC = 'pricingPolicy';

    try {
      const docRef = doc(db, SETTINGS_COLLECTION, PRICING_POLICY_DOC);
      const snapshot = await getDoc(docRef);
      if (snapshot.exists()) {
        const data = snapshot.data() as PlatformPricingPolicy;
        localStorage.setItem(LOCAL_POLICY_KEY, JSON.stringify(data));
        return { ...DEFAULT_PRICING_POLICY, ...data };
      }
    } catch (err) {
      console.warn('Could not read pricing policy from Firestore, falling back to cache:', err);
    }

    try {
      const cached = localStorage.getItem(LOCAL_POLICY_KEY);
      if (cached) {
        return { ...DEFAULT_PRICING_POLICY, ...JSON.parse(cached) };
      }
    } catch (e) {
      // ignore
    }

    return DEFAULT_PRICING_POLICY;
  }

  async updatePricingPolicy(updates: Partial<PlatformPricingPolicy>): Promise<PlatformPricingPolicy> {
    const LOCAL_POLICY_KEY = 'foodtruck_pricing_policy_cache';
    const PRICING_POLICY_DOC = 'pricingPolicy';

    const current = await this.getPricingPolicy();
    const updated: PlatformPricingPolicy = {
      ...current,
      ...updates,
      updatedAt: new Date().toISOString()
    };

    localStorage.setItem(LOCAL_POLICY_KEY, JSON.stringify(updated));

    try {
      const docRef = doc(db, SETTINGS_COLLECTION, PRICING_POLICY_DOC);
      await setDoc(docRef, { ...updated, serverUpdatedAt: serverTimestamp() }, { merge: true });
    } catch (err) {
      console.warn('Could not persist pricing policy to Firestore:', err);
    }

    return updated;
  }
}

export interface PlatformPricingPolicy {
  showItemizedPricingBreakdown: boolean;
  defaultPricingMode: 'dynamic' | 'fixed_override';
  allowTruckOperatorsToViewCalculationSteps: boolean;
  updatedAt?: string;
}

export const DEFAULT_PRICING_POLICY: PlatformPricingPolicy = {
  showItemizedPricingBreakdown: false, // Default to option 2 (final calculated amount only)
  defaultPricingMode: 'dynamic',
  allowTruckOperatorsToViewCalculationSteps: true
};

export const platformSettingsService = new PlatformSettingsService();
