import { 
  ComplianceAuditLog, 
  TruckPermitRecord, 
  SiteIncidentReport, 
  LocationComplianceRules,
  LocationOrdinance,
  TruckComplianceDocument,
  ComplianceDocType,
  DocumentStatus,
  AuditCheckItem,
  Location,
  Schedule,
  Truck
} from '../types';

const AUDITS_STORAGE_KEY = 'bellevue_compliance_audits_v1';
const PERMITS_STORAGE_KEY = 'bellevue_compliance_permits_v1';
const INCIDENTS_STORAGE_KEY = 'bellevue_compliance_incidents_v1';
const RULES_STORAGE_KEY = 'bellevue_compliance_rules_v1';
const ORDINANCES_STORAGE_KEY = 'bellevue_compliance_ordinances_v1';
const DOCUMENTS_STORAGE_KEY = 'bellevue_compliance_documents_v1';

export const DEFAULT_AUDIT_CHECKLIST_TEMPLATE: Omit<AuditCheckItem, 'status' | 'notes'>[] = [
  {
    id: 'handwash_temp',
    label: 'Handwashing Sink Water Temperature (min 100°F with warm running water & soap/paper towels)',
    category: 'health'
  },
  {
    id: 'cold_holding',
    label: 'Cold Storage Food Temperature (all meats, dairy & prepped foods held at ≤ 41°F)',
    category: 'health'
  },
  {
    id: 'fire_extinguisher',
    label: 'Class K Fire Extinguisher on Board (valid annual inspection tag & within reach of cookline)',
    category: 'fire'
  },
  {
    id: 'grease_containment',
    label: 'Heavy-Duty Grease Mat Deployed (under fryer/griddle vents to protect porous pavers)',
    category: 'environmental'
  },
  {
    id: 'wheel_chocks',
    label: 'Dual Wheel Chocks Positioned (level wheel immobilization on designated parking pad)',
    category: 'fire'
  },
  {
    id: 'electrical_cable',
    label: 'Electrical Pedestal Cord (heavy-duty SOOW cord, no daisy-chained extension cables)',
    category: 'electrical'
  },
  {
    id: 'waste_containment',
    label: 'Graywater & Solid Waste (closed containment valves, no on-site storm drain discharge)',
    category: 'environmental'
  }
];

export function computeDocumentStatus(expirationDateStr?: string): {
  status: DocumentStatus;
  daysRemaining: number;
} {
  if (!expirationDateStr) {
    return { status: 'expired', daysRemaining: -9999 };
  }
  const [year, month, day] = expirationDateStr.split('-').map(Number);
  if (!year || !month || !day) {
    return { status: 'expired', daysRemaining: -9999 };
  }
  const expDate = new Date(year, month - 1, day, 23, 59, 59);
  const now = new Date();
  now.setHours(0, 0, 0, 0);

  const diffTime = expDate.getTime() - now.getTime();
  const daysRemaining = Math.ceil(diffTime / (1000 * 60 * 60 * 24));

  if (daysRemaining < 0) {
    return { status: 'expired', daysRemaining };
  }
  if (daysRemaining <= 30) {
    return { status: 'expiring_soon', daysRemaining };
  }
  return { status: 'active', daysRemaining };
}

class ComplianceService {
  // ================= 1. AUDIT LOGS =================
  async getAuditLogs(): Promise<ComplianceAuditLog[]> {
    try {
      const stored = localStorage.getItem(AUDITS_STORAGE_KEY);
      if (stored) {
        return JSON.parse(stored);
      }
    } catch (e) {
      console.warn('Failed to parse audit logs from storage:', e);
    }
    return [];
  }

  async saveAuditLog(log: Omit<ComplianceAuditLog, 'id' | 'createdAt'> & { id?: string }): Promise<ComplianceAuditLog> {
    const logs = await this.getAuditLogs();
    const newLog: ComplianceAuditLog = {
      ...log,
      id: log.id || `audit_${Date.now()}_${Math.random().toString(36).substr(2, 6)}`,
      createdAt: new Date().toISOString()
    };

    const existingIndex = logs.findIndex(l => l.id === newLog.id);
    if (existingIndex >= 0) {
      logs[existingIndex] = newLog;
    } else {
      logs.unshift(newLog);
    }

    localStorage.setItem(AUDITS_STORAGE_KEY, JSON.stringify(logs));
    return newLog;
  }

  async deleteAuditLog(id: string): Promise<void> {
    const logs = await this.getAuditLogs();
    const filtered = logs.filter(l => l.id !== id);
    localStorage.setItem(AUDITS_STORAGE_KEY, JSON.stringify(filtered));
  }

  // ================= 2. PERMIT & INSURANCE RECORDS =================
  async getPermitRecords(knownTrucks: Truck[] = []): Promise<Record<string, TruckPermitRecord>> {
    let records: Record<string, TruckPermitRecord> = {};
    try {
      const stored = localStorage.getItem(PERMITS_STORAGE_KEY);
      if (stored) {
        records = JSON.parse(stored);
      }
    } catch (e) {
      console.warn('Failed to parse permits from storage:', e);
    }

    // Ensure all known trucks have an entry (with realistic defaults)
    let updated = false;
    for (const truck of knownTrucks) {
      if (!records[truck.id]) {
        const today = new Date();
        const nextYear = new Date(today.getFullYear() + 1, today.getMonth(), 15).toISOString().split('T')[0];
        const randomNum = Math.floor(10000 + Math.random() * 90000);

        records[truck.id] = {
          truckId: truck.id,
          truckName: truck.name,
          kingCountyPermitNo: `KC-MFU-${randomNum}`,
          kingCountyExpiry: nextYear,
          bellevueFirePermitNo: `BFD-MFV-${randomNum + 312}`,
          bellevueFireExpiry: nextYear,
          waLiInsigniaNo: `WA-L&I-MF-${randomNum - 1200}`,
          insuranceCarrier: 'Northwest Hospitality Mutual',
          insurancePolicyNo: `POL-WA-${randomNum * 2}`,
          insuranceExpiry: nextYear,
          insuranceMinLiabilityCoverage: 2000000,
          commissaryKitchenName: 'Eastside Commissary Kitchens LLC',
          commissaryAddress: '12400 NE 8th St, Bellevue, WA 98005',
          isCompliant: true,
          updatedAt: new Date().toISOString()
        };
        updated = true;
      }
    }

    if (updated) {
      localStorage.setItem(PERMITS_STORAGE_KEY, JSON.stringify(records));
    }

    return records;
  }

  async savePermitRecord(record: TruckPermitRecord): Promise<void> {
    const records = await this.getPermitRecords();
    records[record.truckId] = {
      ...record,
      updatedAt: new Date().toISOString()
    };
    localStorage.setItem(PERMITS_STORAGE_KEY, JSON.stringify(records));
  }

  // ================= 3. INCIDENT & INFRACTION REPORTS =================
  async getIncidents(): Promise<SiteIncidentReport[]> {
    try {
      const stored = localStorage.getItem(INCIDENTS_STORAGE_KEY);
      if (stored) {
        return JSON.parse(stored);
      }
    } catch (e) {
      console.warn('Failed to parse incidents from storage:', e);
    }
    return [];
  }

  async createIncident(incident: Omit<SiteIncidentReport, 'id' | 'createdAt'>): Promise<SiteIncidentReport> {
    const incidents = await this.getIncidents();
    const newIncident: SiteIncidentReport = {
      ...incident,
      id: `inc_${Date.now()}_${Math.random().toString(36).substr(2, 6)}`,
      createdAt: new Date().toISOString()
    };
    incidents.unshift(newIncident);
    localStorage.setItem(INCIDENTS_STORAGE_KEY, JSON.stringify(incidents));
    return newIncident;
  }

  async updateIncident(id: string, updates: Partial<SiteIncidentReport>): Promise<SiteIncidentReport | null> {
    const incidents = await this.getIncidents();
    const idx = incidents.findIndex(i => i.id === id);
    if (idx === -1) return null;

    incidents[idx] = {
      ...incidents[idx],
      ...updates
    };

    localStorage.setItem(INCIDENTS_STORAGE_KEY, JSON.stringify(incidents));
    return incidents[idx];
  }

  async deleteIncident(id: string): Promise<boolean> {
    const incidents = await this.getIncidents();
    const filtered = incidents.filter(i => i.id !== id);
    localStorage.setItem(INCIDENTS_STORAGE_KEY, JSON.stringify(filtered));
    return true;
  }

  // ================= 4. LOCATION ORDINANCES (CRUD) =================
  async getOrdinances(): Promise<LocationOrdinance[]> {
    try {
      const stored = localStorage.getItem(ORDINANCES_STORAGE_KEY);
      if (stored) {
        return JSON.parse(stored);
      }
    } catch (e) {
      console.warn('Failed to parse ordinances:', e);
    }
    return [];
  }

  async saveOrdinance(ord: Omit<LocationOrdinance, 'id' | 'lastUpdated'> & { id?: string }): Promise<LocationOrdinance> {
    const ordinances = await this.getOrdinances();
    const newOrdinance: LocationOrdinance = {
      ...ord,
      id: ord.id || `ord_${Date.now()}_${Math.random().toString(36).substr(2, 6)}`,
      lastUpdated: new Date().toISOString()
    };

    const existingIndex = ordinances.findIndex(o => o.id === newOrdinance.id);
    if (existingIndex >= 0) {
      ordinances[existingIndex] = newOrdinance;
    } else {
      ordinances.unshift(newOrdinance);
    }

    localStorage.setItem(ORDINANCES_STORAGE_KEY, JSON.stringify(ordinances));
    return newOrdinance;
  }

  async deleteOrdinance(id: string): Promise<boolean> {
    const ordinances = await this.getOrdinances();
    const filtered = ordinances.filter(o => o.id !== id);
    localStorage.setItem(ORDINANCES_STORAGE_KEY, JSON.stringify(filtered));
    return true;
  }

  // ================= 5. TRUCK DOCUMENT VAULT =================
  async getTruckDocuments(truckId?: string): Promise<TruckComplianceDocument[]> {
    try {
      const stored = localStorage.getItem(DOCUMENTS_STORAGE_KEY);
      let docs: TruckComplianceDocument[] = stored ? JSON.parse(stored) : [];
      
      // Compute real-time status and days remaining
      docs = docs.map(doc => {
        const computed = computeDocumentStatus(doc.expirationDate);
        return {
          ...doc,
          status: computed.status,
          daysUntilExpiration: computed.daysRemaining
        };
      });

      if (truckId) {
        return docs.filter(d => d.truckId === truckId);
      }
      return docs;
    } catch (e) {
      console.warn('Failed to parse compliance documents:', e);
      return [];
    }
  }

  async saveTruckDocument(doc: Omit<TruckComplianceDocument, 'id' | 'uploadDate' | 'status' | 'daysUntilExpiration'> & { id?: string }): Promise<TruckComplianceDocument> {
    const allDocs = await this.getTruckDocuments();
    const computed = computeDocumentStatus(doc.expirationDate);

    const newDoc: TruckComplianceDocument = {
      ...doc,
      id: doc.id || `doc_${Date.now()}_${Math.random().toString(36).substr(2, 6)}`,
      uploadDate: new Date().toISOString(),
      status: computed.status,
      daysUntilExpiration: computed.daysRemaining
    };

    // Remove any previous document of the same type for this truck to maintain 1 active per type
    const filtered = allDocs.filter(d => !(d.truckId === newDoc.truckId && d.documentType === newDoc.documentType && d.id !== newDoc.id));
    
    const existingIndex = filtered.findIndex(d => d.id === newDoc.id);
    if (existingIndex >= 0) {
      filtered[existingIndex] = newDoc;
    } else {
      filtered.unshift(newDoc);
    }

    localStorage.setItem(DOCUMENTS_STORAGE_KEY, JSON.stringify(filtered));
    return newDoc;
  }

  async deleteTruckDocument(docId: string): Promise<boolean> {
    const allDocs = await this.getTruckDocuments();
    const filtered = allDocs.filter(d => d.id !== docId);
    localStorage.setItem(DOCUMENTS_STORAGE_KEY, JSON.stringify(filtered));
    return true;
  }

  // ================= 6. LOCATION-SPECIFIC RULES & ORDINANCES =================
  async getLocationRules(locationId: string, location?: Location): Promise<LocationComplianceRules> {
    let allRules: Record<string, LocationComplianceRules> = {};
    try {
      const stored = localStorage.getItem(RULES_STORAGE_KEY);
      if (stored) {
        allRules = JSON.parse(stored);
      }
    } catch (e) {
      console.warn('Failed to parse rules from storage:', e);
    }

    if (allRules[locationId]) {
      return allRules[locationId];
    }

    const isWaterfrontOrPark = location?.name.toLowerCase().includes('park') || location?.name.toLowerCase().includes('bay');
    const defaultRule: LocationComplianceRules = {
      locationId,
      maxDecibelDBA: isWaterfrontOrPark ? 60 : 68,
      powerMandate: (location?.has50AmpPower || location?.has30AmpPower) ? 'shore_power_only' : 'inverter_generator_allowed',
      ingressDeadlineMinutes: 30,
      curfewTime: isWaterfrontOrPark ? '20:30' : '21:30',
      greaseDisposalAllowedOnSite: false,
      graywaterDisposalAllowedOnSite: false,
      requiresClassKExtinguisher: true,
      requiresGreaseMat: true,
      requiresWheelChocks: true,
      emergencyContactName: location?.contactName || 'City of Bellevue Site Operations',
      emergencyContactPhone: location?.contactPhone || '(425) 452-6800',
      specialInstructions: location?.complianceNotes || 'Mandatory on-site check-in with site coordinator upon arrival. Strictly no grease or greywater dumping into municipal catch basins.'
    };

    allRules[locationId] = defaultRule;
    localStorage.setItem(RULES_STORAGE_KEY, JSON.stringify(allRules));
    return defaultRule;
  }

  async saveLocationRules(rules: LocationComplianceRules): Promise<void> {
    let allRules: Record<string, LocationComplianceRules> = {};
    try {
      const stored = localStorage.getItem(RULES_STORAGE_KEY);
      if (stored) {
        allRules = JSON.parse(stored);
      }
    } catch (e) {
      console.warn('Failed to read rules before saving:', e);
    }

    allRules[rules.locationId] = rules;
    localStorage.setItem(RULES_STORAGE_KEY, JSON.stringify(allRules));
  }

  // ================= 7. SEED INITIAL SAMPLE DATA =================
  async seedInitialComplianceDemo(trucks: Truck[], locations: Location[]): Promise<void> {
    const existingAudits = await this.getAuditLogs();
    const todayStr = new Date().toISOString().split('T')[0];

    // Seed audits if empty
    if (existingAudits.length === 0 && trucks.length > 0 && locations.length > 0) {
      const t1 = trucks[0];
      const loc1 = locations[0];
      const sampleAudits: ComplianceAuditLog[] = [
        {
          id: `audit_demo_1`,
          date: todayStr,
          time: '10:45',
          locationId: loc1.id,
          locationName: loc1.name,
          truckId: t1.id,
          truckName: t1.name,
          spotNumber: 1,
          inspectorName: 'Marcus Vance (Bellevue Site Lead)',
          overallResult: 'passed',
          handwashTempF: 104,
          coldHoldingTempF: 38,
          decibelReadingDBA: 56,
          fireExtinguisherTagDate: '2026-05-12',
          generalNotes: 'Pristine setup. Grease mat securely anchored and shore power hooked up without issue.',
          checklist: DEFAULT_AUDIT_CHECKLIST_TEMPLATE.map(item => ({
            ...item,
            status: 'pass',
            notes: 'Inspected and verified.'
          })),
          createdAt: new Date().toISOString()
        }
      ];

      if (trucks.length > 1) {
        const t2 = trucks[1];
        sampleAudits.push({
          id: `audit_demo_2`,
          date: todayStr,
          time: '11:10',
          locationId: loc1.id,
          locationName: loc1.name,
          truckId: t2.id,
          truckName: t2.name,
          spotNumber: 2,
          inspectorName: 'Marcus Vance (Bellevue Site Lead)',
          overallResult: 'conditional_pass',
          handwashTempF: 101,
          coldHoldingTempF: 40,
          decibelReadingDBA: 62,
          fireExtinguisherTagDate: '2026-04-18',
          generalNotes: 'Sound level slightly elevated at 62 dBA during exhaust ramp-up. Reminded operator of 60 dBA quiet zone mandate.',
          checklist: DEFAULT_AUDIT_CHECKLIST_TEMPLATE.map(item => ({
            ...item,
            status: item.id === 'electrical_cable' ? 'warning' : 'pass',
            notes: item.id === 'electrical_cable' ? 'Cord placed across walkway was secured with cable ramp.' : 'Pass.'
          })),
          createdAt: new Date().toISOString()
        });
      }

      localStorage.setItem(AUDITS_STORAGE_KEY, JSON.stringify(sampleAudits));
    }

    // Seed sample incidents / infractions if empty
    const existingIncidents = await this.getIncidents();
    if (existingIncidents.length === 0 && locations.length > 0 && trucks.length > 0) {
      const sampleIncs: SiteIncidentReport[] = [
        {
          id: 'inc_sample_1',
          locationId: locations[0].id,
          locationName: locations[0].name,
          truckId: trucks[0].id,
          truckName: trucks[0].name,
          date: todayStr,
          time: '13:15',
          category: 'grease_spill',
          title: 'Minor Fryer Oil Drip Contained on Mat',
          description: 'During peak lunch rush, grease overflowed catch tray onto designated heavy-duty containment mat. Zero seepage onto municipal pavers.',
          severity: 'low_warning',
          status: 'remediated',
          reportedBy: 'Site Marshall Johnson',
          remediationAction: 'Operator replaced absorbent pad immediately and sanitized mat surface before checkout.',
          resolvedAt: new Date().toISOString(),
          createdAt: new Date().toISOString()
        },
        {
          id: 'inc_sample_2',
          locationId: locations[0].id,
          locationName: locations[0].name,
          truckId: trucks.length > 1 ? trucks[1].id : trucks[0].id,
          truckName: trucks.length > 1 ? trucks[1].name : trucks[0].name,
          date: todayStr,
          time: '11:40',
          category: 'noise_violation',
          title: 'Combustion Generator in Shore Power Bay',
          description: 'Operator activated auxiliary gas generator exceeding 68 dBA in a designated shore-power pedestal stall.',
          severity: 'medium_notice',
          status: 'open',
          reportedBy: 'Bellevue Code Enforcement',
          remediationAction: 'Issue formal notice to switch to 50A pedestal cable.',
          createdAt: new Date().toISOString()
        }
      ];
      localStorage.setItem(INCIDENTS_STORAGE_KEY, JSON.stringify(sampleIncs));
    }

    // Seed initial Ordinances if empty
    const existingOrds = await this.getOrdinances();
    if (existingOrds.length === 0) {
      const sampleOrdinances: LocationOrdinance[] = [
        {
          id: 'ord_bellevue_noise',
          region: 'City of Bellevue',
          locationId: locations[0]?.id || null,
          locationName: locations[0]?.name || 'Bellevue Downtown Hub',
          title: 'Municipal Acoustic Noise Ceiling (BCC 9.18)',
          category: 'noise',
          description: 'Sound emission from mobile food unit generators, refrigeration units, or exhaust hoods shall not exceed 60 dBA in pedestrian plazas and 68 dBA in commercial zones when measured at a distance of 20 feet.',
          penaltyFee: 250.00,
          isActive: true,
          lastUpdated: new Date().toISOString()
        },
        {
          id: 'ord_fire_safety_k',
          region: 'King County Fire Marshal',
          locationId: null,
          locationName: 'All Regional Locations',
          title: 'Class K Fire Extinguisher & Hood Suppression (BCC 23.11)',
          category: 'fire_safety',
          description: 'All food trucks producing grease-laden vapors are required to maintain a current Type I commercial hood suppression system with an active semi-annual inspection tag and an unobstructed Class K 6-liter wet chemical fire extinguisher mounted near the cookline.',
          penaltyFee: 500.00,
          isActive: true,
          lastUpdated: new Date().toISOString()
        },
        {
          id: 'ord_grease_mat',
          region: 'City of Bellevue Parks & Public Works',
          locationId: locations[0]?.id || null,
          locationName: locations[0]?.name || 'Bellevue Downtown Hub',
          title: 'Heavy-Duty Ground Surface Protection & Spill Containment',
          category: 'waste_grease',
          description: 'Operators must deploy high-density grease mats under all cooking appliances and exhaust ports prior to ignition. Any direct oil or graywater discharge into stormwater drainage or public pavers results in immediate suspension.',
          penaltyFee: 1000.00,
          isActive: true,
          lastUpdated: new Date().toISOString()
        }
      ];
      localStorage.setItem(ORDINANCES_STORAGE_KEY, JSON.stringify(sampleOrdinances));
    }

    // Seed initial truck documents if empty
    const existingDocs = await this.getTruckDocuments();
    if (existingDocs.length === 0 && trucks.length > 0) {
      const sampleDocs: TruckComplianceDocument[] = [];
      const today = new Date();

      trucks.forEach((t, idx) => {
        // Doc 1: Food Permit (Active)
        const exp1 = new Date(today.getFullYear() + 1, today.getMonth() + 2, 10).toISOString().split('T')[0];
        sampleDocs.push({
          id: `doc_sample_food_${t.id}`,
          truckId: t.id,
          documentType: 'food_permit',
          documentNumber: `KC-MFU-${92000 + idx * 45}`,
          fileName: `${t.name.replace(/\s+/g, '_')}_KingCounty_Health_Permit_2026.pdf`,
          fileUrl: 'https://images.unsplash.com/photo-1589829545856-d10d557cf95f?w=600&auto=format&fit=crop',
          fileSize: '1.4 MB',
          uploadDate: new Date().toISOString(),
          expirationDate: exp1,
          status: 'active',
          daysUntilExpiration: 420
        });

        // Doc 2: Fire Permit (Expiring soon or active)
        const exp2 = idx === 0 
          ? new Date(today.getTime() + 14 * 24 * 60 * 60 * 1000).toISOString().split('T')[0] // Expiring soon (14 days)
          : new Date(today.getFullYear() + 1, today.getMonth(), 18).toISOString().split('T')[0];
        
        sampleDocs.push({
          id: `doc_sample_fire_${t.id}`,
          truckId: t.id,
          documentType: 'fire_permit',
          documentNumber: `BFD-MFV-${4000 + idx * 21}`,
          fileName: `${t.name.replace(/\s+/g, '_')}_BellevueFire_Inspection_Cert.pdf`,
          fileUrl: 'https://images.unsplash.com/photo-1554224155-8d04cb21cd6c?w=600&auto=format&fit=crop',
          fileSize: '850 KB',
          uploadDate: new Date().toISOString(),
          expirationDate: exp2,
          status: idx === 0 ? 'expiring_soon' : 'active',
          daysUntilExpiration: idx === 0 ? 14 : 365
        });

        // Doc 3: Insurance (Active or expired for testing)
        const exp3 = idx === 1
          ? new Date(today.getTime() - 5 * 24 * 60 * 60 * 1000).toISOString().split('T')[0] // Expired 5 days ago
          : new Date(today.getFullYear() + 1, today.getMonth() + 4, 1).toISOString().split('T')[0];

        sampleDocs.push({
          id: `doc_sample_ins_${t.id}`,
          truckId: t.id,
          documentType: 'insurance',
          documentNumber: `POL-WA-GL-${88100 + idx * 12}`,
          fileName: `${t.name.replace(/\s+/g, '_')}_Acord25_Certificate_Insurance.pdf`,
          fileUrl: 'https://images.unsplash.com/photo-1450133064473-71024230f91b?w=600&auto=format&fit=crop',
          fileSize: '2.1 MB',
          uploadDate: new Date().toISOString(),
          expirationDate: exp3,
          status: idx === 1 ? 'expired' : 'active',
          daysUntilExpiration: idx === 1 ? -5 : 480
        });
      });

      localStorage.setItem(DOCUMENTS_STORAGE_KEY, JSON.stringify(sampleDocs));
    }
  }
}

export const complianceService = new ComplianceService();
