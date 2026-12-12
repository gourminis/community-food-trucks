import React, { useState, useEffect, useMemo } from 'react';
import { 
  ShieldCheck, AlertTriangle, CheckCircle2, Clock, 
  FileText, Calendar, Truck as TruckIcon, MapPin, 
  Plus, Search, Filter, Eye, Edit2, Trash2, Check,
  Copy, Printer, Download, Sparkles, X, ChevronDown, 
  ChevronUp, AlertCircle, Volume2, Zap, Thermometer,
  Flame, ShieldAlert, FileCheck, CheckSquare, Info,
  Phone, User, ArrowRight, RefreshCw, Layers, Table
} from 'lucide-react';
import { 
  ComplianceAuditLog, 
  TruckPermitRecord, 
  SiteIncidentReport, 
  LocationComplianceRules,
  LocationOrdinance,
  TruckComplianceDocument,
  AuditCheckItem,
  AuditItemStatus,
  IncidentSeverity,
  IncidentStatus,
  Location, 
  Schedule, 
  Truck 
} from '../../types';
import { 
  complianceService, 
  DEFAULT_AUDIT_CHECKLIST_TEMPLATE 
} from '../../services/complianceService';
import { useAuth } from '../../firebase';
import { InfractionLogManager } from './InfractionLogManager';
import { OrdinanceEditor } from './OrdinanceEditor';
import { TruckDocumentVault } from './TruckDocumentVault';

interface SiteComplianceManagerProps {
  locations: Location[];
  trucks: Record<string, Truck>;
  schedules: Schedule[];
  onRefreshData?: () => void;
}

export function SiteComplianceManager({
  locations,
  trucks,
  schedules,
  onRefreshData
}: SiteComplianceManagerProps) {
  const { currentUser, isLocationAdmin, isSuperAdmin } = useAuth();
  const canManage = isLocationAdmin || isSuperAdmin;

  // Active Sub-Tab
  const [subTab, setSubTab] = useState<'audits' | 'permits' | 'rules' | 'incidents' | 'inspector'>('audits');
  const [permitViewMode, setPermitViewMode] = useState<'vault' | 'matrix'>('vault');

  // Data states
  const [audits, setAudits] = useState<ComplianceAuditLog[]>([]);
  const [permits, setPermits] = useState<Record<string, TruckPermitRecord>>({});
  const [incidents, setIncidents] = useState<SiteIncidentReport[]>([]);
  const [ordinances, setOrdinances] = useState<LocationOrdinance[]>([]);
  const [documents, setDocuments] = useState<TruckComplianceDocument[]>([]);
  const [selectedLocationId, setSelectedLocationId] = useState<string>(() => locations[0]?.id || '');
  const [locationRules, setLocationRules] = useState<LocationComplianceRules | null>(null);
  const [loading, setLoading] = useState(true);

  // Notification feedback
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; message: string } | null>(null);

  // Modals
  const [isAuditModalOpen, setIsAuditModalOpen] = useState(false);
  const [inspectAudit, setInspectAudit] = useState<ComplianceAuditLog | null>(null);
  const [isPermitModalOpen, setIsPermitModalOpen] = useState(false);
  const [editingPermitTruck, setEditingPermitTruck] = useState<Truck | null>(null);

  // Search & Filters
  const [auditSearch, setAuditSearch] = useState('');
  const [permitFilter, setPermitFilter] = useState<'all' | 'compliant' | 'expiring' | 'expired'>('all');

  // Copy state
  const [copiedInspectorSheet, setCopiedInspectorSheet] = useState(false);

  // Today string
  const todayStr = useMemo(() => new Date().toISOString().split('T')[0], []);

  const trucksList = useMemo(() => Object.values(trucks), [trucks]);

  // Load all compliance data
  useEffect(() => {
    loadComplianceData();
  }, [locations, trucks]);

  const loadComplianceData = async () => {
    setLoading(true);
    try {
      // Seed initial sample data if empty
      await complianceService.seedInitialComplianceDemo(trucksList, locations);

      const [loadedAudits, loadedPermits, loadedIncidents, loadedOrds, loadedDocs] = await Promise.all([
        complianceService.getAuditLogs(),
        complianceService.getPermitRecords(trucksList),
        complianceService.getIncidents(),
        complianceService.getOrdinances(),
        complianceService.getTruckDocuments()
      ]);

      setAudits(loadedAudits);
      setPermits(loadedPermits);
      setIncidents(loadedIncidents);
      setOrdinances(loadedOrds);
      setDocuments(loadedDocs);

      if (locations.length > 0) {
        const targetLocId = selectedLocationId || locations[0].id;
        const targetLoc = locations.find(l => l.id === targetLocId);
        const rules = await complianceService.getLocationRules(targetLocId, targetLoc);
        setLocationRules(rules);
      }
    } catch (err: any) {
      console.error('Failed to load compliance data:', err);
      showNotification('error', 'Error loading compliance records: ' + err.message);
    } finally {
      setLoading(false);
    }
  };

  const showNotification = (type: 'success' | 'error', message: string) => {
    setFeedback({ type, message });
    setTimeout(() => setFeedback(null), 4000);
  };

  // Handlers for Module 1: Site Infraction Logs
  const handleDeleteInfraction = async (id: string) => {
    try {
      await complianceService.deleteIncident(id);
      setIncidents(prev => prev.filter(i => i.id !== id));
      showNotification('success', 'Infraction log removed from permanent record.');
    } catch (e: any) {
      showNotification('error', 'Failed to delete infraction: ' + e.message);
    }
  };

  const handleUpdateInfractionStatus = async (id: string, status: IncidentStatus, remediationAction?: string) => {
    try {
      const updated = await complianceService.updateIncident(id, {
        status,
        remediationAction,
        resolvedAt: new Date().toISOString()
      });
      if (updated) {
        setIncidents(prev => prev.map(i => i.id === id ? updated : i));
        showNotification('success', 'Violation marked as resolved.');
      }
    } catch (e: any) {
      showNotification('error', 'Failed to update infraction: ' + e.message);
    }
  };

  const handleCreateInfraction = async (infraction: Omit<SiteIncidentReport, 'id' | 'createdAt'>) => {
    try {
      const created = await complianceService.createIncident(infraction);
      setIncidents(prev => [created, ...prev]);
      showNotification('success', 'New site infraction issued and logged.');
    } catch (e: any) {
      showNotification('error', 'Failed to create infraction: ' + e.message);
    }
  };

  // Handlers for Module 2: Location Ordinances
  const handleSaveOrdinance = async (ord: Omit<LocationOrdinance, 'id' | 'lastUpdated'> & { id?: string }) => {
    try {
      const saved = await complianceService.saveOrdinance(ord);
      setOrdinances(prev => {
        const idx = prev.findIndex(o => o.id === saved.id);
        if (idx >= 0) {
          const next = [...prev];
          next[idx] = saved;
          return next;
        }
        return [saved, ...prev];
      });
      showNotification('success', `Ordinance "${saved.title}" saved successfully.`);
    } catch (e: any) {
      showNotification('error', 'Failed to save ordinance: ' + e.message);
    }
  };

  const handleDeleteOrdinance = async (id: string) => {
    try {
      await complianceService.deleteOrdinance(id);
      setOrdinances(prev => prev.filter(o => o.id !== id));
      showNotification('success', 'Location ordinance deleted.');
    } catch (e: any) {
      showNotification('error', 'Failed to delete ordinance: ' + e.message);
    }
  };

  // Handlers for Module 3: Food Truck Document Compliance Vault
  const handleUploadDocument = async (doc: Omit<TruckComplianceDocument, 'id' | 'uploadDate' | 'status' | 'daysUntilExpiration'> & { id?: string }) => {
    try {
      const saved = await complianceService.saveTruckDocument(doc);
      setDocuments(prev => {
        const filtered = prev.filter(d => !(d.truckId === saved.truckId && d.documentType === saved.documentType && d.id !== saved.id));
        const idx = filtered.findIndex(d => d.id === saved.id);
        if (idx >= 0) {
          const next = [...filtered];
          next[idx] = saved;
          return next;
        }
        return [saved, ...filtered];
      });
      showNotification('success', `${saved.documentType.replace('_', ' ').toUpperCase()} verified with Expiration Date: ${saved.expirationDate}`);
    } catch (e: any) {
      showNotification('error', 'Failed to upload document: ' + e.message);
    }
  };

  const handleDeleteDocument = async (docId: string) => {
    try {
      await complianceService.deleteTruckDocument(docId);
      setDocuments(prev => prev.filter(d => d.id !== docId));
      showNotification('success', 'Document removed from truck vault.');
    } catch (e: any) {
      showNotification('error', 'Failed to delete document: ' + e.message);
    }
  };

  // Switch location for Rules tab
  const handleSelectLocationRules = async (locId: string) => {
    setSelectedLocationId(locId);
    const loc = locations.find(l => l.id === locId);
    const rules = await complianceService.getLocationRules(locId, loc);
    setLocationRules(rules);
  };

  // Save updated Location Rules
  const handleSaveLocationRules = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!locationRules) return;
    try {
      await complianceService.saveLocationRules(locationRules);
      showNotification('success', `Compliance ordinances updated for ${locations.find(l => l.id === locationRules.locationId)?.name || 'location'}.`);
    } catch (err: any) {
      showNotification('error', 'Failed to save rules: ' + err.message);
    }
  };

  // Permit status helper
  const getPermitStatus = (expiryDate?: string): { status: 'valid' | 'expiring' | 'expired'; label: string; daysRemaining: number } => {
    if (!expiryDate) return { status: 'expired', label: 'Missing / Not Recorded', daysRemaining: -999 };
    const exp = new Date(expiryDate);
    const now = new Date();
    const diffTime = exp.getTime() - now.getTime();
    const diffDays = Math.ceil(diffTime / (1000 * 60 * 60 * 24));

    if (diffDays < 0) {
      return { status: 'expired', label: `Expired (${Math.abs(diffDays)}d ago)`, daysRemaining: diffDays };
    }
    if (diffDays <= 30) {
      return { status: 'expiring', label: `Expiring Soon (${diffDays}d left)`, daysRemaining: diffDays };
    }
    return { status: 'valid', label: `Valid (${diffDays}d remaining)`, daysRemaining: diffDays };
  };

  // Overall compliance calculations
  const totalPermits = Object.values(permits).length;
  const compliantPermits = Object.values(permits).filter(p => {
    const kc = getPermitStatus(p.kingCountyExpiry);
    const ins = getPermitStatus(p.insuranceExpiry);
    return kc.status !== 'expired' && ins.status !== 'expired';
  }).length;

  const todayAudits = audits.filter(a => a.date === todayStr);
  const passedTodayAudits = todayAudits.filter(a => a.overallResult === 'passed').length;
  const openIncidents = incidents.filter(i => i.status === 'open' || i.status === 'investigating').length;

  // Filtered Permits list
  const filteredPermits = useMemo(() => {
    return trucksList.filter(t => {
      const p = permits[t.id];
      if (!p) return permitFilter === 'all' || permitFilter === 'expired';

      const kc = getPermitStatus(p.kingCountyExpiry);
      const ins = getPermitStatus(p.insuranceExpiry);
      const isExp = kc.status === 'expired' || ins.status === 'expired';
      const isExpSoon = (kc.status === 'expiring' || ins.status === 'expiring') && !isExp;

      if (permitFilter === 'compliant') return !isExp && !isExpSoon;
      if (permitFilter === 'expiring') return isExpSoon;
      if (permitFilter === 'expired') return isExp;
      return true;
    });
  }, [trucksList, permits, permitFilter]);

  // Today's scheduled trucks for quick auditing
  const todaySchedules = useMemo(() => {
    return schedules.filter(s => s.date === todayStr);
  }, [schedules, todayStr]);

  // ================= AUDIT MODAL STATE =================
  const [auditFormTruckId, setAuditFormTruckId] = useState<string>('');
  const [auditFormLocationId, setAuditFormLocationId] = useState<string>('');
  const [auditFormSpotNumber, setAuditFormSpotNumber] = useState<number>(1);
  const [auditFormInspectorName, setAuditFormInspectorName] = useState<string>(() => currentUser?.email?.split('@')[0] || 'Site Coordinator');
  const [auditFormHandwashTemp, setAuditFormHandwashTemp] = useState<number>(104);
  const [auditFormColdTemp, setAuditFormColdTemp] = useState<number>(38);
  const [auditFormDecibels, setAuditFormDecibels] = useState<number>(58);
  const [auditFormExtinguisherTag, setAuditFormExtinguisherTag] = useState<string>(() => new Date().toISOString().split('T')[0]);
  const [auditFormNotes, setAuditFormNotes] = useState<string>('');
  const [auditFormOverallResult, setAuditFormOverallResult] = useState<'passed' | 'conditional_pass' | 'failed'>('passed');
  const [auditFormChecklist, setAuditFormChecklist] = useState<AuditCheckItem[]>(() => 
    DEFAULT_AUDIT_CHECKLIST_TEMPLATE.map(item => ({ ...item, status: 'pass', notes: '' }))
  );

  const handleOpenAuditModalForSchedule = (sched: Schedule) => {
    setAuditFormTruckId(sched.truckId);
    setAuditFormLocationId(sched.locationId);
    setAuditFormSpotNumber(sched.spotNumber || 1);
    setAuditFormChecklist(DEFAULT_AUDIT_CHECKLIST_TEMPLATE.map(item => ({ ...item, status: 'pass', notes: '' })));
    setAuditFormHandwashTemp(104);
    setAuditFormColdTemp(38);
    setAuditFormDecibels(58);
    setAuditFormOverallResult('passed');
    setAuditFormNotes('');
    setIsAuditModalOpen(true);
  };

  const handleOpenNewAuditBlank = () => {
    setAuditFormTruckId(trucksList[0]?.id || '');
    setAuditFormLocationId(locations[0]?.id || '');
    setAuditFormSpotNumber(1);
    setAuditFormChecklist(DEFAULT_AUDIT_CHECKLIST_TEMPLATE.map(item => ({ ...item, status: 'pass', notes: '' })));
    setAuditFormHandwashTemp(104);
    setAuditFormColdTemp(38);
    setAuditFormDecibels(58);
    setAuditFormOverallResult('passed');
    setAuditFormNotes('');
    setIsAuditModalOpen(true);
  };

  const handleSaveAudit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!auditFormTruckId || !auditFormLocationId) {
      showNotification('error', 'Please select a food truck and location.');
      return;
    }

    const truck = trucks[auditFormTruckId];
    const loc = locations.find(l => l.id === auditFormLocationId);

    try {
      const now = new Date();
      const timeStr = now.toTimeString().substring(0, 5);

      await complianceService.saveAuditLog({
        date: todayStr,
        time: timeStr,
        locationId: auditFormLocationId,
        locationName: loc?.name || 'Bellevue Hub',
        truckId: auditFormTruckId,
        truckName: truck?.name || 'Food Truck',
        spotNumber: auditFormSpotNumber,
        inspectorName: auditFormInspectorName,
        overallResult: auditFormOverallResult,
        handwashTempF: Number(auditFormHandwashTemp),
        coldHoldingTempF: Number(auditFormColdTemp),
        decibelReadingDBA: Number(auditFormDecibels),
        fireExtinguisherTagDate: auditFormExtinguisherTag,
        generalNotes: auditFormNotes,
        checklist: auditFormChecklist
      });

      showNotification('success', `Safety audit recorded for ${truck?.name || 'Food Truck'}.`);
      setIsAuditModalOpen(false);
      await loadComplianceData();
    } catch (err: any) {
      showNotification('error', 'Failed to save audit: ' + err.message);
    }
  };

  // ================= PERMIT FORM STATE =================
  const [permitFormKCNo, setPermitFormKCNo] = useState('');
  const [permitFormKCExp, setPermitFormKCExp] = useState('');
  const [permitFormBFDNo, setPermitFormBFDNo] = useState('');
  const [permitFormBFDExp, setPermitFormBFDExp] = useState('');
  const [permitFormLINo, setPermitFormLINo] = useState('');
  const [permitFormInsCarrier, setPermitFormInsCarrier] = useState('');
  const [permitFormInsPolNo, setPermitFormInsPolNo] = useState('');
  const [permitFormInsExp, setPermitFormInsExp] = useState('');
  const [permitFormCommissary, setPermitFormCommissary] = useState('');

  const handleOpenPermitModal = (truck: Truck) => {
    setEditingPermitTruck(truck);
    const existing = permits[truck.id];
    setPermitFormKCNo(existing?.kingCountyPermitNo || '');
    setPermitFormKCExp(existing?.kingCountyExpiry || '');
    setPermitFormBFDNo(existing?.bellevueFirePermitNo || '');
    setPermitFormBFDExp(existing?.bellevueFireExpiry || '');
    setPermitFormLINo(existing?.waLiInsigniaNo || '');
    setPermitFormInsCarrier(existing?.insuranceCarrier || '');
    setPermitFormInsPolNo(existing?.insurancePolicyNo || '');
    setPermitFormInsExp(existing?.insuranceExpiry || '');
    setPermitFormCommissary(existing?.commissaryKitchenName || '');
    setIsPermitModalOpen(true);
  };

  const handleSavePermit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingPermitTruck) return;

    try {
      await complianceService.savePermitRecord({
        truckId: editingPermitTruck.id,
        truckName: editingPermitTruck.name,
        kingCountyPermitNo: permitFormKCNo,
        kingCountyExpiry: permitFormKCExp,
        bellevueFirePermitNo: permitFormBFDNo,
        bellevueFireExpiry: permitFormBFDExp,
        waLiInsigniaNo: permitFormLINo,
        insuranceCarrier: permitFormInsCarrier,
        insurancePolicyNo: permitFormInsPolNo,
        insuranceExpiry: permitFormInsExp,
        commissaryKitchenName: permitFormCommissary,
        isCompliant: true,
        updatedAt: new Date().toISOString()
      });

      showNotification('success', `Municipal permit and insurance records updated for ${editingPermitTruck.name}.`);
      setIsPermitModalOpen(false);
      await loadComplianceData();
    } catch (err: any) {
      showNotification('error', 'Failed to save permit: ' + err.message);
    }
  };

  // ================= MUNICIPAL INSPECTOR DAY SHEET EXPORT =================
  const handleCopyInspectorSummary = () => {
    const lines = [
      `================================================================================`,
      `       MUNICIPAL JURISDICTION & REGIONAL HEALTH DEPARTMENT INSPECTOR DAY SHEET  `,
      `================================================================================`,
      `Date: ${new Date().toLocaleDateString('en-US', { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' })}`,
      `Generated: ${new Date().toLocaleTimeString()} by ${currentUser?.email || 'Site Admin'}`,
      `Total Scheduled Trucks Today: ${todaySchedules.length}`,
      `Total Completed Pre-Flight Audits: ${todayAudits.length} (${passedTodayAudits} Passed)`,
      `Active Safety Warnings / Infractions: ${openIncidents}`,
      ``,
      `--------------------------------------------------------------------------------`,
      `ROSTER OF ACTIVE FOOD UNITS & MUNICIPAL CREDENTIALS:`,
      `--------------------------------------------------------------------------------`
    ];

    todaySchedules.forEach((s, idx) => {
      const truck = trucks[s.truckId];
      const loc = locations.find(l => l.id === s.locationId);
      const permit = permits[s.truckId];
      const audit = audits.find(a => a.truckId === s.truckId && a.date === todayStr);

      lines.push(`[BAY #${s.spotNumber || 1}] ${truck?.name || 'Food Truck'} @ ${loc?.name || 'Bellevue Hub'}`);
      lines.push(`  • Operating Window: ${s.startTime} - ${s.endTime}`);
      lines.push(`  • King County Health Permit: ${permit?.kingCountyPermitNo || 'N/A'} (Exp: ${permit?.kingCountyExpiry || 'Pending'})`);
      lines.push(`  • Bellevue Fire Dept Permit: ${permit?.bellevueFirePermitNo || 'N/A'} (Exp: ${permit?.bellevueFireExpiry || 'Pending'})`);
      lines.push(`  • WA L&I Insignia: ${permit?.waLiInsigniaNo || 'N/A'}`);
      lines.push(`  • General Liability Insurance: ${permit?.insuranceCarrier || 'N/A'} (Exp: ${permit?.insuranceExpiry || 'Pending'})`);
      lines.push(`  • Commissary Kitchen: ${permit?.commissaryKitchenName || 'Eastside Commissary'} (${permit?.commissaryAddress || 'Bellevue, WA'})`);

      if (audit) {
        lines.push(`  • TODAY'S PRE-FLIGHT AUDIT: [${audit.overallResult.toUpperCase()}] at ${audit.time}`);
        lines.push(`    - Handwash Temp: ${audit.handwashTempF || '--'}°F (Min: 100°F) | Cold Storage: ${audit.coldHoldingTempF || '--'}°F (Max: 41°F)`);
        lines.push(`    - Acoustic Level: ${audit.decibelReadingDBA || '--'} dBA | Class K Fire Tag: ${audit.fireExtinguisherTagDate || 'Verified'}`);
        lines.push(`    - Inspected By: ${audit.inspectorName}`);
      } else {
        lines.push(`  • TODAY'S PRE-FLIGHT AUDIT: PENDING ON-SITE CHECK-IN`);
      }
      lines.push(``);
    });

    lines.push(`================================================================================`);
    lines.push(`Site Operations Lead: (425) 452-6800 | Emergency Fire Dispatch: 911`);

    navigator.clipboard.writeText(lines.join('\n'));
    setCopiedInspectorSheet(true);
    setTimeout(() => setCopiedInspectorSheet(false), 3000);
  };

  return (
    <div className="space-y-6">
      {/* Toast Notification */}
      {feedback && (
        <div className={`p-4 rounded-2xl text-xs font-bold flex items-center justify-between shadow-xs transition-all ${
          feedback.type === 'success' 
            ? 'bg-emerald-50 text-emerald-900 border border-emerald-200' 
            : 'bg-rose-50 text-rose-900 border border-rose-200'
        }`}>
          <div className="flex items-center gap-2">
            {feedback.type === 'success' ? (
              <CheckCircle2 className="h-4 w-4 text-emerald-600 shrink-0" />
            ) : (
              <AlertTriangle className="h-4 w-4 text-rose-600 shrink-0" />
            )}
            <span>{feedback.message}</span>
          </div>
          <button onClick={() => setFeedback(null)} className="text-slate-400 hover:text-slate-700">
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

      {/* Top 4-Metric Operations Dashboard Ribbon */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        {/* Card 1: Today's Safety Audits */}
        <div className="bg-white p-4 rounded-3xl border border-slate-200 shadow-xs">
          <div className="flex items-center justify-between text-slate-500 mb-1">
            <span className="text-[11px] font-extrabold uppercase tracking-wider">Today's Audits</span>
            <CheckSquare className="h-4 w-4 text-indigo-600" />
          </div>
          <div className="text-2xl font-black text-slate-900 flex items-baseline gap-1.5">
            <span>{todayAudits.length}</span>
            <span className="text-xs text-slate-500 font-semibold">of {todaySchedules.length} trucks</span>
          </div>
          <div className="text-[11px] font-semibold text-emerald-600 mt-1 flex items-center gap-1">
            <CheckCircle2 className="h-3 w-3" /> {passedTodayAudits} passed inspection
          </div>
        </div>

        {/* Card 2: Valid Municipal Permits */}
        <div className="bg-white p-4 rounded-3xl border border-slate-200 shadow-xs">
          <div className="flex items-center justify-between text-slate-500 mb-1">
            <span className="text-[11px] font-extrabold uppercase tracking-wider">Permits & Insurance</span>
            <ShieldCheck className="h-4 w-4 text-emerald-600" />
          </div>
          <div className="text-2xl font-black text-slate-900 flex items-baseline gap-1.5">
            <span>{compliantPermits}</span>
            <span className="text-xs text-slate-500 font-semibold">of {totalPermits} verified</span>
          </div>
          <div className="text-[11px] font-semibold text-slate-500 mt-1">
            King County & Bellevue Fire certified
          </div>
        </div>

        {/* Card 3: Active Site Warnings */}
        <div className="bg-white p-4 rounded-3xl border border-slate-200 shadow-xs">
          <div className="flex items-center justify-between text-slate-500 mb-1">
            <span className="text-[11px] font-extrabold uppercase tracking-wider">Site Infractions</span>
            <AlertTriangle className={`h-4 w-4 ${openIncidents > 0 ? 'text-amber-500' : 'text-slate-400'}`} />
          </div>
          <div className="text-2xl font-black text-slate-900 flex items-baseline gap-1.5">
            <span className={openIncidents > 0 ? 'text-amber-600' : 'text-slate-900'}>{openIncidents}</span>
            <span className="text-xs text-slate-500 font-semibold">open issues</span>
          </div>
          <div className="text-[11px] font-semibold text-slate-500 mt-1">
            {incidents.filter(i => i.status === 'remediated').length} resolved this month
          </div>
        </div>

        {/* Card 4: Shore Power & Quiet Compliance */}
        <div className="bg-white p-4 rounded-3xl border border-slate-200 shadow-xs">
          <div className="flex items-center justify-between text-slate-500 mb-1">
            <span className="text-[11px] font-extrabold uppercase tracking-wider">Noise & Power Standard</span>
            <Volume2 className="h-4 w-4 text-blue-600" />
          </div>
          <div className="text-2xl font-black text-slate-900 flex items-baseline gap-1.5">
            <span>&lt; 60</span>
            <span className="text-xs text-slate-500 font-semibold">dBA limit</span>
          </div>
          <div className="text-[11px] font-semibold text-blue-700 mt-1">
            Inverter / shore pedestals active
          </div>
        </div>
      </div>

      {/* Main Sub-Navigation Bar */}
      <div className="bg-white rounded-3xl border border-slate-200 p-2 shadow-xs flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-1.5">
          <button
            onClick={() => setSubTab('audits')}
            className={`px-3.5 py-2 rounded-2xl text-xs font-bold flex items-center gap-1.5 transition-all ${
              subTab === 'audits'
                ? 'bg-indigo-600 text-white shadow-2xs'
                : 'text-slate-600 hover:bg-slate-100'
            }`}
          >
            <CheckSquare className="h-3.5 w-3.5" />
            <span>Digital Pre-Flight Audits</span>
            <span className={`text-[10px] px-1.5 py-0.2 rounded-full ${subTab === 'audits' ? 'bg-indigo-500 text-white' : 'bg-slate-200 text-slate-700'}`}>
              {audits.length}
            </span>
          </button>

          <button
            onClick={() => setSubTab('permits')}
            className={`px-3.5 py-2 rounded-2xl text-xs font-bold flex items-center gap-1.5 transition-all ${
              subTab === 'permits'
                ? 'bg-indigo-600 text-white shadow-2xs'
                : 'text-slate-600 hover:bg-slate-100'
            }`}
          >
            <ShieldCheck className="h-3.5 w-3.5" />
            <span>Permit & Insurance Matrix</span>
            <span className={`text-[10px] px-1.5 py-0.2 rounded-full ${subTab === 'permits' ? 'bg-indigo-500 text-white' : 'bg-slate-200 text-slate-700'}`}>
              {trucksList.length}
            </span>
          </button>

          <button
            onClick={() => setSubTab('rules')}
            className={`px-3.5 py-2 rounded-2xl text-xs font-bold flex items-center gap-1.5 transition-all ${
              subTab === 'rules'
                ? 'bg-indigo-600 text-white shadow-2xs'
                : 'text-slate-600 hover:bg-slate-100'
            }`}
          >
            <Layers className="h-3.5 w-3.5" />
            <span>Location Ordinances</span>
          </button>

          <button
            onClick={() => setSubTab('incidents')}
            className={`px-3.5 py-2 rounded-2xl text-xs font-bold flex items-center gap-1.5 transition-all ${
              subTab === 'incidents'
                ? 'bg-indigo-600 text-white shadow-2xs'
                : 'text-slate-600 hover:bg-slate-100'
            }`}
          >
            <AlertTriangle className="h-3.5 w-3.5" />
            <span>Site Infraction Log</span>
            {openIncidents > 0 && (
              <span className="text-[10px] px-1.5 py-0.2 rounded-full bg-amber-500 text-white font-bold">
                {openIncidents}
              </span>
            )}
          </button>

          <button
            onClick={() => setSubTab('inspector')}
            className={`px-3.5 py-2 rounded-2xl text-xs font-bold flex items-center gap-1.5 transition-all ${
              subTab === 'inspector'
                ? 'bg-indigo-600 text-white shadow-2xs'
                : 'text-slate-600 hover:bg-slate-100'
            }`}
          >
            <FileText className="h-3.5 w-3.5" />
            <span>Inspector Day Sheet</span>
          </button>
        </div>

        {/* Quick Context Action */}
        <div className="flex items-center gap-2">
          {subTab === 'audits' && canManage && (
            <button
              onClick={handleOpenNewAuditBlank}
              className="px-3.5 py-2 bg-indigo-600 hover:bg-indigo-700 text-white rounded-2xl text-xs font-bold flex items-center gap-1.5 shadow-xs transition-all"
            >
              <Plus className="h-3.5 w-3.5" />
              <span>Record Arrival Audit</span>
            </button>
          )}

          {subTab === 'inspector' && (
            <button
              onClick={handleCopyInspectorSummary}
              className="px-3.5 py-2 bg-slate-100 hover:bg-slate-200 text-slate-800 border border-slate-300 rounded-2xl text-xs font-bold flex items-center gap-1.5 shadow-2xs transition-all"
            >
              {copiedInspectorSheet ? (
                <>
                  <Check className="h-3.5 w-3.5 text-emerald-600" />
                  <span className="text-emerald-700">Copied to Clipboard!</span>
                </>
              ) : (
                <>
                  <Copy className="h-3.5 w-3.5" />
                  <span>Copy Inspector Brief</span>
                </>
              )}
            </button>
          )}
        </div>
      </div>

      {/* ================= TAB 1: DIGITAL SAFETY AUDITS ================= */}
      {subTab === 'audits' && (
        <div className="space-y-6">
          {/* Today's Scheduled Trucks Quick Pre-Flight Action Strip */}
          <div className="bg-slate-900 text-white p-5 rounded-3xl space-y-3">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div>
                <h3 className="text-sm font-extrabold flex items-center gap-2">
                  <Calendar className="h-4 w-4 text-indigo-400" />
                  <span>Today's Arrival Inspection Queue ({todayStr})</span>
                </h3>
                <p className="text-xs text-slate-400 mt-0.5">
                  Pre-flight safety audit required for all food trucks operating at authorized Bellevue hubs today.
                </p>
              </div>
            </div>

            {todaySchedules.length === 0 ? (
              <div className="text-xs text-slate-400 py-3 italic bg-slate-800/50 rounded-2xl px-4">
                No food truck shifts scheduled for today ({todayStr}). You can still record standalone audits using the "Record Arrival Audit" button.
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3 pt-1">
                {todaySchedules.map(sched => {
                  const trk = trucks[sched.truckId];
                  const loc = locations.find(l => l.id === sched.locationId);
                  const audit = audits.find(a => a.truckId === sched.truckId && a.date === todayStr);

                  return (
                    <div 
                      key={sched.id}
                      className="bg-slate-800/90 border border-slate-700 p-3.5 rounded-2xl flex items-center justify-between gap-3"
                    >
                      <div className="min-w-0">
                        <div className="font-extrabold text-xs text-white truncate">
                          {trk?.name || 'Food Truck'}
                        </div>
                        <div className="text-[11px] text-slate-400 mt-0.5 flex items-center gap-1.5">
                          <span className="text-indigo-400 font-bold">Spot #{sched.spotNumber || 1}</span>
                          <span>•</span>
                          <span className="truncate">{loc?.name || 'Hub'}</span>
                        </div>
                      </div>

                      {audit ? (
                        <div className="flex items-center gap-1.5 shrink-0">
                          <span className={`text-[10px] font-extrabold px-2 py-0.5 rounded-lg uppercase tracking-wider ${
                            audit.overallResult === 'passed' 
                              ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/30' 
                              : audit.overallResult === 'conditional_pass'
                              ? 'bg-amber-500/20 text-amber-300 border border-amber-500/30'
                              : 'bg-rose-500/20 text-rose-300 border border-rose-500/30'
                          }`}>
                            {audit.overallResult === 'passed' ? 'Passed' : audit.overallResult === 'conditional_pass' ? 'Conditional' : 'Failed'}
                          </span>
                          <button
                            onClick={() => setInspectAudit(audit)}
                            className="p-1 text-slate-400 hover:text-white"
                            title="Inspect Audit"
                          >
                            <Eye className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      ) : canManage ? (
                        <button
                          onClick={() => handleOpenAuditModalForSchedule(sched)}
                          className="px-2.5 py-1 bg-indigo-600 hover:bg-indigo-500 text-white text-[11px] font-bold rounded-xl transition-colors shrink-0 flex items-center gap-1 shadow-2xs"
                        >
                          <CheckSquare className="h-3 w-3" />
                          <span>Audit Now</span>
                        </button>
                      ) : (
                        <span className="text-[10px] text-slate-400 bg-slate-700/50 px-2 py-0.5 rounded">Pending</span>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* Audit History Log */}
          <div className="bg-white rounded-3xl border border-slate-200 p-5 sm:p-6 shadow-xs space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <h3 className="font-extrabold text-slate-900 text-base">Recorded Site Safety Audits</h3>
                <p className="text-xs text-slate-500">Historical inspection logs, temperature readings, and Class K fire verifications.</p>
              </div>

              <div className="relative min-w-[220px]">
                <Search className="absolute left-3 top-2.5 h-3.5 w-3.5 text-slate-400" />
                <input
                  type="text"
                  placeholder="Filter by truck, location, or inspector..."
                  value={auditSearch}
                  onChange={(e) => setAuditSearch(e.target.value)}
                  className="w-full pl-8 pr-3 py-1.5 text-xs border border-slate-300 rounded-xl bg-slate-50 focus:bg-white focus:outline-none focus:ring-2 focus:ring-indigo-500 font-medium"
                />
              </div>
            </div>

            {audits.length === 0 ? (
              <div className="text-center py-12 text-slate-400 space-y-2">
                <CheckSquare className="h-8 w-8 mx-auto text-slate-300" />
                <p className="text-xs font-semibold">No audit logs recorded yet.</p>
              </div>
            ) : (
              <div className="divide-y divide-slate-100">
                {audits
                  .filter(a => {
                    const q = auditSearch.toLowerCase();
                    return (
                      a.truckName.toLowerCase().includes(q) ||
                      a.locationName.toLowerCase().includes(q) ||
                      a.inspectorName.toLowerCase().includes(q) ||
                      a.date.includes(q)
                    );
                  })
                  .map(audit => (
                    <div 
                      key={audit.id}
                      className="py-3.5 flex flex-col md:flex-row md:items-center justify-between gap-3 hover:bg-slate-50/70 p-2 rounded-2xl transition-colors"
                    >
                      <div className="space-y-1">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className={`text-[10px] font-extrabold px-2 py-0.5 rounded-md uppercase tracking-wider ${
                            audit.overallResult === 'passed' 
                              ? 'bg-emerald-100 text-emerald-800' 
                              : audit.overallResult === 'conditional_pass'
                              ? 'bg-amber-100 text-amber-800'
                              : 'bg-rose-100 text-rose-800'
                          }`}>
                            {audit.overallResult.replace('_', ' ').toUpperCase()}
                          </span>
                          <span className="font-extrabold text-sm text-slate-900">{audit.truckName}</span>
                          {audit.spotNumber && (
                            <span className="text-[11px] font-bold text-slate-500 bg-slate-100 px-1.5 py-0.2 rounded">
                              Spot #{audit.spotNumber}
                            </span>
                          )}
                        </div>

                        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-500 font-medium">
                          <span className="flex items-center gap-1">
                            <MapPin className="h-3 w-3 text-indigo-500" />
                            {audit.locationName}
                          </span>
                          <span>•</span>
                          <span className="flex items-center gap-1">
                            <Clock className="h-3 w-3 text-slate-400" />
                            {audit.date} at {audit.time}
                          </span>
                          <span>•</span>
                          <span className="flex items-center gap-1">
                            <User className="h-3 w-3 text-slate-400" />
                            {audit.inspectorName}
                          </span>
                        </div>

                        {/* Temp & Decibel Pills */}
                        <div className="flex flex-wrap items-center gap-2 pt-1">
                          {audit.handwashTempF && (
                            <span className={`text-[10px] font-bold px-2 py-0.5 rounded ${
                              audit.handwashTempF >= 100 ? 'bg-emerald-50 text-emerald-800 border border-emerald-200' : 'bg-rose-50 text-rose-800 border border-rose-200'
                            }`}>
                              Handwash: {audit.handwashTempF}°F
                            </span>
                          )}
                          {audit.coldHoldingTempF && (
                            <span className={`text-[10px] font-bold px-2 py-0.5 rounded ${
                              audit.coldHoldingTempF <= 41 ? 'bg-emerald-50 text-emerald-800 border border-emerald-200' : 'bg-rose-50 text-rose-800 border border-rose-200'
                            }`}>
                              Cold Holding: {audit.coldHoldingTempF}°F
                            </span>
                          )}
                          {audit.decibelReadingDBA && (
                            <span className="text-[10px] font-bold px-2 py-0.5 rounded bg-blue-50 text-blue-800 border border-blue-200">
                              Acoustics: {audit.decibelReadingDBA} dBA
                            </span>
                          )}
                        </div>
                      </div>

                      <div className="flex items-center gap-2 shrink-0">
                        <button
                          onClick={() => setInspectAudit(audit)}
                          className="px-3 py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold rounded-xl transition-colors flex items-center gap-1"
                        >
                          <Eye className="h-3.5 w-3.5" />
                          <span>View Inspection</span>
                        </button>
                      </div>
                    </div>
                  ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* ================= TAB 2: PERMIT & INSURANCE MATRIX & DOCUMENT VAULT ================= */}
      {subTab === 'permits' && (
        <div className="space-y-6">
          {/* View switcher between Drag-and-Drop Vault & Matrix View */}
          <div className="flex items-center justify-between bg-white p-3 rounded-2xl border border-slate-200 shadow-2xs">
            <div className="flex items-center gap-2">
              <ShieldCheck className="h-4 w-4 text-indigo-600" />
              <span className="text-xs font-bold text-slate-800">Compliance Document Tracking Modes:</span>
            </div>
            <div className="flex items-center gap-1.5 bg-slate-100 p-1 rounded-xl">
              <button
                onClick={() => setPermitViewMode('vault')}
                className={`px-3 py-1 text-xs font-bold rounded-lg transition-all flex items-center gap-1.5 ${
                  permitViewMode === 'vault' ? 'bg-white text-indigo-700 shadow-2xs' : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <FileCheck className="h-3.5 w-3.5" />
                <span>Upload & Expiration Vault</span>
              </button>
              <button
                onClick={() => setPermitViewMode('matrix')}
                className={`px-3 py-1 text-xs font-bold rounded-lg transition-all flex items-center gap-1.5 ${
                  permitViewMode === 'matrix' ? 'bg-white text-indigo-700 shadow-2xs' : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <Table className="h-3.5 w-3.5" />
                <span>Permits Matrix Table</span>
              </button>
            </div>
          </div>

          {permitViewMode === 'vault' ? (
            <TruckDocumentVault
              trucks={trucksList}
              documents={documents}
              onUploadDocument={handleUploadDocument}
              onDeleteDocument={handleDeleteDocument}
            />
          ) : (
            <div className="bg-white rounded-3xl border border-slate-200 p-5 sm:p-6 shadow-xs space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                  <h3 className="font-extrabold text-slate-900 text-base">Municipal Permit & Insurance Verification Matrix</h3>
                  <p className="text-xs text-slate-500">
                    Tracking King County Public Health, Bellevue Fire Department MFV, WA L&I Insignia, and $1M+ COI liability policies.
                  </p>
                </div>

                {/* Status Filter */}
                <div className="flex items-center gap-1.5 bg-slate-100 p-1 rounded-2xl border border-slate-200">
                  <button
                    onClick={() => setPermitFilter('all')}
                    className={`px-2.5 py-1 text-xs font-bold rounded-xl transition-all ${
                      permitFilter === 'all' ? 'bg-white text-indigo-700 shadow-2xs' : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    All ({trucksList.length})
                  </button>
                  <button
                    onClick={() => setPermitFilter('compliant')}
                    className={`px-2.5 py-1 text-xs font-bold rounded-xl transition-all ${
                      permitFilter === 'compliant' ? 'bg-white text-emerald-700 shadow-2xs' : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    Current ({compliantPermits})
                  </button>
                  <button
                    onClick={() => setPermitFilter('expiring')}
                    className={`px-2.5 py-1 text-xs font-bold rounded-xl transition-all ${
                      permitFilter === 'expiring' ? 'bg-white text-amber-700 shadow-2xs' : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    Expiring Soon
                  </button>
                  <button
                    onClick={() => setPermitFilter('expired')}
                    className={`px-2.5 py-1 text-xs font-bold rounded-xl transition-all ${
                      permitFilter === 'expired' ? 'bg-white text-rose-700 shadow-2xs' : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    Expired / Action
                  </button>
                </div>
              </div>

              {/* Permits Table */}
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs border-collapse">
                  <thead>
                    <tr className="bg-slate-50/80 border-b border-slate-200 text-slate-600 font-bold uppercase tracking-wider text-[10px]">
                      <th className="py-3 px-3.5">Food Truck</th>
                      <th className="py-3 px-3.5">King County Health Permit</th>
                      <th className="py-3 px-3.5">Bellevue Fire MFV</th>
                      <th className="py-3 px-3.5">WA L&I Insignia</th>
                      <th className="py-3 px-3.5">Liability Insurance COI</th>
                      <th className="py-3 px-3.5 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 font-medium">
                    {filteredPermits.map(truck => {
                      const rec = permits[truck.id];
                      const kcStatus = getPermitStatus(rec?.kingCountyExpiry);
                      const bfdStatus = getPermitStatus(rec?.bellevueFireExpiry);
                      const insStatus = getPermitStatus(rec?.insuranceExpiry);

                      return (
                        <tr key={truck.id} className="hover:bg-slate-50/70 transition-colors">
                          {/* Truck Name */}
                          <td className="py-3 px-3.5">
                            <div className="font-extrabold text-slate-900 text-xs">{truck.name}</div>
                            <span className="text-[10px] text-slate-400">{truck.cuisine || 'Mobile Food Unit'}</span>
                          </td>

                          {/* King County */}
                          <td className="py-3 px-3.5">
                            <div className="font-mono text-xs text-slate-800 font-bold">
                              {rec?.kingCountyPermitNo || 'Pending'}
                            </div>
                            <span className={`inline-block mt-0.5 text-[10px] font-bold px-1.5 py-0.2 rounded ${
                              kcStatus.status === 'valid' ? 'bg-emerald-50 text-emerald-700' : kcStatus.status === 'expiring' ? 'bg-amber-50 text-amber-700' : 'bg-rose-50 text-rose-700'
                            }`}>
                              {kcStatus.label}
                            </span>
                          </td>

                          {/* Bellevue Fire */}
                          <td className="py-3 px-3.5">
                            <div className="font-mono text-xs text-slate-800 font-bold">
                              {rec?.bellevueFirePermitNo || 'Pending'}
                            </div>
                            <span className={`inline-block mt-0.5 text-[10px] font-bold px-1.5 py-0.2 rounded ${
                              bfdStatus.status === 'valid' ? 'bg-emerald-50 text-emerald-700' : bfdStatus.status === 'expiring' ? 'bg-amber-50 text-amber-700' : 'bg-rose-50 text-rose-700'
                            }`}>
                              {bfdStatus.label}
                            </span>
                          </td>

                          {/* WA L&I */}
                          <td className="py-3 px-3.5 font-mono text-slate-700 text-xs">
                            {rec?.waLiInsigniaNo || 'WA-L&I-PENDING'}
                          </td>

                          {/* Insurance COI */}
                          <td className="py-3 px-3.5">
                            <div className="text-slate-800 font-semibold text-xs truncate max-w-[140px]">
                              {rec?.insuranceCarrier || 'Certificate on file'}
                            </div>
                            <span className={`inline-block mt-0.5 text-[10px] font-bold px-1.5 py-0.2 rounded ${
                              insStatus.status === 'valid' ? 'bg-emerald-50 text-emerald-700' : insStatus.status === 'expiring' ? 'bg-amber-50 text-amber-700' : 'bg-rose-50 text-rose-700'
                            }`}>
                              {insStatus.label}
                            </span>
                          </td>

                          {/* Edit Button */}
                          <td className="py-3 px-3.5 text-right whitespace-nowrap">
                            {canManage && (
                              <button
                                onClick={() => handleOpenPermitModal(truck)}
                                className="px-2.5 py-1 text-indigo-600 hover:bg-indigo-50 border border-indigo-200 rounded-xl text-xs font-bold transition-colors inline-flex items-center gap-1"
                              >
                                <Edit2 className="h-3 w-3" />
                                <span>Update</span>
                              </button>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>
      )}

      {/* ================= TAB 3: LOCATION RULES & ORDINANCE CRUD ================= */}
      {subTab === 'rules' && (
        <div className="space-y-6">
          {/* Module 2: Ordinance CRUD Management */}
          <OrdinanceEditor
            locations={locations}
            ordinances={ordinances}
            onSaveOrdinance={handleSaveOrdinance}
            onDeleteOrdinance={handleDeleteOrdinance}
          />

          {/* Location-Specific Directives & Mechanical Limits */}
          <div className="bg-white rounded-3xl border border-slate-200 p-5 sm:p-6 shadow-xs space-y-5">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <h3 className="font-extrabold text-slate-900 text-base">Site Physical & Mechanical Constraints</h3>
                <p className="text-xs text-slate-500">
                  Configure acoustic limits, shore power mandates, grease mitigation, and curfew rules per Bellevue hub.
                </p>
              </div>

              {/* Hub Selector */}
              <div className="flex items-center gap-2">
                <span className="text-xs font-bold text-slate-500">Select Hub:</span>
                <select
                  value={selectedLocationId}
                  onChange={(e) => handleSelectLocationRules(e.target.value)}
                  className="text-xs font-bold border border-slate-300 rounded-xl px-3 py-1.5 bg-slate-50 focus:bg-white text-slate-800"
                >
                  {locations.map(l => (
                    <option key={l.id} value={l.id}>{l.name} ({l.zone || 'Bellevue'})</option>
                  ))}
                </select>
              </div>
            </div>

            {locationRules && (
              <form onSubmit={handleSaveLocationRules} className="space-y-6 pt-2 border-t border-slate-100">
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
                  {/* Acoustic / Decibel Ceiling */}
                  <div className="p-4 bg-slate-50 rounded-2xl border border-slate-200 space-y-2">
                    <label className="text-xs font-bold text-slate-800 flex items-center gap-1.5">
                      <Volume2 className="h-4 w-4 text-purple-600" />
                      <span>Max Sound Level (dBA at 20 ft)</span>
                    </label>
                    <input
                      type="number"
                      min="45"
                      max="85"
                      value={locationRules.maxDecibelDBA}
                      onChange={(e) => setLocationRules({ ...locationRules, maxDecibelDBA: Number(e.target.value) })}
                      disabled={!canManage}
                      className="w-full px-3 py-2 text-xs border border-slate-300 rounded-xl bg-white font-bold"
                    />
                    <p className="text-[11px] text-slate-500">
                      Standard commercial hubs: ~68 dBA. Park & Waterfront quiet zones: 60 dBA.
                    </p>
                  </div>

                  {/* Power Mandate */}
                  <div className="p-4 bg-slate-50 rounded-2xl border border-slate-200 space-y-2">
                    <label className="text-xs font-bold text-slate-800 flex items-center gap-1.5">
                      <Zap className="h-4 w-4 text-amber-500" />
                      <span>Electrical & Generator Directive</span>
                    </label>
                    <select
                      value={locationRules.powerMandate}
                      onChange={(e) => setLocationRules({ ...locationRules, powerMandate: e.target.value as any })}
                      disabled={!canManage}
                      className="w-full px-3 py-2 text-xs border border-slate-300 rounded-xl bg-white font-bold"
                    >
                      <option value="shore_power_only">Mandatory Shore Power (Zero Generator Emissions)</option>
                      <option value="inverter_generator_allowed">Inverter-Grade Generator Permitted (&lt;60dBA)</option>
                      <option value="standard_generator_allowed">Standard Commercial Generator Permitted</option>
                    </select>
                    <p className="text-[11px] text-slate-500">
                      Downtown Park requires shore power to maintain air quality standards.
                    </p>
                  </div>

                  {/* Curfew Cutoff Time */}
                  <div className="p-4 bg-slate-50 rounded-2xl border border-slate-200 space-y-2">
                    <label className="text-xs font-bold text-slate-800 flex items-center gap-1.5">
                      <Clock className="h-4 w-4 text-indigo-600" />
                      <span>Night Curfew & Generator Cutoff</span>
                    </label>
                    <input
                      type="time"
                      value={locationRules.curfewTime}
                      onChange={(e) => setLocationRules({ ...locationRules, curfewTime: e.target.value })}
                      disabled={!canManage}
                      className="w-full px-3 py-2 text-xs border border-slate-300 rounded-xl bg-white font-bold"
                    />
                    <p className="text-[11px] text-slate-500">
                      Mandatory site shutdown and noise ceasefire hour.
                    </p>
                  </div>
                </div>

                {/* Safety Mandates Checkboxes */}
                <div className="p-4 bg-slate-50 rounded-2xl border border-slate-200 space-y-3">
                  <h4 className="text-xs font-extrabold text-slate-900 uppercase tracking-wider">Required Physical Precautions</h4>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <label className="flex items-center gap-2 text-xs font-semibold text-slate-700">
                      <input
                        type="checkbox"
                        checked={locationRules.requiresClassKExtinguisher}
                        onChange={(e) => setLocationRules({ ...locationRules, requiresClassKExtinguisher: e.target.checked })}
                        disabled={!canManage}
                        className="rounded border-slate-300 text-indigo-600 focus:ring-indigo-500"
                      />
                      <span>Class K Extinguisher Mandatory</span>
                    </label>

                    <label className="flex items-center gap-2 text-xs font-semibold text-slate-700">
                      <input
                        type="checkbox"
                        checked={locationRules.requiresGreaseMat}
                        onChange={(e) => setLocationRules({ ...locationRules, requiresGreaseMat: e.target.checked })}
                        disabled={!canManage}
                        className="rounded border-slate-300 text-indigo-600 focus:ring-indigo-500"
                      />
                      <span>Paver Grease Mat Mandatory</span>
                    </label>

                    <label className="flex items-center gap-2 text-xs font-semibold text-slate-700">
                      <input
                        type="checkbox"
                        checked={locationRules.requiresWheelChocks}
                        onChange={(e) => setLocationRules({ ...locationRules, requiresWheelChocks: e.target.checked })}
                        disabled={!canManage}
                        className="rounded border-slate-300 text-indigo-600 focus:ring-indigo-500"
                      />
                      <span>Dual Wheel Chocks Mandatory</span>
                    </label>
                  </div>
                </div>

                {/* Special Directives Text */}
                <div className="space-y-1.5">
                  <label className="text-xs font-bold text-slate-800">
                    Site Specific Directives & Parking Marshal Notes
                  </label>
                  <textarea
                    rows={3}
                    value={locationRules.specialInstructions || ''}
                    onChange={(e) => setLocationRules({ ...locationRules, specialInstructions: e.target.value })}
                    disabled={!canManage}
                    placeholder="Enter parking rules, waste disposal instructions, emergency procedures..."
                    className="w-full px-3 py-2 text-xs border border-slate-300 rounded-xl bg-slate-50 focus:bg-white font-medium"
                  />
                </div>

                {canManage && (
                  <button
                    type="submit"
                    className="px-4 py-2 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl text-xs font-bold transition-colors shadow-xs"
                  >
                    Save Location Directives
                  </button>
                )}
              </form>
            )}
          </div>
        </div>
      )}

      {/* ================= TAB 4: SITE INFRACTION LOGS MANAGER ================= */}
      {subTab === 'incidents' && (
        <InfractionLogManager
          incidents={incidents}
          locations={locations}
          trucks={trucksList}
          onDeleteInfraction={handleDeleteInfraction}
          onUpdateStatus={handleUpdateInfractionStatus}
          onCreateInfraction={handleCreateInfraction}
        />
      )}

      {/* ================= TAB 5: MUNICIPAL INSPECTOR DAY SHEET ================= */}
      {subTab === 'inspector' && (
        <div className="space-y-6">
          <div className="bg-white rounded-3xl border border-slate-200 p-6 sm:p-8 shadow-xs space-y-6">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-slate-200 pb-5">
              <div>
                <div className="flex items-center gap-2 mb-1">
                  <span className="text-[10px] font-extrabold uppercase tracking-wider bg-indigo-100 text-indigo-800 px-2.5 py-0.5 rounded-md">
                    Official Regulatory Manifest
                  </span>
                  <span className="text-xs text-slate-400 font-mono">{todayStr}</span>
                </div>
                <h3 className="text-xl font-black text-slate-900">
                  Bellevue Mobile Food Unit Daily Compliance Manifest
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  Prepared for King County Public Health Inspectors & Bellevue Fire Marshals.
                </p>
              </div>

              <div className="flex items-center gap-2">
                <button
                  onClick={() => window.print()}
                  className="px-3 py-2 bg-slate-100 hover:bg-slate-200 text-slate-800 rounded-xl text-xs font-bold flex items-center gap-1.5 transition-colors border border-slate-300 shadow-2xs"
                >
                  <Printer className="h-3.5 w-3.5" />
                  <span>Print Sheet</span>
                </button>
                <button
                  onClick={handleCopyInspectorSummary}
                  className="px-3.5 py-2 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl text-xs font-bold flex items-center gap-1.5 transition-colors shadow-xs"
                >
                  <Copy className="h-3.5 w-3.5" />
                  <span>Copy Report</span>
                </button>
              </div>
            </div>

            {/* Active Trucks Today Roster */}
            <div className="space-y-4">
              <h4 className="text-xs font-extrabold text-slate-900 uppercase tracking-wider">
                Units Operating in Bellevue Today ({todaySchedules.length})
              </h4>

              {todaySchedules.length === 0 ? (
                <div className="text-xs text-slate-400 py-6 text-center italic bg-slate-50 rounded-2xl">
                  No food truck shifts currently booked for today.
                </div>
              ) : (
                <div className="space-y-4">
                  {todaySchedules.map((s) => {
                    const truck = trucks[s.truckId];
                    const loc = locations.find(l => l.id === s.locationId);
                    const permit = permits[s.truckId];
                    const audit = audits.find(a => a.truckId === s.truckId && a.date === todayStr);

                    return (
                      <div 
                        key={s.id}
                        className="bg-slate-50 border border-slate-200 p-4 rounded-2xl space-y-3"
                      >
                        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-slate-200 pb-2.5">
                          <div>
                            <div className="flex items-center gap-2">
                              <span className="font-extrabold text-sm text-slate-900">{truck?.name || 'Food Truck'}</span>
                              <span className="text-[10px] font-bold bg-indigo-100 text-indigo-800 px-2 py-0.5 rounded">
                                Spot #{s.spotNumber || 1}
                              </span>
                            </div>
                            <p className="text-xs text-slate-600 mt-0.5">
                              Location: <strong className="text-slate-900">{loc?.name}</strong> ({loc?.address})
                            </p>
                          </div>

                          <div className="text-xs font-mono font-bold text-slate-700">
                            Operating Shift: {s.startTime} - {s.endTime}
                          </div>
                        </div>

                        {/* Permit & Safety Grid */}
                        <div className="grid grid-cols-2 md:grid-cols-4 gap-3 text-xs">
                          <div>
                            <span className="text-[10px] text-slate-400 font-bold uppercase block">King County Health</span>
                            <span className="font-mono font-bold text-slate-800">{permit?.kingCountyPermitNo || 'KC-MFU-VERIFIED'}</span>
                            <span className="text-[10px] text-emerald-600 block">Exp: {permit?.kingCountyExpiry || 'Valid'}</span>
                          </div>

                          <div>
                            <span className="text-[10px] text-slate-400 font-bold uppercase block">Bellevue Fire MFV</span>
                            <span className="font-mono font-bold text-slate-800">{permit?.bellevueFirePermitNo || 'BFD-PERMIT-OK'}</span>
                            <span className="text-[10px] text-emerald-600 block">Exp: {permit?.bellevueFireExpiry || 'Valid'}</span>
                          </div>

                          <div>
                            <span className="text-[10px] text-slate-400 font-bold uppercase block">WA L&I Insignia</span>
                            <span className="font-mono font-bold text-slate-800">{permit?.waLiInsigniaNo || 'WA-L&I-OK'}</span>
                            <span className="text-[10px] text-slate-500 block">Commercial Unit</span>
                          </div>

                          <div>
                            <span className="text-[10px] text-slate-400 font-bold uppercase block">Pre-Flight Audit</span>
                            {audit ? (
                              <span className={`font-bold text-[11px] ${
                                audit.overallResult === 'passed' ? 'text-emerald-700' : 'text-amber-700'
                              }`}>
                                {audit.overallResult.toUpperCase()} ({audit.time})
                              </span>
                            ) : (
                              <span className="text-amber-600 font-bold text-[11px]">Arrival Audit Pending</span>
                            )}
                          </div>
                        </div>

                        {/* Audit specific reading notes if available */}
                        {audit && (
                          <div className="bg-white p-2.5 rounded-xl border border-slate-200 text-[11px] text-slate-600 flex flex-wrap gap-x-4 gap-y-1">
                            <span>Handwashing Temp: <strong className="text-slate-900">{audit.handwashTempF}°F</strong></span>
                            <span>Cold Storage Temp: <strong className="text-slate-900">{audit.coldHoldingTempF}°F</strong></span>
                            <span>Acoustic Decibel: <strong className="text-slate-900">{audit.decibelReadingDBA} dBA</strong></span>
                            <span>Inspector: <strong>{audit.inspectorName}</strong></span>
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* ================= MODAL: DIGITAL AUDIT FORM ================= */}
      {isAuditModalOpen && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto">
          <div className="bg-white rounded-3xl max-w-2xl w-full p-6 sm:p-8 space-y-5 shadow-2xl border border-slate-200 my-8">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div className="flex items-center gap-2">
                <div className="w-8 h-8 rounded-xl bg-indigo-100 text-indigo-600 flex items-center justify-center">
                  <CheckSquare className="h-4 w-4" />
                </div>
                <div>
                  <h3 className="text-base font-extrabold text-slate-900">Daily On-Site Pre-Flight Audit</h3>
                  <p className="text-xs text-slate-500">6-point health, fire, and acoustic checklist.</p>
                </div>
              </div>
              <button onClick={() => setIsAuditModalOpen(false)} className="text-slate-400 hover:text-slate-600">
                <X className="h-5 w-5" />
              </button>
            </div>

            <form onSubmit={handleSaveAudit} className="space-y-4 text-xs">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="font-bold text-slate-700 block mb-1">Food Truck Unit *</label>
                  <select
                    value={auditFormTruckId}
                    onChange={(e) => setAuditFormTruckId(e.target.value)}
                    required
                    className="w-full px-3 py-2 border border-slate-300 rounded-xl bg-slate-50 font-bold"
                  >
                    {trucksList.map(t => (
                      <option key={t.id} value={t.id}>{t.name}</option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="font-bold text-slate-700 block mb-1">Bellevue Hub *</label>
                  <select
                    value={auditFormLocationId}
                    onChange={(e) => setAuditFormLocationId(e.target.value)}
                    required
                    className="w-full px-3 py-2 border border-slate-300 rounded-xl bg-slate-50 font-bold"
                  >
                    {locations.map(l => (
                      <option key={l.id} value={l.id}>{l.name}</option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="font-bold text-slate-700 block mb-1">Spot Stall Number</label>
                  <input
                    type="number"
                    min="1"
                    max="20"
                    value={auditFormSpotNumber}
                    onChange={(e) => setAuditFormSpotNumber(Number(e.target.value))}
                    className="w-full px-3 py-2 border border-slate-300 rounded-xl font-bold"
                  />
                </div>
              </div>

              {/* Physical Readings */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 p-3 bg-slate-50 rounded-2xl border border-slate-200">
                <div>
                  <label className="font-bold text-slate-700 block mb-1">Handwashing Sink (°F)</label>
                  <input
                    type="number"
                    value={auditFormHandwashTemp}
                    onChange={(e) => setAuditFormHandwashTemp(Number(e.target.value))}
                    className={`w-full px-3 py-1.5 border rounded-xl font-bold ${
                      auditFormHandwashTemp >= 100 ? 'border-emerald-300 text-emerald-900 bg-emerald-50/50' : 'border-rose-300 text-rose-900 bg-rose-50'
                    }`}
                  />
                  <span className="text-[10px] text-slate-500 mt-0.5 block">Min required: 100°F</span>
                </div>

                <div>
                  <label className="font-bold text-slate-700 block mb-1">Cold Storage Holding (°F)</label>
                  <input
                    type="number"
                    value={auditFormColdTemp}
                    onChange={(e) => setAuditFormColdTemp(Number(e.target.value))}
                    className={`w-full px-3 py-1.5 border rounded-xl font-bold ${
                      auditFormColdTemp <= 41 ? 'border-emerald-300 text-emerald-900 bg-emerald-50/50' : 'border-rose-300 text-rose-900 bg-rose-50'
                    }`}
                  />
                  <span className="text-[10px] text-slate-500 mt-0.5 block">Max allowed: 41°F</span>
                </div>

                <div>
                  <label className="font-bold text-slate-700 block mb-1">Acoustic Reading (dBA)</label>
                  <input
                    type="number"
                    value={auditFormDecibels}
                    onChange={(e) => setAuditFormDecibels(Number(e.target.value))}
                    className="w-full px-3 py-1.5 border border-slate-300 rounded-xl font-bold bg-white"
                  />
                  <span className="text-[10px] text-slate-500 mt-0.5 block">Ceiling: 60 - 68 dBA</span>
                </div>
              </div>

              {/* Checklist Items */}
              <div className="space-y-2 pt-1">
                <label className="font-bold text-slate-800 block">Inspection Checkpoints</label>
                <div className="space-y-2">
                  {auditFormChecklist.map((item, idx) => (
                    <div key={item.id} className="p-2.5 bg-slate-50 rounded-xl border border-slate-200 flex items-center justify-between gap-3">
                      <span className="text-xs font-medium text-slate-800 flex-1">{item.label}</span>
                      <select
                        value={item.status}
                        onChange={(e) => {
                          const updated = [...auditFormChecklist];
                          updated[idx].status = e.target.value as AuditItemStatus;
                          setAuditFormChecklist(updated);
                        }}
                        className={`text-xs font-bold px-2 py-1 rounded-lg border ${
                          item.status === 'pass' ? 'bg-emerald-100 text-emerald-900 border-emerald-300' : item.status === 'warning' ? 'bg-amber-100 text-amber-900 border-amber-300' : 'bg-rose-100 text-rose-900 border-rose-300'
                        }`}
                      >
                        <option value="pass">Pass</option>
                        <option value="warning">Warning / Fixed</option>
                        <option value="fail">Fail</option>
                      </select>
                    </div>
                  ))}
                </div>
              </div>

              {/* Overall Outcome */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2">
                <div>
                  <label className="font-bold text-slate-700 block mb-1">Overall Inspection Outcome</label>
                  <select
                    value={auditFormOverallResult}
                    onChange={(e) => setAuditFormOverallResult(e.target.value as any)}
                    className="w-full px-3 py-2 border border-slate-300 rounded-xl font-bold bg-slate-50"
                  >
                    <option value="passed">Passed (Ready for Lunch Service)</option>
                    <option value="conditional_pass">Conditional Pass (Minor item rectified)</option>
                    <option value="failed">Failed (Unsafe / Operation Halted)</option>
                  </select>
                </div>

                <div>
                  <label className="font-bold text-slate-700 block mb-1">Inspector / Coordinator Signature</label>
                  <input
                    type="text"
                    value={auditFormInspectorName}
                    onChange={(e) => setAuditFormInspectorName(e.target.value)}
                    required
                    className="w-full px-3 py-2 border border-slate-300 rounded-xl font-bold"
                  />
                </div>
              </div>

              <div>
                <label className="font-bold text-slate-700 block mb-1">Notes & Observations</label>
                <textarea
                  rows={2}
                  value={auditFormNotes}
                  onChange={(e) => setAuditFormNotes(e.target.value)}
                  placeholder="e.g. Grease mat positioned securely, shore power cable ramp deployed across sidewalk..."
                  className="w-full px-3 py-2 border border-slate-300 rounded-xl"
                />
              </div>

              <div className="flex justify-end gap-2 pt-3 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setIsAuditModalOpen(false)}
                  className="px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl font-bold"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl font-bold shadow-xs"
                >
                  Save & Certify Audit
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ================= MODAL: UPDATE PERMIT ================= */}
      {isPermitModalOpen && editingPermitTruck && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto">
          <div className="bg-white rounded-3xl max-w-xl w-full p-6 sm:p-8 space-y-5 shadow-2xl border border-slate-200 my-8">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div>
                <h3 className="text-base font-extrabold text-slate-900">
                  Update Municipal Permits & Insurance
                </h3>
                <p className="text-xs text-slate-500">{editingPermitTruck.name}</p>
              </div>
              <button onClick={() => setIsPermitModalOpen(false)} className="text-slate-400 hover:text-slate-600">
                <X className="h-5 w-5" />
              </button>
            </div>

            <form onSubmit={handleSavePermit} className="space-y-4 text-xs">
              {/* King County */}
              <div className="grid grid-cols-2 gap-3 p-3 bg-slate-50 rounded-2xl border border-slate-200">
                <div>
                  <label className="font-bold text-slate-700 block mb-1">King County Health Permit #</label>
                  <input
                    type="text"
                    value={permitFormKCNo}
                    onChange={(e) => setPermitFormKCNo(e.target.value)}
                    placeholder="KC-MFU-12345"
                    className="w-full px-3 py-2 border border-slate-300 rounded-xl font-bold"
                  />
                </div>
                <div>
                  <label className="font-bold text-slate-700 block mb-1">Health Permit Expiration</label>
                  <input
                    type="date"
                    value={permitFormKCExp}
                    onChange={(e) => setPermitFormKCExp(e.target.value)}
                    className="w-full px-3 py-2 border border-slate-300 rounded-xl font-bold"
                  />
                </div>
              </div>

              {/* Bellevue Fire */}
              <div className="grid grid-cols-2 gap-3 p-3 bg-slate-50 rounded-2xl border border-slate-200">
                <div>
                  <label className="font-bold text-slate-700 block mb-1">Bellevue Fire Dept MFV #</label>
                  <input
                    type="text"
                    value={permitFormBFDNo}
                    onChange={(e) => setPermitFormBFDNo(e.target.value)}
                    placeholder="BFD-MFV-54321"
                    className="w-full px-3 py-2 border border-slate-300 rounded-xl font-bold"
                  />
                </div>
                <div>
                  <label className="font-bold text-slate-700 block mb-1">Fire Permit Expiration</label>
                  <input
                    type="date"
                    value={permitFormBFDExp}
                    onChange={(e) => setPermitFormBFDExp(e.target.value)}
                    className="w-full px-3 py-2 border border-slate-300 rounded-xl font-bold"
                  />
                </div>
              </div>

              {/* WA L&I */}
              <div>
                <label className="font-bold text-slate-700 block mb-1">WA L&I Mobile Unit Insignia #</label>
                <input
                  type="text"
                  value={permitFormLINo}
                  onChange={(e) => setPermitFormLINo(e.target.value)}
                  placeholder="WA-L&I-MF-9999"
                  className="w-full px-3 py-2 border border-slate-300 rounded-xl font-bold"
                />
              </div>

              {/* Insurance */}
              <div className="grid grid-cols-2 gap-3 p-3 bg-slate-50 rounded-2xl border border-slate-200">
                <div>
                  <label className="font-bold text-slate-700 block mb-1">Insurance Carrier / Policy</label>
                  <input
                    type="text"
                    value={permitFormInsCarrier}
                    onChange={(e) => setPermitFormInsCarrier(e.target.value)}
                    placeholder="NW Mutual / POL-9988"
                    className="w-full px-3 py-2 border border-slate-300 rounded-xl font-bold"
                  />
                </div>
                <div>
                  <label className="font-bold text-slate-700 block mb-1">COI Policy Expiration</label>
                  <input
                    type="date"
                    value={permitFormInsExp}
                    onChange={(e) => setPermitFormInsExp(e.target.value)}
                    className="w-full px-3 py-2 border border-slate-300 rounded-xl font-bold"
                  />
                </div>
              </div>

              {/* Commissary */}
              <div>
                <label className="font-bold text-slate-700 block mb-1">Approved Commissary Kitchen</label>
                <input
                  type="text"
                  value={permitFormCommissary}
                  onChange={(e) => setPermitFormCommissary(e.target.value)}
                  placeholder="Eastside Commissary Kitchens, Bellevue WA"
                  className="w-full px-3 py-2 border border-slate-300 rounded-xl"
                />
              </div>

              <div className="flex justify-end gap-2 pt-3 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setIsPermitModalOpen(false)}
                  className="px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl font-bold"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl font-bold shadow-xs"
                >
                  Save Permit Record
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ================= MODAL: AUDIT DETAIL INSPECTOR ================= */}
      {inspectAudit && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto">
          <div className="bg-white rounded-3xl max-w-lg w-full p-6 sm:p-8 space-y-5 shadow-2xl border border-slate-200 my-8">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div>
                <span className={`text-[10px] font-extrabold px-2 py-0.5 rounded-md uppercase tracking-wider ${
                  inspectAudit.overallResult === 'passed' ? 'bg-emerald-100 text-emerald-800' : 'bg-amber-100 text-amber-800'
                }`}>
                  {inspectAudit.overallResult.toUpperCase()}
                </span>
                <h3 className="text-base font-extrabold text-slate-900 mt-1">{inspectAudit.truckName}</h3>
                <p className="text-xs text-slate-500">{inspectAudit.locationName} • Spot #{inspectAudit.spotNumber || 1}</p>
              </div>
              <button onClick={() => setInspectAudit(null)} className="text-slate-400 hover:text-slate-600">
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="space-y-4 text-xs">
              <div className="grid grid-cols-3 gap-2 p-3 bg-slate-50 rounded-2xl border border-slate-200 text-center">
                <div>
                  <span className="text-[10px] text-slate-400 block font-bold">Handwashing</span>
                  <span className="font-extrabold text-slate-900 text-sm">{inspectAudit.handwashTempF || '--'}°F</span>
                </div>
                <div>
                  <span className="text-[10px] text-slate-400 block font-bold">Cold Holding</span>
                  <span className="font-extrabold text-slate-900 text-sm">{inspectAudit.coldHoldingTempF || '--'}°F</span>
                </div>
                <div>
                  <span className="text-[10px] text-slate-400 block font-bold">Sound Level</span>
                  <span className="font-extrabold text-slate-900 text-sm">{inspectAudit.decibelReadingDBA || '--'} dBA</span>
                </div>
              </div>

              <div className="space-y-1.5">
                <h4 className="font-bold text-slate-800">Inspection Checklist Results</h4>
                <div className="divide-y divide-slate-100 border border-slate-200 rounded-2xl overflow-hidden">
                  {inspectAudit.checklist.map(item => (
                    <div key={item.id} className="p-2.5 flex items-center justify-between text-xs">
                      <span className="text-slate-700 font-medium">{item.label}</span>
                      <span className={`font-extrabold text-[10px] px-2 py-0.5 rounded ${
                        item.status === 'pass' ? 'bg-emerald-100 text-emerald-800' : 'bg-amber-100 text-amber-800'
                      }`}>
                        {item.status.toUpperCase()}
                      </span>
                    </div>
                  ))}
                </div>
              </div>

              {inspectAudit.generalNotes && (
                <div className="p-3 bg-slate-50 rounded-2xl border border-slate-200">
                  <strong className="block text-slate-900 mb-0.5">Inspector Notes:</strong>
                  <p className="text-slate-600 leading-relaxed">{inspectAudit.generalNotes}</p>
                </div>
              )}

              <div className="text-[11px] text-slate-400 pt-2 border-t border-slate-100 flex items-center justify-between">
                <span>Certified By: <strong className="text-slate-700">{inspectAudit.inspectorName}</strong></span>
                <span>{inspectAudit.date} at {inspectAudit.time}</span>
              </div>
            </div>

            <div className="flex justify-end pt-2">
              <button
                onClick={() => setInspectAudit(null)}
                className="px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-800 rounded-xl font-bold text-xs"
              >
                Close Inspection
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
