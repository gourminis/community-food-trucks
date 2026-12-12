import React, { useState, useEffect } from 'react';
import { 
  ShieldCheck, 
  AlertTriangle, 
  CheckCircle2, 
  Clock, 
  FileText, 
  UploadCloud, 
  Truck as TruckIcon, 
  Plus, 
  Info, 
  RefreshCw,
  ExternalLink,
  ChevronRight,
  Flame,
  FileCheck,
  FileSpreadsheet
} from 'lucide-react';
import { Truck, TruckComplianceDocument } from '../../types';
import { truckService } from '../../services/truckService';
import { locationService } from '../../services/locationService';
import { complianceService } from '../../services/complianceService';
import { useAuth } from '../../firebase';
import { TruckDocumentVault } from '../portal/TruckDocumentVault';
import { Link } from 'react-router-dom';

interface OwnerComplianceVaultProps {
  initialTruckId?: string;
  onSelectTruck?: (truckId: string) => void;
}

export const OwnerComplianceVault: React.FC<OwnerComplianceVaultProps> = ({
  initialTruckId,
  onSelectTruck
}) => {
  const { currentUser, isSuperAdmin } = useAuth();
  const [trucks, setTrucks] = useState<Truck[]>([]);
  const [documents, setDocuments] = useState<TruckComplianceDocument[]>([]);
  const [selectedTruckId, setSelectedTruckId] = useState<string>(initialTruckId || '');
  const [loading, setLoading] = useState(true);
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; message: string } | null>(null);

  useEffect(() => {
    if (initialTruckId) {
      setSelectedTruckId(initialTruckId);
    }
  }, [initialTruckId]);

  useEffect(() => {
    loadData();
  }, [currentUser, isSuperAdmin]);

  const showNotification = (type: 'success' | 'error', message: string) => {
    setFeedback({ type, message });
    setTimeout(() => setFeedback(null), 4500);
  };

  const loadData = async () => {
    if (!currentUser) return;
    try {
      setLoading(true);

      // 1. Fetch trucks (single-tenant for truck owner, or all for super admin)
      let ownerTrucks: Truck[] = [];
      if (isSuperAdmin) {
        ownerTrucks = await truckService.getAllTrucks();
      } else {
        ownerTrucks = await truckService.getTrucksByOwner(currentUser.uid);
      }

      // If locations exist, ensure seed data exists
      const locations = await locationService.getAllLocations();
      await complianceService.seedInitialComplianceDemo(ownerTrucks, locations);

      // 2. Fetch compliance documents
      const docs = await complianceService.getTruckDocuments();
      
      setTrucks(ownerTrucks);
      setDocuments(docs);

      if (!selectedTruckId && ownerTrucks.length > 0) {
        setSelectedTruckId(ownerTrucks[0].id);
      }
    } catch (err: any) {
      console.error('Failed to load compliance vault data:', err);
      showNotification('error', 'Failed to load document vault: ' + (err.message || 'Unknown error'));
    } finally {
      setLoading(false);
    }
  };

  const handleUploadDocument = async (docData: Omit<TruckComplianceDocument, 'id' | 'uploadDate' | 'status' | 'daysUntilExpiration'> & { id?: string }) => {
    try {
      const saved = await complianceService.saveTruckDocument(docData);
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

      const label = saved.documentType === 'food_permit'
        ? 'King County Health Permit'
        : saved.documentType === 'fire_permit'
        ? 'Bellevue Fire MFV Permit'
        : 'Certificate of Insurance (COI)';

      showNotification('success', `${label} uploaded & verified! Valid until ${saved.expirationDate}.`);
    } catch (e: any) {
      showNotification('error', 'Failed to save document: ' + e.message);
    }
  };

  const handleDeleteDocument = async (docId: string) => {
    try {
      await complianceService.deleteTruckDocument(docId);
      setDocuments(prev => prev.filter(d => d.id !== docId));
      showNotification('success', 'Document removed from truck vault.');
    } catch (e: any) {
      showNotification('error', 'Failed to remove document: ' + e.message);
    }
  };

  // Compute fleet compliance metrics for the current owner's trucks
  const ownerTruckIds = new Set(trucks.map(t => t.id));
  const relevantDocs = documents.filter(d => ownerTruckIds.has(d.truckId));

  const totalRequiredSlots = trucks.length * 3; // 3 mandatory slots per truck: Food, Fire, Insurance
  const activeValidDocs = relevantDocs.filter(d => d.status === 'active').length;
  const expiringSoonDocs = relevantDocs.filter(d => d.status === 'expiring_soon').length;
  const expiredDocs = relevantDocs.filter(d => d.status === 'expired').length;
  const missingDocs = Math.max(0, totalRequiredSlots - relevantDocs.length);

  if (loading) {
    return (
      <div className="bg-white rounded-3xl border border-slate-200 p-12 text-center shadow-xs">
        <RefreshCw className="h-8 w-8 mx-auto text-indigo-600 animate-spin mb-3" />
        <p className="text-sm font-bold text-slate-700">Loading Document Compliance Vault...</p>
        <p className="text-xs text-slate-400 mt-1">Retrieving King County permits and insurance certificates</p>
      </div>
    );
  }

  if (trucks.length === 0) {
    return (
      <div className="bg-white rounded-3xl border border-dashed border-slate-300 p-10 text-center space-y-4 shadow-xs">
        <div className="w-14 h-14 bg-indigo-50 border border-indigo-100 rounded-2xl flex items-center justify-center mx-auto text-indigo-600">
          <TruckIcon className="h-7 w-7" />
        </div>
        <div className="max-w-md mx-auto space-y-1">
          <h3 className="text-lg font-extrabold text-slate-900">No Food Trucks Registered Yet</h3>
          <p className="text-xs text-slate-500 leading-relaxed">
            Register your food truck first to unlock direct municipal document uploads, King County Health permit verification, and Bellevue Fire compliance tracking.
          </p>
        </div>
        <Link
          to="/portal?tab=trucks"
          className="inline-flex items-center gap-2 px-5 py-2.5 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl text-xs font-bold shadow-xs transition-colors"
        >
          <Plus className="h-4 w-4" />
          <span>Register Food Truck Now</span>
        </Link>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Toast Feedback Notification */}
      {feedback && (
        <div className={`p-4 rounded-2xl border flex items-center gap-3 text-xs font-bold animate-in fade-in slide-in-from-top-2 duration-200 ${
          feedback.type === 'success' 
            ? 'bg-emerald-50 border-emerald-200 text-emerald-900 shadow-xs' 
            : 'bg-rose-50 border-rose-200 text-rose-900 shadow-xs'
        }`}>
          {feedback.type === 'success' ? (
            <CheckCircle2 className="h-5 w-5 text-emerald-600 shrink-0" />
          ) : (
            <AlertTriangle className="h-5 w-5 text-rose-600 shrink-0" />
          )}
          <span className="flex-1">{feedback.message}</span>
        </div>
      )}

      {/* Hero / Compliance Header */}
      <div className="bg-gradient-to-br from-slate-900 via-indigo-950 to-slate-900 rounded-3xl p-6 sm:p-8 text-white relative overflow-hidden shadow-md">
        <div className="absolute right-0 top-0 w-96 h-96 bg-indigo-500/10 rounded-full blur-3xl pointer-events-none" />
        <div className="relative z-10 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-6">
          <div className="space-y-2 max-w-2xl">
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full text-xs font-bold uppercase tracking-wider bg-emerald-500/20 text-emerald-300 border border-emerald-500/30">
              <ShieldCheck className="h-3.5 w-3.5 text-emerald-400" />
              Direct Owner Document Vault
            </div>
            <h2 className="text-2xl sm:text-3xl font-black tracking-tight text-white">
              Food Truck Compliance & Permit Vault
            </h2>
            <p className="text-xs sm:text-sm text-slate-300 leading-relaxed">
              Upload and manage your mandatory municipal operating permits, King County Public Health certifications, Bellevue Fire inspection approvals, and Certificates of Insurance (COI).
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              onClick={loadData}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-semibold bg-white/10 hover:bg-white/20 text-white border border-white/10 transition-colors backdrop-blur-xs"
            >
              <RefreshCw className="h-3.5 w-3.5" />
              <span>Refresh Records</span>
            </button>
          </div>
        </div>

        {/* Quick Fleet Health Stats */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 mt-6 pt-6 border-t border-white/10">
          <div className="bg-white/5 backdrop-blur-xs rounded-2xl p-3.5 border border-white/10">
            <div className="text-[10px] uppercase font-bold tracking-wider text-slate-400">Total Registered Trucks</div>
            <div className="text-xl sm:text-2xl font-black text-white mt-1">{trucks.length} Units</div>
          </div>
          <div className="bg-white/5 backdrop-blur-xs rounded-2xl p-3.5 border border-white/10">
            <div className="text-[10px] uppercase font-bold tracking-wider text-emerald-400">Active & Verified</div>
            <div className="text-xl sm:text-2xl font-black text-emerald-400 mt-1">{activeValidDocs} Docs</div>
          </div>
          <div className="bg-white/5 backdrop-blur-xs rounded-2xl p-3.5 border border-white/10">
            <div className="text-[10px] uppercase font-bold tracking-wider text-amber-400">Expiring Soon (≤30d)</div>
            <div className="text-xl sm:text-2xl font-black text-amber-400 mt-1">{expiringSoonDocs} Docs</div>
          </div>
          <div className="bg-white/5 backdrop-blur-xs rounded-2xl p-3.5 border border-white/10">
            <div className="text-[10px] uppercase font-bold tracking-wider text-rose-400">Expired / Missing</div>
            <div className="text-xl sm:text-2xl font-black text-rose-400 mt-1">{expiredDocs + missingDocs} Actions</div>
          </div>
        </div>
      </div>

      {/* Main Drag-and-Drop Document Vault Component */}
      <TruckDocumentVault
        trucks={trucks}
        documents={documents}
        onUploadDocument={handleUploadDocument}
        onDeleteDocument={handleDeleteDocument}
        selectedTruckId={selectedTruckId}
        onSelectTruck={(id) => {
          setSelectedTruckId(id);
          if (onSelectTruck) onSelectTruck(id);
        }}
      />

      {/* Municipal Operating Guidelines Card */}
      <div className="bg-slate-50 rounded-3xl border border-slate-200 p-6 sm:p-7 space-y-4">
        <div className="flex items-center gap-2">
          <Info className="h-5 w-5 text-indigo-600" />
          <h4 className="font-extrabold text-slate-900 text-sm">Bellevue & King County Permit Guidelines for Food Truck Owners</h4>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-xs text-slate-600">
          <div className="bg-white p-4 rounded-2xl border border-slate-200/80 space-y-1.5 shadow-2xs">
            <div className="flex items-center gap-2 font-extrabold text-slate-900">
              <FileCheck className="h-4 w-4 text-emerald-600" />
              <span>1. King County Health Permit</span>
            </div>
            <p className="leading-relaxed">
              Required for all Mobile Food Units (MFU). Must display the King County plan review stamp and certified commissary kitchen agreement number.
            </p>
          </div>

          <div className="bg-white p-4 rounded-2xl border border-slate-200/80 space-y-1.5 shadow-2xs">
            <div className="flex items-center gap-2 font-extrabold text-slate-900">
              <Flame className="h-4 w-4 text-rose-600" />
              <span>2. Bellevue Fire MFV Operational</span>
            </div>
            <p className="leading-relaxed">
              Required under Bellevue City Code (BCC 23.11). Requires annual Bellevue Fire inspection sticker, Type 1 hood suppression cert, and a Class K extinguisher.
            </p>
          </div>

          <div className="bg-white p-4 rounded-2xl border border-slate-200/80 space-y-1.5 shadow-2xs">
            <div className="flex items-center gap-2 font-extrabold text-slate-900">
              <FileSpreadsheet className="h-4 w-4 text-blue-600" />
              <span>3. General Liability COI ($2M)</span>
            </div>
            <p className="leading-relaxed">
              Certificate of Insurance with minimum $1M occurrence / $2M aggregate. Must specify <em>"City of Bellevue"</em> as an additional insured certificate holder.
            </p>
          </div>
        </div>
      </div>
    </div>
  );
};
